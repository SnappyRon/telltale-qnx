#include "telltale.h"
#include "ipc.h"
#include "ledger.h"

#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <sched.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/procmgr.h>
#include <pthread.h>
#include <sys/resource.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

struct child {
    const char *program;
    const char *role;
    uid_t uid;
    int priority;
    pid_t pid;
    int failures;
    int64_t started_ms;
    int64_t restart_ms;
    int64_t detected_ms;
};

static struct child children[] = {
    {.program = "locd", .priority = TT_LOC_PRIO, .detected_ms = -1},
    {.program = "gnss_sim", .uid = TT_GNSS, .priority = TT_GNSS_PRIO, .detected_ms = -1},
    {.program = "crashd", .uid = TT_CRASHD, .priority = TT_CRASH_PRIO, .detected_ms = -1},
    {.program = "tt_client", .role = "nav", .uid = TT_NAV, .detected_ms = -1},
    {.program = "tt_client", .role = "cloud", .uid = TT_CLOUD, .detected_ms = -1},
    {.program = "tt_client", .role = "insurer", .uid = TT_INSURER, .detected_ms = -1},
    {.program = "tt_client", .role = "sos", .uid = TT_SOS, .priority = TT_SOS_PRIO, .detected_ms = -1},
    {.program = "tt_httpd", .uid = TT_DRIVER, .detected_ms = -1},
    {.program = "obd_gw", .priority = TT_OBD_PRIO, .detected_ms = -1}, /* T-CORE-2 Part C/D */
    {.program = "obd_sim", .role = "scanner", .uid = TT_OBD_SCANNER, .detected_ms = -1}, /* T-CORE-2 Part C/D */
    {.program = "obd_sim", .role = "dongle", .uid = TT_OBD_DONGLE, .detected_ms = -1}, /* T-CORE-2 Part C/D */
    {.program = "ble_sim", .uid = TT_BLE, .detected_ms = -1}, /* T-CORE-2 Part C/D */
    {.program = "tt_detect", .detected_ms = -1} /* T-AI-1: starts as root, drops to uid 290 itself */
};
#define CHILD_COUNT (sizeof children / sizeof children[0])

static volatile sig_atomic_t stop_requested;
/* G1-02 / C5-lite: web actions run on their own thread at the SENDER's
 * priority; the FIFO-30 main thread only supervises. sup_lock (priority
 * inheritance) guards children[] and the restart counters; it is held only for
 * short state updates, never across a blocking web operation. */
static pthread_mutex_t sup_lock;

/* C5-03 (R3A-05): every sup_lock take/give is checked. A failure (EINVAL,
 * EDEADLK) is a programming error; it is logged, never silently ignored. */
static void sup_lock_take(const char *where)
{
    int status = pthread_mutex_lock(&sup_lock);
    if (status != EOK)
        fprintf(stderr, "tt_super: %s: lock supervisor state: %s\n", where, strerror(status));
}

static void sup_lock_give(const char *where)
{
    int status = pthread_mutex_unlock(&sup_lock);
    if (status != EOK)
        fprintf(stderr, "tt_super: %s: unlock supervisor state: %s\n", where, strerror(status));
}

/* C5-02 (R3A-04): an event written from the web thread takes sup_lock, so it
 * can never land between the supervisor's rotation copy and its ftruncate. */
#define SUP_EVENT(...) do { sup_lock_take(__func__); tt_event(events_fd, __VA_ARGS__); \
                            sup_lock_give(__func__); } while (0)
enum { TT_PULSE_DEATH = _PULSE_CODE_MINAVAIL + 1 };
static bool cloud_noncompliant;
static bool planned_guardian_reset;
static uint32_t guardian_restarts;
static int64_t last_restart_ms = -1;
static int64_t boot_ms;
static int ready_fd = -1;
static int events_fd = -1;

static void on_signal(int signo)
{
    if (signo == SIGINT || signo == SIGTERM)
        stop_requested = 1;
}

static int set_priority(int priority)
{
    struct sched_param params = {.sched_priority = priority > 0 ? priority : TT_OTHER_PRIO};
    return sched_setscheduler(0, priority > 0 ? SCHED_FIFO : SCHED_OTHER, &params);
}

static int create_key(void)
{
    struct stat status;
    if (lstat(TT_KEY_FILE, &status) == 0) {
        if (S_ISREG(status.st_mode) && status.st_uid == 0 &&
            (status.st_mode & 077) == 0 && status.st_size == TT_KEY_BYTES)
            return 0;
        errno = EINVAL;
        return -1;
    }
    if (errno != ENOENT)
        return -1;
    if (lstat(TT_LEDGER_FILE, &status) == 0) {
        if (status.st_size != 0) {
            errno = ENOENT;
            return -1;
        }
    } else if (errno != ENOENT) {
        return -1;
    }

    uint8_t key[TT_KEY_BYTES];
    int random_fd = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
    if (random_fd == -1 || tt_close(random_fd, tt_read_exact(random_fd, key, sizeof key)) == -1)
        return -1;
    return tt_store(TT_KEY_FILE, key, sizeof key, true);
}

static int open_events_log(void)
{
    int fd = open(TT_EVENT_FILE, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW | O_CREAT, 0600);
    if (fd == -1)
        return -1;
    if (fchown(fd, 0, TT_DRIVER) == -1 || fchmod(fd, 0640) == -1)
        return tt_close(fd, -1);
    return fd;
}

/* G1-04 (AUDIT-G1-M2): rotate IN PLACE. Renaming the log and creating a new
 * one stranded producers that cannot reopen it (ble_sim, uid 280, vs the
 * 0640 root:200 file): their events went to the old inode. Instead copy the
 * contents to events.1.jsonl (temp + rename) and truncate the live file, so
 * every producer's O_APPEND descriptor stays valid. tt_httpd notices the
 * shrink and finishes unread lines from the copy. */
static void maybe_rotate_events(void)
{
    if (events_fd < 0)
        return;
    struct stat st;
    if (fstat(events_fd, &st) == -1 || st.st_size < TT_EVENT_MAX_BYTES)
        return;
    int src = open(TT_EVENT_FILE, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
    int dst = open(TT_EVENT_PREV_FILE ".tmp", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600);
    bool ok = src != -1 && dst != -1 && fchown(dst, 0, TT_DRIVER) == 0 && fchmod(dst, 0640) == 0;
    char buf[8192];
    while (ok) {
        ssize_t n = read(src, buf, sizeof buf);
        if (n == -1 && errno == EINTR)
            continue;
        if (n <= 0) {
            ok = n == 0;
            break;
        }
        ok = tt_write_all(dst, buf, (size_t)n) == 0;
    }
    if (src != -1)
        (void)close(src);
    if (dst != -1 && close(dst) == -1)
        ok = false;
    if (!ok || rename(TT_EVENT_PREV_FILE ".tmp", TT_EVENT_PREV_FILE) == -1) {
        perror("rotate Telltale event log (copy)");
        (void)tt_unlink(TT_EVENT_PREV_FILE ".tmp");
        return;
    }
    if (ftruncate(events_fd, 0) == -1)
        perror("rotate Telltale event log (truncate)");
}

static int init_storage(void)
{
    if (chmod(TT_HOME, 0755) == -1)
        return -1;
    if (mkdir(TT_RUN_DIR, 0700) == -1 && errno != EEXIST)
        return -1;
    struct stat runtime;
    if (lstat(TT_RUN_DIR, &runtime) == -1)
        return -1;
    if (!S_ISDIR(runtime.st_mode) || runtime.st_uid != 0 || (runtime.st_mode & 077) != 0) {
        errno = EPERM;
        return -1;
    }
    if (tt_unlink(TT_FIX_FILE) == -1 || tt_unlink(TT_CRASH_FILE) == -1 ||
        tt_unlink(TT_TAMPER_FILE) == -1)
        return -1;

    if (create_key() == -1)
        perror("initialize receipt key; normal remote disclosure disabled if key unavailable");

    events_fd = open_events_log();
    if (events_fd == -1)
        return -1;
    return 0;
}

/* C5-01 (R3A-05): between fork() and execv() the child calls only
 * async-signal-safe functions, so its error paths use write() with fixed
 * text (no perror/fprintf/dprintf/strerror). */
static void child_write(int fd, const char *text, size_t len)
{
    ssize_t n = write(fd, text, len);
    (void)n; /* nothing more can be done on the way to _exit() */
}
#define CHILD_SAY(fd, lit) child_write((fd), "tt_super child: " lit "\n", sizeof "tt_super child: " lit "\n" - 1)

static void exec_child(const struct child *child, int notify_fd,
                       const char *path, const char *descriptor, const char *option)
{
    sigset_t empty;
    if (sigemptyset(&empty) == -1 || sigprocmask(SIG_SETMASK, &empty, NULL) == -1 ||
        set_priority(child->priority) == -1) {
        CHILD_SAY(STDERR_FILENO, "configure signal mask and priority failed");
        _exit(EXIT_FAILURE);
    }

    if (child->uid == TT_CRASHD) {
        const unsigned grant = PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AOP_INHERIT_YES;
        int status = procmgr_ability(0, grant | PROCMGR_AID_PATHSPACE,
                                     grant | PROCMGR_AID_CONNECTION, PROCMGR_AID_EOL);
        if (status != EOK) {
            CHILD_SAY(STDERR_FILENO, "grant crashd abilities failed");
            _exit(EXIT_FAILURE);
        }
    }
    if (child->uid == TT_BLE) { /* T-CORE-2 Part C/D */
        const unsigned grant = PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AOP_INHERIT_YES;
        int status = procmgr_ability(0, grant | PROCMGR_AID_PATHSPACE, PROCMGR_AID_EOL);
        if (status != EOK) {
            CHILD_SAY(STDERR_FILENO, "grant ble_sim abilities failed");
            _exit(EXIT_FAILURE);
        }
    }

    /* A-m1: keep stderr open for ability/setuid error reporting, save a CLOEXEC
     * backup for execv failure, and redirect child fd 1/2 to /dev/null after setuid. */
    int null_fd = -1;
    int err_log_fd = -1;
    if (child->uid != 0) {
        null_fd = open("/dev/null", O_WRONLY | O_CLOEXEC);
        err_log_fd = fcntl(STDERR_FILENO, F_DUPFD_CLOEXEC, 3);
        if (null_fd == -1 || err_log_fd == -1) {
            CHILD_SAY(STDERR_FILENO, "prepare stdio isolation failed");
            _exit(EXIT_FAILURE);
        }
    }
    if (tt_set_identity(child->uid) == -1) {
        CHILD_SAY(STDERR_FILENO, "set identity failed");
        _exit(EXIT_FAILURE);
    }
    if (null_fd != -1) {
        if (dup2(null_fd, STDOUT_FILENO) == -1 || dup2(null_fd, STDERR_FILENO) == -1) {
            CHILD_SAY(err_log_fd, "redirect stdio failed");
            _exit(EXIT_FAILURE);
        }
        if (null_fd > STDERR_FILENO && close(null_fd) == -1)
            _exit(EXIT_FAILURE);
    }

    char *const args[] = {
        (char *)path, (char *)(notify_fd >= 0 ? descriptor : child->role), (char *)option, NULL
    };
    execv(path, args);
    int fd = err_log_fd != -1 ? err_log_fd : STDERR_FILENO;
    child_write(fd, "tt_super child: execv failed: ", sizeof "tt_super child: execv failed: " - 1);
    child_write(fd, path, strlen(path)); /* strlen is async-signal-safe (POSIX.1-2016) */
    child_write(fd, "\n", 1);
    _exit(EXIT_FAILURE);
}

static void close_ready(void)
{
    if (ready_fd != -1 && close(ready_fd) == -1)
        perror("close guardian readiness pipe");
    ready_fd = -1;
}

static pid_t spawn_child(struct child *child)
{
    int pipe_fds[2] = {-1, -1};
    bool guardian = child == &children[0];
    if (guardian) {
        if (pipe(pipe_fds) == -1)
            return -1;
        if (fcntl(pipe_fds[0], F_SETFL, O_NONBLOCK) == -1 ||
            fcntl(pipe_fds[0], F_SETFD, FD_CLOEXEC) == -1) {
            int error = errno;
            if (close(pipe_fds[0]) == -1)
                perror("close unconfigured readiness reader");
            if (close(pipe_fds[1]) == -1)
                perror("close unconfigured readiness writer");
            errno = error;
            return -1;
        }
    }
    int ble_ev_fd = -1; /* T-CORE-2 Part C/D */
    if (child->uid == TT_BLE && events_fd != -1) {
        ble_ev_fd = dup(events_fd);
        if (ble_ev_fd == -1)
            return -1;
    }

    /* C5-01: prepare strings before fork; only async-signal-safe calls between fork and execv. */
    char path[128];
    int len = snprintf(path, sizeof path, "%s/%s", TT_HOME, child->program);
    if (len < 0 || (size_t)len >= sizeof path)
        return -1;
    char descriptor[32];
    int child_notify_fd = guardian ? pipe_fds[1] : (child->uid == TT_BLE ? ble_ev_fd : -1);
    if (child_notify_fd >= 0) {
        len = snprintf(descriptor, sizeof descriptor, "%d", child_notify_fd);
        if (len < 0 || (size_t)len >= sizeof descriptor)
            return -1;
    }
    const char *option = child->uid == TT_CLOUD && cloud_noncompliant ? "--noncompliant" : NULL;

    pid_t pid = fork();
    if (pid == 0) {
        if (guardian && close(pipe_fds[0]) == -1) {
            CHILD_SAY(STDERR_FILENO, "close readiness reader failed");
            _exit(EXIT_FAILURE);
        }
        exec_child(child, child_notify_fd, path, descriptor, option);
    }
    if (ble_ev_fd != -1) { /* T-CORE-2 Part C/D */
        int error = errno;
        if (close(ble_ev_fd) == -1)
            perror("close parent ble_sim event descriptor");
        errno = error;
    }
    if (guardian) {
        int error = errno;
        if (close(pipe_fds[1]) == -1)
            perror("close parent readiness writer");
        ready_fd = pipe_fds[0];
        if (pid == -1)
            close_ready();
        errno = error;
    }
    return pid;
}

static void publish_super_state(void);

static void read_ready(void)
{
    if (ready_fd == -1)
        return;

    struct tt_ready ready;
    ssize_t n = read(ready_fd, &ready, sizeof ready);
    if (n == -1 && (errno == EAGAIN || errno == EINTR))
        return;
    if (n < 0)
        perror("read guardian readiness");
    else if (n != 0 && n != sizeof ready)
        fprintf(stderr, "tt_super: partial guardian readiness record\n");
    close_ready();

    struct child *guardian = &children[0];
    if (n != sizeof ready || ready.mode < TT_UNFOLLOW || ready.mode >= TT_MODE_COUNT || ready.ms < 0)
        return;
    if (planned_guardian_reset) {
        planned_guardian_reset = false;
        guardian->detected_ms = -1;
        publish_super_state();
        return;
    }
    if (guardian->detected_ms >= 0 && guardian->pid > 0) {
        int64_t elapsed = ready.ms - guardian->detected_ms;
        int64_t downtime = elapsed > 0 ? elapsed : 0;
        ++guardian_restarts;
        last_restart_ms = downtime;
        publish_super_state();
        tt_event(events_fd,
                 "{\"type\":\"guardian_restart\",\"pid\":%d,\"downtime_ms\":%" PRId64
                 ",\"mode_restored\":\"%s\"}", guardian->pid, downtime, tt_mode_name[ready.mode]);
        fprintf(stderr, "tt_super: guardian pid=%d ready after %" PRId64
                " ms with %s (QEMU emulated, A/B only)\n",
                guardian->pid, downtime, tt_mode_name[ready.mode]);
    }
    guardian->detected_ms = -1;
}

/* The first death after a healthy run restarts at once: while locd is down,
 * SOS has no location source. Repeated fast deaths back off 100 ms .. 3.2 s. */
static void defer(struct child *child, int64_t now)
{
    if (child->failures < 7)
        ++child->failures;
    child->restart_ms = child->failures == 1 ? now : now + (INT64_C(100) << (child->failures - 2));
}

static void reap_children(int64_t now)
{
    for (;;) {
        int status;
        pid_t pid = waitpid(-1, &status, WNOHANG);
        if (pid == -1 && errno == EINTR)
            continue;
        if (pid <= 0) {
            if (pid == -1 && errno != ECHILD)
                perror("waitpid");
            return;
        }
        for (size_t i = 0; i < CHILD_COUNT; ++i) {
            struct child *child = &children[i];
            if (child->pid != pid)
                continue;
            fprintf(stderr, "tt_super: %s%s%s pid=%d died (%s %d)\n", child->program,
                    child->role ? "/" : "", child->role ? child->role : "", pid,
                    WIFSIGNALED(status) ? "signal" : "exit",
                    WIFSIGNALED(status) ? WTERMSIG(status) : WEXITSTATUS(status));
            child->pid = 0;
            if (i == 0)
                close_ready();
            if (child->detected_ms < 0)
                child->detected_ms = now;
            if (now - child->started_ms >= 5000)
                child->failures = 0;
            defer(child, now);
            break;
        }
    }
}

static void stop_children(void)
{
    for (size_t i = 0; i < CHILD_COUNT; ++i)
        if (children[i].pid > 0 && kill(children[i].pid, SIGTERM) == -1 && errno != ESRCH)
            perror("terminate Telltale child");

    for (int attempt = 0; attempt < 50; ++attempt) {
        reap_children(0);
        bool alive = false;
        for (size_t i = 0; i < CHILD_COUNT; ++i)
            alive |= children[i].pid > 0;
        if (!alive)
            return;
        if (tt_sleep_ms(20) == -1) {
            perror("wait for Telltale shutdown");
            break;
        }
    }
    for (size_t i = 0; i < CHILD_COUNT; ++i)
        if (children[i].pid > 0 && kill(children[i].pid, SIGKILL) == -1 && errno != ESRCH)
            perror("kill Telltale child after shutdown deadline");
}

static void publish_super_state(void)
{
    char text[128], tmp[160];
    int len = snprintf(text, sizeof text,
                       "pid=%d restarts=%u last_restart_ms=%" PRId64 " boot_ms=%" PRId64 "\n",
                       (int)children[0].pid, guardian_restarts, last_restart_ms, boot_ms);
    if (len <= 0 || (size_t)len >= sizeof text)
        return;
    int tlen = snprintf(tmp, sizeof tmp, "%s.tmp", TT_SUPER_STATE_FILE);
    if (tlen <= 0 || (size_t)tlen >= sizeof tmp)
        return;
    int fd = open(tmp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600);
    if (fd == -1)
        return;
    int rc = tt_write_all(fd, text, (size_t)len);
    if (rc == 0)
        rc = fchown(fd, 0, TT_DRIVER);
    if (rc == 0)
        rc = fchmod(fd, 0640);
    rc = tt_close(fd, rc);
    if (rc == 0 && rename(tmp, TT_SUPER_STATE_FILE) == 0)
        return;
    (void)tt_unlink(tmp);
}

static bool safe_detail(const char *s, size_t cap)
{
    size_t len = strnlen(s, cap);
    if (len == 0 || len == cap)
        return false;
    for (size_t i = 0; i < len; ++i) {
        unsigned char c = (unsigned char)s[i];
        if (!isalnum(c) && c != '-' && c != '_' && c != ':')
            return false;
    }
    return true;
}

static int run_ledger_verify(struct tt_sup_rep *rep)
{
    uint8_t key[TT_KEY_BYTES];
    if (tt_load_key(key) == -1)
        return errno;
    /* SOS-load study finding (race): read ledger.count BEFORE the verify
     * snapshot. locd bumps it only after an append, so read afterwards a
     * concurrent receipt made a healthy live ledger report "tampered". */
    uint64_t min_entries = 0;
    if (tt_load(TT_LEDGER_COUNT_FILE, &min_entries, sizeof min_entries) == -1)
        min_entries = 0;
    int fd = open(TT_LEDGER_FILE, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_CREAT, 0600);
    if (fd == -1)
        return errno;
    struct tt_chain chain;
    int status = tt_verify(fd, key, &chain);
    if (close(fd) == -1 && status >= 0)
        return errno;
    if (status < 0)
        return errno;
    if (status == 0 && chain.entries < min_entries)
        status = 1;
    rep->verify_ok = status == 0 ? 1 : 0;
    rep->entries = chain.entries;
    rep->bad_entry = status == 0 ? -1 : (int64_t)chain.entries;
    if (status == 0)
        SUP_EVENT("{\"type\":\"ledger_verify\",\"ok\":true,\"entries\":%" PRIu64
                 ",\"bad_entry\":null}", chain.entries);
    else
        SUP_EVENT("{\"type\":\"ledger_verify\",\"ok\":false,\"entries\":%" PRIu64
                 ",\"bad_entry\":%" PRIu64 "}", chain.entries, chain.entries);
    return EOK;
}

static void restart_cloud_child(int64_t now)
{
    for (size_t i = 0; i < CHILD_COUNT; ++i) {
        if (children[i].uid == TT_CLOUD) {
            children[i].failures = 0;
            children[i].restart_ms = now;
            if (children[i].pid > 0 && kill(children[i].pid, SIGTERM) == -1 && errno != ESRCH)
                perror("restart cloud client");
            break;
        }
    }
}

static void log_super_refusal(uid_t uid, uint16_t op)
{
    fprintf(stderr, "tt_super: refused privileged op=%u from uid=%u\n",
            (unsigned)op, (unsigned)uid);
    int64_t ts = tt_ms(CLOCK_REALTIME);
    if (ts >= 0)
        SUP_EVENT("{\"type\":\"refusal\",\"client\":\"uid-%u\",\"reason\":\"unknown-app\",\"ts_ms\":%" PRId64 "}",
                 (unsigned)uid, ts);
}

static void handle_super_msg(rcvid_t rcvid, const struct tt_sup_req *req,
                             const struct _msg_info *info, int64_t now)
{
    uid_t uid = (uid_t)-1;
    int status = tt_client_uid_ext(info->scoid, &uid);
    if (status != EOK) {
        tt_reply(rcvid, status);
        return;
    }

    bool framed = info->srcmsglen == sizeof *req && info->msglen == sizeof *req &&
                  req->type == TT_MSG_SUPER;
    uint16_t op = framed ? req->op : 0;

    /* Privileged control actions are accepted strictly from kernel-verified uid 200. */
    if (uid != TT_DRIVER) {
        log_super_refusal(uid, op);
        tt_reply(rcvid, EACCES);
        return;
    }
    if (!framed) {
        tt_reply(rcvid, EINVAL);
        return;
    }

    sup_lock_take(__func__);
    struct tt_sup_rep rep = {
        .status = EOK,
        .guardian_pid = (int32_t)children[0].pid,
        .guardian_restarts = guardian_restarts,
        .last_restart_ms = last_restart_ms,
        .uptime_s = (now - boot_ms) / 1000 < 1 ? 1 : (now - boot_ms) / 1000,
        .bad_entry = -1
    };
    sup_lock_give(__func__);

    switch (op) {
    case TT_SUP_STATUS:
        break;
    case TT_SUP_CRASH: {
        int coid = name_open(TT_CRASH_NAME, 0);
        if (coid == -1) {
            status = errno;
        } else {
            uint16_t cmd = TT_MSG_CRASH;
            status = tt_send(coid, &cmd, sizeof cmd, UINT64_C(6500000000)) == 0 ? EOK : errno;
            tt_ipc_close(coid);
        }
        break;
    }
    case TT_SUP_KILL_GUARDIAN:
        sup_lock_take(__func__);
        planned_guardian_reset = false;
        children[0].failures = 0;
        if (children[0].pid > 0 && kill(children[0].pid, SIGKILL) == -1 && errno != ESRCH)
            status = errno;
        sup_lock_give(__func__);
        break; /* the supervisor sees the death (pulse) and restarts locd */
    case TT_SUP_CLOUD_NONCOMPLIANT:
        sup_lock_take(__func__);
        if (!cloud_noncompliant) {
            cloud_noncompliant = true;
            restart_cloud_child(now);
        }
        sup_lock_give(__func__);
        break;
    case TT_SUP_HTTP_REFUSAL: {
        const char *why = safe_detail(req->detail, sizeof req->detail) ? req->detail : "g0-04";
        fprintf(stderr, "tt_super: tt_httpd rejected an HTTP request (%s)\n", why); /* G1-01: GETs too */
        int64_t ts = tt_ms(CLOCK_REALTIME);
        if (ts >= 0)
            SUP_EVENT("{\"type\":\"refusal\",\"client\":\"http-control\",\"reason\":\"unknown-app\",\"ts_ms\":%" PRId64 "}",
                     ts);
        break;
    }
    case TT_SUP_VERIFY_LEDGER:
        status = run_ledger_verify(&rep);
        break;
    case TT_SUP_TAMPER_DEMO: {
        uint64_t entries = 0, bad = 0;
        if (tt_tamper_copy(&entries, &bad) == -1) {
            status = errno;
        } else {
            rep.verify_ok = 0;
            rep.entries = entries;
            rep.bad_entry = (int64_t)bad;
            SUP_EVENT("{\"type\":\"ledger_verify\",\"ok\":false,\"entries\":%" PRIu64
                      ",\"bad_entry\":%" PRIu64 "}", entries, bad);
        }
        break;
    }
    case TT_SUP_RESET_DEMO:
        sup_lock_take(__func__);
        if (cloud_noncompliant) {
            cloud_noncompliant = false;
            restart_cloud_child(now);
        }
        sup_lock_give(__func__);
        /* C2 (Captain, Dec 5): a reset must never loosen privacy, so it neither
         * unblocks a flagged OBD dongle (obd_gw keeps its block state) nor writes
         * the mode. locd is the single writer of the mode and its runtime files:
         * it signs a demo-reset receipt, clears its demo counters and the crash
         * latch, and holds "back to sharing" for the in-car confirm (uid 205). */
        {
            int fd = open(TT_CONTROL, O_WRONLY | O_CLOEXEC);
            if (fd == -1 || tt_close(fd, tt_write_all(fd, "reset demo\n", 11)) == -1) {
                status = errno;
                break;
            }
        }
        sup_lock_take(__func__);
        guardian_restarts = 0;
        last_restart_ms = -1;
        publish_super_state();
        sup_lock_give(__func__);
        status = run_ledger_verify(&rep);
        rep.guardian_restarts = 0;
        rep.last_restart_ms = -1;
        break;
    default:
        status = EINVAL;
        break;
    }

    if (status != EOK) {
        tt_reply(rcvid, status);
        return;
    }
    rep.status = EOK;
    if (MsgReply(rcvid, EOK, &rep, sizeof rep) == -1 && errno != ESRCH)
        perror("reply supervisor control");
}

/* G1-02 / C5-lite: the web channel. name_attach() creates an ordinary channel (no
 * _NTO_CHF_FIXED_PRIORITY), so QNX message-driven priority inheritance runs
 * this thread at the priority of the client it is serving - tt_httpd's 10 -
 * below locd (25), instead of the supervisor's FIFO 30. C5-02: every event the
 * web thread writes goes through SUP_EVENT (under sup_lock); only the
 * supervisor thread rotates the log, also under sup_lock. */
static void *web_loop(void *arg)
{
    name_attach_t *web = arg;
    for (;;) {
        union {
            struct _pulse pulse;
            struct tt_sup_req req;
        } input;
        struct _msg_info info;
        rcvid_t rcvid = MsgReceive(web->chid, &input, sizeof input, &info);
        if (rcvid == -1) {
            if (errno == EINTR)
                continue;
            perror("MsgReceive on web channel");
            continue;
        }
        if (rcvid == 0) {
            tt_disconnect(&input.pulse);
            continue;
        }
        int64_t now = tt_ms(CLOCK_MONOTONIC);
        handle_super_msg(rcvid, &input.req, &info, now < 0 ? boot_ms : now);
    }
    return NULL;
}

static int start_web_thread(name_attach_t *web)
{
    pthread_attr_t attr;
    int status = pthread_attr_init(&attr);
    if (status != EOK)
        return status;
    struct sched_param low = {.sched_priority = TT_OTHER_PRIO};
    if (status == EOK)
        status = pthread_attr_setinheritsched(&attr, PTHREAD_EXPLICIT_SCHED);
    if (status == EOK)
        status = pthread_attr_setschedpolicy(&attr, SCHED_OTHER);
    if (status == EOK)
        status = pthread_attr_setschedparam(&attr, &low);
    /* Signals (SIGCHLD, SIGTERM) belong to the supervisor thread. */
    sigset_t block, old;
    if (status == EOK && (sigemptyset(&block) == -1 || sigaddset(&block, SIGCHLD) == -1 ||
                          sigaddset(&block, SIGTERM) == -1 || sigaddset(&block, SIGINT) == -1))
        status = errno;
    pthread_t tid;
    if (status != EOK) {
        fprintf(stderr, "tt_super: web thread attributes: %s\n", strerror(status));
    } else if ((status = pthread_sigmask(SIG_BLOCK, &block, &old)) != EOK) {
        fprintf(stderr, "tt_super: pthread_sigmask failed: %s\n", strerror(status));
    } else {
        status = pthread_create(&tid, &attr, web_loop, web);
        int unmask_status = pthread_sigmask(SIG_SETMASK, &old, NULL);
        if (unmask_status != EOK)
            fprintf(stderr, "tt_super: pthread_sigmask unmask failed: %s\n", strerror(unmask_status));
    }
    int destroy_status = pthread_attr_destroy(&attr);
    if (destroy_status != EOK)
        fprintf(stderr, "tt_super: pthread_attr_destroy: %s\n", strerror(destroy_status));
    return status;
}

/* G1-02: process deaths arrive as pulses on the supervisor's PRIVATE channel
 * (procmgr_event_notify(PROCMGR_EVENT_PROCESS_DEATH)), so it reacts at once
 * instead of polling. SIGCHLD and the timed loop remain as a fallback. */
static bool arm_death_pulses(int coid)
{
    struct sigevent ev;
    SIGEV_PULSE_INIT(&ev, coid, TT_SUP_PRIO, TT_PULSE_DEATH, 0);
    SIGEV_MAKE_UPDATEABLE(&ev);
    if (MsgRegisterEvent(&ev, SYSMGR_COID) == -1) {
        perror("register process-death event");
        return false;
    }
    if (procmgr_event_notify(PROCMGR_EVENT_PROCESS_DEATH, &ev) == -1) {
        perror("procmgr_event_notify(PROCESS_DEATH)");
        return false;
    }
    return true;
}

int main(int argc, char **argv)
{
    cloud_noncompliant = argc == 2 && strcmp(argv[1], "--cloud-noncompliant") == 0;
    if (geteuid() != 0 || (argc > 1 && !cloud_noncompliant)) {
        fprintf(stderr, "usage as root: tt_super [--cloud-noncompliant]\n");
        return EXIT_FAILURE;
    }
    umask(077);
    struct rlimit core = {.rlim_cur = 0, .rlim_max = 0};
    int lock_fd = open(TT_HOME "/super.lock", O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600);
    struct flock lock = {.l_type = F_WRLCK, .l_whence = SEEK_SET};
    if (lock_fd == -1 || fcntl(lock_fd, F_SETLK, &lock) == -1 ||
        setrlimit(RLIMIT_CORE, &core) == -1 || init_storage() == -1 ||
        set_priority(TT_SUP_PRIO) == -1) {
        perror("initialize Telltale supervisor");
        return EXIT_FAILURE;
    }

    struct sigaction sa = {.sa_handler = on_signal};
    if (sigemptyset(&sa.sa_mask) == -1 ||
        sigaction(SIGCHLD, &sa, NULL) == -1 ||
        sigaction(SIGTERM, &sa, NULL) == -1 ||
        sigaction(SIGINT, &sa, NULL) == -1) {
        perror("configure supervisor signals");
        return EXIT_FAILURE;
    }

    pthread_mutexattr_t mattr;
    if (pthread_mutexattr_init(&mattr) != EOK ||
        pthread_mutexattr_setprotocol(&mattr, PTHREAD_PRIO_INHERIT) != EOK ||
        pthread_mutex_init(&sup_lock, &mattr) != EOK) {
        fprintf(stderr, "tt_super: init supervisor lock\n");
        return EXIT_FAILURE;
    }
    if (pthread_mutexattr_destroy(&mattr) != EOK)
        fprintf(stderr, "tt_super: pthread_mutexattr_destroy failed\n");

    /* G1-02: the supervisor's own channel is private (unnamed): only process
     * deaths and its own timeouts wake it. Web actions use the named channel. */
    int sup_chid = ChannelCreate(0);
    int sup_coid = sup_chid == -1 ? -1 : ConnectAttach(0, 0, sup_chid, _NTO_SIDE_CHANNEL, 0);
    if (sup_coid == -1) {
        perror("create supervisor channel");
        return EXIT_FAILURE;
    }
    bool death_pulses = arm_death_pulses(sup_coid);
    name_attach_t *web = name_attach(NULL, TT_SUPER_NAME, 0);
    if (web == NULL) {
        perror("attach web control channel");
        return EXIT_FAILURE;
    }

    boot_ms = tt_ms(CLOCK_MONOTONIC);
    if (boot_ms < 0) {
        perror("clock_gettime at supervisor boot");
        return EXIT_FAILURE;
    }
    publish_super_state();

    int web_status = start_web_thread(web);
    if (web_status != EOK) {
        fprintf(stderr, "tt_super: start web thread: %s\n", strerror(web_status));
        return EXIT_FAILURE;
    }
    fprintf(stderr, "tt_super: ready pid=%d supervisor=FIFO %d (restarts only), web=sender priority, "
            "death pulses %s\n", getpid(), TT_SUP_PRIO, death_pulses ? "on" : "OFF (SIGCHLD fallback)");
    int result = EXIT_SUCCESS;
    while (!stop_requested) {
        int64_t now = tt_ms(CLOCK_MONOTONIC);
        if (now < 0) {
            perror("clock_gettime in supervisor");
            result = EXIT_FAILURE;
            break;
        }
        int status = pthread_mutex_lock(&sup_lock);
        if (status != EOK)
            fprintf(stderr, "tt_super: main loop lock failed: %s\n", strerror(status));
        maybe_rotate_events();
        read_ready();
        reap_children(now);
        bool pending = ready_fd != -1;
        for (size_t i = 0; i < CHILD_COUNT; ++i) {
            struct child *child = &children[i];
            if (child->pid > 0)
                continue;
            if (child->restart_ms > now) {
                pending = true;
                continue;
            }
            child->pid = spawn_child(child);
            if (child->pid == -1) {
                perror(child->program);
                defer(child, now);
                pending = true;
            } else {
                child->started_ms = now;
                if (i == 0) {
                    pending = true;
                    publish_super_state();
                }
            }
        }
        status = pthread_mutex_unlock(&sup_lock);
        if (status != EOK)
            fprintf(stderr, "tt_super: main loop unlock failed: %s\n", strerror(status));
        if (stop_requested)
            break;

        uint64_t wait_ns = pending ? UINT64_C(20000000) : UINT64_C(200000000);
        if (TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_RECEIVE, NULL, &wait_ns, NULL) == -1) {
            if (errno == EINTR)
                continue;
            perror("TimerTimeout in supervisor");
            result = EXIT_FAILURE;
            break;
        }
        struct _pulse pulse; /* a process died, or the timeout expired: re-run the loop */
        if (MsgReceivePulse(sup_chid, &pulse, sizeof pulse, NULL) == -1) {
            if (errno == EINTR || errno == ETIMEDOUT)
                continue;
            perror("MsgReceivePulse in supervisor");
            result = EXIT_FAILURE;
            break;
        }
    }
    stop_children();
    return result;
}

#include "telltale.h"
#include "devices.h" /* T-CORE-2 Part C/D */

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <sched.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/procmgr.h>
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
    {.program = "obd_gw", .priority = TT_OBD_PRIO, .detected_ms = -1}, /* T-CORE-2 Part C/D */
    {.program = "obd_sim", .role = "scanner", .uid = TT_OBD_SCANNER, .detected_ms = -1}, /* T-CORE-2 Part C/D */
    {.program = "obd_sim", .role = "dongle", .uid = TT_OBD_DONGLE, .detected_ms = -1}, /* T-CORE-2 Part C/D */
    {.program = "ble_sim", .uid = TT_BLE, .detected_ms = -1} /* T-CORE-2 Part C/D */
};
#define CHILD_COUNT (sizeof children / sizeof children[0])

static bool cloud_noncompliant;
static int ready_fd = -1;
static int events_fd = -1;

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

static int init_storage(void)
{
    if (mkdir(TT_RUN_DIR, 0700) == -1 && errno != EEXIST)
        return -1;
    struct stat runtime;
    if (lstat(TT_RUN_DIR, &runtime) == -1)
        return -1;
    if (!S_ISDIR(runtime.st_mode) || runtime.st_uid != 0 || (runtime.st_mode & 077) != 0) {
        errno = EPERM;
        return -1;
    }
    if (tt_unlink(TT_FIX_FILE) == -1 || tt_unlink(TT_CRASH_FILE) == -1)
        return -1;

    if (create_key() == -1)
        perror("initialize receipt key; normal remote disclosure disabled if key unavailable");

    events_fd = open(TT_EVENT_FILE, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW | O_CREAT, 0600);
    if (events_fd == -1 || fchown(events_fd, 0, TT_DRIVER) == -1 || fchmod(events_fd, 0640) == -1)
        return -1;
    return 0;
}

static void exec_child(const struct child *child, int notify_fd)
{
    sigset_t empty;
    if (sigemptyset(&empty) == -1 || sigprocmask(SIG_SETMASK, &empty, NULL) == -1 ||
        set_priority(child->priority) == -1) {
        perror("configure child signal mask and priority");
        _exit(EXIT_FAILURE);
    }

    if (child->uid != 0) {
        /* Untrusted / non-root children never inherit root's super.log descriptor. */
        int null_fd = open("/dev/null", O_WRONLY);
        if (null_fd == -1 || dup2(null_fd, STDOUT_FILENO) == -1 ||
            dup2(null_fd, STDERR_FILENO) == -1 ||
            (null_fd > STDERR_FILENO && close(null_fd) == -1)) {
            _exit(EXIT_FAILURE);
        }
    }
    if (child->uid == TT_CRASHD) {
        const unsigned grant = PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AOP_INHERIT_YES;
        int status = procmgr_ability(0, grant | PROCMGR_AID_PATHSPACE,
                                     grant | PROCMGR_AID_CONNECTION, PROCMGR_AID_EOL);
        if (status != EOK) {
            fprintf(stderr, "tt_super: grant crashd abilities: %s\n", strerror(status));
            _exit(EXIT_FAILURE);
        }
    }
    if (child->uid == TT_BLE) { /* T-CORE-2 Part C/D */
        const unsigned grant = PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AOP_INHERIT_YES;
        int status = procmgr_ability(0, grant | PROCMGR_AID_PATHSPACE, PROCMGR_AID_EOL);
        if (status != EOK) {
            fprintf(stderr, "tt_super: grant ble_sim abilities: %s\n", strerror(status));
            _exit(EXIT_FAILURE);
        }
    }
    if (tt_set_identity(child->uid) == -1) {
        perror("set child identity");
        _exit(EXIT_FAILURE);
    }

    char path[128], descriptor[32];
    int len = snprintf(path, sizeof path, "%s/%s", TT_HOME, child->program);
    if (len < 0 || (size_t)len >= sizeof path)
        _exit(EXIT_FAILURE);
    if (notify_fd >= 0) {
        len = snprintf(descriptor, sizeof descriptor, "%d", notify_fd);
        if (len < 0 || (size_t)len >= sizeof descriptor)
            _exit(EXIT_FAILURE);
    }
    const char *option = child->uid == TT_CLOUD && cloud_noncompliant ? "--noncompliant" : NULL;
    char *const args[] = {
        path, (char *)(notify_fd >= 0 ? descriptor : child->role), (char *)option, NULL
    };
    execv(path, args);
    perror(path);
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
    pid_t pid = fork();
    if (pid == 0) {
        if (guardian && close(pipe_fds[0]) == -1) {
            perror("close child readiness reader");
            _exit(EXIT_FAILURE);
        }
        exec_child(child, guardian ? pipe_fds[1] : ble_ev_fd);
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
    if (guardian->detected_ms >= 0 && guardian->pid > 0) {
        int64_t elapsed = ready.ms - guardian->detected_ms;
        int64_t downtime = elapsed > 0 ? elapsed : 0;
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

    sigset_t signals;
    if (sigemptyset(&signals) == -1 || sigaddset(&signals, SIGCHLD) == -1 ||
        sigaddset(&signals, SIGTERM) == -1 || sigaddset(&signals, SIGINT) == -1 ||
        sigprocmask(SIG_BLOCK, &signals, NULL) == -1) {
        perror("configure supervisor signals");
        return EXIT_FAILURE;
    }

    fprintf(stderr, "tt_super: ready pid=%d priority=%d FIFO\n", getpid(), TT_SUP_PRIO);
    int result = EXIT_SUCCESS;
    for (;;) {
        int64_t now = tt_ms(CLOCK_MONOTONIC);
        if (now < 0) {
            perror("clock_gettime in supervisor");
            result = EXIT_FAILURE;
            break;
        }
        read_ready();
        reap_children(now);
        for (size_t i = 0; i < CHILD_COUNT; ++i) {
            struct child *child = &children[i];
            if (child->pid > 0 || child->restart_ms > now)
                continue;
            child->pid = spawn_child(child);
            if (child->pid == -1) {
                perror(child->program);
                defer(child, now);
            } else {
                child->started_ms = now;
            }
        }

        /* SIGCHLD wakes immediately. A short deadline also services the readiness
         * pipe and pending backoffs. Ready messages carry their own timestamps. */
        const struct timespec interval = {.tv_nsec = 20000000};
        int signo = sigtimedwait(&signals, NULL, &interval);
        if (signo == SIGINT || signo == SIGTERM)
            break;
        if (signo == -1 && errno != EAGAIN && errno != EINTR) {
            perror("sigtimedwait");
            result = EXIT_FAILURE;
            break;
        }
    }
    stop_children();
    return result;
}

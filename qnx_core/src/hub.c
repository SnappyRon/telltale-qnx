/*
 * vehicle_hub - the cockpit's central QNX resource manager.
 *
 *  - Registers /dev/vehicle in the QNX pathname space. `cat /dev/vehicle`
 *    on the target prints the live vehicle state as JSON (io_read handler).
 *  - Receives sensor reports as private messages on that path
 *    (message_attach), checks the HMAC, the kernel-verified sender pid
 *    and the sequence number, and rejects anything forged or replayed.
 *  - A watchdog thread flags sensors that miss their deadline and kills hung
 *    ones so the supervisor restarts them.
 *  - A low-priority thread streams JSON lines to the Mac on TCP :9090 and
 *    accepts fault-injection commands (CRASH/FREEZE/DRIFT/SPOOF/RESET).
 *  - Every fault and recovery is appended to a black-box CSV with
 *    microsecond timestamps.
 */
#include <errno.h>
#include <fcntl.h>
#include <libgen.h>
#include <limits.h>
#include <poll.h>
#include <pthread.h>
#include <signal.h>
#include <spawn.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/iofunc.h>
#include <sys/dispatch.h>
#include <sys/neutrino.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <netinet/in.h>
#include <unistd.h>
#include "cockpit.h"

#define HUB_BASE_PRIO      10   /* idle priority; message handling inherits the sender's */
#define WATCHDOG_PRIO      45   /* above every sensor */
#define TELEMETRY_PRIO     8    /* below every sensor: the UI can never starve safety */
#define TELEMETRY_MS       100
#define MAX_CLIENTS        4
#define EVENT_RING         128
#define EVENT_LEN          384
#define JSON_MAX           2048

enum sstate { ST_DOWN = 0, ST_OK, ST_STALE, ST_RECOVERING };
static const char *const STATE_NAMES[] = { "DOWN", "OK", "STALE", "RECOVERING" };

struct sensor_state {
    int      pid;
    uint32_t last_seq;
    uint64_t last_rx_us;
    float    values[6];
    enum sstate state;
    uint32_t reports;
    uint32_t restarts;
    uint64_t pending_detect_us;   /* supervisor saw the old process die at this time */
    uint64_t last_recovery_us;    /* death detected -> first valid report from replacement */
    uint64_t last_latency_us;     /* sensor send -> hub receive */
    uint64_t worst_latency_us;
    int      watchdog_killed;
    uint32_t pending_cmd;
};

static struct {
    pthread_mutex_t lock;
    struct sensor_state s[SENSOR_COUNT];
    uint32_t tamper_count, replay_count;
    uint64_t last_tamper_event_us;
    uint32_t tamper_since_event;
    int      thermal_warning;
    uint64_t start_us;
    char     bindir[PATH_MAX];
    FILE    *blackbox;
} g = { .lock = PTHREAD_MUTEX_INITIALIZER };

/* ---------- events: ring buffer for the TCP stream + black-box CSV ---------- */

static pthread_mutex_t ev_lock = PTHREAD_MUTEX_INITIALIZER;
static char     ev_ring[EVENT_RING][EVENT_LEN];
static uint64_t ev_seq;     /* number of events ever recorded */

static void event(const char *sensor, const char *name, const char *fmt, ...)
{
    char detail[256];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(detail, sizeof detail, fmt, ap);
    va_end(ap);
    for (char *p = detail; *p; p++) if (*p == '"' || *p == '\\') *p = '\'';

    uint64_t now = cockpit_now_us();
    pthread_mutex_lock(&ev_lock);
    snprintf(ev_ring[ev_seq % EVENT_RING], EVENT_LEN,
             "{\"type\":\"event\",\"t_us\":%llu,\"event\":\"%s\",\"sensor\":\"%s\",\"detail\":\"%s\"}\n",
             (unsigned long long)now, name, sensor, detail);
    ev_seq++;
    if (g.blackbox) {
        fprintf(g.blackbox, "%llu,%s,%s,\"%s\"\n", (unsigned long long)now, name, sensor, detail);
        fflush(g.blackbox);
    }
    pthread_mutex_unlock(&ev_lock);
    printf("[hub] %-14s %-8s %s\n", name, sensor, detail);
    fflush(stdout);
}

/* ---------- JSON snapshot (shared by /dev/vehicle and TCP) ---------- */

static int render_json(char *buf, size_t size)
{
    uint64_t now = cockpit_now_us();
    pthread_mutex_lock(&g.lock);
    const float *sp = g.s[SENSOR_SPEED].values, *bt = g.s[SENSOR_BATTERY].values, *tp = g.s[SENSOR_TIRES].values;
    int n = snprintf(buf, size,
        "{\"type\":\"telemetry\",\"t_us\":%llu,\"uptime_s\":%.1f,"
        "\"speed_kmh\":%.1f,\"rpm\":%.0f,\"gear\":%d,"
        "\"battery_temp_c\":%.2f,\"soc_pct\":%.1f,\"battery_v\":%.1f,"
        "\"tire_psi\":[%.2f,%.2f,%.2f,%.2f],"
        "\"tamper_count\":%u,\"replay_count\":%u,\"thermal_warning\":%s,\"sensors\":[",
        (unsigned long long)now, (double)(now - g.start_us) / 1e6,
        sp[0], sp[1], (int)sp[2], bt[0], bt[1], bt[2], tp[0], tp[1], tp[2], tp[3],
        g.tamper_count, g.replay_count, g.thermal_warning ? "true" : "false");
    for (int i = 0; i < SENSOR_COUNT && n < (int)size; i++) {
        const struct sensor_state *s = &g.s[i];
        long age = !s->last_rx_us ? -1 : now > s->last_rx_us ? (long)((now - s->last_rx_us) / 1000) : 0;
        n += snprintf(buf + n, size - n,
            "%s{\"name\":\"%s\",\"state\":\"%s\",\"pid\":%d,\"priority\":%d,\"age_ms\":%ld,"
            "\"latency_us\":%llu,\"worst_latency_us\":%llu,\"reports\":%u,\"restarts\":%u,\"last_recovery_us\":%llu}",
            i ? "," : "", SENSOR_NAMES[i], STATE_NAMES[s->state], s->pid, SENSOR_PRIORITY[i], age,
            (unsigned long long)s->last_latency_us, (unsigned long long)s->worst_latency_us,
            s->reports, s->restarts, (unsigned long long)s->last_recovery_us);
    }
    pthread_mutex_unlock(&g.lock);
    if (n < (int)size) n += snprintf(buf + n, size - n, "]}\n");
    return n < (int)size ? n : (int)size - 1;
}

/* ---------- resource manager: read handler for `cat /dev/vehicle` ---------- */

static int io_read(resmgr_context_t *ctp, io_read_t *msg, RESMGR_OCB_T *ocb)
{
    int status = iofunc_read_verify(ctp, msg, ocb, NULL);
    if (status != EOK) return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;

    static char snap[JSON_MAX];
    static int snap_len;
    if (ocb->offset == 0) snap_len = render_json(snap, sizeof snap);   /* fresh snapshot per read-through */

    off_t off = ocb->offset;
    size_t want = _IO_READ_GET_NBYTES(msg);
    size_t n = off >= snap_len ? 0 : (size_t)(snap_len - off);
    if (n > want) n = want;
    ocb->offset += n;
    MsgReply(ctp->rcvid, (long)n, snap + off, n);
    return _RESMGR_NOREPLY;
}

/* ---------- private messages from sensors and the supervisor ---------- */

static void handle_report(message_context_t *ctp)
{
    const sensor_report_t *r = (const sensor_report_t *)ctp->msg;
    hub_reply_t rep = { 0 };
    uint64_t now = cockpit_now_us();

    if ((size_t)ctp->info.msglen < sizeof *r || r->sensor_id >= SENSOR_COUNT) {
        rep.status = EINVAL;
        MsgReply(ctp->rcvid, EOK, &rep, sizeof rep);
        return;
    }
    const char *name = SENSOR_NAMES[r->sensor_id];

    /* 1. Integrity: HMAC must match, and the claimed pid must be the real
     *    sender. ctp->info.pid comes from the kernel, so it cannot be spoofed. */
    if (!cockpit_verify(r) || r->pid != ctp->info.pid) {
        pthread_mutex_lock(&g.lock);
        g.tamper_count++;
        g.tamper_since_event++;
        int report = now - g.last_tamper_event_us > 1000000;   /* at most one event per second */
        uint32_t burst = g.tamper_since_event;
        if (report) { g.last_tamper_event_us = now; g.tamper_since_event = 0; }
        pthread_mutex_unlock(&g.lock);
        if (report)
            event(name, "TAMPER_BLOCKED", "forged packet from pid %d (claimed pid %d, value %.0f): %s; %u blocked",
                  ctp->info.pid, r->pid, r->values[0],
                  cockpit_verify(r) ? "pid mismatch" : "bad HMAC signature", burst);
        rep.status = EACCES;
        MsgReply(ctp->rcvid, EOK, &rep, sizeof rep);
        return;
    }

    pthread_mutex_lock(&g.lock);
    struct sensor_state *s = &g.s[r->sensor_id];
    char note[160] = "";

    if (r->pid != s->pid) {                     /* a new process for this sensor */
        if (s->pending_detect_us) {
            s->last_recovery_us = now - s->pending_detect_us;
            snprintf(note, sizeof note, "replacement pid %d delivering data %.3f ms after failure was detected",
                     r->pid, (double)s->last_recovery_us / 1000.0);
            s->pending_detect_us = 0;
        }
        s->pid = r->pid;
        s->last_seq = 0;
        s->watchdog_killed = 0;
    }
    /* 2. Freshness: sequence numbers only go up within one process. */
    if (r->seq <= s->last_seq) {
        uint32_t last = s->last_seq;
        g.replay_count++;
        pthread_mutex_unlock(&g.lock);
        event(name, "REPLAY_BLOCKED", "seq %u <= last %u from pid %d", r->seq, last, r->pid);
        rep.status = EALREADY;
        MsgReply(ctp->rcvid, EOK, &rep, sizeof rep);
        return;
    }

    enum sstate was = s->state;
    s->last_seq = r->seq;
    s->last_rx_us = now;
    s->reports++;
    memcpy(s->values, r->values, sizeof s->values);
    s->last_latency_us = now > r->sent_us ? now - r->sent_us : 0;
    if (s->last_latency_us > s->worst_latency_us) s->worst_latency_us = s->last_latency_us;
    s->state = ST_OK;
    rep.command = s->pending_cmd;
    s->pending_cmd = CMD_NONE;

    int thermal_change = 0;
    if (r->sensor_id == SENSOR_BATTERY) {
        if (!g.thermal_warning && r->values[0] > 55.0f) { g.thermal_warning = 1; thermal_change = 1; }
        else if (g.thermal_warning && r->values[0] < 50.0f) { g.thermal_warning = 0; thermal_change = -1; }
    }
    float temp = r->values[0];
    pthread_mutex_unlock(&g.lock);

    /* Reply first: the sensor is blocked until we do. */
    MsgReply(ctp->rcvid, EOK, &rep, sizeof rep);

    if (note[0]) event(name, "RECOVERED", "%s", note);
    else if (was == ST_DOWN) event(name, "ONLINE", "pid %d reporting", r->pid);
    else if (was == ST_STALE) event(name, "RESUMED", "pid %d reporting again", r->pid);
    if (thermal_change > 0) event(name, "THERMAL_WARNING", "battery %.1f C exceeds 55 C", temp);
    if (thermal_change < 0) event(name, "THERMAL_OK", "battery back to %.1f C", temp);
}

static void handle_supervisor(message_context_t *ctp)
{
    const sup_event_t *e = (const sup_event_t *)ctp->msg;
    MsgReply(ctp->rcvid, EOK, NULL, 0);
    if ((size_t)ctp->info.msglen < sizeof *e) return;

    if (e->event == SUP_HUB_STARTED) {
        event("hub", "HUB_RESTARTED", "previous hub pid %d died, back in %.3f ms",
              e->old_pid, (double)(e->respawn_us - e->detect_us) / 1000.0);
        return;
    }
    if (e->sensor_id >= SENSOR_COUNT) return;
    int st = e->wait_status;
    char cause[64];
    if (WIFSIGNALED(st)) snprintf(cause, sizeof cause, "killed by signal %d%s", WTERMSIG(st),
                                  WTERMSIG(st) == SIGSEGV ? " (SIGSEGV)" : WTERMSIG(st) == SIGKILL ? " (SIGKILL)" : "");
    else snprintf(cause, sizeof cause, "exited with %d", WEXITSTATUS(st));

    pthread_mutex_lock(&g.lock);
    struct sensor_state *s = &g.s[e->sensor_id];
    s->restarts++;
    s->pending_detect_us = e->detect_us;
    s->state = ST_RECOVERING;
    pthread_mutex_unlock(&g.lock);
    event(SENSOR_NAMES[e->sensor_id], "RESTARTED", "pid %d %s; supervisor respawned pid %d in %.3f ms",
          e->old_pid, cause, e->new_pid, (double)(e->respawn_us - e->detect_us) / 1000.0);
}

static int on_message(message_context_t *ctp, int code, unsigned flags, void *handle)
{
    (void)flags; (void)handle;
    switch (code) {
    case MSG_SENSOR_REPORT:    handle_report(ctp); break;
    case MSG_SUPERVISOR_EVENT: handle_supervisor(ctp); break;
    default:                   MsgError(ctp->rcvid, ENOSYS); break;
    }
    return 0;
}

/* ---------- watchdog thread: missed deadlines and hangs ---------- */

static void *watchdog_thread(void *arg)
{
    (void)arg;
    cockpit_set_fifo(WATCHDOG_PRIO);
    for (;;) {
        usleep(SENSOR_PERIOD_MS * 1000 / 2);
        for (int i = 0; i < SENSOR_COUNT; i++) {
            pthread_mutex_lock(&g.lock);
            /* Read the clock while holding the lock: on SMP the dispatch thread
             * can store a newer last_rx_us on the other core between an earlier
             * clock read and this check, and now - last_rx_us would wrap around. */
            uint64_t now = cockpit_now_us();
            struct sensor_state *s = &g.s[i];
            uint64_t age_ms = (s->last_rx_us && now > s->last_rx_us) ? (now - s->last_rx_us) / 1000 : 0;
            int went_stale = 0, kill_pid = 0;
            if (s->state == ST_OK && age_ms > SENSOR_STALE_MS) { s->state = ST_STALE; went_stale = 1; }
            if (s->state == ST_STALE && age_ms > SENSOR_HUNG_MS && !s->watchdog_killed && s->pid > 0) {
                s->watchdog_killed = 1;
                kill_pid = s->pid;
            }
            pthread_mutex_unlock(&g.lock);
            if (went_stale)
                event(SENSOR_NAMES[i], "DEADLINE_MISS", "no report for %llu ms (limit %d ms)",
                      (unsigned long long)age_ms, SENSOR_STALE_MS);
            if (kill_pid) {
                kill(kill_pid, SIGKILL);
                event(SENSOR_NAMES[i], "WATCHDOG_KILL", "pid %d silent for %llu ms, killed so it can be restarted",
                      kill_pid, (unsigned long long)age_ms);
            }
        }
    }
    return NULL;
}

/* ---------- telemetry thread: TCP :9090 to the Mac ---------- */

struct client { int fd; uint64_t ev_next; char in[256]; size_t inlen; };

static void spawn_rogue(const char *sensor)
{
    char path[PATH_MAX + 16];
    snprintf(path, sizeof path, "%s/rogue_ecu", g.bindir);
    char *const argv[] = { "rogue_ecu", (char *)sensor, "20", NULL };
    pid_t pid;
    if (posix_spawn(&pid, path, NULL, NULL, argv, NULL) == 0)
        event(sensor, "ATTACK_STARTED", "rogue ECU pid %d is injecting forged %s data", pid, sensor);
    else
        event(sensor, "ERROR", "could not start %s", path);
}

/* Commands: CRASH|FREEZE|DRIFT|SPOOF <sensor>, RESET */
static void handle_command(struct client *c, char *line)
{
    char verb[16] = "", target[16] = "";
    sscanf(line, "%15s %15s", verb, target);
    int id = target[0] ? sensor_from_name(target) : -1;
    uint32_t cmd = !strcasecmp(verb, "CRASH") ? CMD_CRASH : !strcasecmp(verb, "FREEZE") ? CMD_FREEZE
                 : !strcasecmp(verb, "DRIFT") ? CMD_DRIFT : !strcasecmp(verb, "RESET") ? CMD_RESET : CMD_NONE;
    int ok = 1;

    if (!strcasecmp(verb, "SPOOF")) {
        spawn_rogue(id >= 0 ? SENSOR_NAMES[id] : "speed");
    } else if (cmd == CMD_RESET) {
        pthread_mutex_lock(&g.lock);
        for (int i = 0; i < SENSOR_COUNT; i++) g.s[i].pending_cmd = CMD_RESET;
        pthread_mutex_unlock(&g.lock);
        event("all", "FAULT_RESET", "fault injection cleared");
    } else if (cmd != CMD_NONE && id >= 0) {
        pthread_mutex_lock(&g.lock);
        g.s[id].pending_cmd = cmd;
        pthread_mutex_unlock(&g.lock);
        event(SENSOR_NAMES[id], "FAULT_INJECTED", "%s requested from cockpit", verb);
    } else {
        ok = 0;
    }
    char ack[160];
    int n = snprintf(ack, sizeof ack, "{\"type\":\"ack\",\"command\":\"%s %s\",\"ok\":%s}\n",
                     verb, target, ok ? "true" : "false");
    send(c->fd, ack, (size_t)n, 0);
}

static void *telemetry_thread(void *arg)
{
    (void)arg;
    cockpit_set_fifo(TELEMETRY_PRIO);
    int ls = socket(AF_INET, SOCK_STREAM, 0);
    int one = 1;
    setsockopt(ls, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    struct sockaddr_in addr = { .sin_family = AF_INET, .sin_port = htons(COCKPIT_TCP_PORT),
                                .sin_addr.s_addr = htonl(INADDR_ANY) };
    if (ls == -1 || bind(ls, (struct sockaddr *)&addr, sizeof addr) == -1 || listen(ls, 4) == -1) {
        event("hub", "ERROR", "telemetry server on port %d failed: %s", COCKPIT_TCP_PORT, strerror(errno));
        return NULL;
    }
    event("hub", "TELEMETRY_UP", "streaming JSON lines on TCP port %d", COCKPIT_TCP_PORT);

    struct client cl[MAX_CLIENTS];
    for (int i = 0; i < MAX_CLIENTS; i++) cl[i].fd = -1;
    uint64_t next_frame = cockpit_now_us();
    char json[JSON_MAX];

    for (;;) {
        struct pollfd pf[MAX_CLIENTS + 1];
        pf[0] = (struct pollfd){ .fd = ls, .events = POLLIN };
        for (int i = 0; i < MAX_CLIENTS; i++) pf[i + 1] = (struct pollfd){ .fd = cl[i].fd, .events = POLLIN };
        uint64_t now = cockpit_now_us();
        int timeout = now >= next_frame ? 0 : (int)((next_frame - now) / 1000);
        poll(pf, MAX_CLIENTS + 1, timeout);

        if (pf[0].revents & POLLIN) {
            int fd = accept(ls, NULL, NULL);
            int slot = -1;
            for (int i = 0; i < MAX_CLIENTS && fd != -1; i++) if (cl[i].fd == -1) { slot = i; break; }
            if (slot >= 0) {
                pthread_mutex_lock(&ev_lock);
                uint64_t back = ev_seq > 20 ? ev_seq - 20 : 0;   /* replay recent history to new clients */
                pthread_mutex_unlock(&ev_lock);
                cl[slot] = (struct client){ .fd = fd, .ev_next = back };
                event("hub", "CLIENT_CONNECTED", "cockpit client %d connected", slot);
            } else if (fd != -1) {
                close(fd);
            }
        }
        for (int i = 0; i < MAX_CLIENTS; i++) {
            if (cl[i].fd == -1 || !(pf[i + 1].revents & (POLLIN | POLLHUP | POLLERR))) continue;
            ssize_t got = recv(cl[i].fd, cl[i].in + cl[i].inlen, sizeof cl[i].in - 1 - cl[i].inlen, 0);
            if (got <= 0) { close(cl[i].fd); cl[i].fd = -1; continue; }
            cl[i].inlen += (size_t)got;
            cl[i].in[cl[i].inlen] = '\0';
            char *nl;
            while ((nl = strchr(cl[i].in, '\n')) != NULL) {
                *nl = '\0';
                if (nl > cl[i].in && nl[-1] == '\r') nl[-1] = '\0';
                if (cl[i].in[0]) handle_command(&cl[i], cl[i].in);
                size_t rest = cl[i].inlen - (size_t)(nl + 1 - cl[i].in);
                memmove(cl[i].in, nl + 1, rest + 1);
                cl[i].inlen = rest;
            }
            if (cl[i].inlen >= sizeof cl[i].in - 1) cl[i].inlen = 0;   /* overlong line: drop */
        }

        now = cockpit_now_us();
        if (now < next_frame) continue;
        next_frame = now + TELEMETRY_MS * 1000;
        int jn = render_json(json, sizeof json);
        for (int i = 0; i < MAX_CLIENTS; i++) {
            if (cl[i].fd == -1) continue;
            int bad = 0;
            pthread_mutex_lock(&ev_lock);
            if (ev_seq - cl[i].ev_next > EVENT_RING) cl[i].ev_next = ev_seq - EVENT_RING;
            for (; cl[i].ev_next < ev_seq && !bad; cl[i].ev_next++) {
                const char *e = ev_ring[cl[i].ev_next % EVENT_RING];
                bad = send(cl[i].fd, e, strlen(e), 0) < 0;
            }
            pthread_mutex_unlock(&ev_lock);
            if (bad || send(cl[i].fd, json, (size_t)jn, 0) < 0) { close(cl[i].fd); cl[i].fd = -1; }
        }
    }
    return NULL;
}

/* ---------- main ---------- */

int main(int argc, char **argv)
{
    (void)argc;
    signal(SIGPIPE, SIG_IGN);
    signal(SIGCHLD, SIG_IGN);            /* rogue_ecu children reap themselves */
    g.start_us = cockpit_now_us();
    char tmp[PATH_MAX];
    snprintf(tmp, sizeof tmp, "%s", argv[0]);
    snprintf(g.bindir, sizeof g.bindir, "%s", dirname(tmp));

    mkdir(COCKPIT_DATA_DIR, 0755);
    struct stat st;
    int fresh = stat(COCKPIT_BLACKBOX, &st) != 0;
    g.blackbox = fopen(COCKPIT_BLACKBOX, "a");
    if (g.blackbox && fresh) fprintf(g.blackbox, "t_us,event,sensor,detail\n");

    cockpit_set_fifo(HUB_BASE_PRIO);

    dispatch_t *dpp = dispatch_create();
    if (dpp == NULL) { perror("dispatch_create"); return 1; }

    static resmgr_connect_funcs_t connect_funcs;
    static resmgr_io_funcs_t io_funcs;
    static iofunc_attr_t attr;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect_funcs, _RESMGR_IO_NFUNCS, &io_funcs);
    io_funcs.read = io_read;
    iofunc_attr_init(&attr, S_IFNAM | 0666, NULL, NULL);

    resmgr_attr_t rattr;
    memset(&rattr, 0, sizeof rattr);
    rattr.nparts_max = 1;
    rattr.msg_max_size = 2048;
    if (resmgr_attach(dpp, &rattr, COCKPIT_DEVICE, _FTYPE_ANY, 0, &connect_funcs, &io_funcs, &attr) == -1) {
        perror("resmgr_attach " COCKPIT_DEVICE);
        return 1;
    }
    if (message_attach(dpp, NULL, COCKPIT_MSG_BASE + 1, COCKPIT_MSG_LAST, on_message, NULL) == -1) {
        perror("message_attach");
        return 1;
    }

    pthread_t t;
    pthread_create(&t, NULL, watchdog_thread, NULL);
    pthread_create(&t, NULL, telemetry_thread, NULL);
    event("hub", "HUB_ONLINE", "pid %d serving %s", getpid(), COCKPIT_DEVICE);

    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    for (;;) {
        if ((ctp = dispatch_block(ctp)) == NULL) { perror("dispatch_block"); return 1; }
        dispatch_handler(ctp);
    }
}

#include "telltale.h"
#include "ledger.h"

struct location_ocb;
#define IOFUNC_OCB_T struct location_ocb
#include <sys/iofunc.h>
#include "ipc.h"

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <limits.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/procmgr.h>
#include <sys/stat.h>
#include <sys/syspage.h>
#include <unistd.h>

enum client { NAV, CLOUD, INSURER, SOS, UNKNOWN };
static const char *const client_name[] = {
    [NAV] = "navigation", [CLOUD] = "cloud", [INSURER] = "insurer",
    [SOS] = "sos", [UNKNOWN] = "unknown"
};

struct location_ocb {
    iofunc_ocb_t base;
    uid_t uid;
    uint64_t generation;
    off_t ledger_end;
};

/* The dispatch thread owns policy, fix, and receipts. The pulse thread owns the
 * crash latch and publishes the deadline atomically without waiting for dispatch. */
static iofunc_attr_t location_attr, control_attr, ledger_attr;
static struct tt_ledger ledger = {.fd = -1};
static enum tt_mode mode = TT_UNFOLLOW;
static struct tt_fix fix;
static uint64_t generation, served[UNKNOWN], refused[UNKNOWN];
static atomic_int_fast64_t sos_deadline;
static int events_fd = -1;
static uint64_t cycles_per_sec;

/* Receipt policy (bounds ledger growth). A receipt is a signed lease: it is
 * appended and fsynced BEFORE the first disclosure it covers, and it covers
 * later disclosures to the same client at the same precision until
 * RECEIPT_LEASE_MS elapses, the policy generation changes (any tightening of
 * the mode), or a new crash release starts. No location leaves the car
 * without a durable receipt naming the client and precision, yet a client
 * polling at 1 Hz costs one fsync per 30 s instead of one per second. Exact
 * per-client counts stay in /dev/location-ctl, and every disclosure event
 * carries the seq of the receipt that covers it. Leases live in memory only,
 * so a restarted guardian always starts with a fresh receipt. */
enum { RECEIPT_LEASE_MS = 30000 };
struct lease {
    bool active;
    uint64_t seq;
    uint64_t generation;
    int64_t sos_deadline;
    const char *precision;
    int64_t expires_ms; /* CLOCK_MONOTONIC */
};
static struct lease leases[UNKNOWN];

static enum client classify(uid_t uid)
{
    switch (uid) {
    case TT_NAV: return NAV;
    case TT_CLOUD: return CLOUD;
    case TT_INSURER: return INSURER;
    case TT_SOS: return SOS;
    default: return UNKNOWN;
    }
}

static void log_refusal(enum client client, const char *reason)
{
    if (client < UNKNOWN)
        ++refused[client];
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0) {
        perror("clock_gettime for refusal");
        return;
    }
    tt_event(events_fd,
             "{\"type\":\"refusal\",\"client\":\"%s\",\"reason\":\"%s\",\"ts_ms\":%" PRId64 "}",
             client_name[client], reason, now);
}

static bool sos_released(void)
{
    int64_t deadline = atomic_load(&sos_deadline);
    if (deadline == 0)
        return false;
    int64_t now = tt_ms(CLOCK_MONOTONIC);
    if (now < 0) {
        perror("clock_gettime for SOS");
        return true; /* An already-released SOS must survive a clock read failure. */
    }
    return now < deadline;
}

static enum tt_mode load_mode(void)
{
    for (enum tt_mode candidate = TT_UNFOLLOW; candidate < TT_MODE_COUNT; ++candidate) {
        const char *name = tt_mode_name[candidate];
        size_t len = strlen(name);
        char bytes[16];
        if (tt_load(TT_MODE_FILE, bytes, len + 1) == 0 &&
            memcmp(bytes, name, len) == 0 && bytes[len] == '\n')
            return candidate;
    }
    fprintf(stderr, "locd: mode missing or invalid, using unfollow\n");
    return TT_UNFOLLOW;
}

static int change_mode(enum tt_mode next)
{
    char text[16];
    int len = snprintf(text, sizeof text, "%s\n", tt_mode_name[next]);
    if (len < 0 || (size_t)len >= sizeof text)
        return EOVERFLOW;

    /* Tighten in memory before touching storage. Loosening always needs a saved
     * policy first. A failed tighter write shuts down ordinary egress in this process. */
    enum tt_mode previous = mode;
    if (next < previous)
        mode = next;
    int result = tt_store(TT_MODE_FILE, text, (size_t)len, true);
    if (result == -1) {
        int err = errno;
        perror("persist location mode");
        if (next < previous) {
            mode = TT_UNFOLLOW;
            if (previous != TT_UNFOLLOW)
                ++generation;
            leases[CLOUD].active = false;
            tt_event(events_fd, "{\"type\":\"mode\",\"mode\":\"%s\"}", tt_mode_name[mode]);
        }
        return err;
    }

    mode = next;
    /* Only unfollow permanently revokes open cloud handles; sharing -> discreet
     * downgrades open cloud handles seamlessly to city precision on next read. */
    if (next == TT_UNFOLLOW && previous != TT_UNFOLLOW)
        ++generation;
    if (next != previous)
        leases[CLOUD].active = false;
    tt_event(events_fd, "{\"type\":\"mode\",\"mode\":\"%s\"}", tt_mode_name[mode]);
    return EOK;
}

static struct location_ocb *alloc_ocb(resmgr_context_t *ctp, iofunc_attr_t *attr)
{
    (void)ctp;
    (void)attr;
    return calloc(1, sizeof(struct location_ocb));
}

static void free_ocb(struct location_ocb *ocb)
{
    free(ocb);
}

static int open_device(resmgr_context_t *ctp, io_open_t *msg, RESMGR_HANDLE_T *handle, void *extra)
{
    (void)extra;
    iofunc_attr_t *attr = handle;
    uid_t uid;
    int status = tt_client_uid(ctp->info.scoid, &uid);
    if (status != EOK)
        return status;

    if (attr == &location_attr) {
        bool metadata_only = (msg->connect.subtype == _IO_CONNECT_COMBINE ||
                              msg->connect.subtype == _IO_CONNECT_COMBINE_CLOSE) &&
                             (msg->connect.ioflag & (_IO_FLAG_RD | _IO_FLAG_WR)) == 0;
        enum client client = classify(uid);
        if (client == UNKNOWN) {
            if (!metadata_only || !tt_driver(uid)) {
                if (msg->connect.subtype == _IO_CONNECT_OPEN &&
                    (msg->connect.ioflag & _IO_FLAG_RD) != 0)
                    log_refusal(client, "unknown-app");
                return EACCES;
            }
        } else if (client == CLOUD && mode == TT_UNFOLLOW) {
            if (msg->connect.subtype == _IO_CONNECT_OPEN)
                log_refusal(client, "unfollow");
            return EACCES;
        }
    } else if (!tt_driver(uid)) {
        return EACCES;
    }

    status = iofunc_open(ctp, msg, attr, NULL, NULL);
    if (status != EOK)
        return status;
    struct location_ocb *ocb = alloc_ocb(ctp, attr);
    if (ocb == NULL)
        return ENOMEM;
    ocb->uid = uid;
    ocb->generation = generation;
    ocb->ledger_end = ledger.chain.size;
    status = iofunc_ocb_attach(ctp, msg, (iofunc_ocb_t *)ocb, attr, NULL);
    if (status != EOK)
        free_ocb(ocb);
    return status;
}

static int read_reply(resmgr_context_t *ctp, struct location_ocb *ocb, const char *data, size_t n)
{
    if (MsgReply(ctp->rcvid, (long)n, data, n) == -1) {
        if (errno != ESRCH)
            perror("reply to Telltale read");
    } else {
        ocb->base.offset += (off_t)n;
    }
    return _RESMGR_NOREPLY;
}

static int read_ledger(resmgr_context_t *ctp, struct location_ocb *ocb, size_t want)
{
    if (!ledger.writable)
        return EIO;
    if (ocb->base.offset >= ocb->ledger_end || want == 0)
        return read_reply(ctp, ocb, NULL, 0);

    char buffer[4096];
    off_t remaining = ocb->ledger_end - ocb->base.offset;
    if (want > sizeof buffer)
        want = sizeof buffer;
    if ((off_t)want > remaining)
        want = (size_t)remaining;

    ssize_t n;
    do {
        n = pread(ledger.fd, buffer, want, ocb->base.offset);
    } while (n == -1 && errno == EINTR);
    if (n < 0)
        return errno;
    if (n == 0)
        return EIO;
    return read_reply(ctp, ocb, buffer, (size_t)n);
}

static int read_control(resmgr_context_t *ctp, struct location_ocb *ocb, size_t want)
{
    char buffer[512];
    bool has_fix = tt_valid_fix(&fix);
    int n = snprintf(buffer, sizeof buffer,
                     "mode=%s sos_released=%d fix=%d lat=%.6f lon=%.6f kmh=%d trip=%u ignition=%u\n"
                     "navigation served=%" PRIu64 " refused=%" PRIu64 "\n"
                     "cloud served=%" PRIu64 " refused=%" PRIu64 "\n"
                     "insurer served=%" PRIu64 " refused=%" PRIu64 "\n"
                     "sos served=%" PRIu64 " refused=%" PRIu64 "\n",
                     tt_mode_name[mode], sos_released(), has_fix, fix.lat_e6 / 1e6,
                     fix.lon_e6 / 1e6, fix.kmh, fix.trip, (unsigned)fix.ignition,
                     served[NAV], refused[NAV], served[CLOUD], refused[CLOUD],
                     served[INSURER], refused[INSURER], served[SOS], refused[SOS]);
    if (n < 0 || (size_t)n >= sizeof buffer)
        return EOVERFLOW;
    if (ocb->base.offset >= n)
        return read_reply(ctp, ocb, NULL, 0);
    size_t offset = (size_t)ocb->base.offset;
    size_t remaining = (size_t)n - offset;
    return read_reply(ctp, ocb, buffer + offset, want < remaining ? want : remaining);
}

/* Returns 0 with *seq set once a durable receipt covers this disclosure. */
static int cover_disclosure(enum client client, const char *precision, const char *data,
                            int64_t now, uint64_t *seq)
{
    struct lease *lease = &leases[client];
    int64_t mono = tt_ms(CLOCK_MONOTONIC);
    int64_t deadline = atomic_load(&sos_deadline);
    if (lease->active && ledger.writable && mono >= 0 && mono < lease->expires_ms &&
        lease->generation == generation && lease->sos_deadline == deadline &&
        strcmp(lease->precision, precision) == 0) {
        *seq = lease->seq;
        return 0;
    }

    lease->active = false;
    uint64_t next = ledger.chain.entries;
    if (tt_receipt(&ledger, now, client_name[client], precision, data) == -1)
        return -1;
    ledger_attr.nbytes = ledger.chain.size;
    /* Without a monotonic time the lease cannot expire, so cover only this one. */
    if (mono >= 0)
        *lease = (struct lease){
            .active = true, .seq = next, .generation = generation, .sos_deadline = deadline,
            .precision = precision, .expires_ms = mono + RECEIPT_LEASE_MS
        };
    *seq = next;
    return 0;
}

static int read_location(resmgr_context_t *ctp, struct location_ocb *ocb, size_t want)
{
    enum client client = classify(ocb->uid);
    if (client == UNKNOWN) {
        log_refusal(client, "unknown-app");
        return EACCES;
    }
    if (client == CLOUD && ocb->generation != generation) {
        log_refusal(client, "revoked");
        return EACCES;
    }
    if (client == CLOUD && mode == TT_UNFOLLOW) {
        log_refusal(client, "unfollow");
        return EACCES;
    }
    if (client == SOS && !sos_released()) {
        log_refusal(client, "dormant");
        return EACCES;
    }
    if (ocb->base.offset != 0 || want == 0)
        return read_reply(ctp, ocb, NULL, 0);
    if (!tt_valid_fix(&fix))
        return EAGAIN;

    double lat = fix.lat_e6 / 1e6;
    double lon = fix.lon_e6 / 1e6;
    char data[96], text[128];
    const char *precision = "exact";
    int n;
    if (client == NAV)
        n = snprintf(data, sizeof data, "%.6f,%.6f %dkm/h", lat, lon, fix.kmh);
    else if (client == INSURER) {
        precision = "speed";
        n = snprintf(data, sizeof data, "%dkm/h", fix.kmh);
    } else if (client == CLOUD && mode == TT_DISCREET) {
        precision = "city";
        n = snprintf(data, sizeof data, "%.1f,%.1f", lat, lon);
    } else
        n = snprintf(data, sizeof data, "%.6f,%.6f", lat, lon);
    if (n < 0 || (size_t)n >= sizeof data)
        return EOVERFLOW;

    n = snprintf(text, sizeof text, "%s %s\n", precision, data);
    if (n < 0 || (size_t)n >= sizeof text)
        return EOVERFLOW;
    if (want < (size_t)n || ctp->info.dstmsglen < n)
        return EMSGSIZE; /* Avoid splitting a disclosure across changes in policy. */

    if (client != NAV) {
        /* Navigation stays inside the car, so only leaving flows need receipts. */
        int64_t now = tt_ms(CLOCK_REALTIME);
        uint64_t seq;
        if (cover_disclosure(client, precision, data, now, &seq) == -1) {
            if (client != SOS)
                return EIO;
            fprintf(stderr, "locd: releasing SOS with receipt storage unavailable\n");
        } else {
            tt_event(events_fd, "{\"type\":\"disclosure\",\"seq\":%" PRIu64
                     ",\"client\":\"%s\",\"precision\":\"%s\",\"ts_ms\":%" PRId64 "}",
                     seq, client_name[client], precision, now);
        }
    }
    ++served[client];
    return read_reply(ctp, ocb, text, (size_t)n);
}

static int read_device(resmgr_context_t *ctp, io_read_t *msg, struct location_ocb *ocb)
{
    uid_t uid;
    int status = tt_client_uid(ctp->info.scoid, &uid);
    if (status != EOK)
        return status;
    iofunc_attr_t *attr = ocb->base.attr;
    if ((attr == &location_attr && uid != ocb->uid) ||
        (attr != &location_attr && !tt_driver(uid)))
        return EACCES;

    status = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    if (status != EOK)
        return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE)
        return ENOSYS;
    if (ocb->base.offset < 0)
        return EINVAL;

    uint64_t requested = _IO_READ_GET_NBYTES(msg);
    size_t want = requested > SIZE_MAX ? SIZE_MAX : (size_t)requested;
    if (attr == &ledger_attr)
        return read_ledger(ctp, ocb, want);
    if (attr == &control_attr)
        return read_control(ctp, ocb, want);
    return read_location(ctp, ocb, want);
}

static int write_control(resmgr_context_t *ctp, io_write_t *msg, struct location_ocb *ocb)
{
    if (ocb->base.attr != &control_attr)
        return EBADF;
    uid_t uid;
    int status = tt_client_uid(ctp->info.scoid, &uid);
    if (status != EOK)
        return status;
    if (!tt_driver(uid))
        return EACCES;
    status = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    if (status != EOK)
        return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE || msg->i.type != _IO_WRITE)
        return ENOSYS;

    char command[32];
    uint64_t want = _IO_WRITE_GET_NBYTES(msg);
    if (want == 0 || want >= sizeof command)
        return EINVAL;
    ssize_t n = resmgr_msgget(ctp, command, (size_t)want, sizeof msg->i);
    if (n < 0)
        return errno;
    if ((uint64_t)n != want || memchr(command, '\0', (size_t)n))
        return EINVAL;
    size_t len = (size_t)n;
    if (command[len - 1] == '\n')
        --len;
    command[len] = '\0';

    static const char *const commands[] = {
        [TT_UNFOLLOW] = "unfollow on", [TT_DISCREET] = "unfollow discreet",
        [TT_SHARING] = "unfollow off"
    };
    for (enum tt_mode next = TT_UNFOLLOW; next < TT_MODE_COUNT; ++next) {
        if (strcmp(command, commands[next]) == 0) {
            status = change_mode(next);
            if (status != EOK)
                return status;
            _IO_SET_WRITE_NBYTES(ctp, n);
            return EOK;
        }
    }
    return EINVAL;
}

static int receive_fix(message_context_t *ctp, int code, unsigned flags, void *handle)
{
    (void)code;
    (void)flags;
    (void)handle;
    uid_t uid;
    int status = tt_client_uid(ctp->info.scoid, &uid);
    if (status == EOK && uid != TT_GNSS)
        status = EACCES;
    if (status == EOK && (ctp->info.srcmsglen != sizeof fix || ctp->info.msglen != sizeof fix))
        status = EINVAL;
    if (status == EOK) {
        struct tt_fix incoming;
        memcpy(&incoming, ctp->msg, sizeof incoming);
        if (!tt_valid_fix(&incoming)) {
            status = EINVAL;
        } else {
            fix = incoming;
            if (tt_store(TT_FIX_FILE, &fix, sizeof fix, false) == -1)
                perror("cache last GNSS fix");
        }
    }
    tt_reply(ctp->rcvid, status);
    return 0;
}

struct crash_latch {
    uint64_t cycles;
    int64_t deadline_ms;
};

static struct crash_latch last_crash;

static void release_sos(const struct _pulse *pulse)
{
    uid_t uid;
    int status = tt_client_uid(pulse->scoid, &uid);
    if (status != EOK || uid != TT_CRASHD)
        return;

    uint64_t start = (uintptr_t)pulse->value.sival_ptr;
    if (start == 0 || start <= last_crash.cycles)
        return;
    int64_t now = tt_ms(CLOCK_MONOTONIC);
    if (now < 0) {
        perror("clock_gettime for crash release");
        return;
    }

    /* Publish SOS release in memory and sample ClockCycles() immediately so
     * filesystem I/O cannot delay emergency release or inflate latency_us. */
    last_crash = (struct crash_latch){.cycles = start, .deadline_ms = now + 60000};
    atomic_store(&sos_deadline, last_crash.deadline_ms);
    uint64_t end = ClockCycles();
    int64_t delta = end >= start && end - start <= INT64_MAX ? (int64_t)(end - start) : 0;
    int64_t latency = (int64_t)((long double)delta * 1000000 / cycles_per_sec);

    if (tt_store(TT_CRASH_FILE, &last_crash, sizeof last_crash, false) == -1)
        perror("cache crash release");

    int64_t timestamp = tt_ms(CLOCK_REALTIME);
    if (timestamp < 0) {
        perror("clock_gettime for crash event");
        return;
    }
    tt_event(events_fd, "{\"type\":\"crash\",\"latency_us\":%" PRId64
             ",\"ts_ms\":%" PRId64 "}", latency, timestamp);
    fprintf(stderr, "locd: pulse to SOS release %" PRId64 " us (QEMU emulated, A/B only)\n", latency);
}

static void *crash_loop(void *arg)
{
    const name_attach_t *channel = arg;
    /* Pin to CPU 0 (matching crashd) per QNX 8.0 SMP ClockCycles() guidance. */
    if (ThreadCtl(_NTO_TCTL_RUNMASK, (void *)(uintptr_t)0x01) == -1) {
        perror("pin crash thread to CPU 0");
        exit(EXIT_FAILURE);
    }
    for (;;) {
        union {
            struct _pulse pulse;
            struct tt_crash_ack ack;
        } input;
        struct _msg_info info;
        rcvid_t rcvid = MsgReceive(channel->chid, &input, sizeof input, &info);
        if (rcvid == -1) {
            if (errno == EINTR)
                continue;
            perror("receive crash pulse");
            exit(EXIT_FAILURE);
        }
        if (rcvid == 0) {
            if (input.pulse.code == TT_PULSE_CRASH)
                release_sos(&input.pulse);
            else
                tt_disconnect(&input.pulse);
            continue;
        }

        uid_t uid;
        int status = tt_client_uid(info.scoid, &uid);
        if (status == EOK && uid != TT_CRASHD)
            status = EACCES;
        if (status == EOK) {
            if (info.srcmsglen != sizeof input.ack || info.msglen != sizeof input.ack ||
                input.ack.type != TT_MSG_CRASH_ACK)
                status = EINVAL;
            else if (input.ack.cycles != last_crash.cycles)
                status = EAGAIN;
        }
        tt_reply(rcvid, status);
    }
}

static int start_pulse_thread(name_attach_t *channel)
{
    pthread_attr_t attr;
    int status = pthread_attr_init(&attr);
    if (status != EOK)
        return status;
    struct sched_param priority = {.sched_priority = TT_CRASH_PRIO};
    status = pthread_attr_setinheritsched(&attr, PTHREAD_EXPLICIT_SCHED);
    if (status == EOK)
        status = pthread_attr_setschedpolicy(&attr, SCHED_FIFO);
    if (status == EOK)
        status = pthread_attr_setschedparam(&attr, &priority);
    pthread_t thread;
    if (status == EOK)
        status = pthread_create(&thread, &attr, crash_loop, channel);
    int cleanup = pthread_attr_destroy(&attr);
    return status == EOK ? cleanup : status;
}

static int attach_devices(dispatch_t *dispatch)
{
    static resmgr_connect_funcs_t connect;
    static resmgr_io_funcs_t io;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect, _RESMGR_IO_NFUNCS, &io);
    connect.open = open_device;
    io.read = read_device;
    io.write = write_control;
    /* The default handlers use this mount to release extended open-control blocks. */
    static iofunc_funcs_t allocators = {
        .nfuncs = _IOFUNC_NFUNCS, .ocb_calloc = alloc_ocb, .ocb_free = free_ocb
    };
    static iofunc_mount_t mount = {.funcs = &allocators};

    struct device {
        const char *path;
        iofunc_attr_t *attr;
        mode_t mode;
    } devices[] = {
        {TT_LOCATION, &location_attr, 0444},
        {TT_CONTROL, &control_attr, 0666},
        {TT_LEDGER, &ledger_attr, 0444}
    };
    resmgr_attr_t res = {.nparts_max = 1, .msg_max_size = 2048};
    for (size_t i = 0; i < sizeof devices / sizeof devices[0]; ++i) {
        iofunc_attr_init(devices[i].attr, S_IFREG | devices[i].mode, NULL, NULL);
        devices[i].attr->mount = &mount;
        if (resmgr_attach(dispatch, &res, devices[i].path, _FTYPE_ANY, 0,
                          &connect, &io, devices[i].attr) == -1)
            return -1;
    }
    ledger_attr.nbytes = ledger.chain.size;
    return 0;
}

static int run(int ready_fd)
{
    mode = load_mode();
    struct tt_fix cached;
    if (tt_load(TT_FIX_FILE, &cached, sizeof cached) == 0) {
        if (tt_valid_fix(&cached))
            fix = cached;
    } else if (errno != ENOENT)
        perror("restore last GNSS fix");
    struct crash_latch saved;
    if (tt_load(TT_CRASH_FILE, &saved, sizeof saved) == 0) {
        if (saved.cycles != 0 && saved.deadline_ms > 0) {
            last_crash = saved;
            atomic_store(&sos_deadline, last_crash.deadline_ms);
        }
    } else if (errno != ENOENT)
        perror("restore crash release");

    int status = tt_ledger_open(&ledger);
    if (status == 1)
        fprintf(stderr, "locd: ledger verification failed at entry %" PRIu64 "\n", ledger.chain.entries);
    else if (status == -1)
        perror("open or verify receipt ledger");
    else
        fprintf(stderr, "locd: verified %" PRIu64 " persisted receipts\n", ledger.chain.entries);

    events_fd = open(TT_EVENT_FILE, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW);
    if (events_fd == -1) {
        perror("open Telltale event log");
        return EXIT_FAILURE;
    }

    cycles_per_sec = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    if (cycles_per_sec == 0) {
        fprintf(stderr, "locd: missing ClockCycles frequency\n");
        return EXIT_FAILURE;
    }
    dispatch_t *dispatch = dispatch_create();
    if (dispatch == NULL || attach_devices(dispatch) == -1) {
        perror("attach location devices");
        return EXIT_FAILURE;
    }
    message_attr_t options = {.nparts_max = 1, .msg_max_size = 2048};
    if (message_attach(dispatch, &options, TT_MSG_FIX, TT_MSG_FIX, receive_fix, NULL) == -1 ||
        name_attach(dispatch, TT_GNSS_NAME, 0) == NULL) {
        perror("attach GNSS input");
        return EXIT_FAILURE;
    }
    name_attach_t *crash = tt_fixed_channel(TT_PULSE_NAME);
    dispatch_context_t *context = dispatch_context_alloc(dispatch);
    if (crash == NULL || context == NULL) {
        perror("allocate location dispatch context");
        return EXIT_FAILURE;
    }
    status = start_pulse_thread(crash);
    if (status == EOK)
        status = procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_AOP_DENY |
                                 PROCMGR_AOP_LOCK | PROCMGR_AID_EOL);
    if (status != EOK) {
        fprintf(stderr, "locd: configure crash thread or drop abilities: %s\n", strerror(status));
        return EXIT_FAILURE;
    }

    /* FIFO 25 (ARCHITECTURE section 3) is the dispatch thread's base priority.
     * The resource-manager channel deliberately keeps QNX message-driven
     * priority inheritance: MsgReceive runs this thread at the sender's
     * priority, so a FIFO 35 SOS read is served at 35 and an OTHER 10 cloud
     * read at 10, where it cannot preempt gnss_sim (20). pidin therefore shows
     * this thread at the priority of the last sender (10, 20, 35 ...). Only
     * the crash channel is _NTO_CHF_FIXED_PRIORITY, pinning its thread at 40. */
    int policy;
    struct sched_param priority;
    status = pthread_getschedparam(pthread_self(), &policy, &priority);
    if (status != EOK) {
        fprintf(stderr, "locd: read dispatch scheduling: %s\n", strerror(status));
        return EXIT_FAILURE;
    }
    if (policy != SCHED_FIFO || priority.sched_priority != TT_LOC_PRIO) {
        fprintf(stderr, "locd: dispatch thread requires FIFO priority %d\n", TT_LOC_PRIO);
        return EXIT_FAILURE;
    }
    fprintf(stderr, "locd: ready pid=%d mode=%s dispatch_base=%d FIFO\n",
            getpid(), tt_mode_name[mode], priority.sched_priority);

    struct tt_ready ready = {.ms = tt_ms(CLOCK_MONOTONIC), .mode = mode};
    if (ready.ms < 0 || tt_close(ready_fd, tt_write_all(ready_fd, &ready, sizeof ready)) == -1) {
        perror("notify supervisor of guardian readiness");
        return EXIT_FAILURE;
    }
    for (;;) {
        dispatch_context_t *next = dispatch_block(context);
        if (next == NULL) {
            if (errno == EINTR)
                continue;
            perror("dispatch_block");
            return EXIT_FAILURE;
        }
        context = next;
        if (dispatch_handler(context) == -1 && errno != ESRCH)
            perror("dispatch_handler");
    }
}

int main(int argc, char **argv)
{
    if (argc != 2)
        return EXIT_FAILURE;
    char *end;
    errno = 0;
    long fd = strtol(argv[1], &end, 10);
    if (errno != 0 || end == argv[1] || *end != '\0' || fd < 3 || fd > INT_MAX)
        return EXIT_FAILURE;
    return run((int)fd);
}

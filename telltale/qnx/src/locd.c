#include "telltale.h"
#include "ledger.h"
#include "sos_msg.h"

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
#include <stdarg.h>
#include <string.h>
#include <sys/procmgr.h>
#include <sys/stat.h>
#include <sys/syspage.h>
#include <signal.h>
#include <unistd.h>
#include <sys/slog.h>

enum client { NAV, CLOUD, INSURER, SOS, UNKNOWN };
static const char *const client_name[] = {
    [NAV] = "navigation", [CLOUD] = "cloud", [INSURER] = "insurer",
    [SOS] = "sos", [UNKNOWN] = "unknown"
};

struct location_ocb {
    iofunc_ocb_t base;
    uid_t uid;
    uint64_t generation;
    uint64_t sos_cycles_served;
    off_t ledger_end;
};

/* The dispatch thread owns policy, receipts, and proof counters. fix_lock and
 * sos_lock use PTHREAD_PRIO_INHERIT so the FIFO-40 crash thread wakes blocked
 * SOS readers immediately without priority inversion or lost wake-ups. */
static iofunc_attr_t location_attr, control_attr, ledger_attr;
static iofunc_attr_t confirm_attr; /* C1 */
static struct tt_ledger ledger = {.fd = -1};
static struct tt_proof proof;
static enum tt_mode mode = TT_UNFOLLOW;
static struct tt_fix fix;
static uint64_t generation, served[UNKNOWN], refused[UNKNOWN];
static atomic_uint_fast64_t sos_async_served;
static atomic_int_fast64_t sos_deadline;
static int events_fd = -1;
static int self_coid = -1;
static int sos_pulse_code = -1;
static int crash_note_code = -1; /* SOS-load fix: crash-thread file I/O moved to dispatch */
static uint64_t cycles_per_sec;
static pthread_mutex_t fix_lock, sos_lock;

enum { SOS_WAITERS_MAX = 8 };
struct sos_waiter {
    bool active;
    bool on_crash_channel; /* SOS-load fix: parked by TT_MSG_SOS_WAIT, no OCB */
    uint64_t served;       /* crash cycles this channel waiter already has */
    rcvid_t rcvid;
    struct location_ocb *ocb;
    size_t want;
    size_t dstmsglen;
};
static struct sos_waiter sos_waiters[SOS_WAITERS_MAX];

struct refusal_window {
    bool active;
    int64_t expires_ms; /* CLOCK_MONOTONIC */
    uint64_t pending;
};
static struct refusal_window refusal_windows[UNKNOWN + 1];

/* C1: a loosening of privacy (to sharing, or unfollow -> discreet) is never
 * applied on request. locd signs a driver|mode-request receipt and holds it
 * here until kernel-verified uid 205 (the in-car console) confirms it on
 * /dev/location-confirm. A one-shot CLOCK_MONOTONIC timer delivers a pulse to
 * this dispatch channel after TT_PENDING_MS, so expiry needs no polling. The
 * hold lives in memory only: if locd dies, the restarted guardian signs the
 * request as expired and stays at the last signed mode (fail closed). */
struct pending_request {
    bool active;
    bool refusal_signed;  /* at most one signed confirm refusal per request */
    enum tt_mode target;
    uint64_t seq;         /* seq of the driver|mode-request receipt */
    int64_t since_ts_ms;  /* CLOCK_REALTIME, for the API */
    int64_t expires_ms;   /* CLOCK_MONOTONIC */
    bool obd;             /* G1-C6: an OBD unblock request instead of a mode */
    unsigned obd_uid;
};
static struct pending_request pending;
static timer_t pending_timer;
static uint64_t confirm_refused;

/* C1/F03: the counts of an open refusal window are mirrored to the runtime
 * directory, so a SIGKILLed guardian signs them on restart instead of losing
 * them from the "since Unfollow" proof. */
struct saved_refusals {
    uint64_t pending[UNKNOWN + 1];
};

static void save_refusal_windows(void)
{
    struct saved_refusals saved = {0};
    bool any = false;
    for (size_t c = 0; c <= UNKNOWN; ++c) {
        saved.pending[c] = refusal_windows[c].active ? refusal_windows[c].pending : 0;
        any = any || saved.pending[c] != 0;
    }
    if (!any) {
        if (tt_unlink(TT_REFUSAL_FILE) == -1)
            perror("clear saved refusal windows");
    } else if (tt_store(TT_REFUSAL_FILE, &saved, sizeof saved, false) == -1) {
        perror("save refusal windows");
    }
}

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

static void flush_refusal_window(enum client client, int64_t now_rt)
{
    struct refusal_window *w = &refusal_windows[client];
    if (!w->active || w->pending == 0) {
        w->active = false;
        w->pending = 0;
        return;
    }
    if (ledger.writable && now_rt >= 0) {
        char data[48];
        int n = snprintf(data, sizeof data, "%s:%" PRIu64, client_name[client], w->pending);
        if (n > 0 && (size_t)n < sizeof data) {
            if (tt_receipt(&ledger, now_rt, "guardian", "refused", data) == 0)
                ledger_attr.nbytes = ledger.chain.size;
            else
                perror("record coalesced refusal receipt");
        }
    }
    w->active = false;
    w->pending = 0;
    save_refusal_windows(); /* C1 */
}

static void flush_refusals(bool force)
{
    int64_t mono = tt_ms(CLOCK_MONOTONIC);
    int64_t now_rt = tt_ms(CLOCK_REALTIME);
    for (size_t c = 0; c <= UNKNOWN; ++c) {
        struct refusal_window *w = &refusal_windows[c];
        if (!w->active)
            continue;
        if (force || (mono >= 0 && mono >= w->expires_ms))
            flush_refusal_window((enum client)c, now_rt);
    }
}

static void record_refusal_ledger(enum client client, int64_t now_rt)
{
    if (!ledger.writable || now_rt < 0)
        return;
    int64_t mono = tt_ms(CLOCK_MONOTONIC);
    struct refusal_window *w = &refusal_windows[client];
    if (w->active && mono >= 0 && mono >= w->expires_ms)
        flush_refusal_window(client, now_rt);
    if (!w->active) {
        char data[48];
        int n = snprintf(data, sizeof data, "%s:1", client_name[client]);
        if (n > 0 && (size_t)n < sizeof data) {
            if (tt_receipt(&ledger, now_rt, "guardian", "refused", data) == 0)
                ledger_attr.nbytes = ledger.chain.size;
            else
                perror("record refusal receipt");
        }
        if (mono >= 0) {
            w->active = true;
            w->expires_ms = mono + RECEIPT_LEASE_MS;
            w->pending = 0;
        }
    } else {
        ++w->pending;
        save_refusal_windows(); /* C1 */
    }
}

static void log_refusal(enum client client, const char *reason)
{
    if (client < UNKNOWN)
        ++refused[client];
    if (proof.has_unfollow)
        ++proof.refused;
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0) {
        perror("clock_gettime for refusal");
        return;
    }
    record_refusal_ledger(client, now);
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

static int record_mode_receipt(enum tt_mode next)
{
    if (!ledger.writable)
        return 0;
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0)
        return -1;
    uint64_t seq = ledger.chain.entries;
    if (tt_receipt(&ledger, now, "driver", "mode", tt_mode_name[next]) == -1)
        return -1;
    ledger_attr.nbytes = ledger.chain.size;
    if (next == TT_UNFOLLOW) {
        proof.has_unfollow = true;
        proof.since_seq = seq;
        proof.since_ts_ms = now;
        proof.refused = 0;
        proof.cloud_disclosures = 0;
    } else {
        /* C1/F03: a signed loosening closes the unfollow window, exactly as
         * tt_ledger_scan() replays it after a restart. */
        proof.has_unfollow = false;
    }
    proof.last_mode = (int)next;
    return 0;
}

static int change_mode(enum tt_mode next)
{
    char text[16];
    int len = snprintf(text, sizeof text, "%s\n", tt_mode_name[next]);
    if (len < 0 || (size_t)len >= sizeof text)
        return EOVERFLOW;

    flush_refusals(true);

    enum tt_mode previous = mode;
    if (next > previous) {
        /* C1: only confirm_pending() reaches this, after uid 205 confirmed. The
         * signed receipt is durable BEFORE the policy file changes, so storage
         * can never hold a loosening the ledger does not show. If the store
         * then fails, the restart check sees file < ledger and re-signs the
         * stricter mode. */
        if (!ledger.writable)
            return EIO;
        if (record_mode_receipt(next) == -1) {
            int err = errno;
            perror("record location mode receipt");
            return err != 0 ? err : EIO;
        }
        if (tt_store(TT_MODE_FILE, text, (size_t)len, true) == -1) {
            int err = errno;
            perror("persist location mode");
            return err;
        }
        mode = next;
        leases[CLOUD].active = false;
        tt_event(events_fd, "{\"type\":\"mode\",\"mode\":\"%s\"}", tt_mode_name[mode]);
        return EOK;
    }

    /* Tighten in memory before touching storage. */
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

    if (record_mode_receipt(next) == -1)
        perror("record location mode receipt"); /* tightening still applies */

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

/* ---- C1: pending loosening, in-car confirm, cancel, expiry ---- */

/* Q-DQ: an "expired" event says why: "timeout" (15 s passed) or "restart"
 * (the guardian that held it died; the new one voids it). */
static void emit_mode_request(const char *status, enum tt_mode target, uint64_t seq, int64_t ts,
                              const char *cause)
{
    if (cause != NULL)
        tt_event(events_fd, "{\"type\":\"mode_request\",\"mode\":\"%s\",\"status\":\"%s\""
                 ",\"seq\":%" PRIu64 ",\"ts_ms\":%" PRId64 ",\"cause\":\"%s\"}",
                 tt_mode_name[target], status, seq, ts, cause); /* cause last: existing key order kept */
    else
        tt_event(events_fd, "{\"type\":\"mode_request\",\"mode\":\"%s\",\"status\":\"%s\""
                 ",\"seq\":%" PRIu64 ",\"ts_ms\":%" PRId64 "}",
                 tt_mode_name[target], status, seq, ts);
}

/* CONFIRM-WORKFLOW C-1 outcome lines in the system log (slogf, default
 * buffer): what the console operator sees with slog2info. */
static void slog_outcome(uint64_t seq, const char *what, const char *status)
{
    if (strcmp(status, "committed") == 0)
        slogf(_SLOG_INFO, 0, "[Telltale] Request #%" PRIu64 " (%s) confirmed by the in-car control (uid %d)",
              seq, what, TT_HMI);
    else if (strcmp(status, "expired") == 0)
        slogf(_SLOG_INFO, 0, "[Telltale] Request #%" PRIu64 " (%s) expired, nothing changed", seq, what);
    else
        slogf(_SLOG_INFO, 0, "[Telltale] Request #%" PRIu64 " (%s) %s, nothing changed", seq, what, status);
}

static int sign_request_outcome(const char *actor, const char *kind, const char *target,
                                uint64_t seq, int64_t now)
{
    char data[48];
    int n = snprintf(data, sizeof data, "%s:%" PRIu64, target, seq);
    if (n < 0 || (size_t)n >= sizeof data) {
        errno = EOVERFLOW;
        return -1;
    }
    if (tt_receipt(&ledger, now, actor, kind, data) == -1)
        return -1;
    ledger_attr.nbytes = ledger.chain.size;
    return 0;
}

static void arm_pending_timer(int64_t ms)
{
    struct itimerspec spec = {0};
    if (ms > 0) {
        spec.it_value.tv_sec = (time_t)(ms / 1000);
        spec.it_value.tv_nsec = (long)(ms % 1000) * 1000000L;
    }
    if (timer_settime(pending_timer, 0, &spec, NULL) == -1)
        perror("arm pending-request timer");
}

/* Ends the held request with a signed outcome and its D6 event. Expiry and
 * cancellation keep the stricter mode, so they end the hold even if the
 * receipt cannot be written (fail closed); the failure is logged. */
static void end_obd_pending(const char *status, const char *actor, const char *kind);

static void end_pending(const char *status, const char *actor, const char *kind)
{
    if (!pending.active)
        return;
    if (pending.obd) {
        end_obd_pending(status, actor, kind);
        return;
    }
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0 || sign_request_outcome(actor, kind, tt_mode_name[pending.target],
                                        pending.seq, now) == -1)
        perror("sign pending-request outcome");
    arm_pending_timer(0);
    pending.active = false;
    fprintf(stderr, "locd: mode request seq=%" PRIu64 " to %s %s\n",
            pending.seq, tt_mode_name[pending.target], status);
    char what[32];
    snprintf(what, sizeof what, "switch to %s", tt_mode_name[pending.target]);
    slog_outcome(pending.seq, what, status);
    emit_mode_request(status, pending.target, pending.seq, now < 0 ? 0 : now,
                      strcmp(status, "expired") == 0 ? "timeout" : NULL);
}

/* ---- G1-C6: an OBD unblock is a loosening too: held for the in-car confirm ---- */

static void emit_obd_request(const char *status, unsigned uid, uint64_t seq, int64_t ts)
{
    tt_event(events_fd, "{\"type\":\"obd_request\",\"action\":\"unblock\",\"device_uid\":%u,"
             "\"status\":\"%s\",\"seq\":%" PRIu64 ",\"ts_ms\":%" PRId64 "}", uid, status, seq, ts);
}

static void end_obd_pending(const char *status, const char *actor, const char *kind)
{
    /* "mode-cancel" -> "obd-unblock-cancel", "mode-expired" -> "obd-unblock-expired" */
    char okind[32], target[16];
    snprintf(okind, sizeof okind, "obd-unblock-%s", strncmp(kind, "mode-", 5) == 0 ? kind + 5 : kind);
    snprintf(target, sizeof target, "uid-%u", pending.obd_uid);
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0 || sign_request_outcome(actor, okind, target, pending.seq, now) == -1)
        perror("sign OBD request outcome");
    arm_pending_timer(0);
    pending.active = false;
    pending.obd = false;
    fprintf(stderr, "locd: OBD unblock request seq=%" PRIu64 " for uid %u %s\n",
            pending.seq, pending.obd_uid, status);
    char what[40];
    snprintf(what, sizeof what, "unblock port device uid %u", pending.obd_uid);
    slog_outcome(pending.seq, what, status); /* R3A-06 */
    emit_obd_request(status, pending.obd_uid, pending.seq, now < 0 ? 0 : now);
}

static int request_obd_unblock(unsigned uid)
{
    if (pending.active)
        return EBUSY; /* one held request at a time */
    int64_t now = tt_ms(CLOCK_REALTIME), mono = tt_ms(CLOCK_MONOTONIC);
    if (now < 0 || mono < 0)
        return EIO;
    char target[16];
    snprintf(target, sizeof target, "uid-%u", uid);
    uint64_t seq = ledger.chain.entries;
    if (tt_receipt(&ledger, now, "driver", "obd-unblock-request", target) == -1)
        return EIO;
    ledger_attr.nbytes = ledger.chain.size;
    pending = (struct pending_request){
        .active = true, .seq = seq, .since_ts_ms = now, .expires_ms = mono + TT_PENDING_MS,
        .obd = true, .obd_uid = uid, .target = mode
    };
    arm_pending_timer(TT_PENDING_MS);
    fprintf(stderr, "locd: holding OBD unblock of uid %u (seq=%" PRIu64 ") for in-car confirm\n", uid, seq);
    slogf(_SLOG_INFO, 0, "[Telltale] Unblock port device (uid %u)? Request #%" PRIu64 ". Confirm from the in-car control: ttctl confirm (expires in 15 s)",
            uid, seq);
    emit_obd_request("held", uid, seq, now);
    return EOK;
}

/* On the in-car confirm, the guardian (root) performs the unblock; obd_gw
 * accepts "unblock" only from root, so HTTP (uid 200) cannot bypass this. */
static int confirm_obd(int64_t now)
{
    char target[16], cmd[32];
    snprintf(target, sizeof target, "uid-%u", pending.obd_uid);
    if (sign_request_outcome("in-car", "obd-unblock-confirm", target, pending.seq, now) == -1)
        return EIO;
    struct pending_request held = pending;
    pending.active = false;
    pending.obd = false;
    arm_pending_timer(0);
    int n = snprintf(cmd, sizeof cmd, "unblock %u\n", held.obd_uid);
    int fd = open(TT_OBD, O_WRONLY | O_CLOEXEC);
    if (n < 0 || fd == -1 || tt_close(fd, tt_write_all(fd, cmd, (size_t)n)) == -1) {
        int err = errno != 0 ? errno : EIO;
        perror("locd: unblock OBD device");
        pending = held;
        end_pending("cancelled", "guardian", "mode-cancel");
        return err;
    }
    fprintf(stderr, "locd: OBD unblock of uid %u committed by uid %d\n", held.obd_uid, TT_HMI);
    char what[40];
    snprintf(what, sizeof what, "unblock port device uid %u", held.obd_uid);
    slog_outcome(held.seq, what, "committed"); /* R3A-06 */
    emit_obd_request("committed", held.obd_uid, held.seq, now);
    return EOK;
}

static int request_loosening(enum tt_mode target)
{
    if (pending.active && pending.obd)
        return EBUSY; /* G1-C6: an OBD unblock is waiting for the console */
    if (pending.active) {
        if (pending.target == target)
            return EOK; /* the same request is already held; keep its seq */
        end_pending("cancelled", "driver", "mode-cancel"); /* superseded */
    }
    int64_t now = tt_ms(CLOCK_REALTIME);
    int64_t mono = tt_ms(CLOCK_MONOTONIC);
    if (now < 0 || mono < 0)
        return EIO;
    flush_refusals(true);
    uint64_t seq = ledger.chain.entries;
    if (tt_receipt(&ledger, now, "driver", "mode-request", tt_mode_name[target]) == -1) {
        int err = errno;
        perror("record mode request receipt");
        return err != 0 ? err : EIO;
    }
    ledger_attr.nbytes = ledger.chain.size;
    pending = (struct pending_request){
        .active = true, .target = target, .seq = seq,
        .since_ts_ms = now, .expires_ms = mono + TT_PENDING_MS
    };
    arm_pending_timer(TT_PENDING_MS);
    fprintf(stderr, "locd: holding mode request seq=%" PRIu64 " to %s for in-car confirm\n",
            seq, tt_mode_name[target]);
    slogf(_SLOG_INFO, 0, "[Telltale] Turn tracking back on (%s)? Request #%" PRIu64 ". Confirm from the in-car control: ttctl confirm (expires in 15 s)",
            tt_mode_name[target], seq);
    emit_mode_request("held", target, seq, now, NULL);
    return EOK;
}

/* Every mode write from the driver UI lands here. Tightening stays immediate. */
static int mode_command(enum tt_mode next)
{
    if (next > mode)
        return request_loosening(next);
    if (pending.active && pending.obd)
        return change_mode(next); /* a tightening never touches a held OBD unblock */
    /* Any write that is not a loosening ends a hold. Re-asserting the current
     * mode only cancels: it must not restart the signed unfollow window. */
    if (pending.active) {
        end_pending("cancelled", "driver", "mode-cancel");
        if (next == mode)
            return EOK;
    }
    return change_mode(next);
}

static bool pending_expired_now(void)
{
    int64_t mono = tt_ms(CLOCK_MONOTONIC);
    return pending.active && (mono < 0 || mono >= pending.expires_ms);
}

static int on_pending_timer(message_context_t *ctp, int code, unsigned flags, void *handle)
{
    (void)ctp;
    (void)code;
    (void)flags;
    (void)handle;
    if (!pending.active)
        return 0; /* stale pulse after a confirm or cancel */
    if (pending_expired_now()) {
        end_pending("expired", "guardian", "mode-expired");
    } else {
        int64_t mono = tt_ms(CLOCK_MONOTONIC);
        arm_pending_timer(pending.expires_ms - mono);
    }
    return 0;
}

static int confirm_pending(uint64_t seq)
{
    if (pending.active && pending_expired_now())
        end_pending("expired", "guardian", "mode-expired");
    if (!pending.active)
        return ENOENT;
    if (seq != pending.seq)
        return ESTALE; /* the console must name the request it was shown */
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0)
        return EIO;
    if (pending.obd)
        return confirm_obd(now);
    if (sign_request_outcome("in-car", "mode-confirm", tt_mode_name[pending.target],
                             pending.seq, now) == -1) {
        int err = errno;
        perror("sign in-car confirm");
        return err != 0 ? err : EIO;
    }
    struct pending_request held = pending;
    pending.active = false;
    arm_pending_timer(0);
    int status = change_mode(held.target);
    if (status != EOK) {
        /* Storage failed after the confirm receipt: the mode did not change. */
        pending = held;
        end_pending("cancelled", "guardian", "mode-cancel");
        return status;
    }
    fprintf(stderr, "locd: mode request seq=%" PRIu64 " to %s committed by uid %d\n",
            held.seq, tt_mode_name[held.target], TT_HMI);
    char what[32];
    snprintf(what, sizeof what, "switch to %s", tt_mode_name[held.target]);
    slog_outcome(held.seq, what, "committed"); /* R3A-06 */
    emit_mode_request("committed", held.target, held.seq, now, NULL);
    return EOK;
}

static void log_confirm_refusal(uid_t uid)
{
    ++confirm_refused;
    int64_t now = tt_ms(CLOCK_REALTIME);
    fprintf(stderr, "locd: refused in-car confirm from uid=%u (only uid %d)\n",
            (unsigned)uid, TT_HMI);
    if (now < 0)
        return;
    /* Bounded: one signed refusal per held request; every attempt is an event. */
    if (pending.active && !pending.refusal_signed && ledger.writable) {
        char actor[24];
        int n = snprintf(actor, sizeof actor, "uid-%u", (unsigned)uid);
        if (n > 0 && (size_t)n < sizeof actor &&
            sign_request_outcome(actor, "confirm-refused", tt_mode_name[pending.target],
                                 pending.seq, now) == 0)
            pending.refusal_signed = true;
        else
            perror("sign confirm refusal");
    }
    tt_event(events_fd, "{\"type\":\"refusal\",\"client\":\"uid-%u\",\"reason\":\"not-in-car\""
             ",\"ts_ms\":%" PRId64 "}", (unsigned)uid, now);
}

#ifdef TT_DEMO_BUILD
/* T-AI-1 / D-AI-01 (C7): the GUARDIAN seeds the synthetic overnight week
 * itself, on a console command from root (uid 0) in demo builds only. No
 * client - in particular not the cloud app, the adversary - can choose
 * receipt times or add history. Each simulated poll becomes a cloud receipt
 * signed at the REAL time, labelled with the time it represents:
 * "syn@<sim_ts_ms>:<lat>,<lon>". Idempotent per demo session (G3a-04). */
static int seed_synthetic_week(int nights)
{
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0 || !ledger.writable)
        return EIO;
    /* G3a-04: idempotent. The ledger (not a static, which reset on every
     * restart) says whether this demo session is already seeded: a
     * guardian|seed-synthetic receipt after the last driver|demo-reset. */
    if (proof.seeded)
        return EEXIST;
    if (pthread_mutex_lock(&fix_lock) != EOK)
        return EIO;
    struct tt_fix cur = fix;
    (void)pthread_mutex_unlock(&fix_lock);
    if (!tt_valid_fix(&cur))
        return EAGAIN;
    char data[96];
    int n = snprintf(data, sizeof data, "nights:%d", nights);
    if (n < 0 || (size_t)n >= sizeof data ||
        tt_receipt(&ledger, now, "guardian", "seed-synthetic", data) == -1)
        return EIO;
    const int64_t min_ms = 60000, day_ms = 86400000;
    const int64_t tz = (int64_t)TT_LOCAL_UTC_OFFSET_MIN * min_ms;
    int64_t today = ((now + tz) / day_ms) * day_ms - tz;
    static const int day_mins[3] = {9 * 60, 13 * 60, 17 * 60 + 30};
    unsigned signed_n = 0;
    for (int d = nights; d >= 1; --d) {
        int64_t midnight = today - (int64_t)(d - 1) * day_ms;
        for (int k = 0; k < 15; ++k) {
            int64_t ts = k < 12 ? midnight + (20 + 12 * k) * min_ms : midnight + day_mins[k - 12] * min_ms;
            if (ts >= now)
                continue;
            n = snprintf(data, sizeof data, "syn@%" PRId64 ":%.6f,%.6f", ts,
                         cur.lat_e6 / 1e6, cur.lon_e6 / 1e6);
            if (n < 0 || (size_t)n >= sizeof data || tt_receipt(&ledger, now, "cloud", "exact", data) == -1)
                return EIO;
            ++signed_n;
        }
    }
    ledger_attr.nbytes = ledger.chain.size;
    proof.seeded = true;
    fprintf(stderr, "locd: seeded %u synthetic cloud receipts (%d nights) on a console command\n",
            signed_n, nights);
    return EOK;
}
#endif

/* C2/F03: reset_demo reaches the guardian as a control write from tt_super
 * instead of tt_super writing the mode file. locd clears the demo counters,
 * signs a demo-reset receipt, and then treats "back to sharing" like any other
 * loosening: held until the in-car confirm. A reset can never loosen privacy
 * from the network. */
static int reset_demo(void)
{
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0)
        return EIO;
    flush_refusals(true);
    proof.seeded = false; /* G3a-04: a new demo session may be seeded once */
    if (tt_receipt(&ledger, now, "driver", "demo-reset", tt_mode_name[TT_SHARING]) == -1) {
        int err = errno;
        perror("record demo-reset receipt");
        return err != 0 ? err : EIO;
    }
    ledger_attr.nbytes = ledger.chain.size;
    memset(served, 0, sizeof served);
    memset(refused, 0, sizeof refused);
    atomic_store(&sos_async_served, 0);
    atomic_store(&sos_deadline, 0); /* SOS dormant again (a tightening) */
    if (tt_unlink(TT_CRASH_FILE) == -1) /* so a restart does not re-release SOS */
        perror("clear cached crash release");
    for (size_t c = 0; c < UNKNOWN; ++c)
        leases[c].active = false;
    /* G1-C6: a reset never loosens, so it cancels any held request first
     * (e.g. an OBD unblock waiting for the console: the device stays blocked),
     * signed as a cancel, before holding its own return to sharing. */
    end_pending("cancelled", "driver", "mode-cancel");
    return mode_command(TT_SHARING);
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

    bool metadata_only = (msg->connect.subtype == _IO_CONNECT_COMBINE ||
                          msg->connect.subtype == _IO_CONNECT_COMBINE_CLOSE) &&
                         (msg->connect.ioflag & (_IO_FLAG_RD | _IO_FLAG_WR)) == 0;
    if (attr == &location_attr) {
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
    } else if (attr == &confirm_attr) {
        /* C1: only the in-car uid; not root, not the driver UI (uid 200). */
        if (uid != TT_HMI && !(metadata_only && tt_driver(uid))) {
            if (!metadata_only)
                log_confirm_refusal(uid);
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
    char buffer[768];
    if (pending.active && pending_expired_now())
        end_pending("expired", "guardian", "mode-expired"); /* C1: timer pulse may be queued */
    if (pthread_mutex_lock(&fix_lock) != EOK)
        return EIO;
    struct tt_fix cur = fix;
    (void)pthread_mutex_unlock(&fix_lock);
    bool has_fix = tt_valid_fix(&cur);
    uint64_t sos_total = served[SOS] + (uint64_t)atomic_load(&sos_async_served);
    int n = snprintf(buffer, sizeof buffer,
                     "mode=%s sos_released=%d fix=%d lat=%.6f lon=%.6f kmh=%d trip=%u ignition=%u\n"
                     "navigation served=%" PRIu64 " refused=%" PRIu64 "\n"
                     "cloud served=%" PRIu64 " refused=%" PRIu64 "\n"
                     "insurer served=%" PRIu64 " refused=%" PRIu64 "\n"
                     "sos served=%" PRIu64 " refused=%" PRIu64 "\n"
                     "proof since_seq=%" PRIu64 " refused=%" PRIu64
                     " cloud_disclosures=%" PRIu64 " verified=%d\n"
                     "proof_meta since_ts_ms=%" PRId64 "\n",
                     tt_mode_name[mode], sos_released(), has_fix, cur.lat_e6 / 1e6,
                     cur.lon_e6 / 1e6, cur.kmh, cur.trip, (unsigned)cur.ignition,
                     served[NAV], refused[NAV], served[CLOUD], refused[CLOUD],
                     served[INSURER], refused[INSURER], sos_total, refused[SOS],
                     proof.since_seq, proof.refused, proof.cloud_disclosures,
                     ledger.writable ? 1 : 0, proof.since_ts_ms);
    if (n < 0 || (size_t)n >= sizeof buffer)
        return EOVERFLOW;
    if (pending.active) { /* C1/D6: present only while a loosening is held */
        int64_t mono = tt_ms(CLOCK_MONOTONIC);
        int64_t left = mono < 0 || mono >= pending.expires_ms ? 0 : pending.expires_ms - mono;
        int m = pending.obd
            ? snprintf(buffer + n, sizeof buffer - (size_t)n,
                       "pending obd_unblock uid=%u since_ts_ms=%" PRId64 " seq=%" PRIu64
                       " remaining_ms=%" PRId64 "\n",
                       pending.obd_uid, pending.since_ts_ms, pending.seq, left)
            : snprintf(buffer + n, sizeof buffer - (size_t)n,
                       "pending mode=%s since_ts_ms=%" PRId64 " seq=%" PRIu64
                       " remaining_ms=%" PRId64 "\n",
                       tt_mode_name[pending.target], pending.since_ts_ms, pending.seq, left);
        if (m < 0 || (size_t)m >= sizeof buffer - (size_t)n)
            return EOVERFLOW;
        n += m;
    }
    if (ocb->base.offset >= n)
        return read_reply(ctp, ocb, NULL, 0);
    size_t offset = (size_t)ocb->base.offset;
    size_t remaining = (size_t)n - offset;
    return read_reply(ctp, ocb, buffer + offset, want < remaining ? want : remaining);
}

/* C1: what the in-car console shows before the driver confirms. */
static int read_confirm(resmgr_context_t *ctp, struct location_ocb *ocb, size_t want)
{
    char buffer[160];
    if (pending.active && pending_expired_now())
        end_pending("expired", "guardian", "mode-expired");
    int n;
    if (pending.active) {
        int64_t mono = tt_ms(CLOCK_MONOTONIC);
        int64_t left = mono < 0 || mono >= pending.expires_ms ? 0 : pending.expires_ms - mono;
        n = pending.obd
            ? snprintf(buffer, sizeof buffer,
                       "pending obd_unblock uid=%u since_ts_ms=%" PRId64 " seq=%" PRIu64 " remaining_ms=%" PRId64 "\n",
                       pending.obd_uid, pending.since_ts_ms, pending.seq, left)
            : snprintf(buffer, sizeof buffer,
                       "pending mode=%s since_ts_ms=%" PRId64 " seq=%" PRIu64 " remaining_ms=%" PRId64 "\n",
                       tt_mode_name[pending.target], pending.since_ts_ms, pending.seq, left);
    } else {
        n = snprintf(buffer, sizeof buffer, "none\n");
    }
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

struct crash_latch {
    uint64_t cycles;
    int64_t deadline_ms;
    int64_t latency_us;
};

static struct crash_latch last_crash;

static int format_sos_reply(const struct tt_fix *cur, uint64_t cycles,
                            int64_t latency_us, char text[128])
{
    return snprintf(text, 128, "exact %.6f,%.6f %" PRIu64 " %" PRId64 "\n",
                    cur->lat_e6 / 1e6, cur->lon_e6 / 1e6, cycles, latency_us);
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

    if (ocb->base.offset != 0 || want == 0)
        return read_reply(ctp, ocb, NULL, 0);

    if (client == SOS) {
        bool nonblock = (ocb->base.ioflag & O_NONBLOCK) != 0;
        if (nonblock && !sos_released()) {
            log_refusal(client, "dormant");
            return EACCES;
        }
        if (want < 64 || ctp->info.dstmsglen < 64)
            return EMSGSIZE;

        if (pthread_mutex_lock(&sos_lock) != EOK)
            return EIO;
        bool released = sos_released();
        uint64_t cur_cycles = last_crash.cycles;
        int64_t cur_lat = last_crash.latency_us;
        if (pthread_mutex_lock(&fix_lock) != EOK) {
            (void)pthread_mutex_unlock(&sos_lock);
            return EIO;
        }
        struct tt_fix cur = fix;
        (void)pthread_mutex_unlock(&fix_lock);
        bool valid = tt_valid_fix(&cur);

        if (!nonblock && (!released || !valid || ocb->sos_cycles_served == cur_cycles)) {
            size_t slot = SOS_WAITERS_MAX;
            for (size_t i = 0; i < SOS_WAITERS_MAX; ++i) {
                if (!sos_waiters[i].active) {
                    slot = i;
                    break;
                }
            }
            if (slot == SOS_WAITERS_MAX) {
                (void)pthread_mutex_unlock(&sos_lock);
                return EBUSY;
            }
            sos_waiters[slot] = (struct sos_waiter){
                .active = true,
                .rcvid = ctp->rcvid,
                .ocb = ocb,
                .want = want,
                .dstmsglen = (size_t)ctp->info.dstmsglen
            };
            (void)pthread_mutex_unlock(&sos_lock);
            return _RESMGR_NOREPLY;
        }
        if (!valid) {
            (void)pthread_mutex_unlock(&sos_lock);
            return EAGAIN;
        }
        ocb->sos_cycles_served = cur_cycles;
        (void)pthread_mutex_unlock(&sos_lock);

        char data[96], text[128];
        int dn = snprintf(data, sizeof data, "%.6f,%.6f", cur.lat_e6 / 1e6, cur.lon_e6 / 1e6);
        int tn = format_sos_reply(&cur, cur_cycles, cur_lat, text);
        if (dn < 0 || (size_t)dn >= sizeof data || tn < 0 || (size_t)tn >= sizeof text)
            return EOVERFLOW;
        if (want < (size_t)tn || ctp->info.dstmsglen < tn)
            return EMSGSIZE;

        int64_t now = tt_ms(CLOCK_REALTIME);
        uint64_t seq;
        if (cover_disclosure(SOS, "exact", data, now, &seq) == -1) {
            fprintf(stderr, "locd: releasing SOS with receipt storage unavailable\n");
        } else {
            tt_event(events_fd, "{\"type\":\"disclosure\",\"seq\":%" PRIu64
                     ",\"client\":\"sos\",\"precision\":\"exact\",\"ts_ms\":%" PRId64 "}",
                     seq, now);
        }
        ++served[SOS];
        return read_reply(ctp, ocb, text, (size_t)tn);
    }

    if (pthread_mutex_lock(&fix_lock) != EOK)
        return EIO;
    struct tt_fix cur = fix;
    (void)pthread_mutex_unlock(&fix_lock);
    if (!tt_valid_fix(&cur))
        return EAGAIN;

    double lat = cur.lat_e6 / 1e6;
    double lon = cur.lon_e6 / 1e6;
    char data[96], text[128];
    const char *precision = "exact";
    int n;
    if (client == NAV)
        n = snprintf(data, sizeof data, "%.6f,%.6f %dkm/h", lat, lon, cur.kmh);
    else if (client == INSURER) {
        precision = "speed";
        n = snprintf(data, sizeof data, "%dkm/h", cur.kmh);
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
            return EIO;
        }
        tt_event(events_fd, "{\"type\":\"disclosure\",\"seq\":%" PRIu64
                 ",\"client\":\"%s\",\"precision\":\"%s\",\"ts_ms\":%" PRId64 "}",
                 seq, client_name[client], precision, now);
        if (client == CLOUD && proof.has_unfollow)
            ++proof.cloud_disclosures;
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
        (attr == &confirm_attr && uid != TT_HMI) || /* C1 */
        (attr != &location_attr && attr != &confirm_attr && !tt_driver(uid)))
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
    if (attr == &confirm_attr)
        return read_confirm(ctp, ocb, want);
    return read_location(ctp, ocb, want);
}

/* Reads one bounded, NUL-free command line from a write message. */
static int get_command(resmgr_context_t *ctp, io_write_t *msg, char *command, size_t size,
                       ssize_t *nbytes)
{
    uint64_t want = _IO_WRITE_GET_NBYTES(msg);
    if (want == 0 || want >= size)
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
    *nbytes = n;
    return EOK;
}

/* C1: "confirm <seq>" from kernel-verified uid 205 commits the held request. */
static int write_confirm(resmgr_context_t *ctp, io_write_t *msg, struct location_ocb *ocb)
{
    uid_t uid;
    int status = tt_client_uid(ctp->info.scoid, &uid);
    if (status != EOK)
        return status;
    if (uid != TT_HMI || ocb->uid != TT_HMI) { /* re-checked: an fd can be passed on */
        log_confirm_refusal(uid);
        return EACCES;
    }
    status = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    if (status != EOK)
        return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE || msg->i.type != _IO_WRITE)
        return ENOSYS;
    char command[48];
    ssize_t n;
    status = get_command(ctp, msg, command, sizeof command, &n);
    if (status != EOK)
        return status;
    char *end;
    if (strncmp(command, "confirm ", 8) != 0 || command[8] < '0' || command[8] > '9')
        return EINVAL;
    errno = 0;
    unsigned long long seq = strtoull(command + 8, &end, 10);
    if (errno != 0 || *end != '\0')
        return EINVAL;
    status = confirm_pending((uint64_t)seq);
    if (status != EOK)
        return status;
    _IO_SET_WRITE_NBYTES(ctp, n);
    return EOK;
}

static int write_control(resmgr_context_t *ctp, io_write_t *msg, struct location_ocb *ocb)
{
    if (ocb->base.attr == &confirm_attr)
        return write_confirm(ctp, msg, ocb);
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
    ssize_t n;
    status = get_command(ctp, msg, command, sizeof command, &n);
    if (status != EOK)
        return status;

    if (strcmp(command, "cancel") == 0) { /* C1/D6 cancel_request */
        if (!pending.active)
            return ENOENT;
        end_pending("cancelled", "driver", "mode-cancel");
        _IO_SET_WRITE_NBYTES(ctp, n);
        return EOK;
    }
    if (strncmp(command, "obd unblock ", 12) == 0) { /* G1-C6 */
        char *end;
        unsigned long target = strtoul(command + 12, &end, 10);
        if (end == command + 12 || *end != '\0' || target != TT_OBD_DONGLE)
            return EINVAL;
        status = request_obd_unblock((unsigned)target);
        if (status != EOK)
            return status;
        _IO_SET_WRITE_NBYTES(ctp, n);
        return EOK;
    }
    if (strncmp(command, "seed week ", 10) == 0) { /* D-AI-01: console (root) only */
        if (uid != 0)
            return EACCES;
#ifdef TT_DEMO_BUILD
        char *end;
        long nights = strtol(command + 10, &end, 10);
        if (end == command + 10 || *end != '\0' || nights < 1 || nights > 14)
            return EINVAL;
        status = seed_synthetic_week((int)nights);
        if (status != EOK)
            return status;
        _IO_SET_WRITE_NBYTES(ctp, n);
        return EOK;
#else
        return ENOTSUP;
#endif
    }
    if (strcmp(command, "reset demo") == 0) { /* C2 */
        status = reset_demo();
        if (status != EOK)
            return status;
        _IO_SET_WRITE_NBYTES(ctp, n);
        return EOK;
    }

    static const char *const commands[] = {
        [TT_UNFOLLOW] = "unfollow on", [TT_DISCREET] = "unfollow discreet",
        [TT_SHARING] = "unfollow off"
    };
    for (enum tt_mode next = TT_UNFOLLOW; next < TT_MODE_COUNT; ++next) {
        if (strcmp(command, commands[next]) == 0) {
            status = mode_command(next); /* C1: loosening is held, not applied */
            if (status != EOK)
                return status;
            _IO_SET_WRITE_NBYTES(ctp, n);
            return EOK;
        }
    }
    return EINVAL;
}

static void wake_sos_waiters(const struct tt_fix *cur, uint64_t cycles, int64_t latency_us)
{
    if (!tt_valid_fix(cur))
        return;
    char text[128];
    int tn = format_sos_reply(cur, cycles, latency_us, text);
    if (tn < 0 || (size_t)tn >= sizeof text)
        return;

    uint64_t woken = 0;
    if (pthread_mutex_lock(&sos_lock) != EOK)
        return;
    for (size_t i = 0; i < SOS_WAITERS_MAX; ++i) {
        struct sos_waiter *w = &sos_waiters[i];
        if (!w->active)
            continue;
        /* SOS-load fix: a waiter already holding this crash stays parked.
         * receive_fix() calls this on every GNSS fix while SOS is released;
         * re-waking with the same crash made the client churn (EOF, reopen,
         * receipt fsync on the immediate path) once a second, so it was often
         * not parked when the next crash arrived. */
        if ((w->on_crash_channel ? w->served : w->ocb->sos_cycles_served) == cycles)
            continue;
        if ((size_t)tn > w->want || (size_t)tn > w->dstmsglen) {
            if (MsgError(w->rcvid, EMSGSIZE) == -1 && errno != ESRCH)
                perror("reject undersized SOS read");
        } else if (MsgReply(w->rcvid, (long)tn, text, (size_t)tn) == -1) {
            if (errno != ESRCH)
                perror("reply to blocked SOS reader");
        } else {
            if (!w->on_crash_channel) {
                w->ocb->base.offset += (off_t)tn;
                w->ocb->sos_cycles_served = cycles;
            }
            ++woken;
        }
        w->active = false;
        w->on_crash_channel = false;
        w->rcvid = 0;
        w->ocb = NULL;
    }
    (void)pthread_mutex_unlock(&sos_lock);

    if (woken > 0) {
        atomic_fetch_add(&sos_async_served, woken);
        if (self_coid != -1 && sos_pulse_code >= 0 &&
            MsgSendPulse(self_coid, TT_LOC_PRIO, sos_pulse_code, (int)woken) == -1)
            perror("notify dispatch of SOS disclosure");
    }
}

static int on_sos_released_pulse(message_context_t *ctp, int code, unsigned flags, void *handle)
{
    (void)code;
    (void)flags;
    (void)handle;
    int count = ctp->msg->pulse.value.sival_int;
    if (count <= 0)
        return 0;

    if (pthread_mutex_lock(&fix_lock) != EOK)
        return 0;
    struct tt_fix cur = fix;
    (void)pthread_mutex_unlock(&fix_lock);
    if (!tt_valid_fix(&cur))
        return 0;

    char data[96];
    int dn = snprintf(data, sizeof data, "%.6f,%.6f", cur.lat_e6 / 1e6, cur.lon_e6 / 1e6);
    if (dn < 0 || (size_t)dn >= sizeof data)
        return 0;
    int64_t now = tt_ms(CLOCK_REALTIME);
    uint64_t seq = 0;
    if (cover_disclosure(SOS, "exact", data, now, &seq) == -1) {
        fprintf(stderr, "locd: releasing SOS with receipt storage unavailable\n");
        return 0;
    }
    for (int i = 0; i < count; ++i) {
        tt_event(events_fd, "{\"type\":\"disclosure\",\"seq\":%" PRIu64
                 ",\"client\":\"sos\",\"precision\":\"exact\",\"ts_ms\":%" PRId64 "}",
                 seq, now);
    }
    return 0;
}

static int unblock_device(resmgr_context_t *ctp, io_pulse_t *msg, struct location_ocb *ocb)
{
    int status = iofunc_unblock_default(ctp, msg, (iofunc_ocb_t *)ocb);
    if (status != _RESMGR_DEFAULT)
        return status;

    rcvid_t target = (rcvid_t)msg->value.sival_long;
    rcvid_t matched = 0;
    if (pthread_mutex_lock(&sos_lock) == EOK) {
        for (size_t i = 0; i < SOS_WAITERS_MAX; ++i) {
            if (sos_waiters[i].active && !sos_waiters[i].on_crash_channel &&
                (sos_waiters[i].rcvid == target || sos_waiters[i].rcvid == ctp->rcvid)) {
                matched = sos_waiters[i].rcvid;
                sos_waiters[i].active = false;
                sos_waiters[i].rcvid = 0;
                sos_waiters[i].ocb = NULL;
                break;
            }
        }
        (void)pthread_mutex_unlock(&sos_lock);
    }
    if (matched != 0) {
        struct _msg_info info;
        if (MsgInfo(matched, &info) != -1 && (info.flags & _NTO_MI_UNBLOCK_REQ) != 0) {
            if (MsgError(matched, EINTR) == -1 && errno != ESRCH)
                perror("unblock SOS reader");
        }
        return _RESMGR_NOREPLY;
    }
    struct _msg_info info;
    if (MsgInfo(ctp->rcvid, &info) == -1 || (info.flags & _NTO_MI_UNBLOCK_REQ) == 0)
        return _RESMGR_NOREPLY;
    return _RESMGR_DEFAULT;
}

static int close_ocb_device(resmgr_context_t *ctp, void *reserved, struct location_ocb *ocb)
{
    if (pthread_mutex_lock(&sos_lock) == EOK) {
        for (size_t i = 0; i < SOS_WAITERS_MAX; ++i) {
            if (sos_waiters[i].active && sos_waiters[i].ocb == ocb) {
                rcvid_t rcvid = sos_waiters[i].rcvid;
                sos_waiters[i].active = false;
                sos_waiters[i].rcvid = 0;
                sos_waiters[i].ocb = NULL;
                if (MsgError(rcvid, ECANCELED) == -1 && errno != ESRCH)
                    perror("cancel disconnected SOS reader");
            }
        }
        (void)pthread_mutex_unlock(&sos_lock);
    }
    return iofunc_close_ocb_default(ctp, reserved, (iofunc_ocb_t *)ocb);
}

static int msg_device(resmgr_context_t *ctp, io_msg_t *msg, struct location_ocb *ocb)
{
    if (ocb->base.attr != &location_attr)
        return ENOSYS;
    if (msg->i.mgrid != TT_SOS_MGRID || msg->i.subtype != TT_SOS_SUB_E2E)
        return ENOSYS;

    uid_t uid;
    int status = tt_client_uid(ctp->info.scoid, &uid);
    if (status != EOK)
        return status;
    if (uid != TT_SOS || ocb->uid != TT_SOS)
        return EACCES;

    struct tt_sos_e2e_msg payload;
    if (ctp->info.srcmsglen != sizeof payload || ctp->info.msglen != sizeof payload)
        return EINVAL;
    ssize_t n = resmgr_msgget(ctp, &payload, sizeof payload, 0);
    if (n != (ssize_t)sizeof payload)
        return n < 0 ? errno : EINVAL;
    if (payload.latency_us < 0 || payload.e2e_latency_us < 0 || payload.ts_ms <= 0)
        return EINVAL;

    tt_event(events_fd, "{\"type\":\"crash\",\"latency_us\":%" PRId64
             ",\"e2e_latency_us\":%" PRId64 ",\"ts_ms\":%" PRId64 "}",
             payload.latency_us, payload.e2e_latency_us, payload.ts_ms);
    return EOK;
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
            if (pthread_mutex_lock(&fix_lock) == EOK) {
                fix = incoming;
                (void)pthread_mutex_unlock(&fix_lock);
            }
            if (tt_store(TT_FIX_FILE, &incoming, sizeof incoming, false) == -1)
                perror("cache last GNSS fix");
            flush_refusals(false);
            if (sos_released())
                wake_sos_waiters(&incoming, last_crash.cycles, last_crash.latency_us);
        }
    }
    tt_reply(ctp->rcvid, status);
    return 0;
}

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

    /* Publish SOS release in memory and sample ClockCycles() immediately, then
     * wake any blocked SOS readers via MsgReply before filesystem I/O. */
    int64_t deadline_ms = now + 60000;
    atomic_store(&sos_deadline, deadline_ms);
    uint64_t end = ClockCycles();
    int64_t delta = end >= start && end - start <= INT64_MAX ? (int64_t)(end - start) : 0;
    int64_t latency = (int64_t)((long double)delta * 1000000 / cycles_per_sec);
    /* Under sos_lock: the dispatch thread snapshots it (D0-F12). */
    if (pthread_mutex_lock(&sos_lock) == EOK) {
        last_crash = (struct crash_latch){
            .cycles = start, .deadline_ms = deadline_ms, .latency_us = latency
        };
        (void)pthread_mutex_unlock(&sos_lock);
    }

    if (pthread_mutex_lock(&fix_lock) == EOK) {
        struct tt_fix cur = fix;
        (void)pthread_mutex_unlock(&fix_lock);
        wake_sos_waiters(&cur, start, latency);
    }

    /* SOS-load fix: no file I/O on this FIFO-40 thread. The crash latch, the
     * crash event and the log line are written by the dispatch thread
     * (on_crash_note_pulse); the filesystem's workers run at a fixed 21, so
     * waiting on them here would delay the next crash and SOS re-arm. */
    if (self_coid != -1 && crash_note_code >= 0 &&
        MsgSendPulse(self_coid, TT_LOC_PRIO, crash_note_code, 0) == -1)
        perror("notify dispatch of crash release");
}

static int on_crash_note_pulse(message_context_t *ctp, int code, unsigned flags, void *handle)
{
    (void)ctp;
    (void)code;
    (void)flags;
    (void)handle;
    struct crash_latch snap;
    if (pthread_mutex_lock(&sos_lock) != EOK)
        return 0;
    snap = last_crash;
    (void)pthread_mutex_unlock(&sos_lock);
    if (snap.cycles == 0)
        return 0;
    if (tt_store(TT_CRASH_FILE, &snap, sizeof snap, false) == -1)
        perror("cache crash release");
    int64_t timestamp = tt_ms(CLOCK_REALTIME);
    if (timestamp < 0) {
        perror("clock_gettime for crash event");
        return 0;
    }
    tt_event(events_fd, "{\"type\":\"crash\",\"latency_us\":%" PRId64
             ",\"ts_ms\":%" PRId64 "}", snap.latency_us, timestamp);
    fprintf(stderr, "locd: pulse to SOS release %" PRId64 " us (QEMU emulated, A/B only)\n",
            snap.latency_us);
    return 0;
}

/* SOS-load fix: TT_MSG_SOS_WAIT on the crash channel, from kernel-verified
 * uid 240. Replies now if a newer crash is released with a valid fix,
 * otherwise parks the rcvid for wake_sos_waiters(). Never touches files. */
static void sos_wait(rcvid_t rcvid, const struct _msg_info *info, const struct tt_sos_wait *req)
{
    if (info->srcmsglen != sizeof *req || info->msglen != sizeof *req || info->dstmsglen < 64) {
        tt_reply(rcvid, EINVAL);
        return;
    }
    if (pthread_mutex_lock(&sos_lock) != EOK) {
        tt_reply(rcvid, EIO);
        return;
    }
    uint64_t cycles = last_crash.cycles;
    int64_t lat = last_crash.latency_us;
    struct tt_fix cur;
    bool have_fix = pthread_mutex_lock(&fix_lock) == EOK;
    if (have_fix) {
        cur = fix;
        (void)pthread_mutex_unlock(&fix_lock);
    }
    if (have_fix && sos_released() && tt_valid_fix(&cur) && cycles != 0 &&
        cycles != req->served_cycles) {
        (void)pthread_mutex_unlock(&sos_lock);
        char text[128];
        int tn = format_sos_reply(&cur, cycles, lat, text);
        if (tn < 0 || (size_t)tn >= sizeof text || tn > info->dstmsglen) {
            tt_reply(rcvid, EMSGSIZE);
            return;
        }
        if (MsgReply(rcvid, (long)tn, text, (size_t)tn) == -1) {
            if (errno != ESRCH)
                perror("reply to SOS waiter");
            return;
        }
        atomic_fetch_add(&sos_async_served, 1);
        if (self_coid != -1 && sos_pulse_code >= 0 &&
            MsgSendPulse(self_coid, TT_LOC_PRIO, sos_pulse_code, 1) == -1)
            perror("notify dispatch of SOS disclosure");
        return;
    }
    size_t slot = SOS_WAITERS_MAX;
    for (size_t i = 0; i < SOS_WAITERS_MAX; ++i) {
        if (!sos_waiters[i].active) {
            slot = i;
            break;
        }
    }
    if (slot == SOS_WAITERS_MAX) {
        (void)pthread_mutex_unlock(&sos_lock);
        tt_reply(rcvid, EBUSY);
        return;
    }
    sos_waiters[slot] = (struct sos_waiter){
        .active = true, .on_crash_channel = true, .served = req->served_cycles,
        .rcvid = rcvid, .ocb = NULL, .want = 128, .dstmsglen = (size_t)info->dstmsglen
    };
    (void)pthread_mutex_unlock(&sos_lock);
}

/* A parked SOS client that is signalled or times out asks to unblock: answer
 * its original wait with EINTR (_NTO_CHF_UNBLOCK keeps it REPLY-blocked until
 * we do). A disconnect detaches the scoid; any parked rcvid of that client is
 * gone, so its MsgReply later fails with ESRCH, which wake_sos_waiters ignores. */
static void sos_unblock(rcvid_t rcvid)
{
    bool found = false;
    if (pthread_mutex_lock(&sos_lock) == EOK) {
        for (size_t i = 0; i < SOS_WAITERS_MAX; ++i) {
            struct sos_waiter *w = &sos_waiters[i];
            if (w->active && w->on_crash_channel && w->rcvid == rcvid) {
                w->active = false;
                w->on_crash_channel = false;
                w->rcvid = 0;
                found = true;
                break;
            }
        }
        (void)pthread_mutex_unlock(&sos_lock);
    }
    if (found && MsgError(rcvid, EINTR) == -1 && errno != ESRCH)
        perror("unblock SOS waiter");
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
            struct tt_sos_wait wait;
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
            else if (input.pulse.code == _PULSE_CODE_UNBLOCK)
                sos_unblock((rcvid_t)input.pulse.value.sival_long);
            else
                tt_disconnect(&input.pulse);
            continue;
        }

        uid_t uid;
        int status = tt_client_uid(info.scoid, &uid);
        if (status == EOK && uid == TT_SOS && info.msglen >= (ssize_t)sizeof(uint16_t) &&
            input.wait.type == TT_MSG_SOS_WAIT) {
            sos_wait(rcvid, &info, &input.wait);
            continue;
        }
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
    io.unblock = unblock_device;
    io.close_ocb = close_ocb_device;
    io.msg = msg_device;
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
        {TT_LEDGER, &ledger_attr, 0444},
        {TT_CONFIRM, &confirm_attr, 0666} /* C1: access decided by kernel-verified uid */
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

static int init_pi_mutex(pthread_mutex_t *mtx)
{
    pthread_mutexattr_t mattr;
    int status = pthread_mutexattr_init(&mattr);
    if (status != EOK)
        return status;
    status = pthread_mutexattr_setprotocol(&mattr, PTHREAD_PRIO_INHERIT);
    if (status == EOK)
        status = pthread_mutex_init(mtx, &mattr);
    int cleanup = pthread_mutexattr_destroy(&mattr);
    return status == EOK ? cleanup : status;
}

/* C1/F03: sign refusal counts a dead guardian could not flush. */
static void restore_refusal_windows(void)
{
    struct saved_refusals saved;
    if (tt_load(TT_REFUSAL_FILE, &saved, sizeof saved) == -1) {
        if (errno != ENOENT)
            perror("restore refusal windows");
        return;
    }
    int64_t now = tt_ms(CLOCK_REALTIME);
    bool ok = now >= 0;
    for (size_t c = 0; ok && c <= UNKNOWN; ++c) {
        if (saved.pending[c] == 0)
            continue;
        char data[48];
        int n = snprintf(data, sizeof data, "%s:%" PRIu64, client_name[c], saved.pending[c]);
        ok = n > 0 && (size_t)n < sizeof data &&
             tt_receipt(&ledger, now, "guardian", "refused", data) == 0;
        if (ok)
            fprintf(stderr, "locd: signed %" PRIu64 " %s refusal(s) left by the previous guardian\n",
                    saved.pending[c], client_name[c]);
    }
    if (!ok)
        perror("sign restored refusal windows");
    else if (tt_unlink(TT_REFUSAL_FILE) == -1)
        perror("clear restored refusal windows");
}

/* C1/F03: the signed ledger, not the state file, decides how loose locd may
 * start. A state file looser than the last signed mode (an unsigned write,
 * e.g. the old reset_demo) is pulled back; a stricter one gets its receipt. */
static void reconcile_mode(void)
{
    enum tt_mode signed_mode = proof.last_mode < 0 ? TT_UNFOLLOW : (enum tt_mode)proof.last_mode;
    if (mode > signed_mode) {
        fprintf(stderr, "locd: state file says %s but the last signed mode is %s; using %s\n",
                tt_mode_name[mode], tt_mode_name[signed_mode], tt_mode_name[signed_mode]);
        mode = signed_mode;
        char text[16];
        int len = snprintf(text, sizeof text, "%s\n", tt_mode_name[mode]);
        if (len > 0 && (size_t)len < sizeof text &&
            tt_store(TT_MODE_FILE, text, (size_t)len, true) == -1)
            perror("restore signed location mode");
    }
    if (proof.last_mode < 0 || mode < signed_mode) {
        if (record_mode_receipt(mode) == -1)
            perror("record restored mode receipt");
    }
}

static int run(int ready_fd)
{
    int status = init_pi_mutex(&fix_lock);
    if (status == EOK)
        status = init_pi_mutex(&sos_lock);
    if (status != EOK) {
        fprintf(stderr, "locd: initialize mutexes: %s\n", strerror(status));
        return EXIT_FAILURE;
    }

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

    status = tt_ledger_open(&ledger);
    if (status == 1)
        fprintf(stderr, "locd: ledger verification failed at entry %" PRIu64 "\n", ledger.chain.entries);
    else if (status == -1)
        perror("open or verify receipt ledger");
    else {
        fprintf(stderr, "locd: verified %" PRIu64 " persisted receipts\n", ledger.chain.entries);
        restore_refusal_windows(); /* C1: before the scan, so the proof includes them */
        if (tt_ledger_scan(&ledger, &proof) == -1)
            perror("scan persisted ledger proof state");
        else
            reconcile_mode(); /* C1 */
    }
    /* C1: a request held by a guardian that died is void; sign it expired. */
    bool request_voided = false;
    enum tt_mode voided_target = TT_SHARING;
    uint64_t voided_seq = proof.request_seq;
    int64_t voided_ts = tt_ms(CLOCK_REALTIME);
    if (ledger.writable && proof.request_open && voided_ts >= 0) {
        for (enum tt_mode m = TT_UNFOLLOW; m < TT_MODE_COUNT; ++m)
            if (strcmp(proof.request_target, tt_mode_name[m]) == 0)
                voided_target = m;
        if (sign_request_outcome("guardian", "mode-expired", proof.request_target,
                                 proof.request_seq, voided_ts) == 0) {
            request_voided = true;
            proof.request_open = false;
            fprintf(stderr, "locd: mode request seq=%" PRIu64 " voided by guardian restart\n",
                    voided_seq);
        } else {
            perror("sign voided mode request");
        }
    }

    events_fd = open(TT_EVENT_FILE, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW);
    if (events_fd == -1) {
        perror("open Telltale event log");
        return EXIT_FAILURE;
    }
    if (request_voided) {
        char what[32];
        snprintf(what, sizeof what, "switch to %s", tt_mode_name[voided_target]);
        slog_outcome(voided_seq, what, "expired");
        emit_mode_request("expired", voided_target, voided_seq, voided_ts, "restart");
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
    sos_pulse_code = pulse_attach(dispatch, MSG_FLAG_ALLOC_PULSE, 0, on_sos_released_pulse, NULL);
    crash_note_code = pulse_attach(dispatch, MSG_FLAG_ALLOC_PULSE, 0, on_crash_note_pulse, NULL);
    self_coid = message_connect(dispatch, MSG_FLAG_SIDE_CHANNEL);
    if (sos_pulse_code == -1 || crash_note_code == -1 || self_coid == -1) {
        perror("attach internal SOS pulse");
        return EXIT_FAILURE;
    }
    /* C1: the pending-request expiry is a kernel timer that delivers a pulse to
     * this dispatch channel. It is created before procmgr_ability() drops root
     * abilities; arming it later needs none. */
    int pending_code = pulse_attach(dispatch, MSG_FLAG_ALLOC_PULSE, 0, on_pending_timer, NULL);
    struct sigevent expiry;
    if (pending_code == -1) {
        perror("attach pending-request pulse");
        return EXIT_FAILURE;
    }
    SIGEV_PULSE_INIT(&expiry, self_coid, TT_LOC_PRIO, pending_code, 0);
    if (timer_create(CLOCK_MONOTONIC, &expiry, &pending_timer) == -1) {
        perror("create pending-request timer");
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

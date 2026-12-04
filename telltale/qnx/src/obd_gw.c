/*
 * obd_gw: QNX 8.0 /dev/obd resource manager (Telltale Part C)
 *
 * Interface specification (see telltale/qnx/DEVICES.md):
 *   Path: /dev/obd (mode 0666; kernel-verified UID authorization on every call)
 *   Identities (iofunc_client_info_ext):
 *     - uid 0 / uid 200 (driver / tt_httpd):
 *         read()  -> one JSON object per line (NDJSON) matching ARCHITECTURE.md §4:
 *                    {"device":"scanner","uid":270,"requests":N,"last_pid":"...","status":"known"}
 *                    {"device":"unknown-dongle","uid":271,"requests":N,"last_pid":"...","status":"flagged|blocked"}
 *         write() -> "block 271" or "unblock 271" (optional trailing '\n')
 *     - uid 270 (scanner, known mechanic tool):
 *         write() -> PID name ("vin", "speed", "gps")
 *         read()  -> synthetic PID response ("<pid> <value>\n"); status "known"
 *     - uid 271 (unknown-dongle):
 *         write() -> PID name ("gps", "speed", "vin")
 *         read()  -> if unblocked: logged, flagged, returns synthetic PID response
 *                    if blocked:   logged, emits obd blocked event, returns EACCES
 *     - Any other UID: refused with EACCES on open/read/write; non-driver control
 *       writes ("block ..."/"unblock ...") always return EACCES.
 */

#include "telltale.h"
#include "devices.h"

struct obd_ocb;
#define IOFUNC_OCB_T struct obd_ocb
#include <sys/iofunc.h>
#include <sys/dispatch.h>
#include "ipc.h"

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <limits.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/procmgr.h>
#include <sys/stat.h>
#include <unistd.h>

enum obd_status {
    OBD_KNOWN = 0,
    OBD_FLAGGED = 1,
    OBD_BLOCKED = 2
};

static const char *const obd_status_name[] = {
    [OBD_KNOWN] = "known",
    [OBD_FLAGGED] = "flagged",
    [OBD_BLOCKED] = "blocked"
};

struct obd_device {
    const char *name;
    uid_t uid;
    uint64_t requests;
    char last_pid[16];
    enum obd_status status;
    bool seen;
};

struct obd_ocb {
    iofunc_ocb_t base;
    uid_t uid;
    char pending_pid[16];
    char snapshot[512];
    size_t snapshot_len;
};

static iofunc_attr_t obd_attr;
static int events_fd = -1;

static struct obd_device devices[] = {
    {.name = "scanner", .uid = TT_OBD_SCANNER, .last_pid = "none", .status = OBD_KNOWN, .seen = true},
    {.name = "unknown-dongle", .uid = TT_OBD_DONGLE, .last_pid = "none", .status = OBD_FLAGGED, .seen = false}
};
#define DEVICE_COUNT (sizeof devices / sizeof devices[0])

static int client_uid_ext(resmgr_context_t *ctp, int ioflag, struct _client_info **info_out, uid_t *uid)
{
    struct _client_info *info = NULL;
    int status = iofunc_client_info_ext(ctp, ioflag, &info, 0);
    if (status != EOK)
        return status;
    if (info == NULL)
        return EIO;
    *uid = info->cred.euid;
    if (info_out != NULL) {
        *info_out = info;
    } else {
        int free_status = iofunc_client_info_ext_free(&info);
        if (free_status != EOK)
            fprintf(stderr, "obd_gw: free client info: %s\n", strerror(free_status));
    }
    return EOK;
}

static struct obd_device *find_device(uid_t uid)
{
    for (size_t i = 0; i < DEVICE_COUNT; ++i) {
        if (devices[i].uid == uid)
            return &devices[i];
    }
    return NULL;
}

static const char *canonical_pid(const char *pid)
{
    if (strcmp(pid, "gps") == 0)
        return "gps";
    if (strcmp(pid, "speed") == 0)
        return "speed";
    if (strcmp(pid, "vin") == 0)
        return "vin";
    return NULL;
}

static void emit_obd_event(const char *device, const char *pid, enum obd_status status)
{
    tt_event(events_fd,
             "{\"type\":\"obd\",\"device\":\"%s\",\"pid\":\"%s\",\"status\":\"%s\"}",
             device, pid, obd_status_name[status]);
}

static void log_unknown_refusal(uid_t uid)
{
    int64_t now = tt_ms(CLOCK_REALTIME);
    fprintf(stderr, "obd_gw: refused unauthorized access from uid=%u\n", (unsigned)uid);
    if (now >= 0) {
        tt_event(events_fd,
                 "{\"type\":\"refusal\",\"client\":\"obd-uid-%u\",\"reason\":\"unknown-app\",\"ts_ms\":%" PRId64 "}",
                 (unsigned)uid, now);
    }
}

static struct obd_ocb *alloc_ocb(resmgr_context_t *ctp, iofunc_attr_t *attr)
{
    (void)ctp;
    (void)attr;
    return calloc(1, sizeof(struct obd_ocb));
}

static void free_ocb(struct obd_ocb *ocb)
{
    free(ocb);
}

static int open_obd(resmgr_context_t *ctp, io_open_t *msg, RESMGR_HANDLE_T *handle, void *extra)
{
    (void)extra;
    iofunc_attr_t *attr = handle;
    struct _client_info *info = NULL;
    uid_t uid = (uid_t)-1;
    int status = client_uid_ext(ctp, msg->connect.ioflag, &info, &uid);
    if (status != EOK)
        return status;

    bool metadata_only = (msg->connect.subtype == _IO_CONNECT_COMBINE ||
                          msg->connect.subtype == _IO_CONNECT_COMBINE_CLOSE) &&
                         (msg->connect.ioflag & (_IO_FLAG_RD | _IO_FLAG_WR)) == 0;
    bool permitted_uid = tt_driver(uid) || find_device(uid) != NULL;
    if (!permitted_uid && !metadata_only) {
        if (msg->connect.subtype == _IO_CONNECT_OPEN)
            log_unknown_refusal(uid);
        int free_status = iofunc_client_info_ext_free(&info);
        if (free_status != EOK)
            fprintf(stderr, "obd_gw: free client info: %s\n", strerror(free_status));
        return EACCES;
    }

    status = iofunc_open(ctp, msg, attr, NULL, info);
    int free_status = iofunc_client_info_ext_free(&info);
    if (free_status != EOK)
        fprintf(stderr, "obd_gw: free client info: %s\n", strerror(free_status));
    if (status != EOK)
        return status;

    struct obd_ocb *ocb = alloc_ocb(ctp, attr);
    if (ocb == NULL)
        return ENOMEM;
    ocb->uid = uid;
    status = iofunc_ocb_attach(ctp, msg, (iofunc_ocb_t *)ocb, attr, NULL);
    if (status != EOK)
        free_ocb(ocb);
    return status;
}

static int reply_bytes(resmgr_context_t *ctp, struct obd_ocb *ocb, const char *data, size_t n)
{
    if (MsgReply(ctp->rcvid, (long)n, data, n) == -1) {
        if (errno != ESRCH)
            perror("obd_gw: MsgReply");
    } else {
        ocb->base.offset += (off_t)n;
    }
    return _RESMGR_NOREPLY;
}

static int build_snapshot(struct obd_ocb *ocb)
{
    size_t used = 0;
    for (size_t i = 0; i < DEVICE_COUNT; ++i) {
        const struct obd_device *dev = &devices[i];
        if (!dev->seen)
            continue;
        int n = snprintf(ocb->snapshot + used, sizeof ocb->snapshot - used,
                         "{\"device\":\"%s\",\"uid\":%u,\"requests\":%" PRIu64
                         ",\"last_pid\":\"%s\",\"status\":\"%s\"}\n",
                         dev->name, (unsigned)dev->uid, dev->requests,
                         dev->last_pid, obd_status_name[dev->status]);
        if (n < 0 || (size_t)n >= sizeof ocb->snapshot - used)
            return EOVERFLOW;
        used += (size_t)n;
    }
    ocb->snapshot_len = used;
    return EOK;
}

static int read_driver_state(resmgr_context_t *ctp, struct obd_ocb *ocb, size_t want)
{
    if (ocb->base.offset == 0) {
        int status = build_snapshot(ocb);
        if (status != EOK)
            return status;
    }
    if ((size_t)ocb->base.offset >= ocb->snapshot_len || want == 0)
        return reply_bytes(ctp, ocb, NULL, 0);
    size_t offset = (size_t)ocb->base.offset;
    size_t remaining = ocb->snapshot_len - offset;
    return reply_bytes(ctp, ocb, ocb->snapshot + offset, want < remaining ? want : remaining);
}

static int read_pid_device(resmgr_context_t *ctp, struct obd_ocb *ocb,
                           struct obd_device *dev, size_t want)
{
    if (ocb->base.offset != 0 || want == 0)
        return reply_bytes(ctp, ocb, NULL, 0);

    const char *pid = ocb->pending_pid[0] != '\0'
                          ? ocb->pending_pid
                          : (dev->uid == TT_OBD_DONGLE ? "gps" : "vin");

    dev->seen = true;
    ++dev->requests;
    int pid_len = snprintf(dev->last_pid, sizeof dev->last_pid, "%s", pid);
    if (pid_len < 0 || (size_t)pid_len >= sizeof dev->last_pid)
        return EOVERFLOW;

    if (dev->status == OBD_BLOCKED) {
        fprintf(stderr, "obd_gw: refused %s read from %s (uid=%u, blocked)\n",
                pid, dev->name, (unsigned)dev->uid);
        emit_obd_event(dev->name, pid, OBD_BLOCKED);
        return EACCES;
    }

    if (dev->status == OBD_FLAGGED) {
        fprintf(stderr, "obd_gw: flagged %s request #%" PRIu64 " from %s (uid=%u)\n",
                pid, dev->requests, dev->name, (unsigned)dev->uid);
    }
    emit_obd_event(dev->name, pid, dev->status);

    char payload[64];
    int n;
    if (strcmp(pid, "gps") == 0)
        n = snprintf(payload, sizeof payload, "gps -33.868820,151.209290\n");
    else if (strcmp(pid, "speed") == 0)
        n = snprintf(payload, sizeof payload, "speed 48km/h\n");
    else
        n = snprintf(payload, sizeof payload, "vin TELLTALE-SYNTH-001\n");
    if (n < 0 || (size_t)n >= sizeof payload)
        return EOVERFLOW;
    if (want < (size_t)n || ctp->info.dstmsglen < n)
        return EMSGSIZE;

    return reply_bytes(ctp, ocb, payload, (size_t)n);
}

static int read_obd(resmgr_context_t *ctp, io_read_t *msg, struct obd_ocb *ocb)
{
    uid_t uid = (uid_t)-1;
    int status = client_uid_ext(ctp, 0, NULL, &uid);
    if (status != EOK)
        return status;
    if (uid != ocb->uid) {
        fprintf(stderr, "obd_gw: uid mismatch on read (open=%u current=%u)\n",
                (unsigned)ocb->uid, (unsigned)uid);
        return EACCES;
    }

    status = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    if (status != EOK)
        return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE)
        return ENOSYS;
    if (ocb->base.offset < 0)
        return EINVAL;

    uint64_t requested = _IO_READ_GET_NBYTES(msg);
    size_t want = requested > SIZE_MAX ? SIZE_MAX : (size_t)requested;

    if (tt_driver(uid))
        return read_driver_state(ctp, ocb, want);

    struct obd_device *dev = find_device(uid);
    if (dev == NULL)
        return EACCES;
    return read_pid_device(ctp, ocb, dev, want);
}

static int handle_driver_command(const char *cmd)
{
    struct obd_device *dongle = find_device(TT_OBD_DONGLE);
    if (dongle == NULL)
        return ENOENT;

    const char *pid = strcmp(dongle->last_pid, "none") == 0 ? "gps" : dongle->last_pid;
    if (strcmp(cmd, "block 271") == 0) {
        dongle->seen = true;
        dongle->status = OBD_BLOCKED;
        if (tt_store(TT_OBD_BLOCK_FILE, "1\n", 2, true) == -1)
            perror("obd_gw: persist block state");
        fprintf(stderr, "obd_gw: driver blocked unknown-dongle (uid=271)\n");
        emit_obd_event(dongle->name, pid, OBD_BLOCKED);
        return EOK;
    }
    if (strcmp(cmd, "unblock 271") == 0) {
        if (tt_store(TT_OBD_BLOCK_FILE, "0\n", 2, true) == -1) {
            int err = errno;
            perror("obd_gw: persist unblock state");
            return err;
        }
        dongle->seen = true;
        dongle->status = OBD_FLAGGED;
        fprintf(stderr, "obd_gw: driver unblocked unknown-dongle (uid=271 -> flagged)\n");
        emit_obd_event(dongle->name, pid, OBD_FLAGGED);
        return EOK;
    }
    return EINVAL;
}

static int receive_obd_ctl(message_context_t *ctp, int code, unsigned flags, void *handle)
{
    (void)code;
    (void)flags;
    (void)handle;

    uid_t uid = (uid_t)-1;
    int status = tt_client_uid_ext(ctp->info.scoid, &uid);
    if (status == EOK && !tt_driver(uid)) {
        log_unknown_refusal(uid);
        status = EACCES;
    }
    if (status == EOK) {
        if (ctp->info.srcmsglen != sizeof(struct tt_obd_ctl) ||
            ctp->info.msglen != sizeof(struct tt_obd_ctl)) {
            status = EINVAL;
        } else {
            struct tt_obd_ctl ctl;
            memcpy(&ctl, ctp->msg, sizeof ctl);
            if (ctl.type != TT_MSG_OBD_CTL || (ctl.blocked != 0 && ctl.blocked != 1))
                status = EINVAL;
            else
                status = handle_driver_command(ctl.blocked ? "block 271" : "unblock 271");
        }
    }
    tt_reply(ctp->rcvid, status);
    return 0;
}

static int write_obd(resmgr_context_t *ctp, io_write_t *msg, struct obd_ocb *ocb)
{
    uid_t uid = (uid_t)-1;
    int status = client_uid_ext(ctp, 0, NULL, &uid);
    if (status != EOK)
        return status;
    if (uid != ocb->uid) {
        fprintf(stderr, "obd_gw: uid mismatch on write (open=%u current=%u)\n",
                (unsigned)ocb->uid, (unsigned)uid);
        return EACCES;
    }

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

    if (tt_driver(uid)) {
        status = handle_driver_command(command);
        if (status != EOK)
            return status;
        _IO_SET_WRITE_NBYTES(ctp, n);
        return EOK;
    }

    struct obd_device *dev = find_device(uid);
    if (dev == NULL)
        return EACCES;
    const char *pid = canonical_pid(command);
    if (pid == NULL) {
        if (strncmp(command, "block", 5) == 0 || strncmp(command, "unblock", 7) == 0) {
            fprintf(stderr, "obd_gw: refused control command '%s' from non-driver uid=%u\n",
                    command, (unsigned)uid);
            return EACCES;
        }
        return EINVAL;
    }

    int pid_len = snprintf(ocb->pending_pid, sizeof ocb->pending_pid, "%s", pid);
    if (pid_len < 0 || (size_t)pid_len >= sizeof ocb->pending_pid)
        return EOVERFLOW;
    _IO_SET_WRITE_NBYTES(ctp, n);
    return EOK;
}

static void restore_block_state(void)
{
    struct obd_device *dongle = find_device(TT_OBD_DONGLE);
    if (dongle == NULL)
        return;
    char state[2] = {0};
    if (tt_load(TT_OBD_BLOCK_FILE, state, sizeof state) == 0) {
        if (state[0] == '1' && state[1] == '\n') {
            dongle->seen = true;
            dongle->status = OBD_BLOCKED;
            fprintf(stderr, "obd_gw: restored persisted block on unknown-dongle (uid=271)\n");
            return;
        }
        if (state[0] == '0' && state[1] == '\n')
            return;
        errno = EINVAL;
    } else if (errno == ENOENT) {
        return;
    }
    /* Corrupted or unreadable block state fails closed on unknown-dongle. */
    perror("obd_gw: restore block state (failing closed)");
    dongle->seen = true;
    dongle->status = OBD_BLOCKED;
}

int main(void)
{
    events_fd = open(TT_EVENT_FILE, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW);
    if (events_fd == -1) {
        perror("obd_gw: open Telltale event log");
        return EXIT_FAILURE;
    }
    restore_block_state();

    dispatch_t *dispatch = dispatch_create();
    if (dispatch == NULL) {
        perror("obd_gw: dispatch_create");
        return EXIT_FAILURE;
    }

    static resmgr_connect_funcs_t connect;
    static resmgr_io_funcs_t io;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect, _RESMGR_IO_NFUNCS, &io);
    connect.open = open_obd;
    io.read = read_obd;
    io.write = write_obd;

    static iofunc_funcs_t allocators = {
        .nfuncs = _IOFUNC_NFUNCS, .ocb_calloc = alloc_ocb, .ocb_free = free_ocb
    };
    static iofunc_mount_t mount = {.funcs = &allocators};
    iofunc_attr_init(&obd_attr, S_IFREG | 0666, NULL, NULL);
    obd_attr.mount = &mount;

    resmgr_attr_t res = {.nparts_max = 1, .msg_max_size = 2048};
    if (resmgr_attach(dispatch, &res, TT_OBD_DEV, _FTYPE_ANY, 0,
                      &connect, &io, &obd_attr) == -1) {
        perror("obd_gw: resmgr_attach " TT_OBD_DEV);
        return EXIT_FAILURE;
    }

    message_attr_t msg_attr = {.nparts_max = 1, .msg_max_size = 2048};
    if (message_attach(dispatch, &msg_attr, TT_MSG_OBD_CTL, TT_MSG_OBD_CTL,
                       receive_obd_ctl, NULL) == -1 ||
        name_attach(dispatch, TT_OBD_NAME, 0) == NULL) {
        perror("obd_gw: attach control channel " TT_OBD_NAME);
        return EXIT_FAILURE;
    }

    dispatch_context_t *context = dispatch_context_alloc(dispatch);
    if (context == NULL) {
        perror("obd_gw: dispatch_context_alloc");
        return EXIT_FAILURE;
    }

    /* Drop root abilities now that /dev/obd and events_fd are attached. */
    int status = procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_AOP_DENY |
                                 PROCMGR_AOP_LOCK | PROCMGR_AID_EOL);
    if (status != EOK) {
        fprintf(stderr, "obd_gw: drop root abilities: %s\n", strerror(status));
        return EXIT_FAILURE;
    }

    int policy = SCHED_OTHER;
    struct sched_param priority = {0};
    status = pthread_getschedparam(pthread_self(), &policy, &priority);
    if (status != EOK) {
        fprintf(stderr, "obd_gw: pthread_getschedparam: %s\n", strerror(status));
        return EXIT_FAILURE;
    }
    fprintf(stderr, "obd_gw: ready pid=%d dispatch_base=%d policy=%s\n",
            getpid(), priority.sched_priority,
            policy == SCHED_FIFO ? "FIFO" : "OTHER");

    for (;;) {
        dispatch_context_t *next = dispatch_block(context);
        if (next == NULL) {
            if (errno == EINTR)
                continue;
            perror("obd_gw: dispatch_block");
            return EXIT_FAILURE;
        }
        context = next;
        if (dispatch_handler(context) == -1 && errno != ESRCH)
            perror("obd_gw: dispatch_handler");
    }
}

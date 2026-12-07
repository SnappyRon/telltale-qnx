/*
 * ble_sim: QNX 8.0 /dev/ble synthetic Bluetooth Low Energy tracker simulator (Telltale Part D)
 *
 * Interface specification (see telltale/qnx/DEVICES.md):
 *   Path: /dev/ble (mode 0444; driver uid 200 or root only, via iofunc_client_info_ext)
 *   read() -> one JSON object per line (NDJSON) matching ARCHITECTURE.md §4 & ruling R4:
 *     {"tag":"driver-phone","trips_seen":N,"days":D,"known":true,"status":"known"}
 *     {"tag":"key-fob","trips_seen":N,"days":D,"known":true,"status":"known"}
 *     {"tag":"unknown-1","trips_seen":M,"days":D,"known":false,"status":"monitoring|flagged"}
 *
 * Correlation model:
 *   Known driver devices keep fixed synthetic addresses and remain quiet.
 *   An unknown Bluetooth tracker tag rotates its random MAC address on every trip
 *   (C0:7A:01:00:00:XX) while retaining a stable synthetic payload signature; correlating
 *   the signature across trips flags unknown-1 once seen on >= 3 trips.
 */

#include "telltale.h"
#include "devices.h"

struct ble_ocb;
#define IOFUNC_OCB_T struct ble_ocb
#include <sys/iofunc.h>
#include <sys/dispatch.h>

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

enum {
    BLE_FLAG_THRESHOLD = 3,
    BLE_FAST_TRIPS = 11,
    BLE_SEED_DAYS = 1 + (BLE_FAST_TRIPS - 1) / 3 /* 4: the fast start's synthetic days */
};

struct ble_sighting {
    char address[18];
    const char *payload_sig;
    bool known;
    const char *tag;
};

struct ble_tag {
    const char *tag;
    const char *payload_sig;
    char last_address[18];
    uint32_t trips_seen;
    uint32_t days;
    bool known;
    const char *status;
};

struct ble_ocb {
    iofunc_ocb_t base;
    uid_t uid;
    char snapshot[512];
    size_t snapshot_len;
};

static iofunc_attr_t ble_attr;
static int events_fd = -1;
static pthread_mutex_t state_lock = PTHREAD_MUTEX_INITIALIZER;

static struct ble_tag tags[] = {
    {
        .tag = "driver-phone",
        .payload_sig = "SYNTH_DRIVER_PHONE_01",
        .last_address = "02:11:22:33:44:01",
        .known = true,
        .status = "known"
    },
    {
        .tag = "key-fob",
        .payload_sig = "SYNTH_KEY_FOB_02",
        .last_address = "02:11:22:33:44:02",
        .known = true,
        .status = "known"
    },
    {
        .tag = "unknown-1",
        .payload_sig = "BT_TRACKER_TAG_SIG_A1",
        .last_address = "C0:7A:01:00:00:01",
        .known = false,
        .status = "monitoring"
    }
};
#define TAG_COUNT (sizeof tags / sizeof tags[0])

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
            fprintf(stderr, "ble_sim: free client info: %s\n", strerror(free_status));
    }
    return EOK;
}

static struct ble_tag *correlate_by_signature(const struct ble_sighting *sighting)
{
    for (size_t i = 0; i < TAG_COUNT; ++i) {
        if (strcmp(tags[i].payload_sig, sighting->payload_sig) == 0)
            return &tags[i];
    }
    return NULL;
}

static int apply_trip(uint32_t trip_num, bool *emit_unknown, uint32_t *unknown_trips,
                      const char **unknown_status, char rotated_addr[18])
{
    struct ble_sighting batch[3];
    size_t count = 0;

    batch[count++] = (struct ble_sighting){
        .address = "02:11:22:33:44:01",
        .payload_sig = "SYNTH_DRIVER_PHONE_01",
        .known = true,
        .tag = "driver-phone"
    };
    batch[count++] = (struct ble_sighting){
        .address = "02:11:22:33:44:02",
        .payload_sig = "SYNTH_KEY_FOB_02",
        .known = true,
        .tag = "key-fob"
    };

    /* Unknown Bluetooth tracker tag appears on most trips (e.g. skips every 4th trip
     * after trip 3) and rotates its random BLE address every trip while keeping a
     * stable payload signature. */
    bool unknown_present = (trip_num <= 3U) || (trip_num % 4U != 0U);
    if (unknown_present) {
        unsigned octet = (unsigned)((trip_num - 1U) % 254U) + 1U;
        int n = snprintf(batch[count].address, sizeof batch[count].address,
                         "C0:7A:01:00:00:%02X", octet);
        if (n < 0 || (size_t)n >= sizeof batch[count].address)
            return EOVERFLOW;
        batch[count].payload_sig = "BT_TRACKER_TAG_SIG_A1";
        batch[count].known = false;
        batch[count].tag = "unknown-1";
        ++count;
    }

    int lock_err = pthread_mutex_lock(&state_lock);
    if (lock_err != EOK)
        return lock_err;

    *emit_unknown = false;
    /* Q-DQ (auditor N6): the day counter follows real time. The fast start
     * (a trip every 2 s) seeds a short synthetic history of at most
     * BLE_SEED_DAYS days; after that one day is added per 24 h of target
     * uptime, so days <= BLE_SEED_DAYS + ceil(uptime / 24 h). Trips keep
     * their simulator cadence (labelled simulated everywhere). */
    uint32_t synthetic_days = 1U + (trip_num - 1U) / 3U;
    if (synthetic_days > BLE_SEED_DAYS)
        synthetic_days = BLE_SEED_DAYS;
    int64_t up_ms = tt_ms(CLOCK_MONOTONIC);
    if (up_ms > 0)
        synthetic_days += (uint32_t)(up_ms / 86400000);
    for (size_t i = 0; i < count; ++i) {
        struct ble_tag *entry = correlate_by_signature(&batch[i]);
        if (entry == NULL)
            continue;
        ++entry->trips_seen;
        entry->days = synthetic_days;
        int addr_len = snprintf(entry->last_address, sizeof entry->last_address,
                                "%s", batch[i].address);
        if (addr_len < 0 || (size_t)addr_len >= sizeof entry->last_address) {
            pthread_mutex_unlock(&state_lock);
            return EOVERFLOW;
        }
        if (!entry->known) {
            entry->status = entry->trips_seen >= BLE_FLAG_THRESHOLD ? "flagged" : "monitoring";
            *emit_unknown = true;
            *unknown_trips = entry->trips_seen;
            *unknown_status = entry->status;
            snprintf(rotated_addr, 18, "%s", entry->last_address);
        }
    }

    int unlock_err = pthread_mutex_unlock(&state_lock);
    if (unlock_err != EOK)
        return unlock_err;
    return EOK;
}

static void record_unknown_event(uint32_t trips_seen, const char *status, const char *addr)
{
    if (events_fd == -1)
        return;
    if (strcmp(status, "flagged") == 0 && trips_seen == BLE_FLAG_THRESHOLD) {
        fprintf(stderr, "ble_sim: flagged Bluetooth tracker tag unknown-1 "
                        "(rotating address %s, stable payload signature, %" PRIu32 " trips)\n",
                addr, trips_seen);
    }
    tt_event(events_fd,
             "{\"type\":\"ble\",\"tag\":\"unknown-1\",\"trips_seen\":%" PRIu32 ",\"status\":\"%s\"}",
             trips_seen, status);
}

static void *sim_thread(void *arg)
{
    (void)arg;
    uint32_t trip = 1;
    for (;;) {
        long delay_ms = trip < BLE_FAST_TRIPS ? 2000L : 30000L;
        if (tt_sleep_ms(delay_ms) == -1) {
            perror("ble_sim: sleep");
            return NULL;
        }
        ++trip;
        bool emit_unknown = false;
        uint32_t unknown_trips = 0;
        const char *unknown_status = "monitoring";
        char addr[18] = {0};
        int err = apply_trip(trip, &emit_unknown, &unknown_trips, &unknown_status, addr);
        if (err != EOK) {
            fprintf(stderr, "ble_sim: trip update failed: %s\n", strerror(err));
            continue;
        }
        if (emit_unknown)
            record_unknown_event(unknown_trips, unknown_status, addr);
    }
}

static struct ble_ocb *alloc_ocb(resmgr_context_t *ctp, iofunc_attr_t *attr)
{
    (void)ctp;
    (void)attr;
    return calloc(1, sizeof(struct ble_ocb));
}

static void free_ocb(struct ble_ocb *ocb)
{
    free(ocb);
}

static int open_ble(resmgr_context_t *ctp, io_open_t *msg, RESMGR_HANDLE_T *handle, void *extra)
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
    bool detector_ro = uid == TT_DETECT && (msg->connect.ioflag & _IO_FLAG_WR) == 0; /* T-AI-1 */
    if (!tt_driver(uid) && !detector_ro && !metadata_only) {
        int free_status = iofunc_client_info_ext_free(&info);
        if (free_status != EOK)
            fprintf(stderr, "ble_sim: free client info: %s\n", strerror(free_status));
        return EACCES;
    }

    status = iofunc_open(ctp, msg, attr, NULL, info);
    int free_status = iofunc_client_info_ext_free(&info);
    if (free_status != EOK)
        fprintf(stderr, "ble_sim: free client info: %s\n", strerror(free_status));
    if (status != EOK)
        return status;

    struct ble_ocb *ocb = alloc_ocb(ctp, attr);
    if (ocb == NULL)
        return ENOMEM;
    ocb->uid = uid;
    status = iofunc_ocb_attach(ctp, msg, (iofunc_ocb_t *)ocb, attr, NULL);
    if (status != EOK)
        free_ocb(ocb);
    return status;
}

static int reply_bytes(resmgr_context_t *ctp, struct ble_ocb *ocb, const char *data, size_t n)
{
    if (MsgReply(ctp->rcvid, (long)n, data, n) == -1) {
        if (errno != ESRCH)
            perror("ble_sim: MsgReply");
    } else {
        ocb->base.offset += (off_t)n;
    }
    return _RESMGR_NOREPLY;
}

static int build_snapshot(struct ble_ocb *ocb)
{
    int lock_err = pthread_mutex_lock(&state_lock);
    if (lock_err != EOK)
        return lock_err;

    size_t used = 0;
    int status = EOK;
    for (size_t i = 0; i < TAG_COUNT; ++i) {
        const struct ble_tag *t = &tags[i];
        int n = snprintf(ocb->snapshot + used, sizeof ocb->snapshot - used,
                         "{\"tag\":\"%s\",\"trips_seen\":%" PRIu32 ",\"days\":%" PRIu32
                         ",\"known\":%s,\"status\":\"%s\"}\n",
                         t->tag, t->trips_seen, t->days,
                         t->known ? "true" : "false", t->status);
        if (n < 0 || (size_t)n >= sizeof ocb->snapshot - used) {
            status = EOVERFLOW;
            break;
        }
        used += (size_t)n;
    }
    ocb->snapshot_len = status == EOK ? used : 0;

    int unlock_err = pthread_mutex_unlock(&state_lock);
    return status != EOK ? status : unlock_err;
}

static int read_ble(resmgr_context_t *ctp, io_read_t *msg, struct ble_ocb *ocb)
{
    uid_t uid = (uid_t)-1;
    int status = client_uid_ext(ctp, 0, NULL, &uid);
    if (status != EOK)
        return status;
    if (uid != ocb->uid || (!tt_driver(uid) && uid != TT_DETECT)) /* T-AI-1 */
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

    if (ocb->base.offset == 0) {
        status = build_snapshot(ocb);
        if (status != EOK)
            return status;
    }
    if ((size_t)ocb->base.offset >= ocb->snapshot_len || want == 0)
        return reply_bytes(ctp, ocb, NULL, 0);

    size_t offset = (size_t)ocb->base.offset;
    size_t remaining = ocb->snapshot_len - offset;
    return reply_bytes(ctp, ocb, ocb->snapshot + offset, want < remaining ? want : remaining);
}

static int parse_events_fd(int argc, char **argv)
{
    if (argc == 1) {
        int fd = open(TT_EVENT_FILE, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW);
        if (fd == -1)
            perror("ble_sim: open Telltale event log");
        return fd;
    }
    if (argc != 2)
        return -2;
    char *end;
    errno = 0;
    long fd = strtol(argv[1], &end, 10);
    if (errno != 0 || end == argv[1] || *end != '\0' || fd < 3 || fd > INT_MAX)
        return -2;
    if (fcntl((int)fd, F_SETFD, FD_CLOEXEC) == -1) {
        perror("ble_sim: set FD_CLOEXEC on event log");
        return -2;
    }
    return (int)fd;
}

int main(int argc, char **argv)
{
    events_fd = parse_events_fd(argc, argv);
    if (events_fd == -2) {
        fprintf(stderr, "usage: ble_sim [events_fd]\n");
        return EXIT_FAILURE;
    }

    bool emit_unknown = false;
    uint32_t unknown_trips = 0;
    const char *unknown_status = "monitoring";
    char addr[18] = {0};
    int status = apply_trip(1, &emit_unknown, &unknown_trips, &unknown_status, addr);
    if (status != EOK) {
        fprintf(stderr, "ble_sim: initial trip failed: %s\n", strerror(status));
        return EXIT_FAILURE;
    }
    if (emit_unknown)
        record_unknown_event(unknown_trips, unknown_status, addr);

    dispatch_t *dispatch = dispatch_create();
    if (dispatch == NULL) {
        perror("ble_sim: dispatch_create");
        return EXIT_FAILURE;
    }

    static resmgr_connect_funcs_t connect;
    static resmgr_io_funcs_t io;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect, _RESMGR_IO_NFUNCS, &io);
    connect.open = open_ble;
    io.read = read_ble;

    static iofunc_funcs_t allocators = {
        .nfuncs = _IOFUNC_NFUNCS, .ocb_calloc = alloc_ocb, .ocb_free = free_ocb
    };
    static iofunc_mount_t mount = {.funcs = &allocators};
    iofunc_attr_init(&ble_attr, S_IFREG | 0444, NULL, NULL);
    ble_attr.mount = &mount;

    resmgr_attr_t res = {.nparts_max = 1, .msg_max_size = 2048};
    if (resmgr_attach(dispatch, &res, TT_BLE_DEV, _FTYPE_ANY, 0,
                      &connect, &io, &ble_attr) == -1) {
        perror("ble_sim: resmgr_attach " TT_BLE_DEV);
        return EXIT_FAILURE;
    }

    dispatch_context_t *context = dispatch_context_alloc(dispatch);
    if (context == NULL) {
        perror("ble_sim: dispatch_context_alloc");
        return EXIT_FAILURE;
    }

    /* Drop pathspace ability now that /dev/ble is attached. */
    if (geteuid() == 0) {
        status = procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_AOP_DENY |
                                    PROCMGR_AOP_LOCK | PROCMGR_AID_EOL);
    } else {
        status = procmgr_ability(0, PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY |
                                    PROCMGR_AOP_LOCK | PROCMGR_AID_PATHSPACE,
                                    PROCMGR_AID_EOL);
    }
    if (status != EOK) {
        fprintf(stderr, "ble_sim: drop abilities: %s\n", strerror(status));
        return EXIT_FAILURE;
    }

    pthread_t thread;
    status = pthread_create(&thread, NULL, sim_thread, NULL);
    if (status != EOK) {
        fprintf(stderr, "ble_sim: pthread_create: %s\n", strerror(status));
        return EXIT_FAILURE;
    }

    for (;;) {
        dispatch_context_t *next = dispatch_block(context);
        if (next == NULL) {
            if (errno == EINTR)
                continue;
            perror("ble_sim: dispatch_block");
            return EXIT_FAILURE;
        }
        context = next;
        if (dispatch_handler(context) == -1 && errno != ESRCH)
            perror("ble_sim: dispatch_handler");
    }
}

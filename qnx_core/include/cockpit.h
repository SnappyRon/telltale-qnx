/*
 * cockpit.h - shared protocol and helpers for the QNX self-healing cockpit.
 *
 * Process layout (all on QNX 8.0):
 *
 *   cockpit_supervisor  (SCHED_FIFO 50)  spawns everything, restarts what dies
 *     |- vehicle_hub    resource manager at /dev/vehicle
 *     |                 - receives sensor reports by QNX message passing
 *     |                 - verifies HMAC-SHA256 on every report
 *     |                 - streams JSON telemetry over TCP :9090
 *     |- sensor speed   (SCHED_FIFO 30)  timer pulse every 50 ms
 *     |- sensor battery (SCHED_FIFO 25)
 *     |- sensor tires   (SCHED_FIFO 20)
 *
 * Sensors and the supervisor open("/dev/vehicle") and then MsgSend() private
 * messages on that file descriptor. On QNX a file descriptor *is* a message
 * passing connection, so this is a direct, synchronous, priority-inheriting
 * send/receive/reply exchange with the hub, with no sockets or pipes in between.
 */
#ifndef COCKPIT_H
#define COCKPIT_H

#include <stdint.h>
#include <stddef.h>
#include <sys/iomsg.h>

#define COCKPIT_DEVICE        "/dev/vehicle"
#define COCKPIT_TCP_PORT      9090
#define COCKPIT_DATA_DIR      "/data/cockpit"
#define COCKPIT_BLACKBOX      COCKPIT_DATA_DIR "/blackbox.csv"
#define COCKPIT_DEFAULT_KEY   "qnx-cockpit-demo-key"   /* override with env COCKPIT_KEY */

#define SENSOR_PERIOD_MS      50     /* 20 Hz */
#define SENSOR_STALE_MS       250    /* 5 missed periods: flag as STALE */
#define SENSOR_HUNG_MS        500    /* 10 missed periods: kill so it gets restarted */

/* Private message types must be above _IO_MAX so they don't collide with
 * the standard resource-manager messages (open, read, write, ...). */
#define COCKPIT_MSG_BASE      (_IO_MAX + 0x100)
enum {
    MSG_SENSOR_REPORT = COCKPIT_MSG_BASE + 1,
    MSG_SUPERVISOR_EVENT,
    COCKPIT_MSG_LAST = COCKPIT_MSG_BASE + 0x0f
};

enum sensor_id { SENSOR_SPEED = 0, SENSOR_BATTERY, SENSOR_TIRES, SENSOR_COUNT };

static const char *const SENSOR_NAMES[SENSOR_COUNT] = { "speed", "battery", "tires" };
static const int SENSOR_PRIORITY[SENSOR_COUNT] = { 30, 25, 20 };

/* Commands the hub hands back to a sensor in its reply. */
enum sensor_cmd { CMD_NONE = 0, CMD_CRASH, CMD_FREEZE, CMD_DRIFT, CMD_RESET };

typedef struct {
    uint16_t type;          /* MSG_SENSOR_REPORT, must be first */
    uint16_t version;
    uint32_t sensor_id;
    int32_t  pid;
    uint32_t seq;           /* per-process sequence, rejects replays */
    uint64_t sent_us;       /* cockpit_now_us() at send time */
    float    values[6];
    uint8_t  mac[32];       /* HMAC-SHA256 over everything above */
} sensor_report_t;

typedef struct {
    int32_t  status;        /* 0 accepted, else an errno-style reason */
    uint32_t command;       /* enum sensor_cmd */
} hub_reply_t;

enum sup_event { SUP_RESTARTED = 1, SUP_HUB_STARTED };

typedef struct {
    uint16_t type;          /* MSG_SUPERVISOR_EVENT */
    uint16_t event;         /* enum sup_event */
    uint32_t sensor_id;
    int32_t  old_pid;
    int32_t  new_pid;
    int32_t  wait_status;   /* waitpid() status of the dead process */
    uint64_t detect_us;     /* when the supervisor saw it die */
    uint64_t respawn_us;    /* when the replacement was running */
} sup_event_t;

/* --- helpers (common.c) --- */
uint64_t cockpit_now_us(void);                 /* ClockCycles() based, microseconds */
int      cockpit_set_fifo(int priority);       /* current thread -> SCHED_FIFO */
const char *cockpit_key(size_t *len);
void     cockpit_sign(sensor_report_t *r);
int      cockpit_verify(const sensor_report_t *r);  /* 1 if MAC is valid */
int      sensor_from_name(const char *name);  /* -1 if unknown */

/* --- sha256.c --- */
void hmac_sha256(const uint8_t *key, size_t keylen,
                 const uint8_t *msg, size_t msglen, uint8_t out[32]);

#endif

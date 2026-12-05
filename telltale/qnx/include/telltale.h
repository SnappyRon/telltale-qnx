#ifndef TELLTALE_H
#define TELLTALE_H

#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>
#include <sys/types.h>
#include <time.h>

#define TT_HOME "/data/telltale"
#define TT_MODE_FILE TT_HOME "/state"
#define TT_KEY_FILE TT_HOME "/key"
#define TT_LEDGER_FILE TT_HOME "/ledger.log"
#define TT_LEDGER_COUNT_FILE TT_HOME "/ledger.count"
#define TT_EVENT_FILE TT_HOME "/events.jsonl"
#define TT_EVENT_PREV_FILE TT_HOME "/events.1.jsonl"
#define TT_WEB_DIR TT_HOME "/web"
#define TT_OBD_BLOCK_FILE TT_HOME "/obd_blocked"
#define TT_SUPER_STATE_FILE TT_HOME "/super.state"
#define TT_RUN_DIR TT_HOME "/runtime"
#define TT_FIX_FILE TT_RUN_DIR "/last_fix"
#define TT_CRASH_FILE TT_RUN_DIR "/crash_latch"
#define TT_TAMPER_FILE TT_RUN_DIR "/ledger.tamper"
#define TT_REFUSAL_FILE TT_RUN_DIR "/refusal_windows" /* C1: survives locd death */

#define TT_LOCATION "/dev/location"
#define TT_CONTROL "/dev/location-ctl"
#define TT_LEDGER "/dev/location-ledger"
#define TT_CONFIRM "/dev/location-confirm" /* C1: in-car confirm, uid 205 only */
#define TT_OBD "/dev/obd"
#define TT_BLE_DEV "/dev/ble"
#define TT_GNSS_NAME "telltale_gnss"
#define TT_CRASH_NAME "telltale_crashd"
#define TT_PULSE_NAME "telltale_locd"
#define TT_SUPER_NAME "telltale_super"

enum {
    TT_DRIVER = 200, TT_NAV = 210, TT_CLOUD = 220, TT_INSURER = 230,
    TT_SOS = 240, TT_GNSS = 250, TT_CRASHD = 260,
    TT_OBD_SCANNER = 270, TT_OBD_DONGLE = 271, TT_BLE = 280
};
/* C1: the in-car console / steering-wheel button. Only this kernel-verified uid
 * can commit a privacy loosening that locd holds as pending. */
enum { TT_HMI = 205, TT_PENDING_MS = 15000 };
/* T-AI-1: the detector's own uid, and the car's local-time offset (Sydney,
 * AEDT) used to define "overnight" for the synthetic week and detector F1. */
enum { TT_DETECT = 290, TT_DETECT_VERIFY = 291 /* G3a-09: key-holding verifier */, TT_LOCAL_UTC_OFFSET_MIN = 660 };
enum {
    TT_SUP_PRIO = 30, TT_LOC_PRIO = 25, TT_OBD_PRIO = 22, TT_GNSS_PRIO = 20,
    TT_SOS_PRIO = 35, TT_CRASH_PRIO = 40, TT_OTHER_PRIO = 10
};

enum {
    TT_HTTP_PORT = 9090,
    TT_EVENT_MAX_BYTES = 1024 * 1024
};

enum tt_mode { TT_UNFOLLOW, TT_DISCREET, TT_SHARING, TT_MODE_COUNT };
extern const char *const tt_mode_name[TT_MODE_COUNT];

enum {
    TT_MSG_FIX = 0x7101, TT_MSG_CRASH = 0x7102, TT_MSG_CRASH_ACK = 0x7103,
    TT_MSG_SUPER = 0x7104,
    TT_PULSE_CRASH = 42, TT_KEY_BYTES = 32, TT_MAC_HEX = 64
};

enum tt_sup_op {
    TT_SUP_STATUS = 1,
    TT_SUP_CRASH = 2,
    TT_SUP_KILL_GUARDIAN = 3,
    TT_SUP_CLOUD_NONCOMPLIANT = 4,
    TT_SUP_VERIFY_LEDGER = 7,
    TT_SUP_TAMPER_DEMO = 8,
    TT_SUP_RESET_DEMO = 9,
    TT_SUP_HTTP_REFUSAL = 11
};

struct tt_sup_req {
    uint16_t type;
    uint16_t op;
    char detail[44];
};

struct tt_sup_rep {
    int32_t status;
    int32_t guardian_pid;
    uint32_t guardian_restarts;
    int32_t verify_ok;
    int64_t last_restart_ms;
    int64_t uptime_s;
    uint64_t entries;
    int64_t bad_entry;
};

struct tt_fix {
    uint16_t type;
    uint16_t ignition;
    int32_t lat_e6;
    int32_t lon_e6;
    int32_t kmh;
    uint32_t trip;
};

struct tt_crash_ack {
    uint16_t type;
    uint64_t cycles;
};

struct tt_ready {
    int64_t ms;
    enum tt_mode mode;
};

int64_t tt_ms(clockid_t clock);
int tt_sleep_ms(long ms);
bool tt_driver(uid_t uid);
bool tt_valid_fix(const struct tt_fix *fix);
int tt_close(int fd, int result);
int tt_read_exact(int fd, void *buffer, size_t size);
int tt_write_all(int fd, const void *buffer, size_t size);
int tt_load(const char *path, void *buffer, size_t size);
int tt_load_key(uint8_t key[TT_KEY_BYTES]);
int tt_store(const char *path, const void *buffer, size_t size, bool durable);
int tt_unlink(const char *path);
int tt_set_identity(uid_t uid);
void tt_event(int fd, const char *format, ...) __attribute__((format(printf, 2, 3)));

#endif

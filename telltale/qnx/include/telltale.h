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
#define TT_RUN_DIR TT_HOME "/runtime"
#define TT_FIX_FILE TT_RUN_DIR "/last_fix"
#define TT_CRASH_FILE TT_RUN_DIR "/crash_latch"

#define TT_LOCATION "/dev/location"
#define TT_CONTROL "/dev/location-ctl"
#define TT_LEDGER "/dev/location-ledger"
#define TT_GNSS_NAME "telltale_gnss"
#define TT_CRASH_NAME "telltale_crashd"
#define TT_PULSE_NAME "telltale_locd"

enum {
    TT_DRIVER = 200, TT_NAV = 210, TT_CLOUD = 220, TT_INSURER = 230,
    TT_SOS = 240, TT_GNSS = 250, TT_CRASHD = 260
};
enum {
    TT_SUP_PRIO = 30, TT_LOC_PRIO = 25, TT_GNSS_PRIO = 20,
    TT_SOS_PRIO = 35, TT_CRASH_PRIO = 40, TT_OTHER_PRIO = 10
};

enum tt_mode { TT_UNFOLLOW, TT_DISCREET, TT_SHARING, TT_MODE_COUNT };
extern const char *const tt_mode_name[TT_MODE_COUNT];

enum {
    TT_MSG_FIX = 0x7101, TT_MSG_CRASH = 0x7102, TT_MSG_CRASH_ACK = 0x7103,
    TT_PULSE_CRASH = 42, TT_KEY_BYTES = 32, TT_MAC_HEX = 64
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

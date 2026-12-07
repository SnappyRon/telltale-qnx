# Telltale — QNX 8.0 Architecture Diagram

Every process name, numeric user ID (`uid`), scheduling policy/priority, channel name, resource manager path, and HTTP/SSE route in this diagram is verified directly against `telltale/qnx/include/` and `telltale/qnx/src/`. All GNSS, BLE, OBD, and crash inputs are simulated; QEMU timings are emulated.

## System Topology (Mermaid)

```mermaid
flowchart LR
    subgraph QNX["QNX 8.0 Microkernel Target (QEMU aarch64le)"]
        subgraph SUP["Supervision & Control"]
            tt_super["tt_super\nuid 0 (root)\nMain: FIFO 30 (death pulses)\nWeb thread: inherits sender prio\nch: telltale_super"]
            in_car["ttctl confirm / tt_button\ndrops to uid 205 (TT_HMI)\nOTHER 10 (QNX console)"]
        end

        subgraph SENSORS["Simulated Inputs & Priority Trigger"]
            gnss_sim["gnss_sim (simulated)\nuid 250 (TT_GNSS)\nFIFO 20"]
            crashd["crashd (simulated airbag)\nuid 260 (TT_CRASHD)\nFIFO 40\nch: telltale_crashd"]
            obd_scanner["obd_sim scanner (sim)\nuid 270 (TT_OBD_SCANNER)\nOTHER 10"]
            obd_dongle["obd_sim dongle (sim)\nuid 271 (TT_OBD_DONGLE)\nOTHER 10"]
        end

        subgraph RESMGR["QNX Resource Managers (ConnectClientInfo uid checks)"]
            locd["locd (Location Guardian)\nuid 0 -> drops abilities\nDispatch: FIFO 25 | Crash thread: FIFO 40\n/dev/location, /dev/location-ctl\n/dev/location-ledger, /dev/location-confirm\nch: telltale_gnss, telltale_locd"]
            obd_gw["obd_gw\nuid 0 -> drops abilities\nFIFO 22\n/dev/obd"]
            ble_sim["ble_sim (simulated)\nuid 280 (TT_BLE)\nOTHER 10\n/dev/ble"]
            tt_detect["tt_detect (Detector & AI Referee)\ndrops to uid 290 (TT_DETECT), OTHER 10\nchild verifier: uid 291 (TT_DETECT_VERIFY)\n/dev/detect, /dev/detect-insights\n/dev/detect-verify"]
        end

        subgraph CLIENTS["Location Clients (separate processes)"]
            nav["tt_client nav\nuid 210 (TT_NAV)\nOTHER 10 (in-cabin)"]
            cloud["tt_client cloud\nuid 220 (TT_CLOUD)\nOTHER 10 (off-car)"]
            insurer["tt_client insurer\nuid 230 (TT_INSURER)\nOTHER 10 (off-car)"]
            sos["tt_client sos (sim SOS)\nuid 240 (TT_SOS)\nFIFO 35 (reply-blocked)"]
        end

        subgraph STORAGE["Persisted State & Event Log"]
            ledger_file["/data/telltale/ledger.log\nHMAC-SHA256 chain (root key)"]
            events_log["/data/telltale/events.jsonl\n(0640 root:200, in-place rotation)"]
        end

        tt_httpd["tt_httpd (HTTP/1.1 + SSE Bridge)\nuid 200 (TT_DRIVER)\nOTHER 10 | TCP :9090\nStatic single-file dist/index.html"]
    end

    subgraph HOST["Host / Browser (outside QNX)"]
        browser["Browser Dashboard\nScreen & QNX X-ray views\n(toggle with X)"]
        ai_exp["telltale/ai/ Explainer (optional)\nGoogle Gemini API / Claude\ncounts-only input"]
    end

    %% Sensor & trigger IPC
    gnss_sim -- "MsgSend (TT_MSG_FIX 0x7101)\n-> telltale_gnss" --> locd
    crashd -- "MsgSendPulsePtr (code 42, prio 40)\n-> telltale_locd" --> locd
    obd_scanner -- "read/write /dev/obd" --> obd_gw
    obd_dongle -- "read/write /dev/obd" --> obd_gw

    %% Client reads & SOS reply-blocked wait
    nav -- "read /dev/location (exact)" --> locd
    cloud -- "read /dev/location (exact|city|EACCES)" --> locd
    insurer -- "read /dev/location (speed only)" --> locd
    sos -- "MsgSend TT_MSG_SOS_WAIT (0x7106)\nreply-blocked -> telltale_locd" --> locd
    locd -- "MsgReply (exact fix on crash)" --> sos

    %% In-car confirm (uid 205 only)
    in_car -- "read/write /dev/location-confirm\n(uid 205 only)" --> locd

    %% Supervision
    tt_super -- "procmgr_event_notify death pulse\n& fail-closed respawn" --> locd
    tt_super -- "supervises all 13 children" --> tt_httpd

    %% Detector & referee data flow
    locd -- "append HMAC receipts" --> ledger_file
    locd -- "O_APPEND JSONL events" --> events_log
    obd_gw -- "O_APPEND events" --> events_log
    ble_sim -- "O_APPEND events" --> events_log
    tt_detect -- "read-only /dev/obd & /dev/ble\n+ verified ledger receipts" --> obd_gw
    tt_detect -- "read-only /dev/ble" --> ble_sim
    tt_detect -- "read-only /dev/location-ledger" --> locd

    %% tt_httpd bridges to QNX services
    tt_httpd -- "read /dev/location-ctl & -ledger\nwrite mode requests (held if loosening)" --> locd
    tt_httpd -- "read / write block 271 -> /dev/obd" --> obd_gw
    tt_httpd -- "read /dev/ble" --> ble_sim
    tt_httpd -- "read /dev/detect & -insights\nwrite/read /dev/detect-verify" --> tt_detect
    tt_httpd -- "MsgSend TT_MSG_SUPER -> telltale_super" --> tt_super
    events_log -- "tail -> SSE /api/events" --> tt_httpd

    %% Host HTTP/SSE paths
    tt_httpd -- "HTTP :9090 GET /api/state, /ledger,\n/ledger/verify, /history, /facts, /insights\n+ SSE /api/events + single-file HTML" --> browser
    browser -- "POST /api/control (Host + Origin\n+ X-Telltale-Driver: 1)" --> tt_httpd
    tt_httpd -- "GET /api/facts (counts only)" --> ai_exp
    ai_exp -- "POST /api/insights (candidate text\nchecked by QNX allow-list)" --> tt_httpd
```

### AI Referee Trust Boundary
QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown. The host explainer reads only `GET /api/facts` (counts only; never `/api/history` or `/api/state`), sends only counts to the LLM, and submits candidate wording to `POST /api/insights` → `tt_httpd` → `/dev/detect-verify` (`tt_detect`). Rejected candidates are never shown on the Screen view.

---

## Source-Code Verification Notes

All process names, numeric UIDs, priorities, channel names, and resource manager paths above were verified against `telltale/qnx/` on branch `tt/docs-video`:

### 1. UIDs, Priorities, Paths & Channels (`telltale/qnx/include/telltale.h`)
- **Resource manager paths** (`telltale/qnx/include/telltale.h:26-31`):
  ```c
  #define TT_LOCATION "/dev/location"
  #define TT_CONTROL "/dev/location-ctl"
  #define TT_LEDGER "/dev/location-ledger"
  #define TT_CONFIRM "/dev/location-confirm" /* C1: in-car confirm, uid 205 only */
  #define TT_OBD "/dev/obd"
  #define TT_BLE_DEV "/dev/ble"
  ```
- **Named IPC channels** (`telltale/qnx/include/telltale.h:32-35`):
  ```c
  #define TT_GNSS_NAME "telltale_gnss"
  #define TT_CRASH_NAME "telltale_crashd"
  #define TT_PULSE_NAME "telltale_locd"
  #define TT_SUPER_NAME "telltale_super"
  ```
- **User IDs** (`telltale/qnx/include/telltale.h:37-47`):
  ```c
  enum {
      TT_DRIVER = 200, TT_NAV = 210, TT_CLOUD = 220, TT_INSURER = 230,
      TT_SOS = 240, TT_GNSS = 250, TT_CRASHD = 260,
      TT_OBD_SCANNER = 270, TT_OBD_DONGLE = 271, TT_BLE = 280
  };
  enum { TT_HMI = 205, TT_PENDING_MS = 15000 };
  enum { TT_DETECT = 290, TT_DETECT_VERIFY = 291 /* G3a-09: key-holding verifier */, TT_LOCAL_UTC_OFFSET_MIN = 660 };
  ```
- **Scheduling priorities** (`telltale/qnx/include/telltale.h:48-51`):
  ```c
  enum {
      TT_SUP_PRIO = 30, TT_LOC_PRIO = 25, TT_OBD_PRIO = 22, TT_GNSS_PRIO = 20,
      TT_SOS_PRIO = 35, TT_CRASH_PRIO = 40, TT_OTHER_PRIO = 10
  };
  ```
- **HTTP port & message/pulse constants** (`telltale/qnx/include/telltale.h:54,61-65` and `telltale/qnx/include/sos_msg.h:28`):
  ```c
  TT_HTTP_PORT = 9090
  TT_MSG_FIX = 0x7101, TT_MSG_CRASH = 0x7102, TT_MSG_CRASH_ACK = 0x7103,
  TT_MSG_SUPER = 0x7104, TT_PULSE_CRASH = 42
  enum { TT_MSG_SOS_WAIT = 0x7106 };
  ```

### 2. Supervised Process Table (`telltale/qnx/src/tt_super.c`)
- **All 13 supervised children** (`telltale/qnx/src/tt_super.c:33-47`):
  ```c
  static struct child children[] = {
      {.program = "locd", .priority = TT_LOC_PRIO, .detected_ms = -1},
      {.program = "gnss_sim", .uid = TT_GNSS, .priority = TT_GNSS_PRIO, .detected_ms = -1},
      {.program = "crashd", .uid = TT_CRASHD, .priority = TT_CRASH_PRIO, .detected_ms = -1},
      {.program = "tt_client", .role = "nav", .uid = TT_NAV, .detected_ms = -1},
      {.program = "tt_client", .role = "cloud", .uid = TT_CLOUD, .detected_ms = -1},
      {.program = "tt_client", .role = "insurer", .uid = TT_INSURER, .detected_ms = -1},
      {.program = "tt_client", .role = "sos", .uid = TT_SOS, .priority = TT_SOS_PRIO, .detected_ms = -1},
      {.program = "tt_httpd", .uid = TT_DRIVER, .detected_ms = -1},
      {.program = "obd_gw", .priority = TT_OBD_PRIO, .detected_ms = -1},
      {.program = "obd_sim", .role = "scanner", .uid = TT_OBD_SCANNER, .detected_ms = -1},
      {.program = "obd_sim", .role = "dongle", .uid = TT_OBD_DONGLE, .detected_ms = -1},
      {.program = "ble_sim", .uid = TT_BLE, .detected_ms = -1},
      {.program = "tt_detect", .detected_ms = -1}
  };
  ```
- **Scheduling policy helper** (`telltale/qnx/src/tt_super.c:71-75`):
  ```c
  struct sched_param params = {.sched_priority = priority > 0 ? priority : TT_OTHER_PRIO};
  return sched_setscheduler(0, priority > 0 ? SCHED_FIFO : SCHED_OTHER, &params);
  ```
- **Supervisor main thread priority & split web thread** (`telltale/qnx/src/tt_super.c:737,762-782`):
  - Main supervision thread: `set_priority(TT_SUP_PRIO)` (`SCHED_FIFO`, priority 30), receiving death pulses on an unnamed private channel (`ChannelCreate(0)` + `arm_death_pulses(sup_coid)`).
  - Web control thread: `name_attach(NULL, TT_SUPER_NAME, 0)` (`telltale_super`), inherits caller priority (`OTHER 10` from `tt_httpd`).

### 3. Per-Process Attachments, Threads & Ability Drops
- **`locd`** (`telltale/qnx/src/locd.c:1648-1656,1692,1863-1875`):
  - Dedicated crash pulse thread: `pthread_attr_setschedpolicy(&attr, SCHED_FIFO)` at `TT_CRASH_PRIO` (40) on fixed-priority channel `tt_fixed_channel(TT_PULSE_NAME)` (`telltale_locd`).
  - GNSS channel: `name_attach(dispatch, TT_GNSS_NAME, 0)` (`telltale_gnss`).
  - Resource manager devices: `resmgr_attach(...)` for `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger`, `/dev/location-confirm`, followed by `procmgr_ability(...)` privilege drop.
- **`crashd`** (`telltale/qnx/src/crashd.c:42-50`): attaches fixed-priority channel `tt_fixed_channel(TT_CRASH_NAME)` (`telltale_crashd`) and denies non-root abilities via `procmgr_ability()`.
- **`obd_gw`** (`telltale/qnx/src/obd_gw.c:469-482`): attaches `/dev/obd` via `resmgr_attach()`, authorizes `TT_DRIVER` (200) and read-only `TT_DETECT` (290), then drops root abilities via `procmgr_ability()`.
- **`ble_sim`** (`telltale/qnx/src/ble_sim.c:414-431`): attaches `/dev/ble` via `resmgr_attach()`, authorizes `TT_DRIVER` (200) and read-only `TT_DETECT` (290), then drops pathspace ability.
- **`tt_detect`** (`telltale/qnx/src/detect.c:1111,1144-1172`): spawns key-holding child verifier dropping to `TT_DETECT_VERIFY` (291), attaches `/dev/detect` (`0444`), `/dev/detect-insights` (`0444`), and `/dev/detect-verify` (`0666`) via `resmgr_attach()`, then drops parent to `TT_DETECT` (290) and denies abilities.
- **In-car confirm tools** (`telltale/qnx/src/ttctl.c:70`, `telltale/qnx/src/tt_button.c:324`): drop to `TT_HMI` (205) via `tt_set_identity(TT_HMI)` before opening `/dev/location-confirm`.
- **`tt_httpd`** (`telltale/qnx/src/tt_httpd.c:1193,1200,2556`): runs as `TT_DRIVER` (200), binds TCP `TT_HTTP_PORT` (`9090`), serves static single-file `dist/index.html` + `/api/*` JSON + `/api/events` SSE (tailing `/data/telltale/events.jsonl`), and bridges `/api/facts`, `/api/insights`, and `POST /api/insights` to `/dev/detect*`.

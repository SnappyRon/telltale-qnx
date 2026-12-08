# Telltale — QNX 8.0 Architecture Diagram

The diagram shows the QNX target, its simulated inputs and the browser. Process settings are base priorities unless identified as fixed; QNX timings shown in recordings are emulated.

## System Topology (Mermaid)

```mermaid
flowchart LR
    subgraph QNX["QNX 8.0 Microkernel Target (QEMU aarch64le)"]
        subgraph SUP["Supervision & Control"]
            tt_super["tt_super\nuid 0 (root)\nMain: FIFO 30 (death pulses)\nWeb thread: OTHER 10 base, sender-priority inheritance\nch: telltale_super"]
            in_car["ttctl confirm / tt_button\nconsole controls use effective uid 205 (TT_HMI)\ntrusted root can adopt uid 205"]
        end

        subgraph SENSORS["Simulated Inputs & Priority Trigger"]
            gnss_sim["gnss_sim (simulated)\nuid 250 (TT_GNSS)\nFIFO 20"]
            crashd["crashd (simulated airbag)\nuid 260 (TT_CRASHD)\nFIFO 40\nch: telltale_crashd"]
            obd_scanner["obd_sim scanner (sim)\nuid 270 (TT_OBD_SCANNER)\nOTHER 10"]
            obd_dongle["obd_sim dongle (sim)\nuid 271 (TT_OBD_DONGLE)\nOTHER 10"]
        end

        subgraph RESMGR["QNX resource managers (kernel-supplied caller credentials)"]
            locd["locd (Location Guardian)\nuid 0, restricts abilities after setup\nDispatch base: FIFO 25 | Fixed crash thread: FIFO 40\n/dev/location, /dev/location-ctl\n/dev/location-ledger, /dev/location-confirm\nch: telltale_gnss, telltale_locd"]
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

        tt_httpd["tt_httpd (HTTP/1.1 + SSE bridge)\nuid 200 (TT_DRIVER)\nOTHER 10 base | TCP :9090\nServes /data/telltale/web/index.html at /"]
    end

    subgraph HOST["Host / Browser (outside QNX)"]
        browser["Browser Dashboard\nScreen & QNX X-ray views\n(toggle with X)"]
        ai_exp["Optional host explainer (separate integration)\nStructured QNX facts and candidate wording"]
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

    %% Direct confirmation gate and supervisor channels
    in_car -- "read held request and write confirm to /dev/location-confirm\nQNX checks effective uid 205" --> locd
    tt_super -- "observes kernel death pulse and respawns locd" --> locd
    tt_super -- "supervises tt_httpd as one of 13 direct children" --> tt_httpd

    %% Detector & referee data flow
    locd -- "append HMAC receipts" --> ledger_file
    locd -- "O_APPEND JSONL events" --> events_log
    obd_gw -- "O_APPEND events" --> events_log
    ble_sim -- "O_APPEND events" --> events_log
    tt_detect -- "read-only /dev/obd" --> obd_gw
    tt_detect -- "read-only /dev/ble" --> ble_sim
    tt_detect -- "opens /data/telltale/ledger.log read-only before dropping privileges; separate verifier checks the chain" --> ledger_file

    %% tt_httpd bridges to QNX services
    tt_httpd -- "reads /dev/location-ctl and /dev/location-ledger; writes mode requests to /dev/location-ctl" --> locd
    tt_httpd -- "reads /dev/obd and writes block commands there; requests unblock through /dev/location-ctl" --> obd_gw
    tt_httpd -- "read /dev/ble" --> ble_sim
    tt_httpd -- "reads /dev/detect and /dev/detect-insights; writes candidate and reads verdict on /dev/detect-verify" --> tt_detect
    tt_httpd -- "MsgSend TT_MSG_SUPER -> telltale_super" --> tt_super
    events_log -- "tail -> SSE /api/events" --> tt_httpd

    %% Host HTTP/SSE paths
    tt_httpd -- "GET /api/state, /api/ledger, /api/ledger/verify, /api/history, /api/facts, /api/insights; SSE /api/events; static HTML at /" --> browser
    browser -- "POST /api/control with loopback Host, matching Origin, JSON and X-Telltale-Driver: 1" --> tt_httpd
    ai_exp -- "GET /api/facts and POST /api/insights" --> tt_httpd
```

### AI Referee Trust Boundary
QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown. QNX exposes structured facts without raw GPS coordinates at `GET /api/facts`. `POST /api/insights` hands a candidate to `tt_httpd`, which writes it to `/dev/detect-verify` and reads the verdict. Accepted insights are available from `GET /api/insights`; the live rejection can be shown in QNX X-ray. The optional host explainer is a separate integration with its own disclosure and recording requirements.

---

## Source-Code Verification Notes

Process names, IDs, priorities, device paths and channel names were checked against `telltale/qnx/src/` and `telltale/qnx/include/` on main `901dcdf`.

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
- **All 13 direct children** (`telltale/qnx/src/tt_super.c:33-47`):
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

### 3. Per-Process Attachments, Threads, Credentials & Ability Scope
- **Supervisor (`tt_super.c:683-689,713-717,737,762-782`):** The supervisor's main thread runs at `FIFO 30` and receives kernel process-death pulses (`procmgr_event_notify`) on an unnamed private channel. The supervisor's web thread starts with `OTHER 10` base and uses message-driven priority inheritance on `telltale_super`.
- **Guardian (`locd.c:1648-1656,1692,1863-1897`):** The guardian dispatch thread starts at `FIFO 25` base and its fixed-priority crash thread runs at `FIFO 40` on `telltale_locd`. It attaches `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger`, and `/dev/location-confirm` via `resmgr_attach()`, attaches `telltale_gnss` via `name_attach()`, and restricts root-domain abilities after setup via `procmgr_ability()`.
- **Crash simulator (`crashd.c:42-50`):** Attaches fixed-priority channel `telltale_crashd` and locks down non-root `PATHSPACE` ability via `procmgr_ability()`.
- **OBD & BLE managers (`obd_gw.c:156,304,469-482`, `ble_sim.c:249,325,414-431`):** `obd_gw` and `ble_sim` permit detector UID 290 to read, and their dashboard credential check also accepts trusted root. `obd_gw` restricts root-domain abilities after setup; `ble_sim` locks down non-root `PATHSPACE` as well.
- **Detector & referee (`detect.c:1081-1173`):** The detector parser runs at effective UID 290 and its separate key-holding verifier at 291, opening `/data/telltale/ledger.log` read-only before dropping privileges and denying both root and non-root ability domains. It attaches `/dev/detect` (`0444`), `/dev/detect-insights` (`0444`), and `/dev/detect-verify` (`0666`).
- **In-car confirm controls (`ttctl.c:confirm()`, `tt_button.c:main()`):** When launched as root, `ttctl.c:confirm()` and `tt_button.c:main()` switch to UID 205 before opening `/dev/location-confirm`. Trusted root on the target can adopt UID 205.
- **HTTP/SSE bridge (`tt_httpd.c:1193,1200,2094-2098,2556`):** `tt_httpd` runs at effective UID 200 (`OTHER 10` base), serves `/data/telltale/web/index.html` at `/`, and exposes JSON and SSE on TCP port `9090`.

# Telltale

Connected-car location access can be misused to follow someone. Telltale is a QNX 8.0 prototype that shows where simulated vehicle data goes and lets the driver cut off the simulated carmaker client with Unfollow. Signed records show what Telltale recorded during that Unfollow window, and a separate local simulated SOS client can still receive a fix after a crash signal.

![Telltale dashboard in Sharing mode with simulated data](telltale/web/screenshots/01-sharing.png)

*Screen view with mock data.*

**Demo video** `<VIDEO_URL>`

## Problem and potential impact

Abusive partners have used connected-car apps to track victims. [Kashmir Hill, “Your Car Is Tracking You. Abusive Partners May Be, Too.”, The New York Times, December 31, 2023](https://www.nytimes.com/2023/12/31/technology/car-trackers-gps-abuse.html).

California SB 1394, signed September 27, 2024 (Chapter 655, Statutes of 2024), requires covered automakers to provide an in-vehicle way to immediately disable connected-vehicle location access. SB 719 (2026) later revised the implementation timeline. [SB 1394](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202320240SB1394), [SB 719](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB719).

An in-car disable control could help carmakers address those requirements and earn drivers’ trust.

A telltale is a dashboard warning lamp.

### Code tour and on-target evidence

| QNX code | Test evidence |
| --- | --- |
| [`locd.c:attach_devices()`](telltale/qnx/src/locd.c#L1701) attaches the `/dev/location` resource manager | [Held cloud descriptor refused and in-car console confirmation](docs/evidence/PUBLIC-EVIDENCE.md#held-descriptor-and-console-confirmation) |
| [`ipc.c:tt_client_uid()`](telltale/qnx/src/ipc.c#L7) gets caller identity using `ConnectClientInfo()` | [50 refused simulated cloud retries](docs/evidence/PUBLIC-EVIDENCE.md#sub-millisecond-sos-and-separate-retry-test) |
| [`locd.c:release_sos()`](telltale/qnx/src/locd.c#L1473) releases the simulated SOS fix and samples `ClockCycles()` | [Emulated crash-to-SOS timings](docs/evidence/PUBLIC-EVIDENCE.md#crash-pulse-timing-trace) |
| [`tt_super.c:arm_death_pulses()`](telltale/qnx/src/tt_super.c#L753) subscribes to QNX process-death pulses | [40 emulated guardian restart measurements](docs/evidence/PUBLIC-EVIDENCE.md#guardian-recovery-across-40-restarts) |
| [`detect.c:g_check()`](telltale/qnx/src/detect.c#L976) checks explanation grammar and fact values on QNX | [QNX rejection and acceptance of referee fixtures](docs/evidence/PUBLIC-EVIDENCE.md#referee-acceptance-and-rejection) |

- **QNX version:** QNX Neutrino 8.0 (QNX SDP 8.0, QNX Everywhere non-commercial license)
- **Target:** QEMU `aarch64le` (`qemu-system-aarch64`, TCG software emulation) via `mkqnximage`
- **Toolchain:** `qcc -Vgcc_ntoaarch64le` inside the `qsc-linux` Linux Docker container (see [SETUP.md](SETUP.md))

---

## What It Does

- **Three privacy modes (`Sharing`, `Discreet`, `Unfollow`)**:
  - **Sharing**: Sharing gives the simulated cloud client exact location. Navigation stays exact in each mode, and the insurer client receives speed only.
  - **Discreet**: Reduces the simulated cloud client to city-level location; navigation stays exact, and the insurer client receives speed only.
  - **Unfollow**: Denies new opens from the simulated cloud client and returns `EACCES` on old cloud handles; navigation stays exact, and the insurer client receives speed only. Simulated SOS is a separate flow.
- **Signed receipt ledger**: Records signed disclosure leases, refusal summaries, mode changes, and request outcomes in a tamper-evident HMAC-SHA256 ledger exposed read-only at `/dev/location-ledger` and verifiable on demand. Simulated SOS can release even if receipt storage is unavailable.
- **Tracker and port-device findings**:
  - A simulated Bluetooth scanner (`/dev/ble`) reports unknown tag sightings across trips and days.
  - An OBD-II gateway (`/dev/obd`) mediates port queries by OS-checked caller UID, flags unknown dongles requesting GPS data, and accepts `block` from the dashboard service (UID 200) or trusted root. The dashboard requests unblock through the confirmation flow. Direct gateway unblock requires trusted root.
  - A dedicated pattern detector (`tt_detect`) exposes structured facts (`/dev/detect`) — combining verified ledger facts with BLE and OBD simulator counters — and accepted insights (`/dev/detect-insights`) for the driver UI.
- **In-car confirmation**: Tightening privacy takes effect immediately. Loosening privacy (for example, moving from `Unfollow` to `Discreet` or `Sharing`, or unblocking a blocked OBD device) is held pending for 15 seconds and only commits when confirmed from the in-car console control (`TT_HMI`, OS-checked effective UID 205) via `/dev/location-confirm` (`tt_button` or `ttctl confirm`). Unconfirmed requests expire automatically on a kernel timer.
- **Screen and QNX X-ray.** Screen shows the active privacy mode, pending confirmations, receipts, and tracker and port findings. On the QNX target, X-ray shows live disclosure and refusal counts, referee verdicts, emulated SOS and restart timings, the guardian PID, and signed receipt entries and chain verification. The process and device map uses fixed labels for the configured role UIDs and `SCHED_FIFO` priorities.

---

## Architecture Summary

Telltale runs as isolated C processes under a `SCHED_FIFO` supervisor (`tt_super`) on QNX 8.0 (`aarch64le`). `tt_super`, `locd`, and `obd_gw` run as root (with `locd` and `obd_gw` denying and locking root-domain abilities after setup), while non-root services drop to dedicated role UIDs (`200`–`291`). Selected services restrict their QNX abilities after startup:

- **`tt_super`** (UID 0, FIFO 30): Spawns and supervises 13 direct child processes, receives `PROCMGR_EVENT_PROCESS_DEATH` pulses on a private channel (reaping children and respawning with backoff on rapid repeated deaths), and serves web control requests on a separate `SCHED_OTHER` (priority 10 base) thread with default message-driven priority inheritance.
- **`locd`** (UID 0, FIFO 25 dispatch base, FIFO 40 crash thread): QNX resource manager owning `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger`, and `/dev/location-confirm`; receives GNSS fixes on `telltale_gnss` and crash pulses on `telltale_locd`.
- **`crashd`** (UID 260, FIFO 40) & **`tt_client` (`sos`, UID 240, FIFO 35)**: `crashd` sends a priority-40 `MsgSendPulsePtr()` crash pulse; `locd`'s FIFO-40 crash thread wakes the reply-blocked SOS waiter and defers crash-path filesystem logging, and `tt_client` (`sos`) receives the reply.
- **`obd_gw`** (UID 0, FIFO 22), **`obd_sim`** (UIDs 270/271), **`ble_sim`** (UID 280), **`gnss_sim`** (UID 250, FIFO 20): Resource-manager OBD-II gateway and simulated vehicle/tracker sources.
- **`tt_detect`** (UID 290, plus forked HMAC key-holding verifier at UID 291): Resource manager owning `/dev/detect`, `/dev/detect-insights`, and `/dev/detect-verify`, with both domains denied and locked via `procmgr_ability()`.
- **`tt_httpd`** (UID 200): Serves the static web dashboard from `/data/telltale/web` and `/api/*` HTTP + SSE endpoints on port `9090`.

---

## Why a real-time OS

The crash path runs at a higher fixed priority than routine work, so the QNX scheduler can give it CPU time while lower-priority tasks are busy. In the emulated QEMU SOS study, the worst crash-to-in-memory release time was **86 µs** with one FIFO-34 busy loop and **62 µs** with two, over 20 trials per condition. The worst crash-to-SOS-client time across those 40 trials was **62,067 µs**. In the separate emulated target C freeze run, guardian restart times ranged from **32 to 141 ms** across 40 trials. [SOS timing under load](docs/evidence/PUBLIC-EVIDENCE.md#sos-timing-under-load), [guardian restart measurements](docs/evidence/PUBLIC-EVIDENCE.md#guardian-recovery-across-40-restarts).

---

## QNX APIs Used

This inventory maps the QNX-specific interfaces central to Telltale and selected POSIX and Unix support calls to their exact `file:function` call sites in `telltale/qnx/src/` and `telltale/qnx/include/`. QNX-specific rows cover Neutrino IPC, resource managers, process-manager abilities and events, native system logging, cycle timing, affinity, and pulse delivery. Plain POSIX rows cover portable scheduling, timing, and process primitives. The credential row separately marks the non-POSIX Unix extension (`setgroups()`).

Every row below is grep-verified against the source on this branch. See [docs/README-QNX-APIS-evidence.md](docs/README-QNX-APIS-evidence.md) for the exact matched source lines and [docs/README-QNX-APIS.md](docs/README-QNX-APIS.md) for the standalone inventory.

### 1. Resource Managers & `/dev/*` Virtual Devices

| Device Path | `file:function` | Permissions | Classification | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `/dev/location` (`TT_LOCATION`) | `telltale/qnx/src/locd.c:attach_devices()` | `0444` | QNX-specific (`resmgr_attach`) | Per-caller location reads (nav, cloud, insurer, SOS) and SOS `_IO_MSG` latency reports. |
| `/dev/location-ctl` (`TT_CONTROL`) | `telltale/qnx/src/locd.c:attach_devices()` | `0666` | QNX-specific (`resmgr_attach`) | Status reads and mode, cancel, and reset writes are accepted from the dashboard service (effective UID 200) or trusted root. Privacy-loosening mode requests are held for confirmation. |
| `/dev/location-ledger` (`TT_LEDGER`) | `telltale/qnx/src/locd.c:attach_devices()` | `0444` | QNX-specific (`resmgr_attach`) | Read-only signed receipt stream for effective UID 200 or trusted root. |
| `/dev/location-confirm` (`TT_CONFIRM`) | `telltale/qnx/src/locd.c:attach_devices()` | `0666` | QNX-specific (`resmgr_attach`) | In-car confirmation endpoint. Reading a pending request and confirming it require OS-checked effective UID 205. Trusted root can launch the console tool under that identity. |
| `/dev/obd` (`TT_OBD_DEV`) | `telltale/qnx/src/obd_gw.c:main()` | `0666` | QNX-specific (`resmgr_attach`) | Mediates scanner and dongle PID queries. Accepts `block` from effective UID 200 or trusted root, accepts `unblock` from effective UID 0, and grants UID 290 read-only access. The HTTP bridge sends `block` here and queues `unblock` through the in-car confirmation flow. |
| `/dev/ble` (`TT_BLE_DEV`) | `telltale/qnx/src/ble_sim.c:main()` | `0444` | QNX-specific (`resmgr_attach`) | Simulated BLE scan results (NDJSON). Read access is gated to effective UID 200, effective UID 290, and trusted root. |
| `/dev/detect` | `telltale/qnx/src/detect.c:main()` | `0444` | QNX-specific (`resmgr_attach`) | Read-only structured privacy facts (F1/F2/F3) for effective UID 200 or trusted root. |
| `/dev/detect-insights` | `telltale/qnx/src/detect.c:main()` | `0444` | QNX-specific (`resmgr_attach`) | Read-only accepted AI and rule-based insights for effective UID 200 or trusted root. |
| `/dev/detect-verify` | `telltale/qnx/src/detect.c:main()` | `0666` | QNX-specific (`resmgr_attach`) | Write-then-read referee endpoint for effective UID 200 or trusted root. Checks candidate insight wording against verified facts. |

| API | Classification | `file:function` | Role in Telltale |
| :--- | :--- | :--- | :--- |
| `dispatch_create()` | QNX-specific | `telltale/qnx/src/locd.c:run()`, `obd_gw.c:main()`, `ble_sim.c:main()`, `detect.c:main()` | Creates the resource-manager dispatch handle (retaining default QNX message-driven priority inheritance). |
| `dispatch_create_channel()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_fixed_channel()` | Wraps an explicit fixed-priority channel (`ChannelCreate`) in a dispatch handle for `name_attach()`. |
| `dispatch_context_alloc()` / `dispatch_block()` / `dispatch_handler()` | QNX-specific | `telltale/qnx/src/locd.c:run()`, `obd_gw.c:main()`, `ble_sim.c:main()`, `detect.c:main()` | Allocates a dispatch context, waits for messages, and dispatches registered handlers (`locd` also attaches custom message and pulse handlers). |
| `resmgr_attach()` | QNX-specific | `telltale/qnx/src/locd.c:attach_devices()`, `obd_gw.c:main()`, `ble_sim.c:main()`, `detect.c:main()` | Binds each `/dev/*` path and its connect/I/O handler tables into the QNX pathname space. |
| `resmgr_msgget()` | QNX-specific | `telltale/qnx/src/locd.c:get_command()`, `locd.c:msg_device()`, `obd_gw.c:write_obd()`, `detect.c:write_detect()` | Copies client write payloads or `_IO_MSG` payloads from the client's message buffer into the resource manager. |
| `_RESMGR_NOREPLY` | QNX-specific | `telltale/qnx/src/locd.c:read_reply()`, `locd.c:read_location()`, `locd.c:unblock_device()`, `obd_gw.c:reply_bytes()`, `ble_sim.c:reply_bytes()`, `detect.c:read_detect()` | Suppresses automatic dispatch replies after `MsgReply()`, when deferring a reply for a waiting SOS reader, or during unblock handling. |
| `iofunc_func_init()` / `iofunc_attr_init()` | QNX-specific | `telltale/qnx/src/locd.c:attach_devices()`, `obd_gw.c:main()`, `ble_sim.c:main()`, `detect.c:main()` | Initializes default POSIX connect/I/O handler tables and per-device `iofunc_attr_t` structures with custom OCB allocators. |
| `iofunc_open()` / `iofunc_ocb_attach()` | QNX-specific | `telltale/qnx/src/locd.c:open_device()`, `obd_gw.c:open_obd()`, `ble_sim.c:open_ble()` | Validates open permissions and binds a custom per-open OCB carrying the caller's UID as reported by QNX and per-handle state. |
| `iofunc_open_default()` | QNX-specific | `telltale/qnx/src/detect.c:open_detect()` | Completes default open processing after `open_detect()` accepts effective UID 200 or trusted root. |
| `iofunc_read_verify()` / `_IO_READ_GET_NBYTES()` | QNX-specific | `telltale/qnx/src/locd.c:read_device()`, `obd_gw.c:read_obd()`, `ble_sim.c:read_ble()`, `detect.c:read_detect()` | Verifies read access on the OCB and extracts the requested byte count from `io_read_t`. |
| `iofunc_write_verify()` / `_IO_WRITE_GET_NBYTES()` / `_IO_SET_WRITE_NBYTES()` | QNX-specific | `telltale/qnx/src/locd.c:get_command()`, `locd.c:write_confirm()`, `locd.c:write_control()`, `obd_gw.c:write_obd()`, `detect.c:write_detect()` | `locd.c:get_command()` reads the byte count via `_IO_WRITE_GET_NBYTES()`; `locd.c:write_confirm()` and `locd.c:write_control()` call `get_command()` and directly call `iofunc_write_verify()` and `_IO_SET_WRITE_NBYTES()`; `obd_gw.c:write_obd()` and `detect.c:write_detect()` call all three directly. |
| `iofunc_unblock_default()` / `iofunc_close_ocb_default()` | QNX-specific | `telltale/qnx/src/locd.c:unblock_device()`, `locd.c:close_ocb_device()` | Cancels reply-blocked SOS `read()` waiters on unblock/close, then delegates to default cleanup. |
| `_IO_MSG` / `_IOMGR_PRIVATE_BASE` (`io.msg`) | QNX-specific | `telltale/qnx/include/sos_msg.h` (`TT_SOS_MGRID`), `telltale/qnx/src/clients.c:report_sos_e2e()`, `telltale/qnx/src/locd.c:attach_devices()`, `locd.c:msg_device()` | Custom resource-manager message sent over `/dev/location` by UID 240 (`TT_SOS`) to report measured end-to-end wake-up latency. |

### 2. Native Message Passing, Channels, Names & Pulses

| API | Classification | `file:function` | Role in Telltale |
| :--- | :--- | :--- | :--- |
| `ChannelCreate()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_fixed_channel()`, `telltale/qnx/src/tt_super.c:main()` | Creates fixed-priority (`_NTO_CHF_FIXED_PRIORITY \| _NTO_CHF_DISCONNECT \| _NTO_CHF_UNBLOCK`) channels for crash handling and a private unnamed channel (`ChannelCreate(0)`) for supervisor death pulses. |
| `ConnectAttach()` | QNX-specific | `telltale/qnx/src/tt_super.c:main()` | Attaches a `_NTO_SIDE_CHANNEL` connection to `tt_super`'s private channel so `procmgr` can deliver death pulses. |
| `ConnectDetach()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_disconnect()` | Releases a server connection ID (`scoid`) on `_PULSE_CODE_DISCONNECT`. |
| `name_attach()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_fixed_channel()`, `telltale/qnx/src/locd.c:run()`, `telltale/qnx/src/tt_super.c:main()` | Registers named IPC endpoints (`telltale_gnss`, `telltale_crashd`, `telltale_locd`, `telltale_super`). |
| `name_open()` / `name_close()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_ipc_close()`, `clients.c:run_sos()`, `crashd.c:send_crash()`, `gnss_sim.c:main()`, `tt_httpd.c:call_super_worker()`, `tt_super.c:handle_super_msg()`, `ttctl.c:request_crash()`, `ttctl.c:reset_demo()`, `c5_probe.c:start_web_client()`, `m2_probe.c:probe_b5_ipc()` | Opens and closes connections to named QNX IPC channels (`name_close` is called directly by `ipc.c:tt_ipc_close()` and `clients.c:run_sos()`). |
| `message_attach()` / `message_connect()` | QNX-specific | `telltale/qnx/src/locd.c:run()` | Attaches the `TT_MSG_FIX` handler (`receive_fix`) to `locd`'s dispatch loop and opens `self_coid` (`MSG_FLAG_SIDE_CHANNEL`) for internal pulses. |
| `pulse_attach()` | QNX-specific | `telltale/qnx/src/locd.c:run()` | Registers pulse handlers (`on_sos_released_pulse`, `on_crash_note_pulse`, `on_pending_timer`) on `locd`'s dispatch channel. |
| `MsgSend()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_send_recv()`, `telltale/qnx/src/clients.c:report_sos_e2e()`, `clients.c:run_sos()` | Synchronous send-block-reply IPC: GNSS fixes, supervisor ops, and crash control/acknowledgement use `ipc.c:tt_send_recv()` (while the crash trigger itself is `MsgSendPulsePtr()` in `crashd.c:send_crash()`); `clients.c:run_sos()` uses `MsgSend()` for the reply-blocked SOS wait (`TT_MSG_SOS_WAIT`), and `clients.c:report_sos_e2e()` sends `_IO_MSG` latency reports. |
| `MsgReceive()` | QNX-specific | `telltale/qnx/src/crashd.c:main()`, `telltale/qnx/src/locd.c:crash_loop()`, `telltale/qnx/src/tt_super.c:web_loop()` | Blocks waiting for messages or pulses on `telltale_crashd`, `telltale_locd`, and `telltale_super`. |
| `MsgReceivePulse()` | QNX-specific | `telltale/qnx/src/tt_super.c:main()` | Waits on `tt_super`'s private channel for `procmgr` process-death pulses, bounded by `TimerTimeout()` (`_NTO_TIMEOUT_RECEIVE`) so the supervisor loop also wakes periodically. |
| `MsgReply()` / `MsgError()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_reply()`, `locd.c:read_reply()`, `locd.c:wake_sos_waiters()`, `locd.c:unblock_device()`, `locd.c:close_ocb_device()`, `locd.c:sos_wait()`, `locd.c:sos_unblock()`, `obd_gw.c:reply_bytes()`, `ble_sim.c:reply_bytes()`, `detect.c:read_detect()`, `tt_super.c:handle_super_msg()` | Direct call split: `read_reply()`, `sos_wait()`, `reply_bytes()`, `read_detect()`, and `handle_super_msg()` directly call `MsgReply()`; `unblock_device()`, `close_ocb_device()`, and `sos_unblock()` directly call `MsgError()`; `ipc.c:tt_reply()` and `locd.c:wake_sos_waiters()` directly call both. |
| `MsgInfo()` | QNX-specific | `telltale/qnx/src/locd.c:unblock_device()` | Checks `_NTO_MI_UNBLOCK_REQ` on a waiting SOS `rcvid` before replying `EINTR`. |
| `MsgSendPulse()` / `MsgSendPulsePtr()` | QNX-specific | `telltale/qnx/src/crashd.c:send_crash()`, `telltale/qnx/src/locd.c:wake_sos_waiters()`, `locd.c:release_sos()`, `locd.c:sos_wait()` | `crashd.c:send_crash()` sends the priority-40 (`TT_CRASH_PRIO`) `TT_PULSE_CRASH` pointer pulse (`MsgSendPulsePtr()`) carrying `ClockCycles()`; `locd.c:wake_sos_waiters()`, `release_sos()`, and `sos_wait()` send internal dispatch notifications (`MsgSendPulse()`) at `TT_LOC_PRIO` (25). |
| `MsgRegisterEvent()` / `SIGEV_PULSE_INIT()` / `SIGEV_MAKE_UPDATEABLE()` | QNX-specific | `telltale/qnx/src/tt_super.c:arm_death_pulses()`, `telltale/qnx/src/locd.c:run()` | Registers the `SYSMGR_COID` death-pulse event in `tt_super` and configures the 15-second pending-request expiry pulse in `locd`. |
| `TimerTimeout()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_send_recv()`, `telltale/qnx/src/clients.c:report_sos_e2e()`, `telltale/qnx/src/tt_super.c:main()` | Bounds selected synchronous IPC send/reply and supervisor receive waits against `CLOCK_MONOTONIC` (while `clients.c:run_sos` intentionally blocks without `TimerTimeout`). |

### 3. OS-Checked Caller Identity, Abilities, Logging, Supervision, Timing & Scheduling

| API | Classification | `file:function` | Role in Telltale |
| :--- | :--- | :--- | :--- |
| `ConnectClientInfo()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_client_uid()`, `telltale/qnx/src/detect.c:client_uid()` | Queries the caller's effective UID (`cred.euid`) as reported by QNX from `scoid` for access control on devices and IPC channels. |
| `ConnectClientInfoExt()` / `ClientInfoExtFree()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_client_uid_ext()` | Queries extended kernel client credentials for supervisor control messages and frees the kernel-allocated structure. |
| `iofunc_client_info_ext()` / `iofunc_client_info_ext_free()` | QNX-specific | `telltale/qnx/src/obd_gw.c:client_uid_ext()`, `obd_gw.c:open_obd()`, `telltale/qnx/src/ble_sim.c:client_uid_ext()`, `ble_sim.c:open_ble()` | Queries and frees extended kernel client credentials in `/dev/obd` and `/dev/ble` open handlers. |
| `procmgr_ability()` | QNX-specific | `telltale/qnx/src/tt_super.c:exec_child()`, `locd.c:run()`, `crashd.c:main()`, `obd_gw.c:main()`, `ble_sim.c:main()`, `detect.c:main()` | `tt_super.c:exec_child()` grants inherited non-root `PATHSPACE` and `CONNECTION` to `crashd` and `PATHSPACE` to `ble_sim`. After setup, `locd` and `obd_gw` deny/lock root-domain abilities; `crashd` locks non-root `PATHSPACE`; `ble_sim` locks root-domain abilities and non-root `PATHSPACE`; `detect`'s parser and verifier deny/lock both domains. |
| `procmgr_event_notify()` (`PROCMGR_EVENT_PROCESS_DEATH`) | QNX-specific | `telltale/qnx/src/tt_super.c:arm_death_pulses()` | Registers a QNX kernel process-death pulse so `tt_super` reaps and respawns crashed children (with backoff on rapid repeated deaths). |
| `slogf()` | QNX-specific | `telltale/qnx/src/locd.c:slog_outcome()`, `locd.c:request_obd_unblock()`, `locd.c:request_loosening()` | Native QNX system logging (`_SLOG_INFO`) for in-car confirmation prompts and outcomes. |
| `ClockCycles()` / `SYSPAGE_ENTRY(qtime)->cycles_per_sec` | QNX-specific | `telltale/qnx/src/crashd.c:send_crash()`, `telltale/qnx/src/locd.c:release_sos()`, `locd.c:run()`, `telltale/qnx/src/clients.c:run_sos()` | Measures pulse-to-release (`locd`) and crash-to-SOS-reply (`clients.c`) cycle deltas and converts them to microseconds via the syspage frequency. |
| `ThreadCtl()` (`_NTO_TCTL_RUNMASK`) | QNX-specific | `telltale/qnx/src/crashd.c:main()`, `telltale/qnx/src/locd.c:crash_loop()` | Pins `crashd` and `locd`'s crash-pulse thread to CPU 0 so `ClockCycles()` deltas are sampled on the same core. |
| `setgroups()` / `setgid()` / `setuid()` | `setgroups`: non-POSIX Unix extension; `setgid`, `setuid`: Plain POSIX | `telltale/qnx/src/common.c:tt_set_identity()`, `telltale/qnx/src/tt_button.c:main()` | Drops non-root processes to dedicated role GID/UIDs and verifies that regaining UID 0 fails in `tt_button`. |
| `fork()` / `execv()` / `waitpid()` / `kill()` / `pipe()` | Plain POSIX | `telltale/qnx/src/tt_super.c:spawn_child()`, `exec_child()`, `reap_children()`, `handle_super_msg()`, `stop_children()`, `telltale/qnx/src/detect.c:main()` | Spawns/reaps the 13 supervised processes, signals `locd` (`SIGKILL` demo) and children (`SIGTERM` shutdown), and isolates `tt_detect`'s key-holding verifier (UID 291) over private pipes. |
| `timer_create()` / `timer_settime()` / `clock_gettime()` | Plain POSIX (+ QNX `SIGEV_PULSE_INIT` delivery) | `telltale/qnx/src/locd.c:run()`, `locd.c:arm_pending_timer()`, `common.c:tt_ms()`, `tt_button.c:ms_since()`, `wait_answer_tty()`, `wait_answer()`, `ai_probe.c:main()` | 15-second monotonic expiry timer for pending requests and monotonic/wall-clock timestamps. |
| `sched_setscheduler()` / `pthread_attr_setsched*()` / `pthread_getschedparam()` / `pthread_mutexattr_setprotocol()` | Plain POSIX | `telltale/qnx/src/tt_super.c:set_priority()`, `start_web_thread()`, `main()`, `telltale/qnx/src/locd.c:start_pulse_thread()`, `run()`, `init_pi_mutex()`, `telltale/qnx/src/obd_gw.c:main()` | `tt_super.c:set_priority()` sets process `SCHED_FIFO` (40/35/30/25/22/20) or `SCHED_OTHER` (10); `locd.c:start_pulse_thread()` and `tt_super.c:start_web_thread()` configure explicit thread attributes; `locd.c:run()` verifies FIFO 25 at startup while `obd_gw.c:main()` logs observed policy/priority; `locd.c:init_pi_mutex()` and `tt_super.c:main()` enable `PTHREAD_PRIO_INHERIT`. |

*(Not used under `telltale/qnx/src/` or `include/`: `slog2_register()`, `devctl()`, and `pthread_setschedparam()`. HMAC-SHA256 receipt signing in `telltale/qnx/src/ledger.c` is project C code, not a QNX OS API.)*

---

## Build & Run

### 1. Run on QNX 8.0 in QEMU

Prerequisites (see [SETUP.md](SETUP.md) for full installation steps):

- **Clone & target directory location**: The build container mounts the selected home directory, normally `$HOME`. Keep the checkout and the QEMU target directory under that directory, including when setting `QNX_TARGET_DIR` (clones outside `$HOME`, such as `/tmp` or `/private/tmp`, will fail at step 3).
- **Host tools**: Homebrew (macOS), QEMU (`brew install qemu`, providing `qemu-system-aarch64`), Docker Desktop with `linux/amd64` support (Rosetta enabled on Apple Silicon), and **Node.js 24+** with `npm` (tested on Node.js 24.12; required because `npm run mock` and the contract scripts run `.ts` files directly with Node type stripping).
- **QNX SDP 8.0 & licence activation**: QNX SDP 8.0 installed at `~/qnx800` with its QNX Everywhere licence activated for the fixed `qsc-linux` container identity via `tools/qsc-linux/qsc.sh` (see [SETUP.md](SETUP.md) Step 3). Without container-identity activation, `qcc` fails with `license check failed`.

Run these commands from the repository root. The default target is A (SSH 2222, dashboard 9090). To use B (SSH 2223, dashboard 9091), run `source tools/qemu/target-b.env` from the repository root in **both** terminals before using the target scripts. For C (SSH 2224, dashboard 9092), use `source tools/qemu/target-c.env` in both terminals. Use the selected dashboard port throughout.

1. **Build the QNX 8.0 `aarch64le` QEMU image** (once per target):
   ```bash
   tools/qemu/build-image.sh
   ```
   *Side effects*: Creates `~/.ssh/qnx_qemu_ed25519` (if not already present) and writes `ifs.bin` and `disk-qemu.vmdk` under `~/qnx-targets/qemu-aarch64le` (override with `QNX_TARGET_DIR`, kept under the mounted home directory). Because `mkqnximage` runs with `--clean`, re-running this script against an existing target directory wipes that target's disk and anything deployed to it.
2. **Boot QNX in QEMU** (keep this terminal open; quit QEMU with `Ctrl-A` then `X`):
   ```bash
   tools/qemu/run.sh
   ```
   Boot takes roughly 15–30 seconds under TCG emulation. Open a **second terminal** for steps 3–6 (if using B or C, run the same `source tools/qemu/target-*.env` command there first) and verify QNX is reachable over SSH:
   ```bash
   tools/qemu/ssh.sh 'uname -a'
   ```
   Expect output similar to `QNX qnx-cockpit 8.0.0 ... aarch64le`.
3. **Cross-compile Telltale inside the `qsc-linux` Docker container** (from your clone under `$HOME`):
   ```bash
   tools/qnx-docker.sh 'make -C telltale/qnx'
   ```
4. **Build the web UI, deploy to QNX, and start `tt_super`**:
   ```bash
   telltale/qnx/deploy.sh
   ```
5. **Open the dashboard** served directly by `tt_httpd` on QNX (default target A):
   ```text
   http://localhost:9090
   ```
   For the target selected above, open `http://localhost:<QNX_TELEMETRY_PORT>`.
6. **Inspect or stop Telltale on QNX**:
   ```bash
   tools/qemu/ssh.sh 'cat /dev/location-ctl'
   telltale/qnx/deploy.sh --stop
   ```

### 2. Run the Local Mock Dashboard (No QNX SDP or QEMU Required)

Requires **Node.js 24+**. Use a non-default `PORT` (such as `8088`) so the mock server does not collide with the QEMU QNX dashboard on port `9090`:

```bash
cd telltale/web
npm ci
npm run build
PORT=8088 npm run mock
```

Then open `http://localhost:8088` in a browser.

---

## Honest Scope & Limitations

- **Simulated vehicle inputs**: GNSS fixes (`gnss_sim`), Bluetooth tracker sightings (`ble_sim`), and OBD-II scanner/dongle traffic (`obd_sim`) are software simulators running as separate QNX processes; no physical CAN, OBD-II, BLE, or GNSS hardware is attached.
- **Simulated Emergency SOS**: Crash-triggered SOS delivery is a local simulated client (`tt_client sos`) receiving the fix over QNX IPC inside the QEMU target, not an external cellular eCall dispatch.
- **Emulated QEMU timings**: Crash-to-SOS and guardian recovery timings are emulated in QEMU with TCG and vary by run. The [target C freeze restart](docs/evidence/PUBLIC-EVIDENCE.md#guardian-restart-trace) is one measured example.
- **Prototype scope:** Telltale is for demonstration and evaluation in QEMU.
- **Bounded AI wording**: QNX referees candidate AI wording. The optional host explainer uses the Google Gemini API with `gemini-3.5-flash-lite` by default. Only counts and fixed labels are sent. Free-tier prompts may be used by the provider. QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

AI-assisted development: Telltale was built with AI coding agents (Claude, Codex, Gemini) working under the entrant's direction. The entrant chose the problem and product direction, approved the scope and key decisions, set up and ran the QNX 8.0 targets, recorded the demo video narration in their own voice (polished with ElevenLabs text-to-speech using a voice model of the entrant's own voice), and reviewed the results. The video's 3D opening was rendered procedurally in Blender by an AI agent; it is labelled as an illustration. AI agents wrote most of the code, tests and documentation. The technical claims are backed by on-target tests whose raw logs are committed in this repo.

---

## Licence

Released under the **MIT License**. See [LICENSE](LICENSE).

---

## Third-Party Notices & Acknowledgements

- No runtime requests to external CDNs, map tiles or hosted font services. The bundle includes the locally served OFL fonts (`Barlow`, `Barlow Condensed`, and `JetBrains Mono`; license texts in [telltale/web/public/fonts/OFL-Barlow.txt](telltale/web/public/fonts/OFL-Barlow.txt) and [telltale/web/public/fonts/OFL-JetBrainsMono.txt](telltale/web/public/fonts/OFL-JetBrainsMono.txt)) and MIT `preact` listed in [telltale/web/THIRD_PARTY_NOTICES.md](telltale/web/THIRD_PARTY_NOTICES.md).
- The QEMU launch flags and the `sshd-auth` image fix adapt the Apache-2.0 `qnx-macos-qemu` project. See the upstream attribution in the [image build script](tools/qemu/build-image.sh).
- QNX SDP 8.0 is used under the free QNX Everywhere non-commercial license. No QNX binaries are included in this repository; build them with your own license.

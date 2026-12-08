# Telltale

Telltale is an in-vehicle anti-stalking and location-privacy system built on **QNX Neutrino 8.0**. Instead of trusting connected-car apps, cloud telematics, or aftermarket port devices to honour a privacy toggle, Telltale places kernel-verified QNX resource managers in front of vehicle location, OBD-II, and Bluetooth scan data — enforcing privacy modes by OS-verified caller UID, recording every disclosure and refusal in a tamper-evident receipt ledger, requiring an in-car confirmation step before privacy can be loosened, and preserving real-time crash-triggered simulated SOS release even under load.

- **QNX version:** QNX Neutrino 8.0 (QNX SDP 8.0, QNX Everywhere non-commercial license)
- **Target:** QEMU `aarch64le` (`qemu-system-aarch64`, TCG software emulation) via `mkqnximage`
- **Toolchain:** `qcc -Vgcc_ntoaarch64le` inside the `qsc-linux` Linux Docker container (see [SETUP.md](SETUP.md))

---

## What It Does

- **Three privacy modes (`Sharing`, `Discreet`, `Unfollow`)**:
  - **Sharing**: Normal operation — navigation, cloud telematics, and insurer clients receive location according to their role.
  - **Discreet**: Reduces disclosure precision and limits remote location sharing while keeping local navigation working.
  - **Unfollow**: Cuts off cloud telematics immediately (revoking open descriptors and returning `EACCES`), while keeping local navigation active and allowing crash-triggered simulated SOS release on a high-priority QNX pulse.
- **Signed receipt ledger**: Every location disclosure, refusal window, mode change, and pending-request outcome is appended to a hash-chained HMAC-SHA256 ledger exposed read-only at `/dev/location-ledger` and verifiable on demand.
- **Tracker and port-device findings**:
  - A simulated Bluetooth scanner (`/dev/ble`) reports unknown tag sightings across trips and days.
  - An OBD-II gateway (`/dev/obd`) mediates port queries by kernel-verified caller UID, flags unknown dongles requesting GPS data, accepts `block` from the dashboard service (UID 200) or trusted root, and only accepts `unblock` from root via the in-car confirmation flow.
  - A dedicated pattern detector (`tt_detect`) exposes verified structured facts (`/dev/detect`) and insights (`/dev/detect-insights`) for the driver UI.
- **In-car confirmation**: Tightening privacy takes effect immediately. Loosening privacy (for example, moving from `Unfollow` to `Discreet` or `Sharing`, or unblocking a blocked OBD device) is held pending for 15 seconds and only commits when confirmed from the in-car console control (`TT_HMI`, kernel-verified effective UID 205) via `/dev/location-confirm` (`tt_button` or `ttctl confirm`). Unconfirmed requests expire automatically on a kernel timer.
- **Screen vs QNX X-ray**: The web dashboard provides two views — a driver-facing **Screen** view (privacy mode lamp, pending confirmation prompt, receipts, and tracker/port findings) and a **QNX X-ray** view showing the live QNX process boundaries, kernel-verified UIDs, `/dev/*` resource-manager gates, signed receipt chain, and measured (emulated) crash-to-SOS and guardian-restart latencies.

---

## Architecture Summary

See the full architecture diagram in [docs/architecture/diagram.md](docs/architecture/diagram.md).

Telltale runs as isolated C processes under a `SCHED_FIFO` supervisor (`tt_super`) on QNX 8.0 (`aarch64le`). `tt_super`, `locd`, and `obd_gw` run as root (with `locd` and `obd_gw` denying and locking root-domain abilities after setup), while non-root services drop to dedicated role UIDs (`200`–`291`) and lock down their respective `procmgr_ability()` domains:

- **`tt_super`** (UID 0, FIFO 30): Spawns and supervises 13 direct child processes, receives `PROCMGR_EVENT_PROCESS_DEATH` pulses on a private channel (reaping children and respawning with backoff on rapid repeated deaths), and serves web control requests on a separate `SCHED_OTHER` (priority 10 base) thread with default message-driven priority inheritance.
- **`locd`** (UID 0, FIFO 25 dispatch base, FIFO 40 crash thread): QNX resource manager owning `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger`, and `/dev/location-confirm`; receives GNSS fixes on `telltale_gnss` and crash pulses on `telltale_locd`.
- **`crashd`** (UID 260, FIFO 40) & **`tt_client` (`sos`, UID 240, FIFO 35)**: Delivers crash-triggered simulated SOS release via `MsgSendPulsePtr()` and wakes reply-blocked SOS waiters immediately without touching disk on the crash path.
- **`obd_gw`** (UID 0, FIFO 22), **`obd_sim`** (UIDs 270/271), **`ble_sim`** (UID 280), **`gnss_sim`** (UID 250, FIFO 20): Resource-manager OBD-II gateway and simulated vehicle/tracker sources.
- **`tt_detect`** (UID 290, plus forked HMAC key-holding verifier at UID 291): Resource manager owning `/dev/detect`, `/dev/detect-insights`, and `/dev/detect-verify`, with both domains denied and locked via `procmgr_ability()`.
- **`tt_httpd`** (UID 200): Serves the static web dashboard from `/data/telltale/web` and `/api/*` HTTP + SSE endpoints on port `9090`.

---

## QNX APIs Used

This inventory maps the QNX-specific interfaces central to Telltale and selected POSIX and Unix support calls to their exact `file:function` call sites in `telltale/qnx/src/` and `telltale/qnx/include/`. QNX-specific rows cover Neutrino IPC, resource managers, process-manager abilities and events, cycle timing, affinity, and pulse delivery. Plain POSIX rows cover portable scheduling, timing, and process primitives. The credential row separately marks the non-POSIX Unix extension (`setgroups()`).

Every row below is grep-verified against the source on this branch. See [docs/README-QNX-APIS-evidence.md](docs/README-QNX-APIS-evidence.md) for the exact matched source lines and [docs/README-QNX-APIS.md](docs/README-QNX-APIS.md) for the standalone inventory.

### 1. Resource Managers & `/dev/*` Virtual Devices

| Device Path | `file:function` | Permissions | Classification | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `/dev/location` (`TT_LOCATION`) | `telltale/qnx/src/locd.c:attach_devices()` | `0444` | QNX-specific (`resmgr_attach`) | Per-caller location reads (nav, cloud, insurer, SOS) and SOS `_IO_MSG` latency reports. |
| `/dev/location-ctl` (`TT_CONTROL`) | `telltale/qnx/src/locd.c:attach_devices()` | `0666` | QNX-specific (`resmgr_attach`) | Status reads and mode, cancel, and reset writes are accepted from the dashboard service (effective UID 200) or trusted root. Privacy-loosening mode requests are held for confirmation. |
| `/dev/location-ledger` (`TT_LEDGER`) | `telltale/qnx/src/locd.c:attach_devices()` | `0444` | QNX-specific (`resmgr_attach`) | Read-only signed receipt stream for effective UID 200 or trusted root. |
| `/dev/location-confirm` (`TT_CONFIRM`) | `telltale/qnx/src/locd.c:attach_devices()` | `0666` | QNX-specific (`resmgr_attach`) | In-car confirmation endpoint. Reading a pending request and confirming it require kernel-verified effective UID 205. Trusted root can launch the console tool under that identity. |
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
| `iofunc_open()` / `iofunc_ocb_attach()` | QNX-specific | `telltale/qnx/src/locd.c:open_device()`, `obd_gw.c:open_obd()`, `ble_sim.c:open_ble()` | Validates open permissions and binds a custom per-open OCB carrying the caller's kernel-verified UID and state. |
| `iofunc_open_default()` | QNX-specific | `telltale/qnx/src/detect.c:open_detect()` | Completes default open processing after `open_detect()` accepts effective UID 200 or trusted root. |
| `iofunc_read_verify()` / `_IO_READ_GET_NBYTES()` | QNX-specific | `telltale/qnx/src/locd.c:read_device()`, `obd_gw.c:read_obd()`, `ble_sim.c:read_ble()`, `detect.c:read_detect()` | Verifies read access on the OCB and extracts the requested byte count from `io_read_t`. |
| `iofunc_write_verify()` / `_IO_WRITE_GET_NBYTES()` / `_IO_SET_WRITE_NBYTES()` | QNX-specific | `telltale/qnx/src/locd.c:get_command()`, `locd.c:write_confirm()`, `locd.c:write_control()`, `obd_gw.c:write_obd()`, `detect.c:write_detect()` | Verifies write access, extracts the write byte count, and reports bytes written back to the client. |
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
| `MsgSend()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_send_recv()`, `telltale/qnx/src/clients.c:report_sos_e2e()`, `clients.c:run_sos()` | Synchronous send-block-reply IPC for GNSS fixes, crash commands, supervisor ops, reply-blocked SOS wait (`TT_MSG_SOS_WAIT`), and SOS `_IO_MSG` latency reports. |
| `MsgReceive()` | QNX-specific | `telltale/qnx/src/crashd.c:main()`, `telltale/qnx/src/locd.c:crash_loop()`, `telltale/qnx/src/tt_super.c:web_loop()` | Blocks waiting for messages or pulses on `telltale_crashd`, `telltale_locd`, and `telltale_super`. |
| `MsgReceivePulse()` | QNX-specific | `telltale/qnx/src/tt_super.c:main()` | Blocks on `tt_super`'s private channel waiting for `procmgr` process-death pulses. |
| `MsgReply()` / `MsgError()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_reply()`, `locd.c:read_reply()`, `locd.c:wake_sos_waiters()`, `locd.c:unblock_device()`, `locd.c:close_ocb_device()`, `locd.c:sos_wait()`, `locd.c:sos_unblock()`, `obd_gw.c:reply_bytes()`, `ble_sim.c:reply_bytes()`, `detect.c:read_detect()`, `tt_super.c:handle_super_msg()` | Sends success/data replies (`MsgReply`) or errno replies (`MsgError`), including waking waiting SOS clients when a crash pulse arrives. |
| `MsgInfo()` | QNX-specific | `telltale/qnx/src/locd.c:unblock_device()` | Checks `_NTO_MI_UNBLOCK_REQ` on a waiting SOS `rcvid` before replying `EINTR`. |
| `MsgSendPulse()` / `MsgSendPulsePtr()` | QNX-specific | `telltale/qnx/src/locd.c:wake_sos_waiters()`, `locd.c:release_sos()`, `locd.c:sos_wait()`, `telltale/qnx/src/crashd.c:send_crash()` | Sends non-blocking priority-40 `TT_PULSE_CRASH` pulses with `ClockCycles()` timestamps and internal dispatch notifications. |
| `MsgRegisterEvent()` / `SIGEV_PULSE_INIT()` / `SIGEV_MAKE_UPDATEABLE()` | QNX-specific | `telltale/qnx/src/tt_super.c:arm_death_pulses()`, `telltale/qnx/src/locd.c:run()` | Registers the `SYSMGR_COID` death-pulse event in `tt_super` and configures the 15-second pending-request expiry pulse in `locd`. |
| `TimerTimeout()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_send_recv()`, `telltale/qnx/src/clients.c:report_sos_e2e()`, `telltale/qnx/src/tt_super.c:main()` | Bounds selected synchronous IPC send/reply and supervisor receive waits against `CLOCK_MONOTONIC` (while `clients.c:run_sos` intentionally blocks without `TimerTimeout`). |

### 3. Kernel-Verified Caller Identity, Abilities, Supervision, Timing & Scheduling

| API | Classification | `file:function` | Role in Telltale |
| :--- | :--- | :--- | :--- |
| `ConnectClientInfo()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_client_uid()`, `telltale/qnx/src/detect.c:client_uid()` | Queries kernel-verified effective UID (`cred.euid`) from `scoid` for access control on devices and IPC channels. |
| `ConnectClientInfoExt()` / `ClientInfoExtFree()` | QNX-specific | `telltale/qnx/src/ipc.c:tt_client_uid_ext()` | Queries extended kernel client credentials for supervisor control messages and frees the kernel-allocated structure. |
| `iofunc_client_info_ext()` / `iofunc_client_info_ext_free()` | QNX-specific | `telltale/qnx/src/obd_gw.c:client_uid_ext()`, `obd_gw.c:open_obd()`, `telltale/qnx/src/ble_sim.c:client_uid_ext()`, `ble_sim.c:open_ble()` | Queries and frees extended kernel client credentials in `/dev/obd` and `/dev/ble` open handlers. |
| `procmgr_ability()` | QNX-specific | `telltale/qnx/src/tt_super.c:exec_child()`, `locd.c:run()`, `crashd.c:main()`, `obd_gw.c:main()`, `ble_sim.c:main()`, `detect.c:main()` | Grants narrow inherited non-root startup abilities (`PATHSPACE`, `CONNECTION`) where needed, then denies and locks per-daemon ability domains after setup. |
| `procmgr_event_notify()` (`PROCMGR_EVENT_PROCESS_DEATH`) | QNX-specific | `telltale/qnx/src/tt_super.c:arm_death_pulses()` | Registers a QNX kernel process-death pulse so `tt_super` reaps and respawns crashed children (with backoff on rapid repeated deaths). |
| `ClockCycles()` / `SYSPAGE_ENTRY(qtime)->cycles_per_sec` | QNX-specific | `telltale/qnx/src/crashd.c:send_crash()`, `telltale/qnx/src/locd.c:release_sos()`, `locd.c:run()`, `telltale/qnx/src/clients.c:run_sos()` | Measures pulse-to-release (`locd`) and crash-to-SOS-reply (`clients.c`) cycle deltas and converts them to microseconds via the syspage frequency. |
| `ThreadCtl()` (`_NTO_TCTL_RUNMASK`) | QNX-specific | `telltale/qnx/src/crashd.c:main()`, `telltale/qnx/src/locd.c:crash_loop()` | Pins `crashd` and `locd`'s crash-pulse thread to CPU 0 so `ClockCycles()` deltas are sampled on the same core. |
| `setgroups()` / `setgid()` / `setuid()` | `setgroups`: non-POSIX Unix extension; `setgid`, `setuid`: Plain POSIX | `telltale/qnx/src/common.c:tt_set_identity()`, `telltale/qnx/src/tt_button.c:main()` | Drops non-root processes to dedicated role GID/UIDs and verifies that regaining UID 0 fails in `tt_button`. |
| `fork()` / `execv()` / `waitpid()` / `kill()` / `pipe()` | Plain POSIX | `telltale/qnx/src/tt_super.c:spawn_child()`, `exec_child()`, `reap_children()`, `handle_super_msg()`, `stop_children()`, `telltale/qnx/src/detect.c:main()` | Spawns/reaps the 13 supervised processes, signals `locd` (`SIGKILL` demo) and children (`SIGTERM` shutdown), and isolates `tt_detect`'s key-holding verifier (UID 291) over private pipes. |
| `timer_create()` / `timer_settime()` / `clock_gettime()` | Plain POSIX (+ QNX `SIGEV_PULSE_INIT` delivery) | `telltale/qnx/src/locd.c:run()`, `locd.c:arm_pending_timer()`, `common.c:tt_ms()`, `tt_button.c:ms_since()`, `wait_answer_tty()`, `wait_answer()`, `ai_probe.c:main()` | 15-second monotonic expiry timer for pending requests and monotonic/wall-clock timestamps. |
| `sched_setscheduler()` / `pthread_attr_setsched*()` / `pthread_getschedparam()` / `pthread_mutexattr_setprotocol()` | Plain POSIX | `telltale/qnx/src/tt_super.c:set_priority()`, `start_web_thread()`, `main()`, `telltale/qnx/src/locd.c:start_pulse_thread()`, `run()`, `init_pi_mutex()`, `telltale/qnx/src/obd_gw.c:main()` | Assigns `SCHED_FIFO` priorities (40/35/30/25/22/20) vs `SCHED_OTHER` (10), verifies inherited dispatch priority, and enables `PTHREAD_PRIO_INHERIT` on shared mutexes. |

*(Not used on this branch: `slog`/`slogf`/`slog2`, `devctl()`, and `pthread_setschedparam()`. HMAC-SHA256 receipt signing in `telltale/qnx/src/ledger.c` is plain C, not a QNX OS API.)*

---

## Build & Run

### 1. Run on QNX 8.0 in QEMU

Prerequisites: QNX SDP 8.0 installed at `~/qnx800`, Docker (for the `qsc-linux` build container), QEMU (`qemu-system-aarch64`), and Node.js/npm (to bundle `telltale/web/dist`).

1. **Build the QNX 8.0 `aarch64le` QEMU image** (once):
   ```bash
   tools/qemu/build-image.sh
   ```
2. **Boot QNX in QEMU** (keep this terminal open; quit QEMU with `Ctrl-A` then `X`):
   ```bash
   tools/qemu/run.sh
   ```
3. **Cross-compile Telltale inside the `qsc-linux` Docker container**:
   ```bash
   tools/qnx-docker.sh 'make -C telltale/qnx'
   ```
4. **Build the web UI, deploy to QNX, and start `tt_super`**:
   ```bash
   telltale/qnx/deploy.sh
   ```
5. **Open the dashboard** served directly by `tt_httpd` on QNX (port `9090` is forwarded by `tools/qemu/run.sh`):
   ```text
   http://localhost:9090
   ```
6. **Inspect or stop Telltale on QNX**:
   ```bash
   tools/qemu/ssh.sh 'cat /dev/location-ctl'
   telltale/qnx/deploy.sh --stop
   ```

### 2. Run the Local Mock Dashboard (No QNX SDP or QEMU Required)

To explore the web dashboard locally against the Node.js mock server:

```bash
cd telltale/web
npm ci
npm run build
npm run mock
```

Then open `http://localhost:9090` in a browser.

---

## Honest Scope & Limitations

- **Simulated vehicle inputs**: GNSS fixes (`gnss_sim`), Bluetooth tracker sightings (`ble_sim`), and OBD-II scanner/dongle traffic (`obd_sim`) are software simulators running as separate QNX processes; no physical CAN, OBD-II, BLE, or GNSS hardware is attached.
- **Simulated Emergency SOS**: Crash-triggered SOS delivery is a local simulated client (`tt_client sos`) receiving the fix over QNX IPC inside the QEMU target, not an external cellular eCall dispatch.
- **Emulated QEMU timings**: Measured crash-to-SOS and supervisor-recovery timings come from `qemu-system-aarch64` with TCG software emulation, not bare-metal automotive silicon.
- **Not safety-certified**: Telltale is a hackathon prototype and is not safety-certified for production vehicle use.
- **Bounded AI wording**: Optional plain-language insight wording via the Google Gemini API (free tier) sends only fixed labels and counts and is gated by the QNX pattern detector (`/dev/detect-verify`). QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.
- **AI-assisted development disclosure**: AI coding assistants were used during development under the entrant's direction for code generation, review, and documentation; all design decisions and verification remain the entrant's own work.

---

## Licence

Released under the **MIT License**. See [LICENSE](LICENSE).

---

## Third-Party Notices & Acknowledgements

- The web dashboard bundles self-hosted fonts under the **SIL Open Font License 1.1 (OFL)** (`Barlow`, `Barlow Condensed`, and `JetBrains Mono`; license texts in [telltale/web/public/fonts/OFL-Barlow.txt](telltale/web/public/fonts/OFL-Barlow.txt) and [telltale/web/public/fonts/OFL-JetBrainsMono.txt](telltale/web/public/fonts/OFL-JetBrainsMono.txt)) and `preact` (**MIT**). No external CDNs, map tiles, or third-party assets are loaded at runtime. Full dependency details are listed in [telltale/web/THIRD_PARTY_NOTICES.md](telltale/web/THIRD_PARTY_NOTICES.md).
- The QEMU launch flags and the `sshd-auth` image fix in `tools/qemu/` are based on [evaaliya/qnx-macos-qemu](https://github.com/evaaliya/qnx-macos-qemu) (Apache-2.0).
- QNX SDP 8.0 is used under the free QNX Everywhere non-commercial license. No QNX binaries are included in this repository; build them with your own license.

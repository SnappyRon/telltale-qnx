# Telltale

Telltale is an in-vehicle anti-stalking and location-privacy system built on QNX Neutrino 8.0. Instead of trusting connected-car apps, cloud telematics, or aftermarket port devices to honour a privacy toggle, Telltale places kernel-verified QNX resource managers in front of vehicle location, OBD-II, and Bluetooth scan data — enforcing privacy modes by OS-verified caller UID, recording every disclosure and refusal in a tamper-evident receipt ledger, requiring an in-car confirmation step before privacy can be loosened, and preserving real-time crash-triggered simulated SOS release even under load.

---

## What It Does

- **Three privacy modes (`Sharing`, `Discreet`, `Unfollow`)**:
  - **Sharing**: Normal operation — navigation, cloud telematics, and insurer clients receive location according to their role.
  - **Discreet**: Reduces disclosure precision and limits remote location sharing while keeping local navigation working.
  - **Unfollow**: Cuts off cloud telematics immediately (revoking open descriptors and returning `EACCES`), while keeping local navigation active and allowing crash-triggered SOS release on a high-priority QNX pulse.
- **Signed receipt ledger**: Every location disclosure, refusal window, mode change, and pending-request outcome is appended to a hash-chained HMAC-SHA256 ledger exposed read-only at `/dev/location-ledger` and verifiable on demand.
- **Tracker and port-device findings**:
  - A simulated Bluetooth scanner (`/dev/ble`) reports unknown tag sightings across trips and days.
  - An OBD-II gateway (`/dev/obd`) mediates port queries by kernel-verified caller UID, flags unknown dongles requesting GPS data, accepts `block` from the dashboard service (UID 200) or trusted root, and only accepts `unblock` from root via the in-car confirmation flow.
  - A dedicated pattern detector (`tt_detect`) exposes verified structured facts (`/dev/detect`) and insights (`/dev/detect-insights`) for the driver UI.
- **In-car confirmation**: Tightening privacy takes effect immediately. Loosening privacy (for example, moving from `Unfollow` to `Discreet` or `Sharing`, or unblocking a blocked OBD device) is held pending for 15 seconds and only commits when confirmed from the in-car console (`TT_HMI`, kernel-verified UID 205) via `/dev/location-confirm` (`tt_button` or `ttctl`). Unconfirmed requests expire automatically on a kernel timer.
- **Screen vs QNX X-ray**: The web dashboard provides two views — a driver-facing **Screen** view (privacy mode lamp, pending confirmation prompt, receipts, and tracker/port findings) and a **QNX X-ray** view showing the live QNX process boundaries, kernel-verified UIDs, `/dev/*` resource-manager gates, signed receipt chain, and measured crash-to-SOS and guardian-restart latencies.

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

The complete, grep-verified inventory (including explicit QNX-specific vs plain POSIX classifications) is in [docs/README-QNX-APIS.md](docs/README-QNX-APIS.md). The table below summarizes the 10 core QNX Neutrino 8.0 APIs used across Telltale:

| QNX API | File(s) | Function(s) | Role in Telltale |
| :--- | :--- | :--- | :--- |
| `resmgr_attach()` | `locd.c`, `obd_gw.c`, `ble_sim.c`, `detect.c` | `attach_devices()`, `main()` | Mounts `/dev/location*`, `/dev/obd`, `/dev/ble`, and `/dev/detect*` into the QNX pathname space. |
| `dispatch_create()` / `dispatch_block()` / `dispatch_handler()` | `locd.c`, `obd_gw.c`, `ble_sim.c`, `detect.c` | `run()`, `main()` | Runs each resource manager's event loop with default message-driven priority inheritance. |
| `iofunc_func_init()` / `iofunc_open()` / `iofunc_read_verify()` / `iofunc_write_verify()` | `locd.c`, `obd_gw.c`, `ble_sim.c`, `detect.c` | `attach_devices()`, `open_*()`, `read_*()`, `write_*()` | Implements POSIX file semantics and per-open OCB state on every virtual device. |
| `ConnectClientInfo()` / `ConnectClientInfoExt()` / `iofunc_client_info_ext()` | `ipc.c`, `detect.c`, `obd_gw.c`, `ble_sim.c` | `tt_client_uid()`, `tt_client_uid_ext()`, `client_uid()`, `client_uid_ext()` | Queries kernel-verified caller UID (`cred.euid`) from `scoid` for every access decision. |
| `ChannelCreate()` / `name_attach()` / `name_open()` | `ipc.c`, `locd.c`, `crashd.c`, `tt_super.c`, `tt_httpd.c`, `gnss_sim.c`, `clients.c`, `ttctl.c` | `tt_fixed_channel()`, `run()`, `main()`, `call_super_worker()`, `run_sos()` | Creates fixed-priority (`_NTO_CHF_FIXED_PRIORITY`) crash channels, private supervisor channels, and named IPC endpoints. |
| `MsgSend()` / `MsgReceive()` / `MsgReply()` / `_RESMGR_NOREPLY` | `ipc.c`, `locd.c`, `crashd.c`, `clients.c`, `tt_super.c`, `obd_gw.c`, `ble_sim.c`, `detect.c` | `tt_send_recv()`, `crash_loop()`, `read_location()`, `wake_sos_waiters()`, `web_loop()` | Synchronous message passing, deferred replies for waiting SOS readers, and `_IO_MSG` latency reports. |
| `MsgSendPulse()` / `MsgSendPulsePtr()` / `pulse_attach()` | `crashd.c`, `locd.c` | `send_crash()`, `release_sos()`, `wake_sos_waiters()`, `run()` | Non-blocking priority-40 crash pulses and internal dispatch notifications (including pending-request timer expiry). |
| `procmgr_ability()` | `tt_super.c`, `locd.c`, `crashd.c`, `obd_gw.c`, `ble_sim.c`, `detect.c` | `exec_child()`, `run()`, `main()` | Grants narrow non-root startup abilities (`PATHSPACE`, `CONNECTION`) where needed, then denies and locks per-daemon ability domains after setup. |
| `procmgr_event_notify()` / `MsgRegisterEvent()` / `MsgReceivePulse()` | `tt_super.c` | `arm_death_pulses()`, `main()` | Delivers `PROCMGR_EVENT_PROCESS_DEATH` pulses to `tt_super`, which reaps children and respawns them (with backoff on rapid repeated deaths). |
| `ClockCycles()` / `SYSPAGE_ENTRY(qtime)` / `ThreadCtl()` / `TimerTimeout()` | `crashd.c`, `locd.c`, `clients.c`, `ipc.c`, `tt_super.c` | `send_crash()`, `release_sos()`, `run_sos()`, `crash_loop()`, `tt_send_recv()`, `main()` | CPU-pinned cycle-counter latency measurement and monotonic kernel timeouts on selected synchronous IPC attempts. |

*(All paths above are under `telltale/qnx/src/`.)*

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
- **Emulated QEMU timings**: Measured crash-to-SOS and supervisor-recovery timings come from `qemu-system-aarch64` with TCG software emulation, not bare-metal automotive silicon.
- **Not safety-certified**: Telltale is a hackathon prototype and is not safety-certified for production vehicle use.
- **Bounded AI wording**: Optional plain-language insight wording via the Google Gemini API is gated by the QNX pattern detector (`/dev/detect-verify`). QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

---

## Licence

Released under the **MIT License**. See [LICENSE](LICENSE).

---

## Third-Party Notices

The web dashboard bundles self-hosted fonts under the **SIL Open Font License 1.1 (OFL)** (`Barlow`, `Barlow Condensed`, and `JetBrains Mono`) and `preact` (**MIT**). No external CDNs, map tiles, or third-party assets are loaded at runtime. Full dependency and licence details are listed in [telltale/web/THIRD_PARTY_NOTICES.md](telltale/web/THIRD_PARTY_NOTICES.md).

# QNX 8.0 APIs Used in Telltale

This inventory maps the QNX-specific interfaces central to Telltale and selected POSIX and Unix support calls to their source functions. QNX-specific rows cover Neutrino IPC, resource managers, process-manager abilities and events, native system logging, cycle timing, affinity, and pulse delivery. Plain POSIX rows cover portable scheduling, timing, and process primitives. The credential row separately marks the non-POSIX Unix extension.

Every entry below is verified by `grep` against the code on this branch; see [README-QNX-APIS-evidence.md](README-QNX-APIS-evidence.md) for the exact matching code lines. This is the full inventory that the root [README](../README.md#where-the-qnx-specific-code-is) summarises in five rows.

---

## 1. Resource Managers & `/dev/*` Virtual Devices

Telltale exposes its privacy guardian, OBD gateway, BLE scanner, and pattern detector as QNX resource managers in the pathname space. Clients interact with them through standard `open`/`read`/`write` calls while the resource manager enforces policy in user space.

### Attached `/dev/*` Paths

| Device Path | File | Function | Permissions | Classification | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/dev/location` (`TT_LOCATION`) | `telltale/qnx/src/locd.c` | `attach_devices()` | `0444` | QNX-specific (`resmgr_attach`) | Per-caller location reads (nav, cloud, insurer, SOS) and SOS `_IO_MSG` latency reports. |
| `/dev/location-ctl` (`TT_CONTROL`) | `telltale/qnx/src/locd.c` | `attach_devices()` | `0666` | QNX-specific (`resmgr_attach`) | Status reads and mode, cancel, and reset writes are accepted from the dashboard service (effective UID 200) or trusted root. Privacy-loosening mode requests are held for confirmation. |
| `/dev/location-ledger` (`TT_LEDGER`) | `telltale/qnx/src/locd.c` | `attach_devices()` | `0444` | QNX-specific (`resmgr_attach`) | Read-only signed receipt stream for effective UID 200 or trusted root. |
| `/dev/location-confirm` (`TT_CONFIRM`) | `telltale/qnx/src/locd.c` | `attach_devices()` | `0666` | QNX-specific (`resmgr_attach`) | In-car confirmation endpoint. Reading a pending request and confirming it require QNX-reported effective UID 205. Trusted root can launch the console tool under that identity. |
| `/dev/obd` (`TT_OBD_DEV`) | `telltale/qnx/src/obd_gw.c` | `main()` | `0666` | QNX-specific (`resmgr_attach`) | Mediates scanner and dongle PID queries. The gateway accepts block from effective UID 200 or trusted root, accepts unblock from effective UID 0, and grants UID 290 read-only access. The HTTP bridge sends block commands here and queues unblock through the in-car confirmation flow. |
| `/dev/ble` (`TT_BLE_DEV`) | `telltale/qnx/src/ble_sim.c` | `main()` | `0444` | QNX-specific (`resmgr_attach`) | Simulated BLE scan results (NDJSON). Read access is gated to effective UID 200, effective UID 290, and trusted root. |
| `/dev/detect` | `telltale/qnx/src/detect.c` | `main()` | `0444` | QNX-specific (`resmgr_attach`) | Read-only structured privacy facts (F1/F2/F3) for effective UID 200 or trusted root. |
| `/dev/detect-insights` | `telltale/qnx/src/detect.c` | `main()` | `0444` | QNX-specific (`resmgr_attach`) | Read-only accepted AI and rule-based insights for effective UID 200 or trusted root. |
| `/dev/detect-verify` | `telltale/qnx/src/detect.c` | `main()` | `0666` | QNX-specific (`resmgr_attach`) | Write-then-read referee endpoint for effective UID 200 or trusted root. Checks candidate insight wording against verified facts. |

### Resource Manager & Dispatch Framework Calls

| API | Classification | File | Function(s) | What It Does in Telltale |
| :--- | :--- | :--- | :--- | :--- |
| `dispatch_create()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c`<br>`telltale/qnx/src/detect.c` | `run()`<br>`main()`<br>`main()`<br>`main()` | Creates the resource-manager dispatch handle (retaining default QNX message-driven priority inheritance on the channel). |
| `dispatch_create_channel()` | QNX-specific | `telltale/qnx/src/ipc.c` | `tt_fixed_channel()` | Wraps an explicit fixed-priority channel (`ChannelCreate`) in a dispatch handle for `name_attach()`. |
| `dispatch_context_alloc()`<br>`dispatch_block()`<br>`dispatch_handler()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c`<br>`telltale/qnx/src/detect.c` | `run()`<br>`main()`<br>`main()`<br>`main()` | Allocates a dispatch context, waits for messages and dispatches the registered handlers. The set of handlers varies by daemon. `locd` also attaches custom message and pulse handlers. |
| `resmgr_attach()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c`<br>`telltale/qnx/src/detect.c` | `attach_devices()`<br>`main()`<br>`main()`<br>`main()` | Binds each `/dev/*` path and its `connect`/`io` handler tables into the QNX pathname space. |
| `resmgr_msgget()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/detect.c` | `get_command()`, `msg_device()`<br>`write_obd()`<br>`write_detect()` | Safely copies client write payloads or `_IO_MSG` payloads from the client's message buffer into the resource manager. |
| `_RESMGR_NOREPLY` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c`<br>`telltale/qnx/src/detect.c` | `read_reply()`, `read_location()`, `unblock_device()`<br>`reply_bytes()`<br>`reply_bytes()`<br>`read_detect()` | Suppresses automatic dispatch replies. The read helpers use it after `MsgReply`, `read_location` uses it to defer a reply for a waiting SOS reader, and `unblock_device` uses it for unblock handling, including after `MsgError` or when no unblock reply is needed. |
| `iofunc_func_init()`<br>`iofunc_attr_init()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c`<br>`telltale/qnx/src/detect.c` | `attach_devices()`<br>`main()`<br>`main()`<br>`main()` | Initializes default POSIX connect/I/O handler tables and per-device `iofunc_attr_t` structures (with custom `iofunc_funcs_t` / `iofunc_mount_t` OCB allocators). |
| `iofunc_open()`<br>`iofunc_ocb_attach()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c` | `open_device()`<br>`open_obd()`<br>`open_ble()` | Validates open permissions and binds a custom per-open Open Control Block (`ocb`) carrying the caller's QNX-reported UID and state. |
| `iofunc_open_default()` | QNX-specific | `telltale/qnx/src/detect.c` | `open_detect()` | Completes default open processing after `open_detect` accepts effective UID 200 or trusted root. |
| `iofunc_read_verify()`<br>`_IO_READ_GET_NBYTES()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c`<br>`telltale/qnx/src/detect.c` | `read_device()`<br>`read_obd()`<br>`read_ble()`<br>`read_detect()` | Verifies read access on the OCB and extracts the requested byte count from `io_read_t`. |
| `iofunc_write_verify()`<br>`_IO_WRITE_GET_NBYTES()`<br>`_IO_SET_WRITE_NBYTES()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/detect.c` | `get_command()`, `write_confirm()`, `write_control()`<br>`write_obd()`<br>`write_detect()` | In `locd.c`, `get_command` calls `_IO_WRITE_GET_NBYTES` and `resmgr_msgget`; `write_confirm` and `write_control` each call `iofunc_write_verify`, `get_command` and `_IO_SET_WRITE_NBYTES`. `obd_gw.c:write_obd` and `detect.c:write_detect` call all three listed QNX interfaces directly. |
| `iofunc_unblock_default()`<br>`iofunc_close_ocb_default()` | QNX-specific | `telltale/qnx/src/locd.c` | `unblock_device()`, `close_ocb_device()` | Cancels reply-blocked SOS `read()` waiters when a client is signalled/unblocked or closes its descriptor, then delegates to default cleanup. |
| `_IO_MSG` / `_IOMGR_PRIVATE_BASE` (`io.msg`) | QNX-specific | `telltale/qnx/include/sos_msg.h`<br>`telltale/qnx/src/clients.c`<br>`telltale/qnx/src/locd.c` | `<file-scope>` (`TT_SOS_MGRID`)<br>`report_sos_e2e()`<br>`attach_devices()`, `msg_device()` | QNX message type, private message-group constant and I/O handler slot. `sos_msg.h` defines `TT_SOS_MGRID` at file scope. `clients.c:report_sos_e2e` writes `_IO_MSG` into the payload and calls `MsgSend`. `locd.c:attach_devices` assigns `io.msg = msg_device`, and `msg_device` checks the group and subtype. |

---

## 2. Native Message Passing, Channels, Names & Pulses

| API | Classification | File | Function(s) | What It Does in Telltale |
| :--- | :--- | :--- | :--- | :--- |
| `ChannelCreate()` | QNX-specific | `telltale/qnx/src/ipc.c`<br>`telltale/qnx/src/tt_super.c` | `tt_fixed_channel()`<br>`main()` | `tt_fixed_channel()` creates a channel with `_NTO_CHF_FIXED_PRIORITY \| _NTO_CHF_DISCONNECT \| _NTO_CHF_UNBLOCK` (disabling priority inheritance so the crash thread stays pinned at its fixed FIFO-40 priority). `tt_super` creates a private unnamed channel (`ChannelCreate(0)`) for process-death pulses. |
| `ConnectAttach()` | QNX-specific | `telltale/qnx/src/tt_super.c` | `main()` | Attaches a side-channel connection (`_NTO_SIDE_CHANNEL`) to `tt_super`'s own private channel so `procmgr` can deliver death pulses to it. |
| `ConnectDetach()` | QNX-specific | `telltale/qnx/src/ipc.c` | `tt_disconnect()` (called by `crashd.c:main`, `locd.c:crash_loop`, `tt_super.c:web_loop`) | Releases a server connection ID (`scoid`) upon receiving `_PULSE_CODE_DISCONNECT`. |
| `name_attach()` | QNX-specific | `telltale/qnx/src/ipc.c`<br>`telltale/qnx/src/locd.c`<br>`telltale/qnx/src/tt_super.c` | `tt_fixed_channel()` (called by `locd.c:run` for `telltale_locd` and `crashd.c:main` for `telltale_crashd`)<br>`run()` (`telltale_gnss`)<br>`main()` (`telltale_super`) | Registers named IPC endpoints in `/dev/name/local/` for GNSS fixes, crash triggers, crash pulses/SOS waits, and supervisor control. |
| `name_open()`<br>`name_close()` | QNX-specific | `telltale/qnx/src/ipc.c`<br>`telltale/qnx/src/clients.c`<br>`telltale/qnx/src/crashd.c`<br>`telltale/qnx/src/gnss_sim.c`<br>`telltale/qnx/src/tt_httpd.c`<br>`telltale/qnx/src/tt_super.c`<br>`telltale/qnx/src/ttctl.c`<br>`telltale/qnx/src/c5_probe.c`<br>`telltale/qnx/src/m2_probe.c` | `tt_ipc_close()`<br>`run_sos()`<br>`send_crash()`<br>`main()`<br>`call_super_worker()`<br>`handle_super_msg()`<br>`request_crash()`, `reset_demo()`<br>`start_web_client()`<br>`probe_b5_ipc()` | `name_open` is called directly by `clients.c:run_sos`, `crashd.c:send_crash`, `gnss_sim.c:main`, `tt_httpd.c:call_super_worker`, `tt_super.c:handle_super_msg`, `ttctl.c:request_crash` and `reset_demo`, `c5_probe.c:start_web_client`, and `m2_probe.c:probe_b5_ipc`. `name_close` is called directly by `ipc.c:tt_ipc_close` and `clients.c:run_sos`. Other clients close via `tt_ipc_close`. |
| `message_attach()`<br>`message_connect()` | QNX-specific | `telltale/qnx/src/locd.c` | `run()` | Attaches the custom `TT_MSG_FIX` handler (`receive_fix`) to `locd`'s dispatch loop and opens a `MSG_FLAG_SIDE_CHANNEL` self-connection (`self_coid`) for internal pulses. |
| `pulse_attach()` | QNX-specific | `telltale/qnx/src/locd.c` | `run()` | Allocates and registers pulse handlers (`on_sos_released_pulse`, `on_crash_note_pulse`, `on_pending_timer`) on `locd`'s dispatch channel. |
| `MsgSend()` | QNX-specific | `telltale/qnx/src/ipc.c`<br>`telltale/qnx/src/clients.c` | `tt_send_recv()` (used via `tt_send()`/`tt_send_recv()` by `gnss_sim.c`, `crashd.c`, `tt_httpd.c`, `tt_super.c`, `ttctl.c`, `c5_probe.c`, `m2_probe.c`)<br>`report_sos_e2e()`, `run_sos()` | Synchronous send-block-reply IPC for GNSS fixes, crash commands, supervisor control ops, SOS blocking wait (`TT_MSG_SOS_WAIT`), and SOS `_IO_MSG` latency reports. |
| `MsgReceive()` | QNX-specific | `telltale/qnx/src/crashd.c`<br>`telltale/qnx/src/locd.c`<br>`telltale/qnx/src/tt_super.c` | `main()`<br>`crash_loop()`<br>`web_loop()` | Blocks waiting for messages or pulses on `telltale_crashd`, `telltale_locd`, and `telltale_super`. |
| `MsgReceivePulse()` | QNX-specific | `telltale/qnx/src/tt_super.c` | `main()` | Blocks on `tt_super`'s private channel waiting for `procmgr` process-death pulses (bounded by `TimerTimeout`). |
| `MsgReply()`<br>`MsgError()` | QNX-specific | `telltale/qnx/src/ipc.c`<br>`telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c`<br>`telltale/qnx/src/detect.c`<br>`telltale/qnx/src/tt_super.c` | `tt_reply()` (`MsgReply`, `MsgError`)<br>`read_reply()` (`MsgReply`), `wake_sos_waiters()` (`MsgReply`, `MsgError`), `unblock_device()` (`MsgError`), `close_ocb_device()` (`MsgError`), `sos_wait()` (`MsgReply`, plus `tt_reply`), `sos_unblock()` (`MsgError`)<br>`reply_bytes()` (`MsgReply`)<br>`reply_bytes()` (`MsgReply`)<br>`read_detect()` (`MsgReply`)<br>`handle_super_msg()` (`MsgReply`, plus `tt_reply`) | `MsgReply` sends success and data. `MsgError` sends errno responses, including some SOS cancellations. Direct per-function call mapping is shown in the Function(s) column; other sites reply via `ipc.c:tt_reply`. |
| `MsgInfo()` | QNX-specific | `telltale/qnx/src/locd.c` | `unblock_device()` | Checks `_NTO_MI_UNBLOCK_REQ` on a waiting SOS client's `rcvid` before replying `EINTR` during an unblock pulse. |
| `MsgSendPulse()`<br>`MsgSendPulsePtr()` | QNX-specific | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/crashd.c` | `wake_sos_waiters()`, `release_sos()`, `sos_wait()`<br>`send_crash()` | Non-blocking fixed-size pulses: `crashd` sends `TT_PULSE_CRASH` at priority `TT_CRASH_PRIO` (40) carrying the `ClockCycles()` timestamp; `locd`'s crash thread notifies its dispatch thread for event logging without touching disk on the crash path. |
| `MsgRegisterEvent()`<br>`SIGEV_PULSE_INIT()`<br>`SIGEV_MAKE_UPDATEABLE()` | QNX-specific | `telltale/qnx/src/tt_super.c`<br>`telltale/qnx/src/locd.c` | `arm_death_pulses()`<br>`run()` | `tt_super.c:arm_death_pulses` calls `MsgRegisterEvent` and uses `SIGEV_PULSE_INIT` and `SIGEV_MAKE_UPDATEABLE` before subscribing to process-death events. `locd.c:run` uses `SIGEV_PULSE_INIT` for the 15-second pending-request timer. |
| `TimerTimeout()` | QNX-specific | `telltale/qnx/src/ipc.c`<br>`telltale/qnx/src/clients.c`<br>`telltale/qnx/src/tt_super.c` | `tt_send_recv()`<br>`report_sos_e2e()`<br>`main()` | Bounds selected synchronous IPC attempts: the send/reply phases in `ipc.c:tt_send_recv` and `clients.c:report_sos_e2e`, and the supervisor receive wait. The intentional reply-blocked SOS wait in `clients.c:run_sos` uses a separate `MsgSend` without `TimerTimeout`. |

---

## 3. QNX-reported Caller Identity & Least-Privilege Abilities

Local device and IPC gates use kernel-supplied credentials. Effective UID 200 identifies the dashboard service, UID 205 identifies the in-car confirmation control, and root is trusted. HTTP control requests have separate Host, Origin, JSON, and header checks. Ability changes are specific to each daemon.

| API | Classification | File | Function(s) | What It Does in Telltale |
| :--- | :--- | :--- | :--- | :--- |
| `ConnectClientInfo()` | QNX-specific | `telltale/qnx/src/ipc.c`<br>`telltale/qnx/src/detect.c` | `tt_client_uid()` (called by `locd.c:open_device`, `read_device`, `write_confirm`, `write_control`, `msg_device`, `receive_fix`, `release_sos`, `crash_loop`, and `crashd.c:main`)<br>`client_uid()` (called by `open_detect`, `read_detect`, `write_detect`) | Queries the kernel for the sender's effective UID (`cred.euid`) from `scoid` to enforce per-role access control on devices and IPC channels. |
| `ConnectClientInfoExt()`<br>`ClientInfoExtFree()` | QNX-specific | `telltale/qnx/src/ipc.c` | `tt_client_uid_ext()` (called by `tt_super.c:handle_super_msg`) | Queries extended kernel client credentials for supervisor control messages and frees the kernel-allocated structure. |
| `iofunc_client_info_ext()`<br>`iofunc_client_info_ext_free()` | QNX-specific | `telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c` | `client_uid_ext()`, `open_obd()`<br>`client_uid_ext()`, `open_ble()` | In `obd_gw.c` and `ble_sim.c`, `client_uid_ext` calls `iofunc_client_info_ext`. `open_obd` and `open_ble` call that helper and free the returned structure with `iofunc_client_info_ext_free`. |
| `procmgr_ability()` | QNX-specific | `telltale/qnx/src/tt_super.c`<br>`telltale/qnx/src/locd.c`<br>`telltale/qnx/src/crashd.c`<br>`telltale/qnx/src/obd_gw.c`<br>`telltale/qnx/src/ble_sim.c`<br>`telltale/qnx/src/detect.c` | `exec_child()`<br>`run()`<br>`main()`<br>`main()`<br>`main()`<br>`main()` (both forked verifier child and parent parser) | `tt_super` grants inherited non-root `PATHSPACE` and `CONNECTION` to `crashd`, and `PATHSPACE` to `ble_sim`. `locd` and `obd_gw` deny and lock root-domain abilities after setup. `crashd` locks down its non-root `PATHSPACE` ability, `ble_sim` locks down root-domain abilities and non-root `PATHSPACE`, and the detector parser and verifier deny and lock both domains. |
| `setgroups()` / `setgid()` / `setuid()` | `setgroups`: non-POSIX Unix extension; `setgid`, `setuid`: Plain POSIX | `telltale/qnx/src/common.c`<br>`telltale/qnx/src/tt_button.c` | `tt_set_identity()` (called by `tt_super.c:exec_child`, `detect.c:main`, `tt_button.c:main`)<br>`main()` | `setgroups` is a non-POSIX Unix credential extension available on QNX. `setgid` and `setuid` are POSIX. `common.c:tt_set_identity` clears supplementary groups and sets the role GID and UID. `tt_button.c:main` separately checks that regaining UID 0 fails. The supervisor and some managers run as root. |

---

## 4. Process Supervision & Crash Recovery

| API | Classification | File | Function(s) | What It Does in Telltale |
| :--- | :--- | :--- | :--- | :--- |
| `procmgr_event_notify()` (`PROCMGR_EVENT_PROCESS_DEATH`) | QNX-specific | `telltale/qnx/src/tt_super.c` | `arm_death_pulses()` | Registers a QNX kernel process-death pulse. The supervisor reaps children and decides when to respawn them. A first death is eligible for immediate respawn, repeated rapid deaths back off, and a bounded receive timeout also wakes the loop. |
| `slogf()` | QNX-specific | `telltale/qnx/src/locd.c` | `slog_outcome()`, `request_obd_unblock()`, `request_loosening()` | Native QNX system logging (`_SLOG_INFO`) for in-car confirmation prompts and outcomes. |
| `fork()` / `execv()` / `waitpid()` | Plain POSIX | `telltale/qnx/src/tt_super.c`<br>`telltale/qnx/src/detect.c` | `spawn_child()`, `exec_child()`, `reap_children()`<br>`main()` (forks key-holding verifier at uid 291) | Spawns and reaps the 13 supervised Telltale processes in `tt_super`, and separates the HMAC key-holding verifier from the parser in `tt_detect`. |
| `kill()` | Plain POSIX | `telltale/qnx/src/tt_super.c` | `handle_super_msg()`, `stop_children()` | `tt_super.c:handle_super_msg()` signals `locd` with `SIGKILL` for the guardian-kill demo; `stop_children()` sends `SIGTERM` during shutdown. Signal delivery and process-death notification are separate steps. |
| `fork()` / `pipe()` / `close()` | Plain POSIX | `telltale/qnx/src/detect.c` | `main()` | `detect.c:main()` sets up private request and response pipes for its forked verifier. The verifier holds the ledger key under UID 291; the parser uses UID 290. |

---

## 5. High-Resolution Timing, CPU Pinning & Kernel Timers

| API | Classification | File | Function(s) | What It Does in Telltale |
| :--- | :--- | :--- | :--- | :--- |
| `ClockCycles()`<br>`SYSPAGE_ENTRY(qtime)->cycles_per_sec` | QNX-specific | `telltale/qnx/src/crashd.c`<br>`telltale/qnx/src/locd.c`<br>`telltale/qnx/src/clients.c` | `send_crash()`<br>`release_sos()`, `run()`<br>`run_sos()` | Samples the hardware cycle counter in `crashd` when a crash pulse is sent, in `locd` when SOS release is published, and in `tt_client` (`run_sos`) when the SOS reply arrives, converting cycle deltas to microseconds via the QNX syspage frequency. The guardian samples the pulse-to-release interval in `locd.c:release_sos`; `clients.c:run_sos` separately measures crash-to-SOS-reply latency, and `clients.c:report_sos_e2e` sends that result over the resource-manager `_IO_MSG` interface. |
| `ThreadCtl()` (`_NTO_TCTL_RUNMASK`) | QNX-specific | `telltale/qnx/src/crashd.c`<br>`telltale/qnx/src/locd.c` | `main()`<br>`crash_loop()` | Pins `crashd` and `locd`'s crash-pulse thread to CPU 0 so their `ClockCycles()` delta is sampled on the same core. |
| `timer_create()` / `timer_settime()` | Plain POSIX (with QNX `SIGEV_PULSE_INIT` delivery) | `telltale/qnx/src/locd.c` | `run()`, `arm_pending_timer()` | Creates and arms a `CLOCK_MONOTONIC` kernel timer that delivers a QNX pulse (`pending_code`) to `locd`'s dispatch loop to expire unconfirmed privacy-loosening requests after `TT_PENDING_MS` (15 s). |
| `clock_gettime()` | Plain POSIX | `telltale/qnx/src/common.c`<br>`telltale/qnx/src/tt_button.c`<br>`telltale/qnx/src/ai_probe.c` | `tt_ms()` (called across `locd.c`, `tt_super.c`, `clients.c`, `detect.c`, `obd_gw.c`, `ble_sim.c`)<br>`ms_since()`, `wait_answer_tty()`, `wait_answer()`<br>`main()` | Monotonic (`CLOCK_MONOTONIC`) and wall-clock (`CLOCK_REALTIME`) millisecond timestamps for receipt logs, restart latency, lease expiry, and console confirmation timeouts. |

---

## 6. Real-Time Scheduling & Priority-Inheritance Synchronization

Telltale assigns `SCHED_FIFO` priorities in `telltale/qnx/include/telltale.h`: `TT_CRASH_PRIO` (40) > `TT_SOS_PRIO` (35) > `TT_SUP_PRIO` (30) > `TT_LOC_PRIO` (25) > `TT_OBD_PRIO` (22) > `TT_GNSS_PRIO` (20) > `TT_OTHER_PRIO` (10, `SCHED_OTHER`).

| API | Classification | File | Function(s) | What It Does in Telltale |
| :--- | :--- | :--- | :--- | :--- |
| `sched_setscheduler()` (`SCHED_FIFO`, `SCHED_OTHER`) | Plain POSIX | `telltale/qnx/src/tt_super.c` | `set_priority()` (called by `exec_child()` and `main()`) | Sets `SCHED_FIFO` at the configured priority for `tt_super` (30), `locd` (25), `gnss_sim` (20), `crashd` (40), `tt_client sos` (35), and `obd_gw` (22), and `SCHED_OTHER` (10) for non-real-time processes. |
| `pthread_attr_setinheritsched()`<br>`pthread_attr_setschedpolicy()`<br>`pthread_attr_setschedparam()` | Plain POSIX | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/tt_super.c` | `start_pulse_thread()`<br>`start_web_thread()` | Configures `locd`'s crash-pulse thread at `SCHED_FIFO` priority `TT_CRASH_PRIO` (40) and `tt_super`'s web control thread at `SCHED_OTHER` priority `TT_OTHER_PRIO` (10) so web requests cannot preempt FIFO-30 supervision. |
| `pthread_getschedparam()` | Plain POSIX | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/obd_gw.c` | `run()`<br>`main()` | Verifies at startup that the dispatch thread inherited `SCHED_FIFO` at its expected base priority (`locd` aborts if not FIFO-25; `obd_gw` logs its policy and priority). |
| `pthread_mutexattr_setprotocol()` (`PTHREAD_PRIO_INHERIT`) | Plain POSIX | `telltale/qnx/src/locd.c`<br>`telltale/qnx/src/tt_super.c` | `init_pi_mutex()` (`fix_lock`, `sos_lock`)<br>`main()` (`sup_lock`) | Enables priority inheritance on mutexes shared between high-priority and lower-priority threads to prevent unbounded priority inversion. |

---

## 7. APIs Explicitly Not Used

To keep this inventory accurate to the code on this branch:

- **`slog2_register()`**: Not used (`locd.c` uses `slogf()` from `<sys/slog.h>` for confirmation prompts and outcomes; other daemons log to `stderr` or append-only log files).
- **`devctl()`**: Not used; custom control operations use `_IO_MSG` (`locd.c:msg_device`, `clients.c:report_sos_e2e`) and text writes to `/dev/location-ctl`, `/dev/location-confirm`, `/dev/obd`, and `/dev/detect-verify`.
- **`pthread_setschedparam()`**: Not called directly; thread priorities are set via `pthread_attr_setsched*()` at creation and process priorities via `sched_setscheduler()`.
- **HMAC-SHA256 receipt signing (`telltale/qnx/src/ledger.c`)**: Implemented in plain C (linked with `telltale/qnx/src/sha256.c`), not a QNX OS API, so it is omitted from the QNX API tables above.

# qnx_core — the real-time safety core (runs on QNX 8.0)

C17, built with `qcc -Vgcc_ntoaarch64le` from QNX SDP 8.0, running on QNX 8.0 aarch64le in QEMU.

```
cockpit_supervisor  SCHED_FIFO 50   starts everything, restarts whatever dies
├─ vehicle_hub      resource manager at /dev/vehicle
│    ├─ dispatch thread   receives sensor messages (runs at the sender's priority)
│    ├─ watchdog thread   SCHED_FIFO 45: deadline misses, kills hung sensors
│    └─ telemetry thread  SCHED_FIFO 8: JSON over TCP :9090 to the Mac, fault commands
├─ sensor speed     SCHED_FIFO 30   timer pulse every 50 ms, HMAC-signed reports
├─ sensor battery   SCHED_FIFO 25
└─ sensor tires     SCHED_FIFO 20
rogue_ecu           spawned on demand: forges packets to show they get blocked
```

## Build, deploy, run

From the repo root, with QNX booted (`tools/qemu/run.sh`):

```bash
tools/qemu/deploy-core.sh             # build in Docker, copy to /data/cockpit, start
nc localhost 9090                     # live telemetry + events on the Mac
tools/qemu/ssh.sh 'cat /dev/vehicle'  # same state, read as a file on QNX
tools/qemu/ssh.sh 'tail /data/cockpit/blackbox.csv'
tools/qemu/deploy-core.sh --stop
```

Fault injection: send one line to TCP 9090, e.g. `echo "CRASH speed" | nc localhost 9090`.

| Command | What happens |
|---|---|
| `CRASH <sensor>` | the sensor writes to NULL → SIGSEGV → supervisor respawns it |
| `FREEZE <sensor>` | the sensor hangs → hub watchdog flags the deadline miss, kills it → respawn |
| `DRIFT battery` | battery temperature climbs ~3 °C/s → `THERMAL_WARNING` above 55 °C |
| `SPOOF <sensor>` | `rogue_ecu` sends 20 forged packets → all blocked (`TAMPER_BLOCKED`) |
| `RESET` | clears injected faults |

## Measured on QNX 8.0 / QEMU (TCG emulation on an Apple M5), Dec 2, 2026

| Scenario | Result |
|---|---|
| Sensor → hub message latency | ~35–90 µs typical |
| Sensor crash (SIGSEGV) → replacement respawned | 2.1–4.9 ms |
| Sensor crash → replacement delivering valid data | 7.3–9.5 ms |
| Sensor hang → detected / killed | 275 ms / 502 ms (limits 250 / 500 ms) |
| Hub crash → new hub serving `/dev/vehicle` | 8.7 ms, all sensors reconnected on their own |
| Forged packets from `rogue_ecu` | 20 of 20 blocked |

## Where QNX is used (for reviewers)

| QNX feature | File · function |
|---|---|
| Resource manager registering `/dev/vehicle` | `src/hub.c` · `main()` → `dispatch_create`, `iofunc_func_init`, `iofunc_attr_init`, `resmgr_attach` |
| Custom read handler (`cat /dev/vehicle`) | `src/hub.c` · `io_read()` (`iofunc_read_verify`, `_IO_READ_GET_NBYTES`, `MsgReply`) |
| Private message types on a resmgr path | `src/hub.c` · `main()` → `message_attach`, handler `on_message()` |
| Native synchronous message passing | `src/sensor.c` · `main()` → `MsgSend` on the `/dev/vehicle` fd; `src/hub.c` · `handle_report()` → `MsgReply` |
| Kernel-verified sender identity (anti-spoofing) | `src/hub.c` · `handle_report()` compares `ctp->info.pid` to the claimed pid |
| Priority inheritance (hub serves each sensor at its priority) | `src/hub.c` · dispatch loop in `main()` (see `pidin`: hub thread 1 takes the sender's priority) |
| Timer → pulse delivery | `src/sensor.c` · `main()` → `ChannelCreate`, `ConnectAttach`, `SIGEV_PULSE_INIT`, `timer_create`, `MsgReceive` |
| `SCHED_FIFO` real-time priorities | `src/common.c` · `cockpit_set_fifo()`; used by every process and thread |
| High-resolution timing | `src/common.c` · `cockpit_now_us()` → `ClockCycles()`, `SYSPAGE_ENTRY(qtime)->cycles_per_sec` |
| Process isolation + supervision | `src/supervisor.c` · `main()` → `posix_spawn`, `waitpid`; `notify_hub()` → `MsgSend` |
| Watchdog for hung processes | `src/hub.c` · `watchdog_thread()` |
| HMAC-SHA256 packet integrity | `src/sha256.c` · `hmac_sha256()`; `src/common.c` · `cockpit_sign()`, `cockpit_verify()` |

The demo key is `qnx-cockpit-demo-key` (override with the `COCKPIT_KEY` environment variable). It's a demo secret, not a production key-management scheme.

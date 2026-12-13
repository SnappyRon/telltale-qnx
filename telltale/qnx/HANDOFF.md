# Core M1 Handoff (`telltale/qnx/`)

**Implementers:** `tt-core-impl-codex` (initial M1 implementation) → `tt-core-impl-agy` (A7 audit, dispatch priority investigation, receipt-lease ledger policy, acceptance verification, documentation)
**Branch:** `tt/core` · **Target:** QNX Neutrino 8.0 (`aarch64le` in QEMU TCG; all timings below are **QEMU emulated, A/B only**)

---

## 1. Build, Deploy, and Test

All commands run from the repository root (`QNX-hackathon-worktrees/core`). Never compile natively on macOS; always build inside the licensed `qsc-linux` container (`tools/qnx-docker.sh`).

### Clean build (`-std=gnu17 -O2 -Wall -Wextra -Werror`)
```sh
tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx'
```
Produces six aarch64le binaries in `telltale/qnx/build/` (git-ignored): `locd`, `tt_super`, `gnss_sim`, `crashd`, `tt_client`, `ttctl`. Zero warnings.

### Deploy to running QEMU target (`/data/telltale`)
```sh
telltale/qnx/deploy.sh          # stop -> stage -> atomic mv -> start tt_super
telltale/qnx/deploy.sh --stop   # stop Telltale processes cleanly
```

### Run full M1 acceptance suite on QNX 8.0
```sh
tools/qemu/ssh.sh 'sh /data/telltale/run_m1.sh'
```
Unedited output from a clean build + deploy is captured in `telltale/qnx/test/M1_RESULTS.md`.

---

## 2. QNX 8.0 API Decisions and Official Documentation Citations

Every QNX API was checked against SDP 8.0 headers (`~/qnx800/target/qnx/usr/include`) and the official QNX SDP 8.0 documentation (https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.nav/topic/bookset.html). This table also serves COMPLIANCE C6 (README file → function → QNX API mapping):

| File & Function | QNX 8.0 API | Design Decision & Official QNX 8.0 Doc Reference |
|---|---|---|
| `src/locd.c` `attach_devices()`, `open_device()`, `read_device()`, `write_control()` | `dispatch_create()`, `resmgr_attach()`, `iofunc_func_init()`, `iofunc_attr_init()`, `iofunc_open()`, `iofunc_ocb_attach()`, `iofunc_read_verify()`, `iofunc_write_verify()`, `resmgr_msgget()`, `MsgReply()` | Exposes `/dev/location` (`0444`), `/dev/location-ctl` (`0666`), and `/dev/location-ledger` (`0444`) on a single dispatch loop; custom `struct location_ocb` stores client `uid`, revocation `generation`, and snapshot `ledger_end`. Uses `_RESMGR_NOREPLY` after `MsgReply()` so offset updates happen only when the client receives the payload. Docs: [resmgr_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_attach.html), [iofunc_ocb_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_ocb_attach.html), [resmgr_msgget()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_msgget.html). |
| `src/ipc.c` `tt_client_uid()` (used by `locd.c` and `crashd.c`) | `ConnectClientInfo(scoid, &info, 0)` | Kernel-verified effective UID (`info.cred.euid`) on every `open`, `read`, `write`, GNSS fix `MsgSend`, and crash pulse (`pulse->scoid`). Client-supplied role strings (`nav`, `cloud`, etc.) only select formatting in `tt_client` and are ignored by `locd`. Passing `ngroups = 0` avoids supplementary-group buffer sizing since Telltale authorizes strictly on `euid`. Doc: [ConnectClientInfo()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/connectclientinfo.html). |
| `src/locd.c` `run()`, `receive_fix()` & `src/gnss_sim.c` `main()` | `message_attach()`, `name_attach()`, `name_open()`, `name_close()`, `MsgSend()`, `MsgReply()`, `MsgError()`, `TimerTimeout()` | `gnss_sim` (uid 250, `SCHED_FIFO` 20) sends `struct tt_fix` (`TT_MSG_FIX`) over native QNX message passing to `telltale_gnss` with a 200 ms `CLOCK_MONOTONIC` send/reply kernel timeout (`_NTO_TIMEOUT_SEND \| _NTO_TIMEOUT_REPLY`) so a guardian restart never wedges the simulator. Docs: [message_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/message_attach.html), [name_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/n/name_attach.html), [TimerTimeout()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/t/timertimeout.html). |
| `src/ipc.c` `tt_fixed_channel()`, `tt_disconnect()`; `src/locd.c` `crash_loop()`, `release_sos()`; `src/crashd.c` `send_crash()` | `ChannelCreate(_NTO_CHF_FIXED_PRIORITY \| _NTO_CHF_DISCONNECT \| _NTO_CHF_UNBLOCK)`, `dispatch_create_channel()`, `MsgSendPulsePtr()`, `MsgReceive()`, `ConnectDetach()` | Dedicated `SCHED_FIFO` 40 crash thread on a fixed-priority channel (`telltale_locd`) so crash pulses at priority 40 preempt the dispatch thread (base 25) and `tt_super` (30), and lower-priority senders cannot drag the crash thread down. Disconnect pulses (`_PULSE_CODE_DISCONNECT`) call `ConnectDetach(pulse->scoid)` to prevent kernel scoid leaks. Docs: [ChannelCreate()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/channelcreate.html), [dispatch_create_channel()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/d/dispatch_create_channel.html), [MsgSendPulsePtr()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgsendpulseptr.html), [MsgReceive()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgreceive.html), [ConnectDetach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/connectdetach.html). |
| `src/locd.c` `release_sos()` & `src/crashd.c` `send_crash()` | `ClockCycles()`, `SYSPAGE_ENTRY(qtime)->cycles_per_sec` | `crashd` embeds the 64-bit hardware counter (`ClockCycles()`) inside the pulse pointer payload (`sival_ptr`); `locd` latches the atomic SOS deadline, reads `ClockCycles()` again, and converts the cycle delta to `latency_us` via `cycles_per_sec`. Doc: [ClockCycles()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clockcycles.html). |
| `src/locd.c` `run()`, `src/tt_super.c` `exec_child()`, `src/crashd.c` `main()` | `procmgr_ability()` (`PROCMGR_ADN_ROOT`, `PROCMGR_ADN_NONROOT`, `PROCMGR_AID_PATHSPACE`, `PROCMGR_AID_CONNECTION`, `PROCMGR_AOP_DENY`, `PROCMGR_AOP_LOCK`, `PROCMGR_AID_EOL`) | Principle of least privilege: `locd` attaches `/dev/location*` and starts its `SCHED_FIFO` 40 thread, then denies and locks all unlocked root-domain abilities in one `PROCMGR_AID_EOL` call. `tt_super` grants `crashd` (uid 260) only `PATHSPACE` + `CONNECTION` across `execv`, and `crashd` immediately denies and locks `PATHSPACE` after `name_attach()`. Doc: [procmgr_ability()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_ability.html). |

---

## 3. Investigation: Why `pidin` Shows `locd` Thread 1 at `10f`/`15f`/`35f` While Startup Logs `dispatch_base=25 FIFO`

**Finding:** Working as designed — this is QNX Neutrino's **message-driven priority inheritance** on `locd`'s resource-manager channel, contrasted with `_NTO_CHF_FIXED_PRIORITY` on `locd`'s crash-pulse channel.

1. `tt_super` spawns `locd` at `SCHED_FIFO` priority **25** (`TT_LOC_PRIO`, matching `ARCHITECTURE.md` §3). Before serving clients, `locd` verifies `pthread_getschedparam(pthread_self()) == (SCHED_FIFO, 25)` and logs `dispatch_base=25 FIFO` (`src/locd.c:661-673`).
2. `dispatch_create()` creates `locd`'s resource-manager channel **without** `_NTO_CHF_FIXED_PRIORITY`. Per QNX SDP 8.0 (`ChannelCreate()` and [System Architecture: IPC](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc.html)):
   > *"By default, when a message is received from a channel, the thread priority of the receiver is set to match that of the thread that sent the message. This basic priority inheritance prevents priority inversion."*
3. Therefore, `locd` tid 1 dynamically adopts the priority of the last client it serviced (`SCHED_FIFO` policy stays `f`, numerical priority tracks the sender):
   - After an `OTHER 10` client (`nav`/`cloud`/`insurer`) reads `/dev/location` or `/dev/location-ctl`, `pidin` shows tid 1 at **`10f`** — so an ordinary app's read cannot preempt `gnss_sim` (`20f`).
   - After `gnss_sim` (`20f`) delivers a fix, tid 1 runs at **`20f`**.
   - After `sos` (`35f`) reads `/dev/location`, tid 1 is boosted to **`35f`** — so an active emergency read preempts background traffic and avoids priority inversion.
4. Meanwhile, `locd` tid 2 (`crash_loop`) receives on `tt_fixed_channel(TT_PULSE_NAME)`, which passes `_NTO_CHF_FIXED_PRIORITY` (`src/ipc.c:39`), keeping tid 2 permanently pinned at **`40f`** (`TT_CRASH_PRIO`).

**On-target verification (`test/run_m1.sh` A7):** `on -p 15f /data/telltale/ttctl as 210 /data/telltale/tt_client nav --once` causes `pidin -p <locd> -F '%b %p'` to immediately report tid 1 at **`15f`** (no other Telltale process runs at 15) and tid 2 at **`40f`**. Documented in `src/locd.c:654-660`.

---

## 4. Ledger Growth Policy: Signed Receipt Leases (`src/locd.c`)

**Problem:** Writing and `fsync()`ing a receipt on every 1 Hz read produced ~1 receipt/s per leaving client (~460–1,500 lines in minutes), costing a disk flush per second while repeating identical `(client, precision)` pairs.

**Policy implemented (`cover_disclosure()` in `src/locd.c:50-65, 297-325`):**
- A receipt is a **signed 30-second lease** (`RECEIPT_LEASE_MS = 30000`, tracked on `CLOCK_MONOTONIC`).
- **Fail-closed ordering:** Before the *first* disclosure of a flow leaves `locd`, `tt_receipt()` appends and `fsync()`s the HMAC-chained record (`seq|ts_ms|client|precision|data|mac`). If `tt_receipt()` fails, non-SOS reads fail with `EIO` (`SOS` still releases location and logs to stderr).
- Subsequent reads by the **same client** at the **same precision** reuse that receipt's `seq` until any of:
  1. 30 s (`CLOCK_MONOTONIC`) elapses;
  2. `generation` increments (any tightening of mode, e.g. `sharing → discreet` or `→ unfollow`);
  3. `precision` changes (e.g. `unfollow → discreet` or `discreet → sharing`);
  4. `sos_deadline` changes (a new crash pulse arrives); or
  5. `locd` restarts (leases live only in memory, so a restarted guardian always writes a fresh receipt before its first disclosure).
- **Contract preserved:**
  - Ledger line format (`seq|ts_ms|client|precision|data|mac`), hash chain, and `ttctl verify` are completely unchanged.
  - Every `disclosure` event in `events.jsonl` still fires on every read and carries the `seq` of the durable receipt covering it.
  - Exact per-read `served` and `refused` counters remain in `/dev/location-ctl`.
- **Measured result (`test/M1_RESULTS.md`):**
  - 5 consecutive `insurer` reads add **1** receipt (`seq=1572`), cited by all 5 disclosure events.
  - Switching `unfollow → discreet` and reading `cloud` twice writes **1** fresh `cloud|city` receipt (`seq=1573`) before disclosure.
  - Across the entire **52 s** M1 acceptance run (mode transitions, retries, crash release, `slay -s KILL locd`), the ledger grew by **9 receipts total** (~2 receipts/min/active leaving flow in steady state).
  - Startup verification of 1,126 persisted receipts took **0.02 s** on QEMU (`~18 µs/receipt`, emulated).

---

## 5. A7 Code Audit Summary

Audited all 10 source files (`locd.c`, `ledger.c`, `tt_super.c`, `clients.c`, `crashd.c`, `gnss_sim.c`, `ttctl.c`, `common.c`, `ipc.c`, `events.c`) and 3 headers:

1. **Every QNX and POSIX call checked:**
   - Verified `ChannelCreate`, `ConnectClientInfo`, `ConnectDetach`, `MsgSend`, `MsgSendPulsePtr`, `MsgReceive`, `MsgReply`, `MsgError`, `TimerTimeout`, `dispatch_create`, `dispatch_create_channel`, `dispatch_context_alloc`, `dispatch_block`, `dispatch_handler`, `resmgr_attach`, `resmgr_msgget`, `iofunc_open`, `iofunc_ocb_attach`, `iofunc_read_verify`, `iofunc_write_verify`, `message_attach`, `name_attach`, `name_open`, `name_close`, `procmgr_ability`, `pthread_attr_*`, `pthread_create`, `pthread_getschedparam`, `sched_setscheduler`, `sigemptyset`/`sigaddset`/`sigprocmask`/`sigtimedwait`, `open`/`pread`/`read`/`write`/`fsync`/`close`/`fstat`/`lstat`/`fchown`/`fchmod`/`rename`/`unlink`/`mkdir`/`fcntl`/`pipe`/`fork`/`execv`/`waitpid`/`kill`/`setgroups`/`setgid`/`setuid`/`setrlimit`.
   - **Fixes landed during audit:**
     - `src/locd.c`: retry `pread()` on `EINTR` in `read_ledger()`; initialize `events_fd = -1`; emit `{"type":"mode","mode":"unfollow"}` event if persisting a tighter mode fails and forces fail-closed `TT_UNFOLLOW`.
     - `src/tt_super.c`: `defer()` now restarts a healthy child (`failures == 1`, i.e., ran ≥ 5 s) **immediately** (`restart_ms = now`) instead of imposing an unconditional 100 ms delay before the first restart, reducing emulated `slay -s KILL locd` downtime from **139 ms → 30 ms** while preserving exponential backoff (`100 ms .. 3.2 s`) on repeated crashes.
     - `src/clients.c`: retry `read()` on `EINTR` in `read_fix()`; suppress expected `EBADF` from `close()` when the server connection disappeared because `locd` was killed (verified zero fd leaks via `pidin -p <pid> fds`).
     - `src/common.c`: guard `tt_sleep_ms()` against negative durations (`EINVAL`).
2. **No unbounded buffers:**
   - All stack buffers have fixed compile-time bounds and checked lengths (`RECORD_MAX = 256` in `ledger.c`, `line[512]` in `events.c`, `command[32]` in `write_control` rejecting `want >= sizeof command` and embedded NULs, `buffer[4096]` chunked `pread` in `read_ledger` and `tt_verify`, `msg_max_size = 2048` on `resmgr_attr_t` and `message_attr_t`). Dynamic allocation is limited to one `calloc(1, sizeof(struct location_ocb))` per open fd, freed via `ocb_free`.
3. **Signed time maths:**
   - `tt_ms()` returns `int64_t` (`-1` on failure, checked at every call site). Monotonic deadlines (`sos_deadline`, `expires_ms`, `restart_ms`, `detected_ms`) use `int64_t` on `CLOCK_MONOTONIC`. `ClockCycles()` delta checks `end >= start && end - start <= INT64_MAX` before casting (`src/locd.c:453`).
4. **No secrets, PII, binaries, or unattributed third-party code:**
   - `/data/telltale/key` is generated at first boot on target from `/dev/urandom` (`0600`, root-owned) and never exists in the repo.
   - `telltale/qnx/src/sha256.c` is repo-original FIPS 180-4 / RFC 2104 C code under the root MIT `LICENSE`; zero external C dependencies.
   - Synthetic central-Sydney loop waypoints in `src/gnss_sim.c`; no real user addresses or PII.

---

## 6. Acceptance Criteria Status (A1–A8)

All criteria verified on QNX 8.0 (`QEMU_virt aarch64le`); full unedited transcript in `telltale/qnx/test/M1_RESULTS.md`:

| ID | Criterion | Verdict | Evidence (`test/M1_RESULTS.md`) |
|---|---|---|---|
| **A1** | Per-uid precision (`nav` 210 exact+speed, `cloud` 220 exact/city/refused, `insurer` 230 speed, `sos` 240 refused before crash, unknown 300 refused) | **PASS** | Lines 8–18 (`PASS A1`); uid 220 passing `nav` role string in discreet mode still receives `city -33.9,151.2` (kernel `euid` wins). |
| **A2** | Unfollow revokes already-open `cloud` handle (stays revoked even after re-enabling `sharing`); non-compliant `cloud` gets `0/50` | **PASS** | Lines 19–25 (`held step 1` & `held step 2` both `errno=13`; `0/50 granted, 50/50 explicitly refused`; `nav` unaffected). |
| **A3** | Only uid 200 (driver) or root can change mode or read `/dev/location-ledger` | **PASS** | Lines 26–32 (uids 220 and 300 denied on both `mode` and `cat /dev/location-ledger`; root and uid 200 succeed). |
| **A4** | Authenticated crash pulse releases SOS; `crash` event logs `latency_us` (emulated) | **PASS** | Lines 33–40 (uid 300 denied crash trigger; uid 200 triggers `crashd` → `locd` pulse; uid 240 receives exact fix while uid 220 stays refused; `{"type":"crash","latency_us":925,...}` QEMU emulated, A/B only). |
| **A5** | `slay -s KILL locd` → `tt_super` restarts `locd` fail-closed (`unfollow` restored before serving, `cloud` refused across window, SOS still released, `guardian_restart` event logged) | **PASS** | Lines 41–52 (`pid 53153809 -> 54603806`, `downtime_ms: 30` emulated, `mode_restored: "unfollow"`, `sos_released=1`, uid 240 exact fix works). |
| **A6** | Persisted ledger survives restart byte-for-byte, `ttctl verify` passes, 1-byte tamper caught at exact entry, growth bounded by receipt leases | **PASS** | Lines 53–67 (1,571 pre-restart entries match byte-for-byte; 1-byte edit at byte 51 fails with `"bad_entry":0`; 5 insurer reads = 1 receipt; 9 receipts over 52 s run). |
| **A7** | Zero warnings (`-Wall -Wextra -Werror`), every QNX/POSIX call checked, runtime UIDs/priorities verified, no secrets/binaries in git | **PASS** | Clean build above (exit 0, 0 warnings); lines 68–82 (`tt_super` `0/30f`, `gnss_sim` `250/20f`, `crashd` `260/40f`, `tt_client` `210,220,230/10o` & `240/35f`, `locd` tid 1 `15f` inherited / base `25f`, tid 2 `40f`; `/data/telltale/key` `0600`). |
| **A8** | Unedited `run_m1.sh` output in `test/M1_RESULTS.md` + `HANDOFF.md` | **PASS** | `telltale/qnx/test/M1_RESULTS.md` and this file. |

---

## 7. Known Gaps & Out-of-Scope Items (Deferred to M2)

- **Out of M1 scope (per `T-CORE-1.md`):** `tt_httpd` (`:9090` HTTP + SSE bridge), `obd_gw` + `obd_sim` (`/dev/obd`), `ble_sim` (`/dev/ble`). Note for M2: per `docs/compliance/official-resources.md`, check `https://oss.qnx.com/` / `github.com/qnx-ports` (MIT/BSD/Apache only) before writing `tt_httpd` from scratch.
- **Long-running file retention:** Receipt leases cut `ledger.log` growth ~30×, and startup verification is ~18 µs/receipt on QEMU, but neither `ledger.log` nor `events.jsonl` rotates yet. Sealed ledger segments + `events.jsonl` rotation with `tt_httpd` are noted in `telltale/qnx/QUESTIONS.md` (Q3).
- **Disclosure event `seq` semantics:** Multiple `disclosure` events covered by the same 30 s receipt lease cite the same receipt `seq` (`QUESTIONS.md` Q1–Q2); Web/AI consumers should not treat `disclosure.seq` as a unique per-event key.
- **Process-manager security policy vs `procmgr_ability()`:** As noted in the QNX 8.0 `procmgr_ability()` docs, a compiled system security policy (`secpol`) is stronger than runtime `procmgr_ability()` in production vehicles; runtime `procmgr_ability()` + UID isolation is used here so Telltale deploys onto the stock `mkqnximage` guest without rebuilding the OS image.

---

## C1 / C2 / F03: pending loosening with in-car confirm (Dec 5, `tt-qnx-principal-claude`)

Implements G1 condition 2 (Captain decisions C1, C2 and D6; D0-F02 and F03) on the `locd` side. Results are in `test/C1_RESULTS.md`, from target B; the full suite plus the T-CORE-3, M1 and M2 regressions passes.

### Behaviour

- **Loosening is held, never applied on request.** This covers `unfollow off`, and `unfollow discreet` from unfollow. It applies to any writer, including root.
  - `locd.c:request_loosening()` signs `driver|mode-request|<mode>` and keeps the request in memory for `TT_PENDING_MS` (15 s).
  - It arms a one-shot `CLOCK_MONOTONIC` timer whose `SIGEV_PULSE` goes to `locd`'s own dispatch channel (`on_pending_timer()`), so nothing polls.
- **Commit.** Only kernel-verified uid **205** (`TT_HMI`, the in-car console) can open `/dev/location-confirm` to read or write, and only `confirm <seq>` is accepted.
  - The uid is checked at open (`open_device()`) and again on every read and write (`read_device()`, `write_confirm()`), including `ocb->uid`, so a passed-on fd cannot confirm.
  - `confirm_pending()` signs `in-car|mode-confirm|<mode>:<seq>`, then `change_mode()` signs `driver|mode|<mode>` **before** writing the state file.
- **Refusal.** Any other uid gets EACCES, a stderr line, and a `refusal` event (`"reason":"not-in-car"`). It also gets one signed `uid-<n>|confirm-refused|<mode>:<seq>` per request, which bounds ledger growth.
- **End of a hold.** Each way a hold ends is signed and emitted as a D6 event:
  - expiry → `guardian|mode-expired`;
  - `cancel` written to `/dev/location-ctl` by uid 200 or root → `driver|mode-cancel`;
  - a newer loosening (supersede) or any tightening → `driver|mode-cancel`.
- **Tightening is immediate.** Re-asserting the current mode while a request is held only cancels the request; it does not restart the unfollow proof window.
- **Restart (fail closed).** The hold lives in memory only. A guardian that starts and finds an open request in the ledger signs it `guardian|mode-expired` and emits `expired` (`run()`).
  - `reconcile_mode()` makes the **signed ledger** decide how loose `locd` may start. A state file looser than the last signed mode is pulled back; this closes the F03 "unsigned loosening" for any writer.
- **Proof (F03 part 2).** A signed loosening closes the unfollow window, in memory (`record_mode_receipt()`) and on rescan (`ledger.c:apply_proof_line()`). The counters are frozen at their final values.
  - Refusal-window counts are mirrored to `TT_REFUSAL_FILE` and signed by the next guardian after SIGKILL. This closes R-11 for `locd`.

### C2: reset_demo (the stricter option, and why)

- `tt_super.c` `TT_SUP_RESET_DEMO` (marked `/* C2 */`) no longer writes `TT_MODE_FILE` and no longer restarts `locd`. It writes `reset demo` to `/dev/location-ctl`.
- `locd.c:reset_demo()` then:
  1. signs `driver|demo-reset|sharing`;
  2. clears the demo counters and the SOS release (a tightening);
  3. sends "back to sharing" through the same held path, so it needs the uid-205 confirm.
- **Why this option:** a console-only reset would also require uid 205 for the mode change. This option is equally strict for privacy, because no network request can loosen the mode in either design. It is stricter on the audit trail, because the reset itself is signed. And it needs only a minimal `tt_super.c` edit.
- **Open item for the Captain:** the same reset also calls `set_obd_blocked(false)`, which unblocks a flagged OBD dongle without any confirm. Not changed here: `obd_gw` is not mine. See STUDY-NOTES risk 4.

### Interface for `tt_httpd` (owner: primary implementer). Additive; line 1 is unchanged

| Need (D6 / F02) | How to get it from `locd` |
|---|---|
| `unfollow_off` → `{"ok":true,"pending":true}` | The write returns success. Then read `/dev/location-ctl`: a line `pending mode=<sharing\|discreet> since_ts_ms=<ms> seq=<n> remaining_ms=<ms>` is present **only** while a loosening is held. It is the last line; line 1's `sscanf` is unaffected. |
| `/api/state.pending` | The same line → `{"mode","since_ts_ms","seq"}`. `remaining_ms` is extra, for a countdown. |
| SSE `mode_request` | `locd` appends `{"type":"mode_request","mode":…,"status":"held\|committed\|expired\|cancelled","seq":<request seq>,"ts_ms":…}` to `events.jsonl` via `tt_event()`. |
| `cancel_request` | Write `cancel\n` to `/dev/location-ctl`. ENOENT means nothing is held. |
| `reset_demo` | Unchanged (`TT_SUP_RESET_DEMO`). The response should say a confirm is pending. |
| Confirm | **Never through HTTP.** On the QNX console: `/data/telltale/ttctl confirm` (as root it drops to uid 205), or `ttctl confirm <seq>`. |

- D0-F02(c) calls the expiry event `mode-request-expired`. I implemented D6 (`mode_request` with `status:"expired"`), which the Captain accepted later. The contract schemas should use D6.

### New ttctl commands

- `ttctl confirm [SEQ]`: the in-car button.
- `ttctl cancel`: driver or root.
- `ttctl reset`: sends `TT_SUP_RESET_DEMO`; uid 200 only, so run `ttctl as 200 ttctl reset`.

### Real-time note (C5)

- `reset_demo` now does one blocking `/dev/location-ctl` write from `tt_super`'s FIFO-30 thread: two signed receipts, with `fsync`.
- Through message-driven priority inheritance, `locd` serves that write at 30. This is bounded, but it is network-triggered work above the guardian's base of 25, and it moves with C5 (T-CORE-4).

### Official QNX 8.0 documentation (each page fetched)

| Where | API | Doc |
|---|---|---|
| `locd.c:run()`, `arm_pending_timer()`, `on_pending_timer()` | `timer_create(CLOCK_MONOTONIC, SIGEV_PULSE)`, `timer_settime()`, `SIGEV_PULSE_INIT` | [timer_create()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/t/timer_create.html). "The event doesn't need to be registered". `PROCMGR_AID_CONNECTION` is needed only for a pulse to another user's process. We create the timer before `procmgr_ability()` anyway. |
| `locd.c:run()` | `pulse_attach(MSG_FLAG_ALLOC_PULSE)`, `message_connect(MSG_FLAG_SIDE_CHANNEL)` | [pulse_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/pulse_attach.html), [message_connect()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/message_connect.html) |
| `locd.c:open_device()`, `read_device()`, `write_confirm()`; `ipc.c:tt_client_uid()` | `ConnectClientInfo()` (`cred.euid` looked up by scoid) | [ConnectClientInfo()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/connectclientinfo.html), [iofunc_client_info_ext()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_client_info_ext.html) |
| `locd.c:attach_devices()` (`/dev/location-confirm`) | `resmgr_attach()`, `iofunc_open()` | [resmgr_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_attach.html), [iofunc_open()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_open.html) |
| `locd.c:get_command()`, `write_confirm()` | `iofunc_write_verify()`, `resmgr_msgget()`, `_IO_WRITE_GET_NBYTES` | [iofunc_write_verify()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_write_verify.html), [Handling the _IO_WRITE message](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.resmgr/topic/read_write_HANDLING_WRITE_MSG.html) |
| `locd.c:read_reply()`, `read_confirm()` | `MsgReply()` + `_RESMGR_NOREPLY` | [Performing the reply in the server](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.resmgr/topic/read_write_RETURNandREPLY.html), [MsgReply()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgreply.html) |
| Priority of the expiry pulse and the `tt_super` write | Message-driven priority inheritance | [Priority inheritance and messages](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Priority_inheritance_messages.html) |

- **Correction for an older comment:** `locd.c:crash_loop()` says it pins to CPU 0 "per QNX 8.0 SMP ClockCycles() guidance". [ClockCycles()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clockcycles.html) says the counter is synchronized across CPUs, so you "don't have to call ThreadCtl(_NTO_TCTL_RUNMASK, …)". The pin is harmless, but that reason is wrong. Left for the owner of that line to reword.

---

## G1 integration (Dec 5, `tt-qnx-principal-claude`; merge `af1546c`)

Results: `test/M2_RESULTS.md`.

### What was merged and decided

- **Merged `tt/core` 37bb02c** into `tt/httpd`. Per the Captain's ruling, `tt/httpd`'s C1/C2/D6 is canonical: `locd.c`, `ledger.*`, `ttctl.c`, and the `tt_super` C2 edit.
  - The primary's duplicate C1 (bdac185) was dropped: `TT_CONSOLE` and its second `TT_CONFIRM`.
  - The primary's non-C1 F10 bit from 6544f96 was kept: `proof.since_ts_ms` and the `proof_meta since_ts_ms=` line.
- **Kept the primary's G1 work as-is:**
  - `tt_httpd` NDJSON state (F6), the G0-04 gate, D4/D5, and the async worker (C8/B-5);
  - the direct `/dev/obd` write (C4);
  - `deploy.sh` Part E, A-m1, `run_m2.sh` and `tt_m2_probe`.
- **`reset_demo` (Captain, Dec 5): a reset never loosens privacy.**
  - `tt_super` no longer unblocks the OBD dongle; `unblock_obd_direct` was removed.
  - It writes only `reset demo` to `locd`, and `locd` holds "back to sharing" for the uid-205 confirm.
  - The crash-latch unlink moved from `tt_super` into `locd:reset_demo()`, so `locd` is the only writer of its files.

### `tt_httpd` changes (minimal)

- `cancel_request` → writes `cancel\n` to `/dev/location-ctl`. Its ENOENT (nothing held) → `409 {"ok":false,"error":"No pending request"}`.
- After `unfollow_off`, `unfollow_discreet` or `reset_demo`, the response is `{"ok":true,"pending":true}` when `/dev/location-ctl` shows a held request. This is D0-F02(a)/D6 (`loosening_held()`).
- `state.pending` was already parsed from the trailing `pending …` line, and `mode_request` was already in the SSE type allowlist. Both match §C1.

### Contract and web (additive)

- From the primary's WIP (`tt-core-wip-stash`, `tt-core-wip-0805`):
  - `cancel_request` in the request enum;
  - `state.pending`;
  - `mode_request.schema.json`;
  - the `CONTRACT_URL` / `VERIFY_URL` live-target knobs, which send the G0-04 headers.
- Added `pending: true` to the success branch of `control-response`.
- `verify-criteria.ts`, live target only:
  - `confirmIfHeld()` does the in-car confirm via `ttctl confirm` over ssh (never HTTP). Before running, `source tools/qemu/target-b.env` so ssh reaches B.
  - A bounded, logged retry of the first page load.
  - W12 compares the DOM against two bracketing API reads, because live counters move.

### Tests changed

- `run_m2.sh`: `reset_sharing` helper; the C2 check now expects `demo-reset` plus a held request, then the uid-205 confirm.
- `deploy.sh` also ships `run_c1.sh`.

### Known issues (not fixed)

- **QEMU user-mode port forwarding resets about 6% of connections in parallel bursts.**
  - Evidence: 7/120 from the Mac vs 0/120 inside the guest. A lingering close in `tt_httpd` did not help (12/120) and was reverted.
  - `npm run verify` therefore fails intermittently at varying steps. Fix with a tap/bridged network for the demo machine, or with retries in the dashboard's fetch layer (Web).
- **Use `http://127.0.0.1:9091`.** The forward binds IPv4 only.
- **SOS under load (paused):** with one FIFO-34 hog, `e2e_latency_us` rises to a 94 ms median, while the FIFO-40 release stays at about 50 µs. See `test/SOS_LOAD_RESULTS.md`; this is the next item to resume.

---

## SOS under attack (Dec 5, `tt-qnx-principal-claude`)

Results and evidence: `test/SOS_LOAD_RESULTS.md`. Driver: `test/run_sos_load.sh` (run as `on -p 39f`).

### Claim (emulated)

**Measured on QEMU TCG (2 vCPU), not on hardware; emulated, for A/B comparison only.** With load below priority 35, including both vCPUs saturated, the SOS client had coordinates within **62.1 ms on the emulator** (max of 40 crashes). The tail is the emulator's cross-vCPU wake-up. The median was **5.8 ms** saturated and **140 µs** idle. The FIFO-40 release stayed ≤ 103 µs throughout.

### Design change: the SOS client parks on the FIFO-40 crash channel, not on `/dev/location`

- `sos_msg.h`: `TT_MSG_SOS_WAIT` / `struct tt_sos_wait {type, served_cycles}`, sent to `TT_PULSE_NAME`.
- `locd.c:crash_loop()`:
  - accepts it only from kernel-verified uid 240 (`sos_wait()`). It replies at once if a newer crash is released with a valid fix, and otherwise parks the rcvid in `sos_waiters[]` (`on_crash_channel`).
  - `_PULSE_CODE_UNBLOCK` → `sos_unblock()` → `MsgError(EINTR)`. The channel is `_NTO_CHF_UNBLOCK`, so a signalled client stays REPLY-blocked until we answer.
- **The crash thread does no file I/O anymore.** The crash latch, the `crash` event and the log line are written by the dispatch thread on a pulse (`on_crash_note_pulse()`). `last_crash` is now written under `sos_lock`, which closes D0-F12.
- `wake_sos_waiters()` skips waiters already served this crash. GNSS fixes no longer re-wake the client.
- `clients.c:run_sos()`:
  - no CPU pin;
  - re-arms immediately after each wake;
  - the e2e report goes over `/dev/location` from a reporter thread, which reopens once if `locd` was replaced.
- The `/dev/location` SOS read path (`--once`, blocking reads) is unchanged and still tested (M1 A4, CORE3 §4).

### Ledger-verify race fixed in two places

- `ttctl.c:verify()` and `tt_super.c:run_ledger_verify()` now read `ledger.count` *before* verifying.
- Reading it after let a concurrent append produce a false "tampered" result on a healthy live ledger.

### QNX doc citations

- [Server boost](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Server_boost.html): a busy server thread is boosted, but "Priority inversion can still happen". A server "should always have at least one RECEIVE-blocked thread".
- [Priority inheritance and messages](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Priority_inheritance_messages.html)
- [ChannelCreate()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/channelcreate.html) (`_NTO_CHF_UNBLOCK`, `_PULSE_CODE_UNBLOCK`)
- [ClockCycles()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clockcycles.html) (synchronized across CPUs; no runmask needed)

### Open

- A ≈ 45–62 ms tail under load. Next step: stamp `ClockCycles()` in `wake_sos_waiters()` just before `MsgReply`, to split time spent in `locd` from time spent in the client.
- **Explained (Captain's question):** the ≈ 45–62 ms tail is a cross-vCPU wake-up on QEMU TCG. With the hog on CPU 1 the wake takes ~60 ms; with it on CPU 0 it takes ~0.2 ms. See `SOS_LOAD_RESULTS.md` ("cross-vCPU wake-up").
- **The dashboard can lag under extreme load (Deputy's C6, an `evtd` candidate).**
  - The SOS fix keeps the *coordinates* path off the filesystem. Every *dashboard* event, however (crash, e2e, disclosure, mode, `mode_request`), still goes `tt_event()` → `events.jsonl` → `tt_httpd` polling the file.
  - That path runs through devb-virtio, whose workers run at a **fixed priority of 21**. Under CPU load above 21, the UI shows events late even though the car-side action already happened.
  - An `evtd` resource manager (events in memory, producer uid stamped by the kernel, readers served at their own priority) would remove both the polling and the priority-21 dependency.

---

## G1 review r1 follow-up (N1, N2)

- **N1:** `Origin` is now **required** on every `POST /api/control` (`tt_httpd.c:check_g0_04`; Captain's ruling). Browsers always send it on POST. `run_m2.sh` sends it and tests that a POST without it gets 403.
- **N2:** `test/run_sse_burst.sh [N]` starts N SSE clients at once inside QNX, makes one live mode change, and counts. Results (`M2_RESULTS.md`):
  - in-guest: 22/22 connected and 22/22 received the live event, in 5 of 5 rounds;
  - through QEMU NAT: 19–20/22 connected (transport errors only), and every connected client got the event.
  - So there is no `tt_httpd` change for N2; the limit is QEMU's user-mode network.
  - Note: the SSE cap is 24, so a burst that starts while an earlier test's clients are still connected correctly gets 503s.

---

## T-AI-1: "QNX referees the AI" (Dec 5, `tt-qnx-principal-claude`)

Results: `test/AI_RESULTS.md`; tests: `test/run_ai.sh`. Implements the T-AI-1 card plus the Captain's G1 decisions D-AI-01/02/03, the minors, G1-C5 and G1-C6.

### Processes and paths

- **Synthetic week (C7, D-AI-01).** `locd` seeds it itself on `seed week N` written to `/dev/location-ctl`.
  - Accepted from **uid 0 (the console) only**, and only in demo builds (`-DTT_DEMO_BUILD`). Rate-limited to once an hour.
  - `ttctl seed-week [N]` is the console command.
  - Each simulated poll becomes a `cloud|exact|syn@<sim_ts>:<lat>,<lon>` receipt signed at the **real** time. A `guardian|seed-synthetic|nights:N` receipt marks each seeding.
  - No client can add history or choose a receipt time. The earlier uid-220 replay tick was removed.
- **`tt_detect`.** Supervised by `tt_super`.
  - Starts as root. Opens the key, the ledger (read-only) and the event log, and attaches `/dev/detect`, `/dev/detect-insights` and `/dev/detect-verify`.
  - **Forks a verifier child** that keeps the HMAC key and answers "verify the chain" over a pipe. The parent, which parses untrusted text, wipes its own copy of the key.
  - Both processes drop to **uid 290** and deny all abilities. Their logs go to `detect.log` and `/dev/null`, never `super.log` (A-m1).
  - Facts are computed on demand (no polling), counts only:
    - **F1** overnight cloud polling from the **verified** ledger prefix: count of signed receipts, nights, receipt seq range, `synthetic`. `evidence: signed-receipts`.
    - **F2** from `/dev/ble` and **F3** from `/dev/obd`. uid 290 has read-only access (marked `T-AI-1` in `ble_sim.c` and `obd_gw.c`). `evidence: simulator-counter`, and the rule text says so (D-AI-02).
- **Referee (`/dev/detect-verify`, uid 200/root).** A writer submits `source=ai\n<template>`; `source=rules` is rejected (D-AI-03).
  - The template may carry numbers **only** via `{F1.count}` placeholders and `[#seq]` or `[#{F1.seq_from}]` receipt citations.
  - Rejections:
    - unknown fact ids;
    - **any digit outside a placeholder** (so coordinates or invented numbers can never appear);
    - a receipt outside a fact's range of the verified chain;
    - a ledger that fails verification;
    - an insight that cites no fact.
  - **QNX renders the numbers itself.** Accepted insights are listed with `"verified":"numbers-and-receipts"`.
  - **Scope, stated honestly:** the referee verifies every number and receipt, **not interpretations** (e.g. "you are being stalked").
  - Rules insights (R1–R3) are generated on QNX from the same facts, through the same referee.
- **Events:**
  - `fact` (on change);
  - `insight` (on accept);
  - `refusal` with `client:"ai", reason:"insight-rejected"` (on reject; also logged in `detect.log`).
- **G1-C6.** `obd_unblock` is a loosening.
  - `tt_httpd` writes `obd unblock 271` to `/dev/location-ctl`. `locd` signs `driver|obd-unblock-request|uid-271`, holds it for 15 s and shows `pending obd_unblock uid=271 …`.
  - On the uid-205 confirm (`ttctl confirm`) it signs `in-car|obd-unblock-confirm` and performs the unblock as root.
  - `obd_gw` now accepts `unblock` **only from root**; blocking stays immediate for uid 200.
  - Events: `obd_request {action, device_uid, status, seq, ts_ms}`.
- **G1-C5.** `tt_httpd` supports HTTP/1.1 keep-alive (`timeout=5, max=100`). There is no pipelining (extra buffered bytes close the connection), and errors always close.

### D7: contract additions (PROPOSED, for Captain approval; all additive)

| Item | Shape |
|---|---|
| `GET /api/facts` | `{"facts":[{id:"F1"\|"F2"\|"F3", kind, source:"ledger"\|"ble"\|"obd", evidence:"signed-receipts"\|"simulator-counter", …counts…}]}`. Counts only, never coordinates. F1 adds `count, nights, window_start_h, window_end_h, first_ts_ms, last_ts_ms, seq_from, seq_to, synthetic, chain_verified` |
| `GET /api/insights` | `{"insights":[{id, source:"ai"\|"rules", facts:"F1,…", text, verified:"numbers-and-receipts", ts_ms}]}`. Accepted only |
| `POST /api/insights` | Request `{"text":"<template>"}` (ASCII, ≤ 600 chars; G0-04 gate: Origin, JSON, `X-Telltale-Driver`). Response **200** `{"accepted":true,"insight":{…}}` or **422** `{"accepted":false,"reasons":[…]}` |
| SSE | `fact {id, …, ts_ms}`, `insight {id, source, facts, text, ts_ms}`, `obd_request {action, device_uid, status, seq, ts_ms}` |
| `/api/history` | Now derived from ledger cloud receipts. Each record gains `synthetic: bool`; the top-level `synthetic: true` stays (schema const) |
| `/api/control obd_unblock` | Now `{"ok":true,"pending":true}`. The unblock happens only after the in-car confirm (G1-C6) |

- Schemas: `telltale/contract/{facts,insights,insight-request,insight-response,fact,insight,obd_request}.schema.json`.
- `validate-contract.ts` checks `/api/facts`, `/api/insights` and both POST outcomes against a live target.
- The mock and Web follow-up is T-WEB-5 (out of scope here).

### QNX doc citations (T-AI-1)

- `resmgr_attach()` / `iofunc_open()` / `iofunc_write_verify()` / `resmgr_msgget()`: the same pages as §C1.
- [procmgr_ability()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_ability.html): dropping all abilities after `setuid` in both `tt_detect` processes.
- [ConnectClientInfo()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/connectclientinfo.html): the kernel-verified uid on every `/dev/detect*` open, read and write.

### Known limits

- F2 and F3 rest on simulator counters (labelled as such).
- An OBD unblock held when `locd` dies is lost with no signed outcome. That fails closed: the device stays blocked.
- `/api/facts` reuses a cached chain verification while the ledger's size, mtime and ctime are unchanged; it re-verifies only after an append or an edit (D7 note). It runs on the worker thread (C8).

### G3a fixes (Dec 5, AUDIT-G3a-AI-core.md): referee rules and the D7 amendment (for Captain approval)

**Typed placeholders render their own unit.** An LLM or rules template never writes a number or a unit itself.

| Placeholder | Renders as |
|---|---|
| `{F1.count}` | "84 signed receipts" (singular when 1) |
| `{F1.nights}` | "7 nights" |
| `{F1.seq_from}`, `{F1.seq_to}` | "receipt #N" (bare N only inside `[#{...}]`) |
| `{F1.window_start_h}`, `{F1.window_end_h}` | "midnight", "5 am" |
| `{F2.trips}`, `{F2.days}` | "3 trips", "1 day" |
| `{F2.tag}`, `{F3.device}`, `{F3.status}` | the string |
| `{F3.uid}` | "uid 271" |
| `{F3.requests}` | "1 location request" |

**The referee rejects:**
- any digit outside a placeholder or citation;
- **number words** (cardinals, ordinals, dozen, once, twice, half, percent, %);
- a **unit word straight after any rendered number** ("times", "nights", "trips", "days", "requests", "receipts", "reads", "polls", "visits", "uid");
- a citation of a non-receipt field;
- unknown fact ids, and receipts outside F1's range of the verified chain;
- an insight that cites no fact;
- **interpretations** (stalk\*, prove\*, proof\*, guarantee\*, illegal\*, police\*, always, never, criminal\*, "all trackers");
- "Rule-based" in AI text.

**Scope:** it verifies numbers and receipts, **not interpretations**; the deny-list only blocks the most misleading claims.

**D7 amendment (additive):**
- Every insight and the accepted verdict gain:
  - `synthetic` (bool, required);
  - `evidence` (`signed-receipts` | `simulator-counter` | `mixed`, required);
  - `chain_head`, `receipts` ("#a-#b") and `stale` (bool).
- F1 gains `count_synthetic` and `count_live`; `synthetic` is true only if every counted row is synthetic.
- `/api/history`'s top-level `synthetic` is now **computed** (true only if every record is synthetic; it was const true).
- The SSE `insight` event gains `synthetic`. Treat SSE `insight`/`fact` as refetch triggers (G3a-10, Web).
- Refusal events for insights gain `count` (coalesced, 1/s).

**Seeding:**
- `seed week N` returns **EEXIST** once this demo session is seeded. That is decided from the ledger: a `guardian|seed-synthetic` with no later `driver|demo-reset`.
- `reset_demo` opens a new session. Re-seeding the same week does not inflate F1, because each simulated time counts once.
- `TT_DEMO_BUILD` is on in the default Makefile, so every build has the seeder (G3a-13a; to be said in the README).

**Processes:**
- the parser is uid 290 and the key-holding verifier child uid 291 (G3a-09);
- both deny every ability;
- `/api/history` is built on `tt_httpd`'s worker thread (G3a-08).

**For T-AI-2:** prompt with the placeholder table above and expect 422s. Example of an accepted template: "the cloud received your car's location under {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])".

---

## G1-02 / C5-lite: web work below locd; FIFO 30 only supervises (Dec 5, `tt-qnx-principal-claude`, branch `tt/c5`)

Results: `test/C5_RESULTS.md`. Tools: `test/run_c5.sh`, `src/c5_probe.c` (`tt_c5_probe`), and the HTTP-flood row in `test/run_sos_load.sh`.

### Design (`tt_super.c`)

- **Web thread.**
  - uid-200 actions (`TT_SUP_*` from `tt_httpd` and `ttctl`) arrive on the named channel `telltale_super`.
  - `name_attach()` now creates that channel **without** `_NTO_CHF_FIXED_PRIORITY`.
  - A dedicated thread with a low base priority (SCHED_OTHER 10) serves it. Through message-driven priority inheritance it runs each request at the **sender's** priority: `tt_httpd`'s 10, below `locd`'s 25.
  - Under an HTTP flood, `pidin` shows tid 2 at `10o`. Before, the single thread showed `30f RUNNING`/`READY`.
- **Supervisor thread (FIFO 30).** Only supervises: reap, restart, readiness, rotation.
  - It waits on a **private** channel (`ChannelCreate(0)`, not named).
  - Process deaths arrive as pulses: `SIGEV_PULSE_INIT` + `SIGEV_MAKE_UPDATEABLE`, then `MsgRegisterEvent(&ev, SYSMGR_COID)`, then `procmgr_event_notify(PROCMGR_EVENT_PROCESS_DEATH, &ev)`. The startup line reports "death pulses on".
  - SIGCHLD and the timed loop remain as a fallback.
- **Shared state.**
  - `children[]` and the restart counters are guarded by `sup_lock`, a `PTHREAD_PRIO_INHERIT` mutex.
  - It is held only for short updates (status snapshot, kill-guardian, cloud restart, reset counters) and **never** across a blocking web operation (`TT_SUP_CRASH`, which can wait about 6.5 s for `crashd`; `VERIFY_LEDGER`; `TAMPER_DEMO`; `RESET_DEMO`'s `locd` write).
- **Effect:** a long ledger verify or a `TT_SUP_CRASH` in flight can no longer delay a restart, because they run on another thread at a lower priority. Measured in `C5_RESULTS.md`: with `TT_SUP_CRASH` in flight at the guardian's death, the restart median went from 1 229.5 ms to tens of ms (emulated).

### QNX 8.0 doc citations

- [ChannelCreate()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/channelcreate.html): `_NTO_CHF_FIXED_PRIORITY` "Suppress priority inheritance when receiving messages". The web channel no longer sets it.
- [Priority inheritance and messages](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Priority_inheritance_messages.html): receiving threads "inherit the priorities of the sending threads".
- [Server boost](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Server_boost.html): "the server should always have at least one RECEIVE-blocked thread". The supervisor now always is one, on its own channel.
- [procmgr_event_notify()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_event_notify.html): `PROCMGR_EVENT_PROCESS_DEATH` delivered as a pulse.
- [MsgRegisterEvent()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgregisterevent.html): registers the pulse as a secure event (`SYSMGR_COID`).
- [pthread_mutexattr_setprotocol()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/pthread_mutexattr_setprotocol.html): `PTHREAD_PRIO_INHERIT` for `sup_lock`.

### Notes

- The exact `MsgRegisterEvent`/`procmgr_event_notify` sequence follows the official example, which a research subagent read (`SIGEV_MAKE_UPDATEABLE`, `SYSMGR_COID`); target B confirms it works ("death pulses on").
- `TT_SUP_CRASH` still blocks the **web** thread for up to about 6.5 s, so other web actions queue behind it. That is acceptable (web work, below `locd`), and `tt_httpd`'s worker already keeps its event loop free (C8).

### G3a round 2: allow-list referee (ADR-0021; Captain's G3a decisions)

The referee now works on an **allow-list**, not a deny-list.

**AI text rules:**
- ASCII only;
- words from the compiled vocabulary in `src/vocab.h` (569 lowercase words, sorted; it deliberately excludes number words, multipliers, absolutes, accusations, "rule(s)" and "times");
- capitals only at the start of a sentence, plus the acronyms AI, GPS, ID, OBD, QNX and SOS;
- single letters rejected except "a";
- **unknown words fail closed**.

**Numbers:**
- only typed placeholders, which render their own unit, and receipt citations;
- a unit word after any rendered number, citation or hour is rejected, even across `,` `;` `:`.

**`tt_httpd`:**
- refuses non-ASCII (400);
- never truncates a verdict (a 4 KiB buffer; 500 if it is ever full).

**F1:**
- `synthetic` = any synthetic receipt; `mixed` when live ones are counted too;
- scoped to the current demo session: synthetic rows after the last seed, live rows after the last demo reset;
- new placeholders `{F1.count_live}` and `{F1.count_synthetic}`.

**Public wording (ADR-0021):** "QNX supplies every number; the AI's wording passes a fixed vocabulary check". Never "QNX verifies the AI's claims".

**For T-AI-2:** give the model the vocabulary and the placeholder table, and expect 422s. A 422 lists every rejected word.

Results: `test/AI_R2_RESULTS.md`.

## T-CORE-5: `tt_button`, the native in-car confirm program (Dec 6)
- `/data/telltale/tt_button`, started **by a person on the QNX console** as root. It is never started by `deploy.sh` or `tt_super`.
- It drops to uid 205 and confirms the exact request seq it printed through `/dev/location-confirm`: the same path and checks as `/data/telltale/ttctl confirm`. Always use full paths (`/data/telltale/ttctl as 200 /data/telltale/tt_button`; `ttctl as` uses `execvp`).
- TB-02: in raw mode Ctrl-\\ and Ctrl-Z are disabled; SIGQUIT/SIGTSTP/SIGTERM take the clean exit, which restores the terminal and confirms nothing.
- Discovery: a 2 Hz poll while idle. Console input is raw mode with `readcond()`, and typed-ahead keys are discarded.
- No locd change. Details, the console defect found and fixed, and the doc citations: `test/BUTTON_RESULTS.md` ("HANDOFF" section).

## R3-FIX: AUDIT-R3 actions and Q-DQ (Dec 8, `tt-qnx-principal-claude`, branch `tt/r3`)

Evidence: `test/R3_RESULTS.md` (rewritten from raw logs only) and the raw logs in `test/logs/r3/`.

**The referee rule (R3A-03): "a rendered value's meaning belongs to QNX".** `detect.c` `referee()` adds four positional rules on top of the allow-list. They constrain only the value's own slot. AUDIT-R3-r2 (R3r2-01/02) showed that operators elsewhere in a sentence (negation, hedges, ranges, a second count, a split sentence) still changed meaning. The R4 section below closes that with a value-clause grammar:
- **V1, stand-alone:** a `{placeholder}` or `[#...]` citation is its own token. Only start, space, tab or `(` may come before it; only end, space, tab, `,` `;` `:` `)` or a sentence-ending `.` may come after it. `-` is allowed only between two letters (`late-night`), never as a sign.
- **V2, slots:** the word right before a count or an hour must be in `pre_ok` (verbs and prepositions). The word right after any value, up to the next `,` `)` `.` `;` `:`, must be in `post_ok` (connectors).
- **V3, no rates:** from a value to the end of its sentence, no time or trip noun (`time_words`).
- **V4, one mention:** each placeholder at most once per insight, including inside a citation.
- `vocab.h` also drops the quantifier and hedge synonyms, `verified`, `they`/`they're`, `added` and `parked`, as defence in depth; its header lists every removal.
- The symbol reason now names the symbol, once per insight (R3A-08).
- **For T-AI-2 prompt authors:** write "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])." (R4 fix wording; the R3 form "The cloud received …" is now rejected, see the R4 fix section). Don't write "about {F1.count}", "{F1.count} a night", "-{F1.count}", or the same placeholder twice.

**tt_super (C5):**
- Every `tt_event` on the web thread goes through `SUP_EVENT` (under `sup_lock`); only the supervisor thread rotates the log.
- Every `sup_lock` take/give is checked (`sup_lock_take`/`sup_lock_give`), and so are `sigemptyset`/`sigaddset`, `pthread_attr_destroy` and `pthread_mutexattr_destroy`.
- Between `fork()` and `execv()` the child uses only `write()` with fixed text (`CHILD_SAY`).
- **C5-03 exception, stated:** the remaining `(void)` casts in `tt_super.c` are `close()`/`tt_unlink()` on cleanup paths after an error has already been reported (`maybe_rotate_events`, `publish_super_state`). A failure there changes nothing the caller can act on.

**locd:**
- **slog outcome lines (CONFIRM-WORKFLOW C-1)** via `slogf` into the default buffer. There is no `slog2_register`; an earlier R3 claim of one was false. Read them with `slog2info`:
  - `[Telltale] Request #N (switch to sharing) confirmed by the in-car control (uid 205)`, `… expired, nothing changed`, `… cancelled, nothing changed`;
  - the same for `(unblock port device uid U)`.
  - Prompts now read `Confirm from the in-car control: ttctl confirm (expires in 15 s)`.
- **Q-DQ:** an expired `mode_request` event carries `"cause":"timeout"` or `"cause":"restart"` (the latter when a restarted guardian voids the request). Schema: `contract/mode_request.schema.json`.

**ttctl confirm (R3A-07):** a wrong uid is refused at `open()`, `read()` or `write()`. In each case it prints `Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.` and exits 3.

**tt_httpd:**
- `/api/state` has `last_crash`: `null`, or `{latency_us, e2e_latency_us|null, ts_ms}`, taken from the crash events.
- The 409 text is "…waiting for the in-car control."
- A non-GET request outside `/api/` gets 404 (R3A-10).

**ble_sim (Q-DQ):** `days` is at most 4 seed days plus one per 24 h of uptime (CLOCK_MONOTONIC). Trips keep the simulator cadence.

**Rule text (Q-DQ):** the text after the prefix starts with a capital, counts pluralise in `fact_render`, and a single receipt reads "receipt #N".

**Proof replay (Captain add-on, d209e58):** `ledger.c` `tt_ledger_scan` no longer counts `cloud` receipts whose data starts with `syn@` (the guardian's seeded synthetic week) as cloud disclosures since Unfollow, so after a locd restart the replayed proof matches locd's live count. Regression: `test/run_proof.sh` (Unfollow -> seed -> kill_guardian, plus an independent ledger recount). It makes a real cloud read in Sharing, so run it after `run_ai.sh`, which needs a clean ledger.

## R4: referee tightening, the gate before an LLM connects (Dec 8, `tt-qnx-principal-claude`, branch `tt/r4`)

Evidence: `test/R4_RESULTS.md` and raw logs in `test/logs/r4/`. Source: `detect.c`, the "R4" block above `referee()`, function `g_check()`.

**Principle: positive grammar, not word lists.** The text is split into clauses at `.` `;` `:`. **Every clause that has a word must be a value clause** (G6, no free prose), and every value clause must match exactly one pattern built from the fact it cites:

| Fact | Allowed clause |
|---|---|
| F1 (signed receipts for cloud reads) | `[Between {F1.window_start_h} and {F1.window_end_h},] Telltale recorded {F1.count} for the cloud [service\|provider\|server\|app]` + MODS (a window requires `on {F1.nights}`); or `Telltale recorded (F1.count_live\|F1.count_synthetic) for the cloud […]` with **no** MODS (R4 fix) |
| | MODS, each at most once, any order, only after `{F1.count}`: `on {F1.nights}` · `between {F1.window_start_h} and {F1.window_end_h}` · `(from receipt [#{F1.seq_from}])` · `(receipts [#{F1.seq_from}] to [#{F1.seq_to}])`. **No literal receipt numbers** from the AI |
| F2 (BLE simulator) | `({F2.tag} \| an/the unknown tag/tracker [({F2.tag})]) (was seen on\|was detected on) {F2.trips} [(across\|on) {F2.days}]` |
| F3 (OBD simulator) | `({F3.device} \| an/the unknown device/dongle) [({F3.uid})] (made\|sent) {F3.requests}` |

**Insight-wide rules:**
- **G1:** no negation or hedging word anywhere (`not no never … n't might may could would should seems appears suggest if whether unless perhaps …`).
- **G2:** one F1 quantity (`count`/`count_live`/`count_synthetic`) per insight.
- **G3:** no time or trip noun anywhere once a value is present.
- **G4:** a sentence that says "cloud" may not render an F2/F3 value.
- **G5:** hour windows run start→end, receipt ranges low→high.
- V1–V4 and the allow-list still run first. Their reasons come first, so earlier tests keep their messages.
- `(` now ends the unit carry and the V2 post slot. The grammar governs what follows a value, so "(receipts [#a] to [#b])" is legal again.

**What this means for T-AI-2:**
- The AI chooses which facts to state and which pattern to use; it cannot add interpretation.
- An interpretation needs a separate, unverified, clearly labelled field. That is a product decision for the Captain, not part of the referee.
- **Prompt shape:**
  - `Between {F1.window_start_h} and {F1.window_end_h}, Telltale recorded {F1.count} for the cloud service on {F1.nights} (receipts [#{F1.seq_from}] to [#{F1.seq_to}]).`
  - `An unknown tag ({F2.tag}) was seen on {F2.trips} across {F2.days}.`
  - `An unknown device ({F3.uid}) made {F3.requests}.`
  - Put sentences with F1 and with F2/F3 apart (G4).

**Rules text (R3r2-05, reworded in the R4 fix):** `Rule-based summary…: Telltale recorded {F1.count} for the cloud service on {F1.nights} between … (receipts … to …).` It no longer says "under", and the sentence after the prefix fits the F1 pattern. The web mock (`web/mock/d7.ts`) still has the old "went to the cloud service under …" wording. That belongs to the web owner.

**BLE days test (R3r2-04):**
- `run_r3fix.sh` now bounds `days` against system uptime from `tt_ai_probe uptime` (CLOCK_MONOTONIC, the clock `ble_sim` uses).
- The hard-coded "fresh boot" text is gone.
- Trips still follow the simulator cadence and are not capped.

**Codex-1 review (CODEX-R3FIX-adversarial.md), referee classes R3F-01..07, closed in R4 (`0e841f8`):**
- **R3F-01/04:** F1 has one action and no personal object (in R4: `received\|reads\|read`; since the R4 fix: `Telltale recorded … for the cloud`).
- **R3F-03:** a window on a count needs `on {F1.nights}`.
- **R3F-05/06:**
  - AI citations are placeholders only; `[#123]`, `[#+123]` and `[# 123]` are rejected.
  - `POST /api/insights` takes exactly `{"text":"…"}` (`tt_httpd.c` `parse_insight_text`).
- **R3F-07:** `fact_sig` covers every field of the cited facts plus `chain_ok`, so an F3 status change marks an F3 insight stale.
- **Tests:** `run_ai.sh` A13 and `test/r4_probe_codex.sh` (non-failing; it accepted 9/31 on the pre-fix build and 0/31 after).
- **Not changed (non-referee, need their own tickets):** R3F-09, R3F-10, R3F-12, R3F-13, R3F-14 and R3F-15.

## R4 fix: AUDIT-R4 (R4A-01..06) and Codex-1 CODEX-R4-adversarial (R4-A01..A05) (Dec 8, branch `tt/r4`)

Evidence: `test/R4_RESULTS.md` ("R4 fix" section) and raw logs in `test/logs/r4fix/`. Tests: `run_ai.sh` A14.

- **R4A-01 / R4-A01 (BLOCKER), fail closed:** `g_tokenize()` must consume the whole template. More than `G_MAX` (320) tokens → `insight too long for the grammar (… R4A-01)`. An unclosed `{` or `[#`, an unknown or over-long placeholder, an over-long word, or any character the grammar has no token for → `insight could not be parsed to the end by the grammar (R4A-01)`. Either way `g_check()` returns that reason alone and the insight is rejected; nothing is checked on a prefix any more. The same path serves HTTP and `/dev/detect-verify`.
- **R4A-03 / R4-A03, receipt-level F1:** a signed receipt shows Telltale recorded a cloud read; it does not show that a reply was delivered or how many reads completed. The cloud is no longer the subject of F1, and the object form ("the cloud read the car's location …") is gone. The only F1 form is `Telltale recorded COUNT for the cloud …`. Present-tense action verbs are rejected anywhere (`reads receives collects records requests sends shares tracks polls`). The internal R1 rules text uses the same form.
- **R4A-04 / R4-A02:** `{F1.count_live}` and `{F1.count_synthetic}` stand alone: nights, the hour window and the receipt span describe all of F1, so they may follow `{F1.count}` only.
- **R4A-05:** citation roles are bound. `(from receipt …)` must cite `{F1.seq_from}`; a range must be exactly `{F1.seq_from}` to `{F1.seq_to}`; a single `(receipt …)` after a count is rejected. The rendered span names F1's first and last receipt, not every receipt in between (the ledger also holds other clients' receipts).
- **R4A-02 / R4-A04:** an apostrophe outside a word is its own token and is rejected (scare quotes); `car's` is unchanged. F2 `appeared on` is removed from the grammar (G1 already rejects `appeared`).
- **R4A-06:** a clause may not be empty or punctuation only (except after the final `.`), and no more than 3 punctuation marks may run together.
- **R4-A05:** `fact_sig` now includes F1's first/last receipt timestamps. Wording narrowed: the signature covers every field `/api/facts` shows for a cited fact (the 0–5 window is a constant) plus `chain_ok`; it does not include `chain_head`, so an append that leaves the cited facts unchanged keeps an insight current. A timestamp-only change cannot be produced live without changing the count, so that part is code-read; the mechanism is exercised live by the A13 status-change test.

**Allowed wording changes for the Gemini prompt (Codex-2):**
- **F1 now:** `[Between {F1.window_start_h} and {F1.window_end_h},] Telltale recorded {F1.count} for the cloud[ service| provider| server| app][ on {F1.nights}][ between {F1.window_start_h} and {F1.window_end_h}][ (from receipt [#{F1.seq_from}]) | (receipts [#{F1.seq_from}] to [#{F1.seq_to}])].` A window needs `on {F1.nights}`.
- **F1 subsets:** `Telltale recorded {F1.count_live} for the cloud.` / `Telltale recorded {F1.count_synthetic} for the cloud.` with nothing after (and still only one F1 count per insight).
- **Removed:** every F1 sentence with the cloud as subject (`The cloud received/read/reads …`, `the cloud read the car's/this car's location …`); `(receipt [#…])` after a count; `(from receipt [#{F1.seq_to}])`; F2 `appeared on`; present tense `reads receives collects records requests sends shares tracks polls`; quote marks around words; empty clauses and runs of more than 3 punctuation marks.
- **Unchanged:** F2 `{F2.tag}|an/the unknown tag/tracker [({F2.tag})] was seen on|was detected on {F2.trips} [across|on {F2.days}]`; F3 `{F3.device}|an/the unknown device/dongle [({F3.uid})] made|sent {F3.requests}`; G1–G6; one sentence may not mix "cloud" with F2/F3 values.
- `vocab.h` is unchanged (`telltale`, `recorded` and `for` were already allowed).

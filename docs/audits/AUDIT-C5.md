# AUDIT C5-lite: `tt_super` split into a supervisor and a web thread (`tt/c5` @ `e0efb4d`)

- **Auditor:** `tt-principal-auditor-claude`. This is the mandatory second review, after `telltale/reviews/C5-r1-kilo.md` (APPROVE, committed in `b73d482`).
- **Date:** Dec 6, 2026 (early AEDT).
- **Requirement:** `CAPTAIN-DECISIONS-D0.md` C5:
  - one FIFO-30 thread that only restarts, with deaths delivered as pulses (`procmgr_event_notify`);
  - web actions on a second channel that inherits the **sender's** priority.

  The Captain's brief adds two rules:
  - no `_NTO_CHF_FIXED_PRIORITY` and no self-raise above `locd`;
  - every QNX call error-checked, and a single-owner rule or a lock for shared state.
- **Scope:** `git diff main e0efb4d` for `tt_super.c`, `c5_probe.c`, `run_c5.sh`, `run_sos_load.sh`, `C5_RESULTS.md` and the HANDOFF C5 section. All code quotes below are from `git show e0efb4d:telltale/qnx/src/tt_super.c`.

## My own evidence

- **Builds** (`tools/qnx-docker.sh 'make -C telltale/qnx clean all'` on `git archive` exports):
  - `e0efb4d`: exit 0, 31 `qcc` commands, 0 diagnostics;
  - `74da580` (the BEFORE baseline): exit 0.
- **Target C only, guarded:** I sourced `tools/qemu/target-c.env` by its absolute main-repo path, asserted `QNX_SSH_PORT=2224`, and held the lock (`owner=tt-principal-auditor`). The guest answered `qnx-cockpit-c`.
- **Clean start:** I stopped Telltale and moved the old runtime files to `/data/telltale/archive-auditor-c5-1796475217/`.
- **What I ran:**
  1. `deploy.sh` at `e0efb4d`, then `run_c5.sh 10`.
  2. Redeployed `74da580` and ran `tt_c5_probe restart-with crash 10`, so I have my own BEFORE figure on the same target.
  3. Redeployed `e0efb4d` and ran `on -p 39f sh run_sos_load.sh 20`.

  Target C is left at `e0efb4d`. All timings are **emulated** (QEMU TCG): A/B comparisons only.

**Measured on target C** (medians and maxima, ms, n = 10 per row):

| Condition | BEFORE `74da580` (C) | AFTER `e0efb4d` (C) | Team's claim (target B) |
|---|---|---|---|
| idle | not run | 52.5 / 59 | 71.5 / 80 |
| HTTP flood (`run_c5` loops at OTHER 10) | not run | 33.0 / 41 | 38.0 / 45 |
| **`TT_SUP_CRASH` in flight at the death** | **1149.5 / 1162** (raw: 1126–1162) | **58.5 / 68** | 1229.5 → 73.5 |
| `TT_SUP_VERIFY_LEDGER` in flight | not run | 54.5 / 72 | 222.0 → 79.0 |

- **Thread priorities on C, AFTER**, taken at startup and in 5 samples under the flood:
  ```
  221364244   1 data/telltale/tt_super   30f RECEIVE
  221364244   2 data/telltale/tt_super   10o RECEIVE
  221675537   1 data/telltale/locd       10f RECEIVE    (locd dispatch thread under the flood)
  ```
  The startup log reads `tt_super: ready pid=221364244 supervisor=FIFO 30 (restarts only), web=sender priority, death pulses on`. BEFORE (`74da580`) had one thread, `30f`.
- **SOS on C, AFTER, n = 20** (µs):
  ```
  idle        latency_us median=39.5 max=104   e2e median=147.5  max=316
  http_flood  latency_us median=42.0 max=84    e2e median=173.0  max=2025
  ```
  Under that flood the threads read `30f RECEIVE` and `10o RECEIVE`. The other rows match `SOS_LOAD_RESULTS.md` in shape: loaded and saturated about 49 ms e2e (the cross-vCPU emulator tail); FIFO-37 burst about 1.09 s, as designed.

## Verdict: **PASS WITH ACTIONS**

**C5 meets the requirement, and I reproduced the headline claim on an independent target:** a web request in flight no longer delays a guardian restart. On C it took **1149.5 ms before and 58.5 ms after**, about 20× faster. The team's 1229.5 → 73.5 ms on B is consistent with that.

- **The design is QNX-native and correct:**
  - a private, unnamed channel for the FIFO-30 supervisor, woken by secure `PROCMGR_EVENT_PROCESS_DEATH` pulses;
  - an ordinary named channel served by an explicit SCHED_OTHER-10 thread, so message-driven priority inheritance runs web work at the sender's priority;
  - a `PTHREAD_PRIO_INHERIT` mutex.

**Nothing blocks the merge.** Four MINOR actions remain:
- C5-01: `fork()` from a multithreaded process;
- C5-02: an unlocked events-log race with the in-place rotation;
- C5-03: unchecked `pthread_*` and signal-set calls;
- C5-04: an SOS flood row that cannot show C5's effect.

## Requirement checklist

| Requirement | Result | Evidence |
|---|---|---|
| A FIFO-30 thread that only restarts; deaths as pulses | **MET** | `:762-763` `int sup_chid = ChannelCreate(0); int sup_coid = ... ConnectAttach(0, 0, sup_chid, _NTO_SIDE_CHANNEL, 0);`, `:711-718` `SIGEV_PULSE_INIT(&ev, coid, TT_SUP_PRIO, TT_PULSE_DEATH, 0); SIGEV_MAKE_UPDATEABLE(&ev); if (MsgRegisterEvent(&ev, SYSMGR_COID) == -1)` … `procmgr_event_notify(PROCMGR_EVENT_PROCESS_DEATH, &ev)`. The loop only waits in `MsgReceivePulse(sup_chid, &pulse, sizeof pulse, NULL)` (`:836`). The old `MsgReceive(control->chid, …)` and the `handle_super_msg` call were removed from it. On C it reads `30f RECEIVE` |
| Web actions on a second channel at the sender's priority, not fixed priority | **MET** | `:769` `name_attach_t *web = name_attach(NULL, TT_SUPER_NAME, 0);` (flags 0; the old `tt_fixed_channel(TT_SUPER_NAME)` is gone). The `crashd` channel stays fixed-priority (`crashd.c:42` `tt_fixed_channel(TT_CRASH_NAME)`), so a crash triggered by the web thread still runs at `crashd`'s priority |
| No self-raise above `locd` | **MET** | `:681-688` `struct sched_param low = {.sched_priority = TT_OTHER_PRIO};` … `pthread_attr_setinheritsched(&attr, PTHREAD_EXPLICIT_SCHED)` … `pthread_attr_setschedpolicy(&attr, SCHED_OTHER)`. On C it reads `10o` at idle and under the flood |
| SOS preempts under an HTTP flood | **MET, but not discriminating** (C5-04) | `http_flood latency_us median=42.0`, e2e median 173 µs |
| Every QNX call error-checked | **Mostly**; see C5-03 | The new IPC calls are checked (`ChannelCreate`/`ConnectAttach` `:764`, `MsgRegisterEvent` `:713`, `procmgr_event_notify` `:717`, `name_attach` `:770`, `pthread_create` status `:698`/`:782`, `TimerTimeout` `:828`, `MsgReceivePulse` `:836`, `MsgReceive` `:663`). The mutex and signal-set calls are not |
| A lock for shared state | **MET**, with one gap (C5-02) | `sup_lock` guards `children[]`, `guardian_restarts`, `last_restart_ms`, `cloud_noncompliant` and `planned_guardian_reset`. It is released before every blocking web operation: `TT_SUP_CRASH` (`:553-562`, no lock), `run_ledger_verify` (`:591`, `:631`), and the `reset demo` write to `TT_CONTROL` (`:620-621`, lock released at `:613`, retaken at `:626`). `events_fd` is not covered |

## Findings

**C5-01 · MINOR · `fork()` in a process that now has two threads, and the child runs code that is not async-signal-safe before `execv`**
- **File:** `tt_super.c:285` `pid_t pid = fork();` (in `spawn_child`, called from the supervisor loop at `:810` while the web thread exists). The child path `exec_child` calls `snprintf` (`:234`, `:238`), `procmgr_ability` (`:192`), `perror`/`fprintf`/`dprintf` on its error paths (`:186`, `:195`, `:226`), then `execv` (`:246`).
- **Why it matters:** POSIX allows only async-signal-safe calls between `fork` and `exec` in a multithreaded process. If the web thread holds a libc-internal lock (stdio during `fprintf(stderr, …)` at `:582`, or the allocator inside `name_open` at `:554`) at the instant of the fork, the child can block forever before `execv`. A `locd` that never execs means no guardian and no SOS location source, and `tt_super` sees a live pid that never reports ready. The probability is low, and I saw no hang in 40 restarts on C. I did **not verify** QNX 8.0's documented `fork()` rules for multithreaded processes.
- **Correction (pick one):**
  - (a) Compute `path`, `descriptor` and `args` **before** `fork()`, and keep the child to raw syscalls (`sigprocmask`, `sched_setscheduler`, `procmgr_ability`, `setgid`/`setuid`, `dup2`, `execv`), writing errors with `write(err_log_fd, …)`.
  - (b) Use QNX `posix_spawn()` with spawn attributes for the signal mask, scheduling and fd actions. This is the more QNX-native path, but check that a uid/gid change is possible.
- **Owner:** Core.

**C5-02 · MINOR · The web thread writes the events log without `sup_lock`, racing the in-place rotation, so an event can be lost**
- **File:** the web-thread writers `tt_event(events_fd, …)` at `:585` (HTTP refusal), `:482`/`:485` (`ledger_verify`), `:601` (tamper) and `:509` (refusal). Rotation runs on the supervisor, under the lock (`:798` `maybe_rotate_events();`), and copies the file (`:128-145`) before `if (ftruncate(events_fd, 0) == -1)` (`:151`).
- **Evidence:** a line appended between the copy and the `ftruncate` is in neither file. Before C5, `tt_super`'s own writes were serialized with the rotation because it had one thread. Other producers (`locd`, `obd_gw`, `ble_sim`, `tt_detect`) already had this race, so the class predates C5, but C5 adds it inside `tt_super`. It affects `ledger_verify` events, which the dashboard shows.
- **Correction:** take `sup_lock` around the four web-thread `tt_event` calls (each is one `write`), or rotate by renaming plus a producer reopen. At minimum, record the residual for the other producers in HANDOFF.
- **Owner:** Core.

**C5-03 · MINOR · Some QNX/POSIX calls are unchecked; the Kilo claim "No unchecked calls" is wrong**
- **File:**
  - `(void)pthread_mutex_lock(&sup_lock);` at `:539`, `:565`, `:573`, `:608`, `:626`, `:797`, plus the matching unlocks;
  - `(void)sigemptyset(&block); (void)sigaddset(&block, SIGCHLD); …` (in `start_web_thread`);
  - `(void)pthread_sigmask(SIG_SETMASK, &old, NULL);`, `(void)pthread_attr_destroy(&attr);`, `(void)pthread_mutexattr_destroy(&mattr);`.
- **Evidence:** the brief requires every QNX call to be error-checked. A non-robust, correctly initialized mutex cannot realistically fail, so the risk is negligible, but the claim must be accurate.
- **Correction:** either check them (a tiny `lock()`/`unlock()` wrapper that `abort()`s on error), or state the exception in HANDOFF ("mutex lock/unlock and sigset calls are not checked: they cannot fail on an initialized default mutex").
- **Owner:** Core.

**C5-04 · MINOR (evidence) · The SOS HTTP-flood row shows SOS is unaffected, but it cannot show C5's benefit**
- **File:** `run_sos_load.sh` `start_http_flood` (loops at `on -p 10r`); `C5_RESULTS.md` (an AFTER row only).
- **Evidence:** the flood work runs at priority 10, or 30 for `tt_super` before C5. The SOS crash path runs at FIFO 40, so the row would look the same before C5. There is no BEFORE row. C5's real effect is that web work stops running above `locd` (25): the restart rows and the `10o` thread state show that, not the SOS row.
- **Correction:** in `C5_RESULTS.md` and the README, word the SOS row as "SOS unaffected by an HTTP flood (emulated)", not as proof of C5. Cite the restart table plus `30f RECEIVE`/`10o` as the C5 evidence. Optional: a BEFORE SOS flood row from `74da580` for symmetry.
- **Owner:** Core / Docs.

**C5-05 · INFO · Death pulses are system-wide**
- **Evidence:** `PROCMGR_EVENT_PROCESS_DEATH` wakes the FIFO-30 supervisor for **every** process death in the system, including each `curl` in the test floods. Each wake takes `sup_lock` and runs `maybe_rotate_events()` (a copy of up to `TT_EVENT_MAX_BYTES` at FIFO 30), then `waitpid(WNOHANG)`. The work is bounded and was already on this thread before C5. HTTP requests do not create processes in production, so this is not network-triggered.
- **Suggestion:** a one-line HANDOFF note.

**C5-06 · INFO · `web_loop` keeps going on persistent `MsgReceive` errors**
- **Evidence:** `:663-667`: `if (rcvid == -1) { if (errno == EINTR) continue; perror("MsgReceive on web channel"); continue; }`. A persistent error (for example `EBADF`) would spin at priority 10, logging each time. It cannot starve `locd` or SOS.
- **Suggestion:** exit the thread, or back off, after N consecutive errors.

## Ruling on Kilo's C5-r1 findings

| Kilo # | Ruling | My evidence |
|---|---|---|
| 1 Restart thread isolated (1229.5 → 73.5 ms) | **CONFIRMED** | On C: 1149.5 → 58.5 ms median with `TT_SUP_CRASH` in flight (table above) |
| 2 Sender-priority web channel, thread at 10 | **CONFIRMED**; line numbers wrong | `name_attach(NULL, TT_SUPER_NAME, 0)` is at `:769`, not `:763`; `ChannelCreate(0)` is at `:762`, not `:750`. On C: `10o RECEIVE` at idle and under the flood |
| 3 "Every QNX call error-checked … No unchecked calls" | **REJECTED as stated** → C5-03 | `(void)pthread_mutex_lock`/`unlock`, `sigemptyset`/`sigaddset`, `pthread_sigmask` restore, `*_destroy` |
| 4 Shared state protected; lock never held across blocking web operations | **CONFIRMED for `children[]` and the counters**; incomplete | It missed the unlocked `events_fd` writes racing the rotation (C5-02) and `fork()` under two threads (C5-01) |
| 5 SOS preempts under an HTTP flood (39 µs) | **CONFIRMED numerically** (42.0 µs on C); **not discriminating** → C5-04 | — |
| 6 HANDOFF citations at lines 474–484, "all resolve" | **Citations exist, at the wrong lines**; resolution **not verified** by me | They are at `HANDOFF.md:458-463` at `e0efb4d` (six URLs). I did not fetch them |
| 7 The death-pulse pattern | **CONFIRMED** (`SIGEV_MAKE_UPDATEABLE` + `MsgRegisterEvent(…, SYSMGR_COID)` + `procmgr_event_notify`); see C5-05 | — |

Kilo's review is directionally right but shallow. Its line references are approximate (again), and it did not probe concurrency between the two threads.

## Scorecard impact

- **Technological implementation: +0.5.** It removes the G1-02 priority-inversion risk (web work above `locd`), and the restart-under-load numbers are now clean.
- **QNX bonus: +0.5.** Process-death pulses through secure events, a private channel, message-driven priority inheritance on an ordinary channel versus a fixed-priority one, and a PI mutex make a strong "Best Use of QNX" story. It is visible on the X-ray as `30f RECEIVE` / `10o`.

## Top actions (impact ÷ effort)

| # | Action | Effort |
|---|---|---|
| 1 | C5-02: lock around the web-thread `tt_event` calls | 10 min |
| 2 | C5-01: precompute before `fork()`, async-signal-safe child path (or `posix_spawn`) | 30–45 min |
| 3 | C5-04: reword the SOS row; cite the restart table as the C5 evidence | 10 min |
| 4 | C5-03: check or document the mutex/sigset exceptions | 10 min |
| 5 | C5-05/06: HANDOFF notes, error backoff in `web_loop` | 10 min |

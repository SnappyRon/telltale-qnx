# SOS under attack: crash → SOS timing under load (QNX target B, Dec 5)

All numbers are **EMULATED: QEMU aarch64le TCG, 2 vCPU, A/B comparison only.** They are not real-hardware latencies.

- **Driver:** `test/run_sos_load.sh 20`, run as `on -p 39f`. FIFO 39 sits above every load generator and below the FIFO-40 crash path, and the driver sleeps while each crash is in flight.
- **Measures:**
  - `latency_us`: crashd's `ClockCycles()` stamp → locd's in-memory release (the FIFO-40 crash thread).
  - `e2e_latency_us`: the same stamp → **the SOS client holding coordinates**, stamped by the client the moment it wakes.

## Claim (defensible, from the final run below)

> **Measured on QEMU (TCG software emulation, 2 virtual CPUs), not on vehicle hardware. Timings are emulated, for A/B comparison only; real-hardware latencies are not measured here.**
>
> With the CPU loaded or saturated **below priority 35** (a noncompliant cloud flooding `/dev/location`, a full ledger-verify loop and OBD/BLE readers at 10, plus one or two busy-loop hogs at FIFO 34), **the SOS client had the crash coordinates within 62.1 ms on the emulator (max of 40 crashes; median 5.8 ms when both vCPUs are saturated). The ~60 ms tail is the emulator's cross-vCPU wake-up (see below).** The FIFO-40 release itself stayed ≤ 103 µs in every condition.
>
> A thread **above** the SOS client (two FIFO-37 hogs) delays it until the hog yields (~1.04 s median here). That is the guarantee ending where QNX priorities say it must.

## Results

| Condition (20 crashes each) | `latency_us` min / median / p95 / max | `e2e_latency_us` min / median / p95 / max |
|---|---|---|
| **Before** (`bea0880`), idle | 36 / 43.5 / 142 / 252 | 334 / 452.5 / 2 193 / 3 210 |
| **Before**, loaded (1 × FIFO-34 hog + load) | 44 / 53.5 / 66 / 124 | 37 018 / 94 249 / 123 267 / 183 190 |
| **Before**, saturated (2 × FIFO-34 hogs) | aborted: no e2e within 10 s | aborted |
| **After**, idle | 34 / 36.0 / 62 / 103 | **128 / 140.0 / 211 / 214** |
| **After**, loaded (1 × FIFO-34 hog, continuous + load) | 38 / 44.0 / 49 / 86 | **938 / 57 224.5 / 59 014 / 60 061** |
| **After**, saturated (2 × FIFO-34 hogs, 3 s bursts + load) | 42 / 47.5 / 58 / 62 | **1 032 / 5 767.5 / 60 897 / 62 067** |
| **After**, above SOS (2 × FIFO-37 hogs, 2 s bursts) | 38 / 44.5 / 64 / 74 | 833 414 / 1 039 495.5 / 1 088 450 / 1 090 471 |

**Harness note:** the "before" saturated run used continuous hogs. For "after" it uses 3 s bursts. The e2e *value* is stamped by the client at wake-up, but its event is written by locd through the filesystem, whose devb-virtio workers run at a **fixed priority of 21** (see the `pidin` evidence below). With continuous hogs above 21 the event only appears when they stop, so bursts let the harness collect the event without changing what is measured.

## Root causes (with evidence) and fixes

1. **locd re-woke the SOS client on every GNSS fix with an already-delivered crash.**
   - **Code path:** `receive_fix()` → `wake_sos_waiters()` while the 60 s release is active.
   - **Evidence:** after one crash, `sos` disclosure events appeared once a second (`ts_ms` …453951, …454956, …455970, …), all for the same crash.
   - **Effect:** each re-wake forced the client to re-arm through locd's **single** dispatch thread. When a crash arrived during that window, the client was not parked, and was answered later on the immediate path, which fsyncs a receipt *before* replying.
   - **Fix** (`locd.c:wake_sos_waiters`): skip a waiter already served this crash. This also removes duplicate disclosure events.
2. **The SOS client's re-arm and report shared locd's dispatch thread with every other client.**
   - That thread blocks in filesystem I/O: ledger fsyncs for the cloud flood's refusals and receipts. The filesystem's workers run at a fixed priority of 21. Snapshot under two FIFO-34 hogs: `devb-virtio … 21r READY`, starved.
   - QNX "server boost" (sys_arch: [Server boost](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Server_boost.html)) raises a busy server thread to the sender's priority. But the docs call this a known limitation ("Priority inversion can still happen"), and it does not help a thread waiting on another server. The same page recommends that "the server should always have at least one RECEIVE-blocked thread."
   - **Fix:** the client now parks with a `TT_MSG_SOS_WAIT` message on locd's **FIFO-40 crash channel** (kernel-verified uid 240). That thread never touches the filesystem:
     - `locd.c:sos_wait()` / `sos_unblock()`;
     - the crash latch, the crash event and the log line moved from the crash thread to the dispatch thread (`on_crash_note_pulse`);
     - the client reports e2e from a separate reporter thread (`clients.c:sos_reporter`), so re-arming never waits on that report.
3. **CPU-0 pinning of the SOS client.**
   - With the pin, the client (35) waited behind locd's FIFO-40 crash thread, which keeps running on CPU 0 after it replies.
   - [ClockCycles()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clockcycles.html): the counter is synchronized across CPUs, so "you don't have to call ThreadCtl(_NTO_TCTL_RUNMASK…)".
   - **Fix:** the client is unpinned. The release side (crashd, the crash thread) keeps its pin; it is harmless.
4. **Found along the way:** `ttctl verify` and `tt_super`'s `run_ledger_verify` read `ledger.count` *after* verifying the log. A receipt appended in between made a healthy live ledger report "tampered", which meant a false **TAMPER DETECTED** in the dashboard.
   - **Fix:** read the count before taking the snapshot.
5. **Harness:** `stop_load` left an orphaned `tt_client cloud --noncompliant 200`, which kept the ssh session open. It now kills those by their unique argv and redirects loader output to `/dev/null`.

## Why "loaded" (~57 ms) is slower than "saturated" (~5.8 ms): cross-vCPU wake-up

**Answer (Captain's question, time-boxed):** it is not load as such, not continuous vs burst, not a tick or timeslice effect, and not the reporter thread. The reporter thread is off the measured path: the client stamps e2e before it hands off. The cost comes from **where the FIFO-34 hog runs relative to the waker**.

**Probe:** `on -p 39f sh /tmp/sos_probe.sh`, target B, 5 crashes per variant, no background load, all in µs, emulated:
```text
baseline (no hog) e2e_us: 171 196 135 
V1 1 hog continuous unpinned e2e_us: 2814 58844 295 1169 61440
V2 1 hog continuous on CPU0 (crash thread's CPU) e2e_us: 218 203 186 159 142
V3 1 hog continuous on CPU1 e2e_us: 65437 60576 60458 63170 61133
V4 1 hog fresh 3 s burst each crash e2e_us: 65178 64908 846 8410 2814
V5 1 hog fresh 3 s burst on CPU1 e2e_us: 30047 65760 67650 65222 65026
```

- **Hog on CPU 0**, the CPU where `crashd` and locd's crash thread are pinned: the woken SOS client (FIFO 35) preempts it locally, **~0.2 ms**.
- **Hog on CPU 1:** QNX places the woken client there, so the wake needs a cross-CPU preemption, and it takes **60–65 ms every time**.
- **Unpinned or burst hogs** land on either CPU, which gives the mix seen in "loaded" (mostly CPU 1) and "saturated" (two hogs, so one is always on CPU 0 and the client can preempt it locally).

On real hardware a cross-CPU preemption is a microsecond-scale IPI, so this ~60 ms is **the emulator's vCPU scheduling** (QEMU 11.1.4, `-accel tcg -smp 2`).
- **Not verified:** whether TCG is running in round-robin rather than multi-threaded mode here. The host shows 8 QEMU threads, which is inconclusive.
- **Not a defect in our code**, so per the Captain's ruling, no change.
- **Options:**
  1. Run target B with `-accel tcg,thread=multi` and re-measure.
  2. Pin the SOS client to CPU 0 again. Waker and wakee would then share a CPU, which is now harmless because the crash thread no longer does file I/O.
- **Either way, the defensible claim stays:** ≤ 62.1 ms emulated, worst case, below priority 35.

## Open (not explained yet)

**The loaded/saturated tail of ≈ 45–62 ms.** Now explained by the cross-vCPU section above; this entry is kept for history.
- The minimum is ~1 ms, so the parked fast path works.
- Most "loaded" samples sit in a tight 55–60 ms band. That points to something periodic: a holder of `fix_lock`/`sos_lock`, scheduling of the FIFO-35 client against the FIFO-34 hog, or the emulator.
- **Next step:** stamp `ClockCycles()` in `wake_sos_waiters()` right before `MsgReply`, to split "in locd" from "in the client".

## Final run (real output)
```text
### git bea0880 + working-tree SOS fixes (clients.c, locd.c, sos_msg.h, ttctl.c, tt_super.c, run_sos_load.sh); target B; 2026-12-05T08:15:27Z
Telltale SOS-under-attack timing (EMULATED: QEMU aarch64le TCG, 2 vCPU; A/B comparison only)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
driver:  39f ; trials per condition: 20
crash-path threads (pid tid name prio state):
195645462   1 data/telltale/crashd                                                              40f RECEIVE       
195645463   1 data/telltale/tt_client                                                           10o NANOSLEEP     
195645465   1 data/telltale/tt_client                                                           10o NANOSLEEP     
195645466   1 data/telltale/tt_client                                                           10o NANOSLEEP     
195645468   1 data/telltale/tt_client                                                           35f REPLY         
195645468   2 data/telltale/tt_client                                                           35f CONDVAR       
228753441   1 data/telltale/locd                                                                39f RECEIVE       
228753441   2 data/telltale/locd                                                                40f RECEIVE       
195645462 data/telltale/crashd                                                                    260 
195645463 data/telltale/tt_client                                                                 210 
195645465 data/telltale/tt_client                                                                 220 
195645466 data/telltale/tt_client                                                                 230 
195645468 data/telltale/tt_client                                                                 240 
228753441 data/telltale/locd                                                                        0 
===== IDLE =====
idle                   latency_us     n=20 min=34 median=36.0 p95=62 max=103
idle                   e2e_latency_us n=20 min=128 median=140.0 p95=211 max=214
===== LOADED (cloud flood + ledger verify loop + OBD/BLE readers at 10, one CPU hog at FIFO 34) =====
   36870 proc/boot/ksh                                                                     10r REPLY         
195645463 data/telltale/tt_client                                                           10o READY         
195645465 data/telltale/tt_client                                                           10o READY         
195645466 data/telltale/tt_client                                                           10o READY         
195645468 data/telltale/tt_client                                                           35f REPLY         
195645468 data/telltale/tt_client                                                           35f CONDVAR       
229531667 bin/sh                                                                            10r SIGSUSPEND    
229543960 proc/boot/sh                                                                      39f SIGSUSPEND    
232149019 proc/boot/sh                                                                      10r SIGSUSPEND    
232149022 proc/boot/sh                                                                      10r SIGSUSPEND    
232149028 proc/boot/sh                                                                      10r READY         
232149029 proc/boot/sh                                                                      34f RUNNING       
232198184 data/telltale/tt_client                                                           10r NANOSLEEP     
232529962 data/telltale/ttctl                                                               10r READY         
loaded_hog34x1         latency_us     n=20 min=38 median=44.0 p95=49 max=86
loaded_hog34x1         e2e_latency_us n=20 min=938 median=57224.5 p95=59014 max=60061
===== SATURATED below 35 (background load + two FIFO-34 hogs, 3 s bursts: both vCPUs busy; crash 0.5 s in) =====
saturated_hog34x2      latency_us     n=20 min=42 median=47.5 p95=58 max=62
saturated_hog34x2      e2e_latency_us n=20 min=1032 median=5767.5 p95=60897 max=62067
===== ABOVE THE SOS CLIENT (two FIFO-37 hogs, 2 s bursts; crash 0.5 s in) =====
burst_hog37x2          latency_us     n=20 min=38 median=44.5 p95=64 max=74
burst_hog37x2          e2e_latency_us n=20 min=833414 median=1039495.5 p95=1088450 max=1090471
===== SUMMARY (emulated, QEMU TCG, A/B only) =====
idle                   latency_us     n=20 min=34 median=36.0 p95=62 max=103
idle                   e2e_latency_us n=20 min=128 median=140.0 p95=211 max=214
loaded_hog34x1         latency_us     n=20 min=38 median=44.0 p95=49 max=86
loaded_hog34x1         e2e_latency_us n=20 min=938 median=57224.5 p95=59014 max=60061
saturated_hog34x2      latency_us     n=20 min=42 median=47.5 p95=58 max=62
saturated_hog34x2      e2e_latency_us n=20 min=1032 median=5767.5 p95=60897 max=62067
burst_hog37x2          latency_us     n=20 min=38 median=44.5 p95=64 max=74
burst_hog37x2          e2e_latency_us n=20 min=833414 median=1039495.5 p95=1088450 max=1090471
SOS load study complete.
### exit=0
```

## Regressions on the same binaries
```text
### git bea0880 + working-tree SOS fixes (clients.c, locd.c, sos_msg.h, ttctl.c, tt_super.c, run_sos_load.sh); target B; 2026-12-05T08:12:29Z
PASS 1: request seq=2043 held; mode stays unfollow; signed driver|mode-request|sharing; held event
PASS 2: uids 0/200/220 refused with EACCES; 5 refusal events; 1 signed confirm-refused (bounded)
PASS 3: request seq=2043 committed by uid 205; signed in-car|mode-confirm + driver|mode|sharing; committed event
PASS 4: sharing->unfollow and sharing->discreet applied at once, no hold; unfollow window starts at seq 2056
PASS 5: request seq=2057 expired after 15012 ms by kernel timer pulse; signed; mode stays unfollow
PASS 6: cancel (uid 200), supersede and tighten each end the hold with a signed mode-cancel
PASS 7: proof stable across held/cancelled/expired/voided requests and SIGKILL restarts
PASS 8: reset signed (driver|demo-reset) and held; commits only on uid 205; unsigned state write rejected
PASS 9
PASS 1: proof line accurate (since_seq=2091, refused=10, cloud_disclosures=0, verified=1)
PASS 2: live ledger verified; 1-byte data-edit tamper detected at entry 2086
PASS 3: 1,000 refusals coalesced into 2 signed ledger line(s)
10 blocked SOS unblock+disconnect cycles completed cleanly (SOS_WAITERS_MAX=8).
PASS 4: SOS blocks in REPLY, unblock/disconnect leaks 0 slots, survives slay locd
PASS 5: 20 SOS wake-up trials recorded (emulated)
PASS A1
PASS A2
PASS A3
PASS A4
PASS A5
PASS A6
PASS A6 growth policy
M1 target checks complete.
PASS 1: metadata stat clean; obd_gw(0/FIFO), obd_sim(270,271/OTHER), ble_sim(280/OTHER) active
PASS 2: scanner known, dongle flagged, spoofed role & non-driver control refused
PASS 3: block/refuse/log/unblock flow verified
PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected
M2 Parts C+D device checks complete.
T-CORE-3 acceptance suite complete.
C1 acceptance suite complete.
### exit=0
F1 PASS: root & uid 200 ls -l /dev/location* clean (0 false refusals); uid 300 open refused.
F3 PASS: held handle downgraded exact -> city with 0 revoked refusals.
F4 + A-m1 PASS: 0 non-root children (uids 200..280) hold super.log.
PASS B1
R3 PASS: Last-Event-ID anchor=18423 replayed from id=18424.
PASS B2
C1 + D6 PASS: loosening held pending, uids 200/220/300 refused confirm, uid 205 committed.
C2 PASS: reset_demo transitioned via locd with signed receipt.
G0-04 / B-1 PASS: all 7 cross-origin / headerless / spoofed-Host POSTs rejected with 403.
C8 PASS: /api/state responded in 0.019135s (< 0.100s) during concurrent kill_guardian.
B4.6 PASS: 20/20 concurrent SSE clients received live event; 0 FDs leaked (10 -> 10).
PASS B4
B5 PASS: 10 non-driver UIDs (30 privileged IPC calls) 100% refused and logged (30 refusal events).
B6 + C4 PASS: direct /dev/obd block/unblock enforced on uid 271 while scanner uid 270 unaffected.
M2 + G1 target checks complete.
### exit=0
```

## Before: the earlier baseline (bea0880 era code, older harness)
```text
### git: 51403d4; target B ssh 2223; 2026-12-04T21:07:42Z
Telltale SOS-under-attack timing (EMULATED: QEMU aarch64le TCG, 2 vCPU; A/B comparison only)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
driver:  39f ; trials per condition: 20
crash-path threads (pid tid name prio state):
41971729   1 data/telltale/locd                                                                39f RECEIVE       
41971729   2 data/telltale/locd                                                                40f RECEIVE       
41971734   1 data/telltale/crashd                                                              40f RECEIVE       
41971735   1 data/telltale/tt_client                                                           10o NANOSLEEP     
41971737   1 data/telltale/tt_client                                                           10o NANOSLEEP     
41971738   1 data/telltale/tt_client                                                           10o NANOSLEEP     
41971739   1 data/telltale/tt_client                                                           35f REPLY         
41971729 data/telltale/locd                                                                        0 
41971734 data/telltale/crashd                                                                    260 
41971735 data/telltale/tt_client                                                                 210 
41971737 data/telltale/tt_client                                                                 220 
41971738 data/telltale/tt_client                                                                 230 
41971739 data/telltale/tt_client                                                                 240 
===== IDLE =====
idle                   latency_us     n=20 min=36 median=43.5 p95=142 max=252
idle                   e2e_latency_us n=20 min=334 median=452.5 p95=2193 max=3210
===== LOADED (cloud flood + ledger verify loop + OBD/BLE readers at 10, one CPU hog at FIFO 34) =====
   36870 proc/boot/ksh                                                                     10r REPLY         
41971735 data/telltale/tt_client                                                           10o NANOSLEEP     
41971737 data/telltale/tt_client                                                           10o NANOSLEEP     
41971738 data/telltale/tt_client                                                           10o NANOSLEEP     
41971739 data/telltale/tt_client                                                           35f REPLY         
42106904 bin/sh                                                                            10r SIGSUSPEND    
42119197 proc/boot/sh                                                                      39f SIGSUSPEND    
44724256 proc/boot/sh                                                                      10r SIGSUSPEND    
44724259 proc/boot/sh                                                                      10r SIGSUSPEND    
44724260 proc/boot/sh                                                                      10r SIGSUSPEND    
44724261 proc/boot/sh                                                                      34f RUNNING       
44773416 data/telltale/tt_client                                                           10r NANOSLEEP     
45101094 proc/boot/sh                                                                      10r REPLY         
45101097 data/telltale/ttctl                                                               10r REPLY         
loaded_hog34x1         latency_us     n=20 min=44 median=53.5 p95=66 max=124
loaded_hog34x1         e2e_latency_us n=20 min=37018 median=94249.0 p95=123267 max=183190
===== SATURATED below 35 (background load + two FIFO-34 hogs: both vCPUs busy) =====
FAIL: deadline waiting for got
Killed 
### exit=137
```

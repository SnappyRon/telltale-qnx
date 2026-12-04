# SOS under attack: PARTIAL, paused for the G1 integration (Dec 5)

**Status:** incomplete. This is a baseline run of the unmodified code (`7276743`) on target B, driven by `run_sos_load.sh 20` at FIFO 39. All timings are **emulated (QEMU aarch64le TCG, 2 vCPU; A/B only)**.

**Observed so far (real output below):**
- **IDLE:** see the output.
- **LOADED** (cloud flood + ledger verify loop + OBD/BLE readers at 10, plus one FIFO-34 CPU hog):
  - `latency_us` (pulse → in-memory release) barely moves: median 53.5, max 124.
  - **`e2e_latency_us` explodes:** median 94 249 µs, max 183 190 µs.
  - The FIFO-40 release keeps its guarantee. The SOS *client* path does not.
- **SATURATED** (two FIFO-34 hogs): no SOS e2e event arrived within the script's 10 s deadline, and the run aborted. The run also left its driver shell waiting and an orphaned noncompliant cloud client, which I killed by hand. Hardening `stop_load` is a TODO.

**Hypotheses to test when resumed** (not yet verified, so no conclusion):
1. Something on the SOS client's path below 35 runs between the wake-up and the e2e stamp (see `clients.c:run_sos()`), or the wake-up is not delivered by the FIFO-40 thread in this state.
2. The SOS client, `crashd` and the crash thread are all pinned to CPU 0. The ClockCycles docs say the pin is not needed.

**Next:** read `run_sos()`, run with the SOS client unpinned, and fix `stop_load`.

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

# G1-02 / C5-lite results (IN PROGRESS: paused for the T-AI-1 merge prep)

All numbers are **emulated** (QEMU TCG, 2 vCPU, target B, guarded); A/B comparison only.

**Change** (`tt_super.c`, branch `tt/c5`):
- Web actions move to their own thread on the named channel `telltale_super`. It is created **without** `_NTO_CHF_FIXED_PRIORITY`, so it runs at the **sender's** priority by message-driven inheritance.
- The FIFO-30 main thread only supervises. It waits on a private channel for `PROCMGR_EVENT_PROCESS_DEATH` pulses (startup line: "death pulses on").
- A priority-inheritance mutex guards child state and is never held across blocking web operations.

**Status:** the after-runs below are done. **Still to do:** regressions on `tt/c5` (`run_c1`, `run_m2`, `run_ai`, `run_g1_actions`, contract), the HANDOFF section with doc citations, then review.

## Guardian restart time, measured from outside (`tt_c5_probe`: SIGKILL locd → a new locd answers)

| Condition (10 restarts) | BEFORE: old single-thread `tt_super` (`74da580`), median / max ms | AFTER (`74c575d`), median / max ms |
|---|---|---|
| idle | 142.5 / 156 | **39.0 / 72** |
| HTTP flood (2 × verify, POST crash, state at OTHER 10) | 171.0 / 211 | **32.5 / 38** |
| `TT_SUP_CRASH` in flight at the death | **1 229.5 / 1 246** | **53.5 / 77** |
| `TT_SUP_VERIFY_LEDGER` in flight at the death | 222.0 / 283 | **70.0 / 78** |

## `tt_super` threads under the HTTP flood

- **BEFORE:** one thread, `30f`, RUNNING or READY while serving web work, which is above locd's 25.
- **AFTER:** tid 1 `30f RECEIVE` (supervisor, idle) and tid 2 `10o` (web, at the sender's priority).

## SOS under load, now with the HTTP-flood row (AFTER, `74c575d`; 20 crashes per row; µs)
```text
idle                   latency_us     n=20 min=33 median=36.0 p95=47 max=98
idle                   e2e_latency_us n=20 min=122 median=142.5 p95=232 max=394
loaded_hog34x1         latency_us     n=20 min=38 median=42.0 p95=48 max=56
loaded_hog34x1         e2e_latency_us n=20 min=1036 median=54107.0 p95=58610 max=62285
saturated_hog34x2      latency_us     n=20 min=40 median=48.5 p95=58 max=59
saturated_hog34x2      e2e_latency_us n=20 min=170 median=22333.0 p95=58623 max=61664
http_flood             latency_us     n=20 min=33 median=39.5 p95=51 max=52
http_flood             e2e_latency_us n=20 min=110 median=195.0 p95=1012 max=2870
burst_hog37x2          latency_us     n=20 min=38 median=44.5 p95=52 max=58
burst_hog37x2          e2e_latency_us n=20 min=971404 median=1054765.5 p95=1117057 max=1290358
```

## Raw output
```text
tt_super: ready pid=708780052 supervisor=FIFO 30 (restarts only), web=sender priority, death pulses on
708780052   1 data/telltale/tt_super                                                            30f RECEIVE       
708780052   2 data/telltale/tt_super                                                            10o RECEIVE       

--- AFTER run_c5 ---
### suite=run_c5 branch tt/c5 git 74c575d clean; target B (ssh 2223); 2026-12-05T10:59:13Z
Telltale G1-02 / C5-lite: guardian restart vs HTTP flood (EMULATED: QEMU TCG, A/B only)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
tt_super threads (pid tid name prio state):
708780052   1 data/telltale/tt_super                                                            30f RECEIVE       
708780052   2 data/telltale/tt_super                                                            10o RECEIVE       
===== IDLE =====
trial  1: restart_ms=31
trial  2: restart_ms=72
trial  3: restart_ms=36
trial  4: restart_ms=67
trial  5: restart_ms=29
trial  6: restart_ms=33
trial  7: restart_ms=32
trial  8: restart_ms=42
trial  9: restart_ms=66
trial 10: restart_ms=57
idle             restart_ms n=10 min=29 median=39.0 p95=72 max=72
===== HTTP FLOOD (2 x /api/ledger/verify, 1 x POST crash, 1 x /api/state loops at OTHER 10) =====
tt_super threads under the flood (pid tid name prio state), sampled 5 times:
      5 708780052   1 data/telltale/tt_super                                                            30f RECEIVE       
      1 708780052   2 data/telltale/tt_super                                                            10o READY         
      4 708780052   2 data/telltale/tt_super                                                            10o RECEIVE       
locd dispatch thread under the flood:
709103633   1 data/telltale/locd                                                                10f RECEIVE       
trial  1: restart_ms=29
trial  2: restart_ms=32
trial  3: restart_ms=32
trial  4: restart_ms=31
trial  5: restart_ms=32
trial  6: restart_ms=36
trial  7: restart_ms=33
trial  8: restart_ms=35
trial  9: restart_ms=38
trial 10: restart_ms=36
http_flood       restart_ms n=10 min=29 median=32.5 p95=38 max=38
===== WEB REQUEST IN FLIGHT AT THE DEATH: TT_SUP_CRASH (crashd retries while locd is gone) =====
trial  1: restart_ms=37
trial  2: restart_ms=57
trial  3: restart_ms=40
trial  4: restart_ms=73
trial  5: restart_ms=50
trial  6: restart_ms=77
trial  7: restart_ms=71
trial  8: restart_ms=38
trial  9: restart_ms=41
trial 10: restart_ms=61
crash_in_flight  restart_ms n=10 min=37 median=53.5 p95=77 max=77
===== WEB REQUEST IN FLIGHT AT THE DEATH: TT_SUP_VERIFY_LEDGER (full chain verify) =====
trial  1: restart_ms=40
trial  2: restart_ms=66
trial  3: restart_ms=71
trial  4: restart_ms=76
trial  5: restart_ms=69
trial  6: restart_ms=72
trial  7: restart_ms=47
trial  8: restart_ms=78
trial  9: restart_ms=75
trial 10: restart_ms=63
verify_in_flight restart_ms n=10 min=40 median=70.0 p95=78 max=78
===== SUMMARY (emulated, QEMU TCG, A/B only) =====
idle             restart_ms n=10 min=29 median=39.0 p95=72 max=72
http_flood       restart_ms n=10 min=29 median=32.5 p95=38 max=38
crash_in_flight  restart_ms n=10 min=37 median=53.5 p95=77 max=77
verify_in_flight restart_ms n=10 min=40 median=70.0 p95=78 max=78
C5 study complete.
### exit=0

--- BEFORE run_c5 (74da580) ---
### BEFORE C5: git 74da580 clean; target B; 2026-12-05T10:31:59Z
Telltale G1-02 / C5-lite: guardian restart vs HTTP flood (EMULATED: QEMU TCG, A/B only)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
tt_super threads (pid tid name prio state):
618102804   1 data/telltale/tt_super                                                            30f RECEIVE       
===== IDLE =====
trial  1: restart_ms=119
trial  2: restart_ms=144
trial  3: restart_ms=133
trial  4: restart_ms=137
trial  5: restart_ms=141
trial  6: restart_ms=152
trial  7: restart_ms=150
trial  8: restart_ms=139
trial  9: restart_ms=156
trial 10: restart_ms=145
idle             restart_ms n=10 min=119 median=142.5 p95=156 max=156
===== HTTP FLOOD (2 x /api/ledger/verify, 1 x POST crash, 1 x /api/state loops at OTHER 10) =====
tt_super threads under the flood (pid tid name prio state), sampled 5 times:
      1 618102804   1 data/telltale/tt_super                                                            30f READY         
      1 618102804   1 data/telltale/tt_super                                                            30f RECEIVE       
      3 618102804   1 data/telltale/tt_super                                                            30f RUNNING       
locd dispatch thread under the flood:
618364945   1 data/telltale/locd                                                                10f RECEIVE       
trial  1: restart_ms=131
trial  2: restart_ms=186
trial  3: restart_ms=196
trial  4: restart_ms=128
trial  5: restart_ms=148
trial  6: restart_ms=211
trial  7: restart_ms=161
trial  8: restart_ms=181
trial  9: restart_ms=131
trial 10: restart_ms=188
http_flood       restart_ms n=10 min=128 median=171.0 p95=211 max=211
===== WEB REQUEST IN FLIGHT AT THE DEATH: TT_SUP_CRASH (crashd retries while locd is gone) =====
trial  1: (guardian became ready 7 ms after the 6 s gap)
trial  1: restart_ms=1216
trial  2: restart_ms=1246
trial  3: restart_ms=1241
trial  4: restart_ms=1234
trial  5: restart_ms=1219
trial  6: restart_ms=1223
trial  7: restart_ms=1232
trial  8: restart_ms=1240
trial  9: restart_ms=1224
trial 10: restart_ms=1227
crash_in_flight  restart_ms n=10 min=1216 median=1229.5 p95=1246 max=1246
===== WEB REQUEST IN FLIGHT AT THE DEATH: TT_SUP_VERIFY_LEDGER (full chain verify) =====
trial  1: restart_ms=199
trial  2: restart_ms=203
trial  3: restart_ms=227
trial  4: restart_ms=211
trial  5: restart_ms=223
trial  6: restart_ms=221
trial  7: restart_ms=221
trial  8: restart_ms=283
trial  9: restart_ms=275
trial 10: restart_ms=231
verify_in_flight restart_ms n=10 min=199 median=222.0 p95=283 max=283
===== SUMMARY (emulated, QEMU TCG, A/B only) =====
idle             restart_ms n=10 min=119 median=142.5 p95=156 max=156
http_flood       restart_ms n=10 min=128 median=171.0 p95=211 max=211
crash_in_flight  restart_ms n=10 min=1216 median=1229.5 p95=1246 max=1246
verify_in_flight restart_ms n=10 min=199 median=222.0 p95=283 max=283
C5 study complete.
### exit=0
```

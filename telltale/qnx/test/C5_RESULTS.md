# G1-02 / C5-lite results: web work below locd, FIFO 30 only supervises

All numbers are **emulated** (QEMU TCG, 2 vCPU, target B, guarded); A/B comparison only.

- **AFTER** = `tt/c5` `0978d18` (main merged in). Build: exit=0 **0 diagnostics** cmds=31 git=0978d18.
- **BEFORE** = the old single-thread `tt_super` at `74da580`, same harness.

## What changed (`tt_super.c`; design and doc citations in `HANDOFF.md` "G1-02 / C5-lite")

- uid-200 web actions are served on the named channel by **their own thread at the sender's priority** (no `_NTO_CHF_FIXED_PRIORITY`).
- The **FIFO-30 thread only supervises**, woken by `PROCMGR_EVENT_PROCESS_DEATH` pulses on a private channel.
- A `PTHREAD_PRIO_INHERIT` mutex guards child state and is never held across a blocking web operation.

Startup and threads on target (AFTER):
```text
tt_super: ready pid=953565204 supervisor=FIFO 30 (restarts only), web=sender priority, death pulses on
953565204   1 data/telltale/tt_super                                                            30f RECEIVE       
953565204   2 data/telltale/tt_super                                                            10o RECEIVE       
```

## Guardian restart: `tt_c5_probe` (SIGKILL locd → a new locd answers), 10 restarts each, median / max ms

| Condition | BEFORE `74da580` | AFTER `0978d18` |
|---|---|---|
| idle | 142.5 / 156
142.5 / 156 | **71.5 / 80
71.5 / 80** |
| HTTP flood (2 × verify, POST crash, state, at OTHER 10) | 171.0 / 211
171.0 / 211 | **38.0 / 45
38.0 / 45** |
| `TT_SUP_CRASH` in flight at the death | **1229.5 / 1246
1229.5 / 1246** | **73.5 / 80
73.5 / 80** |
| `TT_SUP_VERIFY_LEDGER` in flight at the death | 222.0 / 283
222.0 / 283 | **79.0 / 85
79.0 / 85** |

**`tt_super` threads under the HTTP flood:**
- **BEFORE:** one thread at `30f`, RUNNING or READY while serving web work, which is above locd's 25.
- **AFTER:** the supervisor sits at `30f RECEIVE`; the web thread runs at `10o` (the sender's priority).

## SOS under load, now with the HTTP-flood row (AFTER; 20 crashes per row; µs)
```text
idle                   latency_us     n=20 min=34 median=37.0 p95=60 max=111
idle                   e2e_latency_us n=20 min=120 median=140.5 p95=316 max=336
loaded_hog34x1         latency_us     n=20 min=37 median=44.5 p95=76 max=135
loaded_hog34x1         e2e_latency_us n=20 min=56630 median=58632.5 p95=65086 max=74394
saturated_hog34x2      latency_us     n=20 min=40 median=44.0 p95=56 max=85
saturated_hog34x2      e2e_latency_us n=20 min=873 median=4330.0 p95=66332 max=75726
http_flood             latency_us     n=20 min=36 median=39.0 p95=77 max=126
http_flood             e2e_latency_us n=20 min=114 median=238.5 p95=1027 max=3098
burst_hog37x2          latency_us     n=20 min=42 median=45.5 p95=64 max=86
burst_hog37x2          e2e_latency_us n=20 min=920076 median=1028893.5 p95=1090096 max=1102408
```
- **HTTP flood:** 5 API loops at `tt_httpd`'s priority (state, ledger, ledger/verify served by `tt_super`, history, facts). The FIFO-40 release stays at a 39 µs median, and SOS end-to-end is a 238.5 µs median (max 3.1 ms).
- **Loaded/saturated rows:** see `SOS_LOAD_RESULTS.md` for the cross-vCPU wake-up explanation of the ~60 ms tail. That is an emulator effect, unchanged by C5.

## Regressions on `0978d18`

| Suite | Exit |
|---|---|
| `run_c5.sh` | exit=0 |
| `run_sos_load.sh 20` | exit=0 |
| `run_g1_actions.sh` | exit=0 |
| `run_c1.sh` (C1 → CORE3 → M1 → M2 devices) | exit=0 |
| `run_m2.sh` | exit=0 |
| contract, live B (`CONTRACT_ALLOW_POST=1`) | exit=0 (Total: 21 passed, 0 failed) |
| `run_ai.sh` on the ledger left by the R2 run | exit=1: **ledger pollution, not C5** (see below) |
| `run_ai.sh` on a clean ledger, same commit | **exit=0** (A1–A6 PASS) |

**Why `run_ai` failed once:** the R2 suite (`tt/r2`) deliberately leaves a live overnight receipt and a next-day seeding on target B. `tt/c5` does not have the R2 fixes (session-scoped F1, `mixed`), so on that ledger its F1 read 97 receipts / 8 nights. That is the exact bug R2-03/R2-06 fix. On a clean ledger (archived first), the same commit passes. Once `tt/r2` and `tt/c5` both land on main, a single run covers both.

## Raw output
```text
--- AFTER run_c5 (0978d18) ---
### suite=run_c5 branch tt/c5 git 0978d18 clean; target B (ssh 2223); 2026-12-05T12:21:01Z
Telltale G1-02 / C5-lite: guardian restart vs HTTP flood (EMULATED: QEMU TCG, A/B only)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
tt_super threads (pid tid name prio state):
953565204   1 data/telltale/tt_super                                                            30f RECEIVE       
953565204   2 data/telltale/tt_super                                                            10o RECEIVE       
===== IDLE =====
trial  1: restart_ms=34
trial  2: restart_ms=80
trial  3: restart_ms=61
trial  4: restart_ms=74
trial  5: restart_ms=59
trial  6: restart_ms=70
trial  7: restart_ms=71
trial  8: restart_ms=74
trial  9: restart_ms=74
trial 10: restart_ms=72
idle             restart_ms n=10 min=34 median=71.5 p95=80 max=80
===== HTTP FLOOD (2 x /api/ledger/verify, 1 x POST crash, 1 x /api/state loops at OTHER 10) =====
tt_super threads under the flood (pid tid name prio state), sampled 5 times:
      5 953565204   1 data/telltale/tt_super                                                            30f RECEIVE       
      2 953565204   2 data/telltale/tt_super                                                            10o READY         
      3 953565204   2 data/telltale/tt_super                                                            10o RECEIVE       
locd dispatch thread under the flood:
953888785   1 data/telltale/locd                                                                10f RECEIVE       
trial  1: restart_ms=36
trial  2: restart_ms=38
trial  3: restart_ms=37
trial  4: restart_ms=35
trial  5: restart_ms=45
trial  6: restart_ms=38
trial  7: restart_ms=38
trial  8: restart_ms=41
trial  9: (guardian became ready 7 ms after the 6 s gap)
trial  9: restart_ms=41
trial 10: restart_ms=41
http_flood       restart_ms n=10 min=35 median=38.0 p95=45 max=45
===== WEB REQUEST IN FLIGHT AT THE DEATH: TT_SUP_CRASH (crashd retries while locd is gone) =====
trial  1: restart_ms=46
trial  2: restart_ms=53
trial  3: restart_ms=78
trial  4: restart_ms=77
trial  5: restart_ms=77
trial  6: restart_ms=66
trial  7: restart_ms=80
trial  8: restart_ms=74
trial  9: restart_ms=73
trial 10: restart_ms=58
crash_in_flight  restart_ms n=10 min=46 median=73.5 p95=80 max=80
===== WEB REQUEST IN FLIGHT AT THE DEATH: TT_SUP_VERIFY_LEDGER (full chain verify) =====
trial  1: restart_ms=45
trial  2: restart_ms=78
trial  3: restart_ms=72
trial  4: restart_ms=85
trial  5: restart_ms=85
trial  6: restart_ms=80
trial  7: restart_ms=78
trial  8: restart_ms=55
trial  9: restart_ms=82
trial 10: restart_ms=82
verify_in_flight restart_ms n=10 min=45 median=79.0 p95=85 max=85
===== SUMMARY (emulated, QEMU TCG, A/B only) =====
idle             restart_ms n=10 min=34 median=71.5 p95=80 max=80
http_flood       restart_ms n=10 min=35 median=38.0 p95=45 max=45
crash_in_flight  restart_ms n=10 min=46 median=73.5 p95=80 max=80
verify_in_flight restart_ms n=10 min=45 median=79.0 p95=85 max=85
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

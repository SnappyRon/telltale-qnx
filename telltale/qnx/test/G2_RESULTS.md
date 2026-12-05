# Gate G2: live end-to-end demo on real QNX, evidence on `main` `765d2a4`

- **Commit under test:** `765d2a4` (main: C5-lite + the R2/R2b allow-list referee + T-WEB-5 insights UI), on branch `tt/g2`. No product file was changed. This branch adds only the evidence harness `telltale/qnx/test/g2_scenes.mjs`, this file and the screenshots.
- **Target:** QNX 8.0 target **A** (QEMU TCG aarch64le, 2 vCPU, 1 GB; ssh 2222, http 9090).
  - Guard: no target env sourced (`env | grep -c ^QNX_` = 0), `tools/qemu/config.sh` → `QNX_SSH_PORT=2222` asserted before every deploy/test.
  - Safe lock `~/qnx-targets/qemu-aarch64le/LOCK`, owner `tt-qnx-principal-claude`, held from 01:16 AEDT until the end of the run.
- **Verdict:** every demo scene PASS (20/20) on live QNX with the dashboard. Suites: `run_m2`, `run_c1`, `run_c5`, `run_g1_actions`, contract live (21/21) and verify live all exit 0. **`run_ai` exit 1, the R3-06 time window (run at 01:32 AEDT), re-run pending.** Two MAJOR Web defects for the video (G2-D1 layout overlap, G2-D2 sticky tamper headline).
- **Raw output:** `G2_SCENES_TRANSCRIPT.jsonl` (the official scene run: every HTTP call, SSE event, console command and verdict, timestamped) and `G2_SUITES_TRANSCRIPT.txt` (suite headers, tails and exits).
- **All timings are emulated (QEMU TCG), A/B only.** Times are UTC with AEDT where it matters (AEDT = UTC+11).

## Build and deploy

| Step | Time (UTC) | Result |
|---|---|---|
| `tools/qnx-docker.sh 'make -C telltale/qnx clean all'` | 14:16 | exit=0, 33 qcc commands, **0 diagnostics** (`-Wall -Wextra -Werror`) |
| Archive the old runtime on the target (nothing deleted) | 14:16:48 | `/data/telltale-archive-g2-20261205T141648Z` holds copies of the old binaries, scripts and `web/`, plus the **moved** runtime state: `ledger.log`, `ledger.count`, `events.jsonl`, `events.1.jsonl`, `state`, `obd_blocked`, `super.log`, `super.state`, `detect.log`, `runtime/`. The `key` file stayed in place (and was also copied) |
| `telltale/qnx/deploy.sh` (includes `npm run build` of the web bundle) | 14:16:53 | exit=0, "Telltale running in QNX (locd + tt_httpd :9090 ready)" |

The first boot after the archive is clean and fail-closed:
```text
tt_super: ready pid=1609748 supervisor=FIFO 30 (restarts only), web=sender priority, death pulses on
locd: mode missing or invalid, using unfollow
locd: verified 0 persisted receipts
locd: ready pid=1630210 mode=unfollow dispatch_base=25 FIFO
obd_gw: flagged gps request #1 from unknown-dongle (uid=271)
```
Threads (`pidin`): `tt_super` 30f + 10o, `locd` 10f + 40f (crash thread), `crashd` 40f, sos `tt_client` 35f ×2, `gnss_sim` 20f, `obd_gw` 10f (FIFO dispatch base 22 by inheritance), `tt_httpd` 10o ×2.

## Demo scenes (live dashboard + QNX console)

**Method:** `node telltale/qnx/test/g2_scenes.mjs telltale/design/screens/g2 <log>`, a single timestamped transcript. In one process it:
- opens the real dashboard served by `tt_httpd` (`http://localhost:9090/`, Chrome via playwright-core);
- records the live SSE stream (`/api/events`);
- sends the dashboard's own HTTP requests (same `Origin`/`X-Telltale-Driver` headers as `api.ts`);
- runs the console commands over ssh;
- screenshots the dashboard after every step.

The bad-AI scene is a real **click** on the X-ray button. Official run: **14:22:33–14:23:40 UTC (01:22–01:23 AEDT), exit=0, 20/20 PASS.** An earlier pass (14:19:48Z) failed one check, which was a harness bug (see the note under the table).

| # | Scene | Expected | Observed (real output) | Verdict |
|---|---|---|---|---|
| 0 | First boot | fail-closed `unfollow` | `mode=unfollow`, no state file (archived) | PASS |
| 1a | Loosen unfollow→sharing (`unfollow_off`) | held: mode unchanged, `pending`, SSE `mode_request held` | `{"ok":true,"pending":true}`; `mode=unfollow pending={"mode":"sharing","since_ts_ms":1796480556018,"seq":131}`; SSE `{"mode":"sharing","status":"held","seq":131}` | PASS |
| 1b | Confirm as uid 200 (`ttctl as 200 ttctl confirm`) | refused by locd | `rc=3` (EACCES/EPERM); still held; ledger receipt `uid-200\|confirm-refused` | PASS |
| 1c | Console confirm (`ttctl confirm`, root → uid 205) | commit → sharing | `in-car confirm: switch to sharing (request seq=131, 12991 ms left)` / `committed: mode=sharing` / `rc=0`; SSE `mode sharing`; receipt `in-car\|mode-confirm` | PASS |
| 1d | Tighten sharing→discreet | immediate, no pending | `{"ok":true}` in **8.2 ms**; SSE `mode` **7 ms** after the POST; `pending=null` | PASS |
| 1e | Tighten discreet→unfollow | immediate, no pending | `{"ok":true}` in **7.2 ms**; SSE `mode` **6 ms** after the POST | PASS |
| 1f | Loosening expires (`unfollow_discreet`, no confirm) | expires after 15 s, stays unfollow | held → SSE `expired` **15 083 ms** after the POST (Mac clock); `mode=unfollow pending=null`; receipt `guardian\|mode-expired` | PASS |
| 1g | `cancel_request` | cancelled, stays unfollow | `{"ok":true}`; SSE `{"status":"cancelled","seq":143}`; receipt `driver\|mode-cancel` | PASS |
| 2a | Receipts + chain verify | non-empty, mode changes receipted, `ok:true` | 145 entries (GET 5.3 ms); every mode request/confirm/refusal/expiry/cancel is receipted; `{"ok":true,"entries":145,"bad_entry":null}` (7.2 ms) | PASS |
| 2b | Tamper test (`tamper_demo`) | copy fails at an entry; real chain intact | `{"ok":true,"verify":{"ok":false,"entries":145,"bad_entry":137}}` (7.6 ms), SSE `ledger_verify ok:false bad_entry:137`; real verify right after: `{"ok":true,"entries":145}` | PASS |
| 3 | Crash pulse → SOS (`crash`) | SSE `crash` with `latency_us`; `sos_released` | `{"ok":true}` (8.2 ms); SSE `{"latency_us":93}`; `sos_released=true`; sos flow `exact served=1`; console `locd: pulse to SOS release 93 us (QEMU emulated, A/B only)`; X-ray shows 93 µs / 316 µs end-to-end | PASS |
| 4 | Kill guardian → restart (`kill_guardian`) | new locd, restarts+1, mode restored, chain intact | pid 2043906→2629634, restarts 0→1, **downtime 20 ms**, HTTP 39.9 ms; SSE `{"downtime_ms":20,"mode_restored":"unfollow"}`; console `tt_super: locd pid=2043906 died (signal 9)` / `locd: verified 147 persisted receipts` / `locd: ready … mode=unfollow`; verify `ok:true` (148) | PASS |
| 5a | OBD block (`obd_block`) | immediate | flagged → `blocked` (9.1 ms); `/dev/obd`: `"unknown-dongle" … "status":"blocked"` | PASS |
| 5b | OBD unblock (`obd_unblock`) | held until uid 205 | `{"ok":true,"pending":true}`; still `blocked`; SSE `obd_request {"action":"unblock","device_uid":271,"status":"held","seq":148}` | PASS |
| 5c | Console confirm | unblocked → flagged | `in-car confirm: switch to OBD unblock (request seq=148, 12357 ms left)` / `committed: mode=OBD unblock` / `rc=0`; `/dev/obd` → `flagged`; SSE `obd_request committed` | PASS |
| 6 | BLE tracker | unknown tag flagged | `/dev/ble`: `{"tag":"unknown-1","trips_seen":17,"days":8,"known":false,"status":"flagged"}`; phone and key fob `known` | PASS |
| 7 | Synthetic week (`ttctl seed-week`, root) | signed, synthetic-labelled, idempotent, not for uid 220 | `rc=0`; history 100→196 records (192 `synthetic`); chain verify `ok:true` (247); 2nd seed `rc=2` (already seeded); `ttctl as 220 ttctl seed-week` → `rc=3` | PASS |
| 8 | Facts / insights | counts-only facts with `evidence`; refereed insights | F1 `count 80, nights 7, synthetic, mixed, count_live 2, chain_verified, evidence signed-receipts, #135–#246`; F2 `unknown-1 18 trips/8 days, simulator-counter`; F3 `39 requests, simulator-counter`; R1–R3 `source rules, verified numbers-and-receipts`, provenance `chain_head 247` (24–25 ms) | PASS |
| 9 | "Try a bad AI answer" (UI click, X-ray) | 422 + reasons, visible in X-ray | HTTP **422** `{"accepted":false,"reasons":["number '52' is not from a fact (use a placeholder)","word 'times' is not in the allowed vocabulary","word 'four' is not in the allowed vocabulary"]}`; X-ray shows the struck text and the three reasons | PASS |
| 10 | Reset (`reset_demo`) | signed receipt; never loosens; SOS cleared | `{"ok":true,"pending":true}` (18 ms); receipt `247: driver\|demo-reset\|sharing`; `mode=unfollow`, `pending sharing seq 248` (held for the console, C2); `sos_released=false`; verify `ok:true` (250) | PASS |

**Screenshots** (`telltale/design/screens/g2/`, 1600×1000 unless named otherwise):
- scene 0: `00-initial-failclosed-unfollow`;
- scene 1: `01a-loosen-to-sharing-held`, `01b-confirmed-sharing`, `01c-discreet-immediate`, `01d-unfollow-immediate`, `01e-loosen-discreet-held`, `01f-loosen-expired-still-unfollow`;
- scene 2: `02a-receipts-verified`, `02b-tamper-detected`;
- scenes 3–4: `03-crash-sos-released`, `04-guardian-restarted`;
- scene 5: `05a-obd-blocked`, `05b-obd-unblock-held`, `05c-obd-unblock-confirmed`;
- scenes 6–7: `06-ble-tracker-flagged`, `07-synthetic-week-seeded`;
- scene 8: `08a-driver-insight`, `08b-xray-facts-insights`;
- scenes 9–10: `09-xray-bad-ai-rejected`, `10-reset-signed`;
- layout at other widths: `11-xray-layout-1920`, `11-xray-layout-1440`, `12-xray-overlap-1536`, `12-xray-overlap-1728` (the 12-* shots were taken after the suites, so they show the post-suite state).

At every screenshot the harness logged the lamp text against `/api/state`, and the Trackers lamp matched in all of them.

**Notes on the scenes:**
- **The earlier pass at 14:19:48Z** got 19/20. Scene 4 "failed" because my harness expected `mode_restored === true`, but `guardian_restart.schema.json` defines it as a string enum, and QNX sent `"unfollow"`. That's correct product behaviour. The harness was fixed and the whole run repeated (above). That pass gave crash `latency_us` 590 and guardian downtime 22 ms.
- **Browser console in the official run:** one entry, the expected `422` from the bad-AI POST. The earlier pass also had one `net::ERR_CONNECTION_RESET` at page load, the known QEMU user-mode forwarder reset (M2_RESULTS N2).
- **The run was at 01:22 AEDT**, inside F1's overnight window (00–05 h). So the live cloud receipts from this session count into F1. The fact says so honestly (`mixed:true, count_live:2`), and R1's text reads "synthetic demo week, plus 2 live signed receipts from this car".
- **`/api/ledger` is a tail window** (`LEDGER_TAIL_MAX = 200`, `tt_httpd.c:37`), so its length stops at 200 while `/api/ledger/verify` covers the whole chain (247–250). That's by design. The idempotency evidence in scene 7 is therefore the second seed's `rc=2`, not the ledger length.

## Suites (same deploy, same target, run sequentially right after the scenes)

| Suite | Start (UTC / AEDT) | Exit | Result |
|---|---|---|---|
| `run_m2.sh` | 14:24:17 / 01:24 | **exit=0** (15 s) | F1–F4, B1, B2, R3, C1+D6, C2, G0-04, C8 (`/api/state` 14 ms during `kill_guardian`), B4.6 (20 SSE clients, 0 FD leak), B5 (30/30 privileged calls refused), B6+C4+G1-C6 PASS |
| `run_c1.sh` (C1 → CORE3 → M1 → M2 devices) | 14:24:32 / 01:24 | **exit=0** (162 s) | CORE3 1–5 (tamper at entry 345, 1 000 refusals → 2 signed lines, 0 SOS slot leaks), A1–A6 + growth policy, M2 devices 1–4 PASS |
| `run_c5.sh` (10 restarts per row) | 14:27:14 / 01:27 | **exit=0** (249 s) | see the C5 table below |
| `run_g1_actions.sh` | 14:31:23 / 01:31 | **exit=0** (55 s) | G1-01 (Host allowlist), G1-04 (BLE events survive rotation) PASS |
| `run_ai.sh` | 14:32:18 / **01:32 AEDT** | **exit=1** (1 s) | A1 PASS, then `FAIL: F1 must be all synthetic on this ledger (count_live=0)`. This is **R3-06**, see below |
| contract, live A (`CONTRACT_URL=http://localhost:9090 CONTRACT_ALLOW_POST=1`) | 14:32:19 / 01:32 | **exit=0** (9 s) | **Total: 21 passed, 0 failed** |
| verify, live A (`VERIFY_URL=… W22_LIVE_URL=…`) | 14:32:28 / 01:32 | **exit=0** (15 s) | `=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===`, W22 10/10 live loads, 0 console errors. Passed on the first attempt, no forwarder reset |

### C5 timings on main (`run_c5.sh`, target A, restart_ms, emulated)
```text
tt_super threads: 30f RECEIVE (supervisor) + 10o RECEIVE (web); under the flood, 5/5 samples: 30f RECEIVE, 10o RECEIVE
idle             restart_ms n=10 min=33 median=44.0 p95=139 max=139
http_flood       restart_ms n=10 min=32 median=36.5 p95=43 max=43
crash_in_flight  restart_ms n=10 min=33 median=60.5 p95=68 max=68
verify_in_flight restart_ms n=10 min=34 median=56.0 p95=93 max=93
```
These are in line with `C5_RESULTS.md` AFTER on target B (71.5 / 38.0 / 73.5 / 79.0 median). The idle max of 139 ms is the first trial (cold).

### run_ai and R3-06
- `run_ai.sh:90-91` asserts that F1 has `count_live = 0` after seeding.
- The run was at **01:32 AEDT**, inside F1's overnight window (`window_start_h 0`, `window_end_h 5`).
- This session's live cloud receipts (cloud `exact` while in `sharing`) therefore count as live overnight receipts. QNX reported this correctly: `"count":84,"mixed":true,"count_synthetic":79,"count_live":5`, chain verified.
- **So this is the known R3-06 test defect, not a product failure.** The fix (`run_ai` reads expected counts from `/api/facts`) is in flight on `tt/r3`.
- A1 (seed, idempotency `EEXIST`, chain verify `ok:true` at 1152 entries, `/api/history`) passed before the assertion. A2–A6 did not run.
- **To close this:** re-run `run_ai.sh` on target A after 04:32 AEDT (or on main once R3 lands). I released the lock rather than hold target A for three hours.

## Defects found (not fixed: reporting only)

| # | Severity | Where | Defect | Evidence |
|---|---|---|---|---|
| G2-D1 | **MAJOR** (video-visible) | `telltale/web/src/components/XrayView.tsx:671-790` (recipient column, `.ll-recip` at `lampline.css:2218`); breakpoints `lampline.css:2597` (≤1520 px) | **X-ray layout overlap at viewport widths between the 1520 px breakpoint and ~1900 px.** The recipient labels ("Carmaker cloud / Insurer / Emergency services" with served/refused) stay at a fixed right edge of ~1324 px, while the right column starts at 1096 px (1536 wide), 1160 (1600), 1240 (1680) and 1288 (1728). At 1536–1600 the labels print over the Guardian card ("Guardian killed and restarted…"). At 1728 "refused 23" crosses the divider. Correct at 1920 and at 1440 (compact layout) | `09-xray-bad-ai-rejected.png`, `04-guardian-restarted.png` (1600), `12-xray-overlap-1536.png`, `12-xray-overlap-1728.png`; fine: `11-xray-layout-1920.png`, `11-xray-layout-1440.png` |
| G2-D2 | **MAJOR** (demo narrative) | `XrayView.tsx:154-161`; `App.tsx:454` (set from SSE), `App.tsx:530-536` and `:585` (cleared only by a local Reset click or Verify Chain) | **The tamper headline sticks.** `copyTamperCaught` outranks the AI-rejection, crash and guardian-restart headlines. After the tamper scene, the X-ray never shows "Crash: SOS has your exact location", "The guardian was killed…" or "An AI answer was rejected…" until someone presses Verify Chain or Reset in that browser | `09-xray-bad-ai-rejected.png`: the headline is still "Tamper test … entry #137" 28 s later, with SOS released, the guardian restarted and a fresh rejection on screen. `11-xray-layout-1920.png` shows the same after the reset |
| G2-D3 | MINOR | `App.tsx:530-536` | **A reset not clicked in this browser leaves stale panels.** The crash, restart, tamper and rejection panels clear only when this browser sent the reset. A console `ttctl reset`, or a reset from another browser, sends no SSE event that clears them. After the HTTP reset: SOS lamp Armed and `sos_released=false`, but the Guardian card still says "killed and restarted" (`restarts 0`) and the tamper headline remains | `11-xray-layout-1920.png` (taken after scene 10) |
| G2-D4 | MINOR (not reproduced) | Trackers lamp, `TopBar.tsx:60-63`; SSE merges `App.tsx:369-417` | In the first pass (14:20:45Z, X-ray, right after the seed and the bad-AI click), the Trackers lamp read **"7 flagged"** while `/api/state` had 2 flagged (dongle + unknown-1). I logged the lamp text at all 22 screenshots of the official run and in a separate 30 s poll of both views: it always matched (2, or 1 while the dongle was blocked). The cause is unknown. The candidate is the SSE `obd`/`ble` merge, which appends entries for unknown keys, racing with `syncStateAndHistory`. That pass's screenshots were overwritten by the official run, so the only evidence is my observation and this note. For Web to investigate | first-pass transcript (not committed) |
| G2-D5 | NIT | `telltale/qnx/src/ttctl.c:116` | For an OBD unblock, `ttctl confirm` prints `committed: mode=OBD unblock`. It's not a mode, so it should read e.g. `committed: OBD unblock` | scene 5c console output |
| G2-D6 | NIT | `XrayView.tsx` guardian card, compact layout (≤1520 px) | At 1440 px the step labels "Respawned" and "Mode" run together | `11-xray-layout-1440.png` |

**Harness notes (not product defects):**
- The first-pass scene-4 failure was mine: the schema defines `mode_restored` as a string.
- The QNX `grep` does not accept `\|`, so scene 3's `super.log` grep printed nothing. The crash line does appear in the scene-4 grep (`locd: pulse to SOS release 93 us`).

## Target state left behind
- Telltale is still running on target A from this deploy. The suites left it in `sharing`, with SOS released, the dongle blocked and one `ai` insight (I1) from `run_ai`.
- The old runtime is in `/data/telltale-archive-g2-20261205T141648Z`.
- The lock was released at the end of the run.

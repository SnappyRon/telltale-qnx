# AUDIT G1: milestone M2 before merge (`tt/httpd` @ `938706d`)

- **Auditor:** `tt-principal-auditor-claude` (charter `docs/ops/AUDITOR.md`)
- **Date:** Dec 5, 2026 (evening)
- **Scope:**
  - `tt/httpd` at `938706d`: `telltale/qnx/` (`tt_httpd`, C1/C2/D6, OBD/BLE, SOS-under-attack) plus the contract schemas.
  - Dashboard evidence on `tt/web` at `033f74f` (T-WEB-4 phase 1, `telltale/web/HANDOFF.md`).
- **Inputs read:**
  - G0 audit and routing; `CAPTAIN-DECISIONS-D0.md` (G1 conditions, D6); D0-ASSESSMENT (C5); `HANDOFF.md`.
  - `M2_RESULTS`, `C1_RESULTS`, `CORE3_RESULTS`, `SOS_LOAD_RESULTS`, `M2_DEVICES_RESULTS`; `STUDY-NOTES.md`.
  - The reviews on `tt/review` (A-r1, B-r0-prelim, CD-r1/r2, T-CORE-3-r1, C1-r1, G1-integration-r1/r2); COMPLIANCE, clarification reply.
  - Source read directly: `tt_httpd.c` (security gate, worker, routing, ledger/state/history), `tt_super.c` (uid gate, ops, spawn/abilities, rotation), `locd.c` (C1, SOS wait/release, restore), `events.c`, `obd_gw.c`, `common.c`, `ipc.c`.

## Auditor incident: target A was used by mistake (read first)

- **What happened.** I wrote a runner that sourced `tools/qemu/target-c.env` from my scratch checkout of `938706d`. That file is not in `938706d` (it was added on `main` later). The `source` failed, and `config.sh` fell back to its defaults: **target A (ssh 2222)**.
  - The lock I took was target C's, so **A was used without A's owner knowing**.
- **Effect on target A (08:48Z):**
  - `deploy.sh` stopped the running Telltale processes on A.
  - It replaced `/data/telltale/*` binaries, test scripts and `web/` with **`938706d` builds** (plus `npm run build` of that tree's web).
  - It restarted `tt_super`.
  - `run_c1.sh` then ran sections 1–9, T-CORE-3 1–5, and M1 A1 up to A2. **I stopped it mid-A2** (TaskStop). A2 holds a uid-220 handle, so a stray test client may remain on A.
- **What I did not do:** I did not try to restore A (that would mean using A again). Ports 9090/9091 were not touched from the Mac.
- **Action for the Captain:** tell A's owner (primary implementer). Before trusting A, redeploy their own build: `telltale/qnx/deploy.sh` from their worktree. Check `pidin | grep tt_client` for an orphaned `cloud`/`insurer` holder from A2.
  - Mitigation for future gates: pass the env explicitly from `main` (`QNX_SSH_PORT=2224 QNX_TARGET_DIR=...-c`), and abort if `source` fails.
- **Evidence value:** the partial output is a genuine run of `938706d` binaries on a QNX 8.0 QEMU target, used below and labelled "target A (accidental)".

## Verdict: **PASS WITH ACTIONS**

M2 is real, substantially deeper QNX work than M1, and mostly honest. The five G1 entry conditions are met:
- I re-ran conditions 2 and 1's core on `938706d` binaries;
- conditions 3–5 are met in code and in recorded runs, though I did not rerun those parts on a target.

G0-01, G0-02 and G0-04 (the three code MAJORs) are fixed, and fixed well. The SOS client now parks on the FIFO-40 crash channel and is woken by `MsgReply`. Loosening is held by `locd` behind a kernel-verified uid-205 confirm, with a timer-pulse expiry and signed outcomes.

No BLOCKER. Four MAJORs must be routed:
- G1-01, G1-02 and G1-04 before the G2 integration gate;
- G1-03 before any number from the SOS study is quoted in the README or video.

### Independent verification I ran

| Check | Result |
|---|---|
| `tools/qnx-docker.sh 'make -C telltale/qnx clean all'` on a `git archive 938706d` scratch copy | exit 0, **0 warnings** (`-Wall -Wextra -Werror`); 11 binaries: `locd gnss_sim crashd tt_client tt_super ttctl tt_httpd obd_gw obd_sim ble_sim tt_m2_probe` |
| `run_c1.sh` §1–9 on `938706d` binaries, **target A (accidental)**, 08:48Z | **PASS 1–9**: held seq=3246; uids 0/200/220 → EACCES; uid 205 commits; tighten is immediate; expiry 15 008 ms by timer pulse; cancel/supersede signed; proof stable across SIGKILL; `reset_demo` signed and held; ledger verifies |
| T-CORE-3 §1–5 (chained), same run | **PASS 1–5**: proof `refused=10 cloud_disclosures=0`; 1-byte **data-edit** tamper detected at entry 3290; 1 000 refusals → 2 signed lines; SOS REPLY-blocked, 0 slot leaks, survives `slay locd`; 20 trials `latency_us` median **37** (max 46), `e2e_latency_us` median **136** (max 196) µs, **emulated** |
| M1 A1 | PASS. A2 onward **not run** (stopped) |
| `run_m2.sh`, `run_sse_burst.sh`, `run_sos_load.sh`, contract, live web verify | **not verified by me** (stopped before reaching them) |

## Scorecard (1–10; deltas vs G0)

| Criterion | G0 | G1 | Δ | Justification |
|---|---|---|---|---|
| Technological implementation | 7 | **8** | +1 | End-to-end QNX path: real `tt_httpd` (uid 200) and an async worker that keeps the poll loop under 100 ms. Reply-blocked SOS, held loosening, signed mode receipts and refusal coalescing. Builds warning-free, and suites pass on the binaries. Held back by network work at FIFO 30 (G1-02), the event-rotation loss (G1-04), and a live web verify that still exits 1 (`M2_RESULTS.md:237`). |
| Design | 5 | **6** | +1 | The dashboard is now fed by QNX (`source:"qnx"`, live proof card, D6 pending). Lampline phase 1 has 0 engineering identifiers in the Driver view. Not 7 yet: the M2 tree ships the T-WEB-3 UI, the full live verify is pending (`tt/web` HANDOFF "Pending Full Live Target B Runs"), and the README still describes the cockpit. |
| Potential impact | 7 | **8** | +1 | "Re-enabling tracking can't be done remotely" is now OS-enforced (C1). SOS gets coordinates by `MsgReply`, with an honest e2e number. This closes G0's half-made real-time case. |
| Innovation & AI creativity | 5 | **5** | 0 | No AI at `938706d`. The detections are still a literal `{11,12,12,12}` in `tt_httpd.c:949`. T-AI-1 (`e492531` on `main`) is out of G1 scope and **not verified**. |
| Best Use of QNX-specific Tech (bonus) | 7 | **8** | +1 | New native depth: SOS parked on a `_NTO_CHF_FIXED_PRIORITY\|_NTO_CHF_UNBLOCK` channel, with `_PULSE_CODE_UNBLOCK` handling; a `timer_create` → pulse expiry; per-write kernel-uid re-checks (`locd.c:967`, fd-passing safe); `resmgr` devices `/dev/obd`, `/dev/ble`, `/dev/location-confirm`; a server-boost analysis with 8.0 doc citations. Still superficial: `tt_super` fork/exec, the JSONL event bus, and **network work on a fixed-priority channel** (G1-02). |

## G0 finding status

| G0 ID | Status at `938706d` | Evidence |
|---|---|---|
| C-F1 (`ls /dev/location*` false refusals) | **FIXED** | `run_m2.sh` B1 F1 PASS (`M2_RESULTS.md`, af1546c); metadata-only branch `locd.c:578-591` |
| C-F2 (file I/O before stamp) | **FIXED, further improved** | The crash thread does no file I/O; the latch, event and log moved to the dispatch thread (`locd.c:1286-1320`) |
| G0-01 proof by absence | **FIXED** | Signed mode receipts, coalesced refusals, `ledger.count`; my run: T-CORE-3 PASS 1–3. Residual: `verified=` semantics (G1-05) |
| G0-02 SOS 1 Hz poll | **FIXED** | `TT_MSG_SOS_WAIT` parked on the FIFO-40 channel, `MsgReply` in `wake_sos_waiters`; my run: e2e median 136 µs (emulated) |
| G0-03 mock constants | **FIXED (web)** | Mock values labelled `(mock)`; `MOCK DATA` badge only when `source=mock`; W7 "0 measured claims" (`tt/web` HANDOFF) |
| G0-04 unauthenticated control | **FIXED for POST**; **open for GET** | `check_g0_04` `tt_httpd.c:1480-1521` (Host allowlist, required same-host Origin, JSON, custom header → forces preflight; OPTIONS → 405). C1 makes loosening console-only. GET routes skip the Host check (G1-01) |
| G0-05 no AI | **OPEN** (T-AI-1, G3) | — |
| G0-06 HMAC wording | OPEN (copy, G4) | Key root:0600 next to the ledger; unchanged |
| G0-07 lease vs "every disclosure" | **FIXED in mock**; copy open | `tt/web` HANDOFF item 4 (ADR-0006 lease) |
| G0-08 blocking I/O in dispatch | **PARTIAL** | SOS moved off the thread (good). The 1 Hz `tt_store(TT_FIX_FILE)` is still on the dispatch thread (`locd.c:1238`) |
| G0-09 tamper flips MAC | **FIXED** | "1-byte data-edit tamper detected at entry 3290 (MAC untouched)" (my run) |
| G0-10 "Kernel Refusal" | **OPEN** | `XRayStage.tsx:184` on both `938706d` and `033f74f` |
| G0-11 superficial QNX spots | OPEN (README, G4) | — |
| G0-12 unbounded refusal events | **PARTIAL** | Ledger coalesced; `events.jsonl` rotated at 1 MB (`tt_super.c:107`), but rotation drops BLE events (G1-04) |
| G0-13 repo coherence | **OPEN** | `README.md:1` "QNX Self-Healing Digital Cockpit"; `Makefile:19` still builds `../../qnx_core/src/sha256.c` |

## G1 entry conditions

| # | Condition | Verdict | Basis |
|---|---|---|---|
| 1 | OBD/BLE JSON, G0-04 checks, `source`/`proof`, `deploy.sh` ships `tt_httpd` | **MET** | Code: `append_ndjson_file_array(TT_OBD/TT_BLE_DEV)` (`tt_httpd.c:~759`), `check_g0_04`, `deploy.sh` `files=(… tt_httpd …)`. My deploy brought `tt_httpd :9090` up. `run_m2.sh` B2 recorded, not rerun by me |
| 2 | Held loosening via `locd`, uid-205 confirm; `reset_demo` signed via `locd` | **MET (independently re-run)** | My `run_c1.sh` PASS 1–9 on `938706d`. Code: `locd.c:595,917,967` (uid 205 only, re-checked per write), `tt_super.c:574-596` (`reset demo` → `locd`) |
| 3 | C4 direct `/dev/obd` write, errors propagated | **MET (code)** | `run_work_job` → `write_device_cmd(TT_OBD,"block 271\n")`, and `rc==-1` → 500 (`tt_httpd.c:1023-1031,1110-1113,1140`). On-target B6+C4 recorded (`M2_RESULTS.md`), not rerun by me |
| 4 | No event-loop block > 100 ms on control actions | **MET (design + recorded)** | Every control and verify runs on a worker thread with a completion pipe (`tt_httpd.c:1159-1245`). Recorded C8 14–19 ms during `kill_guardian`. Only one action type was measured |
| 5 | Contract schema skeleton + mock test | **MET** | 15 `*.schema.json` + README in `telltale/contract/`; mock 17/17 and live read-only 9/9 (`tt/web` HANDOFF). Not run by me |

## Findings

### G1-01 · MAJOR · Every GET is served without the Host check: live exact position and receipts readable by DNS rebinding and by any vehicle-network peer
- **Where:**
  - `tt_httpd.c:1877-1902`: GET routing never calls `allowed_loopback_host`, which is only used in `check_g0_04` for POST.
  - `tt_httpd.c:742`: `/api/state` emits `"position":{"lat":%.6f,"lon":%.6f…}` from `/dev/location-ctl` in every mode, including Unfollow.
  - `tt_httpd.c:855-890`: `/api/ledger` emits receipt `data`.
  - `tt_httpd.c:2149`: listens on `INADDR_ANY`.
- **Evidence:**
  - A rebinding page (`attacker.example` → 127.0.0.1) does a same-origin GET; `Host: attacker.example` is accepted. The driver's exact position and receipt data can be read from the driver's own browser.
  - In a real car the same listener is reachable by any process or ECU on the HMI network, which is exactly the carmaker stack the product defends against. `tt_httpd` reads the fix as uid 200 ("driver"), so this disclosure never produces a receipt.
  - The QEMU forward binds 127.0.0.1, which limits only the demo.
- **Correction (≈30 min):**
  - (1) In `dispatch_http`, right after header parsing, reject **every** request whose Host fails `allowed_loopback_host` (403, logged via `JOB_LOG_REFUSAL` with tag `bad-host-get`).
  - (2) Add `X-Content-Type-Options: nosniff` and `Cross-Origin-Resource-Policy: same-origin` to JSON responses.
  - (3) Add a `run_m2.sh` check: `curl -H 'Host: evil.example' /api/state` → 403.
  - (4) README/threat-model line: "`tt_httpd` is the in-car HMI endpoint; in production it binds the HMI interface only".
- **Owner:** Core (primary).

### G1-02 · MAJOR · Network-triggered work runs at FIFO 30 on `tt_super`'s fixed-priority channel, above the guardian (C5 not landed)
- **Where:**
  - `ipc.c:56`: `_NTO_CHF_FIXED_PRIORITY` channel; `tt_super.c:639`; `TT_SUP_PRIO=30` (`telltale.h:46`).
  - The ops: `TT_SUP_VERIFY_LEDGER` (`tt_super.c:557`, a full-ledger HMAC in `run_ledger_verify`, `:429-455`); `TT_SUP_CRASH` blocks up to **6.5 s** in `tt_send` (`:524-533`); `TT_SUP_RESET_DEMO` writes to `locd` and runs a verify (`:574-596`).
  - Trigger: `GET /api/ledger/verify` has no Origin or header gate (`tt_httpd.c:1528`, `:1899`).
- **Evidence:**
  - Any HTTP peer can loop `GET /api/ledger/verify`. The serial worker turns that into back-to-back O(ledger) HMAC passes at FIFO 30, above `locd` (25), `obd_gw` (22) and `gnss_sim` (20). The loop grows with the ledger (seq > 3 000 already on target A).
  - While `tt_super` handles an op, it does not reap or restart children: the restart loop and the control channel share one thread. So "guardian restarted in ~30 ms" can be delayed by a crash op that waits up to 6.5 s.
  - The SOS-under-attack study loads only with `ttctl` verify loops at priority 10 (`run_sos_load.sh`), never through this path. `STUDY-NOTES.md` risk 3 said C5 "should land before the 'SOS under attack' measurement"; it did not.
  - SOS (35) and crash (40) stay above 30, so the SOS claim itself is not falsified. Guardian liveness and supervision are affected.
  - **Not measured** by me.
- **Correction (≈0.5 day, C5-lite):**
  - (1) Create a second channel in `tt_super` **without** `_NTO_CHF_FIXED_PRIORITY`, served by a second thread, for all uid-200 ops. Work then runs at the sender's priority, 10. The FIFO-30 thread keeps only restart and `procmgr_event_notify`/SIGCHLD.
  - (2) Until then, at minimum, rate-limit `VERIFY_LEDGER` in `tt_httpd` (cache the last result for 2 s).
  - (3) Add a row "HTTP verify flood" to `run_sos_load.sh`, and a guardian-restart time under that flood.
- **Owner:** Core.

### G1-03 · MAJOR · The SOS-under-attack numbers were not produced on committed code, and G1 r2 approved suites that exit FAIL
- **Where:**
  - `SOS_LOAD_RESULTS.md` "Final run" header: `git bea0880 + working-tree SOS fixes (clients.c, locd.c, sos_msg.h, ttctl.c, tt_super.c, run_sos_load.sh)`.
  - Its "Regressions on the same binaries" are also from the working tree.
  - `M2_RESULTS.md` N1 gives only a one-line quote of `run_m2.sh` (no pasted output) for `a2caadf+N1`.
  - `G1-integration-r2.md`: "`run_c1.sh` and `run_m2_devices.sh` end with `FAIL: missing flagged ble event for unknown-1`", marked "PASS (core)".
- **Evidence:**
  - The claim "≤ 62.1 ms … ≤ 103 µs" traces exactly to the pasted output (62 067 µs, 5 767.5 µs, 103 µs all match), so the arithmetic is honest. The build it came from is not identifiable in git.
  - My `938706d` run reproduces the idle path (median 37/136 µs) but not the loaded rows.
  - A suite that exits non-zero is not a PASS. The BLE "flake" probably has a code cause (G1-04).
- **Correction:**
  - Re-run `run_sos_load.sh 20`, `run_c1.sh` and `run_m2.sh` on the **exact merge commit** on target C. Paste the unedited output with a `### git <sha>` header, and replace the working-tree sections. Do not quote 62.1 ms / 5.8 ms in README, Devpost or video until then.
  - Reviewers: never mark a suite PASS when it exits ≠ 0.
- **Owner:** Core (run), Core reviewer (process), Captain (claim gate).

### G1-04 · MAJOR · BLE events are silently lost after the first `events.jsonl` rotation (probable root cause of R2-1 "flake")
- **Where:**
  - `tt_super.c:99-104`: the events file is root:200 **0640**.
  - `tt_super.c:107-125`: rotation by `rename`.
  - `tt_super.c:253`: `ble_sim` gets a `dup` of the fd.
  - `events.c:10-24`: `refresh_rotated_fd` reopens by path, but `ble_sim` runs as uid 280 and **cannot** open a 0640 root:200 file, so the reopen fails silently.
- **Evidence (code reading, not verified on target):**
  - After rotation #1, `ble_sim` keeps appending to `events.1.jsonl`. After rotation #2, it appends to an unlinked inode.
  - `tt_httpd` tails `events.jsonl`, so the dashboard and any detector fed from events never see `ble` events again.
  - At about 4 refusal events/s from the noncompliant cloud, 1 MB rotates within hours on a long-running target. That matches "missing flagged ble event" on the long-lived targets.
  - `/api/state` still shows BLE status, because it comes from `/dev/ble`, which is why it looked like a harness timing issue.
- **Correction (≈1–2 h):**
  - Rotate by copy-then-`ftruncate(events_fd, 0)` on the **same inode**, so every `O_APPEND` writer stays valid. `tt_httpd`'s tail already resyncs on `st_size < tail_off` (`tt_httpd.c:441`).
  - Or have `tt_super` re-pass a fresh fd to `ble_sim` (restart it).
  - Make `run_m2_devices.sh` grep both files and fail loudly when `events.1.jsonl` holds newer BLE lines than `events.jsonl`.
- **Owner:** Core.

### G1-05 · MINOR · Proof `verified=1` means "ledger writable", not "verified now"
- **Where:** `locd.c:673-680` prints `verified=%d` from `ledger.writable`. That flag is set by the startup verify (`ledger.c:143`, `locd.c:1605-1611`). The UI shows "signed log verified ✓".
- **Evidence:** An on-disk edit made after `locd` starts leaves `verified=1` until the next restart. The live `/api/ledger/verify` path is correct, and `tamper_demo` uses a copy (`tt_tamper_copy`).
- **Correction:** Either derive the card's tick from the latest `/api/ledger/verify` result (Web, ~20 min), or rename the field to `writable`/`verified_at_start` in the contract (Core + Web). Do not let the copy say "verified" from this field.
- **Owner:** Web / Core.

### G1-06 · MINOR · "Only uid 205 can loosen" needs a precise qualifier; `obd_unblock` is a loosening without a confirm
- **Where:**
  - `locd.c:595,917,967` (correct, kernel-verified, re-checked per write).
  - `ttctl.c:65-70` (run as root it drops to 205).
  - `common.c:39` (`tt_driver` includes root).
  - `tt_httpd.c:1112` (`obd_unblock` direct).
- **Evidence:**
  - The claim is true at `locd`'s interface. Root can still become uid 205, and in the demo the "in-car console" is an SSH root shell. Root also holds the HMAC key (G0-06).
  - `STUDY-NOTES.md` risk 4: uid 200 can unblock a flagged OBD dongle with no confirm, which is the same class of loosening as C1. There is no Captain decision recorded.
- **Correction:**
  - Wording: "Only the in-car console identity (kernel-verified uid 205) can re-enable sharing. In this demo the QNX console stands in for the steering-wheel button; root is trusted."
  - Captain: decide whether `obd_unblock` goes through the same pending/confirm (it can reuse the `locd` pattern in `obd_gw`), or state the exception.
- **Owner:** Captain (copy, decision), Core.

### G1-07 · MINOR · `obd_gw` keeps every root ability
- **Where:** `obd_gw.c:431-470`: no `procmgr_ability` after `resmgr_attach`. `tt_super.c:41` spawns it with no uid.
- **Evidence:** `locd`, `crashd` and `ble_sim` drop or lock abilities. `obd_gw`, a parser of attacker-controlled device traffic in the story, runs as euid 0 with full abilities.
- **Correction:** After `resmgr_attach`, call `procmgr_ability(0, PROCMGR_ADN_ROOT|PROCMGR_AOP_DENY|PROCMGR_AOP_LOCK|PROCMGR_AID_EOL)`, keeping what it needs (the same idiom as `locd`). Show it in `pidin`.
- **Owner:** Core.

### G1-08 · MINOR · Demo-only actions live on the product control plane
- **Where:** `tt_httpd.c:1420-1421` (`crash`, `kill_guardian`, `tamper_demo`, `cloud_noncompliant_on`).
- **Evidence:** These pass the same G0-04 gate as real controls. `crash` releases exact location to SOS for 60 s. That is fine for a demo, but a judge reading the code may ask.
- **Correction:** Compile them only under `-DTT_DEMO`, with a README note: "demo build exposes fault-injection controls".
- **Owner:** Core.

### G1-09 · MINOR · The synthetic week is still a literal in `tt_httpd` (C7)
- **Where:** `tt_httpd.c:949` `{11,12,12,12}`.
- **Correction:** Covered by T-AI-1 (`e492531`, "synthetic week via locd"). Verify at G3. **Not verified.**
- **Owner:** AI / Core.

### G1-10 · MINOR · The real-time claim needs its QEMU caveats stated in the same sentence
- **Where:** `SOS_LOAD_RESULTS.md` "Claim"; `HANDOFF.md` "SOS under attack".
- **Evidence:**
  - The labelling is good: "EMULATED … A/B only" is everywhere, and the FIFO-37 "above SOS" row is reported honestly.
  - But "saturated" means 3 s bursts, not continuous load (harness note). The 60 ms tail is attributed to a cross-vCPU wake-up on TCG, which is a well-evidenced hypothesis: V2 vs V3 gives 0.2 vs 60 ms. TCG threading mode is **not verified**.
  - `crashd.c:37` and `locd.c:1409` still claim CPU-0 pinning is needed "for SMP ClockCycles() deltas". That contradicts the doc citation used for the SOS fix (C1-r1 #8).
- **Correction:**
  - Headline: "SOS app holds coordinates **0.14 ms** after the crash pulse (median, idle). Under saturating lower-priority load (3 s bursts), worst case 62 ms in QEMU, dominated by the emulator's cross-vCPU wake-up (0.2 ms when on the same vCPU)."
  - Optionally re-pin the SOS client to CPU 0, or run `-accel tcg,thread=multi`, and re-measure.
  - Fix the two comments.
- **Owner:** Core, Captain (copy).

### G1-11 · MINOR · The live dashboard path is still not green end-to-end
- **Where:** `M2_RESULTS.md:213-237` (verify exit=1, QEMU NAT resets 7/120). `tt/web` HANDOFF: full live runs are "Pending".
- **Correction:** G2 entry: deploy the `033f74f` single-file build to target C. Run `CONTRACT_ALLOW_POST=1` contract and `VERIFY_URL`/`W22_LIVE_URL` verify with exit 0, and paste the output.
- **Owner:** Web.

### G1-12 · MINOR · Carried G0 polish items still open
- `XRayStage.tsx:184` "Kernel Refusal" (G0-10);
- `README.md:1` (G0-13);
- `Makefile:19` `sha256.c` from `qnx_core/` (G0-13);
- G0-08 `locd.c:1238` 1 Hz store on the dispatch thread.
- **Owner:** Web / Captain / Core (G4).

## Security summary
- **G0-04:** real for POST. Required JSON plus `X-Telltale-Driver` force a CORS preflight, and the server answers OPTIONS with 405, so a cross-site browser cannot send it. The Host allowlist blocks rebinding, and the Origin must equal the Host. Duplicate headers are rejected.
  - (The r1 "form POST without Origin" exploit was not actually possible from a browser, but requiring Origin is harmless.)
  - Open: GET (G1-01).
- **Kernel-uid gates:** verified in code at every entry point I read. `tt_super` accepts uid 200 only (`:501`). `locd` confirms uid 205 at open and again at write. SOS wait accepts uid 240 only. Crash pulses are accepted from uid 260 only (`locd.c:1252`). `obd_gw` re-checks the uid on read (`:286`).
- **C1 "only uid 205 can loosen":** true at the OS interface (my run, PASS 2–3), subject to the G1-06 qualifier.
- **HTTP parser:** bounded (8 KB headers, 4 KB body, no Transfer-Encoding, strict Content-Length, NUL rejected, path sanitised, slowloris reaped per the recorded run). I found no memory-safety issue in the parts I read.

## Judge's view
**Strongest moments:**
1. **"Even the dashboard can't turn tracking back on."** Tap Sharing; the UI shows *pending*; `ls -l` shows `/dev/location-confirm`; uid 200 and root get EACCES; the console confirm commits; letting it lapse gives a signed "expired" from a kernel timer pulse. This is native, visible and true.
2. **SOS by `MsgReply`.** `pidin` shows the SOS client `35f REPLY` on `locd`'s FIFO-40 channel. A crash wakes it in ~0.14 ms emulated, and a FIFO-37 hog delays it exactly as priorities predict. This is a textbook QNX demonstration with honest labels.
3. **Proof card with a data-edit tamper.** "0 sent to the cloud, N refused since 22:07, signed", then one byte of coordinates changes and the card names the entry.
4. **Kill the guardian.** Unfollow is restored from the *signed ledger*, not the state file (`reconcile_mode`).

**Weakest moments (what a demanding judge would probe):**
1. "AI" is still absent at this milestone (a whole criterion; G3).
2. `curl -H 'Host: x' :9090/api/state` returns the exact location in Unfollow (G1-01). A security-minded judge will try it.
3. A web request runs at a priority above the guardian (G1-02). A QNX judge who reads `ipc.c:56` plus `tt_super.c:557` will notice.
4. The README still describes a different project, and the build pulls a file from `qnx_core/`.
5. The SOS load numbers come from an uncommitted tree (G1-03).

## Top 5 improvements (impact ÷ effort, ~8 days left)

| # | Improvement | Impact | Effort | Owner |
|---|---|---|---|---|
| 1 | **Host check on every request + nosniff/CORP + test** (G1-01) | High (closes the only easy security hole in a privacy product) | 30 min | Core |
| 2 | **Re-run SOS load + C1 + M2 on the merge commit on target C and paste it** (G1-03); state the QEMU caveat in the headline sentence (G1-10) | High (every quoted number traceable to git) | 1–1.5 h | Core, Captain |
| 3 | **Truncate-in-place event rotation** (G1-04) | High (restores the BLE tracker beat that the AI detective and Discovery view depend on; turns a "flake" into a fix) | 1–2 h | Core |
| 4 | **C5-lite: an inheriting second channel for web ops in `tt_super`, plus an "HTTP flood" row in the SOS study** (G1-02) | High (QNX bonus + Tech; becomes the video line "a flood of web requests can't touch the guardian or SOS", with `pidin` showing 10 vs 30) | ~0.5 day | Core |
| 5 | **Ship T-AI-1 with the on-QNX referee visible** (the dashboard shows "QNX verified N/N facts"), plus the README's QNX-API table and AI disclosure (COMPLIANCE E1) | Very high (the only criterion still at 5) | In progress | AI, Captain |

Cheap extras: `obd_gw` ability drop (G1-07, 15 min); "Guardian refusal (kernel-verified uid)" wording (5 min); a `-DTT_DEMO` flag (G1-08, 30 min); the proof tick from live verify (G1-05, 20 min).

## Not verified in this gate
- `run_m2.sh` (B1–B6, G0-04 8/8, C8), `run_m2_devices.sh`, `run_sse_burst.sh`, `run_sos_load.sh` on `938706d`: stopped after M1 A1 (see the incident).
- Contract and live web verify against real `tt_httpd`; the T-WEB-4 Lampline UI on QNX.
- G1-04 on target (code reading only); G1-02's real-time effect (not measured).
- The cross-vCPU explanation (TCG threading mode); T-AI-1 (`e492531`).

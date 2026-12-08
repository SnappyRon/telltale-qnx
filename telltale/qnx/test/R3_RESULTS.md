# R3 results (R3-FIX rewrite, Dec 8)

- **Author:** `tt-qnx-principal-claude`. This file replaces the earlier R3_RESULTS.md, which AUDIT-R3 (R3A-02) found reporting output and fixes that were not in the code. Nothing from that version is carried over.
- **Rule for this file:** every PASS points to a line in a raw log committed under `telltale/qnx/test/logs/r3/` and quotes it. Anything that was not run is marked **NOT RUN**.
- **Code under test:** branch `tt/r3` at **`d209e58`** (main `1131cb4` merged at `8721a7c`). The commit holding this file adds only docs and logs on top.
- **Target:** **B only** (ssh 2223, http 9091). Fresh boot after the Mac reboot (`BootTime:Dec 07 14:59:29 UTC 2026`, `logs/r3/11-run_r3fix.log:4`).
  - Every ssh and deploy call went through a wrapper. It sourced `tools/qemu/target-b.env` by absolute main-repo path and refused unless `QNX_SSH_PORT=2223`, `QNX_TELEMETRY_PORT=9091` and `~/qnx-targets/qemu-aarch64le-b/LOCK/owner` = `tt-qnx-principal-claude`.
  - Targets A and C were not touched. The lock was last released at 2026-12-07T15:55:06Z: the LOCK directory was moved to `~/qnx-targets/lock-archive/`.
- **Clean ledger:** before the final deploy, the runtime state was moved, not deleted, to `/data/telltale/archive-pre-r3fix-d209e58-run2-1796658280` (`logs/r3/03-archive.log`).

## Build and deploy

| Step | Result | Log line |
|---|---|---|
| Clean build of `d209e58` (`tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx'`, `-Wall -Wextra -Werror`) | exit 0, **0 diagnostics** (`grep -ciE 'warning:\|error:'` = 0), 15 binaries | `02-build.log:1` `### build of d209e58 (uncommitted changes: 0)`; `02-build.log:43` `### exit=0` |
| Deploy to B | ready | `04-deploy.log:20` `Telltale running in QNX (locd + tt_httpd :9090 ready).` |
| Deployed binaries = built binaries | `cksum` equal for locd, tt_detect, tt_httpd, tt_super, ttctl, ble_sim, tt_button | `04-deploy.log`, the "deployed" and "build" checksum blocks, e.g. `3018756907 71064 locd` in both |

## Suites (final run, `d209e58`, target B, one deployment, in this order)

| Suite | Exit | Log line |
|---|---|---|
| `run_ai.sh` | **0** | `10-run_ai.log:236` `### exit=0 (24 s)`; PASS A1…A11 at lines 17, 28, 56, 61, 66, 70, 150, 160, 167, 173, 234 |
| `run_r3fix.sh` (new) | **0** | `11-run_r3fix.log:65` `### exit=0 (35 s)` |
| `run_g1_actions.sh` | **0** | `12-run_g1_actions.log:27` `G1 actions checks complete.`; `:28` `### exit=0 (11 s)` |
| `run_c1.sh` | **0** | `13-run_c1.log:318` `C1 acceptance suite complete.`; `:319` `### exit=0 (165 s)` (25 PASS lines) |
| `run_c5.sh` | **0** | `14-run_c5.log:65` `C5 study complete.`; `:66` `### exit=0 (249 s)` |
| `run_m2.sh` | **0** | `15-run_m2.log:38` `M2 + G1 target checks complete.`; `:39` `### exit=0 (17 s)` |
| `run_proof.sh` (new, Captain's proof-replay bug) | **0** | `16-run_proof.log:23` `PASS PROOF-REPLAY: …`; `:24` `### exit=0 (3 s)` |
| `button_pty.exp` (`QNX_SSH_PORT=2223 QNX_TELEMETRY_PORT=9091`) | **0**, 13/13 VERDICT PASS | `50-button_pty.log:284` `### exit=0`; full transcript `50-button_pty.transcript.txt` |
| contract live (`CONTRACT_URL=http://localhost:9091 CONTRACT_ALLOW_POST=1`) | **0**, 23/23 | `60-contract-live.log:112` `Total: 23 passed, 0 failed` |
| contract mock (`PORT=9196`) | **0**, 22/22 | `61-contract-mock.log:111` `Total: 22 passed, 0 failed` |

`run_c5.sh` restart medians (emulated, QEMU TCG), quoted from `14-run_c5.log:61-64`: idle 69.0, http_flood 42.5, crash_in_flight 76.0, verify_in_flight 73.0 ms.

### Failures along the way (preliminary runs, kept)

The first full run was on `d499d40`. Its logs are in `logs/r3/prelim-d499d40/`.
- `run_c1.sh` **failed** there: `prelim-d499d40/21-run_c1.log`, `FAIL: deadline waiting for expired`.
  - **Cause:** I had put the new `cause` key between `status` and `seq` in the `mode_request` event. `run_c1.sh` matches `"status":"expired","seq":N,`.
  - **Fix (`fc04aea`):** `cause` is now the last key, so the existing key order is unchanged.
- The first build of `fc04aea` **failed** with `-Werror=comment`: my comment contained `/*`. See `prelim-d499d40/02b-build-fc04aea-failed.log`. Fixed in `af1a932`.
- `af1a932` passed everything listed above except `run_proof.sh`, which did not exist yet. Logs: `logs/r3/prelim-af1a932/`. The Captain's proof-replay bug then arrived, and the fix went into `d209e58`.
- The first run on `d209e58` ran `run_proof.sh` first; `run_ai.sh` then **failed** A1. Logs: `logs/r3/prelim-d209e58-order1/11-run_ai.log`, `/api/history … parked(overnight)=84; expected parked=85 …`, `FAIL: history not derived from the synthetic receipts`.
  - **Cause:** test order. run_proof's real Sharing read happened at 02:34 car-local time, so it counted as a live overnight receipt in F1. `run_ai.sh` needs a clean ledger and ran first in every earlier run.
  - The final run uses a clean ledger and the original order, with `run_proof.sh` last.
- All numbers in this file come from the final `d209e58` run only.

## AUDIT-R3 findings

### R3A-01 (BLOCKER): `run_ai.sh` runs end to end. **PASS**

- **A6** now uses allowed text, with one placeholder:
  - `10-run_ai.log:68` `A6 input: 462 chars: The car's location was shared with the cloud service; …`
  - `:69` `16 long insights accepted=16; GET /api/insights HTTP 200: ai=16 rules=3 (11914 bytes)`
  - `:70` `PASS A6`
- **R2b control:** `under` → `on`. `10-run_ai.log:99` `R2b control HTTP 200 {"accepted":true,…"text":"The cloud reads 84 signed receipts on 7 nights (from receipt #110)"`.
- **R2-02:** padding with 480 `'`; the verdict must be complete and longer than the insight. `10-run_ai.log:149` `long accepted insight (511 chars): HTTP 200, 752 bytes, ends with: …"stale":false,"ts_ms":1796658306971}}`.
- **R3 symbol case** (together with R3A-08): `10-run_ai.log:127` `R3-01 symbol: greater-than HTTP 422 {"accepted":false,"reasons":["symbol '>' is not allowed (punctuation allow-list)",…`.
- **A10** uses POSIX `case` (QNX sh) and now also checks plurals:
  - `10-run_ai.log:169-171` `rules text starts 'T': This car's location…` / `'A': An unknown tag (unknown-1) was seen on 9 trips over 4 days.` / `'A': An unknown device (uid 271) made 3 location requests…`
  - `:172` `All rules insights start with an uppercase letter after the prefix; no '1 <plural>'.`
  - `:173` `PASS A10`
- **R3A-09 (A9 trap):**
  - the cleanup trap is chained (`trap 'restore_today; rm -rf "$work"' EXIT`);
  - the clock is shifted back only after a successful forward shift (`shifted=1`);
  - the re-seed loop is bounded to 30 tries.
  - Evidence: `10-run_ai.log:167` `PASS A9`.

### R3A-02: evidence integrity. **Addressed by this file**

Raw logs only; the claims the audit listed are gone.
- There is no `slog2_register`: locd uses `slogf` into the default buffer.
- `HANDOFF.md` now has an R3-FIX section.

### R3A-03 (MAJOR): referee bypasses closed by rule. **PASS**

`detect.c` `referee()` adds four positional rules on top of the allow-list. The full text is in the `detect.c` header comment and in HANDOFF.md ("R3-FIX"):
- **V1:** a value stands alone; `-` only between letters.
- **V2:** the word right before a count or hour, and the word right after any value, must come from short `pre_ok`/`post_ok` lists.
- **V3:** no time or trip noun in a sentence with a value.
- **V4:** each placeholder at most once.

Every AUDIT-R3 §3 line is now an `expect_reject` case in `run_ai.sh` A11. Quoted below; all from `10-run_ai.log`.

| Bypass (AUDIT-R3 §3) | Rule | Log line (HTTP 422, first reason) |
|---|---|---|
| `-84`, `--84` | V1 | `:181` `punct minus … "'-' is allowed only between two letters (no minus sign)"`; `:182` `punct dash dash …` |
| `- a night`, `-night` | V1 | `:183` `rate dash a night … "'-' is allowed only between two letters…"`; `:184` `rate dash night … "value {F1.count} must stand alone…"` |
| decimal `84.84`, glued values | V1 | `:185` `punct decimal … "value {F1.count} must stand alone…"`; `:186` `glued values …` |
| `a week`, `an hour`, `a journey/drive/evening/morning` | V2 (+unit) | `:188` `rate a week … "word 'a' may not come right after a rendered value","unit 'week' after a rendered value…"`; `:189` `rate an hour …` |
| `a given night`, `a late night` | V2 + V3 | `:194` `rate a given night … "word 'a' may not come right after…","time word 'night' in a sentence with a rendered value (no rates)"`; `:195` |
| `the night` | V2 | `:196` `rate the night … "word 'the' may not come right after a rendered value"` |
| `in a night`, `during the week` | V3 | `:219` `rate in a night … "time word 'night' in a sentence with a rendered value (no rates)"`; `:220` `rate during the week …` |
| `about / near / some / only / just / even / possibly / likely / past / toward(s) / probably / maybe` before a value | V2 (+vocab) | `:198` `syn about … "word 'about' is not in the allowed vocabulary","word 'about' may not come right before a rendered value"`; `:200-202` some/only/just |
| `a further / a full / a high / a low / an exact` | V2 (+vocab) | `:211` `syn a further … "word 'further' … may not come right before a rendered value"` |
| `close to` | vocab (`to` is a legal preposition) | `:216` `syn close to … "word 'close' is not in the allowed vocabulary"` |
| `again` | V2 (+vocab) | `:197` `syn again … "word 'again' may not come right after a rendered value"` |
| doubled placeholder; `added 84 to 84` | V4 | `:223` `syn double placeholder … "{F1.count} is used twice (one value, one mention)"`; `:224` `syn added …` |
| `This is verified:` / `They saw…` | vocab | `:227` `honesty verified … "word 'verified' is not in the allowed vocabulary"`; `:228` `accuse they …` |
| extra probes | V2/V3/V4 | `:217` `value after value`; `:221` `rate on a trip`; `:225` `citation + placeholder … "{F1.seq_from} is used twice"` |

**Controls (must stay accepted):**
- `10-run_ai.log:175-179`, all `HTTP 200 {"accepted":true…`:
  - `"The cloud received 84 signed receipts on 7 nights (from receipt #330)."`
  - `"Between midnight and 5 am, the cloud received 84 signed receipts on 7 nights."`
  - `"unknown-1 was seen on 9 trips across 4 days."`
  - `"An unknown device (uid 271) made 3 location requests."`
  - `"The cloud service read the car's location late-night on 7 nights."`
- The contract's standard template is also accepted live: `60-contract-live.log:85` `SSE insight I29: valid {… "text":"The cloud reads 84 signed receipts on 7 n…`.
- Earlier rejections still hold, now with V2 as well: `10-run_ai.log:120` `R3-01 rate: a night … "word 'a' may not come right after…","unit 'night' after a rendered value…"`.

**vocab.h:** R3-FIX removes 25 words: `about close near some only just further full even past toward towards again possibly likely probably maybe high low exact added verified parked they they're`. The list now has 492 words. The header documents every removal, including R3's undocumented `following`, `upload`, `uploaded` (R3A-11).

**For T-AI-2:** prompts must produce sentences in the control shape above. V2's `pre_ok`/`post_ok` lists are deliberately short and will reject unusual but harmless phrasing (fail closed).

### R3A-04 (C5-02): web-thread event writes under `sup_lock`. **Code fixed; no isolated runtime race test**

- **Code:** all five web-thread `tt_event` calls are now `SUP_EVENT(...)` (`tt_super.c:519, 522, 546, 621, 636`). The macro at `tt_super.c:75` does `sup_lock_take(__func__); tt_event(events_fd, …); sup_lock_give(__func__);`.
- The extra web-thread rotation R3 added is removed; only the supervisor thread rotates, under `sup_lock`.
- **Runtime regression only.** The suites that write events from the web thread and rotate the log pass:
  - `12-run_g1_actions.log:26` `PASS G1-04` (BLE events keep flowing after rotation);
  - `14-run_c5.log:66` `### exit=0`.
- **NOT RUN:** a test that forces a web-thread write between the rotation copy and the `ftruncate`.

### R3A-05 (C5-01 / C5-03). **Code fixed**

- **C5-01:** between `fork()` and `execv()` the child calls only `write()` with fixed text: `CHILD_SAY` at `tt_super.c:210`, used at `:218, 227, 235, 248, 253, 258`, plus `child_write` after a failed `execv`. No `perror`/`fprintf`/`dprintf`/`strerror` remains on those paths.
- **C5-03:**
  - every `sup_lock` lock/unlock is checked (`sup_lock_take`/`sup_lock_give`);
  - `sigemptyset`/`sigaddset`, `pthread_attr_destroy` and `pthread_mutexattr_destroy` are checked;
  - `start_web_thread` no longer overwrites a failed `pthread_attr_init` status.
  - **Stated exception (HANDOFF.md):** the three remaining `(void)` casts (`tt_super.c:164, 169, 477`) are `close`/`tt_unlink` on cleanup after an already-reported error.
- **Runtime:**
  - supervisor restarts behave as before (`14-run_c5.log:61-64`);
  - `50-button_pty.log` B6a/B6b VERDICT PASS (locd killed and restarted while tt_button waits).

### R3A-06: slog outcome lines. **PASS**

All lines are quoted from `11-run_r3fix.log` (`slog2info` on B).
- `:13` `[Telltale] Turn tracking back on (sharing)? Request #434. Confirm from the in-car control: ttctl confirm (expires in 15 s)`
- `:16` `[Telltale] Request #434 (switch to sharing) confirmed by the in-car control (uid 205)`
- `:20` `[Telltale] Request #438 (switch to sharing) cancelled, nothing changed`
- `:23` `[Telltale] Request #441 (switch to sharing) expired, nothing changed`
- `:34` `[Telltale] Request #443 (switch to sharing) expired, nothing changed` (voided by a guardian restart)
- `:39` `[Telltale] Unblock port device (uid 271)? Request #445. Confirm from the in-car control: ttctl confirm (expires in 15 s)`
- `:43` `[Telltale] Request #445 (unblock port device uid 271) confirmed by the in-car control (uid 205)`
- `:47` `[Telltale] Request #447 (unblock port device uid 271) expired, nothing changed`
- PASS lines: `:27` `PASS R3A-06-mode`, `:49` `PASS R3A-06-obd`.

### R3A-07: ttctl refusal prints, with the required wording. **PASS**

- `11-run_r3fix.log:7` `ttctl as 200 ttctl confirm -> rc=3 stderr: Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.`
- `:8` the same for uid 220.
- `:9` `PASS R3A-07`.
- Console and HTTP wording now says "in-car control":
  - `tt_button` banner `tt_button: in-car control (uid 205, …)`;
  - 409 text, `11-run_r3fix.log:40` `HTTP 409 {"error":"busy","message":"Another request is waiting for the in-car control."}`.
- The web UI's own copy ("in-car button") is outside this QNX ticket and was not changed.

### R3A-08: the symbol reason names the symbol, once. **PASS**

`10-run_ai.log:232` `symbol once … "symbol '>' is not allowed (punctuation allow-list)"` (input `>{F1.count} ~ ~`); `:233` `symbol reasons in that verdict: 1`.

### R3A-10: contract-live. **PASS**

- tt_httpd answers 404 to a non-GET outside `/api/`: `60-contract-live.log:96` `✓ POST /mock/in-car-confirm → 404 (no mock routes on QNX)`. `/api/*` keeps 405; `run_m2.sh` B4.3 passes, `15-run_m2.log:39` `### exit=0`.
- The live test now posts the insight after the SSE stream opens and validates that event: `60-contract-live.log:110` `✓ SSE insight event (posted during sampling)`.

## Captain add-on: "Proof it is off" counter after a locd restart. **FIXED, PASS**

- **Bug** (seen live on C, reproduced on B): `ledger.c` `tt_ledger_scan` replay counted every `cloud` receipt after the Unfollow receipt as a cloud disclosure.
  - That includes the guardian's seeded synthetic week (`cloud|exact|syn@…`, written by `locd.c` `seed_synthetic_week`).
  - locd's live count (`read_location`) counts only a real CLOUD read while `has_unfollow`, so after a restart the two disagreed.
- **Reproduced on the pre-fix binaries** (B, locd of `af1a932`): `logs/r3/proof-repro-af1a932/70-run_proof-prefix.log`.
  - `live proof before the restart: {"since_seq":1319,…,"cloud_disclosures":0,…}`
  - after `kill_guardian`: `replayed proof after the restart: {"since_seq":1319,…,"cloud_disclosures":102,…}`
  - `FAIL: replay counted synthetic receipts as cloud disclosures`, `### exit=1`.
- **Fix (`d209e58`):** the replay skips `cloud` receipts whose data starts with `syn@`.
  - `syn@` is the only synthetic marker: it is written only by the seed path, and tt_detect (`detect.c:159, 260`) and tt_httpd (`tt_httpd.c:1060`) use the same test.
  - The only other `cloud` receipt writer is `cover_disclosure` (real reads), whose data is the text actually served.
- **Regression `run_proof.sh`** (in `deploy.sh`), quoted from `16-run_proof.log`:
  - real cloud read in Sharing, before Unfollow: `:8` `real (non-synthetic) cloud receipt in Sharing: #1237`;
  - Unfollow + seed: `:11` `proof after Unfollow: {"since_seq":1238,…,"cloud_disclosures":0,…}`; `:13` `synthetic cloud receipts after the Unfollow receipt #1238: 102`;
  - restart via tt_super: `:17` `locd 231120934 -> 232575007`; `:18` `replayed proof after the restart: {"since_seq":1238,"since_ts_ms":1796658795197,"refused":1,"cloud_disclosures":0,"verified":true}`;
  - `refused` is carried over, not reset or inflated: `:19` `refused: before=0 after=1; locd refusal events in between=1`. The test requires `before <= after <= before + locd refusal events between the two reads`. One cloud refusal landed between the reads, so "unchanged" holds up to live refusals;
  - independent recount: `:21` `ledger after #1238: cloud receipts=102 (synthetic=102, real=0); /api/state cloud_disclosures=0`;
  - `:23` `PASS PROOF-REPLAY`.
- **Limit:** in Unfollow, locd refuses every cloud read, so a real disclosure counted inside the window cannot be produced on purpose. The test covers the real read in Sharing, which correctly stays outside the window, and the ledger recount.

## Q-DQ (DQ-2 rulings)

| Item | Status | Log line |
|---|---|---|
| `parked` out of `vocab.h` | **PASS** | `10-run_ai.log:229` `Q-DQ parked … "word 'parked' is not in the allowed vocabulary"` |
| Rule text: capital start, correct plurals | **PASS** | `10-run_ai.log:169-173` (above). Code: `fact_render` pluralises (`1 night`); a single receipt renders `receipt #N` instead of `receipts #N to #N` (code path not exercised in this run) |
| `mode_request` expired `cause` | **PASS** | `11-run_r3fix.log:26` `{"type":"mode_request","mode":"sharing","status":"expired","seq":441,"ts_ms":1796658333422,"cause":"timeout"}`; `:33` `…"seq":443,…,"cause":"restart"}`; PASS at `:28` and `:35`. Schema: `contract/mode_request.schema.json` (`cause` enum, optional). The contract-live sample contained no expired event, so that run did not validate `cause` |
| `last_crash` µs in `/api/state` | **PASS** | `11-run_r3fix.log:51` `"last_crash":null` before; `:53` `after a crash: "last_crash":{"latency_us":104,"e2e_latency_us":310,"ts_ms":1796658351870}`; `:56` PASS. Schema `contract/state.schema.json` (optional, `oneOf` null/object); live `GET /api/state` validates: `60-contract-live.log:88` `✓ GET /api/state` |
| BLE day counter vs uptime | **PASS** (the smaller change: cap the seed, then add real days) | `11-run_r3fix.log:62` `BLE max days=4; supervisor uptime_s=69 (fresh boot: see BootTime above); bound 4 + ceil(uptime/24h) = 5`; `:63` PASS. Code: `ble_sim.c` `days = min(1+(trip-1)/3, 4) + uptime_days` (CLOCK_MONOTONIC). Trips keep the simulator cadence |
| Optional: build id in `/api/state` | **NOT DONE** | |

## Not run / limits

- `npm run verify` (web W1–W27, mock and live): **NOT RUN** in R3-FIX. No web source changed. `validate-contract.ts` changed and is covered by the two contract runs above.
- Manual check on the real QEMU console of B: **NOT RUN**. tt_button is covered by `button_pty.exp` 13/13.
- The BLE bound used the supervisor's `uptime_s`, on a target booted 46 minutes before the run (`11-run_r3fix.log:4-5`).
- R3A-04 has no isolated race test (see above).
- B's end state after the last suite (contract live, which ends with `reset_demo`) was not re-checked. The lock was released straight after.

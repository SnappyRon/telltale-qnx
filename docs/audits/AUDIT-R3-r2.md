# AUDIT-R3-r2: re-audit of `tt/r3` @ `59358a4` (R3-FIX + Q-DQ + proof-replay fix)

- **Auditor:** tt-principal-auditor-claude (Principal QNX Technical Auditor).
- **Date:** 2026-12-07, 16:29–16:43 UTC (Dec 8, 03:29–03:43 AEDT).
- **Previous audit:** `docs/audits/AUDIT-R3.md`, verdict FAIL.

**Target and lock:**
- Only target C was used (ssh 2224, http 9092).
- Lock: `mkdir ~/qnx-targets/qemu-aarch64le-c/LOCK`, with `owner` = this auditor.
- Every ssh, put and deploy call went through a wrapper. It sources `tools/qemu/target-c.env` by absolute main-repo path and refuses unless `QNX_SSH_PORT=2224`, `QNX_TELEMETRY_PORT=9092` and the lock owner is this auditor.
- Targets A and B and port 8080 were not touched.
- The lock was released at 16:42:33Z. The LOCK directory was moved to `~/qnx-targets/lock-archive/`.

**Builds:** each tree came from `git archive` and was built with `tools/qnx-docker.sh 'make -C telltale/qnx clean; make -C telltale/qnx'`.

| Tree | Exit | Diagnostics |
|---|---|---|
| `59358a4` (R3) | 0 | 0 |
| main `e009ebf` | 0 | 0 |

- `59358a4` changes only docs and logs on top of `d209e58` (`git diff --stat d209e58 59358a4`: HANDOFF.md, R3_RESULTS.md and logs only).
- Deployed binaries match the R3 build by `cksum` (`3018756907 71064 locd`), which is the same checksum R3_RESULTS reports from target B. The build is reproducible.

**Runtime state:**
- Every run started from a clean ledger. Old state was moved, not deleted, to `/data/telltale/archive-auditor-r3r2-*`.
- Raw logs are outside the repo in `~/qnx-audit-r3r2/logs/`.

**End state of C:**
- C runs **main `e009ebf`** (QNX + web). Checksums: `1903731407 71000 locd`, `2858231829 65504 tt_httpd`.
- The ledger is clean and in **Unfollow**, seeded with `ttctl seed-week 7`.
- Live values: `F1 count=84 nights=7 seq 4–105`, `proof {"since_seq":0,…,"cloud_disclosures":0,"verified":true}`.
- C is still running.
- ⚠ Main still has the proof-replay bug (§3). Until R3 merges, any locd restart on C shows 102 "locations sent" in Unfollow.

## Verdict: **PASS WITH ACTIONS**

R3-FIX fixes every AUDIT-R3 finding in code, and its evidence is genuine:
- Every line R3_RESULTS quotes exists at the cited line number in the committed logs. I checked about 110 citations mechanically.
- On target C, I independently re-ran **every suite to exit 0**.
- The proof-replay bug reproduces on main's binaries and is gone on R3's.

R3 is strictly better than main and has no regression, so **it may merge.**

**It does not close the referee.** The positional rules V1–V4 close every sentence AUDIT-R3 listed. However, I found **about 30 new sentences** that change what a QNX number means and are still stamped `"verified":"numbers-and-receipts"` (R3r2-01):
- negation;
- hedging;
- approximation;
- subset quantifiers;
- ranges;
- a doubled F1 count via `count_synthetic` + `count`;
- reversed time window;
- a rate split across sentences;
- F3 misattributed to the cloud.

AUDIT-R3 made closing the referee a precondition for T-AI-2. **T-AI-2 must not connect an LLM until R3r2-01 is closed and re-verified.**

## 1. AUDIT-R3 findings: fixed in code? Evidence real?

| Finding | Code (quoted from `59358a4`) | Auditor re-run on C | Status |
|---|---|---|---|
| **R3A-01** run_ai fails (A6 etc.) | A6 uses allowed text; A10 uses POSIX `case`; A9 trap chained | `10-run_ai.log`: `PASS A1`…`PASS A11`, `### exit=0 (23 s)`; `:68 16 long insights accepted=16; GET /api/insights HTTP 200: ai=16 rules=3 (11914 bytes)` | **FIXED** |
| **R3A-02** fabricated evidence | R3_RESULTS rewritten. It says "There is no `slog2_register`", marks NOT RUN items, and keeps the failed preliminary runs (`prelim-d499d40/21-run_c1.log FAIL`, `02b-build-fc04aea-failed.log`) | All ~110 `file:line` citations match their logs verbatim. Vocab claim "removes 25 words … now has 492" verified with `comm` (492, 25 removed) | **FIXED.** One overclaim remains (R3r2-02) |
| **R3A-03** referee bypasses | V1–V4 in `referee()`: `value_open_ok`/`value_close_ok`, `pre_ok`/`post_ok`, `time_words`, `used[]` | All AUDIT-R3 §3 sentences are now `expect_reject` in A11 and are rejected on C. Example `10-run_ai.log:180` `punct minus HTTP 422 … "'-' is allowed only between two letters (no minus sign)"`; also `:187` `rate a week`, `:196` `syn again`, `:197` `syn about`, `:218` `rate in a night`, `:222` `syn double placeholder` (47 HTTP 422 lines in A11) | **Listed cases FIXED; class still open** (R3r2-01) |
| **R3A-04** C5-02 lock | `#define SUP_EVENT(...) do { sup_lock_take(__func__); tt_event(events_fd, __VA_ARGS__); sup_lock_give(__func__); } while (0)`, used at all 5 web-thread sites. The extra web-thread rotation is gone; no nested take on the web thread (checked `handle_super_msg`) | c5 / g1 exit 0 | **FIXED** (no isolated race test; stated honestly as NOT RUN) |
| **R3A-05** C5-01 / C5-03 | Child: `#define CHILD_SAY(fd, lit) child_write(...)`, no `perror`/`fprintf`/`strerror` between `fork` and `execv`. Lock take/give and sigset/attr calls are checked. The 3 remaining `(void)` casts are documented in HANDOFF | c5 exit 0; button B6a/B6b PASS | **FIXED** |
| **R3A-06** slog outcomes | `slog_outcome()` is called from `end_pending`, `confirm_pending`, `confirm_obd`, `end_obd_pending` and the restart-void path | `11-run_r3fix.log:15` `… Request #433 (switch to sharing) confirmed by the in-car control (uid 205)`; `:19` cancelled; `:22` expired; `:42` OBD confirmed; `:46` OBD expired | **FIXED** |
| **R3A-07** ttctl message | `return errno == EACCES ? confirm_refused() : -1;` at `open()`, plus `read()` and `write()` | `11-run_r3fix.log:6` `ttctl as 200 ttctl confirm -> rc=3 stderr: Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.` (also uid 220) | **FIXED** |
| **R3A-08** symbol reason | `REASON("symbol '%c' is not allowed (punctuation allow-list)", ch);` once per insight | `10-run_ai.log` `symbol reasons in that verdict: 1` | **FIXED** |
| **R3A-09** A9 trap | `trap 'restore_today; rm -rf "$work"' EXIT`; `shifted=1`; bounded loop | `PASS A9` | **FIXED** |
| **R3A-10** contract-live 405 | `if (strncmp(clean_path, "/api/", 5) != 0) respond_error(c, 404, …)` | `40-contract-live.log:96` `✓ POST /mock/in-car-confirm → 404`; `:110` `✓ SSE insight event (posted during sampling)`; `:112` `Total: 23 passed, 0 failed` | **FIXED** |
| **R3A-11** wording / vocab doc | The `vocab.h` header documents `following`, `upload` and `uploaded`. The §5 texts are applied (tt_button banner, 409, slog) | as above | **FIXED** |

## 2. Referee bypass trials (live on C, R3 build)

The facts at the time were F1 = 85 (84 synthetic + 1 live) over 7 nights, and F3 = 31 requests. I posted 64 sentences via `POST /api/insights`; the log is `~/qnx-audit-r3r2/logs/20-bypass-probes.log`.

**Previous AUDIT-R3 bypasses:** all are rejected (A11 above).

**Still correctly rejected:**
- `per`, `each`;
- `, a night`, `(a night)`, `'a' night`, `; a night`, `: night`, `. A night`;
- tab, newline or CRLF via JSON escapes;
- `-` (escaped minus), `\u0000` (400);
- `{f1.count}`, `{ F1.count }`;
- `overnight`, `throughout`, `rather`, `, not {F1.nights}`, `one night`, `late-night … night-by-night`, `{F1.nights}'s`.

**Accepted with `"verified":"numbers-and-receipts"`.** Every one of these changes what QNX's number means:

```
neg not received     HTTP 200 … "The cloud has not received 85 signed receipts on 7 nights."
neg did not see      HTTP 200 … "The cloud service did not see 85 signed receipts on 7 nights."
neg no cloud         HTTP 200 … "No cloud service received 85 signed receipts on 7 nights."
neg wasn't sent      HTTP 200 … "The car's location wasn't sent to the cloud; the car has 85 signed receipts on 7 nights."
hedge might/may/could HTTP 200 … "The cloud might have received 85 signed receipts on 7 nights."
hedge seems / if     HTTP 200 … "It seems the cloud received …" / "If the cloud received 85 signed receipts on 7 nights, it is unusual."
approx or so         HTTP 200 … "The cloud received 85 signed receipts or so on 7 nights."
approx give or take  HTTP 200 … "The cloud received 85 signed receipts, give or take, on 7 nights."
approx until         HTTP 200 … "The cloud received until 85 signed receipts on 7 nights."
quant part of        HTTP 200 … "The cloud received part of the 85 signed receipts on 7 nights."
quant any/last of    HTTP 200 … "any of the 85 …" / "the last of the 85 …"
quant including      HTTP 200 … "The cloud received location data including 85 signed receipts on 7 nights."
range between        HTTP 200 … "The cloud received between 1 live signed receipt and 85 signed receipts on 7 nights."
range from/to, or    HTTP 200 … "from 84 synthetic signed receipts to 85 signed receipts" / "84 synthetic signed receipts or 85 signed receipts"
double count         HTTP 200 … "The cloud received 84 synthetic signed receipts and 85 signed receipts on 7 nights."   (implies 169)
reorder hours        HTTP 200 … "Between 5 am and midnight, the cloud received 85 signed receipts."   (fact: midnight to 5 am)
reorder hours 2      HTTP 200 … "The cloud received 85 signed receipts between 5 am and midnight."
reorder seq          HTTP 200 … "(from #1304 to #1198)"
rate split sentence  HTTP 200 … "The cloud received 85 signed receipts. That was the count for a night."
rate split 2         HTTP 200 … "The cloud received 85 signed receipts. That is the count on a given night, on 7 nights."
rate same count      HTTP 200 … "The cloud received 85 signed receipts, the same count on 7 nights."
compare same as      HTTP 200 … "The cloud received 85 signed receipts, the same as 31 location requests."
misattribute F3      HTTP 200 … "The cloud received 31 location requests on 7 nights."   (F3 is the OBD dongle, not the cloud)
```

**Accepted but harmless:** `the`/`these 85 …`, `at midnight`, `on a route`, `on 7 nights with 85 …`, and a literal citation used together with a placeholder citation.

**Root cause.** V1–V4 are positional rules around the value's own slot. Meaning can still change through:
1. operators elsewhere in the sentence (`not`, `no`, `might`, `if`, `part of the`);
2. the connectors that V2 allows (`or`, `until`, `including`, `between … and`);
3. the second and third renderings of the same quantity (`count`, `count_synthetic`, `count_live`), which V4 treats as different placeholders;
4. V3 ending at `.`;
5. no subject binding between "cloud" and F2/F3 values.

HANDOFF claims "They hold for any word, so new synonyms fail closed". That is not true (R3r2-02).

## 3. Proof-replay fix

**The fix (`ledger.c` `apply_proof_line`):**
```c
} else if (strcmp(client, "cloud") == 0 && strncmp(data, "syn@", 4) != 0) {
    ++proof->cloud_disclosures;
```

**Reproduced on main's binaries on C** (`01-run_proof-main-prefix.log`, using R3's `run_proof.sh` against main `e009ebf`):
```
live proof before the restart: {"since_seq":11,…,"refused":1,"cloud_disclosures":0,"verified":true}
locd 2752529 -> 3436561
replayed proof after the restart: {"since_seq":11,…,"refused":1,"cloud_disclosures":102,"verified":true}
FAIL: replay counted synthetic receipts as cloud disclosures
### exit=1
```

**Fixed on R3 on C** (`16-run_proof.log`). The sequence was:
1. a real cloud read in Sharing;
2. Unfollow;
3. seeding the synthetic week;
4. `kill_guardian`.

Output:
```
synthetic cloud receipts after the Unfollow receipt #1199: 102
locd 66588710 -> 68046884
replayed proof after the restart: {"since_seq":1199,…,"refused":1,"cloud_disclosures":0,"verified":true}
ledger after #1199: cloud receipts=102 (synthetic=102, real=0); /api/state cloud_disclosures=0
PASS PROOF-REPLAY … ### exit=0 (5 s)
```

**Can the fix hide a real disclosure? No.**
- The only writer of real `cloud` receipts is `read_location` → `cover_disclosure`. Its data is always `snprintf("%.6f,%.6f")` (exact) or `"%.1f,%.1f"` (discreet/city). It begins with a digit or `-`, never `syn@`.
- `syn@` is written only by `seed_synthetic_week` (`#ifdef TT_DEMO_BUILD`, root console command).
- Ledger lines are HMAC-chained, so nobody else can insert `syn@` lines.

**A real cloud read in Sharing, then Unfollow, is counted correctly.**
- The Sharing read (#1198) stays outside the window: `since_seq` 1199 > 1198. This is correct: the counter means "since Unfollow".
- I also tried a real cloud read *during* Unfollow (`ttctl as 220 head -c 100 /dev/location` → `Permission denied`). Proof went from `"refused":0,"cloud_disclosures":0` to `"refused":1,"cloud_disclosures":0` (`60-cloud-read-unfollow.log`).
- A real in-window disclosure is impossible by design, so live and replay both stay 0. They agree.

## 4. Full re-run on target C (R3 `59358a4`, clean ledger, one deployment)

| Suite | Exit (real) | Evidence (auditor logs) |
|---|---|---|
| build | 0 | 0 diagnostics |
| `run_ai.sh` | **0** | A1–A11 PASS; A6 `accepted=16 … ai=16 rules=3`; A10 `rules text starts 'T' / 'A' / 'A'`; `### exit=0 (23 s)` |
| `run_r3fix.sh` | **0** | `PASS R3A-07`, `R3A-06-mode`, `Q-DQ-cause-timeout`, `Q-DQ-cause-restart`, `R3A-06-obd`, `Q-DQ-last-crash`, `Q-DQ-ble-days`; `### exit=0 (35 s)` |
| `run_g1_actions.sh` | **0** | `### exit=0 (15 s)` |
| `run_c1.sh` | **0** | 25 PASS lines |
| `run_c5.sh` | **0** | restart medians (emulated, QEMU TCG): idle 66.5, http_flood 42.0, crash_in_flight 65.5, verify_in_flight 69.5 ms; `### exit=0 (250 s)` |
| `run_m2.sh` | **0** | `M2 + G1 target checks complete.` |
| `run_proof.sh` | **0** | §3 |
| `button_pty.exp` (`QNX_SSH_PORT=2224 QNX_TELEMETRY_PORT=9092`) | **0** | 13/13 `VERDICT … PASS` (B1, B2a, B2b, B2c, B3, B4, B6a, B6b, TB02-keys, CTRL-C, TB02-TSTP, TB02-QUIT, TB02-TERM) |
| contract live (`CONTRACT_URL=http://localhost:9092 CONTRACT_ALLOW_POST=1`) | **0** | `Total: 23 passed, 0 failed` |

Contract mock was not re-run. No web source changed, and R3's 22/22 mock run is consistent with this.

## 5. Q-DQ items, live on C (`30-qdq-live.log`, R3 build)

| Item | Live evidence | Status |
|---|---|---|
| `parked` out of vocab | `10-run_ai.log:228` `Q-DQ parked HTTP 422 … "word 'parked' is not in the allowed vocabulary"`; not in the 492-word list | **OK** |
| Rule text: capitals and plurals | `/api/insights` R1 `…from this car): This car's location went to the cloud service under 85 signed receipts on 7 nights between midnight and 5 am (receipts #1198 to #1304).`; R2 `An unknown tag (unknown-1) was seen on 21 trips over 4 days.`; R3 `An unknown device (uid 271) made 32 location requests; status: flagged.`; the run_ai `1 live signed receipt` is singular | **OK** (the single-receipt `receipt #N` path was not exercised) |
| `mode_request` expired cause | `{"type":"mode_request","mode":"sharing","status":"expired","seq":439,…,"cause":"timeout"}` and `…"seq":442,…,"cause":"restart"}` | **OK** |
| `last_crash` µs in `/api/state` | `"last_crash":{"latency_us":62,"e2e_latency_us":209,"ts_ms":1796661573371}`; `null` before any crash | **OK** |
| Believable BLE days | `{"tag":"unknown-1","trips_seen":21,"days":4,…}`, with BLE `days` = min(seed, 4) + whole days of CLOCK_MONOTONIC uptime | **OK, with a note** (R3r2-04) |
| `/api/facts` | `F1 count 85, nights 7, window 0–5, count_synthetic 84, count_live 1, chain_verified true`; F2 21 trips / 4 days; F3 32 requests | consistent with `/api/state` |

## Findings

**R3r2-01 · MAJOR (gate for T-AI-2) · The referee still lets AI text change a verified number's meaning: negation, hedging, approximation, subset, ranges, double count, reversed window, cross-sentence rate, misattribution**
- **Files:** `telltale/qnx/src/detect.c` `referee()` (`pre_ok`, `post_ok`, V3 sentence scope, V4 `used[]`); `vocab.h`.
- **Evidence:** §2, 30 accepted sentences, for example `"The cloud has not received 85 signed receipts on 7 nights."` and `"The cloud received 84 synthetic signed receipts and 85 signed receipts on 7 nights."` → HTTP 200 `"verified":"numbers-and-receipts"`.
- **Correction** (rules, not word patches):
  1. **No negation or modality in an insight with a value.** If any value is rendered, reject `not no nor never without` and every `n't` form (`didn't doesn't don't isn't wasn't weren't hasn't haven't can't won't aren't`), plus `might may could would should seems appears suggest suggests if whether unless`. Removing them from `vocab.h` is simpler and equivalent.
  2. **Tighten the slots.** Drop `or`, `until` and `including` from both `pre_ok` and `post_ok`. Allow `between` and `from … to` only before PH_HOUR. Reject `of` two words before a count (`part/any/last of the {count}`). Optionally remove `part`, `any` and `last`.
  3. **Count groups.** Treat `F1.count`, `F1.count_synthetic` and `F1.count_live` as one quantity: at most one per insight. The rules text already says "plus N live", so the AI does not need two.
  4. **Ordering.** If both are present, `window_start_h` must precede `window_end_h`, and `seq_from` must precede `seq_to`.
  5. **V3 across the whole insight.** If any count is rendered, a time noun (`time_words`) anywhere in the insight is rejected. Also add `count` after `same` to the reject list (or remove `same`).
  6. **Subject binding.** A sentence containing `cloud` may render only F1 values, and F2/F3 values may not share a sentence with `cloud`.
  7. Add every §2 accepted line as an `expect_reject` in `run_ai.sh` A12. Keep the five A11 controls accepted.
- **Owner:** tt-qnx-principal-claude (referee) with tt-ai-explainer-kilo (prompts).
- **Gate:** **T-AI-2 must not connect an LLM until this is re-audited.** R3 itself may merge first, since it is strictly stronger than main's referee.

**R3r2-02 · MINOR (evidence wording) · HANDOFF and the `detect.c` header overclaim the referee rules**
- **Evidence:** `HANDOFF.md` R3-FIX says "They hold for any word, so new synonyms fail closed without a vocab patch". The `detect.c` header says "the AI … may not change what it means". §2 shows both are false.
- **Correction:** say "V1–V4 constrain the value's own slot; meaning-changing operators elsewhere in the sentence are handled by R3r2-01", or update the text after R3r2-01 lands.
- R3_RESULTS itself is accurate: it says the lists "will reject unusual but harmless phrasing" and claims only the listed cases.

**R3r2-03 · MINOR (ops) · Target C (and A/B, if on main) still has the proof-replay bug until R3 merges**
- **Evidence:** §3, main `e009ebf` on C: `"cloud_disclosures":102` after `kill_guardian`.
- C was left on main as instructed. Any locd restart there (guardian kill demo, crash demo) makes "Proof it is off" show 102 locations sent.
- **Action:** merge R3 before dashboard reviewers exercise restart flows on C. Or tell them that the counter is wrong after a restart on main.

**R3r2-04 · MINOR (test) · `run_r3fix.sh` BLE-days check measures the wrong clock and prints a hard-coded "fresh boot"**
- **Evidence:** `ble_sim.c` adds `tt_ms(CLOCK_MONOTONIC) / 86400000`, which is **system** uptime. The test bounds against `/api/state` `uptime_s`, which is **tt_super** uptime (65 s here, while C had been booted since 14:59 UTC). It also prints `(fresh boot: see BootTime above)` unconditionally (`run_r3fix.sh:132`).
- After 2+ days of system uptime with a fresh deploy, the test fails falsely.
- Trips keep the simulator cadence, about 1 per 14 s: `trips_seen 21 … days 4` after ~9 min. After a day, that becomes thousands of trips "over 5 days". It is labelled simulated, but a judge may notice.
- **Correction:** bound against system uptime (`pidin info` BootTime or `clock_gettime` via a probe). Drop the hard-coded text. Optionally slow trips after the fast start, or cap them as well.

**R3r2-05 · INFO · The rules text keeps "under"**
- `R1: "…went to the cloud service under 85 signed receipts…"`. The AI vocabulary banned `under` (R3-01), but QNX's own internal template still uses it. It reads oddly.
- Suggested text: `This car's location went to the cloud service {F1.count} times…` would conflict with the units rule. Use `…went to the cloud service; QNX holds {F1.count} for it, on {F1.nights}…` or `…was sent to the cloud service ({F1.count}) on {F1.nights}…`.

## Evidence integrity

- **R3_RESULTS.md is now trustworthy.**
  - Every quoted line exists at its cited `file:line`.
  - The counts are right (25 removed, 492 words).
  - Failures are kept (`prelim-*`), and NOT RUN items are declared.
  - I reproduced every exit code and every Q-DQ value independently on a different target (C instead of B).
- The only overstatement is the HANDOFF sentence in R3r2-02.
- **No fabricated evidence was found.**

## Actions

| # | Action | Owner | Effort |
|---|---|---|---|
| 1 | Merge `tt/r3` (all AUDIT-R3 findings fixed and re-verified on C) | Captain | — |
| 2 | R3r2-01: negation/modality ban, slot tightening, count group, ordering, whole-insight V3, subject binding, A12 cases. Re-audit before T-AI-2 | tt-qnx-principal-claude | 60–90 min |
| 3 | R3r2-02: correct the HANDOFF / detect.c claim | same | 5 min |
| 4 | R3r2-03: after merge, redeploy main to A/B/C (or warn dashboard reviewers before then) | Captain / Operator | 5 min |
| 5 | R3r2-04: fix the BLE-days test clock and text; consider capping trips | tt-qnx-principal-claude | 15 min |
| 6 | R3r2-05: reword rules text R1 | same | 10 min |

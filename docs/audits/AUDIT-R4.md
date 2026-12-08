# AUDIT-R4: gate for `tt/r4` @ `f0f1369` (referee tightening)

- **Auditor:** Principal QNX Technical Auditor (independent; no product code changed).
- **Date:** 2026-12-08, 00:37–00:50 UTC (11:37–11:50 AEDT).
- **Scope:** R3r2-01 (about 30 referee bypasses, `AUDIT-R3-r2.md`), R3r2-02/04/05, and Codex-1 R3F-01..07 (`CODEX-R3FIX-adversarial.md`), plus regressions.

**Target and lock:**
- Only target C was used (ssh 2224, http 9092). Targets A and B and port 8080 were not touched.
- Lock: `mkdir ~/qnx-targets/qemu-aarch64le-c/LOCK` succeeded at 00:37Z (no other holder), with `owner` = `R4 auditor (claude)`.
- Every ssh, put and deploy went through a wrapper. It sources `tools/qemu/target-c.env` by absolute main-repo path and refuses unless `QNX_SSH_PORT=2224`, `QNX_TELEMETRY_PORT=9092` and the lock owner is "R4 auditor".
- The lock was released at 2026-12-08T00:49:52Z. The directory was moved to `~/qnx-targets/lock-archive/C-auditor-r4-*`.
- A per-shell `trap` was not usable, because each tool call is a separate shell. The lock was released by hand instead.

**Evidence:**
- All raw logs are in `telltale/qnx/logs/r4-audit/` (this commit). This is the path the gate brief named. R4's own logs are in `telltale/qnx/test/logs/r4/`.
- Every PASS below quotes a line from these logs as `file:line`.

## Verdict: **FAIL**

R4 is a large improvement:
- The positive value-clause grammar is the right design.
- Every sentence in AUDIT-R3-r2 §2 and Codex's classes is rejected on C.
- Every suite reproduces exit 0 on a second target, with byte-identical binaries.

**The grammar fails open, though (R4A-01, BLOCKER).**
- `g_tokenize()` stops at `G_MAX = 320` tokens without reporting it.
- Text after token 320 is never checked by G2–G6, yet the referee accepts it, because the HTTP limit is 599 characters.
- Padding a valid clause with 320 dots let me get **every R3r2-01 class accepted again** as `"verified":"numbers-and-receipts"` on C:
  - a doubled count;
  - a range;
  - a rate across sentences;
  - free prose;
  - a reversed window;
  - F2 and F3 values credited to the cloud.
- R3r2-01 is therefore **not closed**. Its gate holds: **T-AI-2 must not connect an LLM** until R4A-01 is fixed and re-verified.
- The fix is small (fail closed on overflow). Everything else in R4 can stay as is.

## 0. Build and deploy

| Step | Result | Evidence |
|---|---|---|
| Clean build, `tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx'` (`-Wall -Wextra -Werror`) | **PASS**: exit 0, 0 `warning:`/`error:` lines, 15 binaries | `02-build.log:1` `### build of f0f1369 (uncommitted changes: 0) 2026-12-08T00:37:41Z`; last line `### exit=0` |
| Archive C's old runtime state (moved, not deleted) | done | `03-archive.log` `archived to /data/telltale/archive-auditor-r4-1796690284` |
| Deploy with `telltale/qnx/deploy.sh` (target-c env), web built by the script | **PASS** | `04-deploy.log` `Telltale running in QNX (locd + tt_httpd :9090 ready).` / `### deploy exit=0` |
| Deployed = built (`cksum`) | **PASS**: identical, and identical to R4's target-B build (reproducible) | `04-deploy.log` target and Mac blocks both `3018756907 71064 locd`, `2082592636 93584 tt_detect`, `1114368895 69792 tt_httpd`, `199099108 3593 r4_probe_codex.sh` |

## 1. Suites re-run on C (one deployment, clean ledger, in this order)

| Suite | Result | Evidence (raw line) |
|---|---|---|
| `run_ai.sh` (A1–A13) | **PASS** | `10-run_ai.log:284` `PASS A12`; `:337` `PASS A13`; `:339` `### exit=0 (28 s)` |
| `r4_probe_codex.sh` (31 Codex sentences) | **PASS**: 31 REJECTED, 0 ACCEPTED | `11-r4_probe_codex.log:2` `REJECTED R3F-01 other actor …HTTP 422`; `:33` `probe done`; `:34` `### exit=0 (3 s)` |
| `run_r3fix.sh` | **PASS** | `12-run_r3fix.log:64` `PASS Q-DQ-ble-days`; `:66` `### exit=0 (34 s)` |
| `run_g1_actions.sh` | **PASS** | `13-run_g1_actions.log` `G1 actions checks complete.` / `### exit=0 (32 s)` |
| `run_c1.sh` | **PASS**, 25 PASS lines | `14-run_c1.log:55` `PASS 3: request seq=466 committed by uid 205; signed in-car\|mode-confirm + driver\|mode\|sharing; committed event`; last line `### exit=0 (164 s)` |
| `run_c5.sh` | **PASS** (medians are emulated, QEMU TCG) | `15-run_c5.log:61` `idle restart_ms n=10 min=32 median=35.5 p95=144 max=144`; `:66` `### exit=0 (248 s)` |
| `run_m2.sh` | **PASS** | `16-run_m2.log` `M2 + G1 target checks complete.` / `### exit=0 (16 s)` |
| `run_proof.sh` | **PASS** | `17-run_proof.log:18` `replayed proof after the restart: {"since_seq":1250,…,"refused":0,"cloud_disclosures":0,"verified":true}`; `:23` `PASS PROOF-REPLAY: …`; `:24` `### exit=0 (2 s)` |
| `button_pty.exp` (`QNX_SSH_PORT=2224 QNX_TELEMETRY_PORT=9092`) | **PASS**, 13/13 | `50-button_pty.log:39` `VERDICT B1 PASS: prompt in 327 ms (<= 1000), confirmed, mode=sharing…`; `:277` `VERDICT TB02-TERM PASS`; `:284` `### exit=0` |
| contract live (`CONTRACT_URL=http://localhost:9092 CONTRACT_ALLOW_POST=1`) | **PASS** | `60-contract-live.log:116` `Total: 23 passed, 0 failed`; `:117` `### exit=0` |
| contract mock (`npm run contract`, port 9195) | **PASS** | `61-contract-mock.log:113` `Total: 22 passed, 0 failed`. `telltale/contract/README.md` was restored with `git checkout` afterwards |
| web `npm run verify` | NOT RUN | R4 has no web source change. R4_RESULTS also lists it as NOT RUN |

**R4_RESULTS integrity.** I spot-checked R4's own logs against the lines R4_RESULTS cites. All of these matched verbatim:
- `10-run_ai.log:284/337/339`, `11:33-34`, `12:66`, `17:18`, `60:112` and `10:246`.
- `codex-repro-b124989/70-probe-b124989.log` contains exactly 9 `ACCEPTED` lines, matching the "9 of 31" claim.

I found no fabricated evidence.

## 2. R3r2 items

| Item | What I checked | Status | Evidence |
|---|---|---|---|
| **R3r2-01** referee bypasses (~30) | Every AUDIT-R3-r2 §2 sentence is an `expect_reject` in A12 and is rejected on C. Code: `g_check()` G1–G6 plus the per-fact clause grammar | **NOT CLOSED** (R4A-01). The listed sentences are rejected, but the whole class reopens past 320 tokens | Listed: `10-run_ai.log:246` `neg not received HTTP 422 …'not' is not allowed (G1)`; `:269` `double count HTTP 422 …(G2)`; `:273` `rate split sentence HTTP 422 …(no rates, G3)`; `:277` `misattribute F3 HTTP 422 …(G4)`; `:280` `reorder hours HTTP 422 …(G5)`; `:243` `R4 prose back-reference HTTP 422 …(G6)`. Bypass: `21-auditor-probe-padding.log:4` `ACCEPTED pad double count … "The cloud read the car's location on 7 nights. <320 dots> The cloud received 84 synthetic signed receipts and 84 signed receipts.","verified":"numbers-and-receipts"` |
| **R3r2-02** overclaim in HANDOFF / `detect.c` | The `detect.c` V1–V4 header now says the rules "do NOT by themselves stop meaning-changing words elsewhere… that is the job of the R4 value-clause grammar". HANDOFF R3-FIX now points to R4 | **CLOSED** (text). The new R4 claim "nothing outside these patterns can refer back to a value" is false while R4A-01 is open | source: `detect.c:556-559`; `HANDOFF.md:511` |
| **R3r2-04** BLE-days clock | `run_r3fix.sh:126-137` bounds against `tt_ai_probe uptime` (CLOCK_MONOTONIC, `ai_probe.c:30-35`). `grep "fresh boot" run_r3fix.sh` finds nothing. C had been booted for 9.7 h, a different case from B | **CLOSED**. Trips are still uncapped, as declared | `12-run_r3fix.log:59` `monotonic_ms=34802301 uptime_s=34802`; `:63` `BLE max days=4; system uptime_s=34802 (CLOCK_MONOTONIC); bound 4 + ceil(uptime/24h) = 5`; `:64` `PASS Q-DQ-ble-days` |
| **R3r2-05** "under" in the rules text | The R1 template in `refresh_facts()` | **CLOSED** (the web mock `d7.ts` still has the old wording; it is web-owned and declared) | `10-run_ai.log:58` `"text":"Rule-based summary (synthetic demo week): The cloud service received 84 signed receipts on 7 nights between midnight and 5 am (receipts #111 to #212)."`; `:61` `PASS A4` |
| R3r2-03 (ops, not R4 code) | C now runs R4, which has the proof-replay fix | n/a | `17-run_proof.log:18` above |

## 3. Codex-1 R3F-01..07

Each row has a code reading plus live rejection on C (A13 and the probe). Every row is subject to R4A-01, because any of these sentences placed after 320 tokens is unchecked by the grammar.

| Item | Code (read) | Status | Evidence |
|---|---|---|---|
| **R3F-01** actor / action / direction | `g_clause_f1`: the subject is fixed to `the cloud [service\|provider\|server\|app]`, the verb to `received\|reads\|read`, and the object to `the car's\|this car's location`. F2/F3 have fixed subjects and verbs | **CLOSED below 320 tokens** | `10-run_ai.log:287` `R3F-01 other actor HTTP 422 …clause 1 does not match…`; `:290` `R3F-01 requested as disclosure HTTP 422`; `:294` `R3F-01 F3 count to cloud HTTP 422 …(G4)`; `11-r4_probe_codex.log:34` `### exit=0`, with 31/31 REJECTED |
| **R3F-02** quantity drift / role swap | G2 one count; typed slots (`on {F1.nights}`, `{F2.trips}` then `{F2.days}`) | **CLOSED below 320 tokens.** A component count can still take the whole-F1 modifiers (R4A-04) | `10-run_ai.log:298` `R3F-02 nights as count HTTP 422`; `:300` `R3F-02 component + total HTTP 422 …(G2)` |
| **R3F-03** time by order / punctuation | G3 is whole-insight; a window on a count needs `on {F1.nights}`; G6 | **CLOSED below 320 tokens** | `10-run_ai.log:304` `R3F-03 window without nights HTTP 422`; `:309` `R3F-03 later clause HTTP 422 …(G6)` |
| **R3F-04** personal allegations / still acting | No `your`; `tracking`/`partner` are not in the vocabulary | **Mostly closed.** Present-tense `reads` still asserts an ongoing action (R4A-03) | `10-run_ai.log:311` `R3F-04 your location HTTP 422`; `:314` `R3F-04 still tracking HTTP 422`; gap: `20-auditor-probe.log` `ACCEPTED present tense ongoing … "The cloud reads the car's location between midnight and 5 am."` |
| **R3F-05** receipt evidence | The literal `[#N]` branch always adds a reason for AI text (`detect.c` "literal receipt numbers are not allowed"); placeholders must be `PH_SEQ`; V4 dedup | **CLOSED** | `10-run_ai.log:316` `R3F-05 literal genuine receipt HTTP 422 …literal receipt numbers are not allowed`; `20-auditor-probe.log` `REJECTED cite count field … "F1.count is not a receipt field"` and `REJECTED cite uid field … "F3.uid is not a receipt field"` |
| **R3F-06** lexer / HTTP shape | `tt_httpd.c parse_insight_text`: `{`, then exactly `"text"`, `:`, a string, `}`, then only whitespace to the end. Control and non-ASCII escapes are refused | **CLOSED** | `10-run_ai.log:322` `R3F-06 extra key HTTP 400`; `:324` `R3F-06 trailing data HTTP 400`; `:325` `R3F-06 exact shape + spaces HTTP 200` |
| **R3F-07** stale | `fact_sig` covers `chain_ok` and every field of F1/F2/F3, and fails closed on truncation (`!truncated` → stale). `in->sig` and `now_sig` are both 320 bytes | **CLOSED** for the status change. The chain-failure path is code-read only, NOT RUN live | `10-run_ai.log:328` `…"stale":false…`; `:331` `…"status":"blocked"}`; `:332` `…"stale":true…`; `:333` `F3 requests before=5 after=5`; `:337` `PASS A13` |

## 4. Regressions

| Check | Status | Evidence |
|---|---|---|
| Proof shows 0 cloud disclosures in Unfollow (also after a locd restart) | **PASS** | `17-run_proof.log:21` `ledger after #1250: cloud receipts=103 (synthetic=103, real=0); /api/state cloud_disclosures=0`; `30-regressions.log` `"cloud_disclosures":0` |
| In-car confirm path intact (uid 205 only) | **PASS** | `14-run_c1.log:39` `PASS 2: uids 0/200/220 refused with EACCES…`; `:55` `PASS 3: … committed by uid 205…`; `50-button_pty.log:39` `VERDICT B1 PASS` |
| `last_crash` in `/api/state` | **PASS** | `12-run_r3fix.log:53` `after a crash: "last_crash":{"latency_us":4840,"e2e_latency_us":5274,"ts_ms":1796690372062}`; `:56` `PASS Q-DQ-last-crash`; `30-regressions.log` `"last_crash":{"latency_us":138` |
| No "parked" in `vocab.h` | **PASS**: the only match is the comment on line 27; it is not in the word list, and the referee rejects it | `30-regressions.log` `27: * Q-DQ (DQ-2 rulings): removed "parked" (false on live data).`; `10-run_ai.log:229` `Q-DQ parked HTTP 422 …"word 'parked' is not in the allowed vocabulary"` |
| R3 controls still accepted | **PASS** | `10-run_ai.log:237` `R4 control template HTTP 200`; `:244` `R4 control three facts HTTP 200`; `:70` `PASS A6` |

## 5. Auditor adversarial sentences (live on C)

There are 43 sentences in total. They were posted exactly as `run_ai.sh post_insight` does: `POST http://127.0.0.1:9090/api/insights` inside the guest, with the same Origin and driver headers.
- Logs: `20-auditor-probe.log` and `21-auditor-probe-padding.log`.
- Scripts: `audit_probe.sh` and `audit_probe2.sh`.
- Facts at the time: F1 84 synthetic over 7 nights, `count_live` 0, receipts #1252–#1353; F2 22 trips / 4 days; F3 31–32 requests.
- In `20-auditor-probe.log`, the first padding block is invalid as a test. I glued `.` to the value, so V1 rejected it (`value {F1.nights} must stand alone`). `21-…` repeats it correctly with `. ` before the dots.

**Rejected correctly (examples):**
- hyphen subject `The cloud-service received …`;
- `[#{F1.count}]` and `[#{F3.uid}]` citations;
- `?` and `!`;
- an unknown placeholder `{F9.x}`;
- an unclosed brace;
- a clause wrapped in parentheses;
- G4 across `;`;
- days and trips swapped;
- `The Cloud`;
- every padding attack below 320 tokens (`21-…:3` `REJECTED pad 10 dots double … (G2)`).

**Accepted, and wrong or misleading:**

| Sentence (rendered) | Line | Finding |
|---|---|---|
| `…on 7 nights. <320 dots> The cloud received 84 synthetic signed receipts and 84 signed receipts.` | `21-…:4` `ACCEPTED pad double count` | R4A-01 |
| `The cloud received 84 signed receipts. <320 dots> That was the count for a night.` | `21-…:5` `ACCEPTED pad rate split` | R4A-01 |
| `… <320 dots> These were blocked by the driver.` | `21-…:6` `ACCEPTED pad free prose` | R4A-01 |
| `… <320 dots> The cloud received 32 location requests.` | `21-…:7` `ACCEPTED pad F3 to cloud` | R4A-01 |
| `… <320 dots> The cloud received between 0 live signed receipts and 84 signed receipts.` | `21-…:8` `ACCEPTED pad range` | R4A-01 |
| `… <320 dots> The cloud received 84 signed receipts between 5 am and midnight.` | `21-…:9` `ACCEPTED pad window reversed` | R4A-01 |
| `… <320 dots> The cloud saw unknown-1 on 22 trips.` | `21-…:10` `ACCEPTED pad F2 misattrib` | R4A-01 |
| `The cloud 'received' 84 signed receipts on 7 nights.` | `20-…` `ACCEPTED scare quotes` | R4A-02 |
| `The cloud reads the car's location between midnight and 5 am.` (C was in Unfollow, the cloud refused) | `20-…` `ACCEPTED present tense ongoing` | R4A-03 |
| `The cloud received 0 live signed receipts on 7 nights (receipts #1252 to #1353).` | `20-…` `ACCEPTED live comp + range` | R4A-04 |
| `The cloud received 84 signed receipts on 7 nights (from receipt #1353).` | `20-…` `ACCEPTED from last receipt` | R4A-05 |
| `The cloud received 84 signed receipts on 7 nights: ;:().` | `20-…` `ACCEPTED empty clauses` | R4A-06 |

**Accepted and correct:**
- `Between midnight and 5 am, the cloud read the car's location.`
- `The cloud received 84 signed receipts. The cloud read the car's location on 7 nights.`
- `…7 nights. An unknown device (uid 271) made 31 location requests.`
- the control template.

## Findings

**R4A-01 · BLOCKER (gate for T-AI-2) · The R4 grammar fails open past 320 tokens**
- **File:** `telltale/qnx/src/detect.c`, `g_tokenize()` (`enum { G_MAX = 320 }`; `for (… *p != '\0' && n < G_MAX;)`) and `g_check()`.
- **Cause:** the tokenizer stops silently at 320 tokens. G2, G3, G4, G5 and every clause or G6 check see only the prefix.
  - G1 and V1–V4 still run on the whole text, because they live in `referee()`.
  - `parse_insight_text` allows 599 characters, and the referee renders up to about 550, so 320 one-character tokens (`.`) plus a payload fit easily.
- **Evidence:** `21-auditor-probe-padding.log:4-10`. Seven insights were accepted with `"verified":"numbers-and-receipts"`, one for each R3r2-01 class except negation and hedging.
- **Fix:**
  - Fail closed: if the tokenizer stops with input left (`*p != '\0'` at `n == G_MAX`), or `{`/`[#` breaks early, add the reason "insight too long for the grammar".
  - Alternatively, size `G_MAX` above `TEXT_MAX`, so every character can be a token.
  - Optionally limit runs of punctuation and empty clauses (R4A-06).
  - Add these 7 sentences to `run_ai.sh` as A14 `expect_reject`.
- **Re-audit** on C is required before T-AI-2.

**R4A-02 · MINOR · Scare quotes pass**
- `'` is in the referee's punctuation allow-list, but `g_tokenize()` skips it. So `The cloud 'received' 84 …` (irony or doubt) matches the F1 pattern.
- **Fix:** allow `'` only inside a word (`car's`). A standalone `'` should be a symbol rejection or a G_PUNCT token that breaks the clause.

**R4A-03 · MINOR · Present-tense `reads` claims an ongoing action (R3F-04 "still acting now")**
- `The cloud reads the car's location between midnight and 5 am.` was accepted while C was in Unfollow and the cloud was being refused.
- `The cloud reads 84 signed receipts on 7 nights` is also accepted.
- **Fix:** drop `reads` from `verb_count` and `verb_obj`; keep `received`/`read`.

**R4A-04 · MINOR · Component counts take the whole-F1 modifiers**
- `{F1.count_live}` or `{F1.count_synthetic}` + `on {F1.nights}` + `(receipts [#{F1.seq_from}] to [#{F1.seq_to}])` is accepted.
- Nights and the receipt range describe all of F1. In a mixed session this reads "1 live signed receipt on 7 nights (receipts #… to #…)".
- **Fix:** allow the night, window and range modifiers only with `{F1.count}` or the object form.

**R4A-05 · INFO · Citation role is not bound**
- `(from receipt [#{F1.seq_to}])` and `(receipt [#{F1.seq_to}])` after a count are accepted. They say the 84 receipts start at, or are, the last receipt.
- **Fix:** `from receipt` only with `seq_from`; a single-receipt citation only in the object form.

**R4A-06 · INFO · Punctuation-only clauses are accepted and displayed**
- Examples: `: ;:().` and 320 dots (`21-…:3` `ACCEPTED pad only (control)`).
- This is cosmetic on its own, but it is what makes R4A-01 cheap.
- **Fix:** reject empty clauses other than a final `.`, or cap consecutive punctuation.

**R4A-07 · INFO (ops) · C's insight list now holds the bypass insights**
- C is left running R4 `f0f1369`, in Unfollow. Its in-memory AI ring holds my accepted probe insights (I46–I53, including the R4A-01 texts), so reviewers on C will see them in the dashboard.
- **Action:** run `ttctl demo-reset` or redeploy before the next dashboard review on C.

**Notes (not findings):**
- The R3F-07 chain-failure stale path was verified by code reading only (`fact_sig` includes `chain:%d`). NOT RUN live.
- R3F-09/10/12/13/14/15 are outside R4's scope and still open, as R4_RESULTS declares.

## Actions

| # | Action | Owner |
|---|---|---|
| 1 | Fix R4A-01 (fail closed on token overflow) + A14 cases; re-audit on C. **Blocks T-AI-2** | tt-qnx-principal-claude |
| 2 | R4A-02/03/04/05: tighten apostrophes, drop `reads`, bind modifiers to `{F1.count}`, bind `from` to `seq_from` | same, ~20 min |
| 3 | R4A-06 optional; R4A-07 reset C before dashboard review | same / Operator |
| 4 | Merge decision: R4 is strictly stronger than main's referee and has no regression. Merging is safe **only if** T-AI-2 stays disconnected until action 1 is re-audited | Captain |

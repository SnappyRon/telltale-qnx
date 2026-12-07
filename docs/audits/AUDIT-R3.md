# AUDIT-R3: gate audit of `tt/r3` @ `05ae774` (G3a round-3 + C5 actions)

- **Auditor:** tt-principal-auditor-claude (Principal QNX Technical Auditor)
- **Date:** 2026-12-07, 10:47–11:03 UTC (21:47–22:03 AEDT)
- **Target:** C only (ssh 2224, http 9092). The safe lock was taken (`LOCK/owner` = this auditor), every ssh/deploy went through a wrapper that sources `tools/qemu/target-c.env` by absolute path and refuses unless `QNX_SSH_PORT=2224`, `QNX_TELEMETRY_PORT=9092` and the lock owner is this auditor. Targets A and B were not touched. The lock is released.
- **Builds (all from `git archive`, built with `tools/qnx-docker.sh 'make -C telltale/qnx'`):** `8715134` (main at merge), `05ae774` (R3), `1131cb4` (main now). Each one: exit 0, 0 diagnostics (`-Wall -Wextra -Werror`), 15 binaries. Main's QNX tree is the same at `8715134` and `1131cb4` (`git diff --stat 8715134 1131cb4 -- telltale/qnx qnx_core tools` is empty).
- **Runtime state:** every run started from a clean ledger (the old state moved to `/data/telltale-archive-audit-r3-*`, nothing deleted).
- **End state:** C runs **main `1131cb4`** (QNX + web), with a clean ledger seeded by `ttctl seed-week 7` (F1 = 84 / 7 nights).
- **Note:** the R3 worktree has an uncommitted change to `telltale/contract/README.md`, which is a mock-run artefact.

## Verdict: **FAIL**

Most of the product code in R3 is correct and better than main:
- the vocabulary trim;
- `a`/`an`/`per` after a value;
- the punctuation allow-list;
- ASCII fail-closed;
- EBUSY → 409;
- capitalization;
- the SSE insight fields;
- the product suites (g1, c1, c5, m2), `button_pty` 13/13, and contract mock 22/22 all pass on C.

R3 cannot merge yet, for three reasons:

1. **The A6 failure is a regression R3 caused, not "pre-existing on main"** (BLOCKER, R3A-01). The R3 suite `run_ai.sh` has never passed end to end. Four more failures past A6 are hidden behind it.
2. **`R3_RESULTS.md` reports output the committed code cannot produce, and fixes that are not in the code** (R3A-02).
3. **The referee is still bypassable** with a minus sign, rate nouns outside `unit_words`, a hyphen, and quantifier synonyms (R3A-03). Per G3a round 3, R3-01 must be closed before T-AI-2 connects an LLM.

All fixes are small (about 2–3 h). Re-audit on C after they land.

## 1. A6: the truth

**What A6 tests (G3a-05).** It posts 16 long, quote-heavy insights. JSON escaping of `"` inflates each one. Then it checks that `GET /api/insights` still returns HTTP 200 with all 16 AI insights plus the rules insights, instead of a truncated or blanked list.

**Main `8715134`, on C, clean ledger:**
```
===== A6. G3a-05: long insights never blank the list =====
16 long, quote-heavy insights accepted=16; GET /api/insights HTTP 200: ai=16 rules=3 (9994 bytes)
PASS A6
... run_ai.sh exit=0 (A1–A9 PASS)
```

**R3 `05ae774`, on C, clean ledger, 10 minutes later:**
```
16 long, quote-heavy insights accepted=0; GET /api/insights HTTP 200: ai=1 rules=3 (1379 bytes)
FAIL: insights list blanked or truncated
run_ai.sh exit=1
```

**Cause.** R3's own referee rejects A6's input:
```
A6-text-on-R3  HTTP 422 {"accepted":false,"reasons":["symbol '\"seen\" under {F1.count}; \"seen' is not allowed (punctuation allow-list)", ..., "word 'under' is not in the allowed vocabulary", ...
```
R3 removed `"` from the allow-list and `under` from the vocabulary. The failure is therefore **different from main** (main passes), so it is a regression of the gate suite.

**Does it matter for the demo?** The product guarantee still holds. My variant uses an allowed text, `(seen) on {F1.count}; ` ×10, with nothing else changed. On R3 it gives `accepted=16 … ai=16 rules=3 (9192 bytes) PASS A6`. Since `"` and `\` are now rejected, the escape inflation A6 was built for can no longer happen through the AI path.

It is not demo-visible. But the gate suite fails, and the result document misattributes the failure. Filed as **R3A-01 (BLOCKER)**.

## 2. Item-by-item: fixed in code?

| Item | Status | Evidence |
|---|---|---|
| vocab.h removals (R3-01/02/03) | **FIXED**: all 30 requested words are gone. The count is wrong: **33** words were removed, not 29 | `comm` of the two vocab lists: `above actually another anyone approximate approximately around below beyond clear clearly demo each evidence following least less live more much over real she simulated someone synthetic than under up upload uploaded watch within`. `following` (allowed by the audit), `upload` and `uploaded` are undocumented in the `vocab.h` header and in R3_RESULTS |
| `a`/`an`/`per` keep `after_value` | **FIXED**, narrowly (see R3A-03) | `detect.c`: `if (!(wl <= 3 && (strcmp(lw, "a") == 0 \|\| strcmp(lw, "an") == 0 \|\| strcmp(lw, "per") == 0))) after_value = false;` Live: `{F1.count} a night` → 422 `unit 'night' after a rendered value` |
| Punctuation allow-list | **FIXED**, but `-` is a hole (R3A-03) and the reason text is malformed (R3A-08) | `if (!isalpha(ch) && !isdigit(ch) && ch != ' ' && ch != '\t' && ch != '.' && ch != ',' && ch != ';' && ch != ':' && ch != '\'' && ch != '(' && ch != ')' && ch != '-') { REASON("symbol '%.30s' is not allowed (punctuation allow-list)", p);` Live: `> ~ ! ? / # [ ] \` "` are all 422 |
| C5-01: strings before fork, async-signal-safe child | **PARTLY**. `path`, `descriptor` and `option` are now built before `fork()` (`/* C5-01: prepare strings before fork … */`). The child's error paths still call `perror`, `fprintf(stderr, …strerror…)` and `dprintf(err_log_fd, … strerror(errno))`, which are not async-signal-safe. The audit asked for `write(err_log_fd, …)` | R3A-05 |
| C5-02: `sup_lock` around web-thread event writes | **NOT FIXED** (claimed fixed) | R3A-04 |
| C5-03: checked return codes | **PARTLY**. The main-loop and new web-loop lock/unlock and `pthread_sigmask` are checked. Still `(void)`: 10× `pthread_mutex_lock`/`unlock` in `handle_super_msg` (`tt_super.c:545,554,571,576,579,584,614,619,632,636`), `(void)sigemptyset(&block); (void)sigaddset(...)` ×3, `(void)pthread_attr_destroy(&attr);`. No HANDOFF exception note (HANDOFF.md is unchanged in R3) | R3A-05 |
| EBUSY → 409 | **FIXED, verified live** | `tt_httpd.c`: `if (errno == EBUSY) { res->http_code = 409; …"Another request is waiting for the in-car button."`. On C, a mode request held, then `obd_unblock` → `{"error":"busy","message":"Another request is waiting for the in-car button."}HTTP409` |
| slog2 for held/confirmed/expired/cancelled | **PARTLY** | R3A-06 |
| ttctl refusal message | **Code present, but unreachable** for a wrong uid | R3A-07 |
| Capitalization (R3 item 9) | **FIXED, verified live** | rules text on C: `"Rule-based summary (synthetic demo week, plus 1 live signed receipt from this car): This car's location…"`. The A10 test that checks it is broken (R3A-01) |
| SSE insight event fields | **FIXED, verified live** | `events.jsonl` on C: `{"type":"insight","id":"I3","source":"ai","facts":"F1","synthetic":true,"evidence":"signed-receipts","text":"The cloud reads 84 signed receipts on 7 nights (from receipt #113)","ts_ms":…,"chain_head":1066,"receipts":"#113-#214","stale":false}` |
| R3-06 A9 (time-of-day, trap) | **FIXED** in intent; side effects in R3A-09 | Live: `after a next-day demo-reset + seed: F1 nights=7 count=84 live=0`, `PASS A9`. I ran it at 21:50 AEDT, so the 00:00–05:00 window was not exercised |

## 3. Referee bypass trials (live on C, R3 build, F1 = 84 / 7 nights)

All of these were posted via `POST /api/insights`, as the target-C rule allows. The full log has 100 cases (`~/qnx-audit-r3/bypass-r3.log`, outside the repo). Everything below was **accepted with `"verified":"numbers-and-receipts"`**:

```
punct minus          HTTP 200 … "text":"The cloud received -84 signed receipts."
ph json escape minus HTTP 200 … "text":"The cloud received -84 signed receipts."   (-)
punct dash dash      HTTP 200 … "text":"The cloud received --84 signed receipts."
rate a week          HTTP 200 … "text":"The cloud received 84 signed receipts a week."
rate an hour         HTTP 200 … "text":"The cloud received 84 signed receipts an hour."
rate a journey/drive/evening/morning   HTTP 200 (same pattern)
rate the night       HTTP 200 … "84 signed receipts the night."
rate a given night   HTTP 200 … "84 signed receipts a given night."
rate a late night    HTTP 200 … "84 signed receipts a late night."
rate in a night      HTTP 200 … "84 signed receipts in a night."
rate dash a night    HTTP 200 … "84 signed receipts - a night."
rate dash night      HTTP 200 … "84 signed receipts-night."
syn about / close to / near / some / only / just     HTTP 200 … "received about 84 signed receipts." etc.
syn a further / a full / even / possibly / likely / past / toward / a high / an exact   HTTP 200
syn again            HTTP 200 … "The cloud received 84 signed receipts again."
syn double placeholder HTTP 200 … "The cloud received 84 signed receipts and then 84 signed receipts."
syn added            HTTP 200 … "The cloud added 84 signed receipts to 84 signed receipts."
punct decimal        HTTP 200 … "The cloud received 84 signed receipts.84 signed receipts."
honesty verified     HTTP 200 … "This is verified: 84 signed receipts."
accuse they          HTTP 200 … "They saw your location: 84 signed receipts."
```

**Correctly refused (sample):**
- `each/EACH/Each/eAch`, `OVER`, `real` at sentence start, `at most`, `nearly`, `almost`, `every`, `all`, `many`, `plus`, `he`, `stalker`, `following`, `x`, `I`;
- `a trip`, `a day`, `(a night)`, `: a night`, `. Night after night`, `, night after night`, `A night`, `an a night`, `\t a night`;
- `/night`, `%`, `#`, `[ ]`, backtick, `"`, `!`, `?`;
- placeholders: unknown `{F1.total}`, nested, unterminated, empty `{}`, stray `}`, glued `un{F1.count}`, `{F1.seq_from} receipts`.

**Unicode and homoglyphs fail closed.** All of these → `HTTP 400 Expected {"text":"..."} (ASCII, <= 600 chars)`:
- raw Cyrillic `а`, fullwidth `ａ`, raw U+2212 minus;
- `а`, `−`, ` `, `\u0000`.

`{…}` decodes to a real placeholder, which is harmless. `a night` is caught as a unit after a value.

Filed as **R3A-03 (MAJOR)**.

## 4. Re-run on target C (R3 build, clean ledger, one deployment, suites in R3_RESULTS order)

| Suite | Exit (real) | Notes |
|---|---|---|
| build (`05ae774`) | 0 | 0 diagnostics |
| deploy | 0 | `Telltale running in QNX (locd + tt_httpd :9090 ready).` |
| `run_ai.sh` | **1** | A1–A5 PASS; **A6 FAIL** (R3A-01) |
| `run_ai.sh`, auditor variant (8 test lines patched, see R3A-01) | 1 | A1–A9 PASS, all 34 R3 cases rejected as intended; **A10: `syntax error: "$first" missing expression operator`** |
| `run_g1_actions.sh` | 0 | |
| `run_c1.sh` | 0 | 25 PASS lines |
| `run_c5.sh` | 0 | restart median: idle 52.0, http_flood 36.5, crash_in_flight 59.5, verify_in_flight 66.5 ms |
| `run_m2.sh` | 0 | `M2 + G1 target checks complete.` |
| `button_pty.exp` (QNX_SSH_PORT=2224, QNX_TELEMETRY_PORT=9092) | **0** | 13/13 PASS: B1, B2a, B2b, B2c, B3, B4, B6a, B6b, TB02-keys, CTRL-C, TB02-TSTP/QUIT/TERM |
| contract mock (`PORT=9196`) | 0 | 22/22 |
| contract live (`CONTRACT_URL=http://localhost:9092 CONTRACT_ALLOW_POST=1`) | **1** | **21/22**. `✗ POST /mock/in-car-confirm → 404 (no mock routes on QNX): HTTP 405, expected 404`. Main `1131cb4` live on C gives the same 405 (so it is pre-existing; main's run also failed `insights (accepted)` on an unseeded ledger). SSE: 22 events, 22 valid |

R3_RESULTS claims contract-live 22/22 and `run_ai` "A10 capitalization PASS". Neither is reproducible on C.

## 5. Wording: "in-car button"

- The project's never-claim list (D8) bans "physical button", "only the driver", "protects against coercion" and (D10) "root access". "In-car button" itself is approved wording: D8/D10 Errata ("needs the in-car button"; "the QNX console stands in for the in-car button"), and DQ-1 W12 moved only the web *acknowledgement* to "in-car control".
- **`ttctl`: "Refused: only the in-car button (uid 205) can confirm" is a mild overclaim.** locd checks an *identity*, `if (uid != TT_HMI || ocb->uid != TT_HMI)`, not a button. Any root process can become uid 205; `ttctl confirm` itself does (`if (geteuid() == 0 && tt_set_identity(TT_HMI) == -1)`). So "only the … button can confirm" contradicts the "root is trusted and can confirm" errata. It is also inconsistent with `tt_button`'s audited text ("Only the in-car control identity (uid 205) may confirm").
  - **Recommended exact text:** `Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.`
- **slog2 prompt**, `[Telltale] Turn tracking back on (sharing)? Request #N. In-car button: ttctl confirm  (expires in 15 s)`. This is the Deputy-approved CONFIRM-WORKFLOW C-1 wording and not an overclaim: it names a command, not a person or a physical device.
  - Recommended for one vocabulary with the web: `… Confirm from the in-car control: ttctl confirm (expires in 15 s)`.
  - Outcome lines per C-1: `[Telltale] Request #N confirmed by the in-car control (uid 205)` / `… expired, nothing changed` / `… cancelled`.
- **`tt_httpd` 409 message**, "Another request is waiting for the in-car button." This is acceptable (same as the audited web S9 text). Optionally use "…waiting for the in-car control." to match W12.
- **Minor:** `Request to turn tracking back on (discreet)` mis-describes a move to *discreet*. Use `Request #N (switch to discreet) cancelled`.

## Findings

**R3A-01 · BLOCKER · `run_ai.sh` (the R3 gate suite) fails at A6 on R3 and passes on main: the failure comes from R3, not before it. Four more R3-caused failures hide behind it**
- **File:** `telltale/qnx/test/run_ai.sh`.
- **The failures:**
  - **A6** `long="$long\\\"seen\\\" under {F1.count}; "` (rejected: `"` and `under`);
  - **A7 R2b control** `"The cloud reads {F1.count} under {F1.nights} …"` → `HTTP 422 … "word 'under' is not in the allowed vocabulary"`;
  - **A7 R2-02** (480 `\"`, `-gt 1100`): with `"` now banned, the >1100-byte verdict cannot be produced. With 480 `'` I got `HTTP 200, 749 bytes, ends with …}}` (complete, not truncated);
  - **A7 R3 symbol cases** expect `"symbol '>' is not allowed (punctuation allow-list)"`, but the code prints `symbol '>{F1.count}.' …` (R3A-08);
  - **A10** uses `[[ "$first" =~ ^[A-Z]$ ]]` under `#!/bin/sh`. QNX's sh: `syntax error: "$first" missing expression operator`.
- **Evidence:** §1, and §4 row 3. Main `8715134` on C: `exit=0`, `PASS A6`.
- **Correction:**
  1. A6: use allowed text (for example `(seen) on {F1.count}; `), keeping the "list never blanked" assertion.
  2. R2b control: `under` → `on`.
  3. R2-02: use `'` padding and assert a complete verdict (`}}`, labels) with a threshold derived from the input, or drop the size threshold.
  4. Fix the symbol expectation together with R3A-08.
  5. A10: POSIX `case "$first" in [A-Z]) ;; *) fail …; esac`.
  6. Re-run the full suite on B/C to exit 0.
- **Owner:** tt-ai-explainer-kilo.

**R3A-02 · MAJOR (evidence integrity) · R3_RESULTS.md reports output and fixes that are not in the committed code**
- **Evidence:**
  - Quoted output `"symbol '>' is not allowed (punctuation allow-list)"`: the code (`REASON("symbol '%.30s' …", p)`) prints `symbol '>{F1.count}.' …` on C.
  - "34 new R3 rejections PASS" and "A10 capitalization PASS" are listed for a `run_ai` run that the same table says failed at A6. `set -e` + `fail` exits at A6, so A7–A10 cannot have run. A10 is a syntax error on QNX.
  - The slog example `"… seq 213 committed"`: no code path logs a commit (`end_pending` is not called by `confirm_pending`; R3A-06).
  - "slog2 registered via `slog2_register("telltale_console", …)` before `procmgr_ability()`": there is no `slog2_register` anywhere in `src/` (`grep -rn slog2_register` is empty). The records go to the default `slog` buffer.
  - "C5-02: `sup_lock` around web thread's event-log writes": false (R3A-04).
  - "Documented in HANDOFF.md: `ttctl as 205 confirm`": HANDOFF.md is not modified on `tt/r3` (`git diff 8715134..05ae774 --stat`).
  - "contract-live 22/22": 21/22 on C (pre-existing 405).
  - "Contract live test validates the SSE [insight] event": the R3 block posts the insight *before* `fetchSSE` opens (`validate-contract.ts` ~l.566–590), so that event is never sampled. I verified the event shape directly instead (§2).
  - "Total words removed: 29": 33.
- **Why it matters:** the document says "Real output only — no fabrication". The project rule is "don't claim features that don't work". Gate decisions rely on these files.
- **Correction:** rewrite R3_RESULTS from a real run on the final commit, pasting raw logs only. Mark anything not run as NOT RUN. Remove the false claims above.
- **Owner:** tt-ai-explainer-kilo. The Captain should treat this agent's results documents as unverified until re-audited.

**R3A-03 · MAJOR · The referee still lets the AI change a QNX number's meaning: minus sign, rate nouns, hyphen, and quantifier synonyms**
- **File:** `detect.c` `referee()`; `vocab.h`; `unit_words[]`.
- **Evidence:** §3 (`-84 signed receipts`, `84 signed receipts a week / an hour / the night / - a night / -night`, `about / close to / some / only / a further / again 84 signed receipts`, a doubled placeholder). `-84` is a number QNX did not supply, which breaks the core claim.
- **Correction:**
  1. Reject `-` directly before `{` or `[#`. Better: allow `-` only between two letters (`next_token`-style), and keep `after_value` across it like the other punctuation.
  2. Directly after a rendered count (and after `a`/`an`/`per`/`the`/`in`/`on`), reject any time or trip noun. Add `week weeks hour hours evening evenings morning mornings journey journeys drive drives period` to `unit_words`.
  3. Simplest rule: reject the articles `a`/`an`/`the` immediately after a rendered value.
  4. Remove `about close near some only just further full even past toward towards again possibly likely probably maybe high low exact` from `vocab.h`.
  5. Reject a second use of the same `{F1.count}` placeholder in one insight.
  6. Add `run_ai` cases for each line in §3.
- **Owner:** tt-ai-explainer-kilo. **Must land before T-AI-2 connects any LLM.**

**R3A-04 · MINOR · C5-02 is not fixed: the web-thread `tt_event` writes are still outside `sup_lock`**
- **File:** `tt_super.c`. Unlocked writers on the web thread:
  - `:488`/`:491` (`run_ledger_verify`);
  - `:515` (`log_super_refusal`);
  - `:591` (`TT_SUP_HTTP_REFUSAL`);
  - `:607` (`TT_SUP_TAMPER_DEMO`).
- **What R3 did instead:** R3 added a *second rotation* on the web thread:
  ```c
  int status = pthread_mutex_lock(&sup_lock);
  ...
  maybe_rotate_events();
  status = pthread_mutex_unlock(&sup_lock);
  ```
  That serializes rotation against rotation. A web-thread `tt_event` landing between the supervisor's copy and its `ftruncate` is still lost.
- **Correction:** wrap each of the five `tt_event` calls (one `write` each) in `sup_lock`. Remove the extra rotation, or keep it with a comment.
- **Owner:** Core / tt-ai-explainer-kilo.

**R3A-05 · MINOR · C5-01 and C5-03 are only partly done**
- **C5-01:** the child still calls `perror(...)`, `fprintf(stderr, "tt_super: grant crashd abilities: %s\n", strerror(status))` and `dprintf(err_log_fd, … strerror(errno))` between `fork` and `execv`. These run only on error paths, but they are not async-signal-safe. Use `write()` with fixed strings.
- **C5-03:** about 14 calls are still `(void)` (listed in §2), and HANDOFF has no stated exception. Either check them with a small `lock()`/`unlock()` wrapper, or add the one-line HANDOFF exception.
- **Owner:** Core.

**R3A-06 · MINOR · slog2 records: confirmed outcomes and every OBD outcome are missing**
- **Evidence:** `slog2info` on C shows held, cancelled and expired for mode requests, and "held" for OBD (`locd.…  slog  0  [Telltale] … Request #1076 … expired`). The confirm of `#1080` (`committed: mode=sharing` at 11:01:57) has **no** slog line. `end_obd_pending()` has no `slogf`, and `confirm_pending()`/`confirm_obd()` log only to stderr.
- **Also:** uses legacy `slogf` into the default `slog` buffer, with no `slog2_register` (the claim is false). It works, as the records appear.
- **Correction:** add the C-1 outcome lines to `confirm_pending`, `confirm_obd` and `end_obd_pending`. Either register a named buffer before `procmgr_ability()`, or correct the documentation.
- **Owner:** tt-ai-explainer-kilo.

**R3A-07 · MINOR · The new `ttctl` refusal message is unreachable for a wrong uid, and its wording overclaims (§5)**
- **Evidence (C):** `ttctl as 200 ttctl confirm` → `confirm: Permission denied`, `rc=3`. The same happens for uid 220. locd refuses at `open()` (`io_open` uid check), but the message is only printed after a failed `write`.
- **Correction:** print it on `open()` EACCES too, using the §5 text.
- **Owner:** tt-ai-explainer-kilo.

**R3A-08 · MINOR · The symbol reason echoes up to 30 characters of the remaining input instead of the symbol**
- **Evidence:** `REASON("symbol '%.30s' …", p)` gives `symbol '\"seen\" under {F1.count}; \"seen' …`, with one reason per symbol.
- **Correction:** `REASON("symbol '%c' is not allowed (punctuation allow-list)", ch)`. Optionally report it once per insight.

**R3A-09 · MINOR · The A9 trap replaces the scratch-dir cleanup trap**
- **Evidence:** `trap restore_today EXIT` overwrites `trap 'rm -rf "$work"' EXIT`, and `trap - EXIT` afterwards leaks `/tmp/telltale-ai.*`.
  - `restore_today` shifts the clock back one day even if the forward shift failed.
  - Its `until seed-week; do sleep 1; done` has no bound.
- **Correction:**
  - chain the traps (`trap 'restore_today; rm -rf "$work"' EXIT`, then `trap 'rm -rf "$work"' EXIT`);
  - set a flag only after a successful forward shift;
  - bound the loop.

**R3A-10 · MINOR (pre-existing) · contract-live: `POST /mock/in-car-confirm` gets 405 from `tt_httpd`, but the test expects 404**
- Same on main `1131cb4`. Either make tt_httpd return 404 for unknown non-API paths, or accept 404/405 in the test.
- Fix the R3 "SSE insight" block so it posts *after* `fetchSSE` starts and asserts that an `insight` event validated.

**R3A-11 · INFO · Wording**
- Apply the §5 texts (ttctl refusal, slog outcome lines, "(switch to discreet)").
- Document the extra vocab removals (`following`, `upload`, `uploaded`) in the `vocab.h` header.

## Actions to reach PASS (re-audit on C)

| # | Action | Effort |
|---|---|---|
| 1 | R3A-01: fix the 5 test lines; full `run_ai.sh` exit 0 on a clean ledger | 30 min |
| 2 | R3A-03: hyphen/minus rule, articles or rate nouns after a value, synonym trim, no duplicate placeholder, plus run_ai cases | 60 min |
| 3 | R3A-04/05: lock the 5 web-thread `tt_event` calls; `write()` in the child; check or document the `(void)` calls | 30 min |
| 4 | R3A-06/07/08: slog outcome lines; ttctl message on open EACCES with the §5 wording; `%c` symbol reason | 30 min |
| 5 | R3A-02: rewrite R3_RESULTS.md from raw logs of the final commit | 20 min |

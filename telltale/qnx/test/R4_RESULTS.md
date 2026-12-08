# R4 results

# Part 1 — R4 fix: AUDIT-R4 (R4A-01..06) + Codex-1 CODEX-R4-adversarial (R4-A01..A05)

- **Author:** `tt-qnx-principal-claude`. Every PASS quotes a line from a raw log under `telltale/qnx/test/logs/r4fix/` (final run). Dev runs are in `logs/r4fix/dev1..dev3` and `logs/r4fix/prelim-bf11b61` (see "Runs that failed" below).
- **Code under test:** `tt/r4` at **`cba3435`** (Audit `d20092f` + R4 fix commits `76e1715`…`cba3435`). Later commits add only this file and logs.
- **Target:** **B only** (ssh 2223, http 9091), through the guard wrapper (sources `tools/qemu/target-b.env` by absolute main-repo path, refuses unless 2223/9091 and lock owner `tt-qnx-principal-claude`). Lock taken with `mkdir ~/qnx-targets/qemu-aarch64le-b/LOCK` + owner; released 2026-12-08T01:25:20Z (moved to `~/qnx-targets/lock-archive/`). A and C not touched (C still runs the Auditor's `f0f1369` deployment, R4A-07 is the Operator's).
- **Clean ledger:** runtime state moved (not deleted) to `/data/telltale/archive-pre-r4fix-1796692502` (`03-archive.log:5`).

## Build, deploy, suites (final run, `cba3435`, one deployment, in this order)

| Step | Result | Log line |
|---|---|---|
| Clean build `-Wall -Wextra -Werror` | **PASS**, 0 diagnostics | `02-build.log:1` `### build of cba3435 (uncommitted changes: 0) 2026-12-08T01:14:48Z`; last line `### exit=0` |
| Deployed = built | **PASS** | `04-deploy.log:24` and `:34` both `1817670521 93592 tt_detect`; `:31`/`:41` `1834273904 55632 run_ai.sh` (all 9 files match) |
| `run_ai.sh` A1–A14 | **PASS** | `10-run_ai.log:337` `PASS A13`; `:407` `PASS A14`; `:409` `### exit=0 (33 s)` |
| `r4_probe_codex.sh` (31 Codex R3F sentences) | **PASS**, 31 REJECTED / 0 ACCEPTED | `11-r4_probe_codex.log:33` `probe done`; `:34` `### exit=0 (2 s)` |
| `run_r3fix.sh` | **PASS** | `12-run_r3fix.log:64` `PASS Q-DQ-ble-days`; `:66` `### exit=0 (35 s)` |
| `run_g1_actions.sh` | **PASS** | `13-run_g1_actions.log:26` `PASS G1-04`; `:28` `### exit=0 (9 s)` |
| `run_c1.sh` | **PASS** | `14-run_c1.log` last lines `C1 acceptance suite complete.` / `### exit=0 (163 s)` |
| `run_c5.sh` | **PASS** | `15-run_c5.log:65` `C5 study complete.`; `:66` `### exit=0 (249 s)` |
| `run_m2.sh` | **PASS** | `16-run_m2.log:33` `PASS B4`; `:39` `### exit=0 (15 s)` |
| `run_proof.sh` | **PASS** | `17-run_proof.log:23` `PASS PROOF-REPLAY: …`; `:24` `### exit=0 (4 s)` |
| `button_pty.exp` | **PASS**, 13/13 | `50-button_pty.log:39` `VERDICT B1 PASS: prompt in 312 ms (<= 1000), confirmed…`; `:283` `DONE fails=0`; `:284` `### exit=0` |
| contract live (`CONTRACT_URL=http://localhost:9091`) | **PASS** | `60-contract-live.log:112` `Total: 23 passed, 0 failed`; `:113` `### exit=0` |
| contract mock | **PASS** | `61-contract-mock.log:109` `Total: 22 passed, 0 failed` |
| web chip | `dashboard build cba3435` | `console.out` |

## Findings and evidence (A14 unless stated)

| Finding | Fix | Evidence (raw line) |
|---|---|---|
| **R4A-01 / R4-A01 BLOCKER** grammar checked a 320-token prefix | `g_tokenize()` must consume the whole template; overflow or anything unparsable → the whole insight is rejected with one reason | The Auditor's 7 accepted sentences, verbatim: `10-run_ai.log:340`–`:346`, e.g. `:340` `R4A-01 pad double count HTTP 422 {"accepted":false,"reasons":["insight too long for the grammar (more than 320 tokens, R4A-01)"]}`; pad-only (was accepted): `:347`; after a **valid** R4-fix clause: `:349`–`:351`; device path `/dev/detect-verify`: `:354` same reason; control below the budget accepted: `:352` `R4A-01 control below budget HTTP 200 …"Telltale recorded 84 signed receipts for the cloud on 7 nights."` |
| **R4A-06** punctuation-only clauses, punctuation runs | empty/punctuation-only clause rejected (except after the final `.`); > 3 punctuation marks in a row rejected | `:356` `R4A-06 empty clauses HTTP 422 …"more than 3 punctuation marks in a row (R4A-06)","clause 2 is empty or punctuation only (R4A-06)"`; `:357`–`:359` |
| **R4A-02 / R4-A04** scare quotes | standalone `'` is a token and is rejected | `:361` `R4A-02 auditor scare quotes HTTP 422 …"quote mark outside a word is not allowed (scare quotes, R4A-02)"`; `:362`, `:363`; control `car's`-style word accepted `:364` |
| **R4A-03 / R4-A03** present tense; receipt count asserted a read/delivery | F1 is receipt-level: `Telltale recorded COUNT for the cloud …`; the cloud is never the F1 subject; present-tense action verbs rejected | `:366` `R4A-03 present tense ongoing HTTP 422 …"present-tense 'reads' is not allowed; verified insights are past tense (R4A-03)"`; `:367`, `:368`; old forms rejected: `:369` `R4-A03 received = delivery HTTP 422`, `:370`–`:373` |
| **R4A-04 / R4-A02** subset counts took whole-F1 nights/range | `{F1.count_live}`/`{F1.count_synthetic}` take no modifiers | `:375` `R4A-04 live + nights HTTP 422 …"clause 1: a live or synthetic count stands alone, no nights/hours/receipts (R4A-04)"`; `:376`–`:379`; controls `:380` `…"Telltale recorded 0 live signed receipts for the cloud."`, `:381`, `:382` (total with nights + window + range accepted) |
| **R4A-05** citation role | `(from receipt …)` must be `{F1.seq_from}`; a range must be `{F1.seq_from}` to `{F1.seq_to}`; no single `(receipt …)` after a count | `:384` `R4A-05 from last receipt HTTP 422 …"receipt citation in the wrong role; start at [#{F1.seq_from}] (R4A-05)"`; `:385`–`:387` |
| R3F-03 in the new form | hour window still needs nights | `:389` `…"clause 1: an hour window needs on {F1.nights} (R3F-03)"` |
| **R4-A04** F2 `appeared on` vs G1 | removed from the grammar; G1 and grammar agree | `:391` `R4-A04 F2 appeared HTTP 422 …"negation or hedging word 'appeared' is not allowed (G1)"` |
| Codex regression table: extra assertion clauses | (G6) | `:393`–`:398`, e.g. `:393` `R4 extra: sharing direction HTTP 422 …"clause 2 has no value: free prose is not allowed in an insight (G6)"` |
| Codex regression table: shifted slots, invented number, parked, reversed direction, exact JSON path | | `:400`, `:401` `…"number '84' is not from a fact (use a placeholder)","insight could not be parsed to the end by the grammar (R4A-01)"`, `:402`, `:403`, `:404`, `:405` `R4 exact JSON: reversed HTTP 422`; `:406` `R4 exact JSON: control HTTP 200` |
| **R4-A05** stale signature | `fact_sig` adds F1 first/last receipt timestamps; wording narrowed (fields `/api/facts` shows + `chain_ok`, not `chain_head`) | Mechanism live (A13): `10-run_ai.log:333` `F3 requests before=3 after=3 …`, then `:337` `PASS A13` (status change → `"stale":true`). A timestamp-only change cannot be produced without changing the count: **code-read only, NOT RUN live** |
| Rules text in the new form | R1 uses the receipt-level form | `10-run_ai.log:58` `"text":"Rule-based summary (synthetic demo week): Telltale recorded 84 signed receipts for the cloud service on 7 nights between midnight and 5 am (receipts …"` |

**Positive controls still accepted:** A3 `10-run_ai.log:30` `correct insight HTTP 200 …"Telltale recorded 84 signed receipts for the cloud on 7 nights (from receipt #112)."`; A6 `:69` `16 long insights accepted=16`; A7 long verdict `:149` `HTTP 200, 467 bytes`; A11/A12 controls (`PASS A11` `:234`, `PASS A12` `:284`).

## Changed on purpose (tests and wording)

- Every F1 positive control moved from `The cloud received/reads {F1.count} …` to `Telltale recorded {F1.count} for the cloud …` (A3, A6, A7 R2b/R3 controls, A11, A12, A13 `body_post`). The old forms are now rejections (A14 `:369`–`:373`).
- A7 R2-02 (long verdict) used 480 standalone `'`; that is now rejected (R4A-02/06), so it uses A6's three-fact insight, whose evidence label is `mixed` (dev2 failure below).
- `detect.c`: "Telltale" may be capitalised after an hour window (proper noun; dev1 failure below).
- `web/scripts/validate-contract.ts`: its accepted-insight text and SSE sample moved to the new F1 form (prelim-bf11b61 failure below). Web-owned file; two strings only.
- The F1 object form (`the cloud read the car's location …`), which the Auditor listed as "accepted and correct", is now rejected: it asserts a completed read, which a receipt does not prove (Codex R4-A03).
- Allowed-wording changes for the Gemini prompt: HANDOFF.md "R4 fix" section. `vocab.h` unchanged.

## Runs that failed (kept, not hidden)

- `logs/r4fix/dev1/10-run_ai.log:70` `FAIL: insights list blanked or truncated`: A6 rejected with `capitalised word 'Telltale' is not allowed here` → proper-noun fix.
- `logs/r4fix/dev2/10-run_ai.log:150` `FAIL: R2-02 verdict truncated or missing labels`: the test expected `signed-receipts` for a three-fact insight → test fixed (`mixed`).
- `logs/r4fix/prelim-bf11b61/60-contract-live.log` `Total: 21 passed, 2 failed`: the validator posted `The cloud reads …` (now rejected by design) → validator string fixed; the final run above re-ran everything at `cba3435`.

## Not changed / still open

- R4A-07 (ops): C still holds the Auditor's probe insights; needs `ttctl demo-reset` or a redeploy on C before a dashboard review there (C not touched by me).
- `web/mock/d7.ts` still has the old "under" rules wording and an old AI example (web-owned).
- Codex non-referee findings R3F-09/10/12/13/14/15 unchanged.

---

# Part 2 — R4 (original, `a6b7352`)

## R4 results: referee tightening (AUDIT-R3-r2 R3r2-01/02/04/05 + Codex-1 R3F-01..07)

- **Author:** `tt-qnx-principal-claude`. Every PASS quotes a line from a raw log under `telltale/qnx/test/logs/r4/`. Anything that was not run is marked NOT RUN.
- **Code under test:** branch `tt/r4` at **`a6b7352`**. It is main `2dac49c` plus R4, with current main merged at `74e2aa8` (dashboard + R3). Later commits add only HANDOFF.md, this file and logs.
- **Target:** **B only** (ssh 2223, http 9091). Every ssh and deploy call went through a guard wrapper. It sourced `tools/qemu/target-b.env` by absolute main-repo path and refused unless `QNX_SSH_PORT=2223`, `QNX_TELEMETRY_PORT=9091` and the lock owner is `tt-qnx-principal-claude`.
  - A and C were not touched. The lock was released at 2026-12-07T20:06:04Z (moved to `~/qnx-targets/lock-archive/`).
- **Clean ledger:** before the final deploy, the runtime state was moved, not deleted, to `/data/telltale/archive-pre-r4-final2-1796673343` (`logs/r4/03-archive.log`).

## Build, deploy, suites (final run, `a6b7352`, one deployment, in this order)

| Step | Result | Log line |
|---|---|---|
| Clean build (`tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx'`, `-Wall -Wextra -Werror`) | exit 0, **0 diagnostics**, 15 binaries | `02-build.log:1` `### build of a6b7352 (uncommitted changes: 0)`; `:43` `### exit=0` |
| Deploy; deployed = built (`cksum`) | equal for 8 binaries and the probe script | `04-deploy.log:22-24` `3018756907 71064 locd`, `2082592636 93584 tt_detect`, `1114368895 69792 tt_httpd` (the same in the build block) |
| `run_ai.sh` | **0**, A1–A13 PASS | `10-run_ai.log:284` `PASS A12`; `:337` `PASS A13`; `:339` `### exit=0 (29 s)` |
| `r4_probe_codex.sh` (the 31 A13 sentences, non-failing) | **0 accepted / 31 rejected** | `11-r4_probe_codex.log:33` `probe done`; `:34` `### exit=0` |
| `run_r3fix.sh` | **0** | `12-run_r3fix.log:66` `### exit=0 (35 s)` |
| `run_g1_actions.sh` | **0** | `13-run_g1_actions.log:28` `### exit=0 (3 s)` |
| `run_c1.sh` | **0** | `14-run_c1.log:319` `### exit=0 (165 s)` |
| `run_c5.sh` | **0** | `15-run_c5.log:66` `### exit=0 (249 s)`; medians (emulated, QEMU TCG): idle 70.5, http_flood 41.0, crash_in_flight 74.0, verify_in_flight 75.0 ms |
| `run_m2.sh` | **0** | `16-run_m2.log:39` `### exit=0 (15 s)` |
| `run_proof.sh` | **0** | `17-run_proof.log:18` `replayed proof after the restart: {…"cloud_disclosures":0,…}`; `:23` `PASS PROOF-REPLAY …` |
| `button_pty.exp` (2223/9091) | **0**, 13/13 | `50-button_pty.log:284` `### exit=0` |
| contract live (9091, POST allowed) | **0**, 23/23 | `60-contract-live.log:112` `Total: 23 passed, 0 failed` |
| contract mock | **0**, 22/22 | `61-contract-mock.log:109` `Total: 22 passed, 0 failed` |

**Earlier runs, kept:**
- **`prelim-dev1…dev5`:** R4 development runs.
  - dev1–dev3 failed on my own new controls: `(receipts …)` after an hour, rejected by the R3 unit carry and then by the V2 post slot; and `over`, which is not in the vocabulary.
  - dev5 added G6.
- **`prelim-b124989`:** the first R4 evidence run, all exit 0, before Codex-1's review.
- **`prelim-dev6`:** the first run with A13 (passed).
- **`codex-repro-b124989`:** the Codex probe against the pre-Codex R4 binaries (see R3F below).
  - Its first attempt, `70a-probe-b124989-INVALID-no-F1.log`, is **invalid** and kept as such: there was no GPS fix yet, `seed-week` returned EAGAIN, and every sentence failed on "unknown fact id".

## Design: a positive grammar for insights

The full text is in the `detect.c` block above `referee()` (`g_check`) and in HANDOFF.md, R4.
- The insight is split into clauses at `.` `;` `:`. **Every clause that has a word must be a value clause (G6, no free prose).**
- Each value clause must match exactly one fixed pattern taken from the fact it cites:
  - **F1:** `[Between {start_h} and {end_h},] the cloud [service|provider|server|app] (received|reads|read) COUNT1 [on {F1.nights}] [between {start_h} and {end_h}] [(receipt [#…]) | (receipts [#{F1.seq_from}] to [#{F1.seq_to}])]`.
    - A window on a count requires `on {F1.nights}`.
    - Alternative: the same subject + `(received|reads|read) (the car's|this car's) location` + those modifiers.
  - **F2:** `{F2.tag} | an/the unknown tag/tracker [({F2.tag})]` + `was seen on|was detected on|appeared on {F2.trips} [across|on {F2.days}]`.
  - **F3:** `{F3.device} | an/the unknown device/dongle [({F3.uid})]` + `made|sent {F3.requests}`.
- **Insight-wide rules:**
  - **G1:** no negation or hedging word;
  - **G2:** one F1 quantity (count / count_live / count_synthetic);
  - **G3:** no time or trip word once a value is present;
  - **G4:** no F2/F3 value in a sentence that says "cloud";
  - **G5:** windows start→end, receipt ranges low→high;
  - **literal receipt numbers** are not accepted from the AI (R3F-05/06).
- **HTTP:** the body must be exactly `{"text":"…"}` (R3F-06).
- **Stale:** the signature now covers every field of each cited fact plus the chain state (R3F-07).

## AUDIT-R3-r2 R3r2-01: every §2 sentence rejected (A12, `logs/r4/10-run_ai.log`)

| Audit §2 class | Rule | Line (HTTP 422, first relevant reason) |
|---|---|---|
| negation: `has not received`, `did not see`, `No cloud service`, `wasn't sent …; the car has …` | G1 (+G6) | `:246-249`, e.g. `:246` `"negation or hedging word 'not' is not allowed (G1)"` |
| hedging: `might / may / could have`, `It seems`, `If …, it is unusual` | G1 | `:251-255` |
| approximation / subset / comparison: `or so`, `give or take`, `until`, `part of the / any of the / the last of the`, `including`, `the same count` | grammar | `:257-264` `"clause 1 does not match an allowed value pattern (subject verb value window citation)"` |
| ranges and double counts: `between {live} and {count}`, `from … to …`, `… or …`, `… and …`, the same count in two sentences | G2 | `:266-270` `"only one of {F1.count}/{F1.count_live}/{F1.count_synthetic} per insight (G2)"` |
| rates: `(a night)`, `That was the count for a night.`, `… on a given night, …` | G3 | `:272-274` `"time word 'night' in an insight with a rendered value (no rates, G3)"` |
| misattribution: `the same as {F3.requests}`, `The cloud received {F3.requests}`, `The cloud saw {F2.tag} …` | G4 | `:276-278` `"an F2/F3 value may not share a sentence with 'cloud' (G4)"` |
| reversed window / range | G5 | `:280-283`, `"hour window must run …"`, `"receipt range must run from the lower to the higher receipt (G5)"` |
| my probe: `…; these were blocked.` | G6 | `:243` `"clause 2 has no value: free prose is not allowed in an insight (G6)"` |

## Codex-1 (CODEX-R3FIX-adversarial.md): every referee class rejected (A13)

Codex describes sentence classes without literal sentences. I wrote concrete sentences for each class; there are 31 in total in A13 and `r4_probe_codex.sh`.

**Which ones R4 *before* the Codex fixes still accepted.** The same probe ran against b124989's binaries on B, with F1 seeded: `logs/r4/codex-repro-b124989/70-probe-b124989.log`. It accepted **9 of 31**:
- `"The cloud requested 84 signed receipts on 7 nights."` (R3F-01)
- `"The cloud collected 84 signed receipts on 7 nights."` (R3F-01)
- `"Between midnight and 5 am, the cloud received 84 signed receipts."` and `"The cloud received 84 signed receipts between midnight and 5 am."` (R3F-03: reads as one night)
- `"The cloud read your location on 7 nights."` and `"The cloud read your car's location (receipt #4)."` (R3F-04)
- `"The cloud read the car's location (receipt #4)."` from literal `[#4]`, `[#+4]` and `[# 4]` (R3F-05/06: a literal only needed to be in range, and `strtoull` normalised the sign and space)

**Fixes (`0e841f8`):**
- F1 has one action (`received|reads|read`, no `requested/collected/got`, no `polled/accessed` object form) and no personal object (`your …`).
- A window on a count requires `on {F1.nights}`.
- AI text may cite receipts only via `[#{F1.seq_from}]` / `[#{F1.seq_to}]`; those are the min/max of the qualifying F1 set, so they are F1 receipts.
- The insight POST body must be exactly `{"text":"…"}`.
- `fact_sig` covers all fields of the cited facts plus `chain_ok`, and fails closed on truncation.

**On `a6b7352`: 0 of 31 accepted** (`11-r4_probe_codex.log`, every line `REJECTED`; `:33` `probe done`).

A13 in `10-run_ai.log`:

| Codex finding | Example sentence | Line |
|---|---|---|
| **R3F-01** actor / action / direction | `The insurer received {F1.count} …`, `The car received {F1.count} from the cloud.`, `The cloud sent/requested/collected …`, `The driver read … (receipt …)`, `An unknown device … received {F3.requests}`, `The cloud received {F3.requests}.`, F1 count credited to the tag or the device | `:287-296` (grammar; `:294` G4) |
| **R3F-02** quantity drift / role swap | `received {F1.nights} on {F1.count}`, `was seen on {F2.days} across {F2.trips}`, component + total, F1 and F2 in one sentence, `at most` | `:298-302` (grammar, G2, G4) |
| **R3F-03** time by order / punctuation | window without nights (both orders), `Recently, …`, `Last night, …`, `While the car was parking, …`, `…; still now.` | `:304-309` |
| **R3F-04** personal allegations | `your location`, `your car's location`, `Your partner read …`, `The cloud is still tracking you: …` | `:311-314` |
| **R3F-05** receipt evidence | literal genuine receipt, the same receipt twice, a one-receipt "range", a bare `{F1.seq_from}` | `:316-319` (`:316` `"literal receipt numbers are not allowed; cite [#{F1.seq_from}] or [#{F1.seq_to}]"`) |
| **R3F-06** lexer / HTTP shape | `[#+N]`, `[# N]` → 422; an extra key, a decoy key first, or trailing data → `HTTP 400`; the exact shape with spaces → 200 | `:320-325` |
| **R3F-07** stale | an F3 insight is `"stale":false` (`:328`); `obd_block` changes only the status (`:329` `"status":"flagged"` → `:331` `"status":"blocked"`, `:333` `F3 requests before=4 after=4`); the insight becomes `"stale":true` (`:332`) | `:337` `PASS A13` |

**Controls still accepted** (`HTTP 200 {"accepted":true…`):
- `10-run_ai.log:237` the standard template, `"The cloud received 84 signed receipts on 7 nights (from receipt #330)."`
- `:238` window + nights + range
- `:240` F2
- `:241` F3
- `:244` three facts
- the R3 A11 controls `:175-178`
- A6 `:69` `16 long insights accepted=16 …`
- contract-live template `60-contract-live.log:110` `✓ SSE insight event (posted during sampling)`

**Changed on purpose:**
- `R4 literal range` (a control in the first R4 run) is now a rejection, by R3F-05 (`:239`).
- The R3 hyphen control is a rejection by G6 (`:179`).
- A6 is value clauses only (`:68`).

**Codex findings outside the referee, not changed in R4** (they need their own tickets):
- **R3F-09:** refusal batch replay is not idempotent across a crash at the append/retire boundary.
- **R3F-10:** verification and scan read the same mutable bytes separately.
- **R3F-12:** copy/truncate rotation races appenders in other processes.
- **R3F-13:** teardown vs the web thread.
- **R3F-14:** a failed lock still falls through.
- **R3F-15:** an interrupted seed replays as complete.
- R3F-08 and R3F-11 are PASS in Codex's review.

## R3r2-02, R3r2-04, R3r2-05

- **R3r2-02:** the `detect.c` V1–V4 header and HANDOFF.md now say V1–V4 guard only the value's slot, and point to R4.
- **R3r2-04:** `tt_ai_probe uptime` gives system uptime (CLOCK_MONOTONIC, the clock `ble_sim` uses).
  - `12-run_r3fix.log:59` `monotonic_ms=17852542 uptime_s=17852`
  - `:63` `BLE max days=4; system uptime_s=17852 (CLOCK_MONOTONIC); bound 4 + ceil(uptime/24h) = 5`
  - `:64` `PASS Q-DQ-ble-days`
  - Trip capping was optional: NOT DONE.
- **R3r2-05:** `10-run_ai.log:58` R1 = `"Rule-based summary (synthetic demo week): The cloud service received …"`. A4 also fails on ` under <number>` (`:61` `PASS A4`). The web mock `web/mock/d7.ts` still has the old wording (web-owned).

## Limits and NOT RUN

- **Product impact (Captain's decision):** a verified insight now contains only fact statements in these patterns. Any interpretation would need a separate, unverified, labelled field.
- An insight that starts with `{F2.tag}`/`{F3.device}` renders lowercase (cosmetic). Prompts should use "An unknown tag ({F2.tag}) …".
- The web `npm run verify` suite: NOT RUN (no web source change in R4).
- B's state after the last suite was not re-checked.

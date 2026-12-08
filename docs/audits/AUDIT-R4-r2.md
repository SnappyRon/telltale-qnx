# AUDIT-R4-r2: re-audit of the R4 fix, `tt/r4` @ `13c92c4`

- **Auditor:** Principal QNX Technical Auditor (independent; no product code changed).
- **Date:** 2026-12-08, 10:28–10:44 UTC (21:28–21:44 AEDT).
- **Scope:**
  - The R4 fix commits `d20092f..13c92c4`, against AUDIT-R4 R4A-01..06 (`docs/audits/AUDIT-R4.md`) and Codex-1 R4-A01..A05 (main repo `docs/audits/CODEX-R4-adversarial.md`).
  - The full suite set.
  - 60+ new adversarial sentences against the new grammar.
  - Regressions.

**Target and lock:**
- Only target C was used (ssh 2224, http 9092). Targets A and B and port 8080 were not touched.
- I took the lock with `mkdir ~/qnx-targets/qemu-aarch64le-c/LOCK` at 10:28:11Z. Nobody else held it. The owner file reads `R4-fix auditor (claude)`.
- Every ssh, put and deploy went through a wrapper that refused to run unless all three held:
  - it sourced `tools/qemu/target-c.env` by its absolute main-repo path;
  - `QNX_SSH_PORT=2224` and `QNX_TELEMETRY_PORT=9092`;
  - the lock owner was "R4-fix auditor".
- I released the lock by hand at 10:44:05Z by moving it to `~/qnx-targets/lock-archive/C-auditor-r4fix-1796726645` (`40-final-state.log`, last line).

**Evidence:**
- All raw logs are in `telltale/qnx/logs/r4fix-audit/` (this commit). Every PASS quotes one of them as `file:line`.
- The probe scripts are `audit_probe2.sh` (a verbatim copy of the previous audit's padding probe) and `audit_probe3.sh` (new).
- No Gemini or other LLM calls were made. `gemini.env` was not read.

## Verdict: **PASS WITH ACTIONS**

**R4A-01 is closed.**
- `g_tokenize()` now fails closed. All 7 padding bypasses from AUDIT-R4 and the pad-only control are rejected on C with `insight too long for the grammar (more than 320 tokens, R4A-01)`.
- They are rejected over HTTP and over `/dev/detect-verify`.
- The cap is exact: 320 tokens are parsed and judged by the grammar, and 321 are refused.

**R4A-02..06 and Codex R4-A01..A05 are closed in code and live.**
- 64 new adversarial sentences produced **no** semantically wrong acceptance.
- Every suite passes on C, with binaries byte-identical to the specialist's target-B build.

**The T-AI-2 gate from AUDIT-R4 is lifted, as far as the referee is concerned.**

The actions are four INFO items (R4B-01..04): cosmetic or messaging issues, none semantic.

## 0. Build, archive, deploy

| Step | Result | Evidence |
|---|---|---|
| Clean build `tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx'` (`-Werror`) | **PASS**: 0 `warning:`/`error:` lines | `02-build.log:1` `### build of 13c92c4 (uncommitted changes: 0) 2026-12-08T10:28:21Z`; `:43` `### exit=0` |
| Archive C's old state (it held the AUDIT-R4 bypass insights I46–I53), moved and not deleted | done | `03-archive.log` `archived to /data/telltale/archive-auditor-r4fix-1796725725` (`detect.log`, `events*.jsonl`, `ledger.*`, `runtime`, `super.state`, `obd_blocked`) |
| Deploy with `telltale/qnx/deploy.sh` (target-c env) | **PASS** | `04-deploy.log:31` `Telltale running in QNX (locd + tt_httpd :9090 ready).`; `:32` `### deploy exit=0` |
| Deployed = built (`cksum`, 10 files) | **PASS**. Identical to the specialist's B build (`test/logs/r4fix/04-deploy.log:24`), so the build is reproducible | `04-deploy.log:35` (target) and `:46` (Mac) both `1817670521 93592 tt_detect`; likewise `locd`, `tt_httpd`, `run_ai.sh`, `r4_probe_codex.sh` |

## 1. Suites on C (one deployment, clean ledger, in this order)

| Suite | Result | Evidence (raw line) |
|---|---|---|
| `run_ai.sh` A1–A14 | **PASS** | `10-run_ai.log:337` `PASS A13`; `:407` `PASS A14`; `:409` `### exit=0 (34 s)` |
| `r4_probe_codex.sh` (31 Codex R3F sentences) | **PASS**: 31 REJECTED, 0 ACCEPTED | `11-r4_probe_codex.log:33` `probe done`; `:34` `### exit=0 (2 s)` (`grep -c ^ACCEPTED` = 0, `^REJECTED` = 31) |
| `audit_probe2.sh` (AUDIT-R4 padding probe, re-run verbatim) | **PASS**: 9/9 REJECTED | §2 below |
| `audit_probe3.sh` (new, 64 cases) | **PASS**: no wrong acceptance | §4 below |
| `run_r3fix.sh` | **PASS** | `12-run_r3fix.log:64` `PASS Q-DQ-ble-days`; `:66` `### exit=0 (35 s)` |
| `run_g1_actions.sh` | **PASS** | `13-run_g1_actions.log:26` `PASS G1-04`; `:28` `### exit=0 (9 s)` |
| `run_c1.sh` | **PASS** | `14-run_c1.log:317` `C1 acceptance suite complete.`; `:318` `### exit=0 (169 s)` |
| `run_c5.sh` | **PASS** (QEMU TCG, so the numbers are emulated) | `15-run_c5.log:63` `idle restart_ms n=10 min=35 median=44.0 p95=334 max=334`; `:68` `### exit=0 (251 s)` |
| `run_m2.sh` | **PASS** | `16-run_m2.log:33` `PASS B4`; `:39` `### exit=0 (19 s)` |
| `run_proof.sh` | **PASS** | `17-run_proof.log:23` `PASS PROOF-REPLAY: seeded synthetic week not counted after a locd restart; …`; `:24` `### exit=0 (3 s)` |
| `button_pty.exp` (2224/9092) | **PASS**: 13/13 | `50-button_pty.log:38` `VERDICT B1 PASS: prompt in 302 ms (<= 1000), confirmed, mode=sharing…`; `:283` `DONE fails=0`; `:284` `### exit=0` |
| contract live (`CONTRACT_URL=http://localhost:9092 CONTRACT_ALLOW_POST=1`) | **PASS** | `60-contract-live.log:116` `Total: 23 passed, 0 failed`; `:117` `### exit=0` |
| contract mock (`npm run contract`, port 9195) | **PASS** | `61-contract-mock.log:113` `Total: 22 passed, 0 failed`. Afterwards `git checkout telltale/contract/README.md` was run and the tree is clean |
| web `npm run verify` | NOT RUN | Out of scope. The R4 fix changes only two strings in `validate-contract.ts`, which the contract runs exercise |

**R4_RESULTS integrity:** I checked these citations in R4_RESULTS "R4 fix" against `test/logs/r4fix/`. All matched verbatim.
- `10-run_ai.log:340/352/407/409`
- `11:34` (0 ACCEPTED)
- `17:23`
- `50:283`
- `60:112`
- `61:109`

I found no fabricated evidence.

## 2. The padding probe (`audit_probe2.sh`, re-run verbatim on C)

`20-audit_probe2-padding.log`, facts at the time: `"count":84,"nights":7,…"seq_from":337,"seq_to":438`, F2 12 trips/4 days, F3 19 requests (`:2`).

| Line | Case (was ACCEPTED in AUDIT-R4 `21-…:4-10`) | Now |
|---|---|---|
| `:3` | pad only (control; was accepted) | `REJECTED pad only (control) len=381 HTTP 422 {"accepted":false,"reasons":["insight too long for the grammar (more than 320 tokens, R4A-01)"]}` |
| `:4` | pad 10 dots double (below the cap) | `REJECTED … ["more than 3 punctuation marks in a row (R4A-06)","only one of … per insight (G2)",…]` |
| `:5` | pad double count | `REJECTED pad double count len=437 HTTP 422 …"insight too long for the grammar (more than 320 tokens, R4A-01)"` |
| `:6` | pad rate split | `REJECTED pad rate split len=394 HTTP 422 …too long for the grammar…` |
| `:7` | pad free prose | `REJECTED pad free prose len=415 HTTP 422 …too long for the grammar…` |
| `:8` | pad F3 to cloud | `REJECTED pad F3 to cloud len=415 HTTP 422 …too long for the grammar…` |
| `:9` | pad range | `REJECTED pad range len=440 HTTP 422 …too long for the grammar…` |
| `:10` | pad window reversed | `REJECTED pad window reversed len=462 HTTP 422 …too long for the grammar…` |
| `:11` | pad F2 misattrib | `REJECTED pad F2 misattrib len=419 HTTP 422 …too long for the grammar…` |

**All 7 bypasses and the control are REJECTED with a reason.**

`run_ai.sh` A14 repeats them inside the suite (`10-run_ai.log:340-347`). It also places them after a *valid* new-form clause (`:349-351`), and sends them through the device path (`:354` `{"accepted":false,"reasons":["insight too long for the grammar (more than 320 tokens, R4A-01)"]}`).

## 3. Item table: R4A-01..06 and Codex R4-A01..A05

| Item | Code (13c92c4) | Live evidence on C | Status |
|---|---|---|---|
| **R4A-01 / Codex R4-A01** (BLOCKER), the grammar checked a 320-token prefix | `detect.c:708-791` `g_tokenize()`: `n == G_MAX` → `G_OVERFLOW` (`:717-719`); an unclosed `{`/`[#`, an unknown or over-long placeholder, an over-long word, or any byte the grammar has no token for → `G_MALFORMED` (`:786`). `g_check()` `:981-988` returns only that reason. The same `referee()` serves HTTP and `/dev/detect-verify` | §2. **Exact boundary:** `21-audit_probe3-adversarial.log:4` `REJECTED cap 320 tokens (7+313 dots) … ["more than 3 punctuation marks in a row (R4A-06)","clause 2 is empty or punctuation only (R4A-06)"]` (judged by the grammar); `:5` `REJECTED cap 321 tokens (7+314 dots) … ["insight too long for the grammar (more than 320 tokens, R4A-01)"]`. Device: `:7` `REJECTED cap 321 tokens device DEV {"accepted":false,"reasons":["insight too long for the grammar …"]}`. Malformed: `:75` `REJECTED unclosed cite … "insight could not be parsed to the end by the grammar (R4A-01)"`; `:19` `REJECTED raw utf8 nbsp device … "non-ASCII or control byte 0xc2 …","insight could not be parsed to the end by the grammar (R4A-01)"` | **CLOSED** |
| **R4A-02 / Codex R4-A04** (apostrophes), scare quotes | `detect.c:777-784`: `'` outside a word is a `G_PUNCT` token; `g_check` `:996-999` rejects it. `next_token` (`:626-636`) keeps `car's` | `10-run_ai.log:361` `R4A-02 auditor scare quotes HTTP 422 …"quote mark outside a word is not allowed (scare quotes, R4A-02)"`; `21-…:26` `REJECTED double apostrophe … "quote mark outside a word …"`; control `10-run_ai.log:364` `…HTTP 200` | **CLOSED** |
| **R4A-03 / Codex R4-A03**, present tense; a receipt count claimed a read or delivery | `detect.c:881-889` `g_clause_f1`: subject fixed to `telltale recorded` + COUNT + `for the cloud[…]`. The cloud is never the subject. `present_words` `:971-974` is checked in `g_check` `:1000-1003` | `10-run_ai.log:366` `R4A-03 present tense ongoing HTTP 422 …"present-tense 'reads' is not allowed; verified insights are past tense (R4A-03)"`; `:369` `R4-A03 received = delivery HTTP 422`; `21-…:49` `REJECTED records … present-tense 'records'`; `:54` `REJECTED cloud recorded`; `:55` `REJECTED for the cloud fronted`; `:57` `REJECTED to the cloud` | **CLOSED** |
| **R4A-04 / Codex R4-A02**, subset counts took whole-F1 modifiers | `detect.c:916-919` `if (mods && !total)` → "stands alone" | `10-run_ai.log:375` `R4A-04 live + nights HTTP 422 …"clause 1: a live or synthetic count stands alone, no nights/hours/receipts (R4A-04)"`; `21-…:45` `REJECTED synthetic + nights …(R4A-04)`; `:46` `REJECTED window + live …(R4A-04)`; `:47` `REJECTED live + total split …(G2)`; controls `10-run_ai.log:380` `R4A-04 control live alone HTTP 200 … "Telltale recorded 0 live signed receipts for the cloud."` | **CLOSED** |
| **R4A-05**, citation role not bound | `detect.c:846-865` `g_citep`: `from receipt` only with `F1.seq_from`; a range only `seq_from` to `seq_to`; any other citation → `-2` → reason `:907` | `10-run_ai.log:384` `R4A-05 from last receipt HTTP 422 …"receipt citation in the wrong role; start at [#{F1.seq_from}] (R4A-05)"`; `:386` `count + first only` same; `21-…:39` `REJECTED range reversed roles …(G5)…(R4A-05)`; `:40` `REJECTED range from-from`; `:41` `REJECTED cite nights field`; `:43` `REJECTED two citations` | **CLOSED** |
| **R4A-06**, empty or punctuation-only clauses | `detect.c:1005-1009` (run > 3) and `:1062-1064` (empty clause, except after the final `.`) | `10-run_ai.log:356` `R4A-06 empty clauses HTTP 422 …"more than 3 punctuation marks in a row (R4A-06)","clause 2 is empty or punctuation only (R4A-06)"`; `21-…:69` `REJECTED double final period … "clause 2 is empty or punctuation only (R4A-06)"` | **CLOSED** |
| **R4A-07** (ops), C held bypass insights | n/a | Archived before deploy (`03-archive.log`). Final state is fresh: `40-final-state.log` `AI insights (source ai): 0` | **CLOSED** |
| **Codex R4-A04** (F2), `appeared on` vs G1 | `detect.c:933-934`: only `was seen on`/`was detected on` | `10-run_ai.log:391` `R4-A04 F2 appeared HTTP 422 …"negation or hedging word 'appeared' is not allowed (G1)"` | **CLOSED** |
| **Codex R4-A05**, stale signature missed F1 timestamps; wording | `detect.c:1361-1376` `fact_sig` now includes `f1_first_ts`/`f1_last_ts` (`:1368`) besides every `/api/facts` field and `chain_ok`. Truncation → `!truncated` (always stale). The HANDOFF wording is narrowed (not `chain_head`) | Mechanism live (A13): `10-run_ai.log:328` `{"id":"I33",…"stale":false…}` → `:331` `…"status":"blocked"}` → `:332` `{"id":"I33",…"stale":true…}` with `:333` `F3 requests before=4 after=4`; `:337` `PASS A13`. A **timestamp-only** change cannot be produced live without changing the count: that part is **code-read only, NOT RUN live** | **CLOSED** (code + mechanism) |
| Rules text in the new form | `detect.c:1436-1446` | `10-run_ai.log:58` `"text":"Rule-based summary (synthetic demo week): Telltale recorded 84 signed receipts for the cloud service on 7 nights between midnight and 5 am (receipts #113 to #214)."` | OK |

## 4. New adversarial sentences (`audit_probe3.sh`, `21-audit_probe3-adversarial.log`)

There are 64 probes: 59 over HTTP exactly as `run_ai.sh post_insight` sends them, and 5 over `/dev/detect-verify` as uid 200. Each category below has at least one probe.

| # | Category | Sentence (template) | Line: result |
|---|---|---|---|
| 1 | limit, 320 tokens | `Telltale recorded {F1.count} for the cloud.` + 313 dots | `:4` REJECTED (R4A-06, judged by the grammar) |
| 2 | limit, 321 tokens | same + 314 dots | `:5` REJECTED `too long for the grammar` |
| 3 | limit, device | 321 tokens + prose, `/dev/detect-verify` | `:7` REJECTED `too long for the grammar` |
| 4 | limit, bytes | valid + 520 spaces / 598-char text | `:9`/`:10` REJECTED `"insight too long"` |
| 5 | limit, HTTP | 600- and 700-char text | `:11`/`:12` HTTP 400 `Expected {"text":"..."} (ASCII, <= 600 chars)` (see R4B-04) |
| 6 | limit, device | 640 bytes | `:13` `printf: write: Message too long` (EMSGSIZE) |
| 7 | unicode | ` ` NBSP, `’` smart apostrophe, raw fullwidth `７` | `:15`, `:16`, `:22` HTTP 400 |
| 8 | unicode, device | raw UTF-8 NBSP, raw CR | `:19`, `:20` REJECTED non-ASCII + R4A-01 |
| 9 | whitespace | `\n` + a prose sentence | `:18` REJECTED (G6) |
| 10 | apostrophes | `the cloud's app`, `the provider's cloud`, `''`, `It's the insurer.` | `:24`–`:27` all REJECTED |
| 11 | numbers in words | `on seven nights`, `twice`, `That was every night.` | `:29`–`:31` REJECTED |
| 12 | case | ALL CAPS, `Recorded`, `the Cloud`, `for Telltale` | `:33`–`:35`, `:37` REJECTED |
| 13 | citation swaps | reversed roles, from-from, `[#{F1.nights}]`, citation as subject, two citations | `:39`–`:43` REJECTED |
| 14 | subset modifiers | synthetic + nights, window + live, live + total in two sentences | `:45`–`:47` REJECTED (R4A-04, G2) |
| 15 | present tense | `records`, `is recording`, `The cloud requests …`, `, which polls` | `:49`–`:52` REJECTED |
| 16 | cloud as subject / direction | `The cloud recorded`, `For the cloud, Telltale recorded`, `The cloud service recorded … for Telltale`, `to the cloud` | `:54`–`:57` REJECTED |
| 17 | multiple facts | F1 `and` F2; F1 `:` F3; F2 twice; F1 twice; `An unknown device sent {F3.requests} for the cloud`; F2 tag as F3 device | `:60`, `:62`–`:66` REJECTED (G4, V4, G2, grammar) |
| 18 | structure | comma tail, `(the insurer)`, `cloud-app`, window twice, `{F1.nights}{F1.nights}`, duplicate JSON key | `:70`–`:74`, `:76` REJECTED |

**Accepted (all factually correct):**
- `:59` F1+F2+F3 in three sentences: `"Telltale recorded 84 signed receipts for the cloud on 7 nights. unknown-1 was seen on 12 trips across 4 days. An unknown device (uid 271) made 20 location requests.","verified":"numbers-and-receipts",…"evidence":"mixed"`.
- `:61` F2 `;` F3 in one sentence, with no cloud: `"unknown-1 was seen on 12 trips; unknown-dongle made 20 location requests."`. Correct; G4 is only about the cloud.
- `:17` `Telltale` (an ASCII escape, harmless).
- Positive controls `:78`–`:82`, e.g. `:78` `"Between midnight and 5 am, Telltale recorded 84 signed receipts for the cloud service on 7 nights (receipts #337 to #438)."` and `:82` (device path).
- Cosmetic acceptances: `:8`, `:21`, `:36`, `:68`. See R4B-01..03.

One labelling slip in my own script: the case at `:6` ("cap 321 via device path") was actually sent over HTTP. The real device-path case is `:7`. Both are rejected.

## 5. Regressions

| Check | Status | Evidence |
|---|---|---|
| 0 cloud disclosures in Unfollow | **PASS** | `30-regressions.log` `"mode":"unfollow"` / `"cloud_disclosures":0` (Mac-side `GET :9092/api/state`) |
| … also after a guardian restart | **PASS** | `30-regressions.log` `locd pid before=240898050` → `locd pid after=240996354`, then `proof since_seq=1191 refused=2 cloud_disclosures=0 verified=1`, and `/api/state` again `"cloud_disclosures":0`. `run_proof.sh`: `17-run_proof.log:18` `replayed proof after the restart: {…"cloud_disclosures":0,"verified":true}` |
| In-car confirm only by uid 205 | **PASS** | `14-run_c1.log:39` `PASS 2: uids 0/200/220 refused with EACCES; …`; `:55` `PASS 3: request seq=479 committed by uid 205; …`; `30-regressions.log` `Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.` / `rc=3`; `50-button_pty.log:38` `VERDICT B1 PASS` |
| `last_crash` in `/api/state` | **PASS** | `12-run_r3fix.log:53` `after a crash: "last_crash":{"latency_us":155,"e2e_latency_us":367,"ts_ms":1796725985829}`; `:56` `PASS Q-DQ-last-crash`; `30-regressions.log` `"last_crash":{"latency_us":105` |
| No "parked" in the vocab word list | **PASS** | `30-regressions.log` `27: * Q-DQ (DQ-2 rulings): removed "parked" (false on live data).` (comment only) and `"parked" entries in the vocab[] word list: 0`; live `10-run_ai.log:402` `R4 parked HTTP 422 …"word 'parked' is not in the allowed vocabulary"` |
| Positive A-cases still accepted | **PASS** | `10-run_ai.log:30` `correct insight HTTP 200 …"Telltale recorded 84 signed receipts for the cloud on 7 nights (from receipt #113)."`; `:69` `16 long insights accepted=16`; `:382` `R4A-04 control total + all mods HTTP 200`; `:406` `R4 exact JSON: control HTTP 200` |

## 6. Final state of C

- C runs `13c92c4` (`40-final-state.log` `1817670521 93592 /data/telltale/tt_detect`, `3018756907 71064 /data/telltale/locd`) with all 15 processes up.
- The audit's runtime state (including my accepted probe insights I40–I51) was archived to `/data/telltale/archive-auditor-r4fix-final-1796726623`.
- tt_super was restarted fresh with `TT_UTC_OFFSET_MIN=660`. I backgrounded the ssh session and killed it.
- Dashboard state on C:
  - **Unfollow mode:** `40-final-state.log` `mode=unfollow …`, `"mode":"unfollow"`, `"cloud_disclosures":0`.
  - **No audit probe insights:** `AI insights (source ai): 0`. Only the rules insights R2/R3 show; R1 appears once the guardian seeds the week.
  - **`last_crash` is null:** the restart is fresh.

## Findings (new)

**R4B-01 · INFO · Whitespace runs are not bounded.**
- `Telltale recorded {F1.count}<300 spaces> for the cloud on {F1.nights}.` is accepted and stored verbatim (`21-…:8` `ACCEPTED valid + 300 spaces … "text":"Telltale recorded 84 signed receipts<spaces>for the cloud on 7 nights."`).
- It has no semantic effect: HTML collapses whitespace, and the grammar sees the same tokens. But it is the same "cheap padding" class R4A-06 closed for punctuation, and it consumes the render budget.
- **Action:** collapse whitespace runs to a single space when rendering, or reject a run of more than 1.

**R4B-02 · INFO · A raw tab is accepted on `/dev/detect-verify` and stored as `\u0009`.**
- `21-…:21` `"text":"Telltale\u0009recorded 84 signed receipts …"`. HTTP maps `\t` to a space (`tt_httpd.c:1960`), so the two paths differ.
- **Action:** map a tab to a space in `referee()`'s output, or treat it like any other control byte.

**R4B-03 · INFO · No sentence-case or final-period requirement.**
- `telltale recorded …` (`21-…:36`) and a sentence with no final `.` (`21-…:68`) are accepted.
- This is cosmetic only, because the grammar fixes the meaning. The dashboard shows the lowercase text as "verified".
- **Action:** optional. Require a capital start and a final `.`.

**R4B-04 · INFO · The length limit is unclear for T-AI-2 prompt authors.**
- The HTTP 400 text says `<= 600 chars`, but a 600-char text is refused (`21-…:11`).
- A 598-char text is refused by the referee with the bare reason `"insight too long"` (`21-…:10`), because the rendered text, with values expanded, must fit about 550 bytes.
- Both paths fail closed.
- **Action:** state the real budget, about 450 template characters, in the HANDOFF T-AI-2 notes, and make the 400 text say `< 600`.

**Notes (not findings):**
- The R4-A05 timestamp-only stale path is code-read only (NOT RUN live), as the specialist declared.
- `web/mock/d7.ts` still has the old wording (web-owned, declared in R4_RESULTS).
- R3F-09/10/12/13/14/15 are still out of scope.
- The rules text R2 uses `over {F2.days}`, which is not in the AI's F2 grammar (`across`/`on`). It is QNX's own internal text, so it is not checked by `g_check`, by design.

## Actions

| # | Action | Owner | Blocking |
|---|---|---|---|
| 1 | Merge `tt/r4`. The referee gate for T-AI-2 is lifted | Captain | — |
| 2 | R4B-04: document the ~450-character template budget in the T-AI-2 prompt notes | tt-qnx-principal-claude / T-AI-2 | no |
| 3 | R4B-01/02/03: whitespace normalisation, plus optional sentence form | tt-qnx-principal-claude | no |

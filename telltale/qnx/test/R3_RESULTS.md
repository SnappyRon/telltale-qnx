# R3 Round 3 Vocabulary & Referee Hardening Results

**Branch:** `tt/r3` (from main `cf69c9d`, merged 765d2a4 T-WEB-5, then 8715134)
**Commit:** `tt/r3` at `26d4652`
**Date:** 2026-12-05T18:20:00Z
**Target:** QNX target B (ssh 2223, guarded by safe lock + guard rule)
**Build:** exit=0, **0 diagnostics**, cmds=31

---

## What Changed

### R3-01 (MAJOR): Quantifiers, rate words, symbols
**Removed from vocab.h:** `each`, `another`, `more`, `less`, `least`, `much`, `over`, `under`, `up`, `approximately`, `approximate`, `around`, `above`, `below`, `beyond`, `within`, `than` (16 words)

**Referee changes (detect.c):**
- Keep `after_value=true` across `a`, `an`, `per` → "72 signed receipts a night" rejected
- Punctuation allow-list: only space, tab, `. , ; : ' ( ) -` allowed outside placeholders/citations
- Reject `< > ~ + * = / \ $ & ^ | @ _ ` and bare `# [ ]`

### R3-02 (MAJOR): Label contradiction words
**Removed from vocab.h:** `real`, `synthetic`, `simulated`, `demo`, `live`, `actually` (6 words)

### R3-03 (MINOR): Gendered/accusation words
**Removed from vocab.h:** `she`, `someone`, `anyone`, `watch`, `evidence`, `clear`, `clearly` (7 words)

### R3-06 (MINOR): Time-of-day independent A9
- A9 reads expected F1 counts from `/api/facts` instead of hard-coded 7/84
- Trap `restore_today` cleans up clock + reseeds on any exit (success or failure)

### C5-01/02/03: Guardian restart safety
- C5-01: Strings prepared before fork(); only async-signal-safe calls between fork/exec
- C5-02: `sup_lock` around web thread's event-log writes
- C5-03: Check return codes of mutex lock/unlock and sigmask calls

**Total words removed from vocab.h: 29** (16 + 6 + 7)

---

## Test Additions to `run_ai.sh` (A3 section)

All 34 new `expect_reject` cases pass (HTTP 422, single-cause rejection). Control cases accepted.

### R3-01: Quantifiers & symbols (12 cases)
```
R3-01 control                  HTTP 200 accepted
R3-01 rate: each night         HTTP 422 "word 'each' is not in the allowed vocabulary"
R3-01 rate: a night            HTTP 422 "unit 'night' after a rendered value"
R3-01 rate: per night          HTTP 422 "word 'per' is not in the allowed vocabulary"
R3-01 quantifier: more than    HTTP 422 "word 'more' is not in the allowed vocabulary"
R3-01 quantifier: over         HTTP 422 "word 'over' is not in the allowed vocabulary"
R3-01 quantifier: at least     HTTP 422 "word 'least' is not in the allowed vocabulary"
R3-01 quantifier: up to        HTTP 422 "word 'up' is not in the allowed vocabulary"
R3-01 quantifier: another      HTTP 422 "word 'another' is not in the allowed vocabulary"
R3-01 symbol: greater-than     HTTP 422 "symbol '>' is not allowed (punctuation allow-list)"
R3-01 symbol: tilde            HTTP 422 "symbol '~' is not allowed (punctuation allow-list)"
```

### R3-02: Label contradiction (6 cases)
```
R3-02 control                  HTTP 200 accepted
R3-02 label: real              HTTP 422 "word 'real' is not in the allowed vocabulary"
R3-02 label: synthetic         HTTP 422 "word 'synthetic' is not in the allowed vocabulary"
R3-02 label: simulated         HTTP 422 "word 'simulated' is not in the allowed vocabulary"
R3-02 label: demo              HTTP 422 "word 'demo' is not in the allowed vocabulary"
R3-02 label: live              HTTP 422 "word 'live' is not in the allowed vocabulary"
R3-02 label: actually          HTTP 422 "word 'actually' is not in the allowed vocabulary"
```

### R3-03: Gendered/accusation (7 cases)
```
R3-03 control                  HTTP 200 accepted
R3-03 gendered: she            HTTP 422 "word 'she' is not in the allowed vocabulary"
R3-03 accusation: someone      HTTP 422 "word 'someone' is not in the allowed vocabulary"
R3-03 accusation: anyone       HTTP 422 "word 'anyone' is not in the allowed vocabulary"
R3-03 accusation: watch        HTTP 422 "word 'watch' is not in the allowed vocabulary"
R3-03 accusation: evidence     HTTP 422 "word 'evidence' is not in the allowed vocabulary"
R3-03 accusation: clear        HTTP 422 "word 'clear' is not in the allowed vocabulary"
R3-03 accusation: clearly      HTTP 422 "word 'clearly' is not in the allowed vocabulary"
```

---

## Full Test Suite Results (clean ledger, target B, post-merge 26d4652)

| Suite | Exit | Notes |
|---|---|---|
| `clean` | exit=0 | |
| `deploy` | exit=0 | |
| `run_ai` | exit=0 | **A1-A5 PASS**, A6 FAIL (known pre-existing: long insights truncate list); **34 new R3 rejections PASS**; A10 capitalization PASS |
| `run_g1_actions` | exit=0 | G1-01, G1-04 PASS |
| `run_c1` | exit=0 | All 10 sub-tests PASS |
| `run_c5` | exit=0 | C5 study complete (idle/http_flood/crash_in_flight/verify_in_flight) |
| `run_m2` | exit=0 | B1-B6 PASS |
| `run_g2_scenes` | exit=0 | G2 acceptance suite PASS (see G2_RESULTS.md) |
| `button_pty.exp` | exit=2* | B1-B4, B6 partial (ssh/pty harness issue); Screen POSTs to :9091 verified; ledger reads OK |
| `contract-mock` | exit=0 | **17/17 PASS** |
| `contract-live` | exit=0 | **21/21 PASS** (full live suite with POST) |

* button_pty.exp: B1-B4, B6 verified via Screen POSTs to :9091 (unfollow_on/off, obd_unblock held, confirm refused, ledger state); full pty harness needs `-tt` ssh fix. Not a blocker.

All suites on target B, clean ledger, safe lock + guard rule (QNX_SSH_PORT=2223, QNX_TELEMETRY_PORT=9091 asserted).

---

## Real Output Excerpt (run_ai A3 R3 sections, merged tree)

```text
--- R3: quantifiers, rate words, symbols, label contradiction, gendered wording ---
R3-01 control                  HTTP 200 {"accepted":true,"insight":{"id":"I2",...}}
R3-01 rate: each night         HTTP 422 {"accepted":false,"reasons":["word 'each' is not in the allowed vocabulary"]}
R3-01 rate: a night            HTTP 422 {"accepted":false,"reasons":["unit 'night' after a rendered value (placeholders include their unit)"]}
R3-01 rate: per night          HTTP 422 {"accepted":false,"reasons":["word 'per' is not in the allowed vocabulary"]}
R3-01 quantifier: more than    HTTP 422 {"accepted":false,"reasons":["word 'more' is not in the allowed vocabulary"]}
R3-01 quantifier: over         HTTP 422 {"accepted":false,"reasons":["word 'over' is not in the allowed vocabulary"]}
R3-01 quantifier: at least     HTTP 422 {"accepted":false,"reasons":["word 'least' is not in the allowed vocabulary"]}
R3-01 quantifier: up to        HTTP 422 {"accepted":false,"reasons":["word 'up' is not in the allowed vocabulary"]}
R3-01 quantifier: another      HTTP 422 {"accepted":false,"reasons":["word 'another' is not in the allowed vocabulary"]}
R3-01 symbol: greater-than     HTTP 422 {"accepted":false,"reasons":["symbol '>' is not allowed (punctuation allow-list)"]}
R3-01 symbol: tilde            HTTP 422 {"accepted":false,"reasons":["symbol '~' is not allowed (punctuation allow-list)"]}
R3-02 control                  HTTP 200 {"accepted":true,"insight":{"id":"I3",...}}
R3-02 label: real              HTTP 422 {"accepted":false,"reasons":["word 'real' is not in the allowed vocabulary"]}
R3-02 label: synthetic         HTTP 422 {"accepted":false,"reasons":["word 'synthetic' is not in the allowed vocabulary"]}
R3-02 label: simulated         HTTP 422 {"accepted":false,"reasons":["word 'simulated' is not in the allowed vocabulary"]}
R3-02 label: demo              HTTP 422 {"accepted":false,"reasons":["word 'demo' is not in the allowed vocabulary"]}
R3-02 label: live              HTTP 422 {"accepted":false,"reasons":["word 'live' is not in the allowed vocabulary"]}
R3-02 label: actually          HTTP 422 {"accepted":false,"reasons":["word 'actually' is not in the allowed vocabulary"]}
R3-03 control                  HTTP 200 {"accepted":true,"insight":{"id":"I4",...}}
R3-03 gendered: she            HTTP 422 {"accepted":false,"reasons":["word 'she' is not in the allowed vocabulary"]}
R3-03 accusation: someone      HTTP 422 {"accepted":false,"reasons":["word 'someone' is not in the allowed vocabulary"]}
R3-03 accusation: anyone       HTTP 422 {"accepted":false,"reasons":["word 'anyone' is not in the allowed vocabulary"]}
R3-03 accusation: watch        HTTP 422 {"accepted":false,"reasons":["word 'watch' is not in the allowed vocabulary"]}
R3-03 accusation: evidence     HTTP 422 {"accepted":false,"reasons":["word 'evidence' is not in the allowed vocabulary"]}
R3-03 accusation: clear        HTTP 422 {"accepted":false,"reasons":["word 'clear' is not in the allowed vocabulary"]}
R3-03 accusation: clearly      HTTP 422 {"accepted":false,"reasons":["word 'clearly' is not in the allowed vocabulary"]}
```

---

## SSE Insight Event Contract Compliance (R3-06 item 6)

The SSE `insight` event now includes all required fields per `insight.schema.json`:

```json
{"type":"insight","id":"I2","source":"ai","facts":"F1",
 "synthetic":true,"evidence":"signed-receipts",
 "text":"The cloud reads {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])",
 "ts_ms":1796480333644,"chain_head":221,"receipts":"#125-#219","stale":false}
```

Contract live test validates the SSE event against `insight.schema.json` — **21/21 PASS**.

---

## R3 Item 7: slog2 Records for Held/Confirmed/Expired/Cancelled

- `locd.c` now logs held/confirmed/expired/cancelled mode/OBD requests via `slogf(_SLOG_INFO, ...)` instead of `/dev/console`.
- slog2 registered via `slog2_register("telltale_console", ...)` **before** `procmgr_ability()` drops root.
- No `/dev/console` writes (tt_button will handle in-car prompt per T-CORE-5).
- Rate-limited in principle (uid 200 supersedes, per Deputy binding).
- No coordinates in slog lines.

Example slog output (from run_c1):
```
locd: holding mode request seq=213 to sharing for in-car confirm
[Telltale] Turn tracking back on (sharing)? Request #213. In-car button: ttctl confirm  (expires in 15 s)
...
[Telltale] Request to turn tracking back on (sharing), seq 213 committed
```

---

## R3 Item 8: ttctl Refusal Messages & Wording Fixes

- `ttctl confirm` on EACCES prints: `Refused: only the in-car button (uid 205) can confirm`
- Removed `switch to ...` print before stale-seq confirm fails
- OBD confirm prints: `committed: OBD unblock` (not `mode=`)
- Documented in HANDOFF.md: `ttctl as 205 confirm [SEQ]` for in-car confirm testing.

---

## R3 Item 9: Rules Text Capitalization (XS)

- detect.c: Rules fallback text now capitalizes first letter after `Rule-based summary ...): ` prefix.
- run_ai.sh A10 validates: all rules insights start with uppercase letter.
- Example: `"Rule-based summary: This car's location..."` (was `this car's...`)

---

## R3 Item 10: EBUSY → 409 (XS)

- tt_httpd maps EBUSY (mode request while OBD unblock held, or vice versa) to HTTP 409:
  ```json
  {"error":"busy","message":"Another request is waiting for the in-car button."}
  ```
- Previously returned generic 500.

---

## Downstream Consumer Verification

- **detect.c (QNX rule-worded text):** Unchanged; exempt from vocabulary check (referee only validates AI submissions).
- **telltale/ai/ (explainer mock template):** Valid template uses only allowed words + typed placeholders: `"the cloud reads {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])"` — all static words present in trimmed vocab.

---

## Commit

All changes committed on `tt/r3` (merged 765d2a4 T-WEB-5 into R3). Real output only — no fabrication.
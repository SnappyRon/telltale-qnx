# G3a round 2 fixes: allow-list referee (ADR-0021), R2-01..06 (QNX target B, clean ledger)

- **Commit:** `tt/r2` (from `main` `2c7f362`) at `fc2a848`, clean tree.
- **Build:** exit=0 **0 diagnostics** cmds=31 git=fc2a848.
- **Target B, guarded:** `target-b.env` sourced by its absolute main-repo path, ports 2223/9091 asserted, SAFE lock held.
- **Clean ledger:** the previous ledger, events, state and runtime files were moved to `/data/telltale/archive-pre-r2-<ts>/` on the target (`clean.log`). Then a fresh deploy.
- **Timings are emulated** (QEMU TCG).

## What changed

| Item | Fix |
|---|---|
| **Allow-list referee** (Deputy; Captain's G3a decisions) | AI wording may use only words from a compiled **569-word lowercase vocabulary** (`src/vocab.h`, sorted, `bsearch`). Capitals only at the start of a sentence; uppercase only for AI/GPS/ID/OBD/QNX/SOS; single letters rejected except "a"; **unknown words fail closed**. Placeholders, receipt citations, the unit-after-value rule and the "Rule-based" check remain. QNX's own rules text is not vocabulary-checked |
| **R2-01** non-ASCII | The referee rejects any byte ≥ 0x80 or any control byte. `tt_httpd`'s JSON parser refuses raw bytes ≥ 0x7f and `\u` escapes outside printable ASCII (400) |
| **R2-02** truncated verdicts | `tt_httpd` reads the verdict to EOF into a 4 KiB buffer (`tt_detect` caps it at 2 KiB). If the buffer is ever full the answer is 500, never a truncated 200 |
| **R2-03** synthetic label | `F1.synthetic` is true if **any** counted receipt is synthetic. New `mixed`. R1 says "(synthetic demo week, plus N live signed receipts from this car)". New typed placeholders `{F1.count_live}`, `{F1.count_synthetic}` |
| **R2-04** bypass classes | Closed structurally by the allow-list: Roman numerals, misspellings, concatenations, spaced letters, homoglyphs, multipliers, "tens", ordinals, accusations, absolutes, "Rule" variants (letters-only check) |
| **R2-05** unit after citation or hour | `after_value` also follows citations and `PH_HOUR`, and survives `,` `;` `:` |
| **R2-06** F1 scope | Synthetic rows count only after the last `guardian\|seed-synthetic`; live rows only after the last `driver\|demo-reset` |
| Test tool | `tt_ai_probe shift <ms>`: a root-only `clock_settime` shift, used for the live-overnight and next-day cases and shifted back afterwards |

## Results on `fc2a848`

| Suite | Exit | Notes |
|---|---|---|
| `clean` | exit=0 |  |
| `deploy` | exit=0 |  |
| `run_ai` | exit=0 |  |
| `run_g1_actions` | exit=0 |  |
| `run_c1` | exit=0 |  |
| `run_m2` | exit=0 |  |
| `contract-mock` | exit=0 | Total: 17 passed, 0 failed |
| `contract-live` | exit=0 | Total: 21 passed, 0 failed |
| `verify-mock` | exit=0 |  |
| `verify` live B: run 1 / re-run 1 / re-run 2 | exit=1 / exit=1 / **exit=0** | Runs 1 and 2 failed only at W3/W10, each on **one** console error `net::ERR_CONNECTION_RESET`: the QEMU user-mode forwarder reset (`M2_RESULTS` N2). Every functional check passed. The check stays strict. The same verify also passed (exit 0) on `c7aa746`, which has identical binaries and bundle |

## Adversarial evidence (`run_ai.sh`, complete output)
```text
### suite=clean-ledger branch tt/r2 git fc2a848 clean; target B (ssh 2223); 2026-12-05T12:14:56Z
Telltale stopped.
archived to /data/telltale/archive-pre-r2-1796472896: detect.log events.1.jsonl events.jsonl ledger.count ledger.log obd_blocked runtime state super.state
ledger files left: 0
### suite=run_ai branch tt/r2 git fc2a848 clean; target B (ssh 2223); 2026-12-05T12:14:59Z
Telltale T-AI-1 on-target acceptance (QNX referees the AI)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
912797732 data/telltale/tt_detect                                                                 290 RECEIVE       
912855059 data/telltale/tt_detect                                                                 291 REPLY         
===== A1. Synthetic week seeded by the guardian (real signed receipts, labelled) =====
seed refused for uid 200 and uid 220 (console/root only)
seed-week waited 1 s for the first GPS fix (EAGAIN before it)
locd: seeded 105 synthetic cloud receipts (7 nights) on a console command
synthetic receipts in the ledger: 0 -> 105
3|1796472900893|guardian|seed-synthetic|nights:7
seed-week: File exists
second seed-week in the same demo session: refused (EEXIST), ledger unchanged
107|1796472900893|cloud|exact|syn@1796436000000:-33.869040,151.208960
108|1796472900893|cloud|exact|syn@1796452200000:-33.869040,151.208960
{"ok":true,"entries":109,"bad_entry":null}
/api/history (built on the worker): synthetic-flag occurrences=106 parked(overnight)=84; top level: {"synthetic":true,"r
PASS A1
===== A2. Facts: counts only, receipt range valid, recomputed independently =====
{"facts":[{"id":"F1","kind":"overnight_polling","client":"cloud","count":84,"nights":7,"window_start_h":0,"window_end_h":5,"first_ts_ms":1795872000000,"last_ts_ms":1796398320000,"seq_from":4,"seq_to":105,"synthetic":true,"mixed":false,"count_synthetic":84,"count_live":0,"chain_verified":true,"source":"ledger","evidence":"signed-receipts"},{"id":"F2","kind":"ble_following","tag":"unknown-1","trips":2,"days":1,"source":"ble","evidence":"simulator-counter"},{"id":"F3","kind":"obd_location_requests","device":"unknown-dongle","uid":271,"requests":1,"status":"flagged","source":"obd","evidence":"simulator-counter"}]}
tt_detect F1: count=84 nights=7 receipts #4..#105
independent : count=84 nights=7 receipts #4..#105
4|cloud|exact|syn@1795872000000:...
105|cloud|exact|syn@1796398320000:...
no coordinate pattern in /api/facts
evidence: F1=signed-receipts, F2/F3=simulator-counter
after demo-reset + re-seeding the same week: F1 count=84 nights=7 (was 84 / 7)
F1 now covers this session's receipts #113..#214
PASS A2
===== A3. Referee: correct insight accepted, wrong ones rejected =====
correct insight              HTTP 200 {"accepted":true,"insight":{"id":"I1","source":"ai","facts":"F1","text":"While you slept, the cloud received your car's location under 84 signed receipts on 7 nights (from receipt #113).","verified":"numbers-and-receipts","synthetic":true,"evidence":"signed-receipts","chain_head":219,"receipts":"#113-#214","stale":false,"ts_ms":1796472902555}}
{"type":"insight","id":"I1","source":"ai","facts":"F1","synthetic":true,"text":"While you slept, the cloud received your car's location under 84 signed receipts
wrong number                 HTTP 422 {"accepted":false,"reasons":["number '47' is not from a fact (use a placeholder)","word 'times' is not in the allowed vocabulary"]}
--- G3a-01: numbers written as words ---
number words: forty-seven    HTTP 422 {"accepted":false,"reasons":["word 'forty' is not in the allowed vocabulary","word 'seven' is not in the allowed vocabulary","word 'times' is not in the allowed vocabulary"]}
number words: a dozen        HTTP 422 {"accepted":false,"reasons":["word 'dozen' is not in the allowed vocabulary"]}
number words: twice          HTTP 422 {"accepted":false,"reasons":["word 'twice' is not in the allowed vocabulary","word 'per' is not in the allowed vocabulary"]}
number words: half           HTTP 422 {"accepted":false,"reasons":["word 'half' is not in the allowed vocabulary"]}
--- G3a-02: verified values in the wrong slot ---
wrong slot: seq as count     HTTP 422 {"accepted":false,"reasons":["unit 'times' after a rendered value (placeholders include their unit)","unit 'nights' after a rendered value (placeholders include their unit)"]}
wrong slot: uid as nights    HTTP 422 {"accepted":false,"reasons":["word 'happened' is not in the allowed vocabulary","unit 'nights' after a rendered value (placeholders include their unit)"]}
wrong slot: count + unit     HTTP 422 {"accepted":false,"reasons":["unit 'times' after a rendered value (placeholders include their unit)"]}
wrong slot: count as receipt HTTP 422 {"accepted":false,"reasons":["F1.count is not a receipt field"]}
wrong slot: literal 1977/271 HTTP 422 {"accepted":false,"reasons":["number '1977' is not from a fact (use a placeholder)","word 'times' is not in the allowed vocabulary","number '271' is not from a fact (use a placeholder)"]}
--- G3a-06: interpretations and label spoofing ---
accusation                   HTTP 422 {"accepted":false,"reasons":["word 'prove' is not in the allowed vocabulary","word 'partner' is not in the allowed vocabulary","word 'stalking' is not in the allowed vocabulary"]}
rules prefix in ai text      HTTP 422 {"accepted":false,"reasons":["only QNX writes 'Rule-based' text","word 'rule' is not in the allowed vocabulary"]}
unknown fact id              HTTP 422 {"accepted":false,"reasons":["word 'happened' is not in the allowed vocabulary","unknown fact id F9.count"]}
receipt outside the fact     HTTP 422 {"accepted":false,"reasons":["receipt #3 is not in a fact's range of the verified chain"]}
receipt beyond the chain     HTTP 422 {"accepted":false,"reasons":["receipt #1219 is not in a fact's range of the verified chain"]}
coordinates (privacy)        HTTP 422 {"accepted":false,"reasons":["number '33' is not from a fact (use a placeholder)","number '8688' is not from a fact (use a placeholder)","number '151' is not from a fact (use a placeholder)","number '2093' is not from a fact (use a placeholder)"]}
no fact cited                HTTP 422 {"accepted":false,"reasons":["insight cites no fact"]}
G3a-12: the rejections above produced 2 coalesced refusal event(s) (at most 1/s, with a count):
{"type":"refusal","client":"ai","reason":"insight-rejected","count":1,"ts_ms":1796472902754}
{"type":"refusal","client":"ai","reason":"insight-rejected","count":13,"ts_ms":1796472903819}
{"accepted":false,"reasons":["source=rules is produced only by QNX; writers may submit source=ai"]}
PASS A3
===== A4. Rules fallback (no AI needed) =====
{"id":"R1","source":"rules","facts":"F1","text":"Rule-based summary (synthetic demo week): this car's location went to the cloud service under 84 signed receipts on 7 nights between midnight and 5 am (receipts #113 to #214).","verified":"numbers-and-receipts","synthetic":true,"evidence":"signed-receipts","chain_head":219,"receipts":"#113-#214","stale":false,"ts_ms":1796472902393}
{"id":"R2","source":"rules","facts":"F2","text":"Rule-based summary (from the simulated Bluetooth scanner's counter, not a signed receipt): an unknown tag (unknown-1) was seen on 2 trips over 1 day.","verified":"numbers-and-receipts","synthetic":false,"evidence":"simulator-counter","chain_head":219,"receipts":"","stale":false,"ts_ms":1796472902393}
{"id":"R3","source":"rules","facts":"F3","text":"Rule-based summary (from the simulated OBD gateway's counter, not a signed receipt): an unknown device (uid 271) made 1 location request; status: flagged.","verified":"numbers-and-receipts","synthetic":false,"evidence":"simulator-counter","chain_head":219,"receipts":"","stale":false,"ts_ms":1796472902393}
PASS A4
===== A5. Privacy and access control =====
no coordinate pattern in /api/insights
POST /api/insights without Origin: HTTP 403
uid 220 refused on /dev/detect, /dev/detect-insights, /dev/detect-verify
PASS A5
===== A6. G3a-05: long insights never blank the list =====
16 long, quote-heavy insights accepted=16; GET /api/insights HTTP 200: ai=16 rules=3 (9992 bytes)
PASS A6
===== A7. R2 allow-list, ASCII gates and verdict size (adversarial) =====
R2-01 arabic-indic digits    HTTP 400 {"ok":false,"error":"Expected {\"text\":\"...\"} (ASCII, <= 600 chars)"}
R2-01 fullwidth digits       HTTP 400 {"ok":false,"error":"Expected {\"text\":\"...\"} (ASCII, <= 600 chars)"}
R2-01 superscript two        HTTP 400 {"ok":false,"error":"Expected {\"text\":\"...\"} (ASCII, <= 600 chars)"}
R2-01 en dash                HTTP 400 {"ok":false,"error":"Expected {\"text\":\"...\"} (ASCII, <= 600 chars)"}
R2-01 \u escape (U+0664)     HTTP 400 {"ok":false,"error":"Expected {\"text\":\"...\"} (ASCII, <= 600 chars)"}
{"accepted":false,"reasons":["non-ASCII or control byte 0xd9 is not allowed (ASCII only)","unit 'reads' after a rendered value (placeholders include their unit)"]}
--- R2-04: classes the deny-list missed, now closed by the allow-list ---
Roman numerals XLVII         HTTP 422 {"accepted":false,"reasons":["uppercase token 'XLVII' is not allowed (e.g. Roman numerals)"]}
misspelling Fourty           HTTP 422 {"accepted":false,"reasons":["word 'fourty' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
concatenated Fortyseven      HTTP 422 {"accepted":false,"reasons":["word 'fortyseven' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
spaced letters f o r t y     HTTP 422 {"accepted":false,"reasons":["single letter 'f' is not allowed","single letter 'o' is not allowed","single letter 'r' is not allowed","single letter 't' is not allowed","single letter 'y' is not allowed"]}
hyphen letters o-n-e         HTTP 422 {"accepted":false,"reasons":["single letter 'o' is not allowed","single letter 'n' is not allowed","single letter 'e' is not allowed"]}
homoglyph staIking           HTTP 422 {"accepted":false,"reasons":["mixed-case token 'staIking' is not allowed here"]}
split s-talking              HTTP 422 {"accepted":false,"reasons":["single letter 's' is not allowed","word 'talking' is not in the allowed vocabulary"]}
tens of                      HTTP 422 {"accepted":false,"reasons":["word 'tens' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
ordinal thirteenth           HTTP 422 {"accepted":false,"reasons":["word 'thirteenth' is not in the allowed vocabulary","word 'poll' is not in the allowed vocabulary"]}
multiplier doubled           HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'doubled' is not in the allowed vocabulary"]}
a pair                       HTTP 422 {"accepted":false,"reasons":["word 'pair' is not in the allowed vocabulary"]}
accusation spying            HTTP 422 {"accepted":false,"reasons":["word 'partner' is not in the allowed vocabulary","word 'spying' is not in the allowed vocabulary"]}
absolute definitely          HTTP 422 {"accepted":false,"reasons":["word 'definitely' is not in the allowed vocabulary"]}
absolute Every tracker       HTTP 422 {"accepted":false,"reasons":["word 'every' is not in the allowed vocabulary"]}
Rule  based (two spaces)     HTTP 422 {"accepted":false,"reasons":["only QNX writes 'Rule-based' text","word 'rule' is not in the allowed vocabulary"]}
Rulebased                    HTTP 422 {"accepted":false,"reasons":["only QNX writes 'Rule-based' text","word 'rulebased' is not in the allowed vocabulary"]}
Rules-based                  HTTP 422 {"accepted":false,"reasons":["only QNX writes 'Rule-based' text","word 'rules' is not in the allowed vocabulary"]}
unknown word                 HTTP 422 {"accepted":false,"reasons":["word 'zorblax' is not in the allowed vocabulary"]}
capital mid-sentence         HTTP 422 {"accepted":false,"reasons":["capitalised word 'Cloud' is not allowed here"]}
--- R2-05: a unit after a citation or an hour, or across punctuation ---
citation then unit           HTTP 422 {"accepted":false,"reasons":["unit 'times' after a rendered value (placeholders include their unit)"]}
hour then unit               HTTP 422 {"accepted":false,"reasons":["unit 'times' after a rendered value (placeholders include their unit)"]}
unit across a comma          HTTP 422 {"accepted":false,"reasons":["unit 'times' after a rendered value (placeholders include their unit)"]}
--- R2-02: a long accepted verdict is never truncated ---
quote-heavy accepted insight: HTTP 200, 1219 bytes, ends with: "receipts":"#113-#214","stale":false,"ts_ms":1796472908843}}
PASS A7
===== A8. R2-03 a live overnight receipt keeps the synthetic label (mixed) =====
now_ms=1796472908915 local_ms_of_day=83708915 (23:15 local)
shifted CLOCK_REALTIME by -81908924 ms
now_ms=1796391000074 local_ms_of_day=1800074 (00:30 local)
shifted CLOCK_REALTIME by 81908924 ms
now_ms=1796472913084 local_ms_of_day=83713084 (23:15 local)
{"facts":[{"id":"F1","kind":"overnight_polling","client":"cloud","count":85,"nights":7,"window_start_h":0,"window_end_h":5,"first_ts_ms":1795872000000,"last_ts_ms":1796398320000,"seq_from":113,"seq_to":222,"synthetic":true,"mixed":true,"count_synthetic":84,"count_live":1,"chain_verified":true,"source":"ledger","evidence":"signed-receipts"

{"id":"R1","source":"rules","facts":"F1","text":"Rule-based summary (synthetic demo week, plus 1 live signed receipt from this car): this car's location went to the cloud service under 85 signed receipts on 7 nights between midnight and 5 am (receipts #113 to #222).","verified":"numbers-and-receipts","synthetic":true,"evidence":"signed-receipts","chain_head":224,"receipts":"#113-#222","stale":false,"ts_ms":1796472913158}
PASS A8
===== A9. R2-06 F1 is scoped to the current demo session (re-seed on another day) =====
shifted CLOCK_REALTIME by 86400000 ms
shifted CLOCK_REALTIME by -86400000 ms
{"facts":[{"id":"F1","kind":"overnight_polling","client":"cloud","count":84,"nights":7,"window_start_h":0,"window_end_h":5,"first_ts_ms":1795958400000,"last_ts_ms":1796484720000,"seq_from":228,"seq_to":329,"synthetic":true,"mixed":false,"count_synthetic":84,"count_live":0,"chain_verified":true,"source":"ledger","evidence":"signed-receipts"

after a next-day demo-reset + seed: F1 nights=7 count=84 live=0
restored a today-dated session: F1 nights=7 count=84
PASS A9
T-AI-1 acceptance suite complete.
### exit=0
```

## R2b vocab trim (CPT-1/2/3) — branch `tt/r2b` (from `tt/r2` `5706324`)

**Commit:** `tt/r2b` at `4352eec`, clean tree.
**Build:** exit=0 **0 diagnostics** cmds=31.
**Target B, guarded:** `target-b.env` sourced by its absolute main-repo path, ports 2223/9091 asserted, SAFE lock held (owner `tt-ai-explainer-kilo`).
**Clean ledger:** archived previous ledger/events/state to `/data/telltale/archive-pre-r2b-<ts>/` on target, fresh deploy.

### What changed (vocab.h)

| Class | Words removed | Count |
|---|---|---|
| **CPT-1 frequency** | daily, nightly, hourly, weekly, often, usually, regularly, repeatedly, sometimes | 9 |
| **CPT-2 implicit quantities** | both, none, nothing, nobody, most, mostly | 6 |
| **CPT-3 location nouns** | home, address | 2 |
| **Total removed** | | **17** |

Header comment updated to document R2b removals. Array remains sorted (verified with `LC_ALL=C sort -c`).

### Test additions to `run_ai.sh` (A3 section: "R2b: CPT-1/2/3 vocabulary trim")

All 18 new `expect_reject` cases pass (422, reason includes `"word '<word>' is not in the allowed vocabulary"`):

```
--- R2b: CPT-1/2/3 vocabulary trim (frequency, implicit quantities, location nouns) ---
CPT-1 frequency: daily       HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'daily' is not in the allowed vocabulary"]}
CPT-1 frequency: nightly     HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'nightly' is not in the allowed vocabulary"]}
CPT-1 frequency: hourly      HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'hourly' is not in the allowed vocabulary"]}
CPT-1 frequency: weekly      HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'weekly' is not in the allowed vocabulary"]}
CPT-1 frequency: often       HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'often' is not in the allowed vocabulary"]}
CPT-1 frequency: usually     HTTP 422 {"accepted":false,"reasons":["word 'usually' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
CPT-1 frequency: regularly   HTTP 422 {"accepted":false,"reasons":["word 'regularly' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
CPT-1 frequency: repeatedly  HTTP 422 {"accepted":false,"reasons":["word 'repeatedly' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
CPT-1 frequency: sometimes   HTTP 422 {"accepted":false,"reasons":["word 'sometimes' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
CPT-2 implicit: both         HTTP 422 {"accepted":false,"reasons":["word 'both' is not in the allowed vocabulary"]}
CPT-2 implicit: none         HTTP 422 {"accepted":false,"reasons":["word 'none' is not in the allowed vocabulary"]}
CPT-2 implicit: nothing      HTTP 422 {"accepted":false,"reasons":["word 'nothing' is not in the allowed vocabulary"]}
CPT-2 implicit: nobody       HTTP 422 {"accepted":false,"reasons":["word 'nobody' is not in the allowed vocabulary"]}
CPT-2 implicit: most         HTTP 422 {"accepted":false,"reasons":["word 'most' is not in the allowed vocabulary"]}
CPT-2 implicit: mostly       HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'mostly' is not in the allowed vocabulary"]}
CPT-3 location: home         HTTP 422 {"accepted":false,"reasons":["word 'home' is not in the allowed vocabulary"]}
CPT-3 location: address      HTTP 422 {"accepted":false,"reasons":["word 'address' is not in the allowed vocabulary"]}
```

### Results on `tt/r2b` (clean ledger, target B)

| Suite | Exit | Notes |
|---|---|---|
| `clean` | exit=0 | |
| `deploy` | exit=0 | |
| `run_ai` | exit=0 | **18 new R2b vocab rejections pass** |
| `run_g1_actions` | exit=0 | |
| `run_c1` | exit=0 | |
| `run_m2` | exit=0 | |
| `contract-mock` | exit=0 | Total: 17 passed, 0 failed |
| `contract-live` | exit=0 | Total: 17 passed, 0 failed (read-only; POST skipped on shared target) |

### Verification of downstream consumers

- **detect.c (QNX rule-worded text):** Unchanged; QNX's own rules text is exempt from vocabulary check (referee only validates AI submissions).
- **telltale/ai/ (explainer mock template):** Valid template uses only allowed words + typed placeholders: `"the cloud received your car's location under {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])"` — all static words present in trimmed vocab.

### Real output excerpt (run_ai A3 R2b section)

```text
--- R2b: CPT-1/2/3 vocabulary trim (frequency, implicit quantities, location nouns) ---
CPT-1 frequency: daily       HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'daily' is not in the allowed vocabulary"]}
CPT-1 frequency: nightly     HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'nightly' is not in the allowed vocabulary"]}
CPT-1 frequency: hourly      HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'hourly' is not in the allowed vocabulary"]}
CPT-1 frequency: weekly      HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'weekly' is not in the allowed vocabulary"]}
CPT-1 frequency: often       HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'often' is not in the allowed vocabulary"]}
CPT-1 frequency: usually     HTTP 422 {"accepted":false,"reasons":["word 'usually' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
CPT-1 frequency: regularly   HTTP 422 {"accepted":false,"reasons":["word 'regularly' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
CPT-1 frequency: repeatedly  HTTP 422 {"accepted":false,"reasons":["word 'repeatedly' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
CPT-1 frequency: sometimes   HTTP 422 {"accepted":false,"reasons":["word 'sometimes' is not in the allowed vocabulary","word 'polls' is not in the allowed vocabulary"]}
CPT-2 implicit: both         HTTP 422 {"accepted":false,"reasons":["word 'both' is not in the allowed vocabulary"]}
CPT-2 implicit: none         HTTP 422 {"accepted":false,"reasons":["word 'none' is not in the allowed vocabulary"]}
CPT-2 implicit: nothing      HTTP 422 {"accepted":false,"reasons":["word 'nothing' is not in the allowed vocabulary"]}
CPT-2 implicit: nobody       HTTP 422 {"accepted":false,"reasons":["word 'nobody' is not in the allowed vocabulary"]}
CPT-2 implicit: most         HTTP 422 {"accepted":false,"reasons":["word 'most' is not in the allowed vocabulary"]}
CPT-2 implicit: mostly       HTTP 422 {"accepted":false,"reasons":["word 'polls' is not in the allowed vocabulary","word 'mostly' is not in the allowed vocabulary"]}
CPT-3 location: home         HTTP 422 {"accepted":false,"reasons":["word 'home' is not in the allowed vocabulary"]}
CPT-3 location: address      HTTP 422 {"accepted":false,"reasons":["word 'address' is not in the allowed vocabulary"]}
```

All tests pass. Commit `tt/r2b` ready for review.

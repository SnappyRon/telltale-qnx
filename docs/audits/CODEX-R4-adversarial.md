# R4 adversarial review

**Reviewer** `tt-backup-codex-1` · **Baseline** `tt/r4@f0f1369` · **Disposition** CHANGES REQUESTED before connecting an LLM.

R4's positive grammar closes the recorded R3 re-audit corpus. The grammar pass can nevertheless stop before the end of a submission, and a fully parsed F1 clause can still combine a subset count with the overall fact's nights and receipt provenance. Hold provider rollout until both acceptance paths are closed.

This was a static review of the pinned source, tests, handoff and committed evidence. No QNX target, SSH, network or harness was used. New cases are specified by acceptance class and expected result for defensive regression coverage.

## Prior finding dispositions

Source paths below are relative to `telltale/qnx/` unless specified.

| Prior item | Status | Evidence and remaining scope |
|---|---|---|
| **R3F-01** Actor, action, direction and unsupported conclusion | **PARTIAL** | `src/detect.c:823–849,872–908` pins actors, verbs and fields for parsed clauses. `src/detect.c:954–970` requires a fact-backed form and rejects standalone prose in the token stream. A13 records old actor/action/direction cases rejected (`test/logs/r4/10-run_ai.log:287–296`). R4-A01 can skip clause enforcement, and R4-A03 identifies an unsupported reading even within the recognized F1 verbs. |
| **R3F-02** Negation, wrong units, alias and overlapping totals | **PARTIAL** | `src/detect.c:764–767,842–854,886–890` separates counts and duration slots. `src/detect.c:919–926` counts the three F1 quantities as one group, and lines 1193–1194 reject listed negation and hedging. A12/A13 reject the old examples (`10-run_ai.log:246–270,298–302`). A subset count can still qualify with the aggregate nights or unrelated provenance (R4-A02). |
| **R3F-03** Rate and time scope | **PARTIAL** | `src/detect.c:817–820,850–869,927–938` fixes ordered hour slots, scans recognized tokens for time nouns and requires the nights modifier when a count uses a clock window. `10-run_ai.log:272–274,304–309` confirms the recorded rate and recency cases. The nights slot has aggregate scope even with subset counts. The F1 object alternative keeps the hour-window option without requiring nights. The grammar's whole-input guarantee also depends on R4-A01. |
| **R3F-04** Personal and accusatory wording | **PARTIAL** | `src/detect.c:825–832` permits only neutral cloud subjects and non-personal location objects. Lines 966–970 reject arbitrary prose within the checked tokens. A13 rejects the prior personal cases (`10-run_ai.log:311–314`), and `src/vocab.h:18–27` documents the removed pronouns and parked token. Ordinary permission, current-state and SOS vocabulary is still available outside the checked token stream (R4-A01). |
| **R3F-05** Literal/interior receipt IDs and invalid evidence binding | **PARTIAL** | `src/detect.c:1057–1109` accepts only F1 sequence placeholders for external citations, validates their bounds and rejects repeat use of a placeholder. `g_citep()` at lines 801–814 checks strictly increasing range endpoints. The old interior-ID, repeated-placeholder and bare-field cases are rejected (`10-run_ai.log:316–319`). The verified endpoints identify members of aggregate F1, and they are still allowed as provenance for a different subset or as single-source attribution for an aggregate (R4-A02). |
| **R3F-06** HTTP shape and citation lexer | **FIXED** | `src/tt_httpd.c:1920–1945` requires one top-level text field, then the closing brace and end of body. Lines 1947–1979 enforce printable ASCII decoding. `src/detect.c:1093–1098` rejects literal external citations, including signed or space-prefixed forms before they can succeed. A13 records both literal rejections, three malformed HTTP bodies and a whitespace-tolerant positive control (`10-run_ai.log:320–325`). R4-A01 concerns the subsequent grammar pass. |
| **R3F-07** Stale fingerprints | **PARTIAL** | `src/detect.c:1260–1274` now captures chain success, fact presence, F1 split/count/endpoint fields, F2 tag/counts, and F3 device/UID/count/status. Lines 1375–1378 compare that value and treat truncation as stale. The previously reported OBD-status failure is fixed in the recorded unchanged-request-count case (`10-run_ai.log:328–333`). The F1 timestamps emitted at lines 487–495 are absent from the signature, despite the “every field” claim. The boolean represents verification status, not the identity of the cited verified data. See R4-A05. |
| **R3r2-01** Meaning-changing clauses, about 30 bypasses | **PARTIAL** | A12 at `test/run_ai.sh:506–543` covers old negation, modality, approximation, recounting, rate, misattribution and reversal classes. The committed A12 passes (`10-run_ai.log:246–284`). The R4 grammar closes that corpus. Its general guarantee remains open through R4-A01 and the valid-but-misleading F1 combinations in R4-A02/A03. |
| **R3r2-02** V1–V4 documentation overclaims | **FIXED for the original wording** | `HANDOFF.md:511–515` now says the positional rules constrain the value's slot. `src/detect.c:644–647` makes the same distinction. The new claims that every clause is checked and no interpretation can enter (`HANDOFF.md:550,568–570`, `src/detect.c:671–672`) are still too strong until R4-A01/A02 are fixed. |
| **R3r2-03** Proof replay and deployment | **PARTIAL** | `src/ledger.c:254–259` includes the synthetic-receipt exclusion. The committed B replay records 102 synthetic rows, 0 real cloud disclosures and a passing restart check (`test/logs/r4/17-run_proof.log:18–24`). `test/R4_RESULTS.md:4–6,140` limits the evidence to B and leaves the final running state unchecked. A and C deployment status remains unverified in this review. |
| **R3r2-04** BLE uptime test and “fresh boot” | **FIXED** | `test/run_r3fix.sh:126–136` reads the system monotonic clock through `tt_ai_probe uptime` and removes the hard-coded claim. `src/ai_probe.c:30–35` uses `tt_ms(CLOCK_MONOTONIC)`, the same basis as `src/ble_sim.c:168–175`. `test/logs/r4/12-run_r3fix.log:59–64` records the measured bound and pass. Optional trip capping was not done and is disclosed at `HANDOFF.md:582`. |
| **R3r2-05** QNX rule fallback says “under” | **FIXED** | `src/detect.c:1334–1343` emits a new R1 using “The cloud service received”. A4 checks the rule output (`10-run_ai.log:58–61`). The separate web mock still has the old wording, explicitly noted by `HANDOFF.md:577`. |

## New findings

### R4-A01 · BLOCKER · The positive grammar can silently validate a prefix

`g_tokenize()` at `src/detect.c:690–695` stops when `n < G_MAX` becomes false. It returns only `n` at line 749, without exposing whether it reached the end of the template. The token loop counts punctuation separately at lines 740–744. The output renderer has a byte limit at lines 1008–1012, but the token budget can be exhausted while the template and rendered output are still within their respective byte limits.

`g_check()` uses only that token count (`src/detect.c:915–924,954–974`) and deliberately permits wordless, valueless clauses. The first pass renders the complete lexically valid input and then calls the grammar pass (`src/detect.c:1196–1233`). If the checked prefix produces no grammar reason, `verify_insight()` stores the complete rendered text and returns acceptance (lines 1403–1429). Thus the remainder can contain a proposition that the fixed clause grammar would refuse, as long as the first-pass lexical checks still allow its words. That includes unsupported actor/action or sharing-direction claims and assurances made with allowed permission or SOS vocabulary. The first pass still catches raw invented digits, ordinary forbidden vocabulary and the exact removed parking adjective. The gap concerns the acceptance of propositions assembled from individually permitted words and known placeholders.

**Fix.** Fail closed if tokenization cannot consume the entire template. Pass a structured success/error result through to `g_check()`. Use one tokenizer for syntax and rendering, or require both passes to consume identical input. A direct unit test should exercise an input above the token budget and assert a stable rejection before any accepted verdict is created. Also keep a positive control below the budget.

### R4-A02 · MAJOR · Subset counts inherit unrelated nights and receipt provenance

`scan_ledger()` at `src/detect.c:273–298` creates separate live and synthetic counts but only one union night tally and one aggregate endpoint pair. `fact_raw()` at lines 422–432 allows either count whenever aggregate F1 exists, including when that subset has zero receipts. The grammar accepts each subset via `g_is_count1()` (lines 764–767,842–844), then accepts aggregate nights and optional citations unconditionally (lines 850–869). `g_citep()` at lines 801–814 checks syntax and ordering, and the receipt reader at lines 1102–1109 checks membership in aggregate F1's range. Neither compares a citation's subset with the selected quantity. A qualifying endpoint authenticates one row, so a single-source citation does not establish that the entire aggregate was derived from that row.

A synthetic-only snapshot can therefore produce a clause assigning the synthetic nights or an actual synthetic receipt to the live quantity. Mixed snapshots can attach a night tally from one population to the other. These are authentic numbers in an unsupported relationship. The final `synthetic` label is inferred from the entire F1 at lines 1279–1287, independently of that relationship.

**Fix.** Make the AI grammar total-only until QNX exposes separate nights and matching receipt evidence for each population. If subset forms are retained, prevent aggregate modifiers from attaching to them unless the renderer explicitly labels them as aggregate context. Use endpoint citations as evidence links with clear scope, and distinguish an endpoint span from every intervening receipt.

### R4-A03 · MAJOR · A receipt aggregate is allowed to assert cloud reads or delivery

`g_clause_f1()` treats cloud `received`, `reads` and `read` as interchangeable both before receipt quantities and before a location object (`src/detect.c:825–849`). The object branch may pass with an hour window alone, because `main_value && win && !on` does not apply and final success includes `win` (lines 865–869). F1 records historical signed entries. The actual disclosure path takes a receipt lease before replying to the caller (`src/locd.c:923–945,1088–1102`), reuses that lease for repeat reads, and also seeds signed cloud rows for simulated history (`src/locd.c:694–696`). The signed evidence supports a receipt tally for the cloud client. It cannot establish how many reads completed, that the cloud read the receipts themselves, or that collection is ongoing.

**Fix.** Use a past-tense, evidence-led form that states what QNX recorded for the cloud client and distinguishes seeded records. Drop present-tense action and receipt-as-object verbs. For an aggregate observation window, include the validated night tally and require a suitable count. Align the internal R1 wording with that scope as well.

### R4-A04 · MINOR · Apostrophes and the F2 appeared form disagree across the two passes

The renderer preserves standalone apostrophes (`src/detect.c:1150–1157,1224–1227`). `g_tokenize()` discards them outside a word because its recognized punctuation list at lines 740–746 omits the apostrophe. Quote-like punctuation can therefore survive in user-facing text without being checked as part of a clause. Separately, `g_clause_f2()` advertises `appeared on` at line 876, but `hedge_words` lists `appeared` at line 678 and G1 rejects it at lines 1193–1194. The handoff repeats that unreachable alternative at line 556.

**Fix.** Reject standalone apostrophes, retaining those within approved tokens. Remove the conflicting F2 alternative from the grammar and documentation, or explicitly authorize the complete unambiguous phrase in the shared parser. Cover both with parser tests.

### R4-A05 · MINOR · F1's stale signature and provenance claims need narrower wording

`fact_sig()` includes the core displayed fields and catches the earlier OBD status case. Its F1 serialization at `src/detect.c:1262–1266` omits the first/last time fields reported at lines 487–495. `label_insight()` stores a chain head separately (line 1284), and line 1378 tests currentness against the signature only. An ordinary append after an unchanged observation may correctly leave the observation current. The signature cannot distinguish a change to omitted metadata or prove identity of the cited receipts across a different verified snapshot with equivalent included values.

**Fix.** Define which provenance fields must be stable, include those fields or a verified identity of the cited evidence, and document that scope instead of “every field”. Do not conflate a change at the end of the ledger with a change to the evidence actually cited.

## Regression cases for the specialist

Use local parser fixtures or parameterized tests for these acceptance classes. The table gives expected results and the condition to isolate.

| Case | Expected assertion |
|---|---|
| Input that exceeds the grammar token budget while remaining within HTTP and rendering bounds | Reject before storing or emitting an accepted insight. Verify complete input consumption on the positive control. |
| Extra clause with unrelated safety, certification, emergency, parking, personal/coercive, or sharing-direction assertions | Reject after a syntactically valid fact clause. Include naturally sized cases and exercise the token-budget failure independently. |
| Synthetic-only F1 plus a live quantity and aggregate night or citation qualifier | Reject the incompatible relation or render a QNX-owned absence statement with separate provenance. |
| Mixed F1 with live and synthetic samples on disjoint nights or different endpoint subsets | Any permitted subset wording uses that subset's nights and evidence. Aggregate controls continue to work. |
| Failed or coalesced disclosure reply covered by a signed receipt, or seeded synthetic receipts | Verified wording remains at receipt level and makes no delivery/read-count assertion. |
| Shifted count/period slots, invented numbers, forbidden parking text, reversed sharing direction | Keep fail-closed coverage on both detector and exact HTTP JSON path. |
| Standalone quote-like ASCII punctuation and contradictory F2 action alternatives | Renderer and grammar agree on the complete accepted language. |
| Change a field committed to a stored observation's provenance while preserving count and request tally | Readback must mark the observation stale if the cited evidence changed. |

## Evidence check

`git diff a6b7352..f0f1369` reports no differences under `telltale/qnx/src` or for `test/run_ai.sh`. The committed probe log contains 31 rejected outcomes, zero accepted, and exit 0. The committed AI run reports A11/A12/A13 passes and exit 0 (`10-run_ai.log:234,284,337,339`). Those results support the preexisting corpus claims. They do not cover the token budget, F1 subset provenance, or the newly identified receipt wording issue.


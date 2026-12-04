# T-WEB-3 review, round 1 — "Proof it's off" card (D5/W12) + SOS end-to-end timing (D3/W13-W15)

**Reviewer:** tt-web-rev-kilo (independent; did not write or edit the implementation)
**Under review:** branch `tt/web`, commits `2df66e9`, `ecf9798`, `9a756b6`, `abd013b` (range `7773aa1..abd013b`), worktree `QNX-hackathon-worktrees/web`
**Reviewed:** Dec 5, 2026 · **Card:** `git show main:telltale/tasks/T-WEB-3.md` (D5, D3, W12–W15) · **Context:** `main:docs/audits/AUDIT-G0-baseline.md` (G0-01, G0-02)
**Method:** as in T-WEB-2-r1 (same session): my own `npm ci` / `npm run build` / `npm run verify` runs, my own mock on `:9096` (ports 9090–9092 untouched), curl wire probes for D5/D3, and a 37-check Playwright DOM harness of my own writing. No PNG opened; screenshots checked by `sips` dimensions + mtime. The full-suite-integrity (mutation) battery and compliance sweeps are reported in T-WEB-2-r1 §2/§4 and apply to this task's commits (`aaa4a94..abd013b`); W14 depends on them.

**Pre-review snapshot:** HEAD `abd013b`; `git status --porcelain` clean; no implementation file touched by me.

---

## 1. Acceptance criteria W12–W15 (+ D5, D3)

| Criterion | Verdict | Evidence (my runs, commit abd013b) |
|---|---|---|
| **W12** proof card only in `unfollow`; numbers match API; tamper turns it red | **PASS** | curl D5: sharing → `{"mode":"sharing","hasProof":false}` (key absent per D5 "present only while unfollow"); after `unfollow_on` → `{"mode":"unfollow","proof":{"since_seq":4,"since_ts_ms":1796410993586,"refused":3,"cloud_disclosures":0,"verified":true}}`; after `unfollow_off` → key absent again. DOM (my harness): card absent in sharing; visible in unfollow with heading `Since Unfollow (1s)`, seq chip `from receipt #4` matching `since_seq`, refused/cloud numbers equal to a live `/api/state` (dom=2 vs api=3, within the 1 Hz-vs-1.5 s poll race; cloud `0` exactly, styled green). After `tamper_demo`: card gets `proof-card-tampered` class with red border (`rgba(248,113,113,0.62)`) and status text exactly `log altered at entry #2` (matches the SSE `ledger_verify` `bad_entry:2` in my curl capture); after `Verify Chain` it returns to `proof-card-ok` / `signed log verified ✓`. Card hides again on resume. |
| **W13** both SOS timings render with correct labels; missing `e2e_latency_us` graceful | **PASS** | curl D3: SSE `event: crash` → `data: {"latency_us":38,"e2e_latency_us":112,"ts_ms":…}` (e2e beside latency, per D3). DOM: two rows labelled `Guardian release` → `38 µs (mock)` and `SOS app has coordinates` → `112 µs (mock)`, sub-label `Mock placeholder · Not a QNX measurement`. Routed `source:"qnx"` probe with a `crash` event carrying only `latency_us:42` → renders `42 µs (emulated)`, **no e2e row** (`[data-testid="sos-e2e-latency"]` count 0), no MOCK badge, 0 console errors. `crash` handler keeps previous values only for finite numbers (`App.tsx:359-368`) — no NaN/garbage path. |
| **W14** `npm ci && build && verify` pass, 0 console errors, no new deps, all existing checks intact | **PASS** | My runs: `npm ci` 0 vulnerabilities; build `tsc --noEmit` 0 errors, JS 62.61 kB / 20.90 kB gz; `npm run verify` → `=== ALL ACCEPTANCE CRITERIA (W1–W15) PASSED ===`, `0 console errors and 0 page errors`, `0` external requests (41 runtime requests, all `/api/*`). My independent 37-check harness: 0 console/page errors across the full flow. No new deps (`package.json`, `THIRD_PARTY_NOTICES.md` unchanged since `aaa4a94`). Integrity of the suite proven by the 8-mutation battery in T-WEB-2-r1 §2 (W12/W13 mutants M4/M5 caught; originals M6/M7/M9 caught). |
| **W15** no trademarks/PII; honest wording; card never over-claims | **PASS** | Card copy: `Since Unfollow (…)` · `attempts refused` · `sent to the cloud` (0 in green) · `signed log verified ✓` / `log altered at entry #N`. No "no one can track you" class claims — the two new `FORBIDDEN_PATTERNS` now enforce exactly that (mutation M7 showed the ban list bites). 0 green metric is factual ("0 sent to the cloud"), matching `cloud_disclosures:0` from the API. Restrained tone; no fear language. Brand/PII sweeps clean (T-WEB-2-r1 §4). |
| **Mock support for D5/D3, verify extended additively** (card scope 3) | **PASS** | `mock/server.ts`: `unfollow*` counters (`:170-173`), mode-receipt on unfollow entry (`:296-302`), refusal/disclosure counters (`:267-269,286-288`), `proof` built into the state snapshot only in unfollow (`:607-615`), `e2e_latency_us` on crash (`:385-392`). `scripts/verify-criteria.ts` gains only additions + the D4/W13 relabel; all 14 original assertions intact (T-WEB-2-r1 §2). |
| **Screenshots regenerated + HANDOFF updated** (card scope 4) | **PASS** | 8/8 PNGs 1920×1080 (`sips`), mtimes 05:49:47–05:50:01 vs commit `abd013b` 05:51; capture script unchanged. `HANDOFF.md` gains D5/W12 and D3/W13 rows plus unedited verify output (its `refused=8` vs my `refused=9` is the honest jitter of a live counter). |

---

## 2. Contract conformance (D5, D3)

| Check | Result |
|---|---|
| `proof` shape `{since_seq, since_ts_ms, refused, cloud_disclosures, verified}` | **PASS** — exact field set/types; `verified` is wired to the real ledger chain (`verifyLedgerChain(ledger).ok`, `mock/server.ts:613`), not a constant. |
| `proof` presence rule (only while `unfollow`) | **PASS** — absent in sharing/discreet (curl + DOM + verify assertion at `verify-criteria.ts:172-178`). |
| `e2e_latency_us` optional on `crash`, next to `latency_us` | **PASS** — wire-verified; missing value renders no row; QNX probe shows `(emulated)` labelling per D4/W13. |
| `since_ts_ms: 0` edge | **PASS** — `ProofCard.tsx:29-32` falls back to plain "Since Unfollow" when the timestamp is 0 or in the future (defensive, matches the D5 example where it is 0). |
| Consistency of mock's refusal accounting | **PASS** — `refused` counts non-`dormant` refusals since the unfollow receipt (`recordClientRefusal`), so the post-restart refusal (`triggerKillGuardian`) and storm refusals are included; the initial `revoked` emission on mode switch is inside the window by design (it is a refusal the driver caused). Semantics documented in HANDOFF. |

## 3. G0-01/G0-02 framing check (does the UI over-claim?)

- The card claims exactly what the mock produces: refusals, cloud disclosures, chain verification, and cites the receipt number (`from receipt #N`) — the "signed statement" shape the audit asked for (G0-01 correction 4). It does **not** claim "proof no one can track you".
- The SOS panel says "SOS app has coordinates" only when `e2e_latency_us` is present, and labels both rows `(mock)` with the sub-label "Mock placeholder · Not a QNX measurement" — consistent with G0-02's instruction to say what is actually measured. On a QNX server without D2/D3 yet, the rows fall back to `Released (emulated)` and no e2e row.

## 4. Compliance table (REVIEW_CHECKLIST §6 — mandatory)

| Row | Requirement | Verdict | Evidence |
|---|---|---|---|
| B3 | Functions as depicted | **PASS** | Every W12/W13 capability reproduced live by me (curl + DOM); no UI state exists only in screenshots. |
| B5/B7 | Deps per terms; notices | **PASS** | No new dependencies; notices unchanged. |
| B6 | Original work | **PASS** | `ProofCard.tsx` and all mock/verify additions are new original code in this branch. |
| B8 | No malicious behaviour | **PASS** | Tamper demo still copy-only (curl: `/api/ledger/verify` → `ok:true` right after `tamper_demo`); no new network behaviour. |
| C8 | No trademarks/logos | **PASS** | Sweep clean (substring false positives only); screenshots not opened, but the rendered DOM they capture is text-verified brand-free. |
| C11 | No PII; synthetic data | **PASS** | No PII introduced; synthetic-week labelling carried over from T-WEB-2. |
| B1/C3 | QNX 8.0 | **N/A (Core)** | D2 (locd receipts) and D3 measurement are Core deliverables; the UI already renders both contract shapes. |
| Others | Operator/Captain-owned | **N/A** | As in T-WEB-1-r1 §4. |

No compliance row FAIL.

## 5. Findings

No BLOCKER, no MAJOR.

1. **MINOR — after `tamper_demo`, the card (red, "log altered at entry #2") and `/api/state` `proof.verified:true` intentionally disagree, because the mock's tamper touches only a copy while `verified` reflects the real chain.** This is correct per §4/D5 ("if `verified` is false, **or the tamper demo ran**, the card turns red") and per T-WEB-1's non-destructive demo design; the card's red state is driven by the SSE `ledger_verify` event (`ProofCard.tsx:19`). Risk: a future `tt_httpd` that forgets to emit `ledger_verify` (ok:false) on tamper would leave the card green while a judge expects red. Fix: document the two-source rule in `QUESTIONS.md` and keep the D2 `ledger_verify` emission in the Core contract.
2. **MINOR — verify's W12 number-match uses a ±2 tolerance** on `refused` (`verify-criteria.ts:297-301`) to absorb the 1 Hz tick vs 1.5 s UI-poll race. A falsification of ≤2 would evade the suite (my M4 mutant with +7 was caught). Fix: quiesce the tick during the check or assert the DOM catches up to a previously-read API value.
3. **MINOR — the mock's `e2e_latency_us = 112` is a second placeholder constant.** Same status as the 38 µs/14 ms pair: labelled "(mock)" with the honest sub-label, satisfying W13/W7 as written; adopt the real A/B number from `M*_RESULTS.md` when T-CORE-3 measures it (tracking here so the placeholder doesn't survive into the video).
4. **NOTE —** `ReceiptsLedger` renders the new `driver`/`mode` receipt rows from raw strings, so `tt_httpd` should reuse those exact strings (contract note shared with T-WEB-2-r1 Finding 3); a `chip-mode` CSS class is absent, so the row renders with the base chip style — cosmetic only.
5. **NOTE —** the "signed log verified ✓" button scrolls to `#receipts-ledger` (`App.tsx:550-553`), satisfying the card's "links to the receipts panel" requirement; verified by the anchor's presence (`ReceiptsLedger.tsx:49`).

## 6. Verdict

**APPROVE.**

W12–W15 all PASS with independently reproduced evidence: the proof card appears exactly in `unfollow`, its numbers track `/api/state`, the tamper demo turns it red and re-verification restores it; both SOS timings render with the contract-correct labels and degrade gracefully when `e2e_latency_us` is absent; the suite was extended additively and survived my 8-mutation battery; wording never claims more than the data shows. Findings 1–3 are consistency/hygiene notes for the `tt_httpd` (D2/D3) integration, none of which block this task.

*Reviewed with: node 24.12.0, npm 11.6.2, Playwright/Chromium (cache), curl, sips. Harness and mutants held in `/tmp`, not committed.*

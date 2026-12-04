# T-WEB-2 review, round 1 — honest numbers (D4/W7-W8) + secure control plane (G0-04 web side, W9-W11)

**Reviewer:** tt-web-rev-kilo (independent; did not write or edit the implementation)
**Under review:** branch `tt/web`, commits `4e3aa7d`, `1233145`, `4d768eb`, `7773aa1` (range `aaa4a94..7773aa1`), worktree `QNX-hackathon-worktrees/web`
**Reviewed:** Dec 5, 2026 · **Card:** `git show main:telltale/tasks/T-WEB-2.md` (D4, W7–W11) · **Context:** `main:docs/audits/AUDIT-G0-baseline.md` (G0-03, G0-04)
**Method:** every command below was run by me on the review commits. I rebuilt from `npm ci` in `telltale/web`, ran `npm run build` and `npm run verify` myself, ran my own mock instance on `:9096` (`PORT=9096 MOCK_AUTOPLAY=0 node mock/server.ts`; ports 9090–9092 untouched), curl-probed the control rules at the wire level, and verified every UI-facing criterion by rendered DOM text with my own Playwright harness (37 checks, `/tmp`, not committed). I never opened the PNGs; screenshots were checked by existence, `sips` dimensions and mtime only.

**Pre-review snapshot:** `git rev-parse HEAD` → `abd013b` (T-WEB-3 head; the T-WEB-2 delta is `aaa4a94..7773aa1`, re-verified in isolation) · `git status --porcelain` → clean · no implementation file touched by me.

---

## 1. Acceptance criteria W7–W11 (+ D4)

| Criterion | Verdict | Evidence (my runs) |
|---|---|---|
| **W7** no constant presented as measured; MOCK badge visible | **PASS** | `npm run verify` → `[W7] Zero "measured" claims found in mock/ or src/`. My grep: `grep -rn "measured" mock/ src/` → 0 hits (was false at G0-03: `mock/server.ts` said "Measured pulse -> SOS release latency" — now `// Placeholder mock values (not QNX measurements).` at `mock/server.ts:385,401`). `GET /api/state` returns `"source":"mock"` (curl: `{"source":"mock","mode":"sharing",...}`). DOM: `[data-testid="mock-data-badge"]` present, text exactly `MOCK DATA`, visible, title "Telemetry served by the local §4 mock server (not QNX hardware or QEMU)". Timing labels now read `38 µs (mock)`, `112 µs (mock)`, `14 ms (mock)`; `source:"qnx"` probe renders `42 µs (emulated)`; missing `source` renders 0 badges (D4 "unknown → no badge" honoured). Sub-label for mock: "Mock placeholder · Not a QNX measurement". |
| **W8** synthetic week labelled in API and UI | **PASS** | curl `GET /api/history?hours=168` → `{"synthetic":true,"records":18}` (R6 honoured). DOM: `[data-testid="synthetic-week-label"]` text exactly `synthetic week (simulated)`, visible in the Detections panel. |
| **W9** control POST headers; mock 403s bad requests (curl evidence) | **PASS** | My curl probes against `:9096`: form-encoded → `403 {"ok":false,"error":"Forbidden: Content-Type must be application/json (got \"application/x-www-form-urlencoded\")"}`; missing `X-Telltale-Driver` → `403 …Missing or invalid X-Telltale-Driver: 1 header`; foreign `Origin: https://evil.example` → `403 …Foreign Origin rejected (evil.example !== localhost:9096)`; `Origin: null` → `403 …Invalid Origin header: null`; `Content-Type: text/plain` + foreign Origin (the G0-04 no-preflight attack) → `403`; correct JSON + header → `200 {"ok":true}`. UI side: my Playwright run captured the real `unfollow_off` POST — `Content-Type: application/json`, `X-Telltale-Driver: 1` (`src/api.ts:62-64`). |
| **W9 (UI part)** in-car 2-second hold before `unfollow_off` | **PASS** | DOM interaction in my harness: short click on `Hold 2s to Resume` → mode stays `UNFOLLOW`, **0 control POSTs**; pointer hold 2.25 s → exactly one POST, body `{"action":"unfollow_off"}`, mode → `SHARING`. Bonus beyond card scope: loosening `unfollow → discreet` now also requires a 2 s hold (`confirmLoosenDiscreet` bar, `TelltaleControl.tsx:287-315`). |
| **W10** build + verify, 0 console errors, < 500 KB gz, no new deps | **PASS** | `npm ci` (0 vulnerabilities), `npm run build` = `tsc --noEmit` (0 errors) + `vite build` (JS 62.61 kB / 20.90 gz, CSS 17.95 kB / 4.25 gz, index 0.56 kB / 0.36 gz ≈ **25.5 KB gz total**, 5.1 % of budget). `npm run verify` → `=== ALL ACCEPTANCE CRITERIA (W1–W15) PASSED ===` with `0 console errors and 0 page errors`. My harness independently recorded 0 console/page errors across sharing → unfollow → crash → tamper → resume → D4 probes. `git diff aaa4a94 HEAD -- package.json THIRD_PARTY_NOTICES.md` → empty (preact only, notices unchanged). |
| **W11** no trademarks, no PII, honest wording | **PASS** | Brand sweep over `src/ mock/ public/ index.html dist/`: only substring false positives (`proofcard` ⊃ "fca", `#FCA5A5` hex, comment "map tiles"); verify's `\b`-bounded ban list passes. PII sweep: no emails, no phone numbers, no addresses; coordinates remain the synthetic Sydney CBD loop. New copy is factual and restrained ("attempts refused", "sent to the cloud", "Mock placeholder · Not a QNX measurement"). Footer + prior-art phrases intact (asserted by verify). |
| **Screenshots regenerated** (card scope 4) | **PASS** | 8/8 PNGs in `screenshots/`, all `1920×1080` per `sips`, mtimes 2026-12-05 05:49:47–05:50:01, i.e. immediately before commit `abd013b` (05:51); `scripts/capture-storyboard.ts` unchanged since `aaa4a94`, so the captures are of the new UI (badge + labels are DOM-verified above). `git status` clean after all builds. |

**HANDOFF.md** updated per card scope 4: port note (9090–9092 reserved), D4/D5/R6/D3 wire behaviour, G0-04 rules, and unedited `npm run build` / `npm run verify` / curl output including my expected 403 reasons.

---

## 2. CRITICAL check: `scripts/verify-criteria.ts` extended, never weakened

`git diff aaa4a94 HEAD -- telltale/web/scripts/verify-criteria.ts` reviewed line by line. All 14 original `throw` assertions from `aaa4a94` are present at HEAD with identical semantics (dist exists; gzip < 500 KB; cross-origin request; initial SHARING; final UNFOLLOW; TAMPER DETECTED badge; Fail-closed guardian; non-`/api/*` runtime requests; console errors; forbidden patterns; required honest phrases; THIRD_PARTY_NOTICES; 8 screenshots). Two patterns were **added** to `FORBIDDEN_PATTERNS` (`no one|nobody can track you`) — additive. New blocks (W7 grep, D4/W8/W12/W13/W9 checks, `assert403`, external `VERIFY_URL` mode) are pure additions.

**One original assertion was modified, by contract:** `aaa4a94` line 130 required the SOS latency to contain `emulated`; HEAD line 235 requires `(mock)` for `source:"mock"` and `(emulated)` otherwise. This is exactly the D4/W13 relabel ("(mock)" for mock data, "(emulated)" for QNX data) — a mock server that still claimed "emulated" for placeholder numbers was itself the G0-03 defect. The check is strictly stronger now: it also covers the e2e row and the guardian downtime, and a separate probe asserts the QNX branch (`verify-criteria.ts:443`, expects `42 µs (emulated)`).

**Mutation tests (my runs against a throwaway copy in `/tmp`; repo untouched). Each row is a deliberate defect; the suite must fail:**

| Mutation | Expected | Actual failure |
|---|---|---|
| M1: mock Origin-mismatch check returns `null` | W9a bites | `Error: W9 FAIL (foreign Origin): expected HTTP 403, got 200` |
| M2: UI drops `X-Telltale-Driver` header (rebuilt) | W9b bites | suite fails — mock 403s the headerless POST, hold-verify times out (`waitForFunction: Timeout 30000ms exceeded` after `[telltale-mock] 403 … Missing or invalid X-Telltale-Driver`); the header assertion at `verify-criteria.ts:383` is the second layer |
| M3: MOCK badge JSX removed (rebuilt) | W7 bites | `Error: W7 FAIL: MOCK DATA badge missing when source="mock"` |
| M4: proof numbers falsified (`refused + 7`) (rebuilt) | W12 bites | `Error: W12 FAIL: ProofCard mismatch DOM(refused=15) vs API({"…","refused":9,…})` |
| M5: `(mock)` timing label dropped (rebuilt) | modified label check bites | `Error: W7/W6 FAIL: SOS latency missing "(mock)" label: 38 µs` |
| M6: `dist/` deleted (original W1/W4) | original bites | `Error: W1/W4 FAIL: dist/ directory not found.` |
| M7: `AirTag` rendered in UI (rebuilt; original W6) | original bites | `Error: W6/W11 FAIL: Forbidden claim matched /\b(?:AirTag\|Apple\|…)\b/i in rendered UI text.` |
| M9: "Measured on target" comment reintroduced | W7 grep bites | `Error: W7 FAIL: Found "measured" claim in mock/server.ts` |

All eight mutants were caught. The suite was extended, not weakened.

---

## 3. G0-04 control-plane assessment (mock side)

- Enforced in one place (`mock/server.ts:619-656`, applied at `:828-835`) **before** body parsing: Host presence → Origin (if sent) must parse and match Host → `Content-Type` (media type, params tolerated) must be `application/json` → `X-Telltale-Driver: 1`. 403 with a specific reason; body never parsed on rejection (`req.resume()` drains).
- The browser attack G0-04 describes (cross-site `fetch`/form POST, no preflight) is closed at every layer I could reach with curl and Playwright.
- `GET /api/ledger`, `/api/state`, `/api/history` remain unauthenticated read endpoints — unchanged from §4 and T-WEB-1; the per-boot token (G0-04 correction #3) is Core/`tt_httpd` scope and is not claimed anywhere in the web UI.

## 4. Compliance table (REVIEW_CHECKLIST §6 — mandatory)

| Row | Requirement | Verdict | Evidence |
|---|---|---|---|
| B3 | Functions as depicted | **PASS** | Every new capability (badge, labels, 403s, hold, synthetic tag) reproduced live by me against my own mock instance; HANDOFF evidence matches my output. |
| B5 | Third-party deps per terms | **PASS** | Dependency set unchanged from T-WEB-1 (preact + dev/build deps; `npm ci` 0 vulnerabilities). |
| B6 | Original work | **PASS** | All new code hand-written in this branch; no vendored/minified files in `src/`. |
| B7 | Licenses + notices | **PASS** | `THIRD_PARTY_NOTICES.md` unchanged; no new dependency to list (W10). |
| B8 | No malicious behaviour | **PASS** | 403 path only *rejects* requests; no eval/`new Function`; my harness saw 0 external requests; tamper demo still mutates a copy only (`/api/ledger/verify` → `ok:true` after `tamper_demo` in my curl run). |
| C8 | No trademarks/logos | **PASS** | Sweep above: only substring false positives; new UI text is generic ("Bluetooth tracker tag" wording untouched). |
| C11 | No PII; synthetic data | **PASS** | Sweep above; synthetic week now explicitly labelled (improves C11 honesty). |
| B1/C3 | Runs on QNX 8.0 | **N/A (Core)** | Web side is servable by `tt_httpd` unchanged (relative URLs, same-origin `/api/*` asserted by verify). |
| Others | Operator/Captain-owned | **N/A** | As in T-WEB-1-r1 §4. |

No compliance row FAIL.

## 5. Findings

No BLOCKER, no MAJOR.

1. **MINOR — Origin is compared only against the request's own Host header; Host-spoofed requests without `Origin` pass.** `mock/server.ts:626-640`: when `Origin` is absent, a request with `Host: attacker.example` + correct Content-Type + driver header (DNS-rebinding shape from a non-browser client) is accepted; the mock never checks Host against its own identity. The in-browser CSRF vector G0-04 targets is fully closed (browsers always send Origin on cross-site POSTs), so the demo narrative holds. Fix: in `validateControlRequest`, when `Origin` is absent, accept only `Host` values matching `localhost`/`127.0.0.1`/the bound host (mock is a dev/demo server); ensure `tt_httpd` implements the full Host+token checks (G0-04 correction #3).
2. **MINOR — placeholder timing values are still untraced constants (38 µs / 112 µs / 14 ms).** `mock/server.ts:385-387,401-402`. G0-03 offered two corrections: `null` values, or values copied from a dated `M*_RESULTS.md` line. The card (binding) chose "clearly mock values" + honest comments + `source:"mock"`, which is what shipped, and W7 as written passes. Residual risk: screenshots 06/07 still show 38 µs/14 ms — fine only because G0-03 correction (3) bans mock screenshots from README/Devpost/video. Fix before video recording: either adopt the real M1 numbers (925 µs / 30 ms, referenced to `test/M1_RESULTS.md`) or record those beats from `tt_httpd` only.
3. **NOTE — `/api/ledger` now contains a `client:"driver", precision:"mode", data:"unfollow"` receipt row** (`mock/server.ts:296-302`), the mock-side representation of the G0-01 correction (1) mode receipt that T-CORE-3/D2 will produce. §4 on main doesn't define this row kind; the UI renders it fine (raw strings; `ReceiptsLedger.tsx:123-131`), and `LedgerEntry` typing was widened (`types.ts:66-67`). Needs a one-line §4 ruling so `tt_httpd`'s mode receipt uses identical `client`/`precision` strings; suggest recording it in `QUESTIONS.md` (which was not extended this round).
4. **NOTE —** `verify-criteria.ts` W12 number-match uses a ±2 tolerance on `refused` (line 299) because the mock's 1 Hz tick advances the API count between fetch and DOM read. Reasonable; a falsification of ≤2 would slip past (M4 with +7 caught). Tighten by quiescing the tick or asserting monotonic catch-up if you want exactness.

## 6. Verdict

**APPROVE.**

W7–W11 all PASS with independently reproduced evidence (curl wire probes, DOM checks, full verify run, 8/8 screenshots by metadata). The G0-04 web side is genuinely enforced, not just displayed; D4 is implemented exactly as contracted, including the missing-source and qnx branches. The critical ask — that `verify-criteria.ts` was only extended — is proven by diff review plus eight mutation tests in which every original and new assertion failed when it should. Findings 1–2 are demo-hygiene items for the tt_httpd/video milestone, neither blocks this task.

*Reviewed with: node 24.12.0, npm 11.6.2, Playwright/Chromium (cache), curl, sips. Harness and mutant copies held in `/tmp`, not committed.*

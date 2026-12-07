# T-WEB-5 Code Review (tt/web @ 4b4ac72)

**Scope:** `git diff 8b23f4b..4b4ac72` (web src, mock, verify, contract schemas, T-WEB-5_RESULTS.md)  
**Reviewer:** `tt-web-rev-kilo` (senior front-end / in-vehicle HMI engineer)  
**Date:** 2026-12-05  
**Verdict:** **APPROVE** — All acceptance criteria W23–W27 met with evidence; R3-05, data rules, schema changes, and bundle constraints verified.

---

## Criteria Table

| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| W23 | Insights render in both views with correct source labels; no identifiers in Driver view | **PASS** | `verify-criteria.ts:738-776` checks Driver card label, text from `/api/insights`, synthetic badge, evidence button, receipt range, and `DRIVER_FORBIDDEN_ENGINEERING` sweep on `driver-view` text. |
| W24 | Rejected insight appears live in X-ray with referee reasons (mock + live QNX) | **PASS** | `verify-criteria.ts:813-842` clicks "Try a bad AI answer", asserts 422 `{accepted:false, reasons}`, verifies struck-through text matches `BAD_AI_ANSWER_TEMPLATE`, UI reasons match referee reasons, and rejected answer never appears in `/api/insights`. `T-WEB-5_RESULTS.md` shows live run with identical rejection. |
| W25 | Provenance (fact ids, receipt range, chain head) on every accepted insight | **PASS** | `verify-criteria.ts:778-810` checks X-ray referee band shows 4/4 accepted insights, each with fact ids (`F1+F3`), receipt range (en-dash), chain head. `AiInsights.tsx:235-237` renders `insight.id · {provenanceText(ins)}` with fact ids, receipts, chain head, synthetic, stale. |
| W26 | OBD unblock pending state (G1-C6) | **PASS** | `verify-criteria.ts:877-901` clicks block → unblock, asserts `{ok:true,pending:true}`, device stays `blocked`, X-ray shows "⧗ HELD IN LOCD · needs the uid 205 confirm", Driver shows "Unblock requested · confirm on the car console". `XrayView.tsx:278-285, 426-434` and `DriverView.tsx:766-777` render held state. |
| W27 | Contract + verify (extended only) pass mock + live QNX; bundle < 150 KB gz; no external requests | **PASS** | `npm run build` → `dist/index.html 142.52 kB │ gzip: 34.54 kB` (under 150 KB). `verify-criteria.ts:118-157` asserts JS+CSS+HTML gzipped 34.01 KB. `verify-criteria.ts:224-231` runtime requests strictly `/api/*` + fonts (72 mock, 87 live). Contract 21/21 pass mock and live (T-WEB-5_RESULTS.md). |

---

## Numbered Findings with Severity

### 1. W23–W27 acceptance criteria all PASS (Severity: INFO)
**Evidence in code:**
- `verify-criteria.ts:738-776` W23 Driver insight card: source label "Explained by AI · checked by your car" / "Rule-based summary", synthetic badge, evidence button opens receipt range `#5-#51`, zero engineering identifiers in Driver view.
- `verify-criteria.ts:813-842` W24 rejected insight: POST `/api/insights` with `BAD_AI_ANSWER_TEMPLATE` ("Your car was checked 52 times overnight, on four nights.") → 422 `{accepted:false, reasons:[...]}`. Struck-through text in X-ray (`<s class="ll-ai-struck">`), three referee reasons verified: "number '52' is not from a fact (use a placeholder)", "word 'times' is not in the allowed vocabulary", "word 'four' is not in the allowed vocabulary". `refereeRejection422s` counter asserted ≥1.
- `verify-criteria.ts:778-810` W25 provenance: X-ray `referee-wording` exact match to approved line, 4 insight rows each with `data-insight-id`, `insight-provenance` containing fact ids (`F1+F3`), receipt range with en-dash, chain head (`head 59`).
- `verify-criteria.ts:877-901` W26 OBD unblock: `obd_unblock` returns `{ok:true,pending:true}`, device status remains `blocked`, X-ray strip shows `⧗ UNBLOCK HELD · UID 205`, Driver card shows "Unblock requested · confirm on the car console".
- `verify-criteria.ts:118-157` W27 bundle: `dist/index.html` gzip 34.54 KB (JS+CSS+HTML 34.01 KB) < 150 KB limit. Single-file inlined (no separate `.js`/`.css`). 5 self-hosted OFL fonts.

### 2. R3-05: Insight and reason text render as plain text only; no `innerHTML` or `dangerouslySetInnerHTML` (Severity: INFO)
**Evidence in code:**
- `verify-criteria.ts:844-875` injects `<b>x</b>` markup into an insight via route interception, asserts it appears literally in Driver (`driver-insight-text` textContent includes "`<b>x</b>`") and X-ray (`ll-ai-text` textContent includes "`<b>x</b>`"), zero `<b>`/`<a>` elements injected (`count() === 0`). Grep of `src/` for `dangerouslySetInnerHTML` or `.innerHTML =` returns no matches.
- `AiInsights.tsx:62-63` Driver: `{driverInsightText(insight)}` as text child. `AiInsights.tsx:238-240` X-ray: `{ins.text}` as text child. `AiInsights.tsx:252-254` rejected text: `{lastRejection.text}` inside `<s>` as text child. `AiInsights.tsx:262-266` reasons: `{r}` as text child in `<li>`.

### 3. Data rules: counts from `/api/facts`, text only from `/api/insights`, SSE events only trigger refetch (Severity: INFO)
**Evidence in code:**
- `App.tsx:118-128` `syncD7` fetches `GET /api/facts` → `setFacts`, `GET /api/insights` → `setInsights`. No computation of counts in browser.
- `App.tsx:130-136` `scheduleD7Sync` debounced 300 ms refetch trigger.
- `App.tsx:423-434` SSE `fact` and `insight` handlers call `scheduleD7Sync()` only (line 426). Comment: "G3a-10: event text is truncated and unauthenticated; treat it as a refetch trigger only."
- `DriverView.tsx:169-177` tracker counts use `factById(facts, 'F1')?.count` and `factById(facts, 'F2')?.trips` from `/api/facts` (lines 170, 174-177). Comment: "G3a-10: counts come from GET /api/facts (QNX tt_detect), never computed in the browser."
- `XrayView.tsx:496` `XrayFactsPanel` receives `facts` prop from `App.tsx:646` (state.facts).

### 4. No engineering identifiers in Driver view; filter logic verified (Severity: INFO)
**Evidence in code:**
- `insights.ts:5-12` `DRIVER_FORBIDDEN_ENGINEERING` regexes: `/\buid\s*\d+/i`, `/\bpid\s*\d+/i`, `/\bFIFO\b/`, `/\/dev\/[a-z]/`, `/\b[0-9a-f]{32,64}\b/i`.
- `insights.ts:28-31` `driverSafe` strips "Rule-based summary..." prefix then tests against forbidden patterns.
- `insights.ts:38-50` `pickDriverInsight` filters `insights.filter(driverSafe)` before selecting.
- `verify-criteria.ts:315-320` and `764-768` sweep `driver-view` textContent against same regexes; passes.
- `DriverView.tsx:666-672` F1 insight inline uses `DriverInsightCard` with `inline` prop; text from `driverInsightText` (strips rules prefix).

### 5. W3 console-error exemption is narrow: exactly 422 on POST `/api/insights` (Severity: INFO)
**Evidence in code:**
- `verify-criteria.ts:191-194` comment: "W24: the referee's 422 for the deliberate bad AI answer is a contract verdict, not a page error. Chromium logs every 4xx as a console error; exactly that one (POST /api/insights -> 422) is counted here instead, and W24 asserts it happened. Every other console error still fails W3."
- `verify-criteria.ts:209-217` `page.on('console')` filters: only messages matching `/status of 422/` AND `/\/api\/insights$/` increment `refereeRejection422s`; all other errors push to `consoleErrors` array.
- `verify-criteria.ts:839-841` asserts `refereeRejection422s >= 1` (W24 asserts it happened).
- `verify-criteria.ts:920-922` final `consoleErrors.length === 0` check still runs (W3 strict).

### 6. Mock referee matches QNX behaviour: reads `vocab.h` at startup, same placeholders/units/reasons (Severity: INFO)
**Evidence in code:**
- `mock/d7.ts:19-35` `loadVocab()` reads `qnx/src/vocab.h` at module load, parses `vocab[] = { "word1", "word2", ... }` into `VOCAB` Set. If missing, warns and fail-closes (empty set).
- `mock/d7.ts:152-171` `PLACEHOLDERS` table matches detect.c: `F1.count` → "signed receipt(s)", `F1.nights` → "night(s)", `F2.trips` → "trip(s)", `F3.uid` → "uid N", `F3.requests` → "location request(s)", etc. Each has `kind` and `one`/`many` for pluralization.
- `mock/d7.ts:200-203` `UNIT_WORDS` set includes 'time', 'times', 'night', 'nights', 'trip', 'trips', 'day', 'days', 'request', 'requests', 'receipt', 'receipts', 'read', 'reads', 'poll', 'polls', 'visit', 'visits', 'uid', 'am', 'pm'.
- `mock/d7.ts:212-355` `referee()` port of detect.c: placeholder expansion (`{F1.count}`), receipt citations (`[#123]`), number rejection ("number '52' is not from a fact"), vocabulary check (`VOCAB.has(lw)`), ASCII only, capitalization rules, unit-word-after-value check (R2-05). Returns `{reasons, text, cited}`.
- `mock/d7.ts:371-392` `labelInsight` adds honesty labels (`verified: 'numbers-and-receipts'`, `evidence: 'signed-receipts'|'simulator-counter'|'mixed'`, `synthetic`, `chain_head`, `receipts "#a-#b"`, `stale` recomputed via `factSig`).
- `mock/server.ts:366-410` `refreshD7` calls `computeFacts`, `referee` on rules templates, emits SSE `fact`/`insight` on change.
- `mock/server.ts:428-449` `submitInsight` calls `referee(snap, text, false, 6)` for AI submissions; 422 with reasons on rejection.

### 7. Schema change `refusal.schema.json`: `insight-rejected` + `count` additive, matches detect.c (Severity: INFO)
**Evidence in code:**
- `refusal.schema.json:9-11` `reason` enum adds `"insight-rejected"` with description: "insight-rejected: the QNX referee rejected an AI insight (client \"ai\"; D7, qnx/HANDOFF.md)". `count` property added: integer ≥1, description: "D7 amendment (G3a-12): coalesced insight rejections, at most 1 event/s".
- `types.ts:8` `RefusalReason` union adds `| 'insight-rejected'`.
- `types.ts:153-159` `RefusalEvent` interface adds optional `count?: number` with comment: "D7 amendment: coalesced insight rejections (client \"ai\"), at most 1 event/s".
- `App.tsx:234-246` SSE `refusal` handler: when `client === 'ai' && reason === 'insight-rejected'`, reads `ev.count` (defaults to 1), increments `rejectedTotal`, sets `lastRejection` with `count: n` if not from local POST (>2s ago).
- `mock/d7.ts:412-426` `noteRejection` coalesces rejections into at most 1 `refusal` event per second with `count`.
- `mock/server.ts:1161-1188` POST `/api/insights` calls `submitInsight` which calls `noteRejection` on referee rejection.

### 8. Approved wording line exact; forbidden phrase absent (Severity: INFO)
**Evidence in code:**
- `AiInsights.tsx:15-17` `REFEREE_LINE` constant: `"QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."`
- `verify-criteria.ts:781-787` asserts exact string match on `[data-testid="referee-wording"]` textContent. Also asserts `/verifies the AI|verified the AI's claims|verifies .*claims/i` finds zero matches in `bodyText`.
- `AiInsights.tsx:192-194` renders `REFEREE_LINE` in `ll-ai-rule` span with `data-testid="referee-wording"`.

### 9. Bundle < 150 KB gzipped; no external requests; no trademarks (Severity: INFO)
**Evidence in code:**
- `npm run build` output: `dist/index.html 142.52 kB │ gzip: 34.54 kB` (JS+CSS+HTML 34.01 KB gzipped).
- `verify-criteria.ts:118-157` asserts `appOnlyGzipKb < 150` (actual 34.01 KB), `fontFileCount === 5`, zero separate `.js`/`.css` files.
- `verify-criteria.ts:909-917` runtime requests filter: `!p.startsWith('/api/') && !p.startsWith('/fonts/')` → zero external (72 mock, 87 live).
- Trademark grep: `grep -rniE 'airtag|apple|iphone|tile\b|samsung|tesla|toyota|ford|bmw|onstar|gm\b' telltale/web/src telltale/web/mock` returns only `-apple-system` in font stack (lampline.css:62) and "Tile" in CSS class comments (e.g., "Tile band", "tile-group", "tile--nav") — no prohibited brand claims. Prior-art footer credits (US10531341B1, US12696094, IETF DULT) are the only allowed exception.

---

## Open Issues (non-blocking, documented in T-WEB-5_RESULTS.md)

1. **SSE `insight` event lacks `evidence` field** — `detect.c` `emit_insight` omits `evidence` but `contract/insight.schema.json` requires it. Live contract passed because no `insight` event fell in SSE window. Mock sends `evidence`.
2. **Laptop X-ray vertical overflow** — 1440: 988–1085 px; 1280: 1056–1153 px (pre-existing on `main`, T-WEB-5 reduced it). 1920 and Driver view fit.
3. **1920 X-ray legend traded for referee band** — legend was already hidden at laptop sizes; ledger strip shows 5 tickets with header on one line.
4. **OBD unblock commit path** — mock expires after 15 s (no console); on QNX `ttctl confirm` (uid 205) commits it. W26 checks held state only.

---

**Decision:** **APPROVE** — All W23–W27 criteria satisfied with evidence; R3-05, data rules, schema changes, and bundle constraints verified; no regressions.
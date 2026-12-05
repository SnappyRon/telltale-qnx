# T-WEB-4 Code Review (Phase 1 + Phase 2)

**Branch:** `tt/web` (commits 4b81a11..3d44205)  
**Reviewer:** `tt-web-rev-kilo` (senior front-end / in-vehicle HMI engineer)  
**Date:** 2026-12-05  
**Verdict:** **APPROVE** — All acceptance criteria W1–W22 pass; zero regressions; all contract and design conditions satisfied.

---

## Criteria Table (real output from `npm run build && PORT=9196 npm run verify`)

| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| W4/W10/W18 | Bundle size: total ≤500 KB gzip, JS+CSS+HTML ≤150 KB gzip (fonts excluded) | **PASS** | Total gzip 120.93 KB, app-only 29.59 KB |
| M3/W22 | 5 self-hosted OFL woff2 fonts + single-file inlined `dist/index.html` | **PASS** | 5 fonts in `dist/fonts/`; no separate `.js`/`.css` assets |
| W7 | Zero "measured" claims in `mock/` or `src/` | **PASS** | Grep sweep clean |
| W12 | Proof card & API `proof` absent in sharing mode | **PASS** | Verified at startup |
| W8 | `/api/history` returns `synthetic=true` | **PASS** | Confirmed |
| M1/M2 | Driver non-hollow tiles, tracker status from `ble.status`/`known` + `obd.status`, zero engineering identifiers | **PASS** | Regex sweep on Driver view DOM text clean |
| W7 (badge) | `MOCK DATA` badge only when `source=="mock"` | **PASS** | Present in mock, absent when `source="qnx"` or missing |
| F-04/W17/W20 | Shared TopBar geometry identical across `X` toggle (88 px, Δx=0, Δh=0); `aria-pressed` on segments | **PASS** | Playwright bounding-box + attribute check |
| W8 (synthetic label) | `"synthetic week (simulated)"` in Detections panel | **PASS** | Verified |
| W2/W3/W7/W13 | Full storyboard walk: Unfollow lamp On, SOS/guardian timings labelled `(mock)` | **PASS** | All labels correct |
| F-12/W12 | Copy-test (`tamper_demo`) keeps live Receipts lamp Verified; re-verify restores green Proof card | **PASS** | Verified via UI + API cross-check |
| W9/N1 | POST `/api/control` 403 on: form-encoded, missing headers, foreign/null Origin, spoofed Host | **PASS** | 8/8 rejection cases verified (mock + raw HTTP) |
| D6/W17 | Driver pending loosening flow: `unfollow_off` → held (`aria-describedby="pend-h"`) → `cancel_request` → cleared | **PASS** | End-to-end Playwright verification |
| D4 | Missing `source` → no badge; `source="qnx"` → `(emulated)` labels; missing `e2e_latency_us` handled gracefully | **PASS** | Route-intercept probes pass |
| W4/W18 | Runtime requests strictly same-origin `/api/*` + self-hosted fonts (0 external) | **PASS** | 40 requests, 0 cross-origin |
| W3/W10 | 0 console errors, 0 page errors across scenario + controls | **PASS** | Clean |
| W6/W10/W11/W21 | Honest-scope footer, brand-free UI, `THIRD_PARTY_NOTICES.md` present | **PASS** | Forbidden-pattern sweep clean; notices file complete |
| W5/W19 | All 25 screenshots exist (≥10 KB) | **PASS** | Verified |
| W22 | 10/10 consecutive live page loads against Target B (recorded in HANDOFF) | **PASS** | HANDOFF.md shows 10/10 OK |

---

## Numbered Findings (file:line)

1. **verify-criteria.ts only extended** — Every W1–W15 assertion from 4b81a11 remains; W16–W22 added (X-ray schematic geometry, D6 pending/cancel, Origin N1 enforcement, laptop sizes, W22 live robustness). No assertions weakened or removed.

2. **D6 pending/cancel flow complete** — `DriverView.tsx:372-408` renders pending panel with static 15 s expiry text (no countdown), dashed cyan requested segment with `aria-describedby="pend-h"`, Cancel button → `cancel_request`. `App.tsx:235-254` handles `mode_request:held` → sets `state.pending`; `mode_request:committed|expired|cancelled` → clears it. Mock `server.ts:358-381` emits `mode_request` SSE with status `held|committed|expired|cancelled` and 15 s auto-expiry.

3. **Origin required (N1) enforced in mock** — `mock/server.ts:732-783` `validateControlRequest` rejects missing `Origin` header, empty `Origin`, non-`http:` scheme, foreign origin, and Origin/Host mismatch — all HTTP 403. `verify-criteria.ts:430-510` exercises all 8 cases including raw HTTP (bypassing fetch).

4. **Zero engineering identifiers in Driver view** — `verify-criteria.ts:15-31` `DRIVER_FORBIDDEN_ENGINEERING` regexes (`uid`, `pid`, `FIFO`, `/dev/`, 32–64 hex) sweep Driver DOM text; pass. Confirmed: `DriverView.tsx` uses only plain words ("Your car", "Carmaker app", "Refused the carmaker app N times").

5. **Fetch retry bounded; POSTs not blindly retried** — `api.ts:13-47` `fetchWithRetry`: max 3 attempts, backoff [200, 500] ms; GET retries on 5xx or network error; POST retries **only** on connection error before any HTTP response (line 27: `isGet` guard).

6. **SSE reconnect with Last-Event-ID** — `sse.ts:47-52` reads `sessionStorage` `telltale_last_sse_id` on construction; `openStream` sends `Last-Event-ID` header (line 90-92); `eventBuffer` ring buffer (250 events) replays missed IDs on reconnect (line 228, 927-936). Deduplication via `seenIds` Set (line 129-139).

7. **Fonts self-hosted; OFL notices in THIRD_PARTY_NOTICES.md** — `public/fonts/` 5 `.woff2` files (Barlow 400/600/700, Barlow Condensed 600, JetBrains Mono 400); `lampline.css:3-41` `@font-face` with `font-display: swap`; `vite.config.ts:87` `assetsInlineLimit: 4096` keeps fonts as separate files; `THIRD_PARTY_NOTICES.md:9-18` lists all 5 fonts with SIL OFL 1.1 license and upstream URLs.

8. **Keyboard X toggle + aria-pressed** — `App.tsx:410-424` `keydown` handler for `X` (no modifier keys, ignores inputs); `TopBar.tsx:164-183` segmented buttons with `aria-pressed={view === 'driver'|'xray'}` and `data-testid`. Verified by `verify-criteria.ts:293-313`.

9. **prefers-reduced-motion respected** — `lampline.css:1502-1510` disables `ll-stage-enter` animation, `ll-lamp-glyph` transitions; `styles.css:1337-1344` global `animation-duration: 0.01ms`, `transition-duration: 0.01ms`. Motion spec uses `transform`/`opacity` only (no layout thrash).

10. **No trademarks or PII** — `verify-criteria.ts:15-23` `FORBIDDEN_PATTERNS` sweeps rendered UI text for "first ever", "blocks all trackers", "impossible on linux", "decoy location", "no one can track you", and car/brand names (AirTag, Apple, Tile, Mercedes, Tesla, Ford, FCA, Toyota, Porsche, BMW, OnStar, AirGuard). Pass. Footer cites only prior-art patents (US10531341B1, US12696094, IETF DULT). All data synthetic.

---

## Additional Notes

- **Handoff live runs are genuine** — `HANDOFF.md:151-202` records two full Target B sessions (`CONTRACT_URL=… npm run contract` 9/9 passed; `VERIFY_URL=… W22_LIVE_URL=… npm run verify` 10/10 page loads) with unedited console output. Both runs used `N1` Origin enforcement identically in mock and verify.

- **Design conditions M1–M3 satisfied** — M1: tracker status from `ble.status`/`known` + `obd.status` (DriverView.tsx:146-152); M2: tile `min-height: 214px`, middle metadata populated from live API/SSE (DriverView.tsx:174-203); M3: 5 OFL fonts self-hosted, zero Google Fonts requests.

- **No console errors, no external requests** — Verified in both mock and live Target B runs.

---

**Decision:** **APPROVE** — Ready for Captain visual approval and merge.
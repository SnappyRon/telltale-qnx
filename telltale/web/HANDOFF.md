# Telltale Web Handoff (`T-WEB-1` + `T-WEB-2`)

**Branch:** `tt/web` · **Directory:** `telltale/web/` · **Target Contract:** `telltale/ARCHITECTURE.md` (§4 HTTP/SSE API, §6 Honest Scope), Contract Decision **D4**, and `telltale/tasks/T-WEB-2.md`

---

## 1. How to Run

All commands run from `telltale/web/` (Node 22.6+ / Node 24+ recommended for native TypeScript execution in `mock/` and `scripts/`):

### A. Clean Install & Production Static Build (`dist/`)
```bash
cd telltale/web
npm ci && npm run build
```
Outputs relative-path static assets into `telltale/web/dist/` ready for `tt_httpd` (`/data/telltale/web/` on QNX 8.0 `:9090`) or any same-origin static server.

### B. Run the §4 Mock Server + Dashboard
```bash
cd telltale/web
PORT=9095 npm run mock
```
- **Port note:** `mock/server.ts` defaults to `:9090` per §4 when `PORT` is unset. When QNX emulators occupy ports `9090`–`9092` on this host, always run the mock with `PORT=9095` (never collide with `9090`, `9091`, or `9092`).
- Serves the §4 API (`/api/state`, `/api/events`, `/api/ledger`, `/api/ledger/verify`, `/api/control`, `/api/history?hours=168`) **and** built `dist/` static files at `http://localhost:9095/`.
- Returns `"source": "mock"` on `GET /api/state` (D4) and `"synthetic": true` on `GET /api/history` (R6).
- Enforces G0-04 security rules on `POST /api/control`: rejects requests missing `Content-Type: application/json`, missing/invalid `X-Telltale-Driver: 1`, or carrying a foreign/null `Origin` with **HTTP 403**.
- Optional environment knobs:
  - `MOCK_AUTOPLAY=0 PORT=9095 npm run mock` — disable scripted auto-advance for manual exploration.
  - `MOCK_PACE_SCALE=0.5 PORT=9095 npm run mock` — adjust storyboard playback speed.

### C. Regenerate 1920×1080 Storyboard Screenshots & Run Automated Acceptance Suite
```bash
npm run screenshots   # Captures 01..08 PNGs (1920x1080) into telltale/web/screenshots/
npm run verify        # Runs automated W1–W11 + compliance verification in headless Chromium
```
- `scripts/verify-criteria.ts` binds an ephemeral in-process mock (`127.0.0.1:0`) by default.
- For Core `T-CORE-2` Part E integration against real `tt_httpd`, pass `VERIFY_URL=http://localhost:9090 npm run verify` (minimal URL knob added in `scripts/verify-criteria.ts`).

---

## 2. `T-WEB-2` Acceptance Criteria & Evidence (`W7`–`W11`, `D4`)

| Criterion | Status | Evidence |
|---|---|---|
| **D4:** `GET /api/state` optional `"source": "mock" \| "qnx"`; missing handled as unknown with no badge | **PASS** | `mock/server.ts` returns `"source": "mock"`. UI (`src/App.tsx`) renders `"MOCK DATA"` badge in topbar only when `source === "mock"`. Verified in `npm run verify`: missing `source` renders 0 `MOCK DATA` badges. |
| **W7:** `grep` finds no hard-coded latency/downtime described as measured; `MOCK DATA` badge visible against mock; `qnx` keeps `(emulated)` | **PASS** | `grep -rn -i "measured" telltale/web/mock telltale/web/src` returns 0 matches. `mock/server.ts` documents `MOCK_CRASH_LATENCY_US = 38` and `lastRestartMs = 14` as placeholder mock values. UI renders `38 µs (mock)` / `14 ms (mock)` when `source === "mock"`, and preserves `(emulated)` when `source === "qnx"` or unknown. |
| **W8:** Synthetic week labelled in API and UI | **PASS** | `GET /api/history?hours=168` returns `"synthetic": true` (`mock/server.ts`). `DetectionsPanel.tsx` displays `"synthetic week (simulated)"` (`[data-testid="synthetic-week-label"]`) whenever `synthetic === true`. |
| **W9:** Control POSTs carry `Content-Type: application/json` + `X-Telltale-Driver: 1`; mock rejects form-encoded, headerless, foreign-Origin with 403; `unfollow_off` requires in-car confirmation | **PASS** | `src/api.ts` sends `Content-Type: application/json` + `X-Telltale-Driver: 1`. `mock/server.ts` rejects form-encoded, missing `X-Telltale-Driver`, foreign `Origin`, and `Origin: null` with HTTP 403 + log line. `TelltaleControl.tsx` requires a 2-second hold (`Hold 2s to Resume`) before sending `unfollow_off` (and a 2s hold confirmation when loosening `unfollow → discreet`). Short click rejected in Playwright; 2.25s hold completes `unfollow_off`. |
| **W10:** `npm ci && npm run build && npm run verify` pass with 0 console errors; bundle < 500 KB gz; permissive deps only | **PASS** | `dist/` total raw **75.51 KB**, gzipped **24.10 KB** (< 5% of 500 KB). `0` console errors and `0` page errors. No new dependencies added (`THIRD_PARTY_NOTICES.md` unchanged, all MIT/Apache-2.0/BSD-3-Clause/ISC). |
| **W11:** No trademarks, no PII; honest-scope wording intact; screenshots regenerated | **PASS** | Forbidden-pattern sweep passes across rendered UI; footer and prior-art credits intact; all 8 `1920×1080` PNGs regenerated in `telltale/web/screenshots/` showing the `MOCK DATA` badge, `synthetic week (simulated)`, `(mock)` labels, and `Hold 2s to Resume`. |

---

## 3. Real Command Output (Unedited)

### A. `npm ci --offline && npm run build`
```text
added 19 packages, and audited 20 packages in 823ms

6 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities

> telltale-web@0.1.0 build
> tsc --noEmit && vite build

vite v6.4.6 building for production...
transforming (1) src/main.tsx✓ 17 modules transformed.
rendering chunks (1)...computing gzip size (0)...computing gzip size (1)...computing gzip size (2)...computing gzip size (3)...dist/index.html                  0.56 kB │ gzip:  0.35 kB
dist/assets/index-GY1LN2j3.css  16.33 kB │ gzip:  3.92 kB
dist/assets/index-BU3-BVH5.js   59.96 kB │ gzip: 20.12 kB
✓ built in 100ms
```

### B. `npm run screenshots && npm run verify`
```text
> telltale-web@0.1.0 screenshots
> node scripts/capture-storyboard.ts

Captured 01-sharing.png
Captured 02-ai-discovery.png
Captured 03-discreet-mode.png
Captured 04-unfollow-cutoff.png
Captured 05-noncompliant-refused.png
Captured 06-crash-sos-release.png
Captured 07-guardian-restart.png
Captured 08-ledger-tamper.png
All 8 storyboard screenshots captured at 1920x1080 with 0 console errors.

> telltale-web@0.1.0 verify
> node scripts/verify-criteria.ts

=== Verifying T-WEB-2 Acceptance Criteria (W1–W11) [in-process mock] ===
[W4/W10] dist/ total raw: 75.51 KB, gzipped: 24.10 KB (limit: 500 KB)
[W7] Zero "measured" claims found in mock/ or src/.
[W8] /api/history returned synthetic=true
[W7] Topbar badge verified: "MOCK DATA"
[W8] Detections panel synthetic label verified: "synthetic week (simulated)"
[W2/W3] Final mode pill: "MODE: UNFOLLOW (CUT OFF)"
[W2/W7] SOS latency label: "38 µs (mock)"
[W2/W7] Guardian downtime label: "14 ms (mock)"
[W2/W3] Ledger verify badge: "TAMPER DETECTED · ENTRY #2"
[telltale-mock] 403 POST /api/control: Content-Type must be application/json (got "application/x-www-form-urlencoded")
[telltale-mock] 403 POST /api/control: Missing or invalid X-Telltale-Driver: 1 header
[telltale-mock] 403 POST /api/control: Foreign Origin rejected (evil.example !== 127.0.0.1:58560)
[telltale-mock] 403 POST /api/control: Invalid Origin header: null
[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin).
[W9] 2s hold confirmation + Content-Type: application/json + X-Telltale-Driver: 1 verified.
[D4] Missing "source" in /api/state handled as unknown with no badge.
[W4] Runtime requests strictly same-origin /api/* (33 requests, 0 external)
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
[W6/W10/W11] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.
[W5] All 8 storyboard 1920x1080 screenshots verified.
=== ALL ACCEPTANCE CRITERIA (W1–W11) PASSED ===
```

### C. `curl` Probes Against `PORT=9095 MOCK_AUTOPLAY=0 node mock/server.ts` (W9 / D4 / W8)
```text
=== 1. GET /api/state (source check) ===
{"source":"mock","mode":"sharing","sos_released":false,"uptime_s":1,"position":{"lat":-33.861512,"lon":151.210814,"kmh":44,"trip":7},"flows":[{"client":"navigation","precision":"exact","served":8,"refused":0,"leaves_car":false},{"client":"cloud","precision":"exact","served":8,"refused":0,"leaves_car
=== 2. GET /api/history?hours=168 (synthetic check) ===
{"synthetic":true,"records":[{"ts_ms":1795903200000,"client":"cloud","lat":-33.869044,"lon":151.198632,"parked":false},{"ts_ms":1795917600000,"client":"cloud","
=== 3. POST /api/control form-encoded (expect 403) ===
HTTP/1.1 403 Forbidden
Content-Type: application/json; charset=utf-8
Cache-Control: no-store
Content-Length: 115
Date: Fri, 04 Dec 2026 18:43:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"ok":false,"error":"Forbidden: Content-Type must be application/json (got \"application/x-www-form-urlencoded\")"}
=== 4. POST /api/control headerless (missing X-Telltale-Driver, expect 403) ===
HTTP/1.1 403 Forbidden
Content-Type: application/json; charset=utf-8
Cache-Control: no-store
Content-Length: 80
Date: Fri, 04 Dec 2026 18:43:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"ok":false,"error":"Forbidden: Missing or invalid X-Telltale-Driver: 1 header"}
=== 5. POST /api/control foreign Origin (expect 403) ===
HTTP/1.1 403 Forbidden
Content-Type: application/json; charset=utf-8
Cache-Control: no-store
Content-Length: 91
Date: Fri, 04 Dec 2026 18:43:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"ok":false,"error":"Forbidden: Foreign Origin rejected (evil.example !== 127.0.0.1:9095)"}
=== 6. POST /api/control valid same-origin JSON + X-Telltale-Driver: 1 (expect 200) ===
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: no-store
Content-Length: 11
Date: Fri, 04 Dec 2026 18:43:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"ok":true}
=== Mock server 403 log lines ===
[telltale-mock] Listening on http://localhost:9095 + static dist/ from /Users/ronalbert/Personal Projects/QNX-hackathon-worktrees/web/telltale/web/dist
[telltale-mock] 403 POST /api/control: Content-Type must be application/json (got "application/x-www-form-urlencoded")
[telltale-mock] 403 POST /api/control: Missing or invalid X-Telltale-Driver: 1 header
[telltale-mock] 403 POST /api/control: Foreign Origin rejected (evil.example !== 127.0.0.1:9095)
```

---

## 4. Known Gaps & Integration Notes

1. **QNX `tt_httpd` integration (`T-CORE-2`):** `tt_httpd` must return `"source": "qnx"` on `GET /api/state`, `"synthetic": true` on `GET /api/history?hours=168`, and enforce the same G0-04 `POST /api/control` checks (`Content-Type: application/json`, `X-Telltale-Driver: 1`, same-origin `Origin`/`Host`).
2. **Screenshots policy (G0-03):** Regenerated `telltale/web/screenshots/*.png` display the `MOCK DATA` badge honestly and are for web acceptance evidence only — never use mock screenshots in the README, Devpost submission, or demo video (record those from `tt_httpd` on QNX).
3. **Baseline `T-WEB-1` notes:** `telltale/web/QUESTIONS.md` remains accurate; `src/App.tsx:546` retains the neutral `cloudFlow` fallback noted as MINOR in `T-WEB-1-r1.md` (untouched outside `T-WEB-2` scope).

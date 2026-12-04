# Telltale Web Handoff (`T-WEB-1` + `T-WEB-2` + `T-WEB-3`)

**Branch:** `tt/web` · **Directory:** `telltale/web/` · **Target Contract:** `telltale/ARCHITECTURE.md` (§4 HTTP/SSE API, §6 Honest Scope), Contract Decisions **D3**, **D4**, **D5**, and `telltale/tasks/T-WEB-2.md` + `T-WEB-3.md`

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
- Returns `"source": "mock"` on `GET /api/state` (D4), `"proof": {...}` while `mode === "unfollow"` (D5), `"synthetic": true` on `GET /api/history` (R6), and `e2e_latency_us` alongside `latency_us` on SSE `crash` events (D3).
- Enforces G0-04 security rules on `POST /api/control`: rejects requests missing `Content-Type: application/json`, missing/invalid `X-Telltale-Driver: 1`, or carrying a foreign/null `Origin` with **HTTP 403**.
- Optional environment knobs:
  - `MOCK_AUTOPLAY=0 PORT=9095 npm run mock` — disable scripted auto-advance for manual exploration.
  - `MOCK_PACE_SCALE=0.5 PORT=9095 npm run mock` — adjust storyboard playback speed.

### C. Regenerate 1920×1080 Storyboard Screenshots & Run Automated Acceptance Suite
```bash
npm run screenshots   # Captures 01..08 PNGs (1920x1080) into telltale/web/screenshots/
npm run verify        # Runs automated W1–W15 + compliance verification in headless Chromium
```
- `scripts/verify-criteria.ts` binds an ephemeral in-process mock (`127.0.0.1:0`) by default.
- For Core `T-CORE-2` Part E integration against real `tt_httpd`, pass `VERIFY_URL=http://localhost:9090 npm run verify`.

---

## 2. `T-WEB-2` & `T-WEB-3` Acceptance Criteria & Evidence (`W7`–`W15`, `D3`–`D5`)

| Criterion | Status | Evidence |
|---|---|---|
| **D4 / W7:** `source` badge + no hard-coded latency/downtime claimed as measured | **PASS** | `mock/server.ts` returns `"source": "mock"` and uses placeholder comments (`MOCK_CRASH_LATENCY_US = 38`, `MOCK_SOS_E2E_LATENCY_US = 112`, `lastRestartMs = 14`; 0 matches for `measured` in `mock/` and `src/`). Topbar shows `"MOCK DATA"` only when `source === "mock"`; missing `source` renders 0 badges. Mock timings show `(mock)`; `"qnx"` / unknown keeps `(emulated)`. |
| **W8:** Synthetic week labelled in API and UI | **PASS** | `GET /api/history?hours=168` returns `"synthetic": true`; `DetectionsPanel.tsx` displays `"synthetic week (simulated)"`. |
| **W9:** Control POST headers + 403 enforcement + in-car confirmation for `unfollow_off` | **PASS** | `src/api.ts` sends `Content-Type: application/json` + `X-Telltale-Driver: 1`. `mock/server.ts` rejects form-encoded, headerless, foreign-`Origin`, and `Origin: null` POSTs with HTTP 403. `TelltaleControl.tsx` requires a 2-second hold (`Hold 2s to Resume`) before sending `unfollow_off` (and a 2s hold when loosening `unfollow → discreet`). |
| **W10:** Build + verify pass with 0 console errors; < 500 KB gz; permissive deps only | **PASS** | `dist/` total raw **79.69 KB**, gzipped **25.18 KB** (< 5.1% of 500 KB). `0` console errors and `0` page errors. Zero new dependencies (`THIRD_PARTY_NOTICES.md` unchanged). |
| **W11 / W15:** No trademarks/PII; honest restrained wording; regenerated screenshots | **PASS** | Forbidden-claim + trademark sweep passes across UI (`no one can track you`, etc., rejected); footer and prior-art credits intact; all 8 `1920×1080` screenshots regenerated. |
| **D5 / W12:** Proof card appears only in `unfollow`; numbers match API; tamper path turns it red | **PASS** | `ProofCard.tsx` renders only when `mode === "unfollow"` and `state.proof` is present (absent in `sharing` before activation and hidden again after `unfollow_off`). Displays `"Since Unfollow (<t>)"`, `refused`, `0 sent to the cloud` in green, and `"signed log verified ✓"` linking to `#receipts-ledger`. When `tamper_demo` runs, the card turns red (`log altered at entry #2`); re-verifying returns it to green. |
| **D3 / W13:** Both SOS timings render with mock/emulated labels; missing `e2e_latency_us` handled gracefully | **PASS** | `SosGuardianPanel.tsx` displays two rows: `"Guardian release"` (`latency_us`) and `"SOS app has coordinates"` (`e2e_latency_us`, when present) with `(mock)` when `source === "mock"` and `(emulated)` when `source === "qnx"`. Verified in Playwright with `source: "qnx"` and `e2e_latency_us` omitted: renders `42 µs (emulated)` cleanly with no second row and 0 errors. |
| **W14:** `npm ci && npm run build && npm run verify` pass with 0 console errors; all existing checks intact | **PASS** | All W1–W15 checks execute sequentially in `scripts/verify-criteria.ts` with 0 removals and 0 console/page errors. |

---

## 3. Real Command Output (Unedited)

### A. `npm ci --offline && npm run build`
```text
added 19 packages, and audited 20 packages in 770ms

6 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities

> telltale-web@0.1.0 build
> tsc --noEmit && vite build

vite v6.4.6 building for production...
transforming (1) src/main.tsx✓ 18 modules transformed.
rendering chunks (1)...computing gzip size (0)...computing gzip size (1)...computing gzip size (2)...computing gzip size (3)...dist/index.html                  0.56 kB │ gzip:  0.36 kB
dist/assets/index-BM7mmAWk.css  17.95 kB │ gzip:  4.25 kB
dist/assets/index-Ch8qj1Ku.js   62.61 kB │ gzip: 20.90 kB
✓ built in 96ms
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

=== Verifying T-WEB-3 Acceptance Criteria (W1–W15) [in-process mock] ===
[W4/W10] dist/ total raw: 79.69 KB, gzipped: 25.18 KB (limit: 500 KB)
[W7] Zero "measured" claims found in mock/ or src/.
[W12] Proof card and API "proof" absent in sharing mode.
[W8] /api/history returned synthetic=true
[W7] Topbar badge verified: "MOCK DATA"
[W8] Detections panel synthetic label verified: "synthetic week (simulated)"
[W2/W3] Final mode pill: "MODE: UNFOLLOW (CUT OFF)"
[W2/W7/W13] SOS guardian latency label: "38 µs (mock)"
[D3/W13] SOS e2e latency label: "112 µs (mock)"
[W2/W7] Guardian downtime label: "14 ms (mock)"
[W2/W3] Ledger verify badge: "TAMPER DETECTED · ENTRY #2"
[W12] Proof card tamper state verified: "log altered at entry #2"
[W12] Proof card intact verified ✓ (refused=8, cloud_disclosures=0)
[telltale-mock] 403 POST /api/control: Content-Type must be application/json (got "application/x-www-form-urlencoded")
[telltale-mock] 403 POST /api/control: Missing or invalid X-Telltale-Driver: 1 header
[telltale-mock] 403 POST /api/control: Foreign Origin rejected (evil.example !== 127.0.0.1:59372)
[telltale-mock] 403 POST /api/control: Invalid Origin header: null
[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin).
[W9/W12] 2s hold confirmation, headers, and proof card hide-on-sharing verified.
[D4] Missing "source" in /api/state handled as unknown with no badge.
[W13] source="qnx" "(emulated)" label + missing e2e_latency_us handled gracefully.
[W4] Runtime requests strictly same-origin /api/* (41 requests, 0 external)
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
[W6/W10/W11] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.
[W5] All 8 storyboard 1920x1080 screenshots verified.
=== ALL ACCEPTANCE CRITERIA (W1–W15) PASSED ===
```

### C. `curl` Probes Against `PORT=9095 MOCK_AUTOPLAY=0 node mock/server.ts`

#### G0-04 (`POST /api/control` 403/200 checks)
```text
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
```

#### D5 `proof` & D3 `crash` SSE checks (`PORT=9095`)
```text
=== 1. GET /api/state in sharing (no proof field) ===
{"source":"mock","mode":"sharing","hasProof":false}
=== 2. POST unfollow_on + sleep 2s + GET /api/state (D5 proof field) ===
{"ok":true}
{"mode":"unfollow","proof":{"since_seq":4,"since_ts_ms":1796410237655,"refused":3,"cloud_disclosures":0,"verified":true}}
=== 3. POST crash + capture SSE crash event (D3 e2e_latency_us) ===
{"ok":true}
event: crash
data: {"latency_us":38,"e2e_latency_us":112,"ts_ms":1796410240005}
```

---

## 4. Known Gaps & Integration Notes

1. **QNX `tt_httpd` integration (`T-CORE-2` / `T-CORE-3`):** `tt_httpd` must return `"source": "qnx"` on `GET /api/state`, `"proof"` when `mode === "unfollow"` (from `/dev/location-ctl` D2), `"synthetic": true` on `GET /api/history?hours=168`, `e2e_latency_us` on SSE `crash` when available (D3), and enforce the G0-04 `POST /api/control` checks.
2. **Screenshots policy (G0-03):** Regenerated `telltale/web/screenshots/*.png` display the `MOCK DATA` badge honestly and are for web acceptance evidence only — never use mock screenshots in the README, Devpost submission, or demo video (record those from `tt_httpd` on QNX).
3. **Baseline `T-WEB-1` notes:** `telltale/web/QUESTIONS.md` remains accurate; `src/App.tsx:546` retains the neutral `cloudFlow` fallback noted as MINOR in `T-WEB-1-r1.md` (untouched outside `T-WEB-2`/`T-WEB-3` scope).

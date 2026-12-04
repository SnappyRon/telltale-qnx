# Telltale Web Handoff (`T-WEB-1`)

**Branch:** `tt/web` · **Directory:** `telltale/web/` · **Target Contract:** `telltale/ARCHITECTURE.md` (§4 HTTP/SSE API, §6 Honest Scope) & Competition Compliance Checklist

---

## 1. How to Run

All commands run from `telltale/web/` (Node 22.6+ / Node 24+ recommended for native TypeScript execution in `mock/` and `scripts/`):

### A. Clean Install & Production Static Build (`dist/`)
```bash
cd telltale/web
npm ci && npm run build
```
Outputs relative-path static assets into `telltale/web/dist/` ready for `tt_httpd` (`/data/telltale/web/` on QNX 8.0 `:9090`) or any same-origin static server.

### B. Run the §4 Mock Server + Dashboard on Port 9090
```bash
cd telltale/web
npm run mock
```
- Serves the §4 API (`/api/state`, `/api/events`, `/api/ledger`, `/api/ledger/verify`, `/api/control`, `/api/history?hours=168`) **and** built `dist/` static files at `http://localhost:9090/`.
- Walks the full scripted storyboard automatically (`sharing → discovery → discreet → unfollow → non-compliant refusals → crash SOS release → guardian fail-closed restart → ledger copy tamper`), pausing auto-advance if the operator triggers manual controls (until `Reset`).
- Optional environment knobs:
  - `MOCK_AUTOPLAY=0 npm run mock` — disable scripted auto-advance for manual exploration.
  - `MOCK_PACE_SCALE=0.5 npm run mock` — adjust storyboard playback speed.

### C. Local HMR Development or Separate Static Preview Server
```bash
# Terminal 1: start the §4 mock server on :9090
npm run mock

# Terminal 2: Vite dev server (:5173) or static dist/ preview server (:4173), proxying /api -> :9090
npm run dev
# or
npm run preview
```

### D. Regenerate 1920×1080 Storyboard Screenshots & Run Automated Acceptance Suite
```bash
npm run screenshots   # Captures 01..08 PNGs (1920x1080) into telltale/web/screenshots/
npm run verify        # Runs automated W1–W6 + compliance verification in headless Chromium
```

---

## 2. Acceptance Criteria & Evidence (`W1`–`W6`)

| Criterion | Status | Evidence |
|---|---|---|
| **W1:** `npm ci && npm run build` succeeds; `dist/` works when served from any static server with the mock at the same origin | **PASS** | `npm ci && npm run build` completes with `tsc --noEmit` (0 errors) and `vite build` (`base: './'`, relative `./assets/*` and `./api/*` URLs). Verified working when `dist/` is served at same origin on `http://127.0.0.1:<port>/` alongside `/api/*` (and via `vite preview` static proxy). |
| **W2:** Every §4 event type visibly changes the UI; nothing is hard-coded that should come from the API | **PASS** | All 8 SSE event types (`disclosure`, `refusal`, `mode`, `crash`, `guardian_restart`, `obd`, `ble`, `ledger_verify`) update live state immediately: `disclosure` pulses the recipient's SVG conduit, increments `Served`, updates the Owner Companion App, and refreshes receipts; `refusal` flashes `EACCES · BLOCKED` in red at the `/dev/location` gate and increments `Refused`; `mode` transitions topbar, Telltale button, conduit styles, and phone view (`exact` → `city` → `Nothing new`); `crash` ignites the SOS panel & conduit with `latency_us` (`emulated`); `guardian_restart` updates `PID`, `Restarts`, `Last Downtime`, and `Fail-closed` reload status; `obd` & `ble` update Sweep cards & chassis indicators; `ledger_verify` updates the chain status badge and highlights `bad_entry` in red. Overnight parked query counts (`47`) are computed dynamically from `GET /api/history?hours=168`. |
| **W3:** The full storyboard scenario plays end to end from the mock with no console errors | **PASS** | `npm run verify` runs `createMockServer` with scripted autoplay in headless Chromium (`1920×1080`) from initial `MODE: SHARING` through `MODE: UNFOLLOW (CUT OFF)`, `38 µs (emulated)` crash release, `Fail-closed (unfollow)` guardian recovery, and `TAMPER DETECTED · ENTRY #2`, recording **0 console errors** and **0 page errors**. |
| **W4:** Bundle is under 500 KB gzipped with no runtime network requests except same-origin `/api/*` | **PASS** | Total `dist/` raw size is **72.20 KB** and total gzipped size is **23.29 KB** (< 5% of the 500 KB budget: `index.html` 0.36 KB gz, CSS 3.76 KB gz, JS 19.45 KB gz, `favicon.svg`). `npm run verify` inspects every network request in Chromium: **0 cross-origin requests** and **100% of post-load runtime requests target `/api/*`**. |
| **W5:** Screenshots of each storyboard step saved in `telltale/web/screenshots/` | **PASS** | Eight `1920×1080` captures saved in `telltale/web/screenshots/`: `01-sharing.png`, `02-ai-discovery.png`, `03-discreet-mode.png`, `04-unfollow-cutoff.png`, `05-noncompliant-refused.png`, `06-crash-sos-release.png`, `07-guardian-restart.png`, `08-ledger-tamper.png`. |
| **W6:** Honest-scope wording rules (§6) & competition compliance respected in all UI text | **PASS** | UI footer states *"BLE, OBD and GNSS are simulated · QEMU timings are emulated (A/B only) · Applies to architectures where QNX owns GNSS"* and credits prior art without third-party carmaker/product trademarks (*"Prior art: automaker privacy modes · US10531341B1 · US12696094 · IETF DULT"*). Uses *"Bluetooth tracker tag"* and *"a carmaker's cloud"*, synthetic Sydney CBD loop coordinates only, restrained safety-plan wording, no decoy locations, original SVG art, and permissive MIT/Apache/BSD/ISC dependencies documented in `THIRD_PARTY_NOTICES.md`. |

### Verification Output Excerpt (`npm run verify`)
```text
=== Verifying T-WEB-1 Acceptance Criteria (W1–W6) ===
[W4] dist/ total raw: 72.20 KB, gzipped: 23.29 KB (limit: 500 KB)
[W2/W3] Initial mode verified: "MODE: SHARING"
[W2/W3] Final mode pill: "MODE: UNFOLLOW (CUT OFF)"
[W2/W3] SOS latency label: "38 µs (emulated)"
[W2/W3] Ledger verify badge: "TAMPER DETECTED · ENTRY #2"
[W4] Runtime requests strictly same-origin /api/* (23 requests, 0 external)
[W3] 0 console errors and 0 page errors across full storyboard scenario.
[W6] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.
[W5] All 8 storyboard 1920x1080 screenshots verified.
=== ALL ACCEPTANCE CRITERIA (W1–W6) PASSED ===
```

---

## 3. Known Gaps & Integration Notes

1. **QNX `tt_httpd` integration pending (`Core` later milestone):** Built against the §4 mock server (`mock/server.ts`). Once `tt_httpd` is online on `:9090`, `telltale/qnx/deploy.sh` can copy `telltale/web/dist/*` directly to `/data/telltale/web/` with zero code or URL changes.
2. **Mac AI service (`telltale/ai/`) starts later:** Currently, the Detections panel derives the 7-day overnight parked access pattern directly from `GET /api/history?hours=168` (`src/historyAnalysis.ts`). When `telltale/ai/` is added, natural-language summaries can augment or replace that card without structural UI changes.
3. **Simulated hardware & emulated timings:** As disclosed in the UI footer and panels, GNSS, BLE Sweep sightings, and OBD-II requests are simulated, and crash-pulse / restart timings represent emulated QEMU A/B measurements rather than physical automotive hardware.
4. **Minor §4 contract edge cases:** Documented in `telltale/web/QUESTIONS.md` (e.g., accepting all valid `tamper_demo` HTTP/SSE response shapes and handling initial-load `sos_released` state before a live `crash` event arrives).

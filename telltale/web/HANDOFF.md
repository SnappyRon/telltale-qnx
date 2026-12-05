# Telltale Web Handoff (`T-WEB-4 Phase 1 + Phase 2` + `T-WEB-1`–`T-WEB-3`)

**Branch:** `tt/web` · **Directory:** `telltale/web/` · **Design:** Lampline v0.3 (`telltale/design/DESIGN-SPEC.md`, `docs/ops/DESIGN.md` conditions M1–M3) · **Contract:** `telltale/contract/*.schema.json`, `ARCHITECTURE.md` §4/§6, decisions R1–R6, D3–D6, W16–W22.

---

## T-WEB-4 Phase 2 Summary (QNX X-ray View — Ready for Review)

### Implemented in Phase 2 (`src/components/XrayView.tsx`, `src/lampline.css`, `src/App.tsx`)
1. **QNX X-ray Schematic (`role="region" aria-label="QNX data-flow schematic"`):**
   - Accurate QNX callouts only (DESIGN-SPEC v0.3): `gnss_sim` (`MsgSend →`), `locd FIFO 25 /dev/location` (`UID VIA CONNECTCLIENTINFO`), `tt_super supervisor` (POSIX label, not claimed as QNX), `crashd FIFO 40` (`MsgSendPulse · prio 40`), `hmi_button · uid 205 → /dev/location-confirm` (when `state.pending` is active), `FD REVOKED · EACCES` (Unfollow only, NOT Discreet), `REPLY-BLOCKED · rcvid parked` / `MSGREPLY · EXACT` (`_RESMGR_NOREPLY`).
   - Gate verdicts: `nav` bound strictly to `S.flows.navigation.served` (counter-bound, never `E:disclosure`, no packet on nav lane); off-car verdicts (`cloud`, `insurer`, `sos`) bound to live SSE events + refusal counts; `nav` rendered as an in-cabin endpoint card **left of** the Vehicle Boundary.
   - Motion: `transform`/`opacity` only, `prefers-reduced-motion: reduce` honored, one-shot disclosure packets (`1000ms linear 1 forwards`, zero `infinite` animations), staggered 60 ms refusal burst ticks + `Retrying · n in 10 s`.
2. **Right Rail & Special States:**
   - Proof It Is Off card with chain-head fingerprint (`head #n · mac8`, F-16 X-ray only) and F-12 copy-test callout (big `0` stays green and topbar Receipts lamp stays unlit during copy-test).
   - SOS Released card with µs timeline bar (`clamp(8%, latency/e2e*100%, 92%)`, hidden when `e2e_latency_us` absent), `latency_us` + `e2e_latency_us` labelled `(mock)` / `(emulated)`, and `⊘ CLOUD STILL CUT OFF`.
   - Standalone 4-step Guardian Restart card (`Killed pid → Respawned pid → Mode reloaded <mode> → Serving <ms>`).
3. **Receipts Strip & Grouped Fault Controls:**
   - 5 receipt tickets at 1920 (4 at 1440/1280) with pinned Proof Anchor, `⧗ HELD · NEEDS UID 205` on pending requests, and red 2 px border + `× EDITED · MAC MISMATCH` centered on `bad_entry` during copy-test.
   - Footer `INJECT` fault group (`Retry cloud`, `Crash pulse`, `Kill guardian`, red icons + `--ll-fault-border`) visually separated from `Reset (signed)`.
4. **Laptop Layouts (1440×900 & 1280×800):**
   - Left rail collapses cleanly into a top summary strip (live 3-way mode control │ `/dev/obd` + `Block uid 271` │ `/dev/ble` + M1 chip), yielding a 2-column body (schematic │ right rail), 4 receipt tickets, legend hidden, zero horizontal scroll.

### Phase 2 Visual Review Fixes (`T-WEB-4-visual-r1.md`)
- **MUST-1 (Nav card vs `VEHICLE BOUNDARY`):** Separated the `nav` client card (`nav · uid 210`) and the in-cabin recipient label (`Driver display · served N`) into dedicated in-car columns strictly left of the dashed `VEHICLE BOUNDARY` line at all three sizes (`1920×1080`, `1440×900`, `1280×800`).
- **MUST-2 (`Xray-Noncompliant` state + retry chip):** Added the non-compliant retry storm state (`The carmaker app keeps retrying. Every read is refused.`), relocated `RETRYING · N IN 10 S` into a dedicated pill chip above `FD REVOKED · EACCES` and the green stop-bar + burst ticks (zero overlap), and captured `Xray-Noncompliant.png`.
- **SHOULD-3 (M1 BLE rationale):** Added per-row status rationale on `unknown-1` in `/dev/ble` (`flagged (≥3 trips, not known)` vs `watching (<3 trips, not known)`).

### Phase 2 Verification Outputs (Unedited)
- **`npm run build`:** `dist/index.html  124.19 kB │ gzip: 30.34 kB` (20% of W18 150 KB limit; 0 TypeScript errors).
- **`npm run screenshots && npm run verify`:**
```text
[W4/W10/W18] dist/ total raw: 212.97 KB, total gzipped: 121.25 KB (limit 500 KB), JS+CSS+HTML gzipped: 29.91 KB (W18 limit: 150 KB)
[M3/W22] 5 self-hosted OFL woff2 fonts + single-file inlined dist/index.html verified.
[F-04/W17/W20] Shared 88px TopBar geometry identical across X toggle (Δx=0, Δh=0).
[F-12/W12] Copy-test caught at #2 while live Receipts lamp stayed Verified.
[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin, spoofed Host).
[D6/W17] Driver pending loosening (unfollow_off -> held -> cancel_request -> cleared) verified.
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
[W5/W19] All 26 screenshots verified.
=== ALL ACCEPTANCE CRITERIA (W1–W22) PASSED ===
```

### Phase 2 X-ray Screenshots (`telltale/web/screenshots/`)
- `Xray-Sharing.png`, `Xray-Discreet.png`, `Xray-Unfollow.png`, `Xray-Noncompliant.png`, `Xray-Pending.png`, `Xray-CrashSOS.png`, `Xray-GuardianRestart.png`, `Xray-Tamper.png` (all 1920×1080)
- `Xray-Unfollow-1440.png` (1440×900) and `Xray-Unfollow-1280.png` (1280×800)

---

## T-WEB-4 Phase 1 Summary (Ready for Review)

### Implemented in Phase 1
1. **Shared Lampline Shell & Top Bar (`src/components/TopBar.tsx`, `src/lampline.css`):**
   - Pixel-identical header geometry across Driver and QNX X-ray views (88 px height, 36 px padding at 1920; 76 px at 1440; 70 px at 1280; Δx = 0, Δh = 0 verified on toggle).
   - 6 telltale lamps bound strictly to live state: Location Out, Unfollow, Trackers (M1), SOS, Guardian (60 s cyan window after `guardian_restart`), Receipts (live `GET /api/ledger/verify` only — copy-test never turns it red).
   - **Screen | QNX X-ray** segmented toggle (renamed from "Driver" in D8; the screen is the driver's display or phone, simulated in a browser) (`aria-pressed`, keyboard shortcut `X`), preserving the exact same moment across the switch.
   - `MOCK DATA` badge shown **only** when `state.source === "mock"` (D4).
2. **Driver View — All States (`src/components/DriverView.tsx`):**
   - States: Sharing (calm), Discovery (3 findings + safety note + confirm dialog → `obd_block` + `Rule-based wording` chip + Proof teaser), Discreet, Unfollow + Proof card, Pending (D6: `state.pending`, `mode_request` SSE events, static expiry note with **no countdown**, `Cancel request` → `cancel_request`, dashed cyan requested segment with `aria-describedby="pend-h"`), Crash/SOS (red SOS released card with 4 dp `GPS FIX SENT` pill + `CARMAKER APP STILL CUT OFF` pill, compact Proof card, quiet active mode segment per F-14), and Live Verify Failure card (F-12).
   - Inside your car (Navigation) │ dashed divider │ Outside your car (Carmaker app, Insurer, Emergency SOS).
   - Recent records in plain words (4 rows at 1920, 3 at 1440/1280; pinned mode receipt; `guardian|refused|cloud:n` → `"Refused the carmaker app n times"`).
   - **Zero** engineering identifiers (`uid`, `pid`, `FIFO`, `/dev`, hashes/MACs) anywhere in Driver view (verified by regex sweep in `npm run verify`).
3. **Design Approval Conditions (M1–M3):**
   - **M1:** Tracker lamp & Driver tracker cards derive status strictly from `ble.status`/`ble.known` (`known`, `monitoring` → `◌ WATCHING`, `flagged`) and `obd.status`.
   - **M2:** Removed hollow middle band in Driver tiles — tightened tile height (`min-height: 214px` at 1920) and populated the middle band with real data-bound live context (cabin speed, last-sent/last-record time, refusal count, armed status).
   - **M3:** Self-hosted 5 OFL Latin `.woff2` files in `public/fonts/` (`barlow-400.woff2`, `barlow-600.woff2`, `barlow-700.woff2`, `barlow-condensed-600.woff2`, `jetbrains-mono-400.woff2` covering 400–700). Zero runtime Google Fonts or external network requests; `THIRD_PARTY_NOTICES.md` updated.
4. **Mock & Contract Fixes (`mock/server.ts`, `telltale/contract/`):**
   - No `disclosure` SSE events for `navigation` (INTERFACES S2).
   - `guardian_restart.mode_restored` is a mode string (`"sharing"|"discreet"|"unfollow"`) per R2.
   - D6 support in schemas (`state.schema.json`, `mode_request.schema.json`, `control-request.schema.json`, `control-response.schema.json`) and mock (`state.pending`, `mode_request` SSE, `cancel_request`, 15 s expiry, `{ok:true, pending:true}`).
   - Receipts on the ADR-0006 30 s lease model per off-car recipient, plus `driver|mode`, `driver|mode-request`, and coalesced `guardian|refused|cloud:<n>` summaries.
5. **W22 Live-Demo Robustness (`vite.config.ts`, `src/api.ts`, `src/sse.ts`, `src/App.tsx`):**
   - Single-file build: custom zero-dependency Vite plugin inlines all JS and CSS into `dist/index.html` (**35.85 KB gzipped**, well under 150 KB W18 limit), with the 5 self-hosted fonts preloaded.
   - Bounded `fetch` retry with backoff (max 3 attempts; POST retries **only** on connection error before any HTTP response).
   - Fetch-streaming SSE client sends `Last-Event-ID` on every reconnect (including after QEMU TCP resets) and resyncs `/api/state`.
   - Staged bootstrap (`fetchState()` first, then ledger/verify/history sequentially) avoids saturating QEMU user-mode networking.

### Deviations from r3 Renders (Intentional / Phase Scope)
- **Condition M2 (Driver tiles):** Per Captain's approval condition M2, tiles are tightened (`214px` vs `300px` in r3) and show real data-bound live metadata in the middle band instead of an empty gap.
- **Finding 1 receipt range:** Shows `"From signed records"` until C7/F07 `tt_detect` emits real receipt seq ranges (per DESIGN-SPEC §10.2).
- **QNX X-ray view:** Phase 1 keeps the existing X-ray panels under the shared Lampline TopBar and `X` toggle; Phase 2 replaces the X-ray body with the full Lampline X-ray schematic and laptop strips.

### Screenshots Captured (`telltale/web/screenshots/`)
- `Driver-Sharing.png` (1920×1080) — calm Sharing state with `◌ WATCHING` chip (M1)
- `Driver-Discovery.png` (1920×1080) — 3 findings, safety note, `Block the port device`, `Rule-based wording` chip, Proof teaser
- `Driver-Discreet.png` (1920×1080) — Carmaker app `City only`, pinned `Turned on Discreet` record
- `Driver-Unfollow.png` (1920×1080) — Carmaker app `Cut off`, green Proof card (`0` sent, refused count, verified), compact `2 devices to check` + `Review and block…`
- `Driver-Unfollow-1440.png` (1440×900) — laptop layout, 3 records, short mode sub-labels, 0 horizontal scroll
- `Driver-Unfollow-1280.png` (1280×800) — compact laptop layout, wordmark kept, 3 records, SOS ready kept, 0 horizontal scroll
- `Driver-Pending.png` (1920×1080) — D6 pending loosening panel, static 15 s expiry note (no countdown), `Cancel request`, dashed cyan Sharing segment
- `Driver-Crash.png` (1920×1080) — SOS released red card (`GPS FIX SENT` 4 dp pill + `CARMAKER APP STILL CUT OFF`), compact Proof card, quiet active Unfollow segment (F-14)
- `Xray-Unfollow.png` (1920×1080) — toggled via `X` on the same moment, identical 88 px header
- Plus compatibility storyboard shots `01-sharing.png` through `08-ledger-tamper.png`.

### Real Verification Outputs (Unedited)

#### `npm run build`
```text
dist/index.html  133.01 kB │ gzip: 35.85 kB
✓ built in 126ms
```

#### `npm run contract` (Mock)
```text
Testing SSE /api/events for 20s...
  Received 64 events
  SSE events: 64 passed, 0 failed
Total: 17 passed, 0 failed
```

#### `CONTRACT_URL=http://localhost:9091 SSE_DURATION_MS=8000 npm run contract` (Live QNX Target B)
```text
Validating external target: http://localhost:9091
  ✓ GET /api/state
  ✓ GET /api/ledger
  ✓ GET /api/ledger/verify
  ✓ GET /api/history
  ✓ POST /api/control (unfollow_on)
  ✓ POST /api/control (unfollow_off)
  ✓ POST /api/control (cancel_request)
  ✓ POST /api/control (tamper_demo)
  ✓ SSE /api/events (48 passed, 0 failed)
Total: 9 passed, 0 failed
```

#### `npm run verify` (W1–W22)
```text
=== Verifying T-WEB-4 Acceptance Criteria (W1–W22) [in-process mock] ===
[W4/W10/W18] dist/ total raw: 221.58 KB, total gzipped: 126.63 KB (limit 500 KB), JS+CSS+HTML gzipped: 35.29 KB (W18 limit: 150 KB)
[M3/W22] 5 self-hosted OFL woff2 fonts + single-file inlined dist/index.html verified.
[W7] Zero "measured" claims found in mock/ or src/.
[W12] Proof card and API "proof" absent in sharing mode.
[W8] /api/history returned synthetic=true
[M1/M2] Driver view calm state, WATCHING chip, non-hollow tiles, and zero engineering identifiers verified.
[W7] Topbar badge verified: "MOCK DATA"
[F-04/W17/W20] Shared 88px TopBar geometry identical across X toggle (Δx=0, Δh=0).
[W8] Detections panel synthetic label verified: "synthetic week (simulated)"
[W2/W3] Final Unfollow lamp: "UNFOLLOWOn"
[W2/W7/W13] SOS guardian latency label: "38 µs (mock)"
[D3/W13] SOS e2e latency label: "112 µs (mock)"
[W2/W7] Guardian downtime label: "14 ms (mock)"
[W2/W3] Ledger verify badge: "TAMPER DETECTED · ENTRY #2"
[W12] Proof card tamper state verified: "log altered at entry #2"
[W12] Proof card intact verified ✓ (refused=8, cloud_disclosures=0)
[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin, spoofed Host).
[D6/W17] Driver pending loosening (unfollow_off -> held -> cancel_request -> cleared) verified.
[D4] Missing "source" in /api/state handled as unknown with no badge.
[W13] source="qnx" "(emulated)" label + missing e2e_latency_us handled gracefully.
[W4/W18] Runtime requests strictly same-origin /api/* + self-hosted fonts (40 requests, 0 external)
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
[W6/W10/W11/W21] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.
[W5/W19] All 17 screenshots verified.
=== ALL ACCEPTANCE CRITERIA (W1–W22) PASSED ===
```

#### Completed Live QNX Target B Runs (`http://localhost:9091`, lock acquired & released)
Deployed single-file `telltale/web/dist/` (`index.html`, `favicon.svg`, 5 `fonts/*.woff2`) to `/data/telltale/web/` on Target B and enforced **N1** (required matching `Origin` on `POST /api/control`) identically in `mock/server.ts` and `verify-criteria.ts`:

1. **`CONTRACT_URL=http://localhost:9091 CONTRACT_ALLOW_POST=1 SSE_DURATION_MS=8000 npm run contract`:**
```text
Validating external target: http://localhost:9091
  ✓ GET /api/state
  ✓ GET /api/ledger
  ✓ GET /api/ledger/verify
  ✓ GET /api/history
  ✓ POST /api/control (unfollow_on)
  ✓ POST /api/control (unfollow_off)
  ✓ POST /api/control (cancel_request)
  ✓ POST /api/control (tamper_demo)
  ✓ SSE /api/events (10 passed, 0 failed)
Total: 9 passed, 0 failed
```

2. **`VERIFY_URL=http://localhost:9091 W22_LIVE_URL=http://localhost:9091 npm run verify`:**
```text
=== Verifying T-WEB-4 Acceptance Criteria (W1–W22) [http://localhost:9091] ===
[W4/W10/W18] dist/ total raw: 221.58 KB, total gzipped: 126.63 KB (limit 500 KB), JS+CSS+HTML gzipped: 35.29 KB (W18 limit: 150 KB)
[M3/W22] 5 self-hosted OFL woff2 fonts + single-file inlined dist/index.html verified.
[W7] Zero "measured" claims found in mock/ or src/.
[W12] Proof card and API "proof" absent in sharing mode.
[W8] /api/history returned synthetic=true
[M1/M2] Driver view state, non-hollow tiles, and zero engineering identifiers verified.
[F-04/W17/W20] Shared 88px TopBar geometry identical across X toggle (Δx=0, Δh=0).
[W8] Detections panel synthetic label verified: "synthetic week (simulated)"
[LIVE] Verified X-ray view + Verify Chain against live QNX server.
[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin, spoofed Host).
[D6/W17] Driver pending loosening (unfollow_off -> held -> cancel_request -> cleared) verified.
[D4] Missing "source" in /api/state handled as unknown with no badge.
[W13] source="qnx" "(emulated)" label + missing e2e_latency_us handled gracefully.
[W4/W18] Runtime requests strictly same-origin /api/* + self-hosted fonts (22 requests, 0 external)
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
[W6/W10/W11/W21] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.
[W5/W19] All 17 screenshots verified.
[W22] Running 10 consecutive page loads against http://localhost:9091...
  W22 load 1/10: OK
  W22 load 2/10: OK
  W22 load 3/10: OK
  W22 load 4/10: OK
  W22 load 5/10: OK
  W22 load 6/10: OK
  W22 load 7/10: OK
  W22 load 8/10: OK
  W22 load 9/10: OK
  W22 load 10/10: OK
[W22] 10/10 consecutive live page loads passed.
=== ALL ACCEPTANCE CRITERIA (W1–W22) PASSED ===
```

---

## Previous Handoff (`T-WEB-1` + `T-WEB-2` + `T-WEB-3`)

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

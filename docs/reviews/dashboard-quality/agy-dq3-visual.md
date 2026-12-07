# DQ-3 Independent Visual Review (`agy-dq3-visual`)

- **Reviewer:** Independent second-model visual review (Gemini 4 Neon)
- **Date:** Dec 8, 2026
- **Build reviewed:** Frozen worktree `/Users/ronalbert/Personal Projects/QNX-hackathon-worktrees/review-dq3` (`tt/web` @ `d1a16b3`, DQ-3 must-fixes X1–X8), built cleanly (`dist/index.html` = `168.46 kB`, `41.39 kB` gzip) and served from the review copy's mock on `http://localhost:8186` (stopped after capture).
- **Evidence captured:** 79 Playwright screenshots (Chrome headless, `deviceScaleFactor: 1`) across 13 states (`sharing`, `tracker-found`, `ai-rejection`, `discreet`, `unfollow`, `refusal-burst`, `held-request`, `confirm`, `port-device-held`, `crash-sos`, `guardian-restart`, `tamper`, `link-lost`) × 2 views (`Screen`, `QNX X-ray`) × 3 viewports (`1920x1080`, `1440x900`, `1280x800`) + forced HTTP 500 error test, saved in `docs/reviews/dashboard-quality/shots/agy/`.

---

## 1. Verdict: **STRONG** (Mean: **8.15 / 10**)

The Lampline DQ-3 build (`d1a16b3`) is a genuinely cohesive, night-safe automotive privacy HMI that clears the bar of professional cockpit work and stands far above typical hackathon UIs. At the primary 1920×1080 video frame, all 12 live states fit with zero page or inner scroll in both views, all Screen headlines stay within 25–29 characters (X7), there is zero text below 12 px, zero glare fills, zero external requests, and the dual-view `Screen ↔ QNX X-ray` schematic communicates real QNX IPC (`ConnectClientInfo`, `FD REVOKED · EACCES`, `MsgSendPulse · prio 40`, fail-closed `tt_super` respawn, AI referee rejection, and HMAC chain verification) with rare honesty. It stops short of **EXCEPTIONAL** because visual inspection caught a concrete layout collision in `port-device-held` (the mock console strip overlaps the `Sharing`/`Discreet` mode segments), an 89 px vertical overflow at 1440×900 X-ray when the AI rejection card is open (clipping `Verify Chain` / `Tamper test` and pushing `INJECT` off-screen), a stale AI-rejection headline that outranks an active 30-in-10s refusal burst, missing `(simulated)` labels on the collapsed laptop X-ray summary strip, and a ~190 px empty dark band below the Screen mode bar at 1920×1080.

---

## 2. BRIEF Scores (/10)

| # | BRIEF Area | Score | Evidence |
|---|---|---|---|
| 1 | **Visual sophistication** | **8.0** | Night-graphite `#0B0E11` palette, 0 bright fills (>0.5 lum >4,000 px²), clean outlined-vs-filled amber split (`sharing-screen-1920x1080.png` has 0 amber backgrounds except the 4 px precision meter); held back by ~190 px dead void under the Screen mode bar and `MockConsole` overlap in `port-device-held`. |
| 2 | **Authenticity versus modern cockpits** | **8.2** | Domain-faithful anti-stalking HMI with zero fake gauges or OEM trade dress; crisp `Inside your car` vs `Outside your car` grouping and telltale lamp bar; unlit top-bar lamps still print value words (`Off`, `Ready`, `Running`) instead of quiet-dark. |
| 3 | **Layout, typography, hierarchy and instrument design** | **7.6** | 0 px page/inner overflow across all 12 live states at 1920×1080 (`scrollHeight === 1080`), 0 sub-12 px text, X8 pending panel fits in 3 visual lines (`held-request-screen-1920x1080.png`); docked for `MockConsole` collision on `port-device-held`, 89 px X-ray overflow at 1440×900 with AI rejection open, and `sosFIFO 35` collision at 1280×800. |
| 4 | **Telemetry presentation and data visualisation** | **8.4** | X-ray schematic (`crash-sos-xray-1920x1080.png`, `guardian-restart-xray-1920x1080.png`, `tamper-xray-1920x1080.png`) makes kernel verdicts, µs timings, 4-step respawn, and HMAC receipts (`as of #77` freshness, X3) immediately legible; `hmi_button` still lacks its connector to `locd` and laptop summary strip drops `simulated`. |
| 5 | **Motion, transitions and micro-interactions** | **7.4** | 0 `infinite` animations, 0 idle animations on Screen, 0 animations under `prefers-reduced-motion`, Screen refusal-storm counter motion = `7.46%` of frames (passes X6 ≤10%); however X-ray during refusal burst measured `48.87%` animating frames (65/133) due to 1000 ms insurer `ll-packet-move` + 220 ms `ll-burst-in` ticks. |
| 6 | **Warnings, alerts and system status** | **7.8** | Tight red isolation in `crash-sos` and `tamper` (live `0` stays green, `RECEIPTS` lamp stays unlit), honest `link-lost` (42% greyscale dim, `—` lamps, `MOCK DATA` kept, POSTs disabled), calm X2 HTTP 500 notice (`error-500-screen-1920x1080.png`); docked for 16 s-old AI rejection owning X-ray headline over an active refusal storm and top-bar view toggle collapsing to icon-only in `link-lost`. |
| 7 | **Cognitive load, glanceability, readability and accessibility** | **8.5** | Every Screen headline is 25–29 chars (`max = 29`, `"Cut off from the carmaker app"`), 0 alert titles >30 chars, 0 sub-12 px nodes, dual-encoded (shape + pattern + text) everywhere; minor `"1 attempts refused"` plural bug. |
| 8 | **QNX integration, rendering performance and responsiveness** | **8.8** | Single-file `dist/index.html` = `41.39 kB` gzip (budget ≤60 KB), 0 external requests, 0 forbidden phrases (`parked`, `physical button`, `or phone`, `emergency services`, `🛡`), 0 console errors outside injected 500. |
| 9 | **Consistency, detail and feasibility** | **8.0** | X1 (0 inner column scroll), X2, X3, X4 (1 `HELD` marker per view), X7, X8 all verified; docked for `MockConsole` collision, missing `simulated` on 1440/1280 X-ray strip, `"1 attempts refused"`, and `Verify Chain` left enabled during `link-lost`. |
| 10 | **Innovation, differentiation and demo impact** | **8.8** | The `Screen ↔ QNX X-ray` toggle (`X`) with live proof-of-cut-off, AI referee rejection, and fail-closed guardian restart is a standout demo hook for judges. |

---

## 3. DQ-3 Must-Fix Audit (X1–X8)

| # | Status | Measured Evidence |
|---|---|---|
| **X1** | **PASS (column scroll) / PARTIAL (1440 page fit)** | `innerOverflows = []` (0 elements with `scrollHeight > clientHeight + 2`) across all 72 live captures at 1920, 1440, 1280. Approved AI sentence, `crashd`, and `MsgSendPulse · prio 40` are visible in every 1440×900 state. **Caveat:** when the AI rejection box is open at 1440×900, page `scrollHeight = 989 px` (`+89 px`), slicing `Verify Chain` / `Tamper test` and pushing `INJECT` below the fold (reachable via vertical scroll, 0 horizontal scroll). |
| **X2** | **PASS** | Forced HTTP 500 on `POST /api/control` (`Discreet`) rendered `"Couldn't reach QNX: Discreet not applied (HTTP 500). Nothing changed."` within 350 ms (`error-500-screen-1920x1080.png`). On `link-lost`, every POST control button is `disabled` with title/aria reason. *(Minor: `Verify Chain` GET button stays enabled in X-ray during link-lost.)* |
| **X3** | **PASS** | `refusal-burst-xray-1920x1080.png` shows `Chain verified · 60 entries · intact · as of #77` alongside ticket `#80`; `confirm-xray-1920x1080.png` shows `69 entries · intact · as of #93` alongside `#95`. Never claims a stale count as current without `as of #n`. |
| **X4** | **PASS** | Exactly `1` `HELD` badge per view in both `held-request` (`⧗ HELD · #83 · NEEDS UID 205` in `locd`) and `port-device-held` (`⧗ HELD IN LOCD` on `unknown-dongle`). Receipt tickets show `awaiting uid 205`. |
| **X5** | **PARTIAL** | Screen findings carry `(simulated)`, link-lost keeps `MOCK DATA` (`link-lost-screen-1920x1080.png`), Screen footer has no patent numbers (X-ray footer only), no forbidden phrases found. **Gap:** collapsed laptop X-ray summary strip (`1440x900`, `1280x800`) omits `simulated` on `/dev/obd` and `/dev/ble` findings. |
| **X6** | **PARTIAL** | `refusalMotionScreen` = `7.46%` (10/134 frames, 2 distinct anims — PASS). `refusalMotionXray` = `48.87%` (65/133 frames, 5 distinct anims) because the 1000 ms `ll-packet-move` on the 0.5 Hz insurer lane + 220 ms `ll-burst-in` ticks stay active even though the counter itself is throttled (`useThrottledKey`). |
| **X7** | **PASS** | All Screen headlines are 25–29 chars (`max = 29`); 0 alert titles >30 chars; 0 visible text nodes `< 12 px` across all 72 captures. |
| **X8** | **PASS** | In `held-request-screen-1920x1080.png`, the pending panel renders in **3 visual lines** (127 px height): title, 1-line body + demo note, and status chip + expiry line. |

---

## 4. Defects Found (with Screenshots & Measured Values)

1. **[HIGH] Mock console strip overlaps and occludes the Screen mode bar in `port-device-held`.**
   - **Evidence:** `shots/agy/port-device-held-screen-1920x1080.png`, `shots/agy/port-device-held-screen-1440x900.png` (`App.tsx:840`, `MockConsole.tsx:24`).
   - **Measured:** At 1920×1080, the dashed amber `MOCK In-car control (mock car console)` box sits directly over the `Sharing` mode segment, covering its sub-label; at 1440×900, it covers both `Sharing` and `Discreet` and forces `scrollHeight = 964 px` (`+64 px`). (In `held-request`, the pending panel replaces `Recent records`, freeing space; in `port-device-held`, `Recent records` remains visible.)

2. **[MEDIUM] 1440×900 X-ray overflows vertically by 89 px when the AI rejection card is visible, clipping `Verify Chain` / `Tamper test` and hiding `INJECT`.**
   - **Evidence:** `shots/agy/ai-rejection-xray-1440x900.png`, `shots/agy/unfollow-xray-1440x900.png`.
   - **Measured:** `scrollHeight = 989 px` vs `innerHeight = 900 px` (`ovY = +89 px`, `tamperBtn.inViewport = false`, `badAiBtn.inViewport = false`). In states without the AI rejection card (e.g. `crash-sos-xray-1440x900.png`), `ovY = 0` and all controls fit cleanly.

3. **[MEDIUM] Stale AI rejection retains the X-ray headline and red alert card over an active refusal burst.**
   - **Evidence:** `shots/agy/unfollow-xray-1920x1080.png`, `shots/agy/refusal-burst-xray-1920x1080.png`.
   - **Measured:** An AI rejection at `02:32:50` still owns the X-ray headline (`"An AI answer was rejected before it reached the driver."`) and full red `REJECTED · NEVER SHOWN` box 16 seconds later at `02:33:06` despite mode changes (`Discreet` → `Unfollow`) and an active `RETRYING · 30 IN 10 S` storm. It only decayed to `"Earlier: 1 AI answer rejected at 02:32:50."` when `held-request` arrived (`02:33:08`).

4. **[MEDIUM] Laptop X-ray summary strip (1440×900, 1280×800) drops `"simulated"` from OBD and BLE findings (X5).**
   - **Evidence:** `shots/agy/unfollow-xray-1440x900.png`, `shots/agy/unfollow-xray-1280x800.png`.
   - **Measured:** Top summary strip reads `/dev/obd · uid 271 | 45 req · pid gps` and `/dev/ble · unknown-1 | 9 trips · 4 days` with no `simulated` qualifier on either finding (only present in the 1920×1080 left-rail section headers and bottom footer).

5. **[MEDIUM] X-ray refusal-storm animation duty cycle is 48.87% of frames (X6 tension).**
   - **Evidence:** `lampline.css:2138` (`ll-packet-move 1000ms`), `lampline.css:2164` (`ll-burst-in 220ms`), `shots/agy/refusal-burst-xray-1920x1080.png`.
   - **Measured:** Over a 2.2 s `requestAnimationFrame` capture during `refusal-burst`, `65 / 133` frames (`48.87%`) had running animations on X-ray vs `10 / 134` (`7.46%`) on Screen. Even with counter throttling, the 1000 ms insurer disclosure packet running every 2 s guarantees ~50% frame motion on X-ray.

6. **[LOW] Top-bar view toggle collapses to icon-only at 1920×1080 when `LINK LOST` appears.**
   - **Evidence:** `shots/agy/link-lost-screen-1920x1080.png`, `shots/agy/link-lost-xray-1920x1080.png`.
   - **Measured:** Adding `LINK LOST · last data 02:34:20` alongside `MOCK DATA` strips the `"Screen"` / `"QNX X-ray"` text labels and `X` keycap from the segmented toggle even on a 1920 px display, breaking top-bar layout stability.

7. **[LOW] `1280×800` X-ray micro-collisions: `sosFIFO 35` has zero gap and `MsgSend →` wraps.**
   - **Evidence:** `shots/agy/unfollow-xray-1280x800.png`.
   - **Measured:** In the `sos` client node, `sos` and `FIFO 35` touch (`sosFIFO 35`), and `gnss_sim`'s `MsgSend →` wraps `→` onto a second line.

8. **[LOW] Singular/plural grammar bug: `"1 attempts refused"`.**
   - **Evidence:** `shots/agy/crash-sos-screen-1920x1080.png` (Carmaker tile), `shots/agy/tamper-xray-1920x1080.png` (Proof card); `DriverView.tsx:263`, `DriverView.tsx:719`, `XrayView.tsx:1113`.

9. **[LOW] `Verify Chain` remains enabled in X-ray during `link-lost`.**
   - **Evidence:** `shots/agy/link-lost-xray-1920x1080.png`.
   - **Measured:** While all POST buttons are properly disabled (`disabled: true` with reason), `Verify Chain` (GET `/api/ledger/verify`) stays clickable with no disabled tooltip.

---

## 5. At Most 5 Items That Would Make It **EXCEPTIONAL**

1. **Fix the `port-device-held` `MockConsole` collision and the ~190 px Screen dead band together.**
   - Place the Screen 60 s real-event strip (DQ-2 SHOULD #1: built strictly from real SSE events/receipts, quiet empty state, zero idle motion) in the lower-left band at 1920×1080, and render `MockConsoleStrip` in a dedicated non-overlapping flow slot (or compact single-row horizontal bar with side-by-side buttons) so it never occludes the mode bar in either `held-request` or `port-device-held`.
2. **Make 1440×900 X-ray fit with `ovY = 0` even when the AI rejection card is open.**
   - Compact the 1440×900 `REJECTED · NEVER SHOWN` card (inline reasons or 2-column layout inside the AI Referee band) by ~90 px so `Verify Chain`, `Tamper test`, and the `INJECT` footer bar stay completely above the 900 px fold in every state.
3. **Enforce strict X-ray headline priority and rejection decay.**
   - Decay an AI rejection to the neutral `"Earlier: …"` line automatically after 5–8 s or immediately upon a newer mode transition / active refusal storm (`RETRYING` > 5 in 10 s), so active QNX enforcement always owns the X-ray headline.
4. **Upgrade top-bar telltales to quiet-dark and preserve toggle labels on `link-lost`.**
   - Hide redundant idle value words (`Off`, `None flagged`, `Ready`, `Running`) on unlit telltale lamps (DQ-2 SHOULD #2) so lit states pop at a 0.5 s glance like a true automotive cluster, and widen/adjust the 1920×1080 right slot so `Screen | QNX X-ray` keeps its text labels when `LINK LOST` + `MOCK DATA` appear together.
5. **Complete the X-ray engineering polish pass.**
   - Add the L-shaped `hmi_button → locd` connector, add `(simulated)` to the 1440/1280 X-ray summary strip's OBD and BLE items, add a gap between `sos` and `FIFO 35` at 1280×800, fix `"1 attempt refused"` pluralization, and shorten/cap X-ray packet/burst animation duty cycle during refusal storms.

---

## 6. What Must Not Change

- **1920×1080 zero-scroll fit** in both views across all 12 live storyboard states.
- **Outlined vs. filled amber grammar** (0 amber background glare in clean Sharing; filled amber strictly for actionable findings).
- **Crash/SOS and copy-tamper red isolation** (live `0` stays green and `RECEIPTS` lamp stays unlit on copy tamper; cloud stays green `"Cut off"` during SOS release).
- **Honesty & provenance**: `as of #n` verify freshness, synthetic week summary row, zero forbidden claims, 0 external requests, and the `41.39 kB` gzip single-file footprint.

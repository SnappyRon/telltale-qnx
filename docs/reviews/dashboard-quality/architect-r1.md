# DQ-1 round 1: Principal System Architect (Deputy)

- **Reviewer:** tt-deputy-architect-claude (role key `architect`), Dec 6, 2026.
- **Inputs inspected:**
  - my own mock on :8181;
  - Playwright renders at 1920, 1280 and 390;
  - live target C (http://localhost:9092, GET and SSE only);
  - source on `main` @ 8715134 (`telltale/web/src`, `telltale/qnx/src`, `include/telltale.h`);
  - `dist/index.html`, built Dec 6 02:46.
- **Screenshots:** `docs/reviews/dashboard-quality/shots/architect/`.
- **Scope of this lens:**
  - does every pixel trace to QNX;
  - how the screen behaves under failure;
  - whether the X-ray is credible;
  - feasibility before the Dec 11 freeze.

## 1. Verdict: ADEQUATE

When it is connected, the dashboard is honest and fast. Almost every on-screen number comes from a contract field, and the X-ray's mechanism claims match the C source:
- `ConnectClientInfo` in `ipc.c:10`;
- `_RESMGR_NOREPLY` in `locd.c:774`;
- `MsgSendPulse` at `TT_CRASH_PRIO` 40;
- the priority constants in `telltale.h:155`.

Event-to-DOM cost is under 1 ms, and idle CPU is under 1 %. It fails the property this product sells, though: telling the truth about its own state. With the hub down for 12 s, the screen kept showing the following, with no hint that the data had stopped (`outage-xray-hub-down-12s.png`, `outage-driver-hub-down-12s.png`):
- "GUARDIAN Running";
- "RECEIPTS Verified";
- "locd Running pid 4102";
- a frozen uptime.

Several smaller truthfulness defects remain:
- a permanently "HELD" receipt chip;
- "Values are illustrative" on real QNX data;
- truncated receipt ranges;
- an insurer card that shows a value the insurer did not receive.

All of them are small web-only fixes, which is why this is ADEQUATE rather than WEAK. Fixed, the system story is STRONG.

## 2. Scores (/10)

| # | Area | Score | Evidence |
|---|---|---|---|
| 1 | Visual sophistication | 7 | A coherent Lampline system (lamp row, mono data, restrained palette). `targetC-xray-1920.png` reads as a designed product. |
| 2 | Authenticity vs modern cockpits | 6 | The telltale lamp row is a real cockpit idiom. The 1920 Screen leaves about 20 % of its height empty below the mode selector, and nothing adapts to a centre-display aspect ratio (`targetC-screen-1920.png`). |
| 3 | Layout, typography, hierarchy | 6 | At 1920, "refused 0" wraps to two lines in the recipient column and the uptime wraps in the footer. The toast covers the X-ray headline (`mock-xray-locd-restart-mid-request.png`). The 390 px layout collapses (item 7 under section 3). |
| 4 | Telemetry presentation / dataviz | 6 | Line style encodes precision well (solid = exact, dotted = speed, dashed = blocked). Weaknesses: priorities are literals in the TSX, F1 shows "#43–#54" for #43–#548, the SOS µs value disappears on reload, and HELD chips go stale. |
| 5 | Motion & micro-interactions | 6 | No infinite animations: `document.getAnimations()` returned an empty array on target C. A reduced-motion guard exists (4 `prefers-reduced-motion` blocks). Motion is not used to mark state change, though: no settle and no "last changed" cue. |
| 6 | Warnings, alerts, system status | 4 | There is no link or staleness state. `_sseStatus` is set but never read (`App.tsx:97`), and `apiError` renders only before the first state arrives (`App.tsx:681`). The Receipts lamp says "Verified" while the verify result is `null` (`TopBar.tsx:72-75`). |
| 7 | Cognitive load / a11y | 6 | The Screen hero is glanceable ("goes to 2 places outside the car") and the hero region is `aria-live`. The X-ray is very dense at 1280, and the referee band collapses there (`mock-xray-1280.png`). |
| 8 | QNX integration, perf, responsiveness | 7 | Measured: SSE frame to DOM p50 0.2 ms / p95 0.4 ms on target C (n=20), CPU 0.5 % (Screen) and 0.7 % (X-ray) over 10 s, heap 3–4 MB, single-file bundle 36.3 KB gzip. Not higher because an outage is invisible. |
| 9 | Consistency, detail, feasibility | 6 | Seven unimported components carry stale claims: `XRayStage.tsx` (with `'SCHED_FIFO 35 · Emergency'` at line 61), `ProofCard.tsx`, `ReceiptsLedger.tsx`, `DetectionsPanel.tsx`, `SosGuardianPanel.tsx`, `OwnerPhoneMock.tsx` and `TelltaleControl.tsx`. "pid gps" uses the OBD PID next to process pids. |
| 10 | Innovation, differentiation, demo impact | 8 | "Show the mechanism live" is genuinely differentiating. A kill → respawn → "Privacy kept" sequence backed by signed receipts is a strong 10-second QNX story. |

## 3. Weaknesses (with evidence)

1. **No connection or staleness state anywhere (critical).**
   - Test: I stopped my mock (PID-scoped) with both views open.
   - Result after 12–15 s: every lamp is unchanged, "GUARDIAN Running", "RECEIPTS Verified", X-ray "locd Running pid 4102", and the footer uptime frozen at 12 s. Screenshots: `outage-xray-hub-down-12s.png`, `outage-driver-hub-down-12s.png`.
   - Recovery: after restart the page resynced correctly (`outage-*-hub-back.png`). The reconnect logic is good; the problem is only that it is invisible.
   - Causes:
     - `App.tsx:97` declares `_sseStatus` and never uses it.
     - `App.tsx:398-406` sets `apiError` on a failed poll, but it is shown only in the loading shell (`App.tsx:681`).
   - Detection latency available today: the 1.5 s `/api/state` poll (`App.tsx:511`). The SSE watchdog alone would take 40 s (`sse.ts`, `40_000`) against a 15 s heartbeat (`tt_httpd.c:36`).
   - The same freeze is what a judge would see if `tt_httpd` restarts or QEMU user-net drops.
2. **The Guardian lamp is not telemetry.**
   - "Running" means only that there was no `guardian_restart` event in the last 60 s (`TopBar.tsx:66`, `App.tsx:686`). It is shown even when nothing is reachable.
   - On target C, `restarts: 2` and `last_restart_ms: 36` are visible only in the X-ray.
3. **The Receipts lamp claims "Verified" without a result.**
   - `receiptsFailed = liveVerify !== null && !liveVerify.ok` (`TopBar.tsx:72`), so `null` (still loading, or the verify GET failed) renders "Verified".
4. **Mode-request receipts are "HELD" forever.**
   - `XrayView.tsx:1131` sets `isHeld` from `precision === 'mode-request'` alone.
   - After held → `kill_guardian`, ticket #125 still says "⧗ HELD · NEEDS UID 205" next to #129 `guardian MODE-EXPIRED sharing:125` (`mock-xray-locd-restart-mid-request.png`).
5. **A locd restart in the middle of a request is reported with the wrong cause, and the notice covers the headline.**
   - The notice says "Request expired. Nothing changed." (`App.tsx:362`), but the request was dropped by the restart, not by the 15 s timeout.
   - The toast sits on top of "The guardian was killed and came back with Unfollow still on." Screenshot: same file as item 4.
6. **Evidence numbers are truncated.**
   - On target C, F1 renders "254 receipts · 1 nights · #43–#54" (the real range is #43–#548), and F3 renders "unknown-dongl". Screenshot: `targetC-xray-1920.png`, left column.
   - The AI referee rows and the "1 AI · 3…" chip are also ellipsized.
   - A clipped receipt range looks like a different, wrong number.
7. **The 390 px phone layout is broken**, but the footer says "the driver's display or phone".
   - The lamps overlap, the hero wraps one word per line, the flow cards overlap, and the page overflows to about 560 px (`targetC-screen-390.png`).
8. **The footer contradicts the approved claim on real data.**
   - "Values are illustrative" appears even when `source === 'qnx'` (`App.tsx:732-734`, `targetC-screen-1920.png`).
9. **The insurer card shows a value the insurer did not get.**
   - It shows live `state.position.kmh` (`DriverView.tsx:230`, "35 km/h · last record 05:08"), while the signed receipt a few rows below says "Speed 40 km/h".
10. **The X-ray's QNX constants look like telemetry.**
    - FIFO 25, 35 and 40 are literals (`XrayView.tsx:584, 843, 868`). They match `telltale.h:155`, and locd verifies its own policy at startup (`locd.c:1896`), but nothing on screen says these are configured values rather than measured ones.
    - `tt_super` shows no priority (it is 30) and no death-pulse mechanism (`tt_super.c:711`). That is the supervisor story a QNX engineer looks for first.
11. **The best QNX number disappears on reload.**
    - SOS `latency_us` and `e2e_latency_us` exist only in the `crash` SSE event. After a reload, the released-SOS card shows no µs at all (`mock-xray-after-crash.png`), because `/api/state` has no crash timing.
12. **"pid" is ambiguous.**
    - "uid 271 · pid gps · 817 req" (OBD parameter ID) sits beside "locd … pid 5091345" (process ID). A QNX engineer reads "pid" as a process ID.
13. **End-to-end latency is unmeasurable as built.**
    - On target C, guest `ts_ms` minus host arrival time was 310 ms at p50, which includes an unknown guest/host clock offset.
    - Only the render cost is proven (under 1 ms). The video must not quote an end-to-end latency figure.

## 4. Missed opportunities (what professional HMI and system teams do)

- **Signal-validity and "frozen value" handling.** Production clusters grey out or dash a value whose source has timed out, instead of holding its last value. Here the equivalent is to dim live values and replace lamp values with "—" when there is no link.
- **A last-update age** ("updated 0.4 s ago", "event #582") on a diagnostics surface. Engineers trust a screen whose freshness they can see.
- **Separating configured values from observed values.** Label constants as "config" and measurements as "measured (emulated)". The code already does half of this with `timingTag`.
- **Outcome-closing records.** Every "held" item should visibly close as confirmed, expired, dropped by restart or cancelled.
- **A supervisor timeline.** Kill → death pulse → respawn → mode reloaded → first read served, each with its own timestamp from receipts or events. The `guardian_restart` event and the receipts already carry most of this.

## 5. Recommendations

The fault paths named below are all easy to reproduce: stop the mock on 8181 by PID, or use `unfollow_on` → `unfollow_off` → `kill_guardian` on the mock.

| ID | Pri | Effort | Recommendation | Acceptance criterion |
|---|---|---|---|---|
| ARCH-01 | MUST | S | Add a link state:<ul><li>track `lastStateOkMs` (successful `/api/state`) and `sseStatus`;</li><li>if there has been no OK state for more than 3 s, or SSE is `reconnecting`, show a top-bar "LINK LOST · last data hh:mm:ss (Ns ago)";</li><li>dim all live values;</li><li>set the GUARDIAN and RECEIPTS lamp values to "—".</li></ul>In the X-ray footer, add "SSE · last event Ns ago · #id". | <ul><li>With the mock on 8181 stopped, the banner appears within 3.5 s in both views, no lamp reads "Running" or "Verified", and uptime is not shown as live.</li><li>After restart, the banner clears within 3 s of the first 200 and counts match `/api/state`.</li><li>No new infinite animation (`getAnimations()` still `[]` while idle).</li></ul> |
| ARCH-02 | MUST | S | Make the Receipts lamp tri-state: `null` → "Checking…", a failed verify → "Unknown" (amber), `ok:true` → "Verified". | With verify blocked (Playwright route abort on `/api/ledger/verify`), the lamp never reads "Verified". |
| ARCH-03 | MUST | S | Close out the HELD chip. A mode-request ticket is HELD only while `state.pending?.seq === entry.seq`. Otherwise derive the outcome from the later receipt that references the seq (e.g. `mode-expired` with `sharing:125`) and show EXPIRED, CONFIRMED or CANCELLED. Apply the same rule to OBD unblock tickets. | In the held → `kill_guardian` scenario on the mock, ticket #N shows EXPIRED within 1 s of the event. At most one HELD chip is visible at any time. |
| ARCH-04 | MUST | S | Name the cause and move the toast. If `mode_request expired` arrives within 2 s of a `guardian_restart`, say "locd restarted; the held request was dropped (fail-closed). Nothing changed." Position the notice so it never overlaps the X-ray headline. | Screenshot of the scenario: the wording names the restart, and the notice's bounding box does not intersect the headline (checked with Playwright `boundingBox()`). |
| ARCH-05 | MUST | S | Never clip numbers. Receipt ranges, counts, seqs and uids wrap or shrink but never ellipsize. | On target C at 1280×720 and 1920×1080, every element containing a digit has `scrollWidth <= clientWidth`, and F1 shows "#43–#548" in full. |
| ARCH-06 | MUST | S | Make the footer depend on the source. For `qnx`, use "Counts, receipts and timings come from QNX · BLE, OBD and GNSS inputs are simulated · QEMU timings are emulated". Keep "illustrative" only for `mock`. | On target C the footer text contains no "illustrative". On the mock it still does. |
| ARCH-07 | MUST | S | Make the phone claim true or drop it. Minimum (MUST): change "display or phone" to "centre display (simulated in a browser)" unless a 390 px layout ships. The layout fix itself is SHOULD and belongs to UI/UX. | At 390×844, either the word "phone" is absent, or `document.documentElement.scrollWidth <= 390` and no card bounding boxes overlap. |
| ARCH-08 | SHOULD | S | The insurer card shows the last insurer receipt's data (e.g. "40 km/h · 05:08") instead of live `position.kmh`. | The insurer card value equals the `data` of the newest `insurer` ledger entry. |
| ARCH-09 | SHOULD | S | In the X-ray, rename the OBD "pid" to "OBD PID" (or "asks: gps"). | The string "pid gps" or "pid vin" no longer appears. Process pids are unchanged. |
| ARCH-10 | SHOULD | S | Add a supervisor line and mark the constants:<ul><li>the `tt_super` box shows "FIFO 30 · death pulse → respawn";</li><li>a legend says "priorities: configured in telltale.h, checked by locd at start · times: measured (emulated)".</li></ul> | A QNX reader can name the supervisor's priority and restart trigger from the X-ray alone. Every priority on screen has a "config" marker. |
| ARCH-11 | SHOULD | M | Persist the SOS timing (needs QNX: Q-2). Until then, when SOS is released and `crashInfo` is null, show "µs timing: shown live at the crash pulse" rather than nothing. | After a reload with SOS released, the card is not blank where the µs value belongs. |
| ARCH-12 | COULD | S | Delete the 7 unimported components (`XRayStage`, `ProofCard`, `ReceiptsLedger`, `DetectionsPanel`, `SosGuardianPanel`, `OwnerPhoneMock`, `TelltaleControl`). | `grep` finds no unimported `.tsx` in `src/components/`. Bundle size unchanged or smaller. `npm run verify` passes. |
| ARCH-13 | COULD | M | Restart timeline in the X-ray guardian card: kill → respawn → mode reloaded → first read served, with timestamps from the event and the receipts. | Each step shows a time sourced from the `guardian_restart` event or a ledger seq. Nothing is computed client-side. |

### QNX-side items (flagged separately; not part of this web review)

- **Q-1 (COULD):** add `prio` per process to `/api/state`, read with `pthread_getschedparam` (locd already reads it at `locd.c:1896`).
  - This would let the X-ray show observed priorities instead of constants.
- **Q-2 (SHOULD):** add `last_crash: {latency_us, e2e_latency_us, ts_ms}` to `/api/state`, so the strongest QNX number survives a reload or a late-joining browser.
- **Q-3 (SHOULD):** add a reason (`"timeout"` or `"restart"`) to the `mode_request` `expired` event, so ARCH-04 does not have to infer the cause from timing.
- **Note:** CLAUDE.md describes supervisor recovery "in microseconds". The UI shows `downtime_ms`, which is honest. Keep the README consistent with that.

### Sequencing against the Dec 11 freeze

All the MUST items are small and web-only.

| Day | Work |
|---|---|
| Dec 6–7 | ARCH-01 to ARCH-06, about 1 day for one implementer. ARCH-01 first: it underpins the self-healing story. |
| Dec 8 | ARCH-07 wording, ARCH-08 to ARCH-10, ARCH-12. |
| Dec 9 | Q-2 and Q-3 only if the Captain approves a separate QNX task. They need a build plus redeploy to target C, and Q-2 changes the state schema, which needs a contract-validator update. If not approved, ARCH-11's fallback text ships. |
| Dec 10 | Full regression on target C: `verify`, `contract`, the outage scenario and both views at 1280 and 1920. Re-measure the performance numbers in section 6. |
| Dec 11 | Freeze. |

### Pushback on likely directions

- **No animated "data flowing" particles or marching dashes on the schematic lines.**
  - Cloud and insurer receipts are 30 s leases, so continuous motion would imply a stream that does not exist.
  - It would also break the "no idle animation" budget, which currently measures 0 running infinite animations.
  - Use a single settle or flash when an event arrives.
- **No glow or pulse on lamps while idle.** Lamps should change on state change only.
- **No gauges, and no speed as a hero value.** `position.kmh` is simulated GNSS. It may appear as context, labelled, never as an instrument.
- **No "latency: X ms end-to-end" badge.** Guest/host clock offset makes it unprovable (weakness 13). Quote only the QNX-measured µs values with their `(emulated)` tag.
- **Any new visual layer must keep the measured costs:**
  - SSE-to-DOM p95 at or under 1 ms;
  - idle CPU under 2 %;
  - gzip at or under 60 KB.

## 6. What must not change

- **The SSE client:** `Last-Event-ID` on every reconnect, ID de-duplication, bounded backoff (800 ms × 1.6, capped at 6 s), and a full resync on reconnect (`sse.ts`). Verified: the page recovered cleanly after a 20 s hub outage.
- **D7 / G3a-10:** SSE `fact` and `insight` events only trigger a GET. Counts and text come from `/api/facts` and `/api/insights` (`App.tsx:130`, `App.tsx:461`).
- **Device events only update known entries** (G2-D4, `App.tsx:434`), so rotating BLE tags cannot inflate the Trackers lamp.
- **Timing labels:** `timingTag` "(mock)" or "(emulated)" on every timing, and the MOCK DATA badge when `source === 'mock'`.
- **Precision line semantics** (solid, dotted, dashed), and the uid on every client box.
- **Mechanism claims that match the C source:** `ConnectClientInfo`, `_RESMGR_NOREPLY`, `MsgSendPulse` prio 40, EACCES after a generation bump, uid 205 confirm via `/dev/location-confirm`, the HMAC chain with head hashes, and "Tamper test (copy)" never touching the live verify.
- **Measured performance:**
  - SSE to DOM p50 0.2 ms / p95 0.4 ms (target C);
  - 0.5–0.7 % CPU;
  - 19–33 API requests per 10 s;
  - 36.3 KB gzip;
  - self-hosted fonts (96 KB);
  - no infinite animations.
- **The fail-closed narrative** after `kill_guardian` ("Privacy kept", killed and respawned pids, mode reloaded, open cloud handles stay revoked).

## Appendix: measurements

| Measurement | Mock :8181 (20 s) | Target C :9092 (20 s) |
|---|---|---|
| SSE events | 63 | 48 |
| Insurer disclosures paired | 11 | 20 |
| SSE frame → DOM, p50 / p95 / max | 0.4 / 0.6 / 0.7 ms | 0.2 / 0.4 / 0.5 ms |

| Measurement (target C, 10 s window, CDP) | Screen | X-ray |
|---|---|---|
| CPU | 0.5 % | 0.7 % |
| Layouts | 6 | 25 |
| API requests | 19 | 33 |
| Heap | 3.3 MB | 3.9 MB |

- **Method:** the SSE body was tee'd in the page, and timings were taken against a MutationObserver on `[data-testid=verdict-insurer]`.
- **Bundle:** `dist/index.html` is 150,876 B raw and 36,291 B gzip -9.
- **Outage test:** stopped my own mock process only (PID 66631, then its restart), never port 8080. The page resynced on restart.

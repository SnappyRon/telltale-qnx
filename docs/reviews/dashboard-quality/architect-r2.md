# DQ-2 round 2: Principal System Architect (Deputy)

- **Reviewer:** tt-deputy-architect-claude (role key `architect`). Dec 7, 2026.
- **Build under review:** `tt/web` @ 13b47c4, worktree `QNX-hackathon-worktrees/web`.
  - The `dist/` bundle is stamped `13b47c4` (clean, no `-dirty`).
  - Note: `DQ_RESULTS.md` says the final build is 73fce9e. The bundle on disk is the later 13b47c4, which changes no web source.
- **How I tested:**
  - my own mock from the worktree on **:8181**, started and stopped by me;
  - live target C at :9092, GET only. Playwright served the new `dist/index.html` at C's origin, so every `/api` and SSE call was a real GET to C. Non-GET requests: 0 in every run.
- **Screenshots:** `shots/architect/r2-*` (gitignored).
- **Implementer's claims:** I treated them as claims and re-measured every item myself.

## 1. Verdict: **STRONG** (round 1: ADEQUATE)

The defect that made round 1 ADEQUATE is fixed, and fixed thoroughly. Repeating my own test (SIGKILL of my mock, both views open):
- "LINK LOST · last data hh:mm:ss" appeared in **4–5 ms**;
- at 12 s, **none** of Running, Verified, intact, respawned, Serving, Armed, Ready or LIVE was on either screen;
- values were dimmed, with no running animations;
- after the mock restarted, the banner cleared **317–321 ms** after spawn, which includes Node start-up.

Every other truthfulness MUST also holds under my own measurement:
- the Receipts lamp has three states;
- HELD chips close;
- numbers are not clipped;
- the footer depends on the data source;
- synthetic rows are summarised.

Performance stayed inside budget:
- 40.1 KB gzip (-9);
- idle CPU 0.47–0.91 %;
- 0 running animations at idle;
- SSE frame to DOM p50 0.4 ms, p95 1.0 ms on live C.

It is not EXCEPTIONAL yet, for four reasons:
- a failed control is still silent;
- the supervisor isn't legible as QNX;
- the best QNX number (SOS µs) still disappears on reload;
- the Screen still has dead space.

**Scores (round 1 → round 2):**

| # | Area | R1 | R2 | Δ | Evidence |
|---|---|---|---|---|---|
| 1 | Visual sophistication | 7 | 8 | +1 | The white slab is gone: the selected segment is a quiet tint with a meaning-coloured border. The amber outline/fill split works (`r2-liveC-driver-1920.png`). |
| 2 | Authenticity vs cockpits | 6 | 6 | 0 | About 180 px of dead band under the mode selector at 1920. No 1920×720. Live BLE shows "1981 trips over 881 days" on a target that has been up 42 h. |
| 3 | Layout, type, hierarchy | 6 | 7 | +1 | `scrollHeight` is 1080 at 1920×1080 in 7 states I drove myself. The notice takes the hero's second line, so it no longer covers the headline (`r2-mock-xray-restart-mid-request.png`). |
| 4 | Telemetry presentation | 6 | 7 | +1 | `#43–#2245` renders in full. Counts of 10,000 or more are compact ("76.1k"). HELD chips close. Not higher: priorities are literals, and the SOS µs value is "absent" after reload (measured). |
| 5 | Motion | 6 | 7 | +1 | `unfollow_on` starts 42 one-shot colour and border transitions on the changed elements. 0 are running 1.5 s later. Reduced-motion blocks are present. |
| 6 | Warnings and system status | 4 | 8 | +4 | Link-lost in 5 ms, and it voids every live or verified claim. The Receipts lamp has three states. The restart cause is named. Not 9: a control that returns 500 shows nothing (NEW-1). |
| 7 | Cognitive load / a11y | 6 | 7 | +1 | One count everywhere ("2 flagged" = "2 DEVICES FLAGGED"). Copy is shorter and unified. The phone claim is removed. 390 px still overflows (`scrollWidth` 544), which is SHOULD now that the claim is gone. |
| 8 | QNX integration and performance | 7 | 8 | +1 | The `LIVE · QNX · 13b47c4` chip. 0 non-GET on C. 40.1 KB gzip. CPU under 1 %. Event-to-DOM p95 1.0 ms. |
| 9 | Consistency and detail | 6 | 7 | +1 | Dead components and `styles.css` are deleted. "In-car control" is used everywhere. The OFL text ships. Left over: "pid gps", and "uid 205 confirms in the car" in the X-ray mode note. |
| 10 | Innovation and demo impact | 8 | 8 | 0 | The kill → "Privacy kept" → "EXPIRED · SIGNED ON RESTART · #11" sequence is now airtight on camera. The AI beat still depends on Q-DQ and the Gemini call. |

**Mean: 6.2 → 7.3.**

## 2. W1–W13: my own measurements

| # | Result | My evidence |
|---|---|---|
| W1 Freshness and link lost | **PASS** | <ul><li>Mock SIGKILL: banner in 4 ms (Screen) and 5 ms (X-ray). The criterion is 3.5 s or less.</li><li>Clears 317–321 ms after respawn. The criterion is 3 s or less.</li><li>At 12 s: GUARDIAN "—", RECEIPTS "—", `tt_super — no data`, `locd — no data`, "Chain: — link lost", "uptime — (link lost)", view dimmed, `getAnimations()` = [].</li><li>Live C chip: `LIVE · QNX · 13b47c4`.</li><li>Shots: `r2-outage-{driver,xray}-12s.png`, `-back.png`.</li></ul> |
| W2 Receipts lamp, three states | **PASS** (code + mock) | <ul><li>`liveVerify` is forced to `null` while the link is lost (`App.tsx:780,820`). The lamp read "—" in the outage, and "Verified" only after a result.</li><li>I didn't repeat the route-abort run; I accept the implementer's 0 × "Verified" after reading the code.</li></ul> |
| W3 HELD closes | **PASS** | <ul><li>held → `kill_guardian`: ticket #10 reads "EXPIRED · SIGNED ON RESTART · #11" within 0.9 s, with no HELD chip left.</li><li>Notice: "The guardian restarted, so the held request was signed as expired." It sits under the headline with no overlap (screenshot).</li></ul> |
| W4 No clipped numbers | **PASS** | <ul><li>My probe: 0 leaf elements containing digits with `scrollWidth > clientWidth` on live C at 1920 Screen, 1920 X-ray and 1440 X-ray, and on the mock in 7 states.</li><li>F1 reads "#43–#2245" in full.</li></ul> |
| W5 Source-aware footer and claims | **PASS** | <ul><li>Live footer: "Counts, receipts and timings come from QNX…".</li><li>"illustrative" appears only on mock data.</li><li>grep of `src` and `mock/d7.ts`: no "parked", no "or phone", no "emergency services", no "(A/B only)", no 🛡 (only a comment mentions it).</li><li>"Emergency SOS (simulated)" is shown.</li></ul> |
| W6 Truthful records | **PASS** | After `discover_demo`, Screen records are live rows only (21:31 Insurer / Carmaker app), the synthetic week is labelled "synthetic week (simulated)", and the X-ray contains no `syn@`. |
| W7 One count and one vocabulary | **PASS** | Discovery: lamp "2 flagged" = badge "2 DEVICES FLAGGED". Live C: the same. "Ready" is used in both views. |
| W8 Fit 1920×1080; 1440 reachable | **PASS** | <ul><li>`scrollHeight == 1080` in sharing, unfollow, held, restart, crash and crash-reload (X-ray), crash (Screen), and live C in both views.</li><li>1440×900 X-ray: `scrollHeight` 900. The approved AI sentence and crashd are reached by vertical scroll inside `.ll-xray-center` (652/534), with no horizontal scroll.</li><li>INJECT is visible. A full fit at 1440 is still SHOULD.</li></ul> |
| W9 Alert decay and priority | **PASS** | At the crash beat the red-bordered regions are the sos client card, the crashd chip and the SOS card. That is the SOS chain, as the ruling defines it. A held request owns the headline. |
| W10 Night-safe states | **PASS** | No white segment (live shot). `:active` appears 2 times in `lampline.css`. Amber is outlined in Sharing and filled on flagged items. |
| W11 Motion within the rule | **PASS** | <ul><li>42 transitions start on `unfollow_on`, all on changed elements (`ll-lamp-*`, `ll-tile`, `ll-mode-seg`).</li><li>1.5 s later: 0 running.</li><li>The only animation still running on the X-ray is the existing per-disclosure `ll-packet-move` (iterations 1), and it is event-bound.</li><li>No count-ups.</li></ul> |
| W12 Confirm acknowledgement | **PASS** | Mock confirm (uid 205) → "Confirmed by the in-car control. Sharing resumed." 4 ms after the POST returned. |
| W13 OFL | **PASS** | `public/fonts/OFL-Barlow.txt` and `OFL-JetBrainsMono.txt` exist and ship in `dist/fonts/`. |

**No FAILs.**

## 3. My round-1 MUST items

| Item | Status |
|---|---|
| ARCH-01 link lost | **Fixed.** Exceeds the criterion: 5 ms against 3.5 s. |
| ARCH-02 Receipts lamp | **Fixed.** |
| ARCH-03 HELD close-out | **Fixed.** Mode requests and cancel both close. A held OBD unblock dropped by a restart reads "CLOSED · NOT CONFIRMED", which is honest because locd signs no outcome. |
| ARCH-04 restart cause, notice position | **Fixed.** The cause is inferred until Q-DQ adds it. |
| ARCH-05 no clipping | **Fixed.** |
| ARCH-06 footer | **Fixed.** |
| ARCH-07 phone wording | **Fixed.** The footer now reads "the car's centre display (simulated in a browser)". |

SHOULD and COULD items:
- ARCH-08 was rejected by the Captain.
- ARCH-12 (dead code) is **done**.
- ARCH-09 ("pid gps"), ARCH-10 (`tt_super` priority and death pulse), ARCH-11 (SOS µs on reload; blocked on Q-DQ) and ARCH-13 are **not done**.

## 4. New defects or regressions

- **NEW-1 (MUST, S): a failed control is silent.**
  - What I did: routed `/api/control` to return 500 on the mock and clicked **Kill guardian**.
  - What happened: no new text appeared, only the live counters moved (`r2-mock-xray-control-500.png`).
  - Cause: `handleControl` sets `apiError` (`App.tsx:663`), but `apiError` renders only in the loading shell (`App.tsx:742`).
  - During LINK LOST, INJECT, mode and Verify stay enabled, so a click does nothing visible.
  - This predates DQ-1. It is now the one remaining silent-failure path, and on QNX `tt_httpd` turns EBUSY and similar errors into a 500.
  - **Accept:**
    - a 500 on any control shows the 4 s notice "Couldn't reach QNX: <action> not applied. Nothing changed." within 500 ms;
    - while `linkLost`, every POST control has `disabled` or `aria-disabled`.
- **NEW-2 (SHOULD, S): implausible simulator counters, unlabelled on the Screen.**
  - Live C shows "1981 trips over 881 days · not one of your devices" on the Screen, with "simulated" only in the footer. The target has been up 42 h.
  - A judge who pauses the video will question it.
  - **Fix:** the web adds "(simulated)" to the BLE and OBD finding sub-lines; QNX slows the days clock (AUD-12; this is outside Q-DQ's scope, so it needs a Captain call).
- **NEW-3 (COULD, S): the chip carries the web bundle's hash.**
  - `LIVE · QNX · 13b47c4` is the web bundle's hash, which a QNX engineer could read as a QNX build. The tooltip says "dashboard build".
  - **Fix:** `LIVE · QNX · web 13b47c4`.
- **Checked and not a regression:** event-to-DOM p95 went from 0.4 to 1.0 ms. The new transitions add style work; it is within my 1 ms budget and well below one frame.

## 5. Remaining gap to EXCEPTIONAL (at most 5 items, all fit before Dec 11)

1. **NEW-1: visible control failures and disabled controls while the link is lost.** S, web.
   - **Accept:** as stated in NEW-1.
2. **Make the supervisor legible to a QNX engineer in 10 seconds (ARCH-09 and ARCH-10).** S, web.
   - The `tt_super` box reads "FIFO 30 · death pulse → respawn". This is code-true: `tt_super.c:711`, `TT_SUP_PRIO`.
   - Change "pid gps" to "OBD PID gps".
   - Add one legend line: "priorities: configured (telltale.h), checked by locd at start".
   - **Accept:** no "pid <word>" string remains. Every FIFO figure is covered by the legend.
3. **SOS µs survives a reload (ARCH-11 plus Q-DQ).** S on the web once Q-DQ lands.
   - Read `state.last_crash` and the `cause` on expired events, and remove the timing heuristic.
   - Until Q-DQ lands, the card shows "µs timing: shown live at the crash pulse" instead of nothing.
   - **Accept:** after a reload with SOS released, a µs value tagged "(emulated)" is visible.
4. **Use the Screen's dead band and the empty X-ray right rail for real events (UIUX-10, ARCH-13).** M, web.
   - Add a last-60 s strip built only from SSE events and receipts. Examples: "21:29:50 #11 guardian · mode-expired", "kill → respawn 14 ms".
   - **Accept:**
     - the empty band is 96 px or less in Sharing and Unfollow at 1920×1080;
     - every row cites an event or receipt seq;
     - `scrollHeight` stays at 1080.
5. **NEW-2 labels, plus the glance-tier copy (HMI-06).** S, web.
   - Add "(simulated)" on the BLE and OBD findings.
   - Shorten the Screen headline to 30 characters or fewer (today "Your location goes to 2 places outside the car" is 46).
   - **Accept:** the letters-and-digits count is 30 or fewer, and every simulator-sourced count on the Screen carries "simulated" in its own line.

**Protect:**
- link-lost in under 100 ms, with every claim voided;
- the restart close-out text;
- 0 running animations at idle;
- 40 KB gzip;
- GET-only behaviour on live.

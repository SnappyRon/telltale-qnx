# DQ-2 round 2: Automotive HMI and QNX cockpit UX review

- **Reviewer:** tt-hmi-expert-claude (role key `hmi`)
- **Date:** Dec 7, 2026
- **Build under review:** `tt/web` @ 13b47c4. The worktree `dist/` reads `13b47c4` in the live chip and was built 21:25.
- **My own mock:** from the worktree on :8184, which I started, stopped once by PID for W1, restarted, and stopped at the end.
- **Live target C (:9092):** GET only. Playwright served the **new** `dist/index.html` at C's origin, so every `/api` call and SSE stream was a real GET to C. Non-GET requests were aborted; the count was 0.
- **Screenshots:** `docs/reviews/dashboard-quality/shots/hmi/r2/`, named `<state>-<screen|xray>-<c1080|c720|lap|phone>.png`, plus `w1-*`, `w2-*`, `w3-*` and `liveC-newbundle-*`.
- **Claims tested:** I treated `DQ_RESULTS.md` as claims and re-measured every W item myself (method below).

## 1. Verdict: **STRONG** (up from ADEQUATE)

The changes moved the right things:
- The Screen now behaves like a cockpit when its signal source dies. It greys out, dashes the lamps and voids every "verified" claim within 57 ms. That is genuine signal-validity handling, which round 1 lacked entirely.
- The white glare segment is gone. Selected states now use a quiet tint plus a meaning-coloured border.
- Amber is now graded: outline means exposure, fill means something to check.
- Press feedback exists.
- State changes have a one-shot motion grammar that switches fully off under reduced motion.
- Alerts decay, and held requests close out.
- Every storyboard state fits 1920×1080 in both views.

It is not EXCEPTIONAL. The Screen is still built at desktop density for a 16:9 page:
- 1920×720 still scrolls (916–921 px tall).
- About 180 px of dead band remains under the mode control at 1080.
- The glance-tier headline is still 46 characters.
- The 1440 X-ray now hides key content inside unmarked inner scroll regions (§4, N1).

These are ruled SHOULD items. Within the Captain's MUST scope, this is good professional work.

## 2. Scores (round-1 score → round 2)

| # | Area | R2 | Δ | Evidence |
|---|---|---|---|---|
| 1 | Visual sophistication | **8** | +1 | The glare slab is gone: the selected segment's luminance is 0.015 (`unfollow-screen-c1080.png`). The link-lost greyscale treatment is calm and deliberate (`w1-linklost-screen.png`). Still a dead band below the mode control. |
| 2 | Authenticity versus modern cockpits | **6** | +1 | Cockpit behaviours added: signal-invalid greying, graded amber, press states. Still a desktop-density web layout, 6 always-labelled lamps, and no layout for a short centre display. |
| 3 | Layout, typography, hierarchy | **7** | +1 | 1920×1080 fits in 26 of 26 captures I took (`scrollHeight` 1080, `scrollWidth` 1920). But 1920×720 is 916/921, the retry chip is still 12 px, and the 46 px headline runs to 46 characters. |
| 4 | Telemetry presentation | **8** | +1 | Live C: `served 76.2k`, F1 `598 receipts · 2 nights · #43–#2245` in full, 0 clipped digit elements (`liveC-newbundle-xray-c1080.png`). HELD tickets close to `EXPIRED · SIGNED ON RESTART · #8`. |
| 5 | Motion, micro-interactions | **7** | +2 | `unfollow_on` started 43 one-shot animations, max 240 ms, 0 infinite, 0 running 1.2 s later. Reduced motion: 0. Press gives `matrix(0.98…)` 30 ms after mousedown. |
| 6 | Warnings, alerts, status | **7** | +2 | Link-lost, a tri-state Receipts lamp, decayed EACCES ("Earlier: … at 21:28:09"), the held request owns the headline, and a commit notice. The Screen still lights 4 lamp colours plus 3 coloured rail cards in SOS (`sos-screen-c1080.png`). |
| 7 | Cognitive load, glanceability, a11y | **6** | +1 | One tracker count (lamp 2 = badge "2 DEVICES FLAGGED"), one vocabulary. The finding card still holds about 250 characters and the headline 46. The phone Screen still overflows (`scrollWidth` 544/390), but it is no longer claimed. |
| 8 | QNX integration, performance, responsiveness | **7** | +1 | `LIVE · QNX · 13b47c4` on C, link-lost in 57 ms, font retry on a flaky QEMU network, 40.5 KB gzip. Marked down for the 1440 inner-scroll clipping (N1) and the phone. |
| 9 | Consistency, detail, feasibility | **7** | +1 | Wording is clean on live (no "illustrative", "parked", "emergency services", "1 nights" or "or phone"). Still a stale "Chain verified · 4 entries" next to head #24 (`pending-xray-c1080.png`). |
| 10 | Innovation, demo impact | **8** | 0 | The kill → greyed "LINK LOST" → recover sequence is a new self-healing beat. The core concept is unchanged and still strong. |

**Mean 7.1** (round 1: 6.0).

## 3. W1–W13 against their acceptance criteria (my own measurements)

| W | Result | My evidence |
|---|---|---|
| W1 freshness chip and link-lost | **PASS** | I SIGKILLed my own mock (pid 49500): the banner appeared in **57 ms** and cleared **365 ms** after the first 200 from the restarted mock. While lost, 0 hits for Running, Verified, Signed log verified, Chain verified, intact or respawned in either view. Guardian and Receipts read "—". Live C chip: `LIVE · QNX · 13b47c4`. Shots: `w1-linklost-{screen,xray}.png`, `w1-back-xray.png`. |
| W2 three-state Receipts lamp | **PASS** | With `/api/ledger/verify` aborted, the lamp values sampled over 6 s were only `Checking…` → `Unknown`, never "Verified" (`w2-verify-blocked.png`). |
| W3 HELD chips close | **PASS** | Sequence `unfollow_on` → `unfollow_off` → `kill_guardian`: the ticket reads `EXPIRED · SIGNED ON RESTART · #8`, 0 "HELD · NEEDS" chips remain, and the notice "The guardian restarted, so the held request was signed as expired…" does not intersect the headline (`w3-restart-expired-xray.png`). |
| W4 no clipped or wrapped numbers | **PASS** | Live C, new bundle, 1920: 0 leaf elements with a digit and `scrollWidth > clientWidth`. F1 `#43–#2245` is in full, and number pairs break only between pairs ("served 8 · refused 6"). |
| W5 source-aware footer and claims | **PASS** | Live: "Counts, receipts and timings come from QNX…", with none of: illustrative, or phone, parked, emergency services, (A/B only). The toggle and footer say "the car's centre display (simulated in a browser)". The shield is an SVG; no emoji. |
| W6 truthful records | **PASS** | Discovery: 3 live rows plus "— · Synthetic week · 47 simulated overnight records, labelled", which has no clock (`tagfinding-screen-c1080.png`). No `syn@` visible. |
| W7 one count, one vocabulary | **PASS** | Discovery: lamp "2 flagged" = badge "2 DEVICES FLAGGED". SOS shows "Ready" everywhere when not released. Live C: lamp 2 = badge 2. |
| W8 fit 1920×1080; 1440 reachable | **PASS (letter)** / see N1 | 1080: `scrollHeight` 1080 and `scrollWidth` 1920 in all 26 of my Screen and X-ray captures across 13 states. 1440: no page scroll, and Verify, Tamper and INJECT are on screen. But the approved AI sentence sits **inside a clipped inner scroller** in the post-crash state (my probe: top 713 / viewport 900, `clippedByScroller: true`). It is reachable, as ruled, but not visible. |
| W9 alert decay and priority | **PASS** | Crash beat X-ray: red comes only from the SOS card and its chain (crashd chip → verdict → lane → sos client). EACCES decays to a neutral "Earlier: uid 200 confirm refused (EACCES) at 21:28:09" (`sos-xray-c1080.png`). In the held state the headline is "Resume sharing is held at the gate until the car confirms." (`pending-xray-c1080.png`). |
| W10 night-safe states | **PASS** | 0 opaque elements with luminance > 0.5 over 4 000 px² or more. My first probe flagged 4–7, but all were translucent tints (alpha ≤ 0.1), which is a probe artefact, re-checked. Clean Sharing: 1 amber fill, the 4 px precision meter (protected). Discovery: the Trackers lamp plus 3 finding icons. Location Out is outlined. `:active` gives `scale(0.98)` at 30 ms. |
| W11 motion within the rule | **PASS** | The lamp glyph now transitions background, border and colour over 220 ms (`lampline.css`, `.ll-lamp-glyph`). On `unfollow_on`: 43 animations, ≤ 240 ms, 0 infinite, 0 running at +1.2 s. Under `reducedMotion: reduce`: 0. Idle after the storyboard: `[]`. |
| W12 confirm acknowledgement | **PASS** | 0.5 s after the uid-205 mock confirm, the hero line reads "Confirmed by the in-car control. Sharing resumed." It is calm and in-flow, not a toast (`confirmed-screen-c1080-t0.5.png`). |
| W13 OFL text | **PASS** | `public/fonts/OFL-Barlow.txt` and `OFL-JetBrainsMono.txt` exist. Copyright lines need the confirmation the implementer noted (unverified by me). |

**FAILs: none against the written criteria.**

## 4. My round-1 MUST items

| Item | Status |
|---|---|
| HMI-01 phone | **Claim fixed; layout not done.** "or phone" is gone everywhere. The 390 Screen still overflows (`scrollWidth` 544, overlapping tiles, `sharing-screen-phone.png`). Now SHOULD per the ruling. |
| HMI-02 1920×720 Screen | **Not fixed** (916 px in Sharing and tagfinding, 921 px in Unfollow; mode control below the fold, `tagfinding-screen-c720.png`). Downgraded to SHOULD by the Captain. |
| HMI-03 amber filled versus outline | **Fixed** (W10 evidence). |
| HMI-04 de-glare + `:active` | **Fixed** (luminance 0.015; press 0.98 at 30 ms). |
| HMI-05 X-ray at 1440×900 | **Partly fixed.** No page scroll and the controls are visible, but see N1. |

## 5. New defects or regressions introduced

- **N1 (regression in kind, SHOULD, M): the 1440 X-ray hides content in unmarked inner scrollers.**
  - Round 1 scrolled the page, which is discoverable.
  - Now the centre and right columns scroll inside themselves, with no visible scrollbar on overlay-scrollbar systems and no fade affordance.
  - In `guardian-xray-lap.png`:
    - the locd box is cut mid-verdict;
    - `crashd · FIFO 40` and "MsgSendPulse · prio 40" (the key QNX mechanism) are out of sight;
    - the SOS row in the right column is sliced at the bottom edge.
  - The approved AI sentence is clipped in the post-crash state (W8 row).
  - A judge on a 1440 laptop would not know any of this exists.
- **N2 (minor): the X-ray at phone width now clips silently.**
  - `scrollWidth` 390, but the top bar overlaps and the content is truncated, with no "best viewed at 1280 px or wider" panel (`sos-xray-phone.png`).
  - It is not claimed, so this is not a rules issue.
- **Not new, still visible on camera:**
  - The "Chain verified · N entries · intact" count is stale against the head seq: "4 entries" with #24 (pending), and "61 entries" with #119 (crash). This is AUD-07, SHOULD.
  - The X-ray crash state leaves a ≈110 px empty band between the schematic and the AI referee (`w3-restart-expired-xray.png`, y≈680–790).

## 6. Remaining gap to EXCEPTIONAL (at most 5, fit before the Dec 11 freeze)

1. **Short-height Screen at 1920×720 (M).**
   - Tiles down to about 150 px, records to 2 rows, and the mode control inside the viewport.
   - This also removes the 180 px dead band at 1080 by redistributing space.
   - **Accept:** `scrollHeight ≤ 720` in the sharing, unfollow, pending, tagfinding and sos states.
2. **No hidden inner scroll at 1440 (M).**
   - Condense the 1440 X-ray: 3 receipt tickets, the referee as one row, the right rail's SOS row merged into its card. crashd + MsgSendPulse and the AI sentence must be fully visible without scrolling.
   - Otherwise, add a visible bottom fade with "more ↓" on any scroller.
   - **Accept:** at 1440×900, 0 scroll containers with `scrollHeight > clientHeight` in the 12 storyboard states, or every one carries a visible affordance.
3. **Glance-tier copy of 30 characters or fewer (S; HMI-06 / ruling 1).**
   - The headline "Your location goes to 2 places outside the car" (46 characters) becomes something like "Location goes to 2 places" (25).
   - The finding card shows titles only, with detail behind "Show evidence"; the safety advice moves into the Block dialog.
   - **Accept:** every hero and alert title is ≤ 30 letters or digits, and the finding card shows ≤ 140 characters before it is expanded.
4. **Fresh chain count (S; AUD-07).**
   - Re-verify on each ledger change (debounced to 2 s), or label it "checked hh:mm:ss".
   - **Accept:** during 60 s in Unfollow, the verified entry count is at least the head seq minus 2.
5. **Quiet-dark lamps (S; my round-1 HMI-07).**
   - Unlit lamps show glyph plus title only. Value words such as "Ready", "Running" and "Verified" appear only when a lamp is lit or link-lost, and the aria-label keeps the full state.
   - **Accept:** in clean Sharing at 1920, ≤ 8 visible top-bar text tokens instead of 12.
   - This removes the biggest remaining "web status bar" tell.

**What must not change, beyond round 1:**
- the link-lost greyscale with dashed lamps and voided claims;
- the outline/fill amber grammar;
- the event-bound one-shot motion with reduced motion → 0;
- the in-flow commit and expiry notices on the hero's second line.

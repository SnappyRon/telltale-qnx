# DQ-1 round 1: Automotive HMI and QNX cockpit UX review

- **Reviewer:** tt-hmi-expert-claude (Principal Automotive HMI and QNX Cockpit UX Expert), role key `hmi`
- **Date:** Dec 6, 2026
- **Build inspected:** `main` @ 8715134, `telltale/web/dist` built 02:46 (after the last web commit, 3d9e5af)
- **Instances:**
  - own mock on :8184 (stopped after the review);
  - live target C on :9092, GET only (Playwright aborted every non-GET request; 0 were attempted).
- **Screenshots:** `docs/reviews/dashboard-quality/shots/hmi/`, named `<state>-<screen|xray>-<size>.png`.
  - **Sizes:** `c1080` = 1920×1080, `c720` = 1920×720 (full page), `lap` = 1440×900, `phone` = 390×844 (full page).
  - **States:** sharing, unfollow, pending, refused200, confirmed, tagfinding, refusals, portblock, guardian, sos, tamper.
  - **Live target C:** `liveC-*`.
- **Not read:** the other reviewers' reports (per the brief).

---

## 1. Verdict: **ADEQUATE**

At 1920×1080 the Screen looks better than most hackathon dashboards.
- It uses a disciplined night-graphite palette, and colour is kept for meaning.
- It borrows from instrument clusters: a lamp row, condensed caps labels and big state words.
- The proof numeral reads in a glance, and nothing animates while idle.

Judged against a production cockpit, though, it reads as a **well-made dark web dashboard with automotive styling, not an automotive HMI**. The tells:
- It is built at desktop density. Body text is 14 px, about 7 arcminutes on a real 12.3-inch centre display (§3, W-6).
- There are paragraphs of text in the driver view.
- The selected segment is a white, iOS-style fill, and nothing responds when pressed.
- The lamps stay permanently labelled, with no quiet-dark behaviour.
- The same amber marks both the normal Sharing state and a stalking threat.
- No layout survives a real centre-display aspect ratio or a phone. At 1920×720 the main control is below the fold. At 390 px the page overflows by 170 px and the text overlaps, yet the footer says "the driver's display or phone".

The **QNX X-ray is the strongest asset**. It is a credible, honest mechanism schematic that would stand out at a review. That is why the verdict is ADEQUATE and not WEAK.

## 2. Scores (7 = good professional work; 9+ = stands out at an OEM design review)

| # | Area | Score | Evidence |
|---|---|---|---|
| 1 | Visual sophistication | **7** | Tokenised palette (`lampline.css:44-66`), a consistent 5-font set and calm surfaces. Let down by the white active segment (`lampline.css:773-776`) and about 180 px of dead band under the mode control (`unfollow-screen-c1080.png`, y≈860-1030). |
| 2 | Authenticity versus modern cockpits | **5** | It has cluster vocabulary (lamps, condensed caps, state words) but web-app structure: eyebrow labels on every block, a table-style "Recent records" list, a footer of legal text, hover states and a keyboard-shortcut chip "X" on the in-car screen. |
| 3 | Layout, typography, hierarchy, instrument design | **6** | The hero, the tile words and the 96 px proof "0" give good hierarchy at 1080. But 41 text nodes are under 15 px on the Screen (probe), and at 1920×720 the page is 921 px tall, so the mode control sits at y 763-855, off screen (`unfollow-screen-c720.png`). |
| 4 | Telemetry presentation and data visualisation | **7** | The X-ray verdict stack, the pattern-coded lanes (solid exact, dotted speed, dashed none), the ×n refusal ticks and the 4-step restart card are excellent (`guardian-xray-c1080.png`). The Screen's records are a plain table, and there is no trend or time view of refusals. |
| 5 | Motion, transitions, micro-interactions | **5** | Restraint is right: everything runs once, nothing is `infinite`, and reduced motion is respected (`lampline.css:1503`). But there are **0 `:active` rules** in `lampline.css`, the lamp "ignite" animates only transform/opacity (`:160`), and a new finding appears with no attention cue. |
| 6 | Warnings, alerts, system status | **5** | Safety (red SOS) is clearly separate from privacy (amber), which is good. But amber is overloaded: 4 filled-amber items compete in `tagfinding-screen-c1080.png`. There is no arbitration: the SOS state lights 4 lamp colours at once (`sos-screen-c1080.png`). A stale "uid 200 · EACCES" chip survives a guardian restart (`guardian-xray-c1080.png`). |
| 7 | Cognitive load, glanceability, readability, accessibility | **5** | The finding card holds about 300 characters, against NHTSA's 30-character guideline. The headline "Your location goes to 2 places outside the car" is 46 characters. On the plus side: 44 px+ targets, never colour alone (pattern and words), and `role=status`. The phone view is unusable. |
| 8 | QNX integration, rendering performance, responsiveness | **6** | Live C renders the same UI from real `/api/state` and SSE. The page is 34.9 KB gzip (`curl \| gzip`) and DOM-ready in 84 ms. With SSE running, idle X-ray churn was 250 mutations in 5 s, and the only animations were 3 one-shot ones (no `infinite` loops). Responsiveness fails: phone `scrollWidth` 560/390 (Screen) and 804/390 (X-ray), the X-ray needs 988 px at 1440×900, and there is no breakpoint below 1280 (`lampline.css` media queries stop at 1320). |
| 9 | Consistency, detail, feasibility | **6** | Strong spec-to-build traceability (DESIGN-SPEC §6 binding table). Detail slips: "Review and block…" still shows after the device is blocked (`portblock-screen-c1080.png`). Live C shows the lowercase sentence start "this car's location…" and "1 nights", and truncates "#43-#54" (`liveC-*`). |
| 10 | Innovation, differentiation, demo impact | **8** | The Screen/X-ray pairing of one moment, signed proof-of-absence, the in-car confirm (uid 205) and the AI-wording referee are genuinely new for cockpit HMI. The video beat Unfollow → X → X-ray lands. |

**Mean 6.0.**

## 3. Weaknesses (evidence)

**W-1. The phone layout is broken, but it is claimed.**
- At 390×844 the Screen's `scrollWidth` is 560 and the X-ray's is 804.
- The headline wraps one word per line, the tiles overlap and the mode segments stack on top of each other (`unfollow-screen-phone.png`, `pending-screen-phone.png`).
- The smallest breakpoint is `max-width: 1320px` (`lampline.css:1425`, `:2639`, `:3253`).
- Meanwhile the footer (`App.tsx:740`) and the toggle's aria-label (`TopBar.tsx:169`) say "the driver's display or phone".
- This breaks the CLAUDE.md rule "Don't claim features that don't work".

**W-2. The design doesn't fit a 1920×720 centre display.**
- Most current wide centre and pillar-to-pillar panels are far wider than 16:9.
- At 1920×720 the Screen's `scrollHeight` is 921 (Unfollow) and 876 (Pending); the X-ray's is 949-1039.
- The primary control (the mode segments) is not visible without scrolling (`unfollow-screen-c720.png`).
- Production HMIs never put a primary function behind a scroll.

**W-3. Amber means two opposite things.**
- Amber lights "Location out · 2 off-car" and the Carmaker tile in plain **Sharing** (`sharing-screen-c1080.png`), the user's chosen normal state.
- The same filled amber then marks "Signs your car may be tracked".
- In `tagfinding-screen-c1080.png` there are 4 filled-amber items (2 lamps, the tile icon and the alert icons), so the threat card does not out-rank the routine exposure.
- ISO 2575 uses yellow/amber for *caution*, and green for a normal operating condition (sources §7).
- The result is alarm fatigue: amber is always lit, so it stops meaning "check this".

**W-4. There is no alert arbitration.**
- In `sos-screen-c1080.png` the top bar shows green, amber, red and cyan lamps at the same time.
- The right rail has three bordered cards (red SOS, green proof, device check).
- The tile row adds a red tile.
- There is no defined priority order, and no single "master" slot that the highest-priority state owns.

**W-5. The text density is reading-grade, not glance-grade.**
- The tracker card holds about 300 characters across 3 findings plus safety advice (`tagfinding-screen-c1080.png`).
- Headlines run to 46 characters.
- The NHTSA visual-manual guidelines treat reading more than 30 characters of text unrelated to driving as a per-se lockout while moving.
- Telltale isn't regulated as a driving task, but judges with an automotive background will notice.

**W-6. Type is sized for a desk, not by viewing angle.** This is a worked calculation, assuming:
- a 12.3-inch 1920×720 panel (292 mm wide, 0.152 mm/px);
- a 750 mm eye distance (1′ ≈ 0.218 mm);
- a Barlow cap height of about 0.70 em.

Results:
- **14 px body:** about 6.8′.
- **28 px tile word:** about 13.7′.
- **46 px headline:** about 22.5′.

The commonly cited ISO 15008 minimum is about 20′ (unverified: the standard is paywalled; §7). Only the headline and the proof numeral clear it.

**W-7. The active segment is a glare source.**
- `.ll-mode-seg.is-active { background: #EDF1F4 }` (`lampline.css:773`) fills about 393×84 px, the brightest area on the Screen, inside a #0B0E11 night cabin.
- Night-mode HMIs avoid large near-white fills.
- The code already has a better pattern, `is-active-quiet` (`:778`), but uses it only after SOS.

**W-8. Nothing responds to a press.**
- There are no `:active` rules in `lampline.css`.
- On touch, the only feedback is the eventual state change, which goes through SSE and can lag on QNX under load.

**W-9. The lamps never go quiet.**
- All 6 lamps always show a title and a value, such as "SOS Armed", "Guardian Running" and "Receipts Verified" (12 text tokens in the top bar in Sharing).
- Cluster practice is quiet-dark: lamps say nothing when all is normal, so a lit lamp is news.

**W-10. Stale or contradictory detail:**
- The `confirmRefusal` chip lives for 60 s regardless of a `guardian_restart` (`XrayView.tsx:552`, `guardian-xray-c1080.png`).
- "Review and block…" still shows after "Port device blocked" (`DriverView.tsx:881`).
- Live C shows "this car's location went…" with a lowercase start and "on 1 night" / "1 nights" (`liveC-screen-c1080.png`, `liveC-xray-c1080.png`). This wording comes from the QNX-side rule text and is a **separate QNX item**.
- The F1 line is clipped ("#43-#54…").
- "Carmaker cloud served 8116 · refused" wraps "0" onto its own line (`liveC-xray-c1080.png`).

**W-11. The X-ray doesn't fit a judge's laptop.**
- At 1440×900 the X-ray needs 988-1037 px.
- Verify Chain, Tamper test and the whole INJECT bar are below the fold (`unfollow-xray-lap.png`).
- In that shot the AI-referee pipeline row did not render (only "Rejected · never shown" is visible), although it renders at 1920 in the same state.

**W-12. No difference noted between live C and main** apart from data scale (pid 5091345, 8 000+ counts) and the QNX-side wording in W-10.

## 4. Missed opportunities (what professional HMI teams do that we don't)

1. **Viewing-distance type tiers in arcminutes.** OEM teams set a "glance tier" (≥ about 20-24′) and a "parked/detail tier", then derive px from panel pitch and eye distance. We use fixed CSS px.
2. **Quiet-dark tell-tales.** Lamps are absent or dim when normal and light only on a change; the meaning lives in the lit state.
3. **Strict colour semantics plus a severity ladder.** Red is danger or emergency, amber is caution or act-on, green is "function active", and neutral white is information. One master-alert slot is owned by the highest-priority state, and lower states queue behind it. Mercedes' "zero layer" shows the same idea: one context-ranked top level, with the system choosing what surfaces (sources §7).
4. **Glance-budgeted copy.** Headlines and alert titles stay at 30 characters or fewer; detail sits behind one tap. Long reading text is gated by drive state (NHTSA per-se list; the AAM principle 4.1 cited in the same notice).
5. **Layouts built for the panel aspect.** 8:3 and ultra-wide panels get native layouts, not a 16:9 page that scrolls. BMW Panoramic Vision reserves a fixed strip in front of the driver for key information (sources §7).
6. **Physical-feel feedback.** A press state within 100 ms (inset or tint), separate from the system's confirmation, plus a distinct "accepted / held / refused" end state.
7. **Driver-side glance zone.** The most urgent information goes on the side nearest the driver (the right edge for the Sydney demo, which is right-hand drive). This is configurable per market.
8. **Event-driven attention cues.** A one-shot ignite (lamp scale or brightness pulse, ≤ 300 ms, once) only when severity rises. Today a new tracker finding appears with no transition at all.
9. **Proof as a visual time-line.** Telemetry HMIs show history as a strip, such as refusals per 30 s lease over the last N minutes, and not only as a counter. The data already exists (`E:refusal`, ledger rows).

## 5. Recommendations

Everything here is web-only unless it is marked QNX.

### MUST (before the video)

**HMI-01 · MUST · Effort M · Phone: make it true or stop claiming it.**
- Add a `max-width: 600px` Screen layout. One column, in this order: headline → master alert → mode control (3 stacked 64 px rows) → tiles 2×2 → proof → records (3 rows).
- If that can't land by Dec 11, remove "or phone" from `App.tsx:740` and `TopBar.tsx:169`.
- The X-ray may show a "Best viewed at ≥ 1280 px" panel on phones instead of overflowing.
- **Accept:**
  - at 390×844 the Screen's `document.documentElement.scrollWidth == 390` in the sharing, unfollow, pending, tagfinding and sos states;
  - 0 overlapping text boxes (a bounding-box intersection probe over text nodes);
  - the top of the mode control is at y ≤ 1.5 × viewport height.

**HMI-02 · MUST · Effort M · Fit the Screen to a 1920×720 centre display with no scroll.**
- Add a `max-height: 760px` rule:
  - tiles shrink from 226 px to about 150 px (the state word stays ≥ 28 px);
  - records drop to 2 rows;
  - the mode control moves into the right rail, or onto the same row as the records;
  - the hero sub-line is dropped.
- **Accept:** at 1920×720, `scrollHeight ≤ 720` in the unfollow, pending (with the mock strip hidden; it isn't part of the car), tagfinding and sos states, and the mode control's bounding box lies fully inside the viewport.

**HMI-03 · MUST · Effort S · Reserve filled amber for "something to check".**
- Exposure in Sharing becomes amber *outline and text only*: the lamp glyph is outlined, not filled, and the tile icon is outlined.
- Filled amber is kept for a flagged tracker or port device.
- This keeps the design spec's meaning (amber = location leaving) but adds a salience step.
- **Accept:**
  - in Sharing with no flagged devices, 0 elements have an amber `background-color` on the Screen;
  - in tagfinding, the alert card holds the only filled-amber glyphs below the top bar, apart from the Trackers lamp.

**HMI-04 · MUST · Effort S · Replace the white active segment with a night-safe selected state.**
- `.ll-mode-seg.is-active` becomes `surface-3` + a 2 px border in the mode's meaning colour (green for Unfollow and Discreet, `text-2` for Sharing) + the existing check.
- This reuses the `is-active-quiet` grammar for every state.
- Add `:active` press feedback: `transform: scale(0.98)` + `surface-2`, for at most 100 ms, with `prefers-reduced-motion` mapping it to a tint only.
- **Accept:**
  - no element on the Screen has a background with relative luminance > 0.5 and an area > 4 000 px²;
  - `grep -c ":active" lampline.css ≥ 1`;
  - `aria-pressed` is unchanged.

**HMI-05 · MUST · Effort M · Fit the X-ray to a 1440×900 judge laptop.**
- Collapse the AI-referee block to one row, cut receipt tickets from 4 to 3, and pin the INJECT bar as a 56 px sticky footer.
- Restore the referee pipeline row at 1440.
- **Accept:** at 1440×900 the X-ray's `scrollHeight ≤ 900` in the unfollow, refusals, guardian and sos states; Verify Chain, Tamper test and all INJECT buttons are inside the viewport; the referee pipeline row is visible.

### SHOULD

**HMI-06 · SHOULD · Effort S · Glance-budget the copy.**
- Screen headlines and alert titles must be 30 characters or fewer, not counting punctuation. Example: "Location goes to 2 places" (25 characters, against today's 46).
- Finding bodies are 1 line each, with detail behind "Show evidence".
- The safety-plan advice moves into the Block confirm dialog.
- Wording must go through the Captain (D8 vocabulary).
- **Accept:** an automated check counts letters and digits in `.ll-hero h1` and in every alert title, all ≤ 30; the finding card holds ≤ 140 characters without expanding.

**HMI-07 · SHOULD · Effort S · Quiet-dark lamps.**
- Unlit lamps show only a `lamp-off` glyph plus a short title.
- The value word ("Armed", "Running", "Verified") appears only when the lamp is lit or on hover/focus.
- Accessibility stays intact because each lamp keeps an aria-label with its full state.
- **Accept:** in Sharing at 1920, the visible top-bar text tokens drop from 12 to ≤ 8, and every lamp's `aria-label` still contains its state.

**HMI-08 · SHOULD · Effort M · Alert arbitration.**
- Define the priority order: SOS released (red) > live verify failure (red) > tracker or port finding (amber) > held request (cyan) > guardian restarted (cyan, 60 s) > protection on (green).
- Only the top item gets a coloured bordered card at the top of the right rail; the others render as neutral rows.
- **Accept:** in every captured state, ≤ 1 right-rail card has a coloured border, and in the sos state that card is the red SOS card.

**HMI-09 · SHOULD · Effort S · Fix stale or contradictory states.**
- Clear `confirmRefusal` on `guardian_restart`.
- Hide "Review and block…" when no device is flagged-unblocked, and show "Bluetooth tag · see how to check" instead.
- Fix the F1 truncation with ellipsis and a title attribute.
- Use tabular numerals so "refused 0" doesn't wrap.
- **QNX item, separate:** capitalise the sentence start and pluralise "1 night" in the `tt_detect` rule text.
- **Accept:** after `kill_guardian`, `[data-testid]` for the refusal chip is absent; `portblock` shows no "Review and block…"; and `liveC-xray-c1080` has no wrapped counters.

**HMI-10 · SHOULD · Effort S · One-shot attention cue on rising severity.**
- When the count of flagged devices or `sos_released` goes up, the lamp glyph plays `ll-ignite` once (220 ms, scale 1→1.12→1, plus a brightness step), and the alert card plays `ll-notice-in` once.
- **Accept:** `document.getAnimations()` shows those animations with `iterations == 1`; none play when idle; and under reduced motion there are 0.

### COULD (or post-hackathon)

**HMI-11 · COULD · Effort M · Car-scale display profile.**
- Add `?panel=12.3` (or a settings flag) that sets a CSS scale so glance-tier elements (hero, tile word, lamp value, mode label) reach at least 20′ at 750 mm. That means cap height ≥ 29 px on a 0.152 mm/px panel, so tile words come out at about 42 px.
- Detail-tier text is hidden behind "Details".
- **Accept:** a computed table in the spec, plus a probe showing each glance-tier element's cap height in px ≥ the value derived from 20′.

**HMI-12 · COULD · Effort M · Refusal time-strip on the proof card.**
- 20 bars, one per 30 s lease window, drawn from ledger rows (`guardian|refused|cloud:n`). Real data only, with no invented numbers.
- **Accept:** each bar's height equals its ledger `n`, and a tooltip cites the receipt seq.

**HMI-13 · COULD · Effort S · Driver-side mirroring option** (`?drive=rhd`) that puts the right rail nearest the driver. It is on the right by default today, which suits the Sydney demo.
- **Accept:** with the flag, the master-alert slot's centre-x is within the driver-side half.

## 6. What must not change

- **The colour-for-meaning discipline** and night-graphite tokens (`lampline.css:44-66`), with every colour paired with a word or pattern (lanes: solid, dotted, dashed).
- **The 96 px proof "0"** with "attempts refused" and "Signed log verified". It is the single best glance element in the product.
- **The Screen/X-ray split** with the pixel-identical top bar and the 240 ms body crossfade. The video beat depends on it.
- **The X-ray schematic's honest callouts:** FD revoked · EACCES, Reply-blocked · rcvid parked, MsgSendPulse · prio 40, uid via ConnectClientInfo, plus "(mock)/(emulated)" on timings and the MOCK DATA badge.
- **No `infinite` animations**, one-shot packets per SSE disclosure, and reduced motion mapped to 0 ms. This is correct automotive motion restraint.
- **Separate visual languages for safety and privacy:** the red SOS card with "Carmaker app still cut off" next to it.
- **The held-request grammar:** a dashed cyan segment, a static 15 s expiry text with no countdown, and D8 wording.
- **Touch targets ≥ 44 px** and real `<button>`s with `aria-pressed`.
- **The bundle:** 34.9 KB gzip, self-hosted fonts, no runtime CDN.

## 7. Sources (benchmarks and guidance)

- **NHTSA visual-manual driver distraction guidelines.**
  - **Read:** the proposed guidelines, 77 FR 11200 (Feb 24, 2012), https://www.govinfo.gov/content/pkg/FR-2012-02-24/html/2012-4017.htm. They state glances ≤ 2 s and ≤ 12 s cumulative eyes-off-road; the per-se lockouts "reading more than 30 characters of text (not counting punctuation marks)" and "displaying automatically scrolling text"; and Alliance (AAM) Principle 4.1.
  - **Not re-read:** the final guidelines, 78 FR 24817 (Apr 26, 2013), https://www.transportation.gov/regulations/federal-register-documents/2013-09883. **I did not re-read the final text; I believe it keeps these criteria.**
- **ISO 15008:2017 (in-vehicle display legibility).** Scope and the §4.5 character-dimension headings were verified at https://www.iso.org/standard/62784.html. **The arcminute figure (about 20′ minimum) is not verified:** the standard is paywalled, and 20′ is a commonly cited value that I could not confirm from a primary source.
- **ISO 2575 (tell-tale symbols and colours).** https://www.iso.org/standard/68409.html (2021). The colour meanings (red danger, yellow/amber caution, green normal operation, blue main beam) are verified from the 1976 and 1995 previews: https://cdn.standards.iteh.ai/samples/22722/7967727f756244fba303b6fa437f478b/ISO-2575-1995.pdf. **The exact 2021 colour clause is not verified.**
- **European Statement of Principles on HMI**, Commission Recommendation 2008/653/EC: https://eur-lex.europa.eu/eli/reco/2008/653/oj. Scope verified; individual principles not quoted.
- **Mercedes-Benz MBUX zero layer** (one context-ranked top level, no sub-menus): https://www.mercedes-benz.co.za/passengercars/technology/mbux-zero-layer.html.
- **BMW Panoramic iDrive / Panoramic Vision** (a fixed driver-zone strip at the base of the windscreen; coordinated displays to avoid duplication): https://www.press.bmwgroup.com/usa/article/detail/T0447356EN_US/new-bmw-panoramic-idrive-revolutionizes-vehicle-operation.
- **QNX-based cockpits (company-sourced).**
  - ARCFOX αT digital cockpit on the QNX Hypervisor: https://blogs.blackberry.com/en/2020/10/blackberry-qnx-to-power-arcfox-at-innovative-digital-cockpit.
  - Haval H6S cockpit controller on QNX Neutrino and Hypervisor (Nobo): https://blogs.blackberry.com/en/2021/08/nobo-technologies-selects-blackberry-for-advanced-digital-cockpit-controller.
  - **Not verified:** Volvo EX90 cockpit controllers on QNX (CES 2025), https://blogs.blackberry.com/en/2024/12/qnx-at-ces-2025-highlights. The page now redirects, and the claim is seen only in search summaries.
- **Audi, Porsche and Polestar** were considered but not cited; I verified no specific claim about them.

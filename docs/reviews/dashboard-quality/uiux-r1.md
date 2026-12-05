# DQ-1 · UI/UX review r1 (Principal UI/UX Designer, `uiux`)

- **Reviewer:** tt-uiux-design-claude, with fresh eyes. I judged what is on screen, not earlier rounds.
- **Date:** Dec 6, 2026.
- **Build inspected:**
  - `telltale/web/dist` (built 02:46, same as `src/` mtime), served by my own mock on **:8183** (`MOCK_AUTOPLAY=0`, driven by Playwright);
  - live **target C** (:9092), GET only: a Playwright route guard aborted any non-GET, and only same-origin GETs were made.
- **Evidence:**
  - 67 screenshots in `docs/reviews/dashboard-quality/shots/uiux/`;
  - a measurement pass on every capture: computed WCAG contrast of every visible text node against its composited background, font sizes, target sizes, clipped text, `document.getAnimations()`, scroll extents, and a keyboard Tab walk.
- **Interactions driven:**
  - every disclosure (Show evidence, X-ray insight rows);
  - the toggle and the `X` key;
  - Discreet and Unfollow;
  - Retry cloud;
  - Sharing request → mock wrong-uid confirm → mock in-car confirm;
  - a second request left to expire (sampled each second);
  - Tamper, Kill guardian, Crash;
  - Block → confirm → Unblock → held → mock confirm.

## 1. Verdict: **ADEQUATE** (5.7 / 10)

The concept is better than the craft:
- **The concept.** The Screen ↔ QNX X-ray "same moment, two depths" model, the lamp row and the X-ray schematic are original and genuinely explanatory. The AI referee with a struck-through rejected answer is a memorable demo beat. Contrast discipline is excellent: 0 failures across every capture at ≥ 13 px.
- **The craft.** It doesn't reach a premium cockpit bar yet:
  - **Motion.** State changes snap: 2 `transition` rules in 3,494 lines of CSS, and the specified lamp ignite is dead code.
  - **Fit.** The X-ray overflows the 1920×1080 video frame in 3 of its key states. The laptop sizes scroll by 185–353 px. The phone layout (which the footer itself claims) collapses into overlapping columns. A 1920×720 centre display pushes the mode control below the fold.
  - **Accuracy.** In the discovery state, the Driver "Recent records" list is flooded with synthetic-week rows stamped with today's clock.
  - **Moments.** In the X-ray, transient moments (rejection, tamper, refused uid 200) pile up in red long after their headline has timed out.
  - **Polish.** Copy and counts drift between surfaces (Armed / Ready, "2 flagged" vs "3 to check", "refused by your car" vs "by the guardian").

None of this needs new QNX features. It's 4 days of focused web polish.

## 2. Scores

| # | Area | Score | Evidence (one line) |
|---|---|---|---|
| 1 | Visual sophistication | **6** | A coherent graphite + lamp palette, but the active mode segment is an inverted 393×84 px `#EDF1F4` slab, the brightest object on a night screen (`lampline.css:773`), and the right rail leaves 446 px empty at 1920 (`D-unfollow-1920.png`) |
| 2 | Authenticity vs modern cockpits | **5** | Reads as a 16:9 web dashboard: no short-height centre-display layout (1920×720 docH 916, mode control off-screen: `D-sharing-1920x720.png`), a 1218 px-wide table for 3-word rows, no state-change motion |
| 3 | Layout, type, hierarchy, instruments | **6** | Clear 46/28/14 headline ladder and good tiles, but 23 distinct font sizes, 22 spacing values (incl. 5/7/9/11/13/15 px off-grid) and 13 radii in `lampline.css`; the records grid is `78px 260px 1fr` (`lampline.css:701`) |
| 4 | Telemetry and data-vis | **6** | The X-ray schematic is the strongest asset; but real magnitudes wrap ("served 8214 · refused⏎0", `LIVE-C-X-1920.png`), the F1 range clips to a misleading "#43-#54", and synthetic rows flood Recent records (`D-discovery-evidence-1920.png`) |
| 5 | Motion and micro-interactions | **4** | Mode change, lamp lighting and tile words all snap. Lamp `transition` covers only transform/opacity, which never change (`lampline.css:160` vs `:187`). Good: one-shot packets, 0 idle loops, 0 animations under reduced motion (measured) |
| 6 | Warnings, alerts, status | **6** | Lamps pair word + colour well; but at the crash moment the X-ray still shows a 48 s-old rejection, the tamper red ticket and a 33 s-old "uid 200 EACCES" chip (`X-crash-1920.png`); the tracker count reads 2 / 3 / 2 across lamp, badge and rail |
| 7 | Cognitive load, glanceability, a11y | **6** | 0 contrast failures, a 3 px focus ring, 44 px targets on desktop. But the pending state stacks 5 text lines for one idea (`D-pending-1920.png`), the footer is 12 px at 1280, the retry chip is 12 px, and phone targets are 30 px wide |
| 8 | QNX integration, perf, responsiveness | **6** | 36.5 KB gzip, self-hosted fonts, works on live C over GET + SSE; but 390×844 has horizontal scroll (docW 560/804), and the X-ray needs vertical scroll at 1440 (+185) and 1280 (+353) and at 1920 in the pending state (+100) |
| 9 | Consistency, detail, feasibility | **5** | Terminology drift (below), "1 nights" and a lowercase sentence start on live QNX, an orphan "s" wrapping in the X-ray footer at 1920, 76 raw colour literals outside `:root` |
| 10 | Innovation, differentiation, demo impact | **7** | Same-moment toggle, AI referee rejection, held request + mock in-car console, copy-tamper: distinctive and honest; held back by the lack of a "hero moment" transition on Unfollow |

## 3. Weaknesses (evidence)

### 3.1 Fit and responsiveness (measured `scrollHeight` / `scrollWidth`)

| Size | Driver | X-ray | Shot |
|---|---|---|---|
| 1920×1080 | fits in all states | **1180** pending, **1092** guardian and crash (the footer and fault row are cut off in the video frame) | `X-pending-1920-full.png`, `X-crash-1920.png` |
| 1920×720 (centre display) | 916; **the mode control is below the fold** | 949 | `D-sharing-1920x720.png` |
| 1440×900 | 900 / 911 (Unfollow) | 988–1085; receipts and fault injection below the fold | `X-unfollow-1440x900.png` |
| 1280×800 | 800 / 880 (Unfollow: the SOS line is cut) | 1056–1153 | `X-unfollow-1280x800.png` |
| 390×844 | **docW 560**, overlapping tiles and headline in a 2-word column, mode buttons 30 px wide | **docW 804** | `D-sharing-390x844-full.png` |

- **Root cause:** there is no breakpoint below 1320 px wide and no `max-height` query at all (`grep @media lampline.css`: widths 1799/1520/1320 only).
- **Honesty issue:** the footer (`App.tsx:736`) says "the driver's display **or phone**", but the phone layout is broken.

### 3.2 Data presentation

- **Synthetic rows posing as recent ones.** After discovery, all 4 Driver "Recent records" rows read "Carmaker app · Exact location · synthetic demo week" at 05:08 / 05:09 (`D-discovery-evidence-1920.png`, `D-unblock-held-1920.png`; phrasing at `DriverView.tsx:102`). It tells the driver the cloud got their exact location *now*, while the headline says it is parked-overnight history. The X-ray tickets show raw `syn@1796397600000:-33.86…` (`X-unfollow-1920.png`).
- **Counters not built for real magnitudes.**
  - On live C: "served 8214 · refused⏎0", "served⏎8326" (`LIVE-C-X-1920.png`).
  - F1 "254 receipts · 1 nights · #43-#54" is clipped. The real range is #43–#548, so the clip shows a wrong number, not an ellipsis.
  - "unknown-dongl" is clipped.
  - There is no `tabular-nums` anywhere (`grep -c tabular-nums` = 0), so the ticking counters jitter.
- **Uptime.** "uptime 141 m 50 s" (`XrayView.tsx:75-79`) should read "2 h 21 m"; at 1920 it wraps to an orphan "s" (`X-unfollow-1920.png`, bottom left).
- **Truncation in the AI referee band at 1920:** "no digits, only {F1.c…", "uid 290 · renders n…", "0 AI · 1…" (`.ll-ai-step-sub`, `lampline.css:2951`, `white-space: nowrap; text-overflow: ellipsis`).

### 3.3 Status and alerts

- **Moments pile up (X-ray).** The headline correctly times out (rejection 20 s, `XrayView.tsx:163-166`), but the body keeps every red artefact: the rejection box, the "#2 EDITED · MAC MISMATCH" ticket, the "Copy: edit caught" block and the "uid 200 · EACCES" chip. At the crash, 4 red or alert regions compete with the SOS card (`X-crash-1920.png`). Pending also ranks *below* an old rejection (`XrayView.tsx:168-186`), so the user's own live action loses the headline (`X-pending-1920-full.png`).
- **Count mismatch.** The top-bar lamp says "Trackers 2 flagged" (devices), the alert badge says "3 TO CHECK" (findings, `DriverView.tsx:683`), and the Unfollow rail says "2 devices to check" (`:841`). Same moment, three numbers.
- **Token misuse.** The protective "Block device" CTA is solid red (`ll-btn--danger`, `DriverView.tsx:815`), but the charter reserves red for an emergency or a real failure. The confirm copy "You can review it anytime" also undersells the held unblock that follows.
- **Two held patterns.** The mode request is a full-width cyan panel in the main column. The OBD unblock is a nested box inside the amber alert card, with a ~6 px glyph (`D-unblock-held-1920.png`). The same rule (D8, "same words for both") gets two different components.
- **No commit feedback.** Expiry gets a 4 s notice (measured 15.0 s → notice for 4 s ✓). A successful in-car confirm gets none: the panel just vanishes (`D-confirmed-1920.png`).

### 3.4 Visual craft

- **Glare.** The active segment is an inverted white slab (`lampline.css:773-776`, hard-coded `#0B0E11` / `#36414B` at `:775`, `:825`). On a night cockpit it is the highest-luminance area on screen, and it out-shouts the green proof card.
- **Dead space.** At 1920 Unfollow: left column ends at y=856, right rail at y=589, footer at y=1035. That leaves 179 px and 446 px of empty space. Tiles are 214 px tall, against a spec of 300 (M2 tightened them, but the space was never re-allocated).
- **Records table.** The time, actor and value columns span 1218 px, and the value starts 378 px right of the time, so the eye travels across empty space.
- **Scale chaos.** 23 font sizes (13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 26, 28, 31, 32, 36, 46, 64, 76, 96…), 22 spacing values, 13 radii (1–18 px plus 999), and 76 colour literals outside `:root`. There are no spacing, radius or type tokens.
- **Dead code shipped in `src/`:** `styles.css` (1,345 lines), `TelltaleControl`, `SosGuardianPanel`, `DetectionsPanel`, `ReceiptsLedger`, `XRayStage`, `OwnerPhoneMock` and `ProofCard` are not imported by `App`. Tree-shaking removes them from the bundle, but they confuse implementers.

### 3.5 Accessibility (measured)

- **Contrast:** 0 text nodes under 4.5:1 (or 3:1 for large text) across all captures. The only hits were frames mid-transition. ✓
- **Type floors:**
  - the retry chip is **12 px** (`lampline.css:2083`; floor 13);
  - the footer is **12 px** at ≤ 1320 (`:1498`; floor 14).
- **Targets:**
  - desktop is OK;
  - X-ray AI insight rows are **17 px tall** buttons (`button.ll-ai-text`, `:3294`);
  - Show evidence is 115×32 at 1440;
  - phone mode buttons are 30×102.
- **Live region:** `aria-live="polite"` sits on the hero (`DriverView.tsx:254`). It's fine today (headline only), but don't let it grow.
- **Keyboard:** Driver order is toggle → modes → Show evidence → Block (matches spec §7). The focus ring is 3 px cyan, except the X-ray insight rows, which get **2 px** (inconsistent).

### 3.6 Copy

| Issue | Where |
|---|---|
| "Armed" (lamp, X-ray) vs "Ready" (tile) vs "SOS ready" (rail) for one state | `TopBar.tsx:101`, `DriverView.tsx:394` |
| "attempts refused by your car" (Driver) vs "…by the guardian" (X-ray); "Signed log verified" vs "signed log verified" | `DriverView.tsx:659`, `XrayView.tsx:1035` |
| "Car console · Confirmed mode change" vs "in-car button" everywhere else | `DriverView.tsx:73` |
| "starts when you **tap** Unfollow" vs "Appears when you **turn on** Unfollow" | `DriverView.tsx:922/930` |
| "Signed privacy record" says nothing | `DriverView.tsx:114` |
| "1 nights", "1 days" (no singular) | `AiInsights.tsx:129`, `DriverView.tsx:706`, X-ray F2 |
| Live QNX rule text starts lowercase: "this car's location went…" | `LIVE-C-D-1920.png` (QNX-side template, flagged separately) |
| Patent numbers ("Prior art: US10531341B1…") in the **in-car Screen** footer | `App.tsx:736` |
| "City only, no sudden stop": "no sudden stop" is cryptic to a driver | Discreet sub-label |
| Pending: the subline, body, demo line, "Mock data: no QNX console is connected", chip and time line make 5 lines for one idea | `D-pending-1920.png` |
| "Evidence": "Signed records #25 to #71 in your car's log ✓ From signed records in your car's log." says the same thing twice | `D-discovery-evidence-1920.png` |
| Proof card "since #82" and "Since Unfollow at 05:08:24" duplicate each other | `X-unfollow-1920.png` |

## 4. Spec drift vs DESIGN-SPEC v0.3

| # | Spec | Build | Evidence |
|---|---|---|---|
| D1 | §2 Motion: lamp ignite 220 ms | lamps snap; the transition applies to properties that never change | `lampline.css:160`, `:187-197` |
| D2 | §5: hmi_button chip with an **L-shaped connector into locd** | the chip floats above the schematic with no connector | `X-pending-1920-full.png` |
| D3 | §4: 1280 X-ray "single-line process chips" | "uid⏎210", "sos FIFO⏎35" wrap | `X-unfollow-1280x800.png` |
| D4 | §4 / U4: laptop X-ray fits, with 4 tickets visible | +185 px (1440) and +353 px (1280) of scroll; tickets off-screen | `X-unfollow-1440x900.png` |
| D5 | §2 condensed-caps floor of 13 px | retry chip 12 px | `lampline.css:2083` |
| D6 | §2 body floor of 14 px | footer 12 px at ≤ 1320 | `lampline.css:1498` |
| D7 | §4: tiles 300/290/236, mode control 100/84/84 | tiles 214/196/204 (the 1280 tiles are *taller* than the 1440 ones), mode 84/76/76 | geometry probe |
| D8 | §6: records "phrased… never a MAC"; synthetic rows dated by `H.synthetic` | synthetic rows shown with the current clock | `DriverView.tsx:102` |
| D9 | §7: focus 3 px everywhere | the AI insight rows use 2 px | Tab walk |
| D10 | §2: all colours as tokens | 76 literals outside `:root`, incl. `#36414B` and `#0B0E11` in components | `lampline.css` |
| D11 | U8: a MOCK vs QNX source badge | MOCK shows; on live QNX the slot is **empty** (no positive "QNX" marker) | `LIVE-C-D-1920.png` |

## 5. Missed opportunities (what professional HMI teams do that we don't)

1. **Change highlighting against change blindness.** When a value changes (tile word, lamp, counter), pulse a 600 ms one-shot outline on that element only. It's a standard cluster technique, so a glance lands on what changed.
2. **One choreographed hero transition.** For Unfollow:
   - the lamp ignites (220 ms);
   - the carmaker tile crossfades Exact → Cut off, with the solid bar dissolving into the dash pattern (240 ms);
   - the proof card rises and its 0 settles (300 ms).
   That's ≤ 600 ms total, transform/opacity/colour only, played once. This is the video's money shot, and right now it's a hard cut.
3. **A real-telemetry time strip.** A 60 s horizontal event strip (disclosure dots per recipient and refusal ticks) built from SSE the client already receives. It would fill the dead right rail on Screen and make "every read is refused" visible as rhythm, not just a count. The X-ray burst window is only 10 s today.
4. **Restart timing as an instrument.** Show the guardian downtime (the `downtime_ms` / `last_restart_ms` already in state) as a bar on a fixed 0–100 ms scale with the "(emulated)" tag, next to the SOS µs bar. That pairs the two QNX timing proofs visually.
5. **A positive source marker.** A quiet "QNX 8.0 · live" chip when `source==="qnx"`. Judges comparing the video to the repo get an at-a-glance honesty marker in both directions.
6. **A short-height layout class.** Cockpit centre displays are wide and short (for example 1920×720). Use a `max-height: 760px` variant: hero on one line, tiles 160 px, records 2 rows, and the mode control pinned.
7. **Tabular numerals and magnitude-aware formatting** (8.2k, 2 h 21 m), so live values don't re-flow.

## 6. Recommendations

- **Priority:** MUST = before the video (by the Dec 11 freeze); SHOULD = if time allows; COULD = post-hackathon.
- **Effort:** S < ½ day, M ≈ 1 day, L > 1 day.
- **Acceptance criteria** are measurable with the Playwright pass used here (`scrollHeight`, `getAnimations()`, computed styles).

| ID | Pri | Eff | Recommendation | Acceptance criterion |
|---|---|---|---|---|
| **UIUX-01** | MUST | M | **Fit the video frame.** Make the X-ray fit 1920×1080 in *every* state (compress the AI referee band when a request is held; collapse spent moments, see 04), and make the 1440×900 X-ray show the receipts row and fault row | `scrollHeight == innerHeight` at 1920×1080 for all 14 storyboard states, Driver and X-ray; at 1440×900, the receipts header and Reset button `getBoundingClientRect().bottom ≤ 900` |
| **UIUX-02** | MUST | S | **Records honesty.** Exclude synthetic-week ledger rows from Driver "Recent records" and show at most one summary row ("47 records from the synthetic week", no clock time). X-ray tickets show synthetic data as "synthetic · night 2 · 00:40", never a raw `syn@epoch` | In discovery, 0 Driver record rows show today's clock with "synthetic"; ≥ 3 of 4 rows are live entries; no `syn@` text is visible anywhere |
| **UIUX-03** | MUST | M | **State-change motion.** Lamp ignite (background, border and colour over 220 ms); tile word and bar crossfade (240 ms); proof card enter (300 ms); a sliding mode segment indicator (200 ms). All one-shot, all off under reduced motion | During `unfollow_on`: ≥ 3 animations or transitions with duration 200–300 ms; under `prefers-reduced-motion`: 0; 1 s after the last event: 0 running (idle rule kept) |
| **UIUX-04** | MUST | S | **Moment decay and priority (X-ray).** Only the newest transient moment stays in alert styling. Rejection box, copy-tamper ticket and "uid 200 EACCES" chip drop to a neutral "earlier: …" line once their headline window ends. `state.pending` outranks every moment older than 5 s | At the crash beat (steps run as in `capture-storyboard.ts`), elements with red border or background are only the SOS card and its lane, plus at most one tamper element if < 60 s old; while a request is held, the headline reads "Resume … is held…" |
| **UIUX-05** | MUST | M | **Phone and short-height layouts, or drop the claim.** Add a ≤ 760 px-wide single-column Driver (X-ray may show "best viewed ≥ 1280 px") and a `max-height: 760px` Driver variant. If it isn't done by Dec 10, remove "or phone" from the footer | 390×844: `scrollWidth == 390`, every target ≥ 44×44, no overlapping boxes (bounding-box intersection test = 0); 1920×720: mode control bottom ≤ 720 |
| **UIUX-06** | MUST | S | **One vocabulary and one count.** SOS = "Ready" everywhere (or "Armed" everywhere); "refused by your car" in both views; "in-car button" everywhere (records actor too); "turn on Unfollow"; singular / plural helper; trackers lamp and alert badge both count devices (findings stay in the card body) | A grep test over `src/` finds no "Car console", "tap Unfollow" or "1 nights"; a live-state test where lamp count == badge count == rail count |
| **UIUX-07** | MUST | S | **Numbers that survive real QNX.** `font-variant-numeric: tabular-nums` on all counters; `nowrap` on "served N · refused N" pairs (stack them as label/value rows if needed); compact formatting ≥ 10,000; uptime in h/m; no clipping of ranges (wrap, or "#43–#548" in full) | On live C at 1920, 1440 and 1280: 0 elements with `scrollWidth > clientWidth` among `.ll-fact-body`, `.ll-ai-step-sub` and recipient counters; no line box contains a lone number or "s" |
| **UIUX-08** | MUST | S | **Commit acknowledgement.** On `mode_request committed` (and OBD unblock committed), show the same 4 s notice style: "Confirmed in the car. Sharing resumed." / "…Port device unblocked." | After a mock confirm, `[data-testid=app-notice]` shows that text within 500 ms and is gone by 4.5 s |
| UIUX-09 | SHOULD | S | **De-glare the active segment.** Use a surface-3 fill, a 2 px state-colour border and a state-colour icon (green for Unfollow, amber for Sharing); no white slab | Active segment background relative luminance ≤ 0.05; its contrast against `bg` ≤ 1.6:1; text ≥ 7:1 |
| UIUX-10 | SHOULD | M | **Use the dead space.** Fill the Screen right rail with the 60 s event strip (Opportunity 3) or move the records list into it; the left column ends ≥ 48 px from the footer, not 179 | At 1920×1080 in Sharing and Unfollow, the empty vertical band in each column is ≤ 96 px |
| UIUX-11 | SHOULD | S | **Calm pending copy.** Pending panel = title + one body line + chip/time line; move "Demo: …" and "Mock data: …" into the MOCK console strip | The pending panel has ≤ 3 text lines at 1920; the "Mock data" string appears only inside `[data-testid=mock-console-strip]` |
| UIUX-12 | SHOULD | S | **One held component.** Make the OBD unblock held state use the same cyan pending panel component as the mode request (title, body, chip, time, Cancel) | Both held states render the same class and the same DOM structure; the glyph is ≥ 20 px |
| UIUX-13 | SHOULD | S | **Block CTA.** Replace the red CTA with an amber-outlined primary; change "You can review it anytime" to "Unblocking later needs the in-car button." | The confirm button's computed background is not `--ll-red`; the text matches |
| UIUX-14 | SHOULD | S | **Floors and targets.** Retry chip 13 px; footer 14 px at all sizes (shorten the copy instead); AI insight row buttons ≥ 44 px tall hit area; 3 px focus everywhere | Measurement pass: min font-size ≥ 13 (caps) / 14 (body); 0 visible buttons < 44 px in either dimension at 1280+ |
| UIUX-15 | SHOULD | S | **Remove patents from the Screen footer.** Keep them in the X-ray footer and the README | The Driver footer text contains no "US1" |
| UIUX-16 | SHOULD | S | **Source chip.** Show "QNX 8.0 · live" when `source==="qnx"`, in the same slot as MOCK DATA | Visible on target C; absent on the mock |
| UIUX-17 | SHOULD | M | **Draw the D2 connector** (hmi_button → locd, L-shape, `aria-hidden`) and make the 1280 process chips single-line | Screenshot check; at 1280, `.ll-proc` elements have height == single line height |
| UIUX-18 | COULD | M | **Token pass.** Spacing scale (4/8/12/16/24/32/48), radius scale (6/10/14/999), type scale (13/14/16/20/28/46/96); replace the colour literals | ≤ 8 font sizes, ≤ 8 spacing values, ≤ 4 radii, ≤ 10 literals outside `:root` |
| UIUX-19 | COULD | S | **Delete the unused components and `styles.css`** from `src/` | `tsc` and the build pass; `grep` finds no unreferenced component |
| UIUX-20 | COULD | M | **Change highlighting** (Opportunity 1) and a restart-timing bar (Opportunity 4) | A one-shot outline ≤ 600 ms on changed tiles and lamps; a guardian bar renders from `last_restart_ms` with "(emulated)" |

**QNX-side item (separate, not web):** the live rule-based F1 wording starts lowercase and says "1 night(s)" (`LIVE-C-D-1920.png`). Fix the sentence case and plural in the `tt_detect` / `tt_httpd` rule template.

## 7. What must not change

- **The Screen ↔ X-ray toggle on the same moment**, with an identical top bar: 88 px at 1920 in both views (measured), and the `X` key.
- **Contrast discipline:** 0 measured failures. Keep the text-1/2/3 tokens and the word + colour + pattern rule on lamps, tiles and lanes (solid / dotted / dashed bars).
- **The motion budget's good parts:** one-shot packets per disclosure, no idle loops, and 0 animations under `prefers-reduced-motion` (measured).
- **The held-request behaviour:**
  - the static "expires by itself after 15 s" text, with no countdown;
  - expiry at 15.0 s, then the 4 s "Request expired. Nothing changed." notice (measured);
  - the dashed cyan requested segment;
  - the D8 wording.
- **The mock in-car console:** labelled MOCK, "Not QNX: … `ttctl confirm`", plus the wrong-uid refusal line.
- **The X-ray AI referee rejection:** the struck-through answer with per-token reasons. It's the most original beat on screen.
- **The proof card's big green 0** and "Signed log verified".
- **The budget:** 36.5 KB gzip single file, self-hosted fonts, and only same-origin GETs on live QNX (verified on target C).

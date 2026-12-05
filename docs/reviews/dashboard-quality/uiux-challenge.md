# DQ-1 challenge round: UI/UX (`uiux`)

I read `architect-r1.md`, `auditor-r1.md` and `hmi-r1.md` after filing `uiux-r1.md`. My shots are in `shots/uiux/`.

## 1. The five disputed points

**1. Verdict: hold ADEQUATE. I move motion from 4 to 5; I don't accept 7.**
- The Auditor's STRONG grades the honesty and engineering lens, and on that lens I agree: X1–X22 are code-true.
- The DQ-1 benchmark is a premium cockpit HMI, though, and the Auditor's own list holds 3 MAJOR findings (AUD-01..03).
- The Auditor also didn't test the failure the Architect found. With the hub down, the screen keeps saying "Running" and "Verified" (ARCH-01). For a product that sells truthfulness, that rules out STRONG today.
- **Motion.** The Auditor scored the restraint: one-shot animations only, 0 under reduced motion. That deserves credit, so I move to 5.
- **Why not 7:**
  - discrete state changes have no motion at all (2 `transition` rules in 3,494 lines);
  - the spec's lamp ignite is dead code (`lampline.css:160` animates transform and opacity, which never change);
  - there are 0 `:active` rules (HMI W-8).
- Restraint without feedback is absence, not craft. The HMI reviewer (5) and the Architect (6, "no settle cue") land on the same side.
- Revised UIUX mean: 5.8. All four means: 5.8 / 6.2 / 7.0 / 6.0. ADEQUATE is the consensus, and STRONG is reachable with the MUST set below.

**2. NHTSA 30 characters / 2 s: use it as a design heuristic, not a compliance rule. AMEND HMI-06 (stays SHOULD).**
- The Screen is pitched as the in-car display, so its *glance tier* should be glanceable: the hero headline, lamp values and alert titles.
- Detail text (evidence, records, pending explanation) is parked- or passenger-grade, and NHTSA lockouts don't apply to it. Nothing here is a driving task, and claiming compliance would itself be an overclaim.
- **Amended acceptance criterion:** the hero h1 and every alert/card title are ≤ 30 letters and digits. Body text is unconstrained, but no card holds more than 3 body lines without expanding.
- The arcminute type tier (HMI-11) stays COULD. Its 20′ basis is unverified (HMI §7), and it would rescale every board 4 days before freeze.

**3. Motion: where the line sits between my one-shot transitions and the Architect's ban.** These are compatible, and the rule needs one sentence:

> *Motion may only mark a discrete change that is present in the data (a state-field diff or one SSE event). It plays once, ≤ 300 ms (press feedback ≤ 100 ms), and nothing moves between events.*

| Allowed | Forbidden |
|---|---|
| Lamp ignite on a lamp state change | Marching dashes |
| Tile word/bar crossfade on a precision change | Particles or "flow" on lanes |
| Proof card enter on mode → unfollow | Pulsing or glowing lamps |
| Mode segment indicator slide | Count-up tickers that imply streaming |
| `:active` press tint | Any loop |
| The existing one-shot packet per `disclosure` (bound to one event, so it is truthful) | Anything that runs during idle |

- **Acceptance criterion:** every `getAnimations()` entry has `iterations == 1` and starts within 50 ms of a state diff or SSE frame. 1 s after the last event: 0 running. Under reduced motion: 0.
- The Architect's 30 s-lease argument is correct and fully covered by "nothing moves between events".

**4. Amber (HMI-03) and the white active segment (HMI-04): ENDORSE both. They correct my own spec.**
- **Amber.** Spec §1 gives amber two meanings ("location leaving the car, *or* something to check"). That is a spec defect, and HMI W-3 shows it on screen: 4 filled-amber items in the finding state.
- **The amber ladder:**
  - exposure = amber *outline and text* (the tile word "Exact location" stays amber, so word + colour is kept);
  - threat or check = *filled* amber.
  - This keeps U3 (never colour alone) and adds the missing salience step.
- **White segment.** The spec never mandated it; §3 already defines a quiet active style (surface-3 + border) for SOS. Extending that to all states is the same fix as my UIUX-09.
- I **upgrade UIUX-09 / HMI-04 to MUST**: it's S effort and appears in every Screen frame of the video.
- I'll amend DESIGN-SPEC to v0.4 (§1 amber ladder, §3 selected state).

**5. Phone: drop the claim now (MUST, S); the layout becomes SHOULD.**
- The video is 1920×1080 and judges use laptops. The phone is a third surface the story doesn't need.
- A single-column Screen is about 8 h with re-test risk. It competes with fitting the frame, which every frame of the video does need.
- **Plan:**
  - remove "or phone" from `App.tsx:736/740` and `TopBar.tsx:169` on Dec 7 (= ARCH-07 minimum);
  - reinstate it only if the HMI-01 acceptance criterion passes on Dec 10.
- **1920×720 (HMI-02):** AMEND to SHOULD. No surface claims it, and it ranks after the 16:9 fit.

## 2. Other reviewers' MUST items

| Item | Ruling | Reason |
|---|---|---|
| ARCH-01 link/staleness state | **ENDORSE** (amend the visuals) | The best finding of the round, and I missed it. Use a neutral grey "Link lost · last data Ns ago" chip plus desaturated values; not red, which is reserved for real failures |
| ARCH-02 tri-state Receipts lamp | ENDORSE | `null` rendering as "Verified" is a false claim (`TopBar.tsx:72`) |
| ARCH-03 HELD chip close-out | ENDORSE | Same family as my UIUX-04 (stale moments); one HELD at a time |
| ARCH-04 restart cause + toast position | ENDORSE | Also apply the no-overlap check to the Driver headline |
| ARCH-05 never clip numbers | ENDORSE | Identical to UIUX-07; merge, keeping my `tabular-nums` + compact-format criteria |
| ARCH-06 source-aware footer | ENDORSE | Merge with AUD-03 and my UIUX-15 (patents off the Screen footer) |
| ARCH-07 phone claim | ENDORSE | = point 5 |
| AUDITOR-01 "parked" | ENDORSE | I missed it; the overclaim sits on the Screen's main finding |
| AUDITOR-02 LIVE · QNX chip + build hash | ENDORSE | Upgrades my UIUX-16 to MUST; same slot as MOCK DATA, quiet styling |
| AUDITOR-03 AI beat is mock-only | ENDORSE | A process MUST; the UI needs no change if the cut omits "Explained by AI" |
| AUDITOR-04 counts and copy | ENDORSE | = UIUX-06; add "emergency services" → "SOS app (simulated)" and drop "(A/B only)" |
| HMI-01 phone layout | AMEND → SHOULD | Claim removal is the MUST (point 5) |
| HMI-02 1920×720 | AMEND → SHOULD | Point 5 |
| HMI-03 amber ladder | ENDORSE | Point 4; plus spec v0.4 |
| HMI-04 night-safe segment + `:active` | ENDORSE | Point 4; now MUST |
| HMI-05 X-ray fits 1440×900 | ENDORSE (amend) | Merge with UIUX-01 (all states at 1920×1080 too). Keep the approved AI claim line visible at 1440 (AUD-15); compress the insight list instead |

## 3. What they found that I missed

- **System truth:**
  - no link or staleness state (ARCH-01);
  - the Receipts lamp shows "Verified" when verify is `null` (ARCH-02);
  - the HELD chip never closes (ARCH-03);
  - a restart is reported as an expiry (ARCH-04);
  - the chain count goes stale (AUD-07).
- **Honesty:**
  - the "parked" overclaim (AUD-01);
  - the AI beat is mock-only (AUD-02);
  - "Values are illustrative" shows on live data (ARCH-06);
  - the insurer card shows live km/h rather than the receipt value (ARCH-08);
  - "emergency services" for a simulated client (AUD-11).
- **Craft:**
  - no `:active` feedback (HMI W-8);
  - amber overload (HMI W-3);
  - lamps never go quiet (HMI-07, SHOULD, endorsed);
  - "Review and block…" still shows after blocking (HMI W-10);
  - 🛡 platform emoji in the uid badges (AUD-10);
  - the bare `X` shortcut (WCAG 2.1.4).
- **Compliance and performance:**
  - the OFL licence text is missing, and JetBrains Mono bold is synthesised (AUD-16);
  - live load of about 2 req/s, 1.1 MB per 30 s (AUD-14).

## 4. Revised top 5 (MUST)

| # | Item | Contents |
|---|---|---|
| 1 | **Truth of state** | ARCH-01 link state, ARCH-02 tri-state Receipts, ARCH-03/04 held close-out and cause, UIUX-04 moment decay (including the uid-200 chip) |
| 2 | **Honest copy and provenance** | AUD-01 parked; AUD-03 + ARCH-06 LIVE·QNX chip + hash + source-aware footer; phone claim dropped; one count and one vocabulary (UIUX-06 / AUD-04 / AUD-11) |
| 3 | **Fit the frame** | UIUX-01 + HMI-05: `scrollHeight == innerHeight` in every storyboard state at 1920×1080, and the X-ray at 1440×900 |
| 4 | **Night-safe states with honest motion** | HMI-04 segment + `:active`; HMI-03 amber ladder; UIUX-03 one-shot transitions under the point-3 rule; UIUX-08 commit notice |
| 5 | **Data that survives real QNX** | UIUX-02 synthetic rows out of Recent records; UIUX-07 / ARCH-05 no clipping, `tabular-nums`, compact numbers |

## 5. Effort for the combined MUST set (one experienced implementer)

| Item | Hours |
|---|---|
| ARCH-01 | 4 |
| ARCH-02 | 1 |
| ARCH-03 | 2 |
| ARCH-04 | 1.5 |
| UIUX-04 decay | 3 |
| AUD-01 | 0.5 |
| Live chip + hash + footer | 2 |
| Phone claim | 0.5 |
| Counts and copy | 3 |
| AUD-02 cut decision | 1 |
| Fit 1920 and 1440 | 8 |
| HMI-04 | 1.5 |
| HMI-03 | 2 |
| UIUX-03 motion | 5 |
| UIUX-08 | 1 |
| UIUX-02 | 2 |
| Numbers | 3 |
| **Build subtotal** | **≈ 41 h** |
| Spec v0.4 + Playwright acceptance pass + target C regression (verify, contract, outage, 3 sizes) | 7 |
| **Total** | **≈ 48 h** |

- **Schedule:** two implementers working Dec 7–10 fit this before the Dec 11 freeze.
- **Excluded:**
  - the phone layout (+8 h);
  - 1920×720 (+6 h);
  - quiet-dark lamps (+3 h);
  - QNX-side items Q-2, Q-3, the `vocab.h` "parked" change and the rule-text case and plural fix.

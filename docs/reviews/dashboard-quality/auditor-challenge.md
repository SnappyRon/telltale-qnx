# DQ-1 challenge round: Principal QNX Technical Auditor

**Who and when:** `tt-principal-auditor-claude`, Dec 6, 2026.

**What I re-checked before ruling:**
- Re-ran the measurements on live C (GET only) and on my own mock on 8182, which I started and then stopped again.
- Read the cited code.
- New screenshots are `shots/auditor/challenge-*`.

## 0. What I got wrong in round 1 (re-verified, not just conceded)

| Their point | My re-check | Effect on my report |
|---|---|---|
| Receipts lamp reads "Verified" before any verify has run | **Confirmed.** `TopBar.tsx:72-75` falls through to `'Verified'` whenever `liveVerify === null`, which covers both "not yet run" and "the fetch failed". | This is a **false security claim** in the top bar, and it is my mandate. Round 1 missed it. |
| An outage is invisible | **Confirmed.** `App.tsx:97` sets `_sseStatus` but nothing reads it. `apiError` renders only before the first state arrives (`:681`). | "GUARDIAN Running", "locd Running" and "RECEIPTS Verified" stay on screen when the data has stopped. That is an **overclaim of live status**. |
| HELD chips never close | **Confirmed.** `XrayView.tsx:1131` sets `isHeld` from `precision === 'mode-request'` with no outcome check. I captured "⧗ HELD" in `04-refused-uid200` and did not follow it up. | A signed receipt is mislabelled in the very view that is meant to be the proof. |
| "or phone" is false | **Confirmed** at 390×844 on live C: `scrollWidth` 560 on the Screen and 804 on the X-ray. | The footer at `App.tsx:740` and the toggle aria-label at `TopBar.tsx:169` both make a claim the product doesn't meet. |
| The X-ray scrolls | **Confirmed.** Live C at 1440×900 has `scrollHeight` 1000. The mock in the held state at 1920×1080 has 1180. | Round 1 said "no scroll at 1920" without measuring the held state. **That statement is withdrawn.** |
| Red overload at the crash beat | **Confirmed.** At 1920 there are 6 red regions on the X-ray and 5 on the Screen (border or background `#FF6F61`, element ≥ 40×20). | Supports AUD-08 and widens it. |
| Motion | My 7 rewarded restraint, which is correct and measured. But no state change animates: the lamp `transition` lists transform and opacity, and those never change (`lampline.css:160` vs `:187`). | Revised down to 5. |

**What I keep, because the evidence still holds:**
- **Performance:** 36.3 KB, no long tasks at 4× CPU, idle CPU under 1%, flat heap. These are facts.
- **The X-ray mechanism text:** 22 of 22 statements are code-true.
- **Accessibility contrast:** passes AA on every text node.

None of these undoes the four truthfulness defects above. Those defects are exactly what this product sells.

## 1. Rulings on the other reviewers' MUST items

### Architect

| ID | Ruling | Reason |
|---|---|---|
| ARCH-01 link state | **ENDORSE (top priority)** | Honesty. A lamp that says "Running" on stale data is the same class of defect as a fake gauge. Accept per their criterion. |
| ARCH-02 Receipts tri-state | **ENDORSE** | Verified in code (`TopBar.tsx:72-75`). The lamp must never say "Verified" for `null` or for a failed fetch. |
| ARCH-03 close HELD chips | **ENDORSE** | `XrayView.tsx:1131` is unconditional. The outcome receipts already exist (`mode-confirm`, `mode-expired`, `mode-cancel`). |
| ARCH-04 restart toast wording | **AMEND** | It must match AUDIT-confirm-workflow F8. `locd` *signs* `guardian\|mode-expired` on restart, so the toast should say "locd restarted; the held request was voided (signed as expired). Nothing changed." For OBD there is no outcome receipt, so it must not claim a signed one. |
| ARCH-05 never clip numbers | **ENDORSE** | Honesty. "#43–#54" stands for #43–#548 and is visible on live C (`1920-live-C-xray.png`). A clipped number is a wrong number. |
| ARCH-06 source-aware footer | **ENDORSE** | Same as my AUD-03. |
| ARCH-07 phone claim | **ENDORSE** | The minimum fix is the wording, and it must include the aria-label at `TopBar.tsx:169`, not only the footer. |
| ARCH-08 (SHOULD) insurer card | **REJECT the premise** | The insurer is served on every read: live shows `served 8293` over an uptime of 8244 s, which is about 1 Hz. The receipt is a 30 s lease, not the delivery rate, so the live km/h *is* what the insurer receives, within about 1 s. Keep the card as it is. |

### UI/UX

| ID | Ruling | Reason |
|---|---|---|
| UIUX-01 fit the video frame | **ENDORSE** | Measured: held state at 1920 is 1180 px tall, and 1440 is 1000 px. Merge with HMI-05. |
| UIUX-02 synthetic rows | **ENDORSE** | Honesty. Synthetic-week rows show today's clock, which implies a send happening now. Raw `syn@epoch` must not reach the screen. |
| UIUX-03 state-change motion | **AMEND → SHOULD** | It carries no claim risk, and it is M effort inside 4 working days. Keep only the lamp-ignite fix as MUST (S effort): add background, border and colour to the `transition` list. The acceptance criteria otherwise stand. |
| UIUX-04 moment decay | **ENDORSE** | Measured 6 and 5 red regions. This subsumes my AUD-08. |
| UIUX-05 phone layout | **AMEND** | Removing the claim is MUST (S). The layout itself is SHOULD. Their phone-layout acceptance criterion is fine for the SHOULD part. |
| UIUX-06 one vocabulary, one count | **ENDORSE** | Same as my AUD-05 and AUD-06. Add: the records actor should say "in-car control" and must never name a person (O3). |
| UIUX-07 numbers survive QNX | **ENDORSE** | Live counters exceed 8,000 and wrap. Tabular numerals and `nowrap` are cheap. |
| UIUX-08 commit acknowledgement | **AMEND** | Use the wording "Confirmed by the in-car control. Sharing resumed." The phrase "Confirmed in the car" drifts toward implying "a person in the car" (never-claim list: "only the driver"). |

### HMI

| ID | Ruling | Reason |
|---|---|---|
| HMI-01 phone | **AMEND** | As UIUX-05: removing the claim is MUST, the layout is SHOULD. |
| HMI-02 1920×720 centre display | **AMEND → SHOULD** | Nothing claims a 1920×720 display, and the video is 1920×1080. It is a real fitness gap but not a pre-video defect. |
| HMI-03 filled amber only for "check" | **AMEND → SHOULD + Captain ruling** | It changes the meaning in DESIGN-SPEC (amber = location leaving) four days before freeze, which risks inconsistency between the two views. |
| HMI-04 night-safe active segment | **ENDORSE** | S effort and low risk. `aria-pressed` must stay as it is. |
| HMI-05 X-ray fits 1440×900 | **ENDORSE** | Measured 1000 px on live C. Merge with UIUX-01. |

### Honesty items no other reviewer raised (these stay MUST)

- **AUD-01 "parked":**
  - the claim appears in two places: the fallback text at `DriverView.tsx:703` and the mock AI template at `d7.ts:432`;
  - `vocab.h:53` lets the word through, but F1 has no parked test, and live F1 records are `parked:false`;
  - UIUX only says "parked-overnight history", which takes the claim at face value.
- **AUD-02 the AI insight is mock-only:** live shows "0 AI · 3 rules".
- **AUD-11 "sent to emergency services":** the SOS client (uid 240) is simulated.

## 2. Revised verdict: **ADEQUATE**

- **Why I moved:** I am not following the majority. I re-measured, and all four truthfulness defects in §0 are real. In this product a status lamp is a claim.
- **Path to STRONG:** every MUST item is S effort and web-only. With §3 fixed, the evidence supports STRONG.

| # | Area | R1 | R2 | Evidence for the change |
|---|---|---|---|---|
| 1 | Visual sophistication | 7 | 7 | Unchanged |
| 2 | Authenticity | 6 | 5 | Phone claim is false; no centre-display adaptation |
| 3 | Layout, hierarchy | 7 | 6 | X-ray scrolls: 1000 px at 1440, 1180 px held at 1920 |
| 4 | Telemetry | 7 | 6 | HELD chips never close; "#43–#54" is clipped |
| 5 | Motion | 7 | 5 | Restraint is correct, but no state change animates (`lampline.css:160`) |
| 6 | Warnings and status | 7 | **4** | No link state; "Verified" with no verify; 6 red regions at the crash beat |
| 7 | Cognitive load, a11y | 7 | 6 | Phone targets and density |
| 8 | QNX integration, performance | 8 | 7 | Performance stays excellent; an outage is invisible |
| 9 | Consistency | 6 | 5 | Stale and permanent chips; count drift |
| 10 | Innovation, impact | 7 | 7 | Unchanged |

**Mean: 5.8.**

## 3. Revised top 5 (all MUST, all S effort, web-only)

1. **Truthful live status (ARCH-01 + ARCH-02).**
   - Show a link-lost banner within 3.5 s of the data stopping.
   - Lamps show "—" instead of "Running" or "Verified" when there is no fresh data.
   - Receipts reads "Checking…" while `liveVerify` is null.
   - **Accept:** with the mock stopped, no lamp reads "Running" or "Verified".
2. **Truthful receipts in the X-ray (ARCH-03 + ARCH-05 + UIUX-02).**
   - HELD chips close with their outcome.
   - Ranges are never clipped.
   - No synthetic row shows today's clock, and no raw `syn@` text appears.
3. **Remove unbacked claims (AUD-01 + AUD-11 + ARCH-07).**
   - No visible "parked".
   - "SOS app (simulated)" replaces "emergency services".
   - Drop "or phone" from the footer and the aria-label unless the 390 px layout ships.
4. **Provenance (AUD-02 + AUD-03/ARCH-06 + AUD-04).**
   - Add a `LIVE · QNX · <hash>` chip and a source-aware footer.
   - Show no "Explained by AI" frame unless it comes from the recording target.
5. **Fit and arbitrate the video frame (UIUX-01/HMI-05 + UIUX-04).**
   - **Accept:** `scrollHeight` is at most the viewport height at 1920×1080 in all 14 states and on the X-ray at 1440×900.
   - **Accept:** at most one red-alert region outside the SOS card and its lane at the crash beat.

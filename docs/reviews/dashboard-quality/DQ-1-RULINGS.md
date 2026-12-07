# DQ-1: Captain's consolidated rulings

- **Date:** Dec 6, 2026.
- **Inputs:** `{architect,auditor,uiux,hmi}-r1.md` and `*-challenge.md`.
- **Final verdicts:** all four reviewers say **ADEQUATE** (the Auditor revised down from STRONG on re-measured evidence).
- **Means:** architect 6.2, auditor 5.8, uiux 5.8, hmi 6.0.
- **Agreed strengths, to protect:**
  - the Screen ↔ QNX X-ray concept;
  - X-ray mechanism text that is code-true (22/22);
  - AA contrast (1,118 nodes);
  - 36 KB gzip, 24–56 ms first paint, idle CPU under 1%, no long tasks, no idle animation.
- **Target for round 2:** STRONG from all four, with no MUST item open.

## Rulings on the disputes

1. **Glance rule (NHTSA 2 s / about 30 characters).**
   - A design heuristic only, never a compliance claim.
   - It applies to the glance tier: lamp values, the Screen headline, alert titles, and the mode and held-request titles. Each must be at most 30 characters.
   - Detail text, records, the X-ray and the phone view are exempt.
   - Shortening must never drop "simulated", "(emulated)", "synthetic" or the approved AI sentence.
2. **Motion rule (binding).**
   - **Allowed:**
     - one-shot motion triggered by one real state change or SSE event;
     - at most 300 ms (100 ms for press feedback; the existing packet may last up to 1 s);
     - only on the element that changed;
     - the new value must be readable at t=0;
     - off under `prefers-reduced-motion`.
   - **Forbidden:** loops, marching dashes, particles, idle glow, timer-driven motion, number count-ups, and motion more frequent than real events.
   - **Test:** every animation starts within 50 ms of an event, and nothing is animating 1 s after the last event.
3. **Amber.**
   - **Approved (HMI-03):** outlined amber means exposure or Sharing; filled amber means something to check or act on.
   - The designer updates DESIGN-SPEC to v0.4.
4. **Selected segment (HMI-04): MUST.**
   - Replace the white glare segment with a quiet tinted selected style plus a meaning-coloured border.
   - Every control gets an `:active` press state within 100 ms.
5. **Phone.**
   - Remove the "or phone" claim on Dec 7: footer, toggle aria-label, anywhere else. **MUST.**
   - The 390 px Screen layout is SHOULD. The claim comes back only if it passes its acceptance test by Dec 10.
6. **Fit.**
   - **1920×1080, no scroll, in every storyboard state, both views: MUST.** This is the video frame.
   - **1440×900:** SHOULD for a full fit. MUST that the Verify, Tamper and INJECT controls and the approved AI sentence are reachable without horizontal scroll.
   - **1920×720 Screen:** SHOULD.
7. **"parked" (AUD-01).**
   - The web removes every visible "parked" claim now.
   - QNX removes `parked` from `vocab.h`. This is a one-line QNX ticket, Q-DQ, and it must land **before the recorded Gemini call**. We don't build a parked check before the freeze.
8. **The AI moment (AUD-02).**
   - It may appear in the video only if all of these hold:
     - the insight was read back from the recording target with `source:"ai"`;
     - the LIVE chip is in the same frame;
     - Q-DQ has landed.
   - Otherwise the video shows only the live bad-answer rejection.
9. **The insurer card speed (ARCH-08).** Rejected per the Auditor: the measured read rate shows the card shows what the insurer receives.
10. **Emergency wording.** Use "Emergency SOS (simulated)". Never "sent to emergency services".
11. **Confirm acknowledgement wording.** "Confirmed by the in-car control". Not "in the car" (that implies a person).

## The MUST list (web, `tt/web`)

Each item's acceptance criterion is the one in the source report, as amended above.

| # | Item | Sources |
|---|---|---|
| W1 | **Freshness chip and link-lost state.** Show `LIVE · QNX · <build hash>` when the source is QNX (`MOCK DATA` stays for the mock). If there is no state for more than 3 s or SSE is reconnecting, show "LINK LOST · last data hh:mm:ss", dim live values, and set the Guardian and Receipts lamps to "—". The banner appears within 3.5 s of mock stop and clears within 3 s of reconnect. | ARCH-01, AUD-03 |
| W2 | **Receipts lamp has three states:** Checking… / Unknown / Verified, plus Altered #n. Never "Verified" before a successful verify. | ARCH-02 |
| W3 | **HELD chips close** as expired, confirmed or cancelled, from the later receipt. A locd-restart expiry says it was signed as expired on restart, and the notice must not cover the X-ray headline. | ARCH-03/04, AUD |
| W4 | **No clipped or wrapped numbers.** Use tabular digits and layouts sized for real QNX values. "#43–#548" must render in full on live C. | ARCH-05, UIUX-07 |
| W5 | **Footer and claims depend on the source:** no "Values are illustrative" on live data; remove "or phone", "parked", "sent to emergency services", "(A/B only)"; drop the 🛡 emoji. | ARCH-06/07, AUD-01/04/05 |
| W6 | **Truthful records.** Synthetic-week rows don't carry today's clock in Recent records; summarise them as one labelled synthetic row. No raw `syn@epoch` text in the X-ray. | UIUX-02 |
| W7 | **One count and one vocabulary.** The tracker count is equal in the lamp, badge and rail. Armed / Ready is unified. | UIUX-06, AUD |
| W8 | **Fit 1920×1080** in every storyboard state, both views, with no scroll. 1440×900 controls reachable. | UIUX-01, HMI-05 |
| W9 | **Alert decay and priority.** At most one red region outside the SOS card at the crash beat. Stale rejection, refusal and EACCES moments decay after their window. A held request out-ranks an old rejection for the headline. | UIUX-04, AUD |
| W10 | **Night-safe states.** Quiet selected segment, `:active` press states, amber outline/fill split. | HMI-03/04 |
| W11 | **Motion within the rule:** fix the dead lamp ignite (`lampline.css:160`/`:187`); one-shot transitions on tile, proof and lamp state changes. | UIUX-03 (narrowed) |
| W12 | **Confirm acknowledgement:** a calm "Confirmed by the in-car control" notice when a held request commits. | UIUX-08 |
| W13 | **OFL licence text** shipped with the fonts. | AUD |

**SHOULD** (only after every MUST passes, by Dec 10):
- the 390 px Screen layout;
- 1920×720 Screen fit;
- full 1440×900 X-ray fit;
- glance-tier copy at 30 characters or fewer (HMI-06);
- polling and compression (AUD);
- the remaining SHOULD items in the reports.

**Performance budget unchanged:** at most 60 KB gzip; no idle animation; reduced motion respected.

## QNX ticket Q-DQ (after R3 merges; the specialist; Auditor-gated)

- `parked` out of `vocab.h`.
- Rule text: capital sentence start and correct plurals ("1 night"). Check what R3 already fixed first.
- The `mode_request` expired event carries a cause (`timeout` or `restart`).
- The last crash timing (µs) in `/api/state`.
- No other scope.

## Schedule

| Day | Work |
|---|---|
| Dec 6–7 | W1–W7 |
| Dec 7 | Q-DQ, if R3 has merged |
| Dec 8 | W8–W10, W12, W13; Gemini switch |
| Dec 9 | W11; single QNX deploy to target C; recorded AI call (if the AUD-02 conditions hold) |
| Dec 10 | DQ-2 (the same four reviewers); SHOULD items only if everything is green; full regression; frozen build with hash check |
| Dec 11 | Feature freeze |

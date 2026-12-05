# DQ-1 challenge round: Principal System Architect (Deputy)

- **Date:** Dec 6, 2026.
- **Read:**
  - `auditor-r1.md` (verdict STRONG);
  - `uiux-r1.md` (ADEQUATE, 5.7);
  - `hmi-r1.md` (ADEQUATE);
  - my own `architect-r1.md`.
- **Evidence:** cited from those reports and my own captures in `shots/architect/`.

## Disputed points: my rulings

**1. Overall verdict: ADEQUATE stands. I reject STRONG.**
- **What the Auditor got right:** its claims audit is excellent, with 43 of 50 claims TRUE. I agree the X-ray text is code-true.
- **Why that is not enough for STRONG:**
  - It audited the connected state only. With the hub down for 12 s, every frame still asserted "GUARDIAN Running", "RECEIPTS Verified" and "locd Running pid 4102" (`outage-xray-hub-down-12s.png`). No reviewer but me tested failure.
  - The Auditor's own findings add 4 overclaims (including "parked"), an AI beat that exists only in the mock, and no proof on a live frame.
  - UI/UX found the X-ray overflowing the 1920×1080 frame in 3 states, plus the broken phone layout.
- **Against the brief's bar** ("premium… do not approve mediocre work because it functions"), that is ADEQUATE.
- **The upside:** every gap is web-sized, so STRONG is reachable by Dec 11.

**2. NHTSA's 30-character / 2-second rule: use it as a heuristic, not a requirement.**
- The guidelines are voluntary. Their per-se lockouts govern tasks done *while the vehicle is moving*.
- Reading evidence or a tracker finding in Telltale is a parked task. The confirm path is a single press.
- **Apply it to:**
  - lamp values;
  - the Screen headline;
  - alert titles.
- **Do not apply it to:**
  - finding bodies;
  - evidence;
  - the X-ray (a judge surface).
- **Two guards:**
  - Shortening must never drop a required honesty qualifier ("simulated", "rule-based summary", "(emulated)", the approved AI sentence).
  - No "NHTSA-compliant" or glance-certified wording anywhere (hard rule 3).
- **Priority:** HMI-06 stays SHOULD.

**3. Motion: the precise line.**

Animation is allowed only if all five conditions hold:
- (a) it is triggered by one real state change or one real SSE event;
- (b) it is finite (`iterations == 1`);
- (c) it lasts 300 ms or less, or up to 1 s for the existing per-disclosure `ll-packet-move`;
- (d) it decorates the change and never delays it, so the new value or text is in the DOM and readable at t=0;
- (e) it has 0 duration under `prefers-reduced-motion`, and 0 animations are running 1 s after the last event.

Animation is forbidden if any one of these is true:
- it loops, or uses marching dashes or particles;
- it runs on a timer rather than on an event;
- it plays more often than the events it stands for (the 30 s receipt leases must not look like a stream);
- it counts numbers up, which shows values QNX never sent;
- it is a glow or pulse while idle.

Consequences:
- UIUX-03 and HMI-10 pass under these rules.
- The proof-card enter is fine.
- A count-up on the "0 / N refused" card is not.

**4. AUD-01 "parked": the web removes the word now, and QNX removes it from the vocabulary.**
- **No parked check on QNX before the freeze.** It would need an ignition × F1-window correlation in `detect.c`, which is M effort and risky.
- **Web (MUST, S, Dec 7):**
  - "{n} cloud checks overnight (00:00–05:00)";
  - remove the word from the `mock/d7.ts` template.
- **QNX (one line):** remove "parked" from `vocab.h:53`, so the referee rejects the word instead of passing it.
- **Delivery:** ships in the single approved QNX deploy (see the plan below).

**5. AUD-02 and the Gemini plan: it changes how we prove it, not the MUST.**
- A real LLM is *more* likely than the template to write "parked". So the `vocab.h` removal is a **precondition** for the recorded call, not an option.
- **Acceptance for the AI beat, all on the recording target:**
  - POST `/api/insights` returns 200;
  - GET `/api/insights` lists the insight with `"source":"ai"`;
  - the frame shows the LIVE chip and the build hash (AUDITOR-02);
  - the key comes from env and is never committed.
- **Fallback if this isn't green by Dec 10:** no "Explained by AI" frame. Show only the bad-answer rejection, which already works live.

**6. Phone layout: drop the claim now and treat the layout as a stretch.**
- **Drop the claim (MUST, S, Dec 7):** remove "or phone" from `App.tsx:740` and `TopBar.tsx:169`.
- **Why:** the video is 1920×1080. The single-column layout (UIUX-05, HMI-01) is M effort and competes with UIUX-01's frame fit, which *is* on camera.
- **The layout itself:** SHOULD, if it lands by Dec 10 together with the 390 px acceptance. If it does, restore the word.

## Rulings on the other reviewers' MUST items

| Item | Ruling | Reason |
|---|---|---|
| AUDITOR-01 parked | ENDORSE | Add the `vocab.h` removal as a QNX ticket. It is a precondition for the real AI call (point 5). |
| AUDITOR-02 LIVE chip + hash, footer | AMEND | Merge with ARCH-01 and ARCH-06. The chip must switch to "LINK LOST · Ns" when stale; "LIVE" on a frozen frame is a worse lie than no chip. |
| AUDITOR-03 AI beat | AMEND | Use the Gemini acceptance and fallback in point 5. |
| AUDITOR-04 counts and copy | ENDORSE | Both surfaces count devices, as in UIUX-06. The "1 nights" fix also needs the QNX rule text (HMI-09 QNX item). |
| UIUX-01 video-frame fit | AMEND | 1920×1080 is MUST. The 1440×900 half moves to SHOULD; it is the same work as HMI-05 and is not in the video. |
| UIUX-02 synthetic rows | ENDORSE | A truthfulness defect I missed: synthetic records stamped with today's clock. |
| UIUX-03 state motion | AMEND | Allowed under point 3. It goes after the correctness items because effort is M. Add "value readable at t=0" to the acceptance criterion. |
| UIUX-04 moment decay | ENDORSE | Same root cause as AUD-08 and HMI-09. Add ARCH-04's toast/headline overlap to it. |
| UIUX-05 phone | AMEND | Per point 6: the wording change is MUST, the layout is SHOULD. |
| UIUX-06 one vocabulary, one count | ENDORSE | Cheap, and judges pause videos. |
| UIUX-07 numbers survive QNX | ENDORSE | Merge with ARCH-05 (F1 "#43–#54"). |
| UIUX-08 commit acknowledgement | ENDORSE | The trigger must be the `mode_request committed` SSE event, not the click's HTTP 200. QNX is the source of truth. |
| HMI-01 phone | AMEND | Same ruling as UIUX-05. |
| HMI-02 1920×720 no-scroll | AMEND → SHOULD | It is authentic, but the video frame is 1920×1080. Do it after UIUX-01, unless the Captain films the Screen at 1920×720. |
| HMI-03 amber reserved for "check" | ENDORSE | Restores salience at S effort, with no honesty cost. |
| HMI-04 no white slab | ENDORSE | The same fix as UIUX-09 (which UI/UX marked SHOULD). Reconcile it as MUST, S. |
| HMI-05 1440×900 X-ray fit | AMEND → SHOULD | Point the primary viewport at the video frame. A judge running the app locally can scroll. |

## What they found that I missed

- **Truthfulness:**
  - "parked" overclaim (AUD-01);
  - the AI beat exists only in the mock (AUD-02);
  - synthetic-week rows shown with today's time (UIUX-02);
  - the "2 flagged" vs "3 to check" mismatch (AUD-05);
  - "emergency services" for a simulated client (AUD-11);
  - accelerated BLE days, 95 → 104 in about 10 minutes (AUD-12).
- **System:**
  - target C serves an older bundle with no build hash (AUD-04);
  - the chain count stays frozen in Unfollow because `liveVerify` refreshes only on F1 (AUD-07), the same family as my ARCH-02;
  - about 1.1 MB per 30 s of polling with no gzip over QEMU slirp (AUD-14). I counted requests but not bytes.
- **Craft:**
  - the X-ray overflows 1080 in 3 states (UIUX-01);
  - 1920×720 hides the mode control (HMI-02);
  - the white active segment (HMI-04);
  - snap transitions (UIUX-03);
  - 🛡 emoji in the uid badges and the missing OFL text (AUD-10, AUD-16).
- **Mine alone, still open:**
  - link-lost freeze (ARCH-01);
  - Receipts lamp says "Verified" on `null` (ARCH-02);
  - HELD chip never closes (ARCH-03);
  - wrong cause on restart-expiry (ARCH-04);
  - insurer card shows live km/h instead of the receipt (ARCH-08).

## Revised top 5 (all MUST)

1. **Provenance and freshness.** Merges ARCH-01, AUDITOR-02 and ARCH-06.
   - One chip: "LIVE · QNX 8.0 · <hash>", which becomes "LINK LOST · last data hh:mm:ss" within 3.5 s of an outage.
   - The GUARDIAN and RECEIPTS lamps show "—" when stale.
   - The footer depends on the source, and drops "or phone".
2. **Records tell the truth.** Merges AUDITOR-01 (web part), UIUX-02, ARCH-02, ARCH-03 and AUD-07.
   - No "parked".
   - Synthetic rows are summarised.
   - Three-state Receipts lamp.
   - The HELD chip closes as EXPIRED, CONFIRMED or CANCELLED.
   - The chain count tracks head − 2.
3. **Numbers and counts.** Merges UIUX-07, ARCH-05, UIUX-06 and AUDITOR-04.
   - No clipped digits.
   - Tabular numerals.
   - One device count across lamp, badge and rail.
   - Capitalised, pluralised copy.
4. **Fit the video frame and calm the moments.** Merges UIUX-01 (1920×1080), UIUX-04, HMI-09 and ARCH-04.
   - At most one alert-styled moment at a time.
   - The toast never covers the headline.
   - The restart cause is named.
5. **The AI beat behind an evidence gate.** Merges AUDITOR-03 with the `vocab.h` precondition.
   - Real Gemini call, `source:"ai"` read from the target, LIVE chip in the same frame.
   - Otherwise only the rejection beat.

**Close behind (MUST, S):** HMI-03, HMI-04 and UIUX-08.

## Merged sequencing to the Dec 11 freeze

| Day | Track | Work |
|---|---|---|
| Dec 6–7 | Web, implementer A | Top-5 items 1–3, phone wording, AUD-11 wording. Gate: `verify`, `contract`, and my outage test on the mock. |
| Dec 7 | QNX ticket (Captain to approve) | One ticket, one deploy:<ul><li>remove "parked" from `vocab.h`;</li><li>capitalise and pluralise the `tt_detect` rule text;</li><li>Q-3 expired reason;</li><li>Q-2 `last_crash` in `/api/state`;</li><li>BLE days clock.</li></ul>Q-2 changes the schema, so it needs a contract-validator update in the same PR. |
| Dec 8 | Web, UI/UX implementer | Top-5 item 4, HMI-03, HMI-04, UIUX-08. |
| Dec 8 | AI | Gemini switch, then a test POST to target C's `/api/insights`. |
| Dec 9 | Web | UIUX-03 and HMI-10 motion under the point-3 rules. |
| Dec 9 | QNX | The single approved deploy to target C (A only after it passes on C). |
| Dec 9 | AI | Recorded real AI call on the patched vocabulary. |
| Dec 10 | SHOULDs, only if everything above is green | HMI-05 (1440), the phone layout, AUD-14 request load, dead-code delete (AUD-13 / ARCH-12), HMI-02. |
| Dec 10 | Full regression on target C | <ul><li>14 states at 1920 and 1440;</li><li>outage test;</li><li>performance re-measure (gzip ≤ 60 KB, idle CPU < 2 %, 0 running animations idle, SSE→DOM p95 ≤ 1 ms);</li><li>rebuild `dist`, deploy the frozen build, check the hash on the recording target.</li></ul> |
| Dec 11 | Freeze | No new work. If item 5 isn't green, its fallback ships. |

# DQ-1 challenge round: HMI (tt-hmi-expert-claude)

- **Read:** architect-r1.md, auditor-r1.md and uiux-r1.md, plus my own hmi-r1.md.
- **Evidence:** cited by each reviewer's own screenshot or `file:line`. "Mine" means `shots/hmi/`.

## 1. The five disputed points

**1. The verdict stays ADEQUATE (I endorse the Architect and UI/UX, and reject STRONG for now).**
- The Auditor's STRONG is correct for the *honesty and engineering* lens (43 of 50 claims TRUE, measured performance). The brief's benchmark, though, is a premium cockpit HMI.
- Four facts no one disputes fail that bar:
  - **Stale data looks live.** With the hub down, every value stays "live" (Architect `outage-*-hub-down-12s.png`). Signal validity is a cockpit fundamental.
  - **The phone layout is broken but claimed** (all four reports).
  - **The primary control is off screen at 1920×720** (UI/UX, mine).
  - **The X-ray scrolls at 1440** (all four).
- All four of us agree the product becomes STRONG once these are fixed, which is about 3 days of S/M web work.
- **Motion (4 to 7):** I settle on 5.
  - The Auditor scored *restraint and performance* (0 loops, 0 animations under reduced motion). That part is correct and must be protected.
  - UI/UX proved that the specified lamp ignite is dead code (`lampline.css:160` animates only transform/opacity, which never change, while `:187` changes colour instantly).
  - There are 0 `:active` rules (mine).
  - So a state change is a hard cut. Restraint scores well; the missing state grammar does not.

**2. Who needs the NHTSA glance budget: I amend my own HMI-06 (it stays SHOULD).**
- Applying 30 characters / 2 s to everything would be wrong.
- The Screen is a centre-display surface, though, so the driver *can* see it while moving. The budget applies only to what a driver would glance at:
  - (a) the top-bar lamps;
  - (b) the hero headline;
  - (c) the *title* of a newly arrived alert;
  - (d) the mode labels and the held-request title.
- **Everything else is read while parked, by a passenger, or by a judge:** finding evidence, records, safety advice, the whole X-ray, and the phone. It needs no budget.
- **I withdraw the speed-gating idea** in my own notes. `position.kmh` comes from simulated GNSS and is always above 0, so gating on it would hide the tracker beat in every demo frame.

**3. Where the motion line falls: allowed when tied to an event, forbidden when it implies a stream.** UIUX-03 and ARCH's pushback are compatible.
- **Allowed:** a one-shot transition of 300 ms or less, played on the element whose value changed, triggered by a discrete `/api/state` change or SSE event. Examples: lamp ignite, tile crossfade, the proof card entering, the segment indicator moving. The existing per-disclosure packet is also allowed: one per `E:disclosure`, never on nav, per S2.
- **Forbidden:** loops, marching dashes, particles, glow or pulse while idle, and any motion driven by a timer rather than an event.
- **Testable rule:**
  - every running `Animation` must start within 50 ms of an SSE event or state change;
  - `getAnimations()` returns 0 running animations 1 s after the last event;
  - reduced motion gives 0.

**4. Amber (HMI-03) versus the D-spec: amend, don't contradict.**
- DESIGN-SPEC §1 defines amber as "location leaving the car, *or* something to check". HMI-03 keeps both meanings and only adds a **salience step**:
  - **exposure** = amber text plus an *outlined* glyph;
  - **act-on** (a flagged tag or port device) = a *filled* glyph and card.
- The Auditor's measurement supports this: lit amber against lit green has a luminance ratio of 1.02, so they differ only by hue. Filled versus outline adds a shape cue that works for colour-blind viewers.
- **This needs a Captain ruling,** because §6 says the lamp is "lit amber". It is S effort.
- UIUX-13 (move the Block CTA off red) is the same principle, and I endorse it.

**5. Phone: drop the claim now (MUST), and build the layout only if there is time (SHOULD).**
- With the Dec 11 freeze, the honest-scope rule wins. On day 1, change "display or phone" to "centre display (simulated in a browser)" (ARCH-07 minimum; `App.tsx:740`, `TopBar.tsx:169`).
- A 600 px or narrower Screen-only layout is SHOULD, started only if the MUST list is done by Dec 9. The X-ray shows a "best viewed at 1280 px or wider" panel.
- The video is shot at 1920, so a phone layout adds no demo value.
- I am amending my HMI-01 to this split.

## 2. Rulings on the other reviewers' MUST items

| Item | Ruling | Reason |
|---|---|---|
| ARCH-01 link/staleness state | **ENDORSE (my #1)** | Cockpits dash out or grey a timed-out signal. Today the self-healing story can show frozen "Running" values. |
| ARCH-02 tri-state Receipts lamp | ENDORSE | "Verified" on `null` is a false lamp (`TopBar.tsx:72`). |
| ARCH-03 close out HELD chips | ENDORSE | An unresolved state chip is the most confusing cue in cluster design. |
| ARCH-04 restart cause + toast placement | AMEND | Endorse; prefer the QNX reason field (Q-3), and use the 2 s inference only as a fallback. The toast must never cover the headline. |
| ARCH-05 never clip numbers | ENDORSE | "#43–#54" shows a wrong number. Merge with UIUX-07. |
| ARCH-06 footer depends on source | ENDORSE | Merge with AUDITOR-02 and UIUX-16 into one source chip plus footer item. |
| ARCH-07 phone claim | ENDORSE | Same as my point 5. |
| AUDITOR-01 no "parked" | **ENDORSE** | I missed it. Live F1 records show `parked:false`, so this is a real overclaim. |
| AUDITOR-02 LIVE · QNX + hash | ENDORSE | A positive source marker; merged as above. |
| AUDITOR-03 AI beat only if live | ENDORSE | A video-script rule, not a UI rule. Decisive for judge trust. |
| AUDITOR-04 counts and copy | AMEND | Endorse equal counts, capitals and plurals. Amend "no emergency services": keep the driver's mental model with "Emergency SOS (simulated)" rather than the abstract "SOS app". |
| UIUX-01 fit the video frame | ENDORSE | My probe measured X-ray pending at 1080 = 1080; UI/UX measured 1180 with referee rows present. Theirs is the stricter state set, so take it. Supersedes my HMI-05. |
| UIUX-02 synthetic rows out of Recent records | **ENDORSE** | I missed it. "Exact location · synthetic demo week" stamped 05:08 reads as happening now (mine: `tagfinding-screen-c1080.png` shows it too). |
| UIUX-03 state-change motion | AMEND | Endorse with the event-bound rule in point 3. Keep the total under 600 ms. |
| UIUX-04 moment decay and priority | ENDORSE | A stronger, testable version of my HMI-08 arbitration. Take theirs and retire HMI-08. |
| UIUX-05 phone + short height | AMEND | Short-height Screen (1920×720) stays MUST, as my HMI-02. Split phone per point 5. |
| UIUX-06 one vocabulary, one count | ENDORSE | "2 flagged" against "3 TO CHECK" is visible on camera. |
| UIUX-07 numbers that survive real QNX | ENDORSE | Tabular numerals are standard in cluster typography. |
| UIUX-08 commit acknowledgement | **ENDORSE** | I missed it. Every held state needs a closing end state. |
| UIUX-09 de-glare (their SHOULD) | **Upgrade to MUST** | S effort. The 393×84 px `#EDF1F4` slab is the brightest object in a night cabin, and the clearest "web app" tell. Same as my HMI-04. |

## 3. What they found that I missed

- **Frozen-but-live display during an outage** (Architect). This is the biggest miss, and it is squarely an HMI signal-validity issue.
- **The "parked" overclaim; the AI beat exists only in the mock; live serves an older bundle** (Auditor).
- **Synthetic-week rows posing as recent; no commit acknowledgement; two different held components; the red Block CTA** (UI/UX).
- **The insurer card shows live km/h, not the receipted value** (Architect).
- **"Values are illustrative" on live; patents in the in-car footer** (Architect, Auditor, UI/UX).
- **Smaller items:**
  - the 🛡 platform emoji (Auditor);
  - OFL licence text missing (Auditor);
  - the stale chain count "54 entries" next to #87 (Auditor);
  - bare `X` shortcut (WCAG 2.1.4);
  - 17 px insight rows (Auditor, UI/UX).
- **A finding we all made:** I flagged the "uid 200 EACCES" chip surviving a restart, and three of us flagged it independently. That is strong agreement for a 10–15 s TTL, or clearing it when a newer moment arrives.

## 4. Revised top 5 (all web-only)

1. **Signal validity (MUST, S).** ARCH-01 + ARCH-02.
   - **Accept:** with the hub stopped, a link-lost banner appears within 3.5 s, and no lamp reads "Running" or "Verified".
2. **Honesty bundle (MUST, S).** AUDITOR-01 (parked) + one source chip and footer item (ARCH-06 / AUDITOR-02 / UIUX-16) + drop the phone claim (ARCH-07) + UIUX-02 (synthetic rows).
   - **Accept:** each item's criterion as written.
3. **Fit (MUST, M).** UIUX-01 (1920×1080 in every state; X-ray at 1440×900) + HMI-02 (Screen at 1920×720 with no scroll, mode control inside the viewport).
4. **Alert arbitration and closure (MUST, S/M).** UIUX-04 decay and priority + ARCH-03 HELD close-out + UIUX-08 commit acknowledgement + UIUX-06 one count.
   - **Accept:** at the crash beat only the SOS elements are red, and lamp count = badge count.
5. **Night-safe state grammar (MUST, S).**
   - HMI-04 / UIUX-09 de-glare plus `:active` press feedback;
   - HMI-03 filled-versus-outline amber (Captain ruling);
   - UIUX-03 event-bound one-shot transitions.
   - **Accept:** no background with luminance above 0.5 over more than 4 000 px²; 0 filled amber in clean Sharing; 0 running animations 1 s after the last event.

**Dropped from my MUST list:** HMI-01 as a full layout (now SHOULD), and HMI-05 (absorbed into UIUX-01).

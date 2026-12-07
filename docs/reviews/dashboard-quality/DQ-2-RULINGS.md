# DQ-2: Captain's round-2 rulings

- **Date:** Dec 7, 2026.
- **Build reviewed:** `tt/web` @ 13b47c4 (release 73fce9e).
- **Inputs:** `{hmi,architect,uiux,auditor}-r2.md`.
- **Result:** all four reviewers say **STRONG**. No FAIL on any of W1–W13; every round-1 MUST is fixed.

| Reviewer | R1 mean | R2 mean |
|---|---|---|
| HMI | 6.0 | 7.1 |
| Architect | 6.2 | 7.3 |
| UI/UX | 5.7 | 6.8 |
| Auditor | 5.8 | 7.1 |

**Target for DQ-3:** EXCEPTIONAL from at least 3 of 4, and no open MUST. DQ-3 runs only on the items below; it is not a full re-review.

## MUST (DQ-3 batch, `tt/web`, web only)

| # | Item | Raised by | Acceptance |
|---|---|---|---|
| X1 | **No hidden inner scroll in the X-ray at 1440×900 and 1280×800.** Use layout, density or type, not overflow. | HMI N1, UI/UX N1 | In every storyboard state at 1440×900: each column's `scrollHeight` ≤ `clientHeight`; the approved AI sentence, crashd, and "MsgSendPulse prio 40" are fully visible. 1280×800: no column scroll; page scroll allowed. |
| X2 | **Failed controls are never silent.** | Architect NEW-1 | A forced 500 or a network error on any POST shows a calm inline notice within 300 ms naming the control and the HTTP status. While the link is lost, every POST control is disabled, with the reason in its title and aria. |
| X3 | **The chain-verified count is fresh.** | Auditor AUD-07, HMI | "Chain verified N entries" refreshes on each new receipt (debounced ≤ 2 s) or shows "as of #n". It never reports a count older than the newest receipt shown on screen without saying so. |
| X4 | **One HELD marker per request.** | Auditor | A held request shows exactly one HELD marker per view. |
| X5 | **Copy fixes:** <ul><li>a simulated label on each simulated finding: the BLE trips/days and port-device counts carry "simulated" on the finding itself, not only in the footer;</li><li>the chip reads `LIVE · QNX · web <hash>`;</li><li>the link-lost banner keeps the MOCK DATA label in mock mode;</li><li>fix "…records, labelled" and "blocked only on confirm";</li><li>patent numbers off the Screen footer (X-ray footer only).</li></ul> | Architect NEW-2/3, Auditor, UI/UX | Grep plus screenshot proof for each. |
| X6 | **Counter motion is rate-limited.** | Auditor | During a refusal storm a counter animates at most once per 1 s, and the latest value is always shown immediately. Measure frames animating as a share of all frames: no more than 10% on either view. |
| X7 | **Glance tier.** | HMI, UI/UX | The Screen headline and alert titles are 30 characters or fewer in every state (today's headline is 46). Text below the 12 px type floor (`DESIGN-SPEC` v0.4) is raised to the floor. |
| X8 | **The pending panel takes at most 3 lines** at 1920. | UI/UX | |

## SHOULD (only once X1–X8 pass, in this order, by Dec 9 evening)

1. **60 s event strip** (Architect and UI/UX both proposed it).
   - Fills the empty band under the mode control.
   - Built only from real SSE events and receipts: no synthetic filler, no animation between events (motion rule), and it is empty with "No events in the last 60 s" when quiet.
2. **Quiet-dark lamps:** an unlit lamp shows no value word.
3. **X-ray legibility for QNX engineers:**
   - "tt_super FIFO 30 · death pulse → respawn";
   - an in-car control → locd connector;
   - "OBD PID", not "pid gps".
4. **1920×720 Screen fit.**
5. **390 px Screen layout.** The phone claim stays removed unless it passes.

**Rejected or deferred:** none of the reviewers' items are rejected. A full 1440 fit beyond X1 is covered by X1.

## QNX ticket Q-DQ (extended; after R3 merges; the specialist; Auditor-gated)

- `parked` out of `vocab.h`. **This blocks any recorded AI call.**
- Rule text: capital first letter and correct plurals (check R3 first).
- `mode_request` expired `cause` (`timeout` / `restart`).
- `last_crash` µs in `/api/state`.
- The BLE simulator's day counter must be believable relative to uptime, or the recording uses a freshly booted target. The specialist picks the smaller safe change.
- Optional: QNX build id in `/api/state`.

## Deploy

After DQ-3 merges and Q-DQ lands:
1. Release build.
2. Deploy to C, verify, then deploy to A for the Operator.
3. Check the chip's hash equals the frozen tree.

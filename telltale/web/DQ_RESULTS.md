# DQ-1 results: W1–W7 (web, `tt/web`)

- **Implementer:** tt-web-dq-impl-claude. **Date:** Dec 7, 2026.
- **Scope:** W1–W7 of `docs/reviews/dashboard-quality/DQ-1-RULINGS.md`. W8 and later were not started.
- **Branch:** `tt/web`. `main` was merged first (fast-forward to f79004c).
- **Builds measured:**
  - W1–W7 were measured on build f196637; its live chip reads `LIVE · QNX · f196637`.
  - The last commit, 00d8163, only tightens CSS spacing. The W4 probe and the fit check were re-run on its build.
- **Bundle:** `dist/index.html` is 159.8 KB raw and 39.3 KB gzip (Vite), or about 38.9 KB with `gzip -9`. The budget is 60 KB.
- **Idle animation:** none. All new styles are static.

## How it was measured

- **Mock:** my own mock on **:8185** only. For W1 I stopped and restarted it by its PID.
- **Live target C** (http://localhost:9092): GET only.
  - Playwright serves **this build's** `dist/index.html` at C's origin, so every `/api` call (including SSE) is a real GET to C.
  - Every non-GET request is aborted and counted. The count was 0 in every run.
  - No ssh and no deploy.
- **Browser:** Chrome headless through `playwright-core`.
- **Measurement scripts:** in the session scratchpad (`pw/w1.mjs` … `pw/w7.mjs`). They are not committed.
- **Screenshots:** `docs/reviews/dashboard-quality/shots/impl/` (gitignored).

## Gates (re-run on 00d8163)

| Gate | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run build` | Pass (39.31 KB gzip) |
| `npm run verify` | `ALL ACCEPTANCE CRITERIA (W1–W27) PASSED` |
| `npm run contract` (the in-process mock contract) | 21 passed, 0 failed |

The contract was also run in external mode against my :8185 mock (`CONTRACT_URL=…8185 CONTRACT_ALLOW_POST=1`): 20 passed, 2 failed. Both failures are checks written for a QNX target:
- `/mock/in-car-confirm` must return 404;
- an accepted insight needs F1, and in external mode the script resets the target without calling `discover_demo` first.

My changes did not cause either one. The same mock passes all 21 checks in-process.

## W1: freshness chip and link-lost state (df3623e, f196637)

**Criterion:**
- show `LIVE · QNX · <build hash>` on QNX data and keep `MOCK DATA` on the mock;
- with no state for more than 3 s, or SSE reconnecting, show "LINK LOST · last data hh:mm:ss", dim live values, and set the Guardian and Receipts lamps to "—";
- the banner appears within 3.5 s of a mock stop and clears within 3 s of reconnect.

**Measured** (three runs plus a final run, Screen and X-ray tabs open at once, 1920×1080):

| | Screen | X-ray |
|---|---|---|
| Banner appears after the mock is stopped (SIGKILL) | 53–54 ms | 54 ms |
| Banner clears after the first 200 from the restarted mock | 53 ms | 55–105 ms |

- **During the outage:**
  - Guardian lamp `—`, Receipts lamp `—`;
  - X-ray footer `uptime — (link lost)`;
  - the X-ray guardian row reads `— no data`;
  - the view and lamps are dimmed to 42 % and greyscale;
  - no running animations.
- **Live C:** the chip reads `LIVE · QNX · f196637`.
- **How it works:**
  - `lastStateOkMs` and the SSE status feed `linkLost` (`App.tsx`).
  - A successful state poll during SSE backoff calls `sse.reconnectNow()`. The banner therefore never waits out the backoff, which can reach 6 s.
- **Shots:** `w1-mock-driver-before.png`, `w1-mock-driver-link-lost.png`, `w1-mock-xray-link-lost.png`, `w1-mock-xray-back.png`, `w1-liveC-driver-chip.png`.
- **Finding:** when the mock is stopped with SIGTERM, it closes gracefully and keeps serving open keep-alive sockets. One tab then legitimately kept getting fresh data, so it showed no banner. The test therefore stops the mock with SIGKILL, which models a crash.
- **QNX gap:** `/api/state` has no build field, so the hash is the **web bundle's** git short hash (Vite `define`).
  - A build from uncommitted web sources reads `<hash>-dirty`.
  - The video must be recorded on a clean build, which this marker makes visible.

## W2: three-state Receipts lamp (6392b23)

**Criterion:** Checking… / Unknown / Verified, plus Altered #n. The lamp never reads "Verified" before a successful verify, and never while verify is blocked.

**Measured** (Playwright route on `/api/ledger/verify`, lamp sampled every 100 ms):

| Route behaviour | Lamp samples | Ever "Verified"? |
|---|---|---|
| Aborted, 8 s | `Checking…` ×7, then `Unknown` (amber) ×71 | No |
| Delayed 3 s | `Checking…` ×29, then `Verified` ×29 | Only after the result arrived |
| Normal | `Verified` ×29 | Yes |

- Proof cards and the X-ray verify box also say "not checked yet" when there is no result.
- A failed verify is retried at most every 5 s.
- **Shots:** `w2-verify-aborted.png`, `w2-verify-slow-3s.png`, `w2-verify-ok.png`.

## W3: HELD chips close (c76cf05)

**Criterion:**
- a held request closes as expired, confirmed or cancelled, from the later receipt;
- a locd-restart expiry says it was signed as expired on restart;
- the notice does not cover the X-ray headline;
- at most one HELD chip at a time.

**Measured** on the mock, sequence `unfollow_on` → `unfollow_off` (held) → action:

| Scenario | Ticket | Timing |
|---|---|---|
| `kill_guardian` | `#9 MODE-REQUEST => EXPIRED · SIGNED ON RESTART · #11` | Within 374 ms |
| `cancel_request` | `CANCELLED · #18` | |
| 15 s timeout | `EXPIRED · 15 S · #30` | |

- **HELD chips:** 1 while held, 0 after each outcome.
- **Notice:**
  - on a restart it reads "The guardian restarted, so the held request was signed as expired. Nothing changed.";
  - on a timeout it reads "Request expired. Nothing changed." (the verify-criteria W-3 text is unchanged).
- **Notice position:**
  - it now takes the hero's second line in both views;
  - X-ray: notice box `[396,152,1056,18]`, headline box `[396,116,1056,32]`, `intersects: false`;
  - Screen: `intersects: false`.
- **Recent records close the same way.** Example: "Requested Sharing · expired on restart" and "Your car · Request expired. Nothing changed."
- **Mock:** it now signs `driver|mode-cancel` and `driver|obd-unblock-cancel`, as locd does (`locd.c` `end_pending` / `end_obd_pending`).
- **Shots:** `w3-xray-held.png`, `w3-xray-restart-expired.png`, `w3-driver-restart-expired.png`, `w3-xray-cancelled.png`, `w3-xray-timeout.png`.
- **QNX gap (Q-DQ):** the `expired` event carries no cause. A restart is inferred when either:
  - the expiry receipt or event comes less than 14 s after the request (locd's hold is 15 s), or
  - it arrives within 2 s of `guardian_restart`.

  Once Q-DQ adds `cause`, the UI should read it.
- **Not covered:** a held **OBD unblock** dropped by a restart has no outcome receipt, in locd or in the mock. Its ticket reads `CLOSED · NOT CONFIRMED`.

## W4: no clipped or wrapped numbers (235a789, fit fix in 00d8163)

**Criterion:**
- on live C at 1920, 1440 and 1280, no element containing a digit has `scrollWidth > clientWidth`;
- no line holds a lone number;
- F1's receipt range renders in full.

**Measured on live C, Screen and X-ray at each size:**
- every element containing a digit, and every ancestor that hides overflow, was checked;
- every `.ll-nw` / `.ll-num` segment (31–52 per view) was checked for line splits.

| View size | Clipped | Split segments |
|---|---|---|
| 1920×1080 | 0 | 0 |
| 1440×900 | 0 | 0 |
| 1280×720 | 0 | 0 |

The same checks before the change, at 1920: 8 clipped (including `#43–#548` shown as `#43–#54`) and 9 wrapped.

- **F1 now reads in full:** `598 receipts · 2 nights · #43–#2245` (scrollWidth 273 = clientWidth 273).
  - C's ledger has grown since DQ-1. The same rendering applies to `#43–#548`.
- **Changes:**
  - tabular digits across the shell;
  - counts of 10,000 or more are compact (`72.9k`), with the exact value as a title;
  - uptime in h m;
  - `Segs` segments wrap only between each other;
  - facts rows wrap instead of ellipsizing;
  - AI-step subs wrap under their title;
  - a collapsed insight row stops before its first number (full text on expand), so no number is cut.
- **Fit regression, found and fixed:**
  - At 235a789 the wrapped facts rows made the live X-ray 1085 px tall at 1920×1080. It was 1080 at f79004c and c76cf05, measured with the same harness.
  - 00d8163 tightens the facts list. The live X-ray is back to 1080, and the W4 probe still finds 0 clipped and 0 split.
- **Shots:** `w4-before-liveC-*`, `w4-final-liveC-{driver,xray}-{1920,1440,1280}.png`.

## W5: source-aware footer and claim removals (d7c8b34)

**Criterion:**
- no "Values are illustrative" on live data;
- remove "or phone", "parked", "sent to emergency services" and "(A/B only)";
- drop the 🛡 emoji.

**Measured** on the rendered text plus every `aria-label`, both views:

| Source | Footer (Screen) | Forbidden hits |
|---|---|---|
| Live C | "Counts, receipts and timings come from QNX · BLE, OBD and GNSS inputs are simulated · QEMU timings are emulated · Applies where QNX owns GNSS · Prior art…" | None |
| Mock | "Mock data: values are illustrative · BLE, OBD and GNSS are simulated · Prior art…" | Only the intended "illustrative" |

- **Phone:** the only "phone" left is the X-ray BLE tag name `driver-phone`, which is data, not a claim.
- **Emoji:** the 🛡 is replaced by an original `ShieldIcon`; 4 SVGs render in the client cards.
- **Grep:** `grep -rn parked src mock/d7.ts` finds only the contract field `HistoryRecord.parked` in `types.ts`, which is not shown in the UI.
- **SOS wording:**
  - "Emergency SOS (simulated)" is used on the Screen (crash card, SOS-ready line, subheadline) and as the X-ray recipient.
  - X-ray `_RESMGR_NOREPLY` text says "held" / "reply-blocked" instead of "parked".
- **Screen footer note and toggle aria-label:** "the car's centre display (simulated in a browser)".
- **Dead code removed:** 7 unimported components plus `historyAnalysis.ts` and `styles.css`. They carried stale claims (ARCH-12).
- **verify-criteria now:**
  - forbids "parked", "emergency services", "or phone", "(A/B only)" and 🛡 in rendered text;
  - forbids "illustrative" on live targets.
- **Shots:** `w5-mock-{driver,xray}.png`, `w5-mock-driver-crash.png`, `w5-liveC-{driver,xray}.png`.

## W6: truthful records (63c7c11)

**Criterion:**
- in the discovery state, no Recent-records row shows today's clock with "synthetic";
- at least 3 of 4 rows are live;
- no `syn@` text is visible.

**Measured** on the mock after `discover_demo`:
- **Records:** 3 live rows, plus `— · Synthetic week · 47 simulated overnight records, labelled`. The summary row has no clock.
- **Rows that pair "synthetic" with a clock:** 0.
- **`syn@` visible anywhere:** false.
- **X-ray tickets:** a seeded poll shows `synthetic · 1 night ago · 01:44`. The ticket's own time stays the true signing time.
- **Shots:** `w6-driver-discovery.png`, `w6-xray-discovery.png`.

## W7: one count and one vocabulary (6835a97)

**Criterion:**
- the tracker count is equal in the lamp, badge and rail;
- Armed / Ready is unified.

**Measured:**

| State | Lamp | Badge | Compact rail | X-ray FLAGGED chips |
|---|---|---|---|---|
| Mock discovery | 2 | 2 | — | 2 |
| Mock Unfollow | 2 | — | 2 | — |
| Mock after block | 1 | — | 1 | — |
| Live C | 2 | 2 | — | 2 |

- **SOS lamp:** "Ready" in every state that isn't Released.
- **Vocabulary:** none of these appear on screen: Armed, Car console, tap Unfollow, 1 nights, 1 days, by the guardian.
- **Changes:**
  - `flaggedDeviceCount()` is the one count;
  - the badge reads `◆ 2 DEVICES FLAGGED` (F1 stays in the card body);
  - "refused by your car" in both views;
  - records actor "In-car control";
  - "turn on Unfollow";
  - singular night/day/trip/rule;
  - rule text is capitalised after its prefix is stripped (AUD-06).
- **Shots:** `w7-mock-driver-discovery.png`, `w7-mock-driver-unfollow.png`, `w7-liveC-{driver,xray}.png`.

## Open points and gaps

1. **QNX gaps** (no fields invented):
   - no build hash in `/api/state` (W1 uses the bundle's own hash);
   - no expiry cause (W3 infers it until Q-DQ lands);
   - no outcome receipt for an OBD unblock dropped by a restart.
2. **Vocabulary question for the Captain:** the records actor says "In-car control", following the Auditor and ruling 11, while action copy still says "in-car button". If one term is wanted everywhere, it is a one-line change.
3. **W8 fit is not done** (out of scope here). Measured scrollHeight at 1920×1080:

   | State | Height |
   |---|---|
   | Live C, Screen | 1080 |
   | Live C, X-ray | 1080 |
   | Mock X-ray: Sharing, discovery, Unfollow, restart, crash | 1080 each |
   | Mock X-ray: held request | **1184** |

   DQ-1 measured the held state at 1180 before these changes. W8 must fix it and re-measure every storyboard state.

# DQ-1 / DQ-3 results: W1–W13, review fixes F1–F3, DQ-2 MUSTs X1–X8 and SHOULDs 1–2 (web, `tt/web`)

- **Implementer:** tt-web-dq-impl-claude. **Date:** Dec 7, 2026.
- **Scope:** all web MUSTs W1–W13 of `docs/reviews/dashboard-quality/DQ-1-RULINGS.md`, the Captain's review fixes F1–F3, and the "in-car control" vocabulary ruling. Round 2 (F1–F3, vocabulary, W8–W13) starts at the section "Round 2" below.
- **Branch:** `tt/web`. `main` was merged first (fast-forward to f79004c).
- **Final build:** **73fce9e**, built with `npm run build:release` from a clean tree (F3).
  - Its live chip reads `LIVE · QNX · 73fce9e`, with no `-dirty`.
  - Every measurement in this file (W1–W13, F1–F3) was re-run on this build on Dec 7. The commit that adds this file changes no web source.
- **Bundle:** `dist/index.html` is 165.3 KB raw and 40.5 KB gzip (Vite), or 40.1 KB with `gzip -9`. The budget is 60 KB.
- **Idle animation:** none. W11 motion is one-shot and event-driven (see W11).

## How it was measured

- **Mock:** my own mock on **:8185** only. For W1 I stopped and restarted it by its PID.
- **Live target C** (http://localhost:9092): GET only.
  - Playwright serves **this build's** `dist/index.html` at C's origin, so every `/api` call (including SSE) is a real GET to C.
  - Every non-GET request is aborted and counted. The count was 0 in every run.
  - No ssh and no deploy.
- **Browser:** Chrome headless through `playwright-core`.
- **Measurement scripts:** in the session scratchpad (`pw/w1.mjs` … `pw/w12.mjs`, `f1.mjs`, `f2.mjs`, `fitall.mjs`, `fonts2.mjs`). They are not committed.
- **Screenshots:** `docs/reviews/dashboard-quality/shots/impl/` (gitignored).

## Gates (on 73fce9e)

| Gate | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run build:release` | Pass (40.51 KB gzip, hash `73fce9e`) |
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

## Round 2: Captain review fixes (after 4a3746e)

### F1: link-lost voids every verified or live claim (027cf87)

**Fix:**
- While the link is lost, both views get no verify result.
- Proof cards and the X-ray verify box read "no data (link lost)" instead of "Verified" / "intact".
- The restart card's "Serving" and tt_super's "respawned" read "— no data".
- The lamps were already covered by W1.

**Measured** (mock, Unfollow, both views, own mock hard-stopped), text matches for `✓ Verified | Signed log verified | Chain verified | intact | Running | Serving | respawned`:

| Phase | Screen | X-ray |
|---|---|---|
| Linked | Running, Signed log verified | Running, Signed log verified, Chain verified, intact |
| Link lost | **none** | **none** |
| Back | Running | Running, Chain verified, intact |

- After the restart the mock comes back fresh in Sharing, so no proof card shows.
- **Shots:** `f1-driver-link-lost.png`, `f1-xray-link-lost.png`.

### F2: glyph artefacts on the X-ray subtitle on live C (323c7c7)

**Cause:**
- Nothing is drawn over the subtitle: no element's box intersects it, and no notice is present.
- On live C the woff2 requests race the API bootstrap over QEMU user-mode networking and are reset (`net::ERR_CONNECTION_RESET` / aborted).
- JetBrains Mono stayed in `error`, and other faces swapped late. The W4 screenshot caught stale glyph tiles in the middle of a swap.

**Fix:** `main.tsx` re-requests every face that failed, as a `FontFace` with the same family and weight (4 tries, backing off).

**Measured on live C (GET only, 0 non-GET):**
- In 5 of 5 loads, every face ends up `loaded`, even though 1–4 font requests failed first in each load.
- The X-ray hero crop taken 1 s after load, after an X toggle, and at 3.5 s is byte-identical across all three (md5 `0c3d84a6…`) and clean.
- **Shots:** `f2-final2-1s.png`, `f2-final2-toggle.png`, `f2-final2-3s5.png`.

### F3: clean build hash (2701dff)

- `npm run build:release` (`TT_RELEASE=1`) refuses to build when web sources are uncommitted. Tested with a probe edit: "TT_RELEASE build refused".
- A plain `npm run build` still marks such a build `-dirty`.
- The `-dirty` chip in the earlier shots came from re-runs on a build with an uncommitted CSS change.
- The final build reads `LIVE · QNX · 73fce9e`.

### Vocabulary: "in-car control" everywhere (672e71f)

- All user-facing "in-car button" / "in-car confirm button" text now says "in-car control". This covers:
  - the pending sub-line and body;
  - the OBD unblock text;
  - the mode-lock tooltip and aria-label;
  - the EBUSY notice;
  - the X-ray held subline;
  - the mock console labels and its error.
- verify-criteria follows the new wording.
- This supersedes the D8 strings quoted in `CAPTAIN-DECISIONS-D0.md`, which still show the old wording.

## W8: fit 1920×1080 in every storyboard state; 1440×900 controls reachable (9aee418)

**Criterion:**
- 1920×1080 with no scroll in every storyboard state, both views;
- at 1440×900, Verify, Tamper, INJECT and the approved AI sentence are reachable without horizontal scroll.

**Fix:**
- The X-ray is exactly one viewport tall, so the receipts row and fault controls are always on screen.
- A column taller than its share scrolls inside itself. The harness counts that as a failure at 1920.
- The held box is one row plus one line.
- The referee band is compact while a request is held or the guardian has just restarted.
- A stale rejection collapses to one line (shared with W9).
- The AI sentence wraps below 1800 px instead of being hidden.
- Small spacing trims.

**Measured** (mock, 12 storyboard states: sharing, discovery, evidence, ai-rejected, discreet, unfollow, noncompliant, pending, tamper, restart, crash, obd-held; × Screen and X-ray):
- **1920×1080:** `scrollHeight` 1080, `scrollWidth` 1920, 0 px internal column overflow and the footer inside the frame, in all 24 of 24.
  - Before W8, the X-ray overflowed in the held (1184), restart (1112), crash (1094) and retry (1083) states.
- **1440×900:** `scrollWidth` 1440. Verify Chain, Tamper test, all four INJECT buttons and the approved AI sentence are inside the viewport in all 12 X-ray states.
  - Before W8, the AI sentence was `display: none` and the controls were below the fold.
- **Overall:** fit harness, 0 of 48 checks fail.
- **Live C** at 1920×1080: Screen and X-ray are both exactly 1080.
- **Shots:** `w8-final2-<state>-{driver,xray}.png`.

**Not done (SHOULD):**
- At 1440×900 the X-ray centre and right columns scroll inside themselves (97–244 px in centre, up to 321 px in right).
- The Screen at 1440×900 still scrolls the page in the evidence and obd-held states (963 / 964 px).

## W9: alert decay and priority (7df95ec)

**Criterion:**
- at most one red region outside the SOS card at the crash beat;
- stale rejection, refusal and EACCES moments decay after their window;
- a held request outranks an old rejection for the headline.

**Fix:**
- A held request outranks every moment older than 5 s.
- Only the moment holding the headline keeps alert styling:
  - an outranked rejection becomes "Earlier: …";
  - the copy-tamper callout and verify title go neutral;
  - the tamper ticket stays red for its 60 s window only.
- The uid 200 EACCES chip is red only while the request it refused is still held (at most 20 s), then becomes an "Earlier: … confirm refused (EACCES)" line.

**Measured** (storyboard order on the mock, 1920×1080):
- **Crash beat:** red borders or backgrounds come only from the SOS card and its chain (crashd chip → locd SOS verdict → lane → sos client), plus 1 other element: the copy-tamper ticket, under 60 s old.
  - Before W9 there were 7 others: the EACCES chip, the rejection card, the tamper ticket, and others.
- **Held request:** the headline reads "Resume sharing is held at the gate until the car confirms." once the rejection is more than 5 s old.
- **EACCES chip:** after the request ends, the chip is gone and "Earlier: uid 200 confirm refused (EACCES) at …" is shown.
- **Shots:** `w9-final2-pending.png`, `w9-final2-crash.png`.

## W10: night-safe states (8d2aa55)

**Criterion:**
- a quiet selected segment;
- `:active` press states within 100 ms;
- the amber outline/fill split.

**Fix:**
- Selected segment: `surface-3` tint plus a 2 px border in the mode's meaning colour (amber outline for Sharing, green for Discreet and Unfollow), with a meaning-coloured icon and check. The style is the same in every state; X-ray segments and the view toggle follow.
- Exposure is outlined amber: the Location Out lamp, the carmaker tile icon and the top-bar MOCK DATA badge. Filled amber stays for check/act.
- `:active` press feedback is `scale(0.98)` plus `surface-2` with no transition; under reduced motion it is a tint only.

**Measured** (mock, Screen, 1920×1080):

| Check | Result |
|---|---|
| Selected segment background luminance | 0.015 |
| Selected segment against the page | 1.2:1 |
| Selected segment text contrast | 14.2:1 |
| `aria-pressed` | Unchanged |
| Elements with luminance > 0.5 over > 4,000 px² (Sharing, discovery, Unfollow, crash) | 0 |
| Amber fills in clean Sharing | 0, except the 4 px "solid = exact" precision line |
| Amber fills in discovery | Trackers lamp plus the three finding icons in the alert card |
| Press transform | `matrix(0.98…)` 19 ms after mousedown; `none` after release |

- **Kept on purpose:** the 4 px precision line, protected by "what must not change": precision line semantics.
- **Shots:** `w10-sharing.png`, `w10-discovery.png`, `w10-unfollow.png`.

## W11: motion within the binding rule (aaa0b53)

**Fix:**
- **Lamp ignite:** the old transition covered transform/opacity, but a lamp changes background, border and colour. Those now transition over 220 ms.
- **Tiles, tile icons, meters, tile words and mode segments:** their state colours transition over 200–240 ms.
- **Proof cards** settle in once: 240 ms, translate only, readable at t=0.
- **The refused count** settles once per change: 200 ms, keyed on its value.
- **Reduced motion:** all of it is off.

**Measured** (mock; a MutationObserver plus `getAnimations()` every frame):
- `unfollow_on` starts 41 one-shot transitions, all 200–300 ms, none infinite. Under reduced motion: 0.
- 25 s of normal traffic (Screen 15 s, X-ray 10 s):
  - no animation ran more than 496 ms after the last DOM change;
  - none started more than 50 ms after a change;
  - under reduced motion, nothing ran at all.

## W12: confirm acknowledgement (f560334)

**Fix:**
- QNX's `mode_request` / `obd_request` `committed` SSE event shows "Confirmed by the in-car control. Sharing resumed." (or Discreet), or "… Port device unblocked.".
- It appears in the hero's second line for 4 s.
- The trigger is the event, not the click's HTTP 200.

**Measured** (mock in-car confirm, uid 205):

| Commit | Shown after the confirm | Gone at |
|---|---|---|
| Mode, Screen | 7 ms | 4.03 s |
| OBD unblock, X-ray | 11 ms | 4.03 s |

**Shots:** `w12-mode-commit-driver.png`, `w12-obd-commit-xray.png`.

## W13: OFL licence text (73fce9e)

- `public/fonts/OFL-Barlow.txt` covers Barlow and Barlow Condensed; `public/fonts/OFL-JetBrainsMono.txt` covers JetBrains Mono.
  - Each holds the family's upstream copyright line plus the full OFL 1.1 text.
  - The body is byte-identical to a reference OFL 1.1 file.
- Vite copies both into `dist/fonts/`, and the mock serves them.
- `THIRD_PARTY_NOTICES.md` points to them.
- verify-criteria fails if either file is missing.
- **Copyright lines to confirm:** they were written from the upstream projects' OFL headers ("2017 The Barlow Project Authors", "2020 The JetBrains Mono Project Authors"). No upstream file was available offline, so please confirm them before submission.

## Open points and gaps

1. **QNX gaps** (no fields invented):
   - no build hash in `/api/state` (W1 uses the bundle's own hash);
   - no expiry cause (W3 infers it until Q-DQ lands);
   - no outcome receipt for an OBD unblock dropped by a restart (shows `CLOSED · NOT CONFIRMED`).
2. **SHOULD items not done:**
   - full 1440×900 X-ray fit without internal column scroll;
   - Screen fit at 1440×900 in the evidence and obd-held states;
   - 1920×720;
   - 390 px.
3. **Deployment:**
   - the OFL `.txt` files must be deployed with `dist/fonts/` to the target;
   - record only a `build:release` build, so the chip shows a clean hash.
4. **SOS chain at the crash beat:** W9 counts the crashd chip, the locd SOS verdict, the lane and the sos client as "the SOS card and its lane" (UIUX-04 wording). If the Captain wants those neutral too, it is a CSS-only change.

---

# DQ-3 batch: X1–X8 and SHOULDs (after `DQ-2-RULINGS.md`)

## Release measured

- **Release bundle:** **bd253d5**, built with `npm run build:release` from a clean tree.
  - Live C's chip reads `LIVE · QNX · web bd253d5`.
  - `dist/index.html` is 173.0 KB raw and 42.54 KB gzip (Vite), or 42.1 KB with `gzip -9`. The budget is 60 KB.
- **Everything below was re-run on that bundle** (Dec 8): the mock on :8185 serves the same `dist/`, and live C (:9092) was checked GET only with 0 non-GET requests.
  - X5 was re-checked by grep; its screenshots are from its own commits.
  - The scratchpad scripts were recreated after the Mac rebooted.
- **Branch:** `main` (1131cb4, DQ-2 rulings, DESIGN-SPEC v0.4) was merged into `tt/web` first, as fde0005.
- **Gates on bd253d5:**

  | Gate | Result |
  |---|---|
  | `npm run typecheck` | Pass |
  | `npm run build:release` | Pass |
  | `npm run verify` | `ALL ACCEPTANCE CRITERIA (W1–W27) PASSED` |
  | `npm run contract` | 21 passed, 0 failed |

  `contract/README.md` was not committed (it only changes a timestamp).

## Commits

| Item | Commits |
|---|---|
| X1 | 9281520 (+ 7bd9b85, comment wording) |
| X2 | 5f9c0ec |
| X3 | f7a3906 (+ bd253d5, OK `ledger_verify` events) |
| X4 | 59f82b9 |
| X5 | fc2e65f (+ ac56870, eyebrow on one line) |
| X6 | 938cab1 |
| X7 | fd758f2 |
| X8 | d1a16b3 |
| SHOULD 1 | ac644b2 |
| SHOULD 2 | 3e08cfd |

## X1: no hidden inner scroll at 1440×900 and 1280×800

**Fix:**
- The one-viewport X-ray (W8) now applies only at ≥1521 px width and ≥1000 px height, where everything fits.
- On laptops and short screens, columns take their natural height, so nothing scrolls inside a column.
- Density instead of overflow:
  - the referee band follows the schematic, so a tall right rail can't push the AI sentence below the fold;
  - the decorative eyebrow is hidden;
  - a 36 px boundary band;
  - recipient sub-lines hidden (name and counts kept);
  - tighter verdicts, tickets, strip and cards.

**Measured** (fit harness, 12 storyboard states × Screen and X-ray × 1920/1440/1280 = 72 checks; **0 fail**):
- **1440×900 and 1280×800 X-ray:**
  - 0 elements clip vertically anywhere on the page;
  - crashd, "MsgSendPulse · prio 40" and the approved AI sentence are fully inside the first viewport in every state;
  - Verify, Tamper and INJECT are reachable.
- **1920×1080:** exactly 1080, with 0 clipping, in all 24.
- **Live C on bd253d5:**
  - X-ray 1440×900 is exactly 900, with key items visible;
  - 1280×800 is 897 (page scroll, allowed);
  - 0 clippers at every size.
- **Page height at 1440×900 on the mock:**
  - tall moments (rejection card, held request, crash with both right-rail cards) scroll the page, 922–1103 px;
  - calm states fit at 900.

## X2: failed controls are never silent

**Measured on bd253d5:**

| Case | First notice | Final notice |
|---|---|---|
| Kill guardian, forced 500 | "Couldn't reach QNX: Kill guardian not applied (HTTP 500). Nothing changed." at 53 ms | same |
| Crash pulse, network error | "No response from QNX for Crash pulse; retrying…" at 51 ms | "…not applied (no response). Nothing changed." at 763 ms, after the W22 retry |

- **Link lost:** 9 of 9 visible X-ray POST controls are disabled with "Paused: no link to QNX…" in their title and `aria-description`.
- **At the X2 commit**, the Screen check found 3 of 3 such controls disabled.

## X3: the chain-verified count is fresh

**Fix:**
- Each new receipt runs a debounced live verify, at most one per 2 s.
- The result records the newest receipt on screen; until a newer check lands, the box reads "N entries · intact · as of #n".
- bd253d5 also routes OK `ledger_verify` SSE events through the same check. A second 60 s run before that fix found 1 unlabelled stale sample.

**Measured on bd253d5** (60 s Unfollow + retry storm, against the receipts on screen):
- 30 samples; 0 showed a count older than the newest receipt on screen without "as of";
- 11 samples were labelled "as of";
- worst on-screen lag 0; worst lag against the server ledger 1.

## X4: one HELD marker per request per view

**Measured on bd253d5** (visible elements holding ⧗, HELD or WAITING; held mode request): exactly 1 in each of Screen@1920, X-ray@1920, Screen@1440 and X-ray@1440.
- On the Screen it is the pending-panel chip.
- In the X-ray it is the locd banner "⧗ HELD · #n · NEEDS UID 205".
- At the X4 commit: a held OBD unblock shows 1 chip in the X-ray at each size, and the "Unblock requested" block on the Screen.

## X5: copy fixes

- **Simulated labels:** each simulator count on the Screen carries "(simulated)" on its own line (10 such strings in `DriverView.tsx`):
  - "9 trips over 4 days (simulated) · …";
  - "42 requests so far (simulated)";
  - the compact and "watching" lines.
- **X-ray:** the /dev/obd eyebrow reads "SIMULATED DEVICES".
- **Chip:** `LIVE · QNX · web bd253d5` on live C.
- **Link lost on mock data:** LINK LOST and MOCK DATA sit side by side, and the view toggle collapses to icons. At 1920/1440/1280 the last lamp stays left of the toggle and `scrollWidth` equals the viewport (`x5-mock-link-lost-*.png`).
- **Grep on bd253d5:** no "labelled" in UI strings; no "blocked only on confirm"; no patents in the Screen footer (`App.tsx`); the X-ray footer keeps them.

## X6: counter motion is rate-limited

**Measured on bd253d5** (20 s Unfollow + retry storm, `getAnimations()` every frame):

| View | Frames animating | Refused value updates on screen |
|---|---|---|
| Screen | 3.3 % (was 14.3 %) | 15 |
| X-ray | 7.6 % (was 66.4 %) | 14 |

- The count settles at most once per 5 s, for 160 ms.
- Packets spawn at most once per lane per 15 s.
- Burst ticks are static.

## X7: glance tier and type floor

**Measured on bd253d5** (8 states × both views × 1920/1440/1280):
- **Titles:** none over 30 characters (headline, alert, card, mode, pending titles and lamp values). Before X7, 7 were over, the longest 49.
- **Type:** 0 text elements under 13 px. Before X7, the retry chip and the laptop footer were 12 px.

## X8: the pending panel takes 3 lines

**Measured on bd253d5** (1920, text line boxes):
- 3 lines (title; instruction plus inline demo note; chip and time). It was 5.
- "Mock data: no QNX console is connected." appears only in the mock console strip, which sits 22 px below the mode control.

## SHOULD 1: 60 s event strip (Screen, 1920)

**What it is:**
- One mark per real SSE event: off-car sent and refused per recipient, plus car changes. Each mark is keyed by its SSE id.
- Marks are right-aligned, and nothing moves between events.
- A row with more than 28 marks shows "+N".
- When quiet it reads "No events in the last 60 s".
- Hidden at laptop sizes.

**Measured on bd253d5** (with a parallel SSE reader on the mock):
- "No events in the last 60 s" on load and 61 s after the last event.
- 20 s of the retry storm, sampled every 250 ms:
  - 0 marks moved without a new event;
  - 0 marks without a matching SSE id;
  - 0 strip animations.
- **Accounting:** every qualifying event in the window is a mark or counted in "+N":

  | Row | Events | Shown as |
  |---|---|---|
  | Carmaker app | 87 | 28 marks + "+61" |
  | Insurer | 15 | 15 marks |
  | Emergency SOS | 8 | 8 marks |
  | Your car | 1 | 1 mark |

- **Empty band under the left column at 1920:** 26 px in Sharing and 21 px in Unfollow (it was about 180).
- **Shots:** `strip-unfollow-storm.png`, `strip-quiet.png`.

## SHOULD 2: quiet-dark lamps

**What it is:**
- An unlit lamp shows only its glyph and title.
- Its value is visually hidden with `clip-path`; no `overflow` clipping is used.
- The value is still read by screen readers and kept in the title tooltip.
- With the link lost, all values stay visible.

**Measured on bd253d5:**
- In Sharing, Unfollow with trackers, and restart + crash: every unlit lamp hides its value and every lit lamp shows it.
- Link lost: all values are shown, including Guardian and Receipts "—".
- **Shots:** `lamps-sharing.png`, `lamps-unfollow.png`.

## Not done (DQ-3)

1. **SHOULD 3:** X-ray legibility for QNX engineers.
   - Not started: "tt_super FIFO 30 · death pulse → respawn", the in-car control → locd connector, and "OBD PID".
   - The connector needs new layout work that could not be finished and proven in this batch, so none of it is committed.
2. **SHOULD 4:** 1920×720 Screen fit. Not started.
3. **SHOULD 5:** 390 px Screen. Not started; the phone claim stays removed.
4. **Live C data after the reboot:** F1 reads "84 receipts · 7 nights · #27–#128" from QNX. This web build does not interpret that.
   - The BLE day counter's credibility belongs to Q-DQ (QNX).

# DQ-3b: fixes for the independent visual review (agy-dq3-visual §4, items 1–9)

- **Release:** `fc9a69d` (`npm run build:release` from the clean tree): `dist/index.html` 175.12 kB, **43.08 kB gzip** (budget 60 KB).
- **Checks:** `npm run typecheck`, `npm run verify` (W1–W27 all pass) and `npm run contract` (21/21) pass. The contract README's timestamp-only change was discarded.
- **Evidence:** Playwright (local Chrome, `deviceScaleFactor` 1) against the release build on the mock at port 8188. The files are in `docs/reviews/dashboard-quality/shots/dq3b/` (gitignored): `<n>-release-*.png`, `<n>-release.json`, `<n>-before-*` where a before shot exists, and the probe scripts in `probes/`.

| # | Commit | Fix | Measured on fc9a69d |
|---|---|---|---|
| 1 | `aba768c` | The mock console is in normal flow, never `position: fixed`. At 1920 it is the right rail's last item. At laptop widths it goes under the mode control when the full discovery alert fills the right rail. | Port-device-held and held-request at 1920, 1440 and 1280: 0 controls and 0 cards overlapped (before: Sharing and Discreet covered at 1920, all three segments at 1440). 1920 still fits (`scrollHeight` 1080). Held-request at 1440 fits (900). |
| 2 | `52267dc` | Below 1800 px the rejection card spans the referee band in two columns (wording, then reasons), three lines each. Every reason still wraps in full. | 1440×900 with the card open (Sharing, Unfollow, Crash): `scrollHeight` 900 (was 989). Verify Chain, Tamper test, INJECT and the approved AI sentence are all inside the viewport. |
| 3 | `fc45664` | W9: a rejection holds the headline for at least 5 s. After that, a held request, an active refusal burst (4 or more refusals in 10 s) or a newer mode change takes the headline, and the red card decays to "Earlier: …". | **Refusal storm:** gave way at 5.5 s to "The carmaker app keeps retrying". **Mode change at 2 s:** gave way at 5.5 s. **Mode change at 7 s:** gave way within 0.6 s. **Held request:** gave way at 5.6 s. **No change:** decays at 20.2 s, as before. |
| 4 | `c19d592` | The laptop X-ray summary strip adds "simulated" to the OBD and BLE findings. | 1440 and 1280: "42 req · pid gps · simulated" and "9 trips · 4 days · simulated". The strip stays 67 px; 1440 still fits. |
| 5 | `ed77f48` | Packets were already throttled to at most one per lane per 15 s (stricter than the 1 s cap). While a refusal storm is active, packet replays are also absorbed. Values still render immediately. | 20 s retry storm: X-ray **2.5 %** of frames animating (worst 2.2 s window 7.58 %); Screen 2.5 %. The only animation left is the 160 ms count settle. In Sharing, packets still animate (4 in 17 s). |
| 6 | `3203052` | With the link lost at 1920 the toggle labels and the X keycap stay. The right slot keeps its width, so the lamps don't move. | 1920, both views: labels and keycap visible; the last lamp stays at x = 1201; 129 px gap to the toggle; no horizontal scroll. |
| 7 | `9bfcfe7` | `sos` and `FIFO 35` get a 6 px gap, and `MsgSend →` no longer wraps. The narrow cards use 7 px side padding at 1320 px and below. | 1280 (Unfollow and Crash): 6 px gap (was 0); `MsgSend →` on 1 line (was 2); 0 cards overflow. |
| 8 | `0778787` | Counts and nouns agree in number: refusals (tile and proof), locations sent, BLE trips, port requests, and verified entries, in both views. | Caught at refused = 1: "1 attempt refused" and "1 attempt refused by your car" on both the Screen and the X-ray. The plural-bug regex finds 0 matches. |
| 9 | `fc9a69d` | Verify Chain is disabled while the link is lost. It uses the shared link-lost reason in its title and `aria-describedby`. | Link lost: all 7 X-ray controls are disabled with the same reason. After reconnecting, all are enabled again. |

**Not met or caveats:**
- **Port-device-held still scrolls at laptop sizes**, because the full discovery alert and the console both need room:
  - 1440×900: `scrollHeight` 1009;
  - 1280×800: 1020;
  - this fit is SHOULD; no control is covered.
- **Toggle labels at 1440 and 1280:** with LINK LOST + MOCK DATA showing, the toggle still collapses to icons. There isn't enough room: the gap is 73 px and 32 px. Item 6 is fixed at 1920 only.
- **INJECT at 1280×800** in Sharing with the rejection card sits 5 px below the fold. Page scroll is allowed at 1280 (X1).

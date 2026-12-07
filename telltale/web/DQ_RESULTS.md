# DQ-1 results: W1–W13 and review fixes F1–F3 (web, `tt/web`)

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

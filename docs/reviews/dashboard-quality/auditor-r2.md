# DQ-2 round 2: Principal QNX Technical Auditor

- **Reviewer:** `tt-principal-auditor-claude` (role key `auditor`)
- **Date:** Dec 7, 2026
- **Build under review:** `tt/web` @ `13b47c4`, from the worktree `QNX-hackathon-worktrees/web`. My own `vite build` to scratch is byte-identical to `dist/index.html`, and the chip reads `LIVE · QNX · 13b47c4`.
- **Mock:** my own mock on **:8182**, run from the worktree. I hard-stopped it twice for W1 (each time I checked its PID and `PORT=8182`); it is stopped now.
- **Live target C (:9092), GET only:**
  - Playwright served the new `dist/index.html` and fonts at C's origin;
  - every `/api` call and the SSE stream were real GETs to C;
  - **non-GET requests aborted: 0**.
- **Screenshots:** `shots/auditor/r2/` (gitignored): 26 storyboard frames at 1920, `liveC-newbuild-*`, `w1-link-lost-*`.
- **How I used the implementer's evidence:** I treated `DQ_RESULTS.md` as claims to test. Everything below is my own measurement unless it is marked "code read".

## 1. Verdict: **STRONG** (up from ADEQUATE; mean 5.8 → 7.1)

**What earns STRONG.** The four truthfulness defects that sank round 1 are fixed, and I measured each fix:
- **Link loss is now visible.** The banner appears in 54 ms, Guardian and Receipts show "—", and the page carries 0 "verified" or "running" claims while the link is down.
- **The Receipts lamp is honest.** It never reads "Verified" without a real verify result.
- **HELD chips close.** The ticket reads `EXPIRED · SIGNED ON RESTART · #81`.
- **The phone claim is gone.**

**Overclaims and fit.**
- Every round-1 overclaim is gone from the rendered text: "parked", "emergency services", "or phone", "(A/B only)", 🛡, "illustrative" on live.
- The 1920×1080 frame fits in 26 of 26 state × view combinations I captured.

**Performance is still excellent:**
- 40.1 KB gzip;
- no long tasks at 1× or 4× CPU;
- 0 animations under reduced motion;
- AA contrast on 1,533 of 1,533 text nodes.

**Why not EXCEPTIONAL:**
- the "Chain verified · N entries" count still goes stale (54 entries shown next to head #81);
- the BLE simulator's "881 days" on a 42-hour target is visible in a live frame;
- the AI moment is still unproven on live, and the QNX `parked` vocabulary fix (Q-DQ) has not landed;
- a few copy and redundancy nits.

## 2. Scores (delta against my revised round-1 scores in `auditor-challenge.md`)

| # | Area | R2 | Δ | Evidence (my measurement) |
|---|---|---|---|---|
| 1 | Visual sophistication | 8 | +1 | Night-safe selected segment: bg `rgb(27,34,40)` with an amber border (`1920-02-discovery-driver.png`); outline vs fill amber split; own SVG shield |
| 2 | Authenticity | 6 | +1 | "Centre display" framing and lamps that ignite. Still web-dashboard structure; the Screen at 1280×720 is 842 px tall on live C |
| 3 | Layout, hierarchy | 7 | +1 | 1920: `scrollHeight` 1080 and 0 px inner overflow in 26/26. Live C at 1440×900: Screen and X-ray both exactly 900 |
| 4 | Telemetry | 7 | +1 | Live C, new build: 0 clipped digit elements at 1920, 1440 and 1280; F1 shows `#43–#2245` in full. Marked down for the stale chain count (§4) |
| 5 | Motion | 7 | +2 | 51 one-shot starts, 200–300 ms, on state changes. 0 under reduced motion. Live idle: 0 % of frames animating |
| 6 | Warnings and status | 7 | +3 | Link-lost in 54/55 ms; tri-state Receipts lamp; at the crash beat, the only red outside the SOS chain is one tamper ticket under 60 s old |
| 7 | Cognitive load, a11y | 7 | +1 | 0 of 1,533 text nodes below AA; every control reachable by keyboard; 3 px focus ring; 0 unnamed controls. Insight rows still 17 px tall |
| 8 | QNX integration, performance | 8 | +1 | 40,110 B gzip; FCP 24–76 ms; toggle p50 45 ms; 0 long tasks; heap 2.6→3.8 MB over 2 min. Idle CPU rose from 0.4–0.8 % to 1.1–1.6 % (still low) |
| 9 | Consistency | 7 | +2 | One count (lamp 2 = badge 2, live and mock); vocabulary unified; about 2,700 lines of dead code deleted |
| 10 | Innovation, impact | 7 | 0 | Unchanged. The AI beat is still unproven on live (AUD-02) |

## 3. W1–W13 against their acceptance criteria

| W | Result | My evidence |
|---|---|---|
| W1 freshness and link-lost | **PASS** | Chip `LIVE · QNX · 13b47c4` on live C; `MOCK DATA` on the mock. SIGKILL of my mock: `data-link=lost` after **54 ms** (Screen) and **55 ms** (X-ray); text "LINK LOST · last data 21:37:27"; lamps `GUARDIAN —`, `RECEIPTS —`; **0** matches for Verified / intact / Running / Serving / respawned in both views. It clears 107 ms after I restarted the mock (node boot included). Screenshot `w1-link-lost-xray.png` shows the view dimmed and greyscale |
| W2 Receipts tri-state | **PASS** | Verify aborted: `Checking…` ×7, then `Unknown` ×53, then `Verified` ×7. The last "Verified" came from an SSE `ledger_verify ok:true` that the mock emitted, which is the same event `tt_super.c:482` sends. That is a real verify result, not a default. Delayed 3 s: `Checking…` ×29, then `Verified` |
| W3 HELD closes | **PASS** (see N3) | Held, then `kill_guardian`: the ticket reads `EXPIRED · SIGNED ON RESTART · #81` and the notice "The guardian restarted, so the held request was signed as expired. Nothing changed." That matches AUDIT-confirm F8. 0 HELD markers after every outcome (states 06, 07, 12) |
| W4 no clipped numbers | **PASS** | New build on live C at 1920, 1440 and 1280, both views: **0** digit-bearing elements with `scrollWidth > clientWidth` under clipping. `598 receipts · 2 nights · #43–#2245` in full |
| W5 source-aware claims | **PASS** | Rendered text in 26 mock frames + 6 live frames contains no "parked", "emergency services", "or phone", "(A/B only)", 🛡 or `syn@`. Live footer: "Counts, receipts and timings come from QNX · … simulated · QEMU timings are emulated · Applies where QNX owns GNSS". `grep parked src mock/d7.ts`: only `types.ts:100` (a contract field, not shown) |
| W6 truthful records | **PASS** | Discovery: 3 live rows plus "— · Synthetic week · 47 simulated overnight records, labelled". There is no clock on the synthetic row. X-ray tickets read `synthetic · 1 night ago · 01:44` |
| W7 one count | **PASS** | Live C: lamp "2 flagged" = badge "◆ 2 DEVICES FLAGGED". SOS lamp "Ready"; "Armed" is absent everywhere |
| W8 fit | **PASS** | 1920×1080: 13 states × 2 views, `scrollHeight` 1080, `scrollWidth` 1920, inner overflow 0. 1440×900: Verify and Tamper bottom at 827, INJECT at 890 (≤ 900). The approved sentence is present, unclipped (`scrollWidth` 641 = `clientWidth` 641), at 1920, 1440 and 1280 |
| W9 decay and priority | **PASS** | Crash beat, Screen: 5 red regions, all SOS (tile, icon, card, badge, pill). X-ray: 6 = the SOS chain (verdict, client card, crashd chip, card, badge) + 1 tamper ticket under 60 s old. The EACCES chip was red only while its request was held (`XrayView.tsx:185`, 20 s), then became "Earlier: uid 200 confirm refused (EACCES) at 21:28:04" |
| W10 night-safe | **PASS** | Active segment bg `rgb(27,34,40)` with an amber outline. Press: `matrix(0.98…)` read 29 ms after mousedown, `none` after release. `:active` rules: 2 |
| W11 motion | **PASS** | Without reduced motion: 51 transition or animation starts, all 0.20–0.24 s (lamp 0.22 s; tile and icon 0.24 s; segment 0.20 s; `ll-settle` 0.24 s). With it: 0. Live idle (Sharing): 0 % of frames animating over 20 s. No `infinite` |
| W12 confirm acknowledgement | **PASS** | After a uid-205 mock confirm: "Confirmed by the in-car control. Discreet resumed." (code read: it is triggered by the SSE `committed` event) |
| W13 OFL | **PASS** | `dist/fonts/OFL-Barlow.txt` and `OFL-JetBrainsMono.txt` ship, and the mock serves them (HTTP 200). They contain the OFL 1.1 text. The upstream copyright lines still need confirming before submission (implementer's note; not verifiable offline) |

**Result: 13 of 13 PASS. No FAIL.**

## 4. My round-1 MUST items

| Item | Status | Evidence |
|---|---|---|
| AUD-01 "parked" | **Fixed (web) / OPEN (QNX)** | Not present in any rendered text. The mock AI text now reads "reached the cloud overnight". **`vocab.h` still allows "parked"** on `main` and on `tt/web` (`grep -c '"parked"'` = 1). Q-DQ must land before any recorded AI call (Ruling 7) |
| AUD-02 AI moment mock-only | **OPEN (process)** | The UI is ready: the LIVE chip is in the same frame. Live C still has no `source:"ai"` insight. The gate in Ruling 8 stands |
| AUD-03 live provenance and footer | **Fixed** | Chip and source-aware footer (W1/W5) |
| AUD-04 build stamp | **Fixed in the build / pending deploy** | Hash chip present. Live C still serves the round-1 bundle (144,670 B) until the Dec 9 deploy |
| AUD-05 one count | **Fixed** | W7 |
| AUD-06 copy | **Fixed** | Live: "This car's location went…"; a `plural()` helper (`AiInsights.tsx:135-157`); no "1 nights" |
| AUD-11 wording | **Fixed, one residue** | "Emergency SOS (simulated)" and no "(A/B only)". Residue: "logged, flagged; blocked only on confirm" is still in the X-ray OBD row (N5) |

## 5. New defects and remaining regressions

| ID | Sev | Finding (evidence) | Fix |
|---|---|---|---|
| N1 | MINOR | **The chain count still goes stale.** Text in states 08–13: "✓ Live chain: 54 entries intact" and "54 entries · intact" while the receipts head is #64–#81. It was AUD-07 (SHOULD) and is unchanged. It is the one remaining "verified N" that isn't current | Re-verify on each ledger sync, at most every 2 s, or show "checked hh:mm:ss" |
| N2 | MINOR | **Idle cost doubled.** Live C with the new build: CPU 1.14 % (Screen) / 1.58 % (X-ray), 4.2–4.3 style recalcs/s. The old bundle measured 0.42 % / 0.76 %. Still low, and no idle animation (0 % of frames) | Optional: profile the 500 ms `uiTick` re-render against the new transitions |
| N3 | MINOR | **Three HELD markers for one request** in the X-ray: "⧗ HELD IN LOCD", "⧗ 1 REQUEST HELD", "⧗ HELD · NEEDS UID 205" (`04-held` text). They are not stale, just redundant. The ARCH-03 text said "at most one HELD chip"; its intent (no stale chips) is met | Keep the ticket tag; make the others plain text |
| N4 | MINOR | **Event-rate motion in a refusal storm.** `ll-settle` runs on every refusal count change: in the Unfollow retry storm, 14 % of Screen frames and 61 % of X-ray frames are animating (packets + settle). This is within Ruling 2 (event-driven, not faster than events), but it is peripheral motion on a glance display | Coalesce `ll-settle` to at most 1 per 5 s per element |
| N5 | MINOR | Copy: "47 simulated overnight records, **labelled**" (the word is meaningless to a driver); "blocked only on confirm" is ambiguous next to the uid-205 confirm; in link-lost, the corner banner takes the `MOCK DATA` slot, so a dimmed mock frame loses its mock label | "Synthetic week · 47 simulated overnight records"; "blocked when you confirm"; keep `MOCK DATA` next to the banner |
| N6 | MINOR (QNX-side) | **BLE "1983 trips over 881 days"** on a target up 42 h 40 m (live C, `liveC-newbuild-1920-driver.png`). The simulator's day counter runs about 20× real time. It is labelled simulated, but a judge will notice | QNX ticket: slow `ble_sim` days to real time or start them at a fixed synthetic value. Record on a freshly booted target in the meantime |

**Not regressions (checked):**
- no new trademark or emoji;
- no external URL in the bundle (only `w3.org` namespace strings);
- no CDN; the fonts and OFL files are local;
- reduced motion: 0 starts;
- no long tasks;
- heap bounded (2.59→3.77 MB over 2 min of mock SSE);
- all 7 Screen and 13 X-ray controls reachable by keyboard, with a visible ring;
- 0 unnamed controls in the AX tree.

## 6. The gap to EXCEPTIONAL (at most 5 items that fit before the Dec 11 freeze)

1. **N1, the current chain count (S).** Accept: during 60 s of Unfollow, the verify-box `N entries` ≥ head seq − 2, or it shows a check time.
2. **Prove the AI beat live (M, process plus Q-DQ).** Land `parked` out of `vocab.h`, run the real explainer against the recording target, and capture a `source:"ai"` insight in the same frame as `LIVE · QNX · <hash>`. Otherwise cut the beat (Ruling 8).
3. **N6, a believable BLE counter (S, QNX), or a fresh-boot recording.** Accept: `days` ≤ ceil(uptime / 24 h) + seed.
4. **Copy and redundancy polish: N3 + N5 (S).** Accept: 1 HELD chip per request; no "labelled"; `MOCK DATA` stays visible during link-lost on the mock.
5. **Deploy and freeze check (S).** Deploy the `build:release` bundle to C and A. Accept: the live chip hash equals `git rev-parse --short HEAD` of the frozen tree, and the bundle served by C is byte-identical to `dist/index.html`.

The SHOULD items (full 1440 X-ray fit without inner scroll, 1920×720, 390 px, 24 px insight rows, an `X` shortcut that can be turned off, polling and gzip) stay SHOULD. None of them blocks STRONG.

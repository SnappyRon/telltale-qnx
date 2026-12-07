# DQ-2 · UI/UX review r2 (Principal UI/UX Designer, `uiux`)

- **Reviewed:** `tt/web` @ 13b47c4, worktree `QNX-hackathon-worktrees/web`. `dist/index.html` is 165,321 B raw and **40,110 B gzip -9** (budget 60 KB). The build chip reads `13b47c4`.
- **Mock:** my own mock on **:8183**, run from the worktree with `MOCK_AUTOPLAY=0`. For W1 I SIGKILLed it by its own PID, restarted it, and then stopped it.
- **Live C (:9092):** GET only. Playwright served the *worktree* `dist/index.html` and fonts at C's origin, so every `/api` and SSE call was a real GET to C. Non-GET requests: **0**.
- **Evidence:**
  - screenshots in `docs/reviews/dashboard-quality/shots/uiux-r2/`;
  - I re-ran my round-1 Playwright pass unchanged (contrast, type, targets, scroll and animations on 58 captures), plus my own scripts for W1–W12 (measured values below).
  - I treated `DQ_RESULTS.md` as claims and re-measured everything I cite.

## 1. Verdict: **STRONG** (6.8 / 10, up from 5.7)

- **What changed.** This is a real step up, not a checklist pass:
  - the white glare slab is gone;
  - lamps now ignite;
  - the X-ray fits the video frame in every state;
  - the screen tells the truth when the link drops, before verify, and after a restart;
  - numbers survive real QNX magnitudes;
  - the vocabulary is consistent.
- **Not EXCEPTIONAL.** The Screen composition is unchanged. It still has 180 px of dead band under the mode control at 1920, a 1218 px-wide records table, and no time dimension in the telemetry. At 1440 (a judge's laptop) the X-ray now hides 97–321 px inside invisible inner scroll regions, so content is cut mid-element at the frame edge.

## 2. Scores (round-1 values in brackets)

| # | Area | R2 | Δ | Evidence |
|---|---|---|---|---|
| 1 | Visual sophistication | **7** | +1 (6) | Quiet selected segment (bg `rgb(27,34,40)` + 2 px green border); MOCK badge outlined; 0 elements with luminance > 0.5 over > 4,000 px² (measured, Sharing and Unfollow). Dead band persists (`D-unfollow-1920.png`, y 856–1035) |
| 2 | Authenticity vs cockpits | **6** | +1 (5) | Press feedback, night-safe states, and signal-validity dimming on link loss (`W1-link-lost-driver.png`) are real cockpit techniques. Still a 16:9 page: 1920×720 Screen is 916 px tall |
| 3 | Layout, type, hierarchy | **6** | 0 (6) | 1920 now fits everywhere (18/18). But 20 font sizes are still in CSS, the records grid is unchanged, and at 1440 the X-ray clips `crashd` and the guardian text mid-line (`X-unfollow-1440x900.png`) |
| 4 | Telemetry and data-vis | **7** | +1 (6) | Live C with the new bundle: 0 clipped digit elements at 1920, 1440, 1280 and 720; F1 `598 receipts · 2 nights · #43–#2245` in full; tabular digits; synthetic rows honest. No trend or timeline yet |
| 5 | Motion | **7** | +3 (4) | `unfollow_on` starts 42 one-shot transitions of 200–240 ms, 0 infinite; 0 running more than 1 s after the last mutation (20 samples); 0 under reduced motion; `:active` press is `scale(0.98)` measured 30 ms after mousedown |
| 6 | Warnings, alerts, status | **7** | +1 (6) | Receipts lamp: verify aborted gives `Checking…` → `Unknown`, never "Verified". LINK LOST in 104 ms, cleared 102 ms after the mock is back. A held request beats a rejection after 5.0 s (measured each second) |
| 7 | Cognitive load and a11y | **6** | 0 (6) | 0 contrast failures again (58 captures). Remaining: the retry chip is 12 px, the footer is 12 px at ≤ 1320, the pending panel is still 5 lines, and hidden inner scroll at 1440 has no visible affordance |
| 8 | QNX integration, perf, responsiveness | **7** | +1 (6) | The new bundle on live C is clean at four sizes, 40.1 KB, idle quiet. 390 Screen is still broken (`scrollWidth` 544), but the claim is gone (`centre display`), so it is no longer dishonest |
| 9 | Consistency and detail | **7** | +2 (5) | Lamp, badge and rail all show 2; "Ready" everywhere; "in-car control"; "1 night"; no 🛡. Leftovers: "pid gps", "blocked only on confirm", the hmi_button connector (spec D2) |
| 10 | Innovation and demo impact | **8** | +1 (7) | `LIVE · QNX · <hash>`, the link-lost state and "Confirmed by the in-car control" turn honesty into something visible. The Screen → X → X-ray beat lands |

## 3. W1–W13 against the acceptance criteria (my measurements)

| # | Result | My evidence |
|---|---|---|
| W1 | **PASS** | Mock SIGKILL: LINK LOST shows in 104 ms; Guardian `—`, Receipts `—`; no "Verified" or "Running" text anywhere; 0 running animations; it clears 102 ms after the first 200. Live chip `LIVE · QNX · 13b47c4` at all four sizes (`W1-link-lost-*.png`) |
| W2 | **PASS** | Route-abort on `/api/ledger/verify`, 60 samples: only `Checking…` and `Unknown` were seen (`W2-verify-blocked.png`) |
| W3 | **PASS** | Request → `kill_guardian`: ticket `#21 MODE-REQUEST … EXPIRED · SIGNED ON RESTART`; notice "The guardian restarted, so the held request was signed as expired. Nothing changed." Notice box `[396,152,1056,18]` vs headline `[396,116,1056,32]`: no overlap. 0 HELD chips afterwards (`W3-restart-expired-*.png`) |
| W4 | **PASS** | Live C, new bundle, Screen and X-ray at 1920×1080, 1440×900, 1280×800 and 1920×720: 0 elements with a digit and `scrollWidth > clientWidth` under hidden overflow; F1 range in full |
| W5 | **PASS** | Live C rendered text at four sizes: 0 hits for illustrative / parked / emergency services / or phone / (A/B only) / 🛡 / Armed / 1 nights. The mock footer keeps "Mock data: values are illustrative" (intended) |
| W6 | **PASS** | Discovery: records show 3 live rows plus `— · Synthetic week · 47 simulated overnight records, labelled`; X-ray tickets show `synthetic · 1 night ago`; no `syn@` text (`D-discovery-evidence-1920.png`) |
| W7 | **PASS** | Lamp "2 flagged" = badge "◆ 2 DEVICES FLAGGED" = rail "2 devices flagged"; X-ray shows 2 FLAGGED chips; SOS "Ready" in lamp, tile and X-ray |
| W8 | **PASS** | 9 states × 2 views at 1920×1080: `scrollHeight` 1080 and 0 px inner overflow, all 18. At 1440×900: Verify, Tamper and all INJECT buttons are inside the viewport in all 9 X-ray states. The AI sentence is reachable, but only via a hidden inner scroll (see N1) |
| W9 | **PASS** | Crash beat red regions: the SOS card and its chain (verdict, client, crashd chip, badge), 1 tamper ticket under 60 s old, plus the hovered fault button (pointer artefact). The EACCES chip has become an "Earlier:" line, and the rejection reads "Earlier: 1 AI answer rejected" (`W9-xray-crash.png`). Held vs rejection: the headline switches at 6.0 s |
| W10 | **PASS** | Selected segment luminance about 0.015 with a 2 px meaning border; amber fills in clean Sharing: only the 4 px precision meter (protected); `:active` within 30 ms; `aria-pressed` kept |
| W11 | **PASS** | Lamp ignite now transitions background, border and colour over 220 ms; 42 transitions of 200–240 ms; 0 infinite; idle 0; reduced motion 0. One `ll-stage-enter` started 50 ms or more after a mutation (the view-mount animation; harmless) |
| W12 | **PASS** | After the mock in-car confirm, the hero line reads "Confirmed by the in-car control. Sharing resumed." (`D-confirmed-1920.png`). Expiry notice: on at 15.0 s, off at 19.1 s (same sampling as round 1) |
| W13 | **PASS** | `dist/fonts/OFL-Barlow.txt` and `OFL-JetBrainsMono.txt` exist and the mock serves them (200). The upstream copyright years still need human confirmation, as the implementer says |

## 4. My round-1 MUST items

| ID | Status | Note |
|---|---|---|
| UIUX-01 fit | **Fixed** at 1920 | 1440 full fit is SHOULD per the ruling; the inner-scroll approach has a cost (N1) |
| UIUX-02 records | **Fixed** | |
| UIUX-03 motion | **Fixed** | Within the binding rule |
| UIUX-04 decay | **Fixed** | |
| UIUX-05 phone / 720 | **Claim removed** (ruling) | Layouts not done (SHOULD): 390 Screen `scrollWidth` 544; 1920×720 Screen 916 px |
| UIUX-06 vocabulary | **Fixed** | |
| UIUX-07 numbers | **Fixed** | |
| UIUX-08 commit notice | **Fixed** | |
| UIUX-09 segment (upgraded to MUST) | **Fixed** | |

SHOULDs still open:
- UIUX-11: the pending panel is still 5 lines, and "Mock data: no QNX console is connected" still sits in it (`D-pending-1920.png`).
- UIUX-14: the retry chip and the ≤ 1320 footer are still 12 px.
- UIUX-15: patent numbers are still in the Screen footer.
- UIUX-17: no hmi_button connector into locd (spec D2), and 1280 process chips still wrap.

## 5. New defects or regressions introduced by the changes

| # | Sev | Defect | Evidence |
|---|---|---|---|
| N1 | **SHOULD-high** | **Hidden inner scroll at 1440×900 and 1280×800 X-ray.** W8 made the X-ray exactly one viewport tall, so the centre and right columns now scroll internally (centre 97–146 px, right up to 321 px at the crash beat; centre 198 px at 1280 on live C). With macOS overlay scrollbars there is no cue: `crashd FIFO 40` is cut in half at the receipts edge and the guardian sentence stops mid-line. Round 1 scrolled the page, which was at least discoverable. This is the judges' laptop view | `X-unfollow-1440x900.png`, r2fit log |
| N2 | COULD | During LINK LOST the chip **replaces** MOCK DATA / LIVE, so provenance disappears. Dimmed but readable assertions stay ("SOS Ready", "Tracker check: nothing flagged", the headline). The chip is red; red is reserved for real failures, and a lost link is arguably one, so I accept it | `W1-link-lost-driver.png` |
| N3 | COULD | "Emergency SOS (simulated)" wraps to 2 lines in the X-ray recipient column and pushes "served 0 · reply-blocked" onto a third; the compact proof card wraps "SINCE ⏎ #100" | `X-crash-1920.png` |
| N4 | COULD | With a held request, the mock console strip sits flush against the mode control (0 px gap); mock-only | `D-pending-1920.png` y≈810 |

No contrast, budget, idle-motion or honesty regressions found.

## 6. Remaining gap to EXCEPTIONAL (fits before Dec 11)

| # | Item | Effort | Acceptance criterion |
|---|---|---|---|
| G1 | **Fix N1 properly at 1440:** fold the right column into the 64 px strip (as spec §4 says) and give the receipts row 3 tickets, so nothing scrolls inside; at minimum, show a visible fade or "more ↓" edge on any inner scroller | M | 1440×900, all 9 X-ray states: inner overflow 0, or every scroller has a visible affordance; no element is cut by a column edge |
| G2 | **Use the dead band:** a 60 s event strip on the Screen (one dot per disclosure per recipient, refusal ticks from `E:refusal`), real SSE only, static between events | M | 1920 Sharing and Unfollow: empty vertical band ≤ 96 px; every mark maps to one SSE event; 0 idle animation |
| G3 | **Calm the pending panel** (UIUX-11): title + one line + chip/time; move "Demo…" and "Mock data…" into the mock strip; 16 px gap to the mock strip | S | Pending panel ≤ 3 text lines; "Mock data" appears only in `[data-testid=mock-console-strip]` |
| G4 | **Floors and footer** (UIUX-14/15): retry chip 13 px; footer 14 px; patents off the Screen footer | S | Measured min 13 (caps) / 14 (body) at 1280–1920; Screen footer has no "US1" |
| G5 | **Draw the hmi_button → locd connector** (spec D2) and make the 1280 process chips single-line | S | Screenshot check; `.ll-proc` height = one line at 1280 |

The 390 px Screen and 1920×720 stay SHOULD. Don't trade G1–G5 for them before the freeze.

## 7. Protect

- Everything listed in r1 §7, plus the new work:
  - link-lost dimming;
  - the tri-state Receipts lamp;
  - outcome-closing tickets;
  - the "Earlier:" decay lines;
  - the quiet selected segment;
  - the motion rule as built (one-shot, ≤ 240 ms, 0 idle).

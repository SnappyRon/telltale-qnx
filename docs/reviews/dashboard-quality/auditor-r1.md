# DQ-1 round 1: Principal QNX Technical Auditor

- **Reviewer:** `tt-principal-auditor-claude` (role key `auditor`)
- **Date:** Dec 6, 2026, about 05:10–05:40 AEDT
- **What I inspected:**
  - `main` @ `8715134`: `telltale/web/src/**`, `mock/server.ts`, `mock/d7.ts`;
  - the QNX sources the UI makes claims about (`telltale/qnx/src/locd.c`, `ipc.c`, `gnss_sim.c`, `crashd.c`, `detect.c`, `vocab.h`, `tt_httpd.c`, `tt_super.c`, `include/telltale.h`).
- **Running instances:**
  - my own mock on **:8182** (PID 66592, started and stopped by me);
  - live **target C, :9092, GET only**: the Playwright request log recorded `non-GET requests: none`. The only interactions were the client-side `X` toggle and "Show evidence", which is `setOpen`, not a fetch.
- **Tools:** Chrome 1440×900 and 1920×1080 through `playwright-core` with CDP (performance metrics, heap, AX tree, CPU throttling), a contrast walker over every text node, and `vite build --outDir <scratch>` (did not touch `dist/`).
- **Screenshots:** `docs/reviews/dashboard-quality/shots/auditor/`:
  - `01…14-*` for mock states;
  - `live-C-*` and `1920-live-C-*` for live;
  - `1920-mock-*`.

## 1. Verdict: **STRONG**

**Strengths.**
- **Honesty.** Nearly every technical sentence traces to code: 43 of the 50 audited claims are TRUE, with `file:line` evidence.
- **Engineering.** The QNX mechanism text in the X-ray is unusually precise and correct:
  - ConnectClientInfo on every read;
  - `_RESMGR_NOREPLY` parking;
  - priorities 25/35/40;
  - the generation bump;
  - receipts fsynced before disclosure.
- **Performance, all measured:**
  - 36.3 KB gzip;
  - first render in 16–49 ms;
  - zero long tasks, even at 4× CPU throttle;
  - idle CPU under 1%;
  - heap flat at about 3.6 MB;
  - 0 animations under `prefers-reduced-motion`.
- **Accessibility:** WCAG AA text contrast passes on 1,118 of 1,118 nodes (minimum 5.6:1), every control is reachable by keyboard, and there is a 3 px focus ring.

**What holds it back from EXCEPTIONAL (all cheap to fix):**
1. **"Parked" is asserted with no QNX fact behind it.**
   - Where it appears: the Screen fallback finding, and the mock's AI template.
   - Why it passes: QNX's vocabulary check accepts the word "parked" (it is in `vocab.h`).
   - Why it is false live: the live F1 window records show `parked:false`.
2. **The "Explained by AI" moment exists only in the mock.** Live shows `0 AI · 3 rules`, and no explainer in the repo posts to live.
3. **Nothing on a live frame proves it is live,** and the footer still says "Values are illustrative".
4. **Visible count and staleness inconsistencies** that a judge pausing the video would catch:
   - "2 flagged" vs "3 TO CHECK";
   - "54 entries · intact" next to receipt #87;
   - a not-in-car refusal badge lingering into the crash beat.

## 2. Scores (out of 10)

| # | Area | Score | Evidence |
|---|---|---|---|
| 1 | Visual sophistication | 7 | A coherent token system (`lampline.css:44-64`) and a strong 56 px hero (`1920-live-C-driver.png`). Marked down for the platform 🛡 emoji in the X-ray (`XrayView.tsx:709,769,806,845`) and the mock strip overlapping the mode selector (`03-held-discreet-driver.png`). |
| 2 | Authenticity vs modern cockpits | 6 | The lamp row is a real cockpit idiom (6 lamps, lit and off states). The Screen still reads as a web dashboard: patent numbers and a two-line footer on the "in-car" display (`App.tsx:735`). |
| 3 | Layout, typography, hierarchy, instruments | 7 | No page scroll at 1920×1080 in either view (`scrollHeight=1080`, measured). At 1440 the approved AI claim line and the insight list are `display:none` (`ll-ai-accepted`, measured). |
| 4 | Telemetry presentation and data viz | 7 | Real QNX events are shown with provenance: pid, restarts, receipts, refusals, µs labelled "(mock)" or "(emulated)" (`XrayView.tsx:142`). But counts disagree: lamp "2 flagged" vs card "◆ 3 TO CHECK" (`TopBar.tsx:61-63` vs `DriverView.tsx:683`). |
| 5 | Motion, transitions, micro-interactions | 7 | Only one-shot animations: `ll-packet-move 1s x1`, `ll-stage-enter 0.24s`, `ll-burst-in 0.22s`. Under reduced motion, 0 animation or transition starts (measured). View toggle p50 is 41 ms, including 2 rAFs. |
| 6 | Warnings, alerts, system status | 7 | `role=status` on the pending, SOS and notice areas; `aria-live` on the hero. A stale `✕ uid 200 · EACCES` badge stays for 60 s (`XrayView.tsx:552`) and shows during the crash (`08-crash-xray.png`). |
| 7 | Cognitive load, glanceability, accessibility | 7 | Contrast minimum 5.6:1 (AA on all 1,118 nodes). All controls are reachable by keyboard, with a 3 px `#6CC8F5` ring. Marked down for: footers dense with jargon ("(A/B only)"), a single-key `X` shortcut (WCAG 2.1.4), and 17 px insight rows at 1920 (WCAG 2.5.8). |
| 8 | QNX integration, performance, responsiveness | 8 | 36.3 KB gzip (budget 60). FCP 24–56 ms. 0 long tasks at 1× and 4× CPU. Idle CPU 0.42–0.86%. Heap 2.4→3.6 MB, flat over 4 minutes of live SSE. Marked down for the request load: about 2 req/s and 1.1 MB per 30 s on live, and no gzip from `tt_httpd`. |
| 9 | Consistency, detail, feasibility | 6 | Defects visible on camera: lowercase "this car's location…" (live), "1 nights" (`1920-live-C-xray.png`), and the chain count going stale (`08-crash-xray.png`). About 2,700 lines of dead code ship in the public repo (§3, AUD-13). |
| 10 | Innovation, differentiation, demo impact | 7 | The same-moment Screen↔X-ray toggle with code-true mechanism text is a genuine differentiator. The AI beat is mock-only today (AUD-02). |

## 3. Claims audit: every visible technical or security sentence (both views, all 14 states plus live)

**Method:**
- I captured `innerText` for 14 mock states and the live views at 1440 and 1920:
  - mock states: initial, unfollow, held, refused (uid 200), discreet, sharing, retry storm, crash, guardian restart, tamper, OBD blocked, OBD unblock held, expired, bad AI answer;
  - live: target C at both widths.
- I checked the result against the never-claim list in the brief and against `AUDIT-confirm-workflow.md`.
- **Grep of `src/`** for "physical", "only the driver", "can't be", "certif", "real-time", "kernel-level" and "coerc":
  - **live code:** the only hits are the approved O1 wording (`DriverView.tsx:156,167,794`);
  - **dead files:** the other two hits are in files that are never imported (AUD-13).

### Screen

| # | Visible text (state) | Verdict | Evidence |
|---|---|---|---|
| S1 | "RECENT RECORDS · SIGNED BY YOUR CAR" / "one record per recipient every 30 s" | TRUE | `locd.c:121-131`: the receipt is "appended and fsynced BEFORE the first disclosure", `RECEIPT_LEASE_MS = 30000` |
| S2 | "Your location goes to 2 places outside the car" / "Navigation stays in the car" | TRUE | From `flows[].leaves_car` and precision. Navigation needs no receipt because it does not leave the car (`locd.c:1047`) |
| S3 | "Insurer … Speed only" | TRUE | `locd.c:1031-1033` `precision = "speed"; "%dkm/h"` |
| S4 | "Discreet … city only · About 11 km precision" | TRUE | `locd.c:1034-1036` `"%.1f,%.1f"`: 0.1° is 11.1 km north–south and about 9.2 km east–west at Sydney |
| S5 | "Cut off. The carmaker app gets nothing." | TRUE (scoped) | `locd.c:937-940` EACCES in Unfollow. Covers the `/dev/location` path only. The "Applies where QNX owns GNSS" caveat is in the X-ray footer but **missing from the Screen footer** |
| S6 | "Turning tracking back on needs the in-car button, so it can't be done through the car's app or web service." (held) | TRUE | Exactly the O1 correction in AUDIT-confirm-workflow. uid 205 is checked at open, read and write (`locd.c:742,1073,1123`) |
| S7 | "Press the in-car confirm button … Demo: the QNX console stands in for the in-car button." | TRUE (labelled) | It never says "physical". The label is always shown (`DriverView.tsx:427-430`) |
| S8 | "expires by itself after 15 s if not confirmed" / "Request expired. Nothing changed." | TRUE | `telltale.h` `TT_PENDING_MS = 15000`; timer pulse at `locd.c:548-549` |
| S9 | "Another request is waiting for the in-car button." | UNVERIFIABLE (heuristic) | `tt_httpd` reports EBUSY as a generic 500. `App.tsx` infers the cause. Acceptable |
| S10 | "PROOF IT IS OFF · 0 locations sent to the carmaker cloud · N attempts refused by your car · Signed log verified" | TRUE (scoped) | `locd.c:1057-1058` `++proof.cloud_disclosures`; `:221-222` `++proof.refused`; `/api/ledger/verify`. "Proof" covers `/dev/location` only (see S5) |
| S11 | "The car signs a record of the switch and counts every attempt it refuses" | TRUE | Mode receipt via `record_mode_receipt`; refusals counted and signed as 30 s summaries (`locd.c:153-208`) |
| S12 | "Signs your car may be tracked" + rule F1 sentence (live) | TRUE but interpretive | The counts are exact. Live, F1 fires on Sharing-mode traffic while driving: history records in the window have `parked:false` |
| S13 | Fallback "{n} cloud checks while parked overnight" (`DriverView.tsx:703`) | **OVERCLAIM** | F1 counts 00:00–05:00 receipts only (`detect.c:168-171`). Nothing on QNX computes "parked" (`grep parked detect.c` returns nothing). Live F1 window records: `parked:false`. **AUD-01** |
| S14 | AI: "…reached the cloud while it was parked overnight…" + "Explained by AI · checked by your car" (mock) | **OVERCLAIM** (mock-only) | `mock/d7.ts:432` template. `vocab.h:53` allows "parked", so QNX would pass it even when the car was driving. "Checked" means numbers plus vocabulary only. **AUD-01, AUD-02** |
| S15 | "Every number comes from your car. The wording was checked by your car before it was shown." | TRUE (limited) | Numbers come from typed placeholders (`detect.c:393-400`, `fact_render :445`). "Wording checked" means a vocabulary check, not a truth check |
| S16 | "A Bluetooth tag travels with your car · N trips over D days · not one of your devices" | TRUE (labelled sim) | `ble_sim` counter; R2 says "from the simulated Bluetooth scanner's counter". **D runs fast:** 95→104 days over about 10 minutes live (AUD-12) |
| S17 | "A device in the diagnostic port asks for location · N requests" | TRUE (sim) | `obd_gw` counter (F3, `evidence: simulator-counter`) |
| S18 | "Emergency services get your exact location only after a crash, even in Unfollow." | Part TRUE / **OVERCLAIM (minor)** | "Only after a crash" is TRUE: the read is parked until the pulse (`locd.c:947-987`). But "emergency services" is a simulated client, uid 240. No emergency call exists. **AUD-11** |
| S19 | "Released by the crash signal and sent to emergency services." (crash) | **OVERCLAIM (minor)** | Same as S18 (`DriverView.tsx:600`) |
| S20 | Footer "…QEMU timings are emulated · Values are illustrative" | TRUE on mock / contradicts S15 on live | `App.tsx:735` is not aware of the source. **AUD-03** |
| S21 | Mock strip: "Not QNX: on real QNX this is ttctl confirm on the QNX console." | TRUE | `ttctl.c:70,109`. The strip is gated by `state.source === 'mock'` (`App.tsx` MockConsoleStrip block) |
| S22 | "If someone may be monitoring you, removing a device suddenly can alert them…" | n/a (safety advice) | Appropriate; not a technical claim |
| S23 | "Prior art: carmaker privacy modes, US10531341B1, US12696094, IETF DULT" | TRUE | USPTO-verified in `docs/drafts/README-qnx-api-table.md:319-321`. No brand is named in the UI |

### QNX X-ray

| # | Visible text | Verdict | Evidence |
|---|---|---|---|
| X1 | "Location flows through /dev/location with kernel-verified uids." | TRUE | `ipc.c:10` `ConnectClientInfo(scoid…)` → `cred.euid`. Consistent with O2: the kernel vouches, `locd` checks |
| X2 | "locd inspects ConnectClientInfo on every read and enforces precision per uid." | TRUE | `locd.c:1068` `read_device` → `tt_client_uid` per read, plus `uid != ocb->uid` re-check; precision `:1029-1038` |
| X3 | "gnss_sim … MsgSend →" | TRUE | `gnss_sim.c:38-39` `name_open` + `tt_send` → `ipc.c:51` `MsgSend` |
| X4 | "locd FIFO 25 · sos FIFO 35 · crashd FIFO 40 · MsgSendPulse · prio 40" | TRUE | `telltale.h` `TT_LOC_PRIO=25, TT_SOS_PRIO=35, TT_CRASH_PRIO=40`; `crashd.c:18` `MsgSendPulsePtr(coid, TT_CRASH_PRIO…)`; `locd.c:1651` `SCHED_FIFO`, `:1896` self-check |
| X5 | "REPLY-BLOCKED · rcvid parked" / "Its read is parked in locd (_RESMGR_NOREPLY) until a crash pulse." | TRUE | `locd.c:967-987` stores `rcvid` in `sos_waiters`, `return _RESMGR_NOREPLY` |
| X6 | "a crash wakes the parked SOS read first" | TRUE | The priority-40 pulse outranks `locd`'s 25 |
| X7 | "Unfollow bumped the generation counter: the cloud's already-open handle now gets EACCES on every read." | TRUE | `locd.c:331,345` `++generation`; `:933-936` `log_refusal(client,"revoked"); return EACCES` |
| X8 | "Open handles stay valid (no generation bump); locd rounds coordinates before returning." | TRUE | `locd.c:343` comment; `:1034-1036` |
| X9 | "Each attempt arrives with kernel uid 220 and gets EACCES from locd. Refusals are signed in 30 s summaries." | TRUE | `locd.c:217-231`; refusal windows `:153-208` |
| X10 | "…held at the gate until the car confirms. locd keeps Unfollow in force. Only uid 205, the in-car button, can confirm through /dev/location-confirm." | TRUE | AUDIT-confirm-workflow §1 #6 (VERIFIED) |
| X11 | "Tightening applies at once. Loosening is held in locd until uid 205 confirms in the car." | TRUE | AUDIT-confirm-workflow F7 |
| X12 | "✕ uid 200 · EACCES · not-in-car" | TRUE | `locd.c:611` refusal event `"reason":"not-in-car"` |
| X13 | "Fail-closed: if it dies, tt_super respawns it; the saved mode is reloaded before anyone is served." | TRUE | `locd.c:1773` `mode = load_mode()` runs before `:1836` `attach_devices` |
| X14 | "…came back with Unfollow still on… a user-space driver restarted without a reboot. Open cloud handles stay revoked." | TRUE | As X13. Old fds die with the old server |
| X15 | "crashd's FIFO 40 pulse woke locd, which replied to the parked SOS read with the exact fix." | TRUE | As X4 and X5 |
| X16 | "38 µs (mock)", "112 µs (mock)", "14 ms (mock)" / live "36 ms (emulated)" | TRUE (labelled) | `XrayView.tsx:142` `timingTag` |
| X17 | "RECEIPTS · SIGNED BEFORE LOCATION LEAVES THE CAR · 30 s lease per recipient · HMAC-SHA256 chain" | TRUE (by-design caveat) | `locd.c:1050-1052`: no receipt means `EIO`. Exception: SOS is released even if storage fails (`:1004-1005`). That is a defensible safety choice; state it in the README, not the UI |
| X18 | "Chain verified · N entries · intact" | TRUE but can go stale | Fed by `/api/ledger/verify`, refreshed only on fact F1 (`App.tsx:458-463`). See AUD-07 |
| X19 | "Tamper test: an edited copy of the log is caught at entry #2 … The live ledger still verifies." | TRUE | `tt_super.c:595` `tt_tamper_copy`. The entry number comes from the result |
| X20 | "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown." | TRUE (approved wording, verbatim) | `AiInsights.tsx:17`. **Only visible at 1920 or wider** (hidden at 1440) |
| X21 | "QNX referee · uid 290 · renders numbers" | TRUE | `detect.c:1168` parser/renderer drops to 290; key verifier on 291 (`:1111`) |
| X22 | "An AI answer was rejected before it reached the driver… POST /api/insights → 422" | TRUE | `tt_httpd.c:1239` |
| X23 | "/DEV/BLE · BLE_SIM (SIMULATED)", "Applies where QNX owns GNSS" | TRUE | Honest labelling |
| X24 | "logged, flagged; blocked only on confirm" (`XrayView.tsx:417`) | UNVERIFIABLE (ambiguous) | Means the driver's in-UI confirmation, but on this screen "confirm" means the uid-205 confirm. Blocking is immediate (a tightening). AUD-11 |
| X25 | Footer "QEMU timings are emulated (A/B only)" (`XrayView.tsx:1223`) | UNVERIFIABLE | "A/B" is team jargon a judge cannot decode. AUD-11 |

**Totals (50 claims, counting merged rows):**
- **TRUE:** 43;
- **OVERCLAIM:** 4 (S13, S14, S18, S19);
- **UNVERIFIABLE or ambiguous:** 3 (S9, X24, X25).
- The never-claim list is respected, with no physical button, no "only the driver", no certification and no coercion claim.

## 4. Mock (8182) vs live target C (9092): field by field

| Field | Mock | Live C | Risk for the video |
|---|---|---|---|
| `/api/state.source` → badge | `mock` → "MOCK DATA" on both views (`TopBar.tsx:191-197`) | `qnx` (`tt_httpd.c:781`) → **no badge** | A live frame carries no positive provenance. **AUD-03** |
| Bundle served | `dist/` = fresh build, byte-identical (150,876 B) | **144,670 B**, an older build (e.g. mode sublabels "Everyone listed above" vs main "All above") | The video must be recorded on the frozen `main` build. **AUD-04** |
| Insights | R1–R3 + **I1 (`source:"ai"`)** → "Explained by AI · checked by your car" | R1–R3 only → X-ray "0 AI · 3 rules" | **The AI beat is mock-only.** No explainer in the repo posts to `/api/insights` (grep outside `telltale/web`: docs and contract only). **AUD-02** |
| F1 | Synthetic: 47 receipts, 4 nights, records `parked:true`, chip "synthetic demo week" | Live: 254 receipts, 1 night, records `parked:false` | "Parked" wording is false on live data. **AUD-01** |
| `/api/history.synthetic` | `true` | `false` | Labelled correctly in both |
| Timings | "(mock)" | "(emulated)" | Correctly labelled |
| Scenario | Autoplay timers (`server.ts` `clearScenarioTimers`) | None | Mock beats can't be reproduced live one-for-one |
| In-car confirm | `MockConsoleStrip`, gated `state.source === 'mock' && (pending ‖ obdPending)`; posts only to `./mock/in-car-confirm` | Not rendered. `tt_httpd` has no `/mock` route (grep) | **PASS.** It can't appear live. The gate fails closed (`=== 'mock'`, so a missing field hides it) |
| Pending demo note | Adds "Mock data: no QNX console is connected." | Omitted (`DriverView.tsx:429,800`) | PASS |
| BLE days | 4 (static) | 95→104 within about 10 minutes | Visibly accelerated on camera. AUD-12 |
| Guardian pid | 4102 | 5091345 (restarts 2, last 36 ms) | n/a |
| Transfer | 151 KB per page load | **145 KB, no `Content-Encoding`**; steady state about 2 req/s, 1.1 MB per 30 s (`/api/ledger` ×29 at 34 KB, `/api/state` ×25, `/api/history` ×5) | Over QEMU slirp this is the W22/G1-C5 risk. AUD-14 |

## 5. Performance (measured)

| Metric | Result | Budget or verdict |
|---|---|---|
| JS+CSS+HTML gzip (`vite build`, single file) | **36,291 B** (`dist/index.html` byte-identical) | ≤ 60 KB: PASS. Fonts add 93 KB of woff2 (self-hosted, outside the budget) |
| External runtime URLs in the bundle | 0 (grep `https://` on `dist/index.html`) | PASS (offline) |
| Time to first render (mock, 5 cold loads) | FCP 24–56 ms; app shell 16–49 ms; DCL 7–21 ms | PASS |
| Time to first render (live C, 3 loads) | FCP 28–40 ms; shell 33–35 ms; TTFB 3–5 ms | PASS |
| Long tasks: 20 X-toggles plus 8 state changes | **0 at 1× and 0 at 4× CPU throttle** | PASS |
| X-toggle latency (to the second rAF after the DOM swap) | p50 41 ms, max 49 ms (1×); p50 47, max 62 ms (4×) | PASS |
| Idle CPU over 30 s (CDP TaskDuration) | Mock driver 0.63%, X-ray 0.86%; live driver 0.42%, X-ray 0.76%; script ≤0.06% | ≈0: PASS. The 500 ms `uiTick` (`App.tsx:515`) causes 22–87 layouts per 30 s. Harmless |
| Running animations at idle | Live: none. Mock X-ray: only one-shot `ll-packet-move` (iterations 1), triggered by events | PASS (no infinite animation) |
| Memory over 4 min of live SSE (GC before each sample) | Heap 2.43→3.00→3.29→3.56→3.59 MB (flat over the last 90 s); nodes 354→818 after the X-ray toggle, then stable | PASS (bounded) |
| `prefers-reduced-motion: reduce` | **0** animation or transition starts across 10 state and view changes, vs 4 without it | PASS. Note: `styles.css` (with a global reduced-motion rule) is **not imported** (`main.tsx` imports only `lampline.css`) |

## 6. Accessibility (measured)

- **Text contrast:** 1,118 text nodes across 5 states × 2 views, composited against the real ancestor backgrounds, including opacity. **0 below AA.** Lowest: 5.60:1, `.ll-mode-sub` `#8E9AA5` on `#1B2228`.
- **Lamps (non-text, need 3:1):** computed from the tokens in `lampline.css:149-233`:
  - lit glyph `#0B0E11` on amber 11.0, green 10.8, red 7.1, cyan 10.3;
  - lit tile vs page background is the same;
  - off glyph `#788591` on `#12171B` is 4.78.
  - **Caveat:** lit amber vs lit green differ by hue alone (luminance ratio 1.02). The text value and glyph shape carry the state, so WCAG 1.4.1 holds, but a colour-blind glance cannot separate the two.
- **Keyboard:**
  - every visible control is reachable: Screen has 7, X-ray has 12;
  - the 4 insight-row buttons are `display:none` at 1440 and appear at 1920;
  - the order is logical;
  - **the focus ring is visible on all of them** (`solid 3px #6CC8F5`).
- **Screen-reader names:**
  - AX tree: 0 unnamed interactive nodes;
  - `aria-pressed` on the view and mode toggles (`TopBar.tsx:167,178`, `DriverView.tsx:536`, `XrayView.tsx:260,354`);
  - `aria-expanded` on evidence;
  - `role=status` and `aria-live` on the hero, notices and rejections;
  - `lang="en"`, and a `<title>` is present.
- **Gaps:**
  - the single-character `X` shortcut can't be turned off (WCAG 2.1.4);
  - insight rows are 17 px tall at 1920 (under the 24 px target in WCAG 2.5.8);
  - the view-toggle accessible name is a 60-character sentence.

## 7. Hackathon-rules compliance

- **No trademarks or logos:** PASS. A brand grep of `src`, `mock` and `index.html` is clean; the UI says only "carmaker". The favicon and lamp icons are original (`THIRD_PARTY_NOTICES.md` §1).
- **Synthetic labelling:** PASS on the mock (MOCK DATA badge, "synthetic demo week", "(mock)", "simulated" counters).
  - **Gap 1:** live has no positive label.
  - **Gap 2:** the Screen footer still says "Values are illustrative" on real QNX data (AUD-03).
- **MIT and original:** PASS. `package.json` is `"license": "MIT"`. Preact is MIT with its notice included.
- **Fonts:**
  - **Pass:** OFL 1.1, self-hosted, no CDN.
  - **Gap 1:** OFL §2 requires the licence text to accompany the font files. It is not included (`grep -c "Open Font License" THIRD_PARTY_NOTICES.md` = 0, and there is no `OFL.txt` in `public/fonts/`).
  - **Gap 2:** `@font-face` for JetBrains Mono declares weight `400 700` from a single 400 file (`lampline.css:35-40`), so bold is synthesised.
- **Platform emoji:** the 🛡 in the X-ray uid badges is Apple Color Emoji artwork in a Mac recording (`1920-live-C-xray.png`). This is low legal risk, but it is third-party glyph art and renders differently on each OS. Use the project's own `Icons.tsx`.

## 8. Audit findings

| ID | Sev | Finding and evidence | Correction | Priority / effort |
|---|---|---|---|---|
| **AUD-01** | **MAJOR** | **"Parked" is claimed without a QNX fact.** `DriverView.tsx:703` "{n} cloud checks while parked overnight"; `mock/d7.ts:432` AI template "while it was parked overnight"; `vocab.h:53` lets "parked" through the referee; `detect.c:168-171` F1 has no parked test; live `/api/history` F1-window records `"parked":false`. On live data, the Screen fallback (and any AI text using that word) states something false while labelled "checked by your car" | Web: "{n} cloud checks overnight (00:00–05:00)"; remove "parked" from the mock template. **QNX-side item (separate):** drop "parked" from `vocab.h`, or add a computed `F1.parked` fact | MUST · S |
| **AUD-02** | **MAJOR** | **The AI moment is mock-only.** Live C insights are R1–R3 (`0 AI · 3 rules`); I1 exists only in `mock/d7.ts`; no explainer in the repo posts to live `/api/insights` | Either run the real explainer against the recording target and show its referee-passed insight, or keep "Explained by AI" out of the video and show only the bad-answer rejection (which works live: `tt_httpd.c:1239`) | MUST · M (process) |
| **AUD-03** | **MAJOR** | **No live provenance, and a contradictory footer.** Mock frames say MOCK DATA; live frames say nothing. `App.tsx:735` "Values are illustrative" shows on live QNX data, contradicting "Every number comes from your car" (`AiInsights.tsx:102`) | A source-aware chip: `LIVE · QNX 8.0 · <build hash>` when `source==='qnx'`. Footer for live: "Counts and receipts from QNX; GNSS, BLE and OBD simulated; QEMU timings emulated" | MUST · S |
| AUD-04 | MINOR | Live C serves an older bundle (144,670 B vs `main` 150,876 B); the text differs | Stamp the git short hash into the footer at build time (Vite `define`) and record only on the frozen build | MUST · S |
| AUD-05 | MINOR | Counts disagree: lamp "2 flagged" (devices, `TopBar.tsx:61-63`) vs card "◆ 3 TO CHECK" (findings including F1, `DriverView.tsx:683`) (`1920-live-C-driver.png`) | One definition. For example, the lamp shows "3 to check", or the card says "2 devices · 1 pattern" | MUST · S |
| AUD-06 | MINOR | Copy defects on camera: live "this car's location went…" starts lowercase after the prefix is stripped; mock "an unknown tag…"; X-ray "254 receipts · 1 nights" | Capitalise after stripping; pluralise properly | MUST · S |
| AUD-07 | MINOR | The chain count goes stale: "Chain verified · 54 entries · intact" next to receipt #87 (`08-crash-xray.png`). `liveVerify` refreshes only on fact F1 (`App.tsx:458-463`), which doesn't move in Unfollow, the main demo beat | Re-verify on each `syncLedger` (debounced, at most 1 per 2 s) or show "checked hh:mm:ss" | SHOULD · S |
| AUD-08 | MINOR | The `✕ uid 200 · EACCES` badge stays 60 s (`XrayView.tsx:552`) and shows during the crash beat (`08-crash-xray.png`) | 10–15 s TTL, or clear when a newer moment (crash, restart, tamper) arrives | SHOULD · S |
| AUD-09 | MINOR | At 1440×900 the mock strip covers the Sharing and Discreet buttons (`03-held-discreet-driver.png`). Mock only | Put the strip in the layout flow, not an overlay | COULD · S |
| AUD-10 | MINOR | 🛡 platform emoji in 4 uid badges (`XrayView.tsx:709,769,806,845`) | Use the project's SVG shield from `Icons.tsx` | SHOULD · S |
| AUD-11 | MINOR | Wording: "sent to emergency services" / "Emergency services get…" (`DriverView.tsx:600,948`) when the recipient is a simulated SOS client (uid 240); "(A/B only)" (`XrayView.tsx:1223`); "blocked only on confirm" (`:417`) is ambiguous; the Screen footer lacks "Applies where QNX owns GNSS" | "Released to the SOS app (simulated)"; remove "(A/B only)"; "blocked when you confirm"; add the GNSS caveat to the Screen footer | MUST · S |
| AUD-12 | MINOR | Live BLE `days` 95→104 within about 10 minutes of uptime (`live-C-xray.png` vs `1920-live-C-xray.png`) | Label it "simulated days", or flag the accelerated clock to the QNX team (a separate item) | SHOULD · S |
| AUD-13 | MINOR | Dead code ships in the public repo: never imported are `DetectionsPanel`, `XRayStage` ("real-time location flows"), `OwnerPhoneMock`, `SosGuardianPanel`, `ReceiptsLedger` ("CRYPTOGRAPHIC AUDIT PROOF"), `TelltaleControl`, `ProofCard`, `historyAnalysis.ts` and `styles.css` (1,345 lines), about 2,700 lines in all | Delete them. Judges read the repo, and the old claims in those files are not held to current wording | SHOULD · S |
| AUD-14 | MINOR | Live steady state is about 2 req/s, 1.1 MB per 30 s: `/api/ledger` (200 entries, 34 KB) is re-fetched after every non-nav disclosure (`App.tsx:278`); `/api/history` refetches on every BLE or OBD event; `tt_httpd` sends no gzip | Fetch the ledger at most every 2 s, or only when the SSE `seq` exceeds the head; fetch history only on reconnect or reset | SHOULD · S |
| AUD-15 | MINOR | Accessibility: the bare `X` shortcut (WCAG 2.1.4); 17 px insight rows (2.5.8); the approved AI claim line is hidden at 1440 | Ignore `X` while a button has focus, or add a setting; give rows `min-height: 24px`; keep X20 visible at 1440 | SHOULD · S |
| AUD-16 | MINOR | OFL licence text missing; JetBrains Mono synthesised bold (`lampline.css:35-40`) | Add `public/fonts/OFL.txt` (Barlow and JetBrains copyright lines) and the text in the notices; declare `font-weight: 400` | SHOULD · S |

**There is no BLOCKER,** provided the team holds the rule that no mock frame appears in the video. AUD-01 becomes a BLOCKER if any "parked" sentence is recorded.

## 9. Recommendations (numbered as the brief requires)

| ID | Priority | Effort | Measurable acceptance criterion |
|---|---|---|---|
| AUDITOR-01 (AUD-01) | MUST | S | `grep -rn "parked" telltale/web/src telltale/web/mock/d7.ts` returns no user-visible string. A QNX ticket is filed for `vocab.h:53` or `F1.parked` |
| AUDITOR-02 (AUD-03, AUD-04) | MUST | S | On `source==='qnx'`, every frame shows `LIVE · QNX` + a 7-character hash that matches `git rev-parse --short HEAD` of the recorded build. The footer contains no "illustrative" on live |
| AUDITOR-03 (AUD-02) | MUST | M | The video script names the target and shows an `"source":"ai"` insight fetched from that target's `/api/insights`; otherwise no "Explained by AI" frame is in the cut |
| AUDITOR-04 (AUD-05, 06, 11) | MUST | S | On target C after deploy: the lamp count equals the card count. No visible sentence starts lowercase. No "1 nights". No "emergency services" on the Screen. No "(A/B only)" |
| AUDITOR-05 (AUD-07, 08) | SHOULD | S | During 60 s in Unfollow, `Chain verified N` ≥ (head seq − 2). The refusal badge is gone ≤ 15 s after it appears or when the next moment arrives |
| AUDITOR-06 (AUD-10, 16) | SHOULD | S | 0 emoji code points in `src/components/*.tsx` (`grep -P "[\x{1F300}-\x{1FAFF}]"`). `public/fonts/OFL.txt` exists and ships in `dist/fonts/` |
| AUDITOR-07 (AUD-13) | SHOULD | S | `src/` contains only imported modules (`npx tsc --noEmit` passes; unused-file check is empty). Bundle stays ≤ 37 KB gzip |
| AUDITOR-08 (AUD-14) | SHOULD | S | On live C, over 30 s idle: ≤ 0.7 req/s and ≤ 300 KB, measured the same way as §4 |
| AUDITOR-09 (AUD-15) | SHOULD | S | Pressing `x` while a button has focus does not switch views. Every interactive element is ≥ 24 px tall at 1440 and 1920 |
| AUDITOR-10 (AUD-12) | SHOULD | S | Either the BLE row says "simulated days", or `days` changes by at most 1 per real hour on the target (QNX-side item) |

## 10. What must not change

- **The X-ray mechanism text (X1–X22).** Every sentence is code-true. Changes need an auditor diff check.
- **The labels.**
  - Timing tags: "(mock)" / "(emulated)" (`XrayView.tsx:142`).
  - "Demo: the QNX console stands in for the in-car button."
  - "Applies where QNX owns GNSS".
  - The approved AI claim sentence, verbatim.
  - The O1 wording "…can't be done through the car's app or web service."
- **The mock-only gates.** `state.source === 'mock'` for `MockConsoleStrip` and the demo note, and the separate `/mock/in-car-confirm` route that `tt_httpd` doesn't serve.
- **The performance properties.**
  - single-file 36 KB build;
  - zero infinite animations;
  - reduced-motion rules (0 animations measured);
  - no CDN, self-hosted fonts.
- **The accessibility properties.**
  - 3 px focus ring;
  - `aria-pressed` toggles;
  - `role=status` areas;
  - AA contrast across all text (minimum 5.6:1).
- **The live-safety behaviour:** a dashboard left open on live sends GET requests only (verified: 0 non-GET requests).

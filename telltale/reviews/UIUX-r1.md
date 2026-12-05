# UI/UX Design Review — Round 1 (`Lampline` v0.2 / R2 Artboards)

- **Reviewer:** `tt-uiux-rev-agy` (Independent UI/UX Reviewer; did not author design spec, canvas artboards, or frontend code)
- **Commissioned by:** Captain (`w6:p1`) · **Charter:** `docs/ops/DESIGN.md` (`U1`–`U8`)
- **Date:** Dec 5, 2026
- **Under review:**
  - `telltale/design/DESIGN-SPEC.md` (v0.2, "Lampline")
  - 13 Round-2 renders in `telltale/design/screens/r2/*.png` (`1920×1080`, plus `Driver-Unfollow-1280.png` at `1280×800`)
  - 13 read-only source artboards in `<scratchpad>/telltale-canvas/project/*.dc.html`
  - Benchmarked against Round-1 renders (`<scratchpad>/shots/*.png`), M1 web baseline (`telltale/web/screenshots/04-unfollow-cutoff.png`, scored **5/10** in `AUDIT-G0-baseline.md`), `telltale/ARCHITECTURE.md` (§3–4, §6), `docs/architecture/INTERFACES.md`, `docs/architecture/CAPTAIN-DECISIONS-D0.md` (C1, C2, F07, D6), and `docs/compliance/COMPLIANCE.md`.

---

## 1. Verdict: **CHANGES REQUIRED**

**Lampline v0.2 is a major architectural leap over the 5/10 M1 baseline, lifting the design to `7.2 / 10` — but it is NOT yet at a hackathon-winning `9+ / 10` bar and fails three measurable charter gates (`U1`, `U4`, `U7`).**

What genuinely works and must be kept:
1. **The two-view split (`Driver` vs `QNX X-ray`) solves the core product tension.** M1 crammed UIDs, PIDs, HMAC hashes, and a fake car SVG onto one noisy cybersecurity-SaaS screen. Separating the 1-meter calm cabin HMI (`Driver`) from the microkernel schematic (`QNX X-ray`) lets both audiences get an uncompromised interface.
2. **Semantic color restraint and original telltale lamps.** Night graphite (`#0B0E11`) with strictly meaningful ISO-2575 lamp colors (amber/green/red/cyan), zero decorative gradients/glows, and the 104 px tabular `0` on the Proof Card create real cockpit authority.
3. **Turning C1 into a first-class UI moment (`Driver-Pending` + `Xray-Pending`).** Replacing the insecure browser "Hold 2 s" gesture with a held kernel gate awaiting `uid 205` console confirmation makes California SB 1394 tangible on screen.

Why **CHANGES REQUIRED** is mandatory before frontend build sign-off:
- **Two live truthfulness bugs (`F-01`, `F-02`):** `Xray-*` animates disclosure packets and `E:disclosure` verdicts on `nav`, which **never emits `E:disclosure` on real QNX** (`INTERFACES.md` S2 — it will sit dead/blank in the real video); and `Xray-Sharing` falsely badges `unknown-1` (`known: false`) as **`○ KNOWN`**.
- **Broken responsive gate (`F-03`) & broken match-cut (`F-04`):** `1440×900` is completely missing; `QNX X-ray` has a rigid `1822 px` minimum width that overflows judges' `1280×800` and `1440×900` laptops by `382–542 px`; and `<header>` horizontal padding differs (`48 px` Driver vs `32 px` X-ray), shifting the top bar `16 px` on every `X` toggle and spoiling the signature video cut.
- **Schematic & storyboard inaccuracies (`F-05`, `F-06`, `F-07`):** `Xray-Pending` wires `hmi_button` (`uid 205`) to `tt_super` instead of `locd`; `Driver display (stays in the car)` sits on the *"leaves the car"* side of `VEHICLE BOUNDARY`; `Xray-CrashSOS` fakes 1-Hz SOS receipts violating QNX's 30-s lease (`G0-07`); `Discreet` mode is completely unrendered; X-ray lacks mode/OBD controls for live schematic demos; and turning on Unfollow in Driver view deletes the `Block the port device` action.

Resolve **`F-01` through `F-07` (`MUST`)** and the high-leverage **`SHOULD` items (`F-08`–`F-13`)** to reach **9.2+ / 10**.

---

## 2. Scorecard (1–10 per Area)

| Evaluation Area | Charter | Score | Rationale |
|---|---|---|---|
| **Visual sophistication & distinctive identity** | `U6` | **8.0** | "Lampline" has genuine cockpit discipline (night graphite, zero neon slop, custom 24 px stroke icons, strong `0` proof anchor). Held back from 9+ by hollow 330 px Driver cards (`F-08`) and generic flat pill buttons in X-ray. |
| **Information hierarchy & focal discipline** | `U2`, `U6` | **7.5** | Excellent single-focal-card hierarchy on `Driver-Unfollow` and `Driver-Discovery`; breaks down on `Xray-CrashSOS` (3 competing green/red/cyan framed cards) and `Driver-Crash` (4 lit lamps + huge white `Unfollow` button outshining red SOS). |
| **5-second glanceability** | `U2` | **7.5** | `Driver-Unfollow` and `Xray-Noncompliant` pass effortlessly. `Main`/`Driver-Discovery` blur in-car vs off-car tiles (`F-08`), `Driver-Discovery` drops Proof (`F-11`), and `Xray-Tamper` reads as live corruption before copy subtext (`F-12`). |
| **Layout composition, whitespace & viewports** | `U4` | **5.5** | **Fails U4.** Zero `1440×900` boards delivered; zero laptop boards for X-ray (whose `1822 px` fixed track math overflows `1280` and `1440`); Driver tiles have ~130 px of dead empty interior (`F-03`, `F-08`). |
| **Typography & reading-distance legibility** | `U3`, `U6` | **7.5** | Barlow + Barlow Condensed + JetBrains Mono is an apt, open-licensed triad with proper `tabular-nums`. Violates its own spec floors on top-bar lamps (`11–12 px`) and X-ray mono (`13 px`), and loads 10 font weights (`F-09`, `F-13`). |
| **Color semantics & WCAG 2.2 AA accessibility** | `U3` | **7.0** | Text pairs pass AA and status uses icon + shape + word; ≥44 px button heights respected. However, `#36414B` dashed lanes (`1.70:1`) vanish on `#0B0E11`, `role="img"` on X-ray hides child semantics from screen readers, and `1280` strips critical labels (`F-09`). |
| **Driver ↔ QNX X-ray consistency & video cut** | `U2`, `U7` | **7.0** | Shared lamp cluster + `X` hotkey is a great demo mechanic, but `48 px` vs `32 px` header padding shifts the top bar `16 px` on cut (`F-04`), `Xray-Sharing` contradicts `Main` on `unknown-1` (`F-02`), and X-ray lacks mode/OBD triggers (`F-07`). |
| **QNX mechanism visibility & technical accuracy** | `U7` | **7.0** | `locd` per-client verdicts, burst ticks (`Xray-Noncompliant`), and C1 pending receipt `#31` are strong. Loses points for wiring `hmi_button` to `tt_super`, putting `Driver display` past `VEHICLE BOUNDARY` (`F-05`), and hiding `FD REVOKED` + `REPLY-BLOCKED` (`F-10`). |
| **Motion intent & Preact `< 150 KB` feasibility** | `U5` | **7.5** | Transform/opacity-only animations and flat Preact DOM easily fit `< 30 KB` gz JS+CSS, **except** `.dc.html` uses free-running `infinite` CSS packets instead of SSE triggers (`F-01`) and 10 unsubsetted font files (~200 KB) bloat offline HTTP/1.1 (`F-13`). |
| **Truthfulness & honesty markers** | `U1`, `U8` | **6.5** | Footer prior-art/simulation text, restrained safety note, and `MOCK DATA` badge are exemplary. Penalized for binding `nav` to non-existent `E:disclosure` (`F-01`), marking `unknown-1` `KNOWN` (`F-02`), 1-Hz SOS receipts (`F-06`), and stale D6 names (`F-06`). |
| **Storyboard & user-flow completeness** | `U2`, `U4` | **6.5** | `Discreet` mode is unrendered; `Guardian restart` is conflated into `CrashSOS`; Driver loses `Block the port device` as soon as `Unfollow` is active; Tamper has no Driver state (`F-07`, `F-12`). |
| **OVERALL DESIGN SCORE (Round 2)** | `U1`–`U8` | **7.2 / 10** | **Up from 5.0/10 at G0**, with a clear, high-confidence path to **9.2+/10** once `F-01`–`F-13` are addressed. |

---

## 3. The 5-Second Test (`U2`) — Per Board

Criteria checked in a strict first-5-second scan: **(a)** Who gets location now? **(b)** Is tracking cut off? **(c)** What is the proof it's off? **(d)** Does SOS still work?

| # | Board | What Registered in 5 Seconds | (a) Who | (b) Cut off | (c) Proof | (d) SOS |
|---|---|---|---|---|---|---|
| 1 | **`Main.png`** *(Driver · Sharing)* | Big white headline *"Your location goes to 2 places outside the car"*, one amber lamp (`2 off-car`), four equal dark boxes where *"Exact location"* appears twice (cyan + amber) plus *"Speed only"*, and a large white *"Sharing"* button at bottom-left. | **PARTIAL** — 3 tiles look active; *Navigation* (in-car) and *Carmaker app* (off-car) share identical card weight, forcing small-text reading to reconcile *"2 places"*. | **PASS** — unmistakably Sharing (`Unfollow Off`). | **PASS** — dashed right-rail box explains proof appears when Unfollow turns on. | **PASS** — Tile 4 (*Ready*) + right rail (*SOS ready*). |
| 2 | **`Driver-Discovery.png`** *(Driver · Discovery)* | Eye locks onto the amber framed card on the right (*"Signs your car may be tracked"*: 47 overnight checks, Bluetooth tag 9 trips, diagnostic port 43 requests, *"Block the port device"*); two amber lamps at top; left column unchanged in Sharing. | **PARTIAL** — same 4-tile cabin vs off-car ambiguity as `Main`. | **PASS** — clearly still Sharing, prompting action. | **FAIL** — the Proof placeholder was pushed completely off-screen by the Alert card; zero mention of proof remains. | **PASS** — *SOS ready* visible below the alert card. |
| 3 | **`Driver-Unfollow.png`** *(Driver · Unfollow)* | **Strongest 5-s read in the set.** Headline *"Cut off. The carmaker app gets nothing."*, green-framed *Carmaker app · Cut off* tile, white *Unfollow ✓* button, and the giant green `0` Proof Card (*"0 locations sent · 18 attempts refused · Signed log verified"*). | **PASS** — Nav exact, Carmaker cut off, Insurer speed. | **PASS** — instant green confirmation in lamp, headline, tile, and mode bar. | **PASS** — giant `0` + `18` refused + *Signed log verified*. | **PASS** — *SOS ready — even in Unfollow* clear on right. |
| 4 | **`Driver-Pending.png`** *(Driver · Pending C1)* | Headline *"Still cut off while your request waits"*, bright cyan banner (*"Resume sharing requested · Confirm on the car console"* + *Cancel request*), cyan dashed outline on *Sharing* while *Unfollow* stays solid white, and green `0` Proof Card (`71` refused). | **PASS** — flows unchanged from Unfollow. | **PASS** — clearly still cut off while waiting on console. | **PASS** — green `0` (`71` refused) stays anchored. | **PASS** — *SOS ready* visible. |
| 5 | **`Driver-Crash.png`** *(Driver · Crash SOS)* | **Visual competition:** 4 colored lamps lit simultaneously at top (green, amber, red, cyan), headline *"SOS has your exact location"*, red *Emergency SOS* card with raw coordinates `-33.861512, 151.210814` + *"CARMAKER APP STILL CUT OFF"*, and bright white *Unfollow* button competing at bottom-left. | **PASS** — SOS + Nav exact, Insurer speed. | **PASS** — green *Cut off* tile + green chip inside SOS card. | **PASS** — compact green `0 sent · 86 refused · Verified` strip. | **PASS** — red hero card + red tile. *(Note: cyan Guardian Restarted lamp confuses cause.)* |
| 6 | **`Driver-Unfollow-1280.png`** *(1280×800 laptop)* | Compact 2×2 tile grid, *"Cut off. The carmaker app gets nothing."*, green `0` (`18` refused) Proof Card, white *Unfollow* pill, and an unlabelled amber pin icon at top-left (*"Telltale"* wordmark disappeared). | **PASS** — 2×2 grid reads cleanly. | **PASS** — clear. | **PASS** — `0` + `18` refused clear. | **PARTIAL** — right rail says *"SOS ready"* with its *"even in Unfollow"* explanation deleted; mode pills also lost all sub-labels. |
| 7 | **`Xray-Sharing.png`** *(X-ray · Sharing)* | Dense 3-column schematic: cyan `locd` gate feeding blue `nav` line and two amber arrows (`cloud`, `insurer`) across a dashed vertical line; 5 receipt tickets (`#19`–`#23`) + *Chain verified* along bottom; *Sharing* at top-left. | **PARTIAL** — *Driver display* and *Emergency services* sit to the **right** of `VEHICLE BOUNDARY` (*"right of the line leaves the car"*), contradicting the boundary rule. | **PASS** — clearly Sharing. | **PASS** — dashed Proof slot + live HMAC chain at bottom. | **PASS** — `Armed · DORMANT · Reply-blocked on locd`. *(Post-5s shock: `unknown-1` marked `KNOWN`!)* |
| 8 | **`Xray-Unfollow.png`** *(X-ray · Unfollow)* | Headline *"The cloud is cut off. Only the insurer gets speed."*, green `REFUSED · UNFOLLOW ×18` verdict + green stop-bar inside `locd`, big green `0` Proof Card (`receipt #24`, `18` refused), amber `FLAGGED` chips on `/dev/obd` & `/dev/ble`, and `#24 driver MODE unfollow` in the chain. | **PASS** — flows and counts align. | **PASS** — green stop-bar on `cloud` is immediate. | **PASS** — `0` card ties directly to `receipt #24` below. | **PASS** — `Armed · DORMANT` (`FIFO 35`). |
| 9 | **`Xray-Noncompliant.png`** *(X-ray · Retrying)* | **Strongest X-ray board.** Headline *"The carmaker app keeps retrying. Every read is refused."*, 9 green vertical burst ticks (`RETRYING · 9 IN 10 S`) hitting `locd`'s wall, `×64` in gate matching `64` in Proof Card, and only `insurer` receipts entering the chain. | **PASS** | **PASS** — burst ticks hitting the stop-bar dramatize kernel enforcement instantly. | **PASS** — `0` cloud disclosures vs `64` refusals; ledger has only `insurer`. | **PASS** |
| 10 | **`Xray-Pending.png`** *(X-ray · Pending C1)* | Headline *"Resume sharing is held at the gate until the car confirms."*, cyan *HELD IN LOCD · receipt #31* box at left, cyan `1 REQUEST HELD` chip in `locd`, dashed cyan `hmi_button · uid 205` chip, green `0` Proof Card (`71`), and `#31 HELD · NEEDS UID 205` in the ledger. | **PASS** | **PASS** — `cloud` stays green-blocked while held. | **PASS** | **PASS** *(Post-5s bug: `hmi_button` line connects to `tt_super`, not `locd`.)* |
| 11 | **`Xray-Tamper.png`** *(X-ray · Tamper copy)* | Emergency red `Receipts · Altered #23` lamp at top, giant red Proof Card (*"Log altered at entry #23"*), and red-bordered ticket `#23` (`× MAC MISMATCH` + broken red link to `#24`). | **PASS** | **PASS** — `locd` still blocks `cloud` (`×79`). | **PARTIAL** — 5-s impression is *"the car's proof is broken!"*; only smaller 14 px text clarifies it was a benign copy test. | **PASS** |
| 12 | **`Xray-CrashSOS.png`** *(X-ray · Crash + Restart)* | Red arrow firing across `sos · uid 240` to *Emergency services*, red `crashd` box, **three** colored cards stacked on the right (green Proof + red SOS `38 µs / 112 µs` + cyan Guardian Restarted `down 14 ms`), and 4 colored lamps lit at top. | **PASS** | **PASS** — `CLOUD STILL CUT OFF` chip + green `cloud` block. | **PASS** — compact green `0 sent · 86 refused`. | **PASS** — red lane + µs card, though visually crowded by simultaneous Guardian Restart. |
| 13 | **`DesignSystem.png`** *(Tokens & Components)* | Clean dark spec sheet: 12 color swatches with contrast numbers, 6 telltale lamps, motion curve table, view toggle, C1 pending banner, 2 Driver tiles, Driver/X-ray type scales, lane legend, status pills, and 18 stroke icons. | *N/A (System)* — Coherent, original, brand-free; omits the `WATCHING` chip state (`F-02`) and X-ray responsive rules (`F-03`). | — | — | — |

---

## 4. Cross-Cutting Specialist Evaluations

### A. Visual Identity, Generic Components & Clutter (`U6`)
- **Identity strength:** Unlike generic AI dashboards (glowing purple/blue cards, fake sparklines, Tailwind badge soup — several of which plagued M1's `04-unfollow-cutoff.png`), Lampline v0.2 earns a real automotive point of view through **dark-until-true ISO-2575 telltale lamps**, crisp hairline geometry, and an uncompromising `0` typographic focal point.
- **Remaining generic/cluttered spots:**
  1. **Hollow Driver tiles (`F-08`):** 330 px tall boxes with 130 px of empty `#12171B` fill read like unstyled flexbox cards.
  2. **Repetitive `Recent records` strip (`F-06`, `F-08`):** Three equal gray boxes saying `Insurer Speed 48 km/h / 42 km/h / 46 km/h` look like placeholder boilerplate and push the critical `Turned on Unfollow` mode record off-screen.
  3. **Flat undifferentiated footer buttons in X-ray:** `Verify`, `Tamper test (copy)`, `Retry cloud`, `Crash pulse`, `Kill guardian`, and `Reset (signed)` are 6 identical `#66727D` outlined rectangles in the bottom-right corner — `Crash pulse` and `Kill guardian` sit 12 px below `Verify` and `Tamper test (copy)` with almost identical visual weight, inviting mis-clicks during a live demo.
  4. **Simultaneous fault overload on `Driver-Crash` & `Xray-CrashSOS` (`F-07`):** Lighting 4 telltale lamps and 3 colored right-rail cards at once breaks Lampline's own "one framed focal card per state" rule.

### B. Demo / Video Cut Value (`Driver → QNX X-ray`)
- **Concept:** Pressing `X` during *"Cut off"* to reveal `locd` refusing `uid 220` with the exact same lamps, `18` refusals, and `receipt #24` is a **10/10 video transition concept**.
- **Execution blockers to fix before recording:**
  1. `<header>` horizontal padding mismatch (`48 px` vs `32 px`, `F-04`) causes the "fixed" top bar to jump `16 px` horizontally on the cut.
  2. In `Xray`, judges/presenters cannot click `Unfollow` or `Block uid 271` (`F-07`), so you cannot stay in X-ray and watch `locd` transition live from `SERVED · EXACT` (amber arrow) to `FD REVOKED · EACCES` (green wall) — which is the single best QNX visual beat (`AUDIT-G0-baseline.md` Strongest Moment #1).

### C. Technical Feasibility for Preact at `< 150 KB` (`U5`) & Motion Intent
- **DOM & CSS weight:** Current `telltale/web` Preact build is `20.90 KB` JS gz + `4.25 KB` CSS gz = **`25.15 KB` gz**. Implementing both `Driver` and `X-ray` views with inline SVG icons and CSS Grid in Preact will add `~6–8 KB` gz (`~33 KB` gz total JS+CSS — well below `150 KB`).
- **Font trap (`F-13`):** Every `.dc.html` loads **10 font weights** from Google Fonts (`Barlow` 400/500/600/700, `Barlow Condensed` 500/600/700, `JetBrains Mono` 400/500/700). Self-hosting 10 full `.woff2` files offline on QNX adds `~190–220 KB` and 10 sequential HTTP/1.1 fetches on `tt_httpd`. Subsetting to **5 Latin-basic `.woff2` files** (`~55 KB` total) keeps **JS + CSS + Fonts combined under `90 KB`** with zero external requests.
- **Motion discipline:** All keyframes (`tt-ignite`, `tt-view`, `tt-travel`) strictly animate `transform` and `opacity` (60 fps compositor-only) and disable cleanly under `@media (prefers-reduced-motion: reduce)`. However, `tt-travel` must be **SSE event-keyed**, never CSS `infinite` (`F-01`).

### D. Answers to Designer's Open Issues (`DESIGN-SPEC.md` §9)
1. **Open Issue #1 (`D6`):** Resolved by `CAPTAIN-DECISIONS-D0.md` §D6 — update spec field names to match (`F-06`).
2. **Open Issue #2 (`Discovery finding 1`):** Keep `"from a synthetic week"` bound to `H.synthetic`, and add receipt-seq citation slots for `F07` (`F-11`).
3. **Open Issue #3 (`Missing Discreet, standalone Restart, Driver Tamper`):** All three are needed (`F-07`, `F-12`).
4. **Open Issue #4 (`Self-hosted fonts`):** Trim from 10 weights to 5 subsetted `.woff2` files (`F-13`).
5. **Open Issue #5 (`5-second test & keyboard walk-through`):** Completed in §3 and `F-09`.
6. **Open Issue #6 (`Coordinates on Driver Crash SOS card`):** Keep coordinates (dispatchers use them), but demote from 22 px primary text to a secondary `16 px` `GPS FIX SENT` pill (`F-14`).

### E. Competition Compliance Verification (`docs/compliance/COMPLIANCE.md`)

| Rule | Scope | Status | Verification Evidence |
|---|---|---|---|
| **B3** | Functions as depicted in video & text | ⚠️ **FIX `F-01`, `F-06`** | `nav` packet/verdict (`F-01`) and 1-Hz SOS receipts (`F-06`) will not match real `tt_httpd` on QNX until corrected. |
| **B5 / B7** | Open-licensed fonts, icons, deps | ✅ **PASS** (once bundled) | Barlow, Barlow Condensed, JetBrains Mono are SIL OFL 1.1; custom 24 px stroke SVGs are original; must self-host `.woff2` (`F-13`). |
| **B6 / C8** | No third-party trademarks or car brand logos | ✅ **PASS** | Grep & visual inspection across all 13 PNGs and `.dc.html`: zero OEM marks, zero "AirTag"/Apple/Tesla names; uses *"carmaker app"* and *"Bluetooth tag"*. |
| **B8 / U8** | Benign simulation + restrained safety tone | ✅ **PASS** | `MOCK DATA` badge (D4), `"Simulated: Bluetooth, OBD and GNSS data"`, `(mock)`/`(emulated)` timing tags, and non-alarmist domestic-safety note present. |
| **C11** | No PII | ✅ **PASS** | Synthetic Sydney CBD loop coordinates (`-33.861512, 151.210814`); zero personal identifiers. |
| **E3** | Plain-text prior-art citations | ✅ **PASS** | X-ray footer cites `carmaker privacy modes, US10531341B1, US12696094, IETF DULT` in plain text without logos; add compact prior-art credit to Driver footer too (`COULD`). |

---

## 5. Numbered Findings (`F-01` – `F-16`)

### `MUST` — Required Before Approval

#### **F-01 · `MUST` · `nav` Gate Verdict & Disclosure Packet Will Fail on Real QNX (`INTERFACES.md` S2)**
- **Boards:** `Xray-Sharing`, `Xray-Unfollow`, `Xray-Noncompliant`, `Xray-Pending`, `Xray-Tamper`, `Xray-CrashSOS`, `DESIGN-SPEC.md` §6 (line 226)
- **Element:** `locd` gate row 1 (`SERVED · EXACT · 21:48:12`) and the `nav` lane's traveling white square (`■ one disclosure`, `animation: tt-travel 1s linear infinite` in `Xray-*.dc.html:41`).
- **Problem:** `DESIGN-SPEC.md` §6 binds every gate verdict and traveling white packet to `E:disclosure{client,precision,ts_ms}`. Per `INTERFACES.md` S2, **`locd` on QNX never writes a receipt and never emits `E:disclosure` for `navigation`** because `navigation` stays inside the car (`leaves_car: false`). Only the mock server emitted `disclosure` for `navigation`. Worse, `.dc.html` drives `tt-travel` with a free-running CSS `1s linear infinite` loop instead of SSE events.
- **Why it matters:** Under `G0-03` and `COMPLIANCE.md` B3, the demo video must be recorded against real `tt_httpd` on QNX. On QNX, `nav`'s verdict box will sit blank/uninitialized forever while `served` increments, and showing a *"one disclosure"* packet on an unreceipted in-car flow contradicts the ledger title (*"SIGNED BEFORE LOCATION LEAVES THE CAR"*).
- **EXACT fix:**
  1. Bind `nav`'s gate cell to `S.flows[client=="navigation"]`: display `SERVED · IN-CABIN` with `served {{served}}` (driven by `/api/state`, never `E:disclosure`).
  2. Remove the white `■ one disclosure` packet from the `nav` lane (render a steady `#6CC8F5` 4 px cabin line). Reserve the traveling white `10×10 px` receipt packet **exclusively** for off-car `E:disclosure` SSE arrivals (`cloud`, `insurer`, `sos`), triggered once per event (`animation: tt-travel 1000ms linear 1`, keyed on `event.seq` — never `infinite`).

#### **F-02 · `MUST` · Unrecognized BLE Tracker Falsely Labelled `○ KNOWN` on `Xray-Sharing`**
- **Boards:** `Xray-Sharing.png`, `Xray-Sharing.dc.html` (line 22), `DesignSystem.png`
- **Element:** Left column `/DEV/BLE · BLE_SIM (SIMULATED)` → row 1 `unknown-1` status badge (`○ KNOWN`).
- **Problem:** `unknown-1` has `known: false, status: "monitoring"` (`trips 2 · days 1 · monitoring`), yet `Xray-Sharing` stamps it **`○ KNOWN`** — identical to `driver-phone, key-fob` directly underneath it, and contradicting `Main.png` (*"Watching one unknown Bluetooth tag, seen on 2 trips so far"*). The template treated status as binary (`flagged` vs `known`) instead of the 3-state model (`known` | `monitoring` | `flagged`).
- **Why it matters:** Labelling an unknown tracking tag `KNOWN` in an anti-stalking security interface is a severe domain falsehood that any attentive judge will spot immediately.
- **EXACT fix:** Add a third status chip variant **`◌ WATCHING`** (`height: 26px`, `padding: 0 9px`, `border: 1px dashed #66727D`, `border-radius: 6px`, `color: #B3BDC6`, `8×8 px` dashed/hollow circle indicator) bound to `!known && status === "monitoring"`. Restrict `○ KNOWN` strictly to `known === true` (and `scanner` `uid 270`). Add `◌ WATCHING` to `DesignSystem`.

#### **F-03 · `MUST` · Fails `U4`: Zero `1440×900` Boards + `QNX X-ray` Overflows Laptop Screens by 382–542 px**
- **Boards:** Missing `1440×900` boards; missing `Xray` laptop boards; `Driver-Unfollow-1280.png`; `DESIGN-SPEC.md` §4
- **Element:** Viewport deliverables and X-ray horizontal grid math (`400px` left rail + `902px` min center schematic + `456px` right rail + `64px` outer padding = **`1822px` hard minimum width**).
- **Problem:** `DESIGN.md` `U4` requires `1920×1080`, `1440×900`, and `1280×800` with **no horizontal scroll and no clipped text**. Round 2 omitted `1440×900` entirely and omitted X-ray at laptop sizes. When a judge opens Telltale on a `1440×900` or `1280×800` laptop and presses `X`, X-ray overflows horizontally by `382 px` to `542 px`. Meanwhile, `Driver-Unfollow-1280.png` strips the `"Telltale"` wordmark, all mode-pill sub-labels, and the `"even in Unfollow"` SOS explanation.
- **Why it matters:** Judges test live repos on 13"–14" laptops (`1280×800` / `1440×900` CSS viewports). Horizontal scroll or clipped schematics in X-ray fails `U4` outright.
- **EXACT fix:**
  1. Add responsive artboards for **`1440×900` and `1280×800`** covering both `Driver-Unfollow` and `Xray-Unfollow`.
  2. **X-ray `@media (max-width: 1599px)` breakpoint:** Move the left rail (`Mode`, `/dev/obd`, `/dev/ble`) into a compact `60 px` 3-cell horizontal summary strip above a 2-column body (`minmax(720px, 1fr)` schematic + `360px` right rail + `24px` outer padding = fits `1128px` inside `1280px` with zero horizontal scroll); tighten schematic columns to `96px 14px 184px minmax(72px,1fr) 112px 16px 2px 28px 180px`; display 4 receipt cards instead of 5.
  3. **Driver `1280×800`:** Restore the `"Telltale"` wordmark (`20px/700`, compact lamp width `104px` with `gap: 6px` fits `1280px`), restore short mode sub-labels (`13px`: `All above`, `City only`, `Cut off cloud`), and keep one line under `SOS ready` (`Exact location after a crash, even in Unfollow`).

#### **F-04 · `MUST` · Top-Bar Padding Mismatch Shifts Header `16 px` on Every `Driver ↔ X-ray` Cut**
- **Boards:** All `Driver-*` (`padding: 0 48px` in `<header>`) vs all `Xray-*` (`padding: 0 32px` in `<header>`)
- **Element:** Shared top `<header>` bar (`Driver-Unfollow.dc.html:7` vs `Xray-Unfollow.dc.html:7`).
- **Problem:** `DESIGN-SPEC.md` §1 promises an **identical** top bar in both views so the video match-cut keeps header elements locked in place while the body crossfades. Because horizontal padding changes from `48 px` to `32 px`, pressing `X` shifts the wordmark `16 px` left, shifts the view toggle and `MOCK DATA` badge `16 px` right, and moves both vertical divider lines.
- **Why it matters:** Visually jitters on every toggle and ruins the precision of the hero video transition (`Driver-Unfollow → press X → Xray-Unfollow`).
- **EXACT fix:** Standardize `<header>` at `height: 88px; padding: 0 36px; gap: 24px` (with fixed `width: 164px` left brand slot and fixed right controls slot) identically across **all** `Driver` and `X-ray` 1920×1080 views so every lamp, hairline, and button maintains `(Δx = 0, Δy = 0)` on toggle.

#### **F-05 · `MUST` · X-ray Schematic Miswires `hmi_button` to `tt_super` and Places Cabin Display Outside `VEHICLE BOUNDARY`**
- **Boards:** `Xray-Pending` (connector bug); all 6 `Xray-*` boards (`VEHICLE BOUNDARY` topology bug)
- **Element:** (1) `Xray-Pending.dc.html:36` `hmi_button · uid 205` dashed line; (2) Column 7 `VEHICLE BOUNDARY ("right of the line leaves the car")` vs Column 9 `Driver display ("stays in the car")`.
- **Problem:**
  1. In `Xray-Pending`, `hmi_button · uid 205` is connected by a horizontal cyan dashed line directly to **`tt_super`**, whereas C1 / ADR-0011 specifies that `uid 205` writes to `/dev/location-confirm` owned by **`locd`** (and `tt_super` is never in the confirmation path).
  2. Every `Xray-*` board labels column 7 *"VEHICLE BOUNDARY — right of the line leaves the car"*, yet places **`Driver display · stays in the car`** in column 9 **to the right of that line**!
- **Why it matters:** QNX technical judges read architecture diagrams literally (`U7`). Showing `hmi_button → tt_super` misstates the security boundary, and putting an in-cabin display on the off-car side of the vehicle boundary defeats the diagram's primary spatial metaphor.
- **EXACT fix:**
  1. Route `hmi_button · uid 205` into the **top-right corner of `locd`** (vertical or L-shaped `2px dashed #6CC8F5` connector into row 3 col 3, tagged `/dev/location-confirm`), keeping `tt_super` strictly connected to `locd`'s top-left supervision port.
  2. Move `Driver display · stays in the car · served N` **to the left of the column 7 `VEHICLE BOUNDARY` line** (expand `nav · uid 210` across cols 5–6 as an in-cabin endpoint card `nav (uid 210) → Driver display · stays in the car`, leaving row 4 col 8–9 empty on the off-car side!). That creates an instant visual punch: **3 rows cross the vehicle boundary; row 1 stops inside the car.**

#### **F-06 · `MUST` · Spec Diverges from Approved `D6` Contract & Renders Fake 1-Hz Receipts Violating `G0-07`**
- **Boards:** `DESIGN-SPEC.md` §6 (lines 207–210); `Xray-CrashSOS.png`; `Driver-Crash.png`
- **Element:** Pending API bindings in spec; `Xray-CrashSOS` receipts `#35, #36, #37` (`sos EXACT` at `21:51:10`, `21:51:11`, `21:51:12`); `Driver-Crash` duplicate `21:51 Emergency SOS` cards.
- **Problem:**
  1. `CAPTAIN-DECISIONS-D0.md` §D6 standardized `S.pending: {mode, since_ts_ms, seq}`, SSE `E:mode_request: {mode, status, seq, ts_ms}`, and control action `cancel_request`. `DESIGN-SPEC.md` still specifies `S.pending.to`, `E:mode-request-expired`, and `C:cancel_pending`.
  2. On QNX (`AUDIT-G0-baseline.md` `G0-07`, `INTERFACES.md` `H7`), `locd` renews disclosure receipts on a **30-second lease per recipient**, never 1 receipt per second. Showing 3 SOS receipts in 3 seconds (`#35–#37`) and duplicate `21:51 Emergency SOS` cards misrepresents QNX's bounded-I/O lease design.
- **Why it matters:** Stale D6 names will cause immediate frontend/backend seam breakage; fake 1-Hz receipts contradict `G0-07` and won't match live QNX video capture.
- **EXACT fix:**
  1. Update `DESIGN-SPEC.md` §6 lines 207–210 to exact D6 names (`S.pending.mode`, `E:mode_request`, `C:cancel_request`).
  2. Replace `#35–#37` in `Xray-CrashSOS` (and duplicates in `Driver-Crash`) with realistic 30-s leased entries (`#24 driver MODE unfollow`, `#25 insurer SPEED`, `#26 sos EXACT` on crash release, `#27 insurer SPEED 0 km/h`) and update the X-ray ledger subtitle to: `Receipts · signed before location leaves the car · 30 s lease per recipient · /dev/location-ledger`.

#### **F-07 · `MUST` · Missing `Discreet` & Standalone `Guardian Restart` States, Missing Live Controls in X-ray, and Lost `Block` Button in Unfollow**
- **Boards:** Missing `Driver-Discreet`, `Xray-Discreet`, `Xray-GuardianRestart`; `Driver-Unfollow`, `Driver-Crash`, `Xray-*`
- **Element:** Storyboard coverage (`DESIGN.md` Deliverables); `Driver-Unfollow` `2 devices to check` summary; `Xray-*` `Mode` and `/dev/obd` panels.
- **Problem:**
  1. **Unrendered storyboard scenes:** Scene 3 (`Discreet` city-level `~11 km` sharing — critical so an abuser isn't tipped off by a sudden freeze) has **zero boards** in Driver or X-ray. Scene 7 (`Guardian crash & restart`) is merged into `CrashSOS`, lighting 4 colored telltale lamps simultaneously on `Driver-Crash` and stacking 3 colored cards on `Xray-CrashSOS` (violating *"one framed focal card per state"* and conflating `crashd` with `slay -s KILL locd`).
  2. **Broken Driver safety flow:** Tapping `Unfollow` collapses the Tracker Alert into `2 devices to check` and **removes the `Block the port device` button and safety-plan note**. A driver who cuts off cloud tracking first can no longer block the OBD dongle without re-enabling Sharing!
  3. **Missing X-ray controls:** Judges in `QNX X-ray` cannot toggle `Sharing / Discreet / Unfollow` or click `Block uid 271` without leaving X-ray, making it impossible to watch `locd` revoke an open `cloud` handle live inside the schematic.
- **Why it matters:** Leaves two of the 8 storyboard beats unverified, breaks the primary user journey (`Unfollow → Block OBD`), and blocks the best live X-ray demo interaction.
- **EXACT fix:**
  1. Add `Driver-Discreet` and `Xray-Discreet` (amber dashed `CITY · ~11 KM` lane, coarse `-33.9, 151.2` receipt) and separate `Xray-GuardianRestart` from `Xray-CrashSOS` (keep `Guardian: Running` unlit on `Driver-Crash` and `Xray-CrashSOS` unless restart was triggered).
  2. In `Driver-Unfollow` / `Driver-Pending`, add a `44 px` interactive **`Review & block…`** button inside the `2 devices to check` row that expands/swaps the full Tracker Alert card (preserving access to `Block the port device` and the safety note while in Unfollow).
  3. In `Xray-*`, add a compact `44 px` 3-way segmented control (`Sharing | Discreet | Unfollow`) inside `Mode · /dev/location-ctl` and a `44 px` `Block uid 271` button under `unknown-dongle` in `/dev/obd` (and visually separate destructive fault-injection buttons `Crash pulse` / `Kill guardian` from `Verify` / `Reset` in the footer with a subtle `#3A2220` border tint or `16 px` divider).

---

### `SHOULD` — High-Impact Improvements for a 9+ / 10 Score

#### **F-08 · `SHOULD` · Eliminate Hollow `330 px` Driver Tiles & Spatially Group `In-Car` vs `Outside the Car`**
- **Boards:** `Main`, `Driver-Discovery`, `Driver-Unfollow`, `Driver-Pending`, `Driver-Crash`
- **Element:** 4-column recipient tile row (`height: 330px` with ~130 px empty middle `<div style="flex:1"></div>`, `Driver-Unfollow.dc.html:16-36`) and 3-box `Recent records` strip.
- **Problem:** Four identical tall boxes with empty bellies look like a generic CSS flex grid, and placing `Navigation (Exact location)` directly next to `Carmaker app (Exact location)` with identical framing undermines `U2(a)` (*"2 places outside the car"* vs 3 active tiles). Meanwhile, the 3-card `Recent records` strip shows 3 repetitive `Insurer` boxes and pushes `receipt #24 (Turned on Unfollow)` off-screen.
- **Why it matters:** Directly upgrades visual craft (`U6`) and makes the 5-second read of `Main` and `Driver-Discovery` effortless (`U2`).
- **EXACT fix:**
  1. Split the row into two labelled groups separated by a `24 px` gap + `1px dashed #4B5865` vertical cabin divider: **`INSIDE YOUR CAR` (1 card: Navigation)** │ **`OUTSIDE YOUR CAR` (3 cards inside a shared `#0E1318` container: Carmaker app, Insurer, Emergency SOS)**.
  2. Reduce tile height from `330 px` to **`236 px`** (removing the dead interior void).
  3. Use the recovered vertical space to turn `Recent records` into a crisp 4-row signed log list (or pin the most recent mode-change record alongside the last 3 disclosures so `21:47 · Driver · Turned on Unfollow` remains visible!).

#### **F-09 · `SHOULD` · Fix Sub-Floor Typography (`11–12 px`), Invisible `1.70:1` Dashed Lanes & `role="img"` Screen-Reader Blackhole**
- **Boards:** All 12 UI boards (`Driver-*` and `Xray-*`)
- **Element:** Top-bar lamp labels (`12px` at 1920, `11px` at 1280); X-ray `JetBrains Mono` timestamps/coords (`13px`); inactive dashed lanes (`#36414B` on `#0B0E11` = `1.70:1`); unlit lamp icons (`#5E6A75` on `#12171B` = `3.26:1`); X-ray schematic `<div role="img">` (`Xray-Unfollow.dc.html:31`).
- **Problem:** Breaks `DESIGN-SPEC.md` §2's own floors (`14 px` Driver floor; `14 px` X-ray Mono floor). At 1080p YouTube bitrate, `11–12 px` condensed labels blur and `1.70:1` 1 px dashed lines vanish completely. Marking the schematic container `role="img"` instructs assistive tech to ignore all child text nodes (`FIFO 25/30/40`, `uid 210–260`, live verdicts, refusal counts).
- **Why it matters:** `U3` (WCAG 2.2 AA) and 1080p video legibility.
- **EXACT fix:**
  1. Raise top-bar lamp titles to **`13 px`** (`1280`) and **`14 px`** (`1920`); raise all X-ray `JetBrains Mono` text (`gnss_sim`, verdict timestamps, guardian pid/downtime) to **`14 px`**.
  2. Raise closed/dormant dashed lane stroke from `#36414B` to **`#4E5B68`** (`2.95:1` decorative line visibility; keep interactive controls at `#66727D` `3.9:1`) and unlit lamp icon stroke from `#5E6A75` to **`#788591`** (`4.6:1`).
  3. Change the X-ray schematic wrapper from `role="img"` to **`<div role="region" aria-label="QNX data-flow schematic">`** (keeping `aria-hidden="true"` on purely decorative connector lines) and add `aria-describedby` on the `REQUESTED · WAITING` Sharing button in `Driver-Pending`.

#### **F-10 · `SHOULD` · Make QNX's Crown-Jewel Kernel Mechanisms Visibly Explicit on the Schematic (`FD Revocation` + `Reply-Blocked SOS` + IPC Names)**
- **Boards:** All 6 `Xray-*` boards
- **Element:** `locd` gate header, `cloud` refused lane, `sos` dormant/released lane, and `gnss_sim` / `crashd` connectors.
- **Problem:** `AUDIT-G0-baseline.md` ("Strongest moments #1–#2") highlights **(1) revocation of an already-open fd (`generation` counter → `EACCES` on `read()`)** and **(2) `sos` (`FIFO 35`) parked `REPLY-BLOCKED` on `locd` (`_RESMGR_NOREPLY`) until woken via `MsgReply()` by `crashd`'s fixed-priority `FIFO 40` pulse**. Right now, X-ray buries *"Reply-blocked"* in right-rail prose while the `sos` schematic lane says **`NOTHING`**, omits open-fd revocation on `cloud`, and draws unlabeled lines for `MsgSend` and `MsgSendPulse`.
- **Why it matters:** Directly targets the **Best Use of QNX-Specific Technologies** bonus prize and `U7`. A QNX engineer glancing at the schematic should immediately see microkernel message-passing primitives, not generic microservice boxes.
- **EXACT fix:**
  1. On the `sos` lane when Armed, replace `NOTHING` with **`REPLY-BLOCKED · FIFO 35`** and draw a cyan/amber parked latch icon against `locd`'s right edge (`rcvid parked`), which snaps into the solid `#FF6F61` **`MsgReply · EXACT`** arrow on `Xray-CrashSOS`.
  2. On the `cloud` lane in Unfollow/Noncompliant, label the green stop-bar **`FD REVOKED · EACCES`** (`ConnectClientInfo` kernel uid check).
  3. Add crisp `12–13 px` `JetBrains Mono` protocol tags on the three IPC links: `MsgSend` (`gnss_sim → locd`), `ConnectClientInfo` (inside `locd` header), and `MsgSendPulse · FIFO 40` (`crashd → locd`).

#### **F-11 · `SHOULD` · Add Grounded QNX Receipt Citations to Discovery Card & Keep Proof Teaser On-Screen (`F07` / `G0-05`)**
- **Boards:** `Driver-Discovery.png` (and X-ray `/dev/obd` + `/dev/ble`)
- **Element:** Tracker Alert focal card (*"Signs your car may be tracked"*) and missing Proof slot.
- **Problem:**
  1. `Driver-Discovery` pushes the Proof placeholder completely off-screen (`U2(c)` failure).
  2. Per `CAPTAIN-DECISIONS-D0.md` §AI detective (`F07`), C detectors on QNX emit counts-only facts with **signed receipt sequence numbers**, and QNX verifies every number in the AI's plain-English summary. There is currently no visual slot for receipt citations or provenance verification, risking a bolted-on look when `telltale/ai/` integrates.
- **Why it matters:** *Innovation & AI Creativity* is a full judging pillar (scored 5/10 at G0). Showing **QNX-verified receipt citations** visually proves the AI is grounded by deterministic C telemetry rather than hallucinating.
- **EXACT fix:**
  1. Add tabular receipt range citations to Finding 1 (`Over 4 nights · signed records #104–#150 · synthetic week`) and a subtle provenance footer chip inside the card (`✓ Numbers verified against QNX receipts` when AI prose is active; rule-based copy by default).
  2. Tighten Alert card vertical padding slightly (`20px 24px`, `12px` row padding) so a compact `52 px` dashed Proof teaser row (`Proof it is off — starts when you tap Unfollow`) fits above `SOS ready`, passing all four `U2` checks on `Driver-Discovery`.

#### **F-12 · `SHOULD` · Clarify Copy-Tamper vs Live Corruption & Define Driver Tamper Behaviour (Open Issue #3)**
- **Boards:** `Xray-Tamper.png`; missing Driver tamper treatment
- **Element:** Top-bar `Receipts · Altered #23` red lamp, red Proof Card (`Log altered at entry #23`), and Verify panel.
- **Problem:** `POST /api/control {"action":"tamper_demo"}` mutates a **disposable copy** (`ARCHITECTURE.md` §4: *"never touches the real ledger"*). Lighting the global top-bar lamp emergency red and turning the `"Proof it is off"` card red makes a 5-second viewer think Telltale's live ledger was compromised! Moreover, if a user presses `X` to switch to `Driver` while the tamper result is displayed, no Driver state exists.
- **Why it matters:** Prevents judges from misreading a successful security self-test as a system failure, and prevents UI undefined state on view switch.
- **EXACT fix:**
  1. When displaying a `tamper_demo` copy result, badge the Proof Card header and `Receipts` lamp **`TAMPER TEST (COPY) · CAUGHT #23`**, keep the big `0` green (since the live ledger is intact!), and highlight the red failure specifically in the Copy Verification callout + broken receipt `#23` (`× MAC MISMATCH · EDITED PAYLOAD CAUGHT`).
  2. Reserve full-red Proof Card + `Receipts: Altered #n` lamp for a genuine `/api/ledger/verify` failure on the live file, and specify a corresponding red status card in `Driver` view (`Signed record check failed at #23`) so pressing `X` never lands on an undesigned screen.

#### **F-13 · `SHOULD` · Make Crash Latency Bar Data-Driven & Trim Offline Fonts from 10 Files to 5 (`U5`)**
- **Boards:** `Xray-CrashSOS.dc.html` (lines 65–69); all `.dc.html` `<helmet>` font links
- **Element:** Crash µs timeline markers (`left: 125px`, `left: 368px`) and Google Fonts stylesheet (10 weights).
- **Problem:**
  1. Timeline marker positions are hardcoded in pixels (`125px`, `368px`) for mock constants `38 µs` and `112 µs`. Real QNX values (or missing `e2e_latency_us` per `D3`/`W13`) will misalign or overflow the bar.
  2. Bundling 10 full `.woff2` files adds `~200 KB` and 10 sequential HTTP/1.1 requests on `tt_httpd`.
- **Why it matters:** Truthful geometry (`U1`) + fast, sub-150 KB offline QNX asset delivery (`U5`).
- **EXACT fix:**
  1. Compute marker position dynamically (`left: clamp(8%, (latency_us / e2e_latency_us) * 100%, 92%)` with end square at `100%`; hide the bar and show the single `Pulse → guardian release` row cleanly when `e2e_latency_us` is absent). Ensure `source === "qnx"` renders `(emulated)` while `source === "mock"` renders `(mock)`.
  2. Subset (`U+0020-007E, U+00B5, U+00D7, U+2013-2026, U+2192`) and self-host **only 5 `.woff2` files**: `Barlow` (`400`, `600`, `700`), `Barlow Condensed` (`600`), and `JetBrains Mono` (`400`, `700`) — total font payload `~55 KB`, keeping **JS + CSS + Fonts < `90 KB`**.

---

### `COULD` — Final Polish to Reach Award-Winning Craft

#### **F-14 · `COULD` · Tone Down Active Mode Pill Luminance & Secondary-Style Coordinates on `Driver-Crash` (Open Issue #6)**
- **Boards:** `Driver-Crash.png`
- **Element:** `Unfollow` `#EDF1F4` solid white pill (bottom-left) and `22 px` raw coordinates in `Emergency SOS` card.
- **Problem:** The huge pure-white `Unfollow` button (`380×108 px` of `#EDF1F4`) has higher luminance mass than the red `Emergency SOS` card, competing for visual priority during a crash. Raw 6-decimal coordinates look slightly clinical as primary body copy.
- **EXACT fix:** When `S.sos_released === true`, style the active mode segment with `#1B2228` fill + `2px solid #52D98F` border + `#EDF1F4` text (quietly confident, letting red `Emergency SOS` own the room), and place coordinates inside a neat `16 px` mono pill (`GPS FIX SENT · -33.8615, 151.2108`).

#### **F-15 · `COULD` · Communicate the 15-Second Auto-Expiry Window Calmly on `Driver-Pending`**
- **Boards:** `Driver-Pending.png`
- **Element:** Pending loosening card sub-copy (`Requested at 21:49:40`).
- **Problem:** `Xray-Pending` notes *"Expires after 15 s"*, but `Driver-Pending` omits it, leaving drivers/viewers unsure whether an unconfirmed request lingers indefinitely.
- **EXACT fix:** Keep the no-ticking-digits rule, add *"Expires automatically after 15 seconds if not confirmed"* beside `Requested at hh:mm:ss`, and optionally animate a subtle `2 px` cyan hairline (`transform: scaleX(1 → 0)` over `15s linear`, disabled under `prefers-reduced-motion`).

#### **F-16 · `COULD` · Surface a Photographable Chain-Head Fingerprint on the Proof Card (`AUDIT-G0-06`)**
- **Boards:** `Driver-Unfollow`, `Xray-Unfollow`
- **Element:** Proof Card bottom verification row (`Signed log verified`).
- **Problem:** Per `AUDIT-G0-baseline.md` `G0-06`, showing the latest receipt number + short MAC prefix gives the driver an external check value against later truncation or rewrite.
- **EXACT fix:** Append a muted right-aligned mono fingerprint pill on the Proof Card's verified row (`#28 · b8e2f051` in X-ray; `Record #28 · check b8e2` in Driver).

---

## 6. Top 5 Changes That Would Most Raise the Design Score

Ranked strictly by **Judging Score Lift** (*Design* + *Best Use of QNX* + *Technological Implementation* + *Innovation & AI Creativity*):

1. **Fix X-ray's QNX Truthfulness & Microkernel Topology (`F-01` + `F-05` + `F-10`):** Stop faking `E:disclosure` packets on `nav`, wire `hmi_button (uid 205)` to `locd` (not `tt_super`), keep `Driver display` inside `VEHICLE BOUNDARY`, and make **`FD REVOKED · EACCES`**, **`REPLY-BLOCKED · FIFO 35`**, and **`MsgSend / ConnectClientInfo / MsgSendPulse`** explicit on the schematic lanes. *Turns the X-ray from a nice diagram into an unmistakable QNX-bonus-prize winner.*
2. **Lock the `Driver ↔ X-ray` Match-Cut & Add Live Mode/OBD Controls to X-ray (`F-04` + `F-07`):** Unify `<header>` geometry (`Δx = 0` across `X` toggle), add `Sharing | Discreet | Unfollow` + `Block uid 271` directly inside X-ray so judges can watch `locd` revoke an open handle live in the schematic, and keep `Review & block…` accessible in `Driver-Unfollow`. *Makes both the 3-minute video cut and interactive judging seamless.*
3. **Deliver True Laptop Responsiveness (`1440×900` & `1280×800`) for Both Views (`F-03`):** Add the responsive X-ray breakpoint (collapsing the left rail into a top bar so the `1822 px` layout fits `1280 px` with zero horizontal scroll) and restore the `"Telltale"` wordmark and SOS reassurance at `1280×800`. *Eliminates an immediate `U4` failure on judges' laptops.*
4. **Redesign Driver Recipient Tiles to Separate `Inside Car` vs `Outside Car` & Eliminate Hollow Card Space (`F-08`):** Replace the 4 equal `330 px` hollow boxes with a visually divided **`INSIDE YOUR CAR` (1) │ `OUTSIDE YOUR CAR` (3)** layout at `236 px` height, plus a 4-row signed record list that keeps the `Turned on Unfollow` mode receipt visible. *Pushes Driver view from "clean dark UI" to true automotive HMI craft and nails the 5-second test on every screen.*
5. **Complete the Storyboard (`Discreet` + Decoupled `Guardian Restart`), Fix `unknown-1` `WATCHING` Chip, & Ground Discovery Citations (`F-02` + `F-06` + `F-07` + `F-11`):** Render `Discreet` (`~11 km` city lane), decouple `CrashSOS` from `GuardianRestart` so 4 lamps/3 cards don't collide, fix the false `KNOWN` badge on `unknown-1`, match 30-s receipt leases + `D6` names, and cite QNX receipt IDs on Discovery findings. *Closes every credibility gap between UI, C core, and AI detective.*

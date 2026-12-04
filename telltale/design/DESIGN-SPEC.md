# Telltale dashboard: design spec, "Lampline" v0.1 (Phase 1)

- **Author:** `tt-uiux-design-claude`
- **Date:** Dec 5, 2026
- **Charter:** `docs/ops/DESIGN.md` (U1–U8)
- **Status:** Phase 1 draft for the Independent UI/UX Reviewer and the Captain.

**Deliverable format (Captain's change, Dec 5):** the screens are design-canvas artboards, not Figma and not loose PNGs. The canvas project is at `<scratchpad>/telltale-canvas/project/`. It contains `canvas.json`, `Main.dc.html`, `Unfollow.dc.html`, `CrashSOS.dc.html`, `Unfollow-1440.dc.html`, `Unfollow-1280.dc.html` and `DesignSystem.dc.html`. The Captain publishes it. I made no `prototype/` or `screens/` folder in the repo. My own review renders are in `<scratchpad>/shots/*.png`.

All values on the artboards are **synthetic and illustrative**. They are shaped exactly like `telltale/web/mock/server.ts` and carry the `MOCK DATA` source badge (D4). Timings are labelled `(mock)`.

---

## 1. Concept and identity

### Research basis (described, not copied)
- **Automotive telltales and ISO 2575 color semantics.** Red means danger or act now. Amber means caution or check. Green means a function is engaged. Blue/cyan means information. A real telltale is *dark until it has something to say*. That restraint is the core of glanceability.
- **ISO 15008 legibility for in-vehicle displays.** Character height and contrast are tuned for a short glance. We use large numerals, condensed caps for labels, and contrast ≥ 4.5:1 everywhere (most text is 6–17:1).
- **Night-mode cockpit palettes.** A low-luminance surface keeps saturated color only where it carries meaning, so the driver isn't dazzled. There are no glows, gradients or decorative color.
- **Mission-control and aerospace instrumentation.** We borrow schematic "mimic" diagrams, where the plant is drawn as connected components and state is shown on the lines. We also borrow fixed positions, where nothing moves between states and only a component's state changes.
- **Modern design systems.** Tokens, a strict type scale, 44 px targets and focus rings.

### Directions considered
1. **"Glass cockpit".** An avionics primary-flight-display look: tapes, bezels and dense numeric readouts. It's credible for engineers, but it hides the human story ("who is tracking me") behind instrumentation, and it drifts toward a generic sci-fi HUD.
2. **"Forensic receipt".** A light, paper-like page led by the signed ledger, with typewriter data and stamps. It's strong on "proof", but it feels like a document, not a car, and it under-sells the real-time QNX behaviour (pulse, restart).
3. **Chosen: "Lampline".** A **telltale lamp cluster** sits above a **mimic schematic of the QNX location guardian**, at night.
   - The name Telltale *is* a dashboard warning lamp, so the top bar is a lamp row. Six original lamps stay dark until a condition is true, then light up.
   - Below, the microkernel story is drawn literally. The GNSS source feeds `locd` (the `/dev/location` resource manager) under `tt_super`. Precision lanes run to four separate client processes, each labelled with its kernel-supplied uid. The lanes then cross a dashed **vehicle boundary** to their recipients. `crashd`'s FIFO-40 pulse enters the gate from below.
   - **Why:** it answers the four U2 questions in the order a judge reads (lamps → schematic headline → proof → SOS). It makes QNX visible as the mechanism, not as decoration (U7). It also has an identity no stock template has.

### Identity in one line
**Lampline:**
- **Palette:** night graphite `#0B0E11` with four lamp colors used only for meaning: amber `#FFB547`, green `#52D98F`, red `#FF6F61`, cyan `#6CC8F5`.
- **Type:** Barlow (DIN-like road-sign grotesque), Barlow Condensed (lamp labels), JetBrains Mono (uids, pids, hashes, µs).

### Color semantics (fixed across the product)

| Color | Means | Used for |
|---|---|---|
| Amber | Location is leaving the car, or a device needs checking | Location-out lamp, off-car lanes, flagged tracker chips |
| Green | Protection engaged or verified | Unfollow lamp, proof card, cut-off marker, verified chain |
| Red | Emergency | SOS lamp, SOS card, crash pulse |
| Cyan | The QNX system itself | Gate border, in-car nav lane, kernel-uid shield, guardian restart |

**Color is never alone:**
- every lamp has a word value;
- every lane has a line pattern plus a text label;
- every chip has a shape (diamond = flagged, ring = known, check = verified, stop = cut off, square = altered).

---

## 2. Design tokens

### Color (contrast measured with the WCAG relative-luminance formula)

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `bg` | `#0B0E11` | page | text-1 17.0:1 |
| `bar` | `#0F1317` | top bar, footer | text-3 6.5:1 |
| `surface-1` | `#12171B` | unlit lamp tile, guardian card | text-1 15.9:1 |
| `surface-2` | `#161C21` | process chips, receipts | text-3 6.0:1 |
| `surface-3` | `#1B2228` | gate | text-3 5.6:1, cyan 8.6:1 |
| `line` | `#232B32` | hairline dividers (decorative) | n/a |
| `line-2` | `#36414B` | chip outlines, dashed slots (non-interactive) | 1.9:1, decorative only |
| `control` | `#66727D` | **outline of interactive controls** | 3.9:1 on bg (≥ 3:1, WCAG 1.4.11) |
| `text-1` | `#EDF1F4` | primary text | 17.0:1 |
| `text-2` | `#B3BDC6` | secondary text | 10.2:1 |
| `text-3` | `#8E9AA5` | captions, labels | 6.7:1 (5.6:1 worst case on surface-3) |
| `lamp-amber` | `#FFB547` | caution | 11.0:1 on bg; ink on amber 11.0:1 |
| `lamp-green` | `#52D98F` | engaged / verified | 10.8:1; 9.9:1 on `green-bg` |
| `lamp-red` | `#FF6F61` | emergency | 7.1:1; 6.6:1 on `red-bg` |
| `lamp-cyan` | `#6CC8F5` | system | 10.3:1 |
| `ink` | `#0B0E11` | glyph on a lit lamp | ≥ 7.1:1 on every lamp color |
| `green-bg` / `red-bg` | `#0E1A14` / `#1F1312` | flat tint behind the proof / SOS cards | text-2 9.4:1 / 9.5:1 |

### Type scale

| Token | Font | Size / weight | Use |
|---|---|---|---|
| `num-xl` | Barlow, tabular | 80/700 (60 compact) | the proof "0" |
| `num-l` | Barlow, tabular | 34/700 | refused count |
| `display` | Barlow | 32/600 (26, 22 compact) | schematic headline, mode title |
| `title` | Barlow | 20–22/600 | card titles |
| `body` | Barlow | 15/400, line height 1.45 | explanations |
| `small` | Barlow | 13/400 | metadata (floor size: nothing smaller than 12) |
| `label` | Barlow Condensed | 12–13/600–700, caps, +0.10–0.12em | eyebrows, lamp labels, lane labels, chips |
| `data` | JetBrains Mono | 12–16/400–700, tabular | uid, pid, coordinates, MAC, µs |

**Fonts:** all three are SIL OFL 1.1.
- **The canvas** loads them through its single allowed Google Fonts `css2` link.
- **The offline QNX build must self-host woff2 subsets** (Latin, about 25 KB each, 6 files at most) in `telltale/web/public/fonts/`, with `font-display: swap`.
- **Fallback stack:** `'Helvetica Neue', Arial` / `'Arial Narrow'` / `ui-monospace, Menlo`.
- None of these font files are in the repo yet. That's a Phase 2 task for the Web department.

### Spacing, radius, elevation
- **Spacing:** 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 px.
- **Radius:** chip 6, control/lamp/chip-card 10, card 14.
- **Elevation:** none. No shadows and no glows. Depth comes from hairlines plus surface steps (`bg` → `surface-1` → `surface-2` → `surface-3`). Only the *current state's* focal card is framed, so there is one framed card per state.

### Motion

| Token | Duration | Easing | Property |
|---|---|---|---|
| `motion.fast` | 120 ms | ease-out | opacity (hover/press) |
| `motion.lamp` | 220 ms | `cubic-bezier(.2,0,0,1)` | opacity 0.25→1, scale 0.94→1 (lamp ignite) |
| `motion.state` | 240 ms | `cubic-bezier(.2,0,0,1)` | opacity crossfade of a card's state |
| `motion.packet` | 1000 ms | linear | translateX across a lane, matching the 1 Hz poll in §3 |
| `motion.breathe` | 2000 ms | ease-in-out | opacity of the "Live" dot only |

---

## 3. Component inventory

| Component | Variants | Notes |
|---|---|---|
| **Lamp** | off · amber · green · red · cyan | 42 px tile (36/32 compact) plus a caps label and a word value. It lights only when its condition is true |
| **Source badge** | `MOCK DATA` · hidden for `qnx` | Neutral outline plus a hatched glyph. Deliberately not amber, so it doesn't read as a warning lamp |
| **Mode block** | sharing · discreet · unfollow | Mode tile plus a 32 px title |
| **Primary button** | light fill | Only one per screen ("Unfollow"); 64 px |
| **Secondary button** | outline (`control` color) | ≥ 44 px; the hold variant has a clock glyph |
| **Gate** (`locd`) | normal · restarted | Spans the four client rows; cyan border |
| **Process chip** | normal · red accent (SOS released) | Mono name plus a shield and uid |
| **Precision lane** | exact (solid 4) · city (dashed 4) · speed (dotted 3) · nothing (hairline) · **refused** (green stop bar + `n× EACCES`) | Pattern encodes precision; color encodes in-car / off-car / SOS |
| **Disclosure packet** | 10 px square | One per `disclosure` event |
| **Vehicle boundary** | dashed vertical rule | Lanes that cross it end in an arrowhead |
| **Supervisor / crash chips** | `tt_super`, `crashd` (normal · pulsed) | Connected to the gate with stubs |
| **Status chip** | flagged ◆ · known ○ · verified ✓ · cut off ⊘ · altered ■ | Shape plus word plus color |
| **Proof card** | reserved slot (sharing) · full · compact | The slot keeps the layout stable between states |
| **SOS card** | armed (unframed) · released (red frame + µs timeline) | Timeline markers are shape-keyed to the rows |
| **Guardian card** | running · restarted (3-step track) | |
| **Receipt ticket** | disclosure · mode (green `UNFOLLOW ON` marker) | Linked by connectors into a chain |
| **Verify block** | verified · altered | With the Verify and Tamper test (copy) buttons |
| **Footer** | honesty line plus demo controls | |

All icons are original stroke icons on a 24 px grid with a 1.8 px round stroke. They are pin, pin-off, cloud, nav, gauge, beacon, tag, plug, shield-check, restart, chain, pulse, satellite, lock and hatch, and the mark is a pin-off inside a lamp-lens rounded square. They contain no emoji, brand marks or vehicle silhouettes.

---

## 4. Layout grids

The root is fixed at the frame size: it's an in-car screen with no scrolling. The structure is the same at every size: **top bar** / **three columns** (control + sweep │ schematic │ proof + SOS + guardian) / **receipts strip** / **footer**. Columns are separated by hairlines, not boxed into cards.

| | 1920 × 1080 (video) | 1440 × 900 | 1280 × 800 |
|---|---|---|---|
| Outer padding / gap | 32 / 20 | 24 / 16 | 20 / 12 |
| Top bar | 92 | 80 | 68 (tagline and uptime dropped) |
| Left / right column | 448 / 476 | 352 / 372 | 308 / 330 |
| Center (schematic) | fluid, about 880 | fluid, about 640 | fluid, about 570 |
| Column inner padding | 28 | 20 | 16 |
| Schematic | 9 columns (source, link, gate 156, precision, process 150, lane, boundary, lane, recipient 196); rows 54 / 4 × 84 / 54 | **compact:** no source column (position stays in the API but isn't drawn), single-line process chips, recipient shows "served n" only | compact, gate 100 |
| Receipts strip | 172, 7 tickets | 160, 5 tickets | 146, 4 tickets |
| Footer | 64, includes the prior-art credit | 60, short honesty line | 56 |
| Dropped at this size | n/a | control explanation sentence, legend's kernel-uid note | also the "Block" button (moves to a dialog), the SOS/guardian explanation sentences |

All three sizes were checked in headless Chromium: document width equals the viewport, and the overflow probe reports 0 clipped text nodes.

---

## 5. Motion spec (transform and opacity only)

| Trigger (data) | Motion | Duration |
|---|---|---|
| `disclosure` event | A packet travels gate → client lane (`translateX` 0→100%, opacity in/out) | 1000 ms linear, one per event, no looping |
| A lamp's condition becomes true | Lamp ignite (opacity + scale) | 220 ms |
| `refusal` event | Refused counter digit: `translateY(4px)`→0 with fade | 120 ms |
| `mode` event | Proof slot crossfades from reserved to full; cloud lane crossfades to the refused marker | 240 ms |
| `crash` event | SOS lamp ignites; `crashd` chip and SOS lane crossfade to red; SOS card crossfades in; timeline markers fade in at their µs positions | 220–240 ms |
| `guardian_restart` | Gate opacity drops to 0.35 for `downtime_ms` (clamped to ≥ 200 ms so it can be seen; the real value is printed), then returns; steps tick in sequence | 3 × 120 ms |
| `ledger_verify` | Verify block crossfades between verified and altered | 240 ms |

**`prefers-reduced-motion: reduce`:**
- no packet travel (the counters still update);
- no scale;
- state swaps are instant (0 ms);
- the Live dot doesn't breathe.

This is implemented in the artboards with `@media (prefers-reduced-motion: reduce) { * { animation: none !important } }`.

The artboards loop the packet and run the lamp ignite once, only to preview the motion. In the product, each packet is spawned only by a real `disclosure` event (U1).

---

## 6. U1 data-binding table

**Source key:** `S` = `GET /api/state`; `E:<type>` = SSE event; `L` = `GET /api/ledger`; `V` = `GET /api/ledger/verify` or `E:ledger_verify`; `C:<action>` = `POST /api/control`. "Static" means a fixed label. Static labels that quote §3 constants (uids, FIFO priorities) must be kept in sync with `ARCHITECTURE.md` §3.

### Top bar

| Element | Binding |
|---|---|
| Lamp "Location out", lit/value | `S.flows[]` where `leaves_car && precision != none`. Value is the count ("2 off-car"), or the single precision ("Speed only", "SOS only"); lit amber if any off-car flow other than `sos` has `precision` exact/city |
| Lamp "Unfollow" | `S.mode` (`unfollow` → "On", `discreet` → "Discreet", lit green; `sharing` → "Off", dark) |
| Lamp "Trackers" | count of `S.obd[].status == flagged` plus `S.ble[].status == flagged`; lit amber if > 0 |
| Lamp "SOS" | `S.sos_released` (true → "Released", lit red; false → "Armed", dark) |
| Lamp "Guardian" | `S.guardian.restarts` plus the last `E:guardian_restart` (lit cyan "Restarted" for 60 s after the event, then "Running"; dark) |
| Lamp "Receipts" | `V.ok` (true → "Verified", dark; false → "Altered #`bad_entry`", lit red) |
| `MOCK DATA` badge | `S.source == "mock"` (D4); hidden for `qnx` or when absent |
| Uptime | `S.uptime_s`, formatted |
| Live dot | client-side `EventSource.readyState == OPEN` (the connection, not telemetry) |

### Left column

| Element | Binding |
|---|---|
| Mode title / tile | `S.mode` |
| Explanation sentence | static copy per `S.mode` |
| "Unfollow" button | `C:unfollow_on` |
| "Discreet: share city only" | `C:unfollow_discreet` |
| "Hold 2 s to resume sharing" | `C:unfollow_off` after a 2 s hold (W9); static note |
| Sweep title "N devices flagged" | the same count as the Trackers lamp |
| Bluetooth row: tag id, trips, days, status | `S.ble[]` where `known == false`: `tag`, `trips_seen`, `days`, `status`; live updates from `E:ble` |
| Diagnostic-port row: uid, requests, last PID, status | `S.obd[]` where `device == "unknown-dongle"`: `uid`, `requests`, `last_pid`, `status`; `E:obd` |
| "Block after you confirm" | confirm dialog, then `C:obd_block` (and `obd_unblock`) |
| Known row | `S.obd[status==known]` (device, uid, last_pid) plus `S.ble[known==true]` (tag) |
| Safety note | static copy |

### Center schematic

| Element | Binding |
|---|---|
| Headline / sub-headline | template chosen by (`S.mode`, `S.sos_released`, count of off-car flows); numbers inside come from `S.flows` |
| `gnss_sim` lat / lon / km/h / trip | `S.position.lat`, `.lon`, `.kmh`, `.trip`; "simulated · 1 Hz" is static |
| Gate `pid` | `S.guardian.pid` |
| Gate "Restarted" chip | shown after `E:guardian_restart` |
| Gate "/dev/location", "resource manager", "FIFO 25" | static (§3) |
| `tt_super` chip, `crashd` chip, all uids, FIFO numbers | static (§3) |
| `crashd` chip red state + "Crash pulse delivered" | `E:crash` received / `S.sos_released` |
| Lane pattern + label per client | `S.flows[client].precision` |
| Refused marker `n× EACCES` | `S.flows[client].refused` when `precision == none` and `S.mode != sharing`; increments on `E:refusal` |
| Packet | one per `E:disclosure` for that client |
| Lane crosses the boundary (arrowhead) | `S.flows[client].leaves_car && precision != none` |
| Recipient "served n · refused m" | `S.flows[client].served`, `.refused` |
| "dormant" | `client == sos && !S.sos_released` |
| Recipient names | static, plain-language names for the four §4 client ids |
| Legend | static |

### Right column

| Element | Binding |
|---|---|
| Proof slot (sharing) | shown when `S.proof` is absent; static copy |
| Proof "receipt #n" | `S.proof.since_seq` (D5) |
| Proof "Since Unfollow at hh:mm:ss" | `S.proof.since_ts_ms` |
| Proof big "0" | `S.proof.cloud_disclosures` |
| Proof "18 attempts refused" | `S.proof.refused` |
| Proof "Signed log verified" | `S.proof.verified` |
| Proof "28 receipts" | `V.entries` |
| Proof red state | `V.ok == false` → "log altered at entry #`bad_entry`" |
| Proof tamper-evidence line | static (G0-06 wording) |
| SOS armed card | `!S.sos_released`; static explanation |
| SOS released card | `S.sos_released`; coordinates = `S.position` at release |
| "Pulse → guardian release" | `E:crash.latency_us` + suffix `(mock)` if `S.source == mock`, else `(emulated)` |
| "Crash → SOS app has coordinates" | `E:crash.e2e_latency_us` (D3), same suffix; **the row and its timeline marker are hidden when the field is absent** |
| Timeline marker x positions | proportional to `latency_us` and `e2e_latency_us` (0 at the left edge) |
| "Cloud still cut off" chip | `S.flows.cloud.precision == none` |
| Guardian running | `S.guardian.pid`, `.restarts` |
| Guardian restarted card: pid | `E:guardian_restart.pid` |
| Guardian "Mode reloaded" | `E:guardian_restart.mode_restored` |
| Guardian "down n ms" | `E:guardian_restart.downtime_ms` (or `S.guardian.last_restart_ms`) + `(mock)` / `(emulated)` |
| Guardian "restarts n" | `S.guardian.restarts` |

### Receipts strip

| Element | Binding |
|---|---|
| Ticket `#seq`, time, client, precision, data | `L.entries[]`: `seq`, `ts_ms`, `client`, `precision`, `data` (the last N) |
| Ticket MAC prefix | `L.entries[].mac`, first 8 hex characters |
| "UNFOLLOW ON" marker | `entry.precision == "mode" && entry.data == "unfollow"`; its seq matches `proof.since_seq` |
| "Chain verified · n entries" | `V.ok`, `V.entries` |
| Verify | `GET /api/ledger/verify` |
| Tamper test (copy) | `C:tamper_demo` |

### Footer

| Element | Binding |
|---|---|
| Honesty line, prior art | static (§6) |
| Retry cloud | `C:cloud_noncompliant_on` |
| Crash pulse | `C:crash` |
| Kill guardian | `C:kill_guardian` |
| Reset | `C:reset_demo` |

**What I deliberately left out because §4 doesn't back it:**
- the co-owner phone view (Phase 2, if the Captain wants it, can be derived from `flows.cloud`);
- any "AI explanation" text (the `ai/` service doesn't exist yet, per G0-05; a slot is reserved for Phase 2);
- a map (no basemap tiles offline, and a map invites the reading "we track you");
- `/api/history` charts.

---

## 7. Accessibility (WCAG 2.2 AA)

- **Contrast:** every text pair is ≥ 5.6:1, and most are 10–17:1 (table in §2). Interactive outlines use `control` at 3.9:1. Lit-lamp glyphs are ≥ 7:1 on their lamp.
- **Never color alone (1.4.1):**
  - lamps carry a word;
  - lanes carry a pattern and a caps label;
  - chips carry a shape;
  - the refused state is a bar plus the words "REFUSED n× EACCES";
  - the SOS timeline markers are shape-keyed (ring, square) to their rows.
- **Lit vs off differs in lightness,** not just hue: a solid light tile against a dark tile.
- **Targets:** every button is ≥ 44 px tall. The 64 px primary is reachable without precision.
- **Keyboard:**
  - Tab order follows the reading order: Unfollow → Discreet/Hold → Block → Verify → Tamper → demo controls.
  - Focus is a 3 px cyan ring with a 2 px offset (`:focus-visible`).
  - The hold-to-resume control must also accept a 2 s Space/Enter press, with progress announced.
- **Semantics:**
  - the top lamps sit in a `role="status"` group;
  - the schematic is `role="img"` with an `aria-label`, and its numbers are duplicated as readable text in the recipient column;
  - sections use `aria-labelledby`;
  - decorative SVGs are `aria-hidden`.
- **Live regions (Phase 2 implementation):** announce `mode`, `crash` and `ledger_verify` changes politely. Don't announce every `disclosure`.
- **Reduced motion:** honoured (§5).
- **Tone:** restrained wording, no alarm language. The tracker note suggests a safety plan, not removal.

---

## 8. Iteration log (each pass reviewed by looking at the rendered PNGs)

**Iteration 1, first render:**
- Proof numeral: the mono "0" read as a slashed/dotted glyph at 68 px.
- Lane label: "NOTHING · DORMANT" was clipped.
- Dead space: about 100 px of empty space sat under the schematic.
- Sharing state: the right column was two-thirds empty.
- 1280: the schematic broke (the uid wrapped under the process name, recipient counts overflowed, the `tt_super` chip overflowed).

**Iteration 2:**
- Proof numerals: switched to Barlow tabular at 80/34 px.
- Lane label: shortened to "Nothing", with "dormant" moved to the recipient.
- Schematic: rows went from 70 to 84 px and the gate from 140 to 156 px, so it fills the column height.
- Proof slot: the sharing state now shows a dashed **reserved proof slot** of the same height as the card. It tells the story ("starts when you turn on Unfollow") and keeps the layout stable across states.
- Compact schematic: single-line process chips, the source column dropped, and the recipient shows "served n" only.
- Crash note: merged into one sentence.
- SOS timings: shape keys added to the rows.
- Receipt tickets: MAC moved to the bottom with a chain glyph.
- Packets: captured mid-lane so the "one disclosure" legend is visible.

**Iteration 3:**
- 1440: the left column overflowed into the receipts header. I dropped the control explanation sentence at compact sizes and shortened the safety note.
- Footer: prior art now fits on one line at 1920.
- Contrast audit: secondary-button outlines were 1.9:1, below the 3:1 non-text minimum. I added the `control` token `#66727D` (3.9:1).
- SOS timeline: the end marker clipped the card edge; fixed the scale.
- Fonts: `/dev/location` is now 12 px in the compact gate.
- Head: removed the extra preconnect link (one font link only).
- Copy: changed "cloud attempts refused" to "attempts refused", because D5 `refused` isn't limited to cloud attempts.
- Markup: a tag-balance check passes on all six `.dc.html` files.

---

## 9. Known gaps (honest)

- **Storyboard coverage:** only 3 of the 8 storyboard states are drawn. Still missing: AI discovery, discreet mode, non-compliant refused, ledger tamper (red) and a standalone guardian restart.
- **No visible "altered" state:** it's specified, and its chip is on the design-system board, but no artboard shows it.
- **Discreet mode is untested visually:** the city dashed lane is specified but not on an artboard.
- **Fonts aren't self-hosted yet.**
- **The 5-second test is untested by a third party.**

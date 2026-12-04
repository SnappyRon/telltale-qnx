# Telltale dashboard: design spec, "Lampline" v0.2 (Design Round 2)

- **Author:** `tt-uiux-design-claude`
- **Date:** Dec 5, 2026
- **Charter:** `docs/ops/DESIGN.md` (U1–U8)
- **Status:** Round 2 draft for the Independent UI/UX Reviewer and the Captain.

**What changed from v0.1:**
- **Two views** (Operator decision): Driver and QNX X-ray.
- **C1 pending loosening** (`docs/architecture/CAPTAIN-DECISIONS-D0.md`, ADR-0011). The browser "Hold 2 s" is removed everywhere.
- **The Captain's X-ray review notes C1–C3:** a live verdict gate, legible receipts, and a recipient column that isn't cramped.
- **Coverage:** 5 driver states, 6 X-ray states, a laptop check and the design system.

**Deliverable:** design-canvas artboards in `<scratchpad>/telltale-canvas/project/` (`canvas.json` + 13 `.dc.html`), published by the Captain. My review renders are in `<scratchpad>/shots2/`. All values are **synthetic and illustrative**, shaped like `telltale/web/mock/server.ts`, and carry the `MOCK DATA` badge (D4). Timings are labelled `(mock)`.

---

## 1. Concept and identity (kept from v0.1)

**Lampline** is a telltale lamp cluster above the moment, at night.
- **Lamps:** the name Telltale *is* a dashboard warning lamp. The six original lamps stay dark until a condition is true, following the dashboard-telltale and ISO 2575 color tradition (red = act now, amber = caution, green = engaged, cyan = information).
- **Palette:** night graphite `#0B0E11`. Lamp colors are used only for meaning: amber `#FFB547` (location leaving the car, or something to check), green `#52D98F` (protection on, verified), red `#FF6F61` (emergency, altered), cyan `#6CC8F5` (the QNX system, a held request).
- **Type:** Barlow, Barlow Condensed and JetBrains Mono, all SIL OFL 1.1.

**Directions rejected in v0.1:**
- **"Glass cockpit"** (avionics tapes): it hides the human story.
- **"Forensic receipt"** (paper ledger): it feels like a document and under-sells real time.

### The two-view model (new in v0.2)

| | **Driver** (the product) | **QNX X-ray** (the mechanism, for judges) |
|---|---|---|
| Question it answers | "Who gets my location, is it off, can I prove it, is SOS OK?" | "How does QNX enforce that?" |
| Reading distance | 1 m in-car glance: headline 48 px, tile word 28 px, proof numeral 104 px, nothing below 14 px | 1080p video: headline 30 px, data ≥ 14 px, receipt titles ≥ 16 px |
| Contains | lamps, 4 recipient tiles, big Sharing / Discreet / Unfollow control, tracker alert with safety note, Proof card, SOS status, recent signed records in plain words, pending panel | locd gate with live per-client verdicts, kernel uids, FIFO priorities, `tt_super`, `crashd`, `hmi_button`, precision lanes, vehicle boundary, `/dev/obd` + `/dev/ble`, the receipt chain, the µs timeline, demo controls |
| Never contains | uids, pids, FIFO numbers, hashes, `/dev` paths, demo buttons | n/a (but it keeps the plain-language headline sentence) |

**The switch:**
- **Control:** a segmented control in the top bar, "Driver | QNX X-ray", with a wheel icon and a layers icon and an `X` key hint. Each segment is a real `<button aria-pressed>`, 44 px tall.
- **What stays put:** the top bar (wordmark, lamps, toggle, source badge) is identical in both views, so a video cut keeps the lamps fixed. Only the body changes, with a 240 ms crossfade that rises 12 px (transform + opacity).
- **State:** it is preserved because both views render the same `/api/state` snapshot. The view is a client-only preference.
- **Video beat:** Driver-Unfollow ("you tap Unfollow") → press X → Xray-Unfollow ("under the hood, locd refuses the cloud process by its kernel uid 220"). Same lamps, same numbers, same receipt #24.

---

## 2. Design tokens

### Color

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `bg` | `#0B0E11` | page | text-1 17.0:1 |
| `bar` | `#0F1317` | top bar, footer | text-3 6.5:1 |
| `surface-1` | `#12171B` | tiles, segmented track, unlit lamp | text-1 15.9:1 |
| `surface-2` | `#161C21` | process chips, receipts | text-3 6.0:1 |
| `surface-3` | `#1B2228` | gate | text-3 5.6:1 |
| `line` / `line-2` | `#232B32` / `#36414B` | hairlines, non-interactive outlines | decorative |
| `control` | `#66727D` | interactive outlines | 3.9:1 (≥ 3:1, WCAG 1.4.11) |
| `text-1` / `text-2` / `text-3` | `#EDF1F4` / `#B3BDC6` / `#8E9AA5` | text | 17.0 / 10.2 / 6.7:1 |
| `amber` / `green` / `red` / `cyan` | `#FFB547` / `#52D98F` / `#FF6F61` / `#6CC8F5` | meaning | 11.0 / 10.8 / 7.1 / 10.3:1; `ink` glyphs on them ≥ 7.1:1 |
| `green-bg` / `red-bg` / `amber-bg` / `cyan-bg` | `#0E1A14` / `#1F1312` / `#1C1710` / `#0F1820` | flat tints behind the focal card only | text-2 ≥ 9.3:1 on each |

### Type

| Token | Driver | X-ray |
|---|---|---|
| numeral | 104/700 Barlow tabular (proof "0") | 80/700 |
| headline | 48/600 | 30/600 |
| card title | 28–30/600 | 20–22/600 |
| tile word / control label | 28/700 · 24/600 | n/a |
| body | 18–20/400 | 15–16/400 |
| label (Barlow Condensed caps) | 14–15/600 | 13–14/600–700 |
| data (JetBrains Mono) | coordinates only, 22 | 14–16 (≥ 14 everywhere) |
| floor | 14 | 13 (footer/captions only) |

**Fonts:** the canvas uses one Google Fonts `css2` link. For offline QNX, the woff2 subsets must be self-hosted (open item for Web).

### Spacing, radius, elevation, motion
- **Spacing:** 4 · 8 · 12 · 16 · 24 · 32 · 48.
- **Radius:** chip 6, control 10, card 14, driver tile/panel 18.
- **Elevation:** no shadows and no glows. There is one framed focal card per state.
- **Motion:**

| Token | Value |
|---|---|
| lamp ignite | 220 ms `cubic-bezier(.2,0,0,1)`, opacity + scale 0.94→1 |
| view switch | 240 ms, opacity + translateY 12→0 |
| state crossfade | 240 ms |
| disclosure packet | 1000 ms linear, translateX |
| refusal burst tick | 220 ms each, staggered 60 ms |
| reduced motion | everything 0 ms |

---

## 3. Component inventory

| Component | Variants | View |
|---|---|---|
| Lamp | off · amber · green · red · cyan | both (top bar) |
| **View toggle** | Driver active · X-ray active | both |
| Source badge | `MOCK DATA` · hidden for `qnx` | both |
| **Recipient tile** | exact (solid) · speed (dotted) · cut (green stop bar) · ready (dim) · SOS released (red) | Driver |
| **Mode control** (segmented) | Sharing · Discreet · Unfollow active; **Requested** (cyan dashed segment + "REQUESTED · WAITING") | Driver |
| **Pending panel** | the cyan focal card: "Resume sharing requested · confirm on the car console", Cancel request | Driver |
| **Tracker alert** | the amber focal card: 3 fact-based findings + Block port device + safety note | Driver |
| Tracker summary | calm (nothing flagged, watching) · mini (2 to check) | Driver |
| Proof card | reserved slot · full · compact · **altered (red)** | both |
| SOS card | ready (unframed) · released (red) | both; µs timeline in X-ray only |
| **Recent records** | 3 plain-language records from the ledger (time, who, what) | Driver |
| **Gate with verdicts** | per client: Served · exact/speed (light tile + check) · Refused · reason (green tile + ×, count) · Refused · dormant (dim) | X-ray |
| Lane | exact · city · speed · nothing · refused · **refused burst** (9 ticks + "RETRYING · n in 10 s") | X-ray |
| `hmi_button` chip | waiting (cyan dashed), shown only while a request is held | X-ray |
| Receipt ticket | data (MAC prefix) · mode (UNFOLLOW ON) · **held** (HELD · NEEDS UID 205) · **bad** (red, MAC MISMATCH, broken link) | X-ray |
| Verify block | chain verified · tamper detected | X-ray |
| Device rows | `/dev/obd`, `/dev/ble`: flagged · known | X-ray |

**Icons:** all original, on a 24 px grid with a 1.8 px round stroke. v0.2 adds city, wheel, layers, console, moon, hourglass and x. No emoji and no brand marks.

---

## 4. Layouts

**Driver 1920 × 1080:**
- top bar 92, padding 48, column gap 48, right column 600, footer 52;
- left column: eyebrow + 48 px headline → 4 tiles (330 tall) → recent records (or the pending panel) → mode control (108 tall), anchored at the bottom like a car's control strip;
- right column: the focal card first, then secondary status.

**Driver 1280 × 800:**
- top bar 72 (wordmark text dropped, lamps 118 wide), right column 400;
- tiles 2 × 2 in a horizontal variant, 2 records;
- the mode control is 72 tall with the sub-labels dropped.
- The overflow probe reports 0 clipped nodes.

**X-ray 1920 × 1080:**
- top bar 92; columns 400 │ fluid (about 950) │ 456;
- schematic grid: source 112 · link 20 · **gate 214** · precision ≥ 96 · process 128 · lane ≥ 20 · boundary 2 · lane ≥ 36 · **recipient 222**;
- rows: 46 / header 88 / 4 × 68 / 46;
- receipts 196 tall with **5 tickets**; footer 64 (honesty + prior art + uptime, plus the demo controls).

All 13 boards pass the overflow probe (document width = viewport, 0 clipped text nodes).

---

## 5. C1: pending loosening (in-car confirmation through locd)

**Behaviour (ADR-0011, D0-F02):**
1. `unfollow_off` (or unfollow → discreet) returns `{"ok":true,"pending":true}`.
2. `locd` writes a signed `driver|mode-request|sharing` receipt and keeps the current mode in force.
3. It commits only on a write to `/dev/location-confirm` from kernel-verified uid 205 (`hmi_button`). Any other uid gets EACCES.
4. If nothing arrives in 15 s, a `mode-request-expired` event fires.

**Driver (Driver-Pending):**
- The headline becomes "Still cut off while your request waits".
- A cyan pending panel reads: "Resume sharing requested · Confirm on the car console to resume. Until then Unfollow stays on and nothing changes." It has a "Waiting for in-car confirmation" chip, "Requested at hh:mm:ss" and a **Cancel request** button.
- The Sharing segment shows a cyan dashed outline with "REQUESTED · WAITING". Unfollow stays the active, filled segment.
- The Proof card stays green.
- **There is no countdown.** The panel clears on the commit, expiry or cancel event.

**X-ray (Xray-Pending):**
- The headline is "Resume sharing is held at the gate until the car confirms."
- The gate header shows "1 request held".
- A dashed cyan `hmi_button · uid 205 · in-car console · waiting` chip is wired to the gate.
- The left Mode panel shows "Held in locd · receipt #31 · mode → sharing from uid 200 (tt_httpd) · commits only on /dev/location-confirm from uid 205; any other uid gets EACCES; expires after 15 s".
- The receipt chain ends with ticket #31 `driver MODE-REQUEST sharing · HELD · NEEDS UID 205`.

**Demo reset:** the footer button reads "Reset (signed)". It goes through `locd` (C2) and appears in the chain as a mode receipt.

---

## 6. U1 data-binding table

**Source key:**
- `S` = `GET /api/state`
- `E:<type>` = SSE event
- `L` = `GET /api/ledger`
- `V` = `GET /api/ledger/verify` / `E:ledger_verify`
- `H` = `GET /api/history`
- `C:<action>` = `POST /api/control`
- "static" = a fixed label; §3 constants (uids, FIFO) must track `ARCHITECTURE.md` §3
- **PROPOSED D6** = a field this design needs that §4 doesn't have yet. It needs Captain/Core approval and must not ship as a constant.

### Shared top bar

| Element | Binding |
|---|---|
| Lamp "Location out" | `S.flows[]` with `leaves_car && precision != none`. Value: count or single precision; lit amber if a non-SOS flow is exact/city |
| Lamp "Unfollow" | `S.mode` |
| Lamp "Trackers" | count of `S.obd[].status==flagged` + `S.ble[].status==flagged`; "None flagged" when 0 |
| Lamp "SOS" | `S.sos_released` |
| Lamp "Guardian" | `E:guardian_restart` within 60 s → "Restarted", else "Running" |
| Lamp "Receipts" | `V.ok` / `V.bad_entry` ("Altered #n", lit red) |
| `MOCK DATA` badge | `S.source=="mock"` (D4) |
| View toggle | client-only UI state (not data) |

### Driver view

| Element | Binding |
|---|---|
| Headline / sub-headline | template by (`S.mode`, `S.sos_released`, pending, off-car count) |
| Tile word + line pattern, per recipient | `S.flows[client].precision` (+ `leaves_car`; SOS uses `S.sos_released`) |
| Tile names and "Stays in / Leaves the car" | static names for the four §4 client ids; "leaves" from `leaves_car` |
| Recent records (3) | last 3 `L.entries`: `ts_ms`→time, `client`→friendly name, `precision`+`data`→phrase (e.g. "Speed 48 km/h", "Turned on Unfollow"). Never the MAC |
| Mode control: active segment | `S.mode` |
| Mode control: Sharing button | `C:unfollow_off` |
| Mode control: Discreet button | `C:unfollow_discreet` |
| Mode control: Unfollow button | `C:unfollow_on` |
| "REQUESTED · WAITING" segment | **PROPOSED D6:** `S.pending` present (or the `{"pending":true}` control response) |
| Pending panel shown / cleared | **PROPOSED D6:** `S.pending: {to, since_ts_ms, seq}` + `E:mode_request`; cleared by `E:mode` (commit), `E:mode-request-expired`, or cancel |
| "Requested at" | **PROPOSED D6:** `S.pending.since_ts_ms` |
| Cancel request | **PROPOSED D6:** `C:cancel_pending` (alternatively re-sending `C:unfollow_on`; Core to choose) |
| Alert finding 1: "47 cloud checks while parked overnight · over 4 nights · from a synthetic week" | `H.records` where `client=="cloud" && parked`, counted in the overnight window and grouped by night; `H.synthetic==true` → the "synthetic week" wording. *After C7/F07 this becomes a `tt_detect` fact id with receipt seqs. Do not hard-code (D0-F09)* |
| Alert finding 2: Bluetooth tag | `S.ble[known==false && status==flagged]`: `trips_seen`, `days` |
| Alert finding 3: port device | `S.obd[device=="unknown-dongle"]`: `requests` |
| Block the port device | confirm dialog → `C:obd_block` |
| Safety note | static |
| Tracker summary (calm) | `S.ble[status==monitoring].trips_seen`; "nothing flagged" when the flagged count is 0 |
| Tracker summary (mini) | flagged count, `trips_seen`, `requests` |
| Proof card | `S.proof.since_ts_ms`, `.cloud_disclosures` (big 0), `.refused`, `.verified` (D5); absent → reserved slot |
| SOS card | `S.sos_released`; coordinates `S.position.lat/lon`; "Carmaker app still cut off" = `S.flows.cloud.precision=="none"` |
| Footer | static honesty line |

### X-ray view (additions to v0.1's table, which still holds for the lanes, recipients, proof, SOS µs, guardian and verify)

| Element | Binding |
|---|---|
| Gate verdict (one per client) | the most recent of `E:disclosure{client,precision,ts_ms}` → "Served · precision", or `E:refusal{client,reason,ts_ms}` → "Refused · reason". The count `×n` = `S.flows[client].refused`. The time comes from `ts_ms` |
| Gate pid, "Restarted" chip | `S.guardian.pid`; `E:guardian_restart` |
| "1 request held" chip, `hmi_button` chip | **PROPOSED D6:** `S.pending` |
| Burst ticks and "RETRYING · n in 10 s" | `E:refusal` for `client=="cloud"` with `ts_ms` in the last 10 s (client-side window); one tick per event, at most 9 drawn |
| Mode panel: "set at receipt #n" | the last `L.entries` with `precision=="mode"` |
| Mode panel: held box | **PROPOSED D6** + the `mode-request` receipt seq from `L` |
| `/dev/obd` rows | `S.obd[]`: `device`, `uid`, `requests`, `last_pid`, `status` |
| `/dev/ble` rows | `S.ble[]`: `tag`, `trips_seen`, `days`, `known`, `status` |
| Receipt ticket variants | `L.entries[]`. Held = `precision=="mode-request"`; mode = `precision=="mode"`; bad = `seq==V.bad_entry` (the window is centred on `bad_entry` when `!V.ok`) |
| Tamper texts ("Log altered at entry #n", "Tamper detected · entry #n of m · copy") | `V.ok`, `V.bad_entry`, `V.entries`; "copy" is static (`tamper_demo` verifies a copy per §4) |
| Demo controls | `C:cloud_noncompliant_on`, `C:crash`, `C:kill_guardian`, `C:reset_demo` (signed through locd, C2) |
| Uptime | `S.uptime_s` |

**Deliberately not shown:**
- an AI chat or AI wording (the facts will be explained by the AI layer later);
- the co-owner phone;
- a map;
- any countdown.

---

## 7. Accessibility (WCAG 2.2 AA)

- **Contrast:** every text pair is ≥ 5.6:1 (§2). Interactive outlines are 3.9:1.
- **Never color alone:**
  - lamps carry a word;
  - tiles carry a word plus a line pattern;
  - verdicts carry an icon plus a caps word;
  - chips carry a shape;
  - the pending state carries a dashed outline, the word "REQUESTED" and an hourglass;
  - the bad receipt carries a 2 px border, × and "MAC MISMATCH".
- **Lightness:** lit vs off lamps and the active vs inactive segment differ in lightness, not only hue.
- **Targets:** every control is ≥ 44 px (driver segments 108, cancel 56).
- **Keyboard:**
  - Tab order: view toggle → mode segments → pending Cancel → alert Block → (X-ray) Verify / Tamper / demo.
  - `X` toggles the view.
  - Focus is a 3 px cyan ring.
  - The pending panel is `role="status"`, so it is announced politely. The alert and SOS cards are `role="status"`.
- **Semantics:** the schematic is `role="img"` with a label, and its numbers are repeated as text. Decorative SVGs are `aria-hidden`.
- **Reduced motion:** all animation is off (`@media (prefers-reduced-motion: reduce)`).
- **Tone:** "Signs your car may be tracked", a restrained safety note, and no alarm words.

---

## 8. Iteration log

**v0.1:** three passes; see git history for the v0.1 spec.

**Round 2, iteration 1 (first render of all 13 boards):**
- Driver: premium and calm. But Driver-Unfollow had a dead band of about 230 px between the tiles and the mode control.
- X-ray: the locd header was cramped (title touching the border); the `tt_super` sub-label and the `hmi_button` chip overflowed into the boundary line; the recipient counts overflowed ("served 206 · refused 71"); the refused lane label wasn't in caps; the GNSS box wrapped badly.
- 1280: the lamps collided ("LOCATION OUT" over its neighbour).
- **Fixes:**
  - header row raised to 88 px with "LAST VERDICT" as its sub-label;
  - `tt_super` shortened to "FIFO 30";
  - `hmi_button` made a two-line chip spanning only the lanes;
  - recipient column 196 → 222 px with ≥ 36 px lanes beyond the boundary (Captain note C3);
  - caps on the refused lane;
  - the 1280 wordmark text dropped and lamps given 118 px.

**Round 2, iteration 2:**
- X-ray: the caption row still collided ("…KERNEL UID VEHICLE BOUNDARYRECIPIENT"). The boundary caption moved beside its line in row 2 ("right of the line leaves the car").
- Driver: added **Recent records**, a data-backed plain-language receipt viewer, which fills the dead band; the tiles went to 330 px.
- **Tamper board broke:** nested `sc-if` inside `sc-for` inside `sc-if`. My preview resolver mis-matched it, and nesting is a silent-failure risk in the DC engine too. All ticket variants are now **flat**: one `sc-if` per complete ticket with mutually exclusive flags (`isData` / `isMode` / `isHeld` / `isBad`), and no nesting anywhere.

**Round 2, final checks:**
- all 13 boards render with 0 clipped text nodes;
- the tag-balance check passes;
- driver boards contain no `uid`, `FIFO`, `pid`, `/dev/`, hashes or demo buttons (grep-verified);
- "Hold 2 s" appears nowhere.

---

## 9. Open issues

1. **D6 needs a decision:** `S.pending`, the `mode_request` event and a cancel action are required by C1's UI and don't exist in §4. I marked them PROPOSED rather than invent values silently.
2. **Discovery finding 1** depends on `/api/history` (synthetic, and today hard-coded per D0-F09). It should bind to `tt_detect` facts once C7/F07 land.
3. **Not drawn:**
   - Driver Discreet (the city lane is specified, and its segment exists);
   - the X-ray guardian restart alone (it's combined with crash);
   - a Driver view of the tamper state (driver-facing copy is undecided: should the driver see "log altered" from a demo copy?).
4. **Fonts aren't self-hosted yet** (offline QNX).
5. **Untested:** the 5-second test and the keyboard walk-through are not yet done by the reviewer.
6. **The Driver SOS-released card shows coordinates** (`S.position`). Confirm this is wanted in the car UI.

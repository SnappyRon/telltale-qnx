# Telltale dashboard: design spec, "Lampline" v0.4

- **v0.4 (Dec 7, 2026):** brings the spec in line with the Captain's DQ-1 rulings (`docs/reviews/dashboard-quality/DQ-1-RULINGS.md`):
  - amber outline vs fill (§1, §2a);
  - the quiet selected segment and press states (§3a);
  - the binding motion rule (§2b);
  - the glance-tier copy heuristic (§2c);
  - source and link states (§3b);
  - wording changes (§5a).
  Where v0.3 text below conflicts with a v0.4 section, **v0.4 wins**. Build reference: `tt/web` @ 13b47c4 (DQ-2).

---

*v0.3 (Design Round 3) follows, with the v0.4 sections inserted.*

- **Author:** `tt-uiux-design-claude`
- **Date:** Dec 5, 2026
- **Charter:** `docs/ops/DESIGN.md` (U1–U8)
- **Responds to:** `telltale/reviews/UIUX-r1.md` (tt-uiux-rev-agy, CHANGES REQUIRED, 7.2/10) and the Captain's round-3 rulings.

**Deliverable:**
- 19 design-canvas artboards + `canvas.json` in `<scratchpad>/telltale-canvas/project/`;
- review renders in `<scratchpad>/shots3/`;
- all values are synthetic, shaped like `telltale/web/mock/server.ts`, and badged `MOCK DATA` (D4); timings are `(mock)`.

**Truth sources checked for this round:**
- `docs/architecture/INTERFACES.md` (S2, H7, Q5–Q7);
- `docs/architecture/CAPTAIN-DECISIONS-D0.md` (C1, C2, D6, F07);
- ADR-0002 (ConnectClientInfo on every I/O), ADR-0003 (generation revocation; discreet does not revoke), ADR-0004 (crashd `MsgSendPulsePtr`, prio 40), ADR-0005 (sos reply-blocked, `_RESMGR_NOREPLY`, `MsgReply`), ADR-0006 (30 s leases, `driver|mode|…`, coalesced `guardian|refused|cloud:<n>`), ADR-0011 (`/dev/location-confirm`, uid 205).

---

## 1. Concept, identity and the two-view model

**Lampline** is a telltale lamp cluster above the moment, at night.
- **Palette:** night graphite `#0B0E11`. Lamp colors carry meaning only:
  - amber: location leaving the car (**outline**) or something to check (**fill**); see §2a, v0.4;
  - green: protection on, verified;
  - red: emergency or a real failure;
  - cyan: the QNX system, a held request.
- **Type:** Barlow / Barlow Condensed / JetBrains Mono, all OFL.
- **Rejected directions (v0.1):** "glass cockpit" and "forensic receipt".

**Two views of one moment:**
- **Driver** is the in-car product, legible at 1 m. It shows no uids, pids, FIFO numbers, hashes, `/dev` paths or demo controls (grep-verified on all Driver boards).
- **QNX X-ray** is the mechanism, for judges.
- **The switch:** a "Screen | QNX X-ray" segmented control plus the `X` key. ("Screen" since D8: the car's centre display, simulated in a browser; the footer says so. **v0.4:** the "or phone" claim was removed by ruling 5. A 390 px layout is SHOULD, and the claim may return only if that layout passes its acceptance test.) The top bar is **pixel-identical** in both views at each size (F-04): at 1920 it is 88 px tall, with 36 px padding, a 164 px brand slot and a 432 px right slot; laptop sizes have their own fixed values. Only the body crossfades, over 240 ms with a 12 px rise.
- **Video beat:** Driver-Unfollow → `X` → Xray-Unfollow. Same lamps, same 18 refusals, same receipt #183.

---

## 2. Tokens (changes from v0.2 in **bold**)

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` / `surface-1` / `surface-2` / `surface-3` | `#0B0E11` / `#12171B` / `#161C21` / `#1B2228` | page / tiles / chips / gate | text-1 ≥ 14:1 |
| **`group`** | `#0E1318` | "Outside your car" container | n/a |
| `line` / `line-2` | `#232B32` / `#36414B` | decorative hairlines only | decorative |
| **`line-3`** | `#4E5B68` | dashes that **carry meaning** (nothing/parked lanes, empty slots, boundary of groups) | 2.8:1 on bg |
| `control` | `#66727D` | interactive outlines | 3.9:1 |
| **`lamp-off`** | `#788591` | unlit lamp glyphs | 4.8:1 on surface-1 |
| `text-1/2/3` | `#EDF1F4` / `#B3BDC6` / `#8E9AA5` | text | 17.0 / 10.2 / 6.7:1 |
| `amber` / `green` / `red` / `cyan` | `#FFB547` / `#52D98F` / `#FF6F61` / `#6CC8F5` | meaning | ≥ 7.1:1; ink on each ≥ 7.1:1 |
| **`fault-border`** | `#6A3A35` | fault-injection button outlines (paired with red icons) | n/a |

**Type and size floors:**

| | Driver | X-ray | Notes |
|---|---|---|---|
| Body / data floor | 14 px | 14 px (incl. mono, gnss, verdict times) | condensed caps labels: 13 px floor |
| Lamp titles | **14 px** at 1920, **13 px** at laptop sizes | same | shared top bar |
| Large type | proof numeral 104, headline 46, tile word 28 | headline 28 | |

**Fonts (F-13):** **5 files only**: Barlow 400/600/700, Barlow Condensed 600, JetBrains Mono 400/700. All weights were remapped to that set. Self-host Latin subsets (about 55 KB) for the offline QNX build.

**Motion:**

| Token | Value |
|---|---|
| lamp ignite | 220 ms |
| view switch | 240 ms |
| **disclosure packet** | **1000 ms × 1, spawned per off-car `disclosure` SSE event** (never `infinite`) |
| refusal burst tick | 220 ms, staggered 60 ms |
| reduced motion | all 0 ms |

### 2a. Amber: outline vs fill (v0.4, ruling 3 / HMI-03)

| Meaning | Treatment | Where |
|---|---|---|
| **Exposure:** location leaves the car; the normal Sharing state; the MOCK DATA badge | **Outlined** amber: 1.5–2 px amber border, amber glyph and text on `surface-1`, **no amber background** | Location Out lamp, carmaker tile icon, the Sharing selected segment, the MOCK DATA badge |
| **Check or act:** a flagged tracker or port device, a finding | **Filled** amber: amber background, `bg` ink | Trackers lamp when lit, the finding icons and the badge in the alert card |
| **Precision line** (solid = exact) | 4 px solid amber meter, kept as is | tile meter; it encodes precision, not severity |

- **Test:** in clean Sharing (no flagged device), the Screen has 0 elements with an amber `background-color` other than the precision meter.
- **Test:** in the discovery state, filled amber appears only on the Trackers lamp and inside the alert card.
- The word, glyph and pattern still carry meaning everywhere (never colour alone).

### 2b. Motion rule (v0.4, binding, ruling 2)

**Allowed:**
- one-shot motion triggered by exactly one real state change or SSE event;
- **≤ 300 ms**, with press feedback ≤ 100 ms (the disclosure packet stays at 1000 ms × 1);
- only on the element that changed;
- the new value is readable at t = 0 (colour and opacity transitions run *from* the old state; no text is hidden while it animates);
- all of it is off under `prefers-reduced-motion`.

**Forbidden:**
- loops or `infinite`;
- marching dashes;
- particles or "flow" on lanes;
- idle glow or pulse;
- timer-driven motion;
- number count-ups;
- anything more frequent than real events.

| Element | Trigger | Motion |
|---|---|---|
| Lamp ignite | lamp state change | `background-color`, `border-color`, `color` over 220 ms (v0.3's transform-only rule was dead and is replaced) |
| Tile, tile icon, meter, tile word | precision change | colour over 200–240 ms |
| Mode segment | `S.mode` change | border, background and colour over 200 ms |
| Proof card | appears on Unfollow | settles once over 240 ms, translate only, readable at t = 0 |
| Refused count | value change | settles once over 200 ms, keyed on the value |
| Press (`:active`) | pointer down | `scale(0.98)` + `surface-2`, no transition; under reduced motion a tint only |
| View switch | toggle or `X` | 240 ms crossfade + 12 px rise (unchanged) |
| Notices | expiry, restart, commit | 220 ms enter, 4 s life |

**Test:**
- every `getAnimations()` entry has `iterations == 1`;
- each starts within 50 ms of a DOM change caused by an event;
- nothing is running 1 s after the last event;
- under reduced motion, nothing runs at all.

### 2c. Glance-tier copy (v0.4, ruling 1)

- **What it is:** a design heuristic, never a compliance claim.
- **Where it applies:** lamp values, the Screen headline, alert titles, and mode and held-request titles. Each is at most about **30 characters**.
- **Exempt:** detail text, records, the X-ray and any phone layout.
- **Never drop** "simulated", "(emulated)", "synthetic" or the approved AI sentence to meet the limit.

---

## 3. Components (new or changed in **bold**)

- **Driver:**
  - **tile groups**: "Inside your car" (1 tile) │ dashed divider │ "Outside your car" (3 tiles in a shared container). Tiles are 300 / 290 / 236 px tall at 1920 / 1440 / 1280;
  - **mode control** with short sub-labels at laptop sizes. **v0.4:** the quiet selected style is now used in *every* state (§3a); the v0.3 white active segment is withdrawn;
  - **pending panel** (D6) with the expiry note (F-15);
  - **recent records**: a 4-row list with the mode receipt pinned;
  - **tracker alert** with receipt-range citation and a "Rule-based wording" provenance chip, plus a **Proof teaser**;
  - **tracker summary with "Review and block…"**;
  - **SOS released card with a "GPS fix sent" pill**;
  - **live-verify-failure card** (F-12; design-system board).
- **X-ray:**
  - **left rail with a live 3-way mode control and "Block uid 271"**, which collapses to a **summary strip** at laptop sizes;
  - **gate verdicts**: In-cabin · exact (nav, counter-bound), Served · precision, Refused · reason ×n, **Reply-blocked (rcvid parked)**, **Released · exact**;
  - **lanes**: exact, city, speed, **FD revoked · EACCES**, **Reply-blocked (latch)**, **MsgReply · exact**, refusal burst;
  - **nav as an in-cabin endpoint card** left of the boundary;
  - **hmi_button → /dev/location-confirm → locd**;
  - **IPC tags**: `MsgSend →` (gnss_sim), `uid via ConnectClientInfo` (locd), `MsgSendPulse · prio 40` (crashd);
  - **receipt tickets**: data, mode, **proof anchor (pinned)**, held, **edited copy (MAC mismatch)**;
  - **proof card with chain-head fingerprint** (F-16) and **copy-test callout** (F-12);
  - **footer fault-injection group** (red icons, its own group) separated from Reset;
  - **standalone guardian-restart card** (4 steps).
- **Chips:** flagged ◆ · **watching ◌ (dashed)** · known ○ · verified ✓ · cut off ⊘ · held ⧗ · **tamper test ⚗** · altered ■.

---

### 3a. Selected segment and press states (v0.4, ruling 4 / HMI-04)

- **Selected:**
  - background `surface-3`;
  - a **2 px border in the mode's meaning colour** (Sharing = amber outline, Discreet and Unfollow = green; while SOS is released the same style applies);
  - a meaning-coloured icon and check, with text in `text-1`.
  - The same grammar applies to the X-ray mode control and the view toggle (whose border is `control`/cyan).
- **No large near-white fills.** Test: no element whose background has relative luminance > 0.5 covers more than 4,000 px².
- **Selected-segment numbers:** background luminance ≤ 0.05, contrast against the page ≤ 1.6:1, text ≥ 7:1.
- **Requested (held) segment:** a 1.5 px dashed cyan border, unchanged.
- **Press:** every `<button>` has `:active` feedback (§2b) within 100 ms, independent of the SSE round trip. `aria-pressed` semantics are unchanged.

### 3b. Source, link and verify states (v0.4, rulings W1, W2 and W5)

- **Source chip** (top bar, right slot):
  - `MOCK DATA` (outlined amber) when `S.source=="mock"`;
  - `LIVE · QNX · <build hash>` (quiet) when the source is `qnx`. The hash is the web bundle's git short hash; `-dirty` marks an uncommitted build. Record only a clean `build:release`.
- **Link lost** (no OK `/api/state` for more than 3 s, or SSE reconnecting):
  - show the chip "LINK LOST · last data hh:mm:ss";
  - dim live values to 42 % greyscale;
  - Guardian and Receipts lamps read "—";
  - proof and verify texts read "no data (link lost)";
  - no animation.
- **Receipts lamp:** `Checking…` (no result) / `Unknown` (verify failed, amber) / `Verified` / `Altered #n` (red). It is never "Verified" without a successful live verify.
- **Footer by source:**
  - mock: "Mock data: values are illustrative · …";
  - QNX: "Counts, receipts and timings come from QNX · BLE, OBD and GNSS inputs are simulated · QEMU timings are emulated · Applies where QNX owns GNSS".
- **Held tickets close** as EXPIRED (15 s), EXPIRED · SIGNED ON RESTART, CONFIRMED or CANCELLED, from the later receipt. At most one HELD at a time.
- **Alert decay:** only the moment that owns the X-ray headline keeps alert styling. Older moments become one neutral "Earlier: …" line. A held request outranks any moment older than 5 s.

## 4. Layouts (U4)

> **v0.4 (ruling 6):**
> - **1920×1080:** no page scroll and no inner overflow in every storyboard state, both views. MUST.
> - **1440×900:** the Verify, Tamper and INJECT controls and the approved AI sentence must be reachable without horizontal scroll (MUST). A full fit with no inner scroll is SHOULD; any inner scroller must show a visible edge affordance.
> - **1920×720 Screen:** SHOULD.
> - **Tile and mode-control heights:** the M2-tightened values are now the reference (1920: tiles 214, mode control 84).

| | Driver | X-ray |
|---|---|---|
| 1920 × 1080 | right rail 590; tiles 300; records 4 rows; mode control 100 | rails 384 │ fluid schematic │ 444; schematic `108 16 212 ≥160 124 ≥110 2 ≥30 200`; rows 44/84/4×72/44; 5 receipt tickets |
| 1440 × 900 | right rail 440; tiles 290; 3 records; mode control 84 with short sub-labels | **left rail → 64 px summary strip** (mode control · /dev/obd + Block uid 271 · /dev/ble); 2 columns (schematic │ 372 rail); 4 tickets; no legend |
| 1280 × 800 | right rail 370; **wordmark kept**; short sub-labels; SOS line kept | strip 56; rail 330; single-line process chips; gate 210; 4 tickets |

All 19 boards: document width equals the viewport (no horizontal scroll). The overflow probe reports only the caption "Client · uid" overhanging into an empty column at laptop sizes.

---

## 5. C1 / D6 pending loosening (exact D6 names)

- `S.pending = {mode, since_ts_ms, seq}` while a loosening is held.
- `E:mode_request = {mode, status: held|committed|expired|cancelled, seq, ts_ms}`.
- `C:cancel_request` cancels.
- `locd` writes a signed `driver|mode-request|<mode>` receipt and commits only on a write to `/dev/location-confirm` from uid 205.

**Driver:**
- pending panel: "Resume sharing requested · Confirm on the car console…";
- chip "Waiting for in-car confirmation";
- "Requested hh:mm:ss · expires by itself after 15 s if not confirmed" (static text, **no countdown**);
- Cancel request;
- the requested segment is dashed cyan with `aria-describedby="pend-h"`.

**X-ray:**
- the gate shows "1 request held";
- the `hmi_button · uid 205 → /dev/location-confirm` chip has an L-shaped connector **into locd**;
- the mode panel shows the held box;
- receipt `#194 driver MODE-REQUEST sharing · HELD · NEEDS UID 205`.

**Reset (signed)** goes through locd (C2).

---

## 5a. D8: in-car confirm framing (Operator approved Option A, Dec 6)

- **Rule:** the screen reaches QNX over the network, so it can only *ask* to re-enable tracking; only an in-car control (uid 205, the QNX console in the demo) can grant it. Only the two loosenings are held (back towards Sharing, and `obd_unblock`), with the same words for both.
- **Toggle:** "Screen | QNX X-ray". Footer: "Screen: the car's centre display (simulated in a browser)" (**v0.4**; "or phone" removed).
- **v0.4 vocabulary (Captain ruling):**
  - every user-facing "in-car button" / "in-car confirm button" in this section now reads **"in-car control"** (the built strings are the reference);
  - the commit acknowledgement is **"Confirmed by the in-car control. Sharing resumed."** (or "… Port device unblocked."), shown for 4 s in the hero's second line;
  - SOS reads **"Ready"** everywhere (not "Armed"), and the recipient is **"Emergency SOS (simulated)"**, never "sent to emergency services";
  - "parked" is never shown.
- **Pending sub-line:** "Turning tracking back on needs the in-car button, so it can't be done through the car's app or web service." It shows whenever a request is held.
- **Pending body:** "Press the in-car confirm button to resume. Until then Unfollow stays on." Small line: "Demo: the QNX console stands in for the in-car button."
- **OBD unblock:** "Unblock requested", then "Unblocking the port device needs the in-car button, so it can't be done through the car's app or web service. Press the in-car confirm button to unblock it; until then it stays blocked.", plus the same demo line.
- **Mode buttons:** a loosening button (from a stricter mode) carries a lock glyph and the tooltip "Needs the in-car button".
- **Auditor errata (binding):** the sub-line reads "…so it can't be done through the car's app or web service" (root, e.g. SSH as root, is trusted and can confirm). No "no one can", "impossible to" or claims about root access.
- **CONFIRM-WORKFLOW (Web gaps):**
  - **W-3:** an expired request shows a 4 s notice, "Request expired. Nothing changed." (no countdown, no nag).
  - **W-4:** `locd` keeps one held request at a time (EBUSY; `tt_httpd` reports it as a 500). The Screen says "Another request is waiting for the in-car button."
  - **W-5:** a `guardian_restart` clears the pending panel. A held mode request is expired by the restarted `locd`; a held OBD unblock is dropped (fail-closed).
  - **M-1 (mock only):** a console-styled "In-car button (mock car console)" strip, labelled MOCK and "Not QNX: on real QNX this is `ttctl confirm`". It shows only when `source === "mock"` and a request is held, and posts to `/mock/in-car-confirm`, never `/api/*`. "Confirm as uid 200 (screen service)" is refused like `locd` refuses it (EACCES, one signed `uid-200|confirm-refused` per request, `refusal{reason:"not-in-car"}`); the X-ray shows the refusal. The real `tt_httpd` answers 404 for `/mock/*` (contract + verify check on live targets).
- **Never write:** "physical button", "only the driver", "protects against coercion", **"parked", "emergency services", "or phone", "(A/B only)"** (v0.4). No countdown or nag; the static 15 s expiry text stays. Verify fails on any of those phrases.

## 6. U1 data-binding table (v0.3)

**Source key:** `S` = `GET /api/state` · `E:` = SSE · `L` = `GET /api/ledger` · `V` = verify · `H` = `GET /api/history` · `C:` = control. "Static" = a fixed label (§3 constants must track ARCHITECTURE §3).

### Shared top bar

| Element | Binding |
|---|---|
| Location out | `S.flows[]` where `leaves_car && precision!=none`; lit amber when a non-SOS off-car flow is exact or city |
| Unfollow | `S.mode`; lit green for `unfollow` or `discreet` |
| Trackers | count of `S.obd[].status==flagged` + `S.ble[].status==flagged` |
| SOS | `S.sos_released` |
| Guardian | lit cyan within 60 s after `E:guardian_restart`, else "Running" |
| Receipts | **live** `V.ok` only (`GET /api/ledger/verify`); lit red "Altered #n" only for a failed live verify |
| `MOCK DATA` | `S.source=="mock"` |
| View toggle | client UI state |

### Driver

| Element | Binding |
|---|---|
| Headline / sub-headline | template by `S.mode`, `S.sos_released`, `S.pending`, off-car count |
| Tile word + pattern | `S.flows[client].precision`; group placement from `leaves_car`; SOS from `S.sos_released` |
| Recent records | the pinned row is the `L.entries` row where `seq == S.proof.since_seq` (or the latest `precision=="mode"` row); the other rows are the last N `L.entries`, phrased. A `guardian\|refused\|cloud:n` row → "Refused the carmaker app n times". Never a MAC |
| Mode buttons | `C:unfollow_off` / `C:unfollow_discreet` / `C:unfollow_on`; the active segment is `S.mode` |
| Pending panel | `S.pending.{mode, since_ts_ms}`; cleared by `E:mode_request.status ∈ {committed, expired, cancelled}`; Cancel → `C:cancel_request` |
| Alert finding 1 | `H` records with `client=="cloud" && parked`, overnight window, grouped by night; "synthetic week" ⇐ `H.synthetic`; "From signed records #a–#b" ⇐ the receipt seq range of those records (after C7/F07: the `tt_detect` fact's receipt seqs; until then the range is illustrative); "Rule-based wording" chip shown when no AI insight is active |
| Alert findings 2–3 | `S.ble[!known && status==flagged].{trips_seen, days}`; `S.obd[device=="unknown-dongle"].requests` |
| Block the port device, Review and block… | confirm dialog → `C:obd_block` (Review opens the full alert) |
| Tracker summary (calm) + Watching chip | `S.ble[!known && status=="monitoring"].trips_seen` |
| Proof card / teaser / slot | `S.proof.{since_ts_ms, cloud_disclosures, refused, verified}` (D5); the slot or teaser is shown when `S.proof` is absent |
| SOS card | `S.sos_released`; GPS pill = `S.position` (4 dp); "still cut off" = `flows.cloud.precision=="none"` |
| Live-failure card (design-system board) | live `V.ok==false` → "Signed record check failed at #`bad_entry`" |

### X-ray

| Element | Binding |
|---|---|
| nav verdict "In-cabin · exact · served N", nav card | **`S.flows.navigation.served`** (polled `/api/state`). Never `E:disclosure` (S2: nav is never receipted). No packet on the nav lane |
| Off-car verdicts | the latest of `E:disclosure{client,precision,ts_ms}` / `E:refusal{client,reason,ts_ms}`; ×n = `S.flows[c].refused` |
| SOS verdict | `!S.sos_released` → "Reply-blocked · rcvid parked" (static per ADR-0005); after `E:crash` → "Released · exact" with `ts_ms` |
| Packets | one per off-car `E:disclosure` (cloud, insurer, sos), keyed on `seq`, 1000 ms × 1 |
| Lane labels | `S.flows[c].precision` mapped: none + `mode=="unfollow"` → "FD revoked · EACCES" (ADR-0003); city → "City · ~11 km"; sos not released → "Reply-blocked"; released → "MsgReply · exact" |
| Burst ticks, "Retrying · n in 10 s" | `E:refusal` for cloud with `ts_ms` in the last 10 s (client window), at most 9 ticks |
| locd pid, Restarted chip | `S.guardian.pid`; `E:guardian_restart.{pid, mode_restored}`. **`mode_restored` is a mode string** (R2; the mock's `true` must be fixed) |
| Guardian restart card | `E:guardian_restart.{pid, downtime_ms, mode_restored}`; old pid = the previous `S.guardian.pid`; `S.guardian.restarts` |
| Mode panel / strip | `S.mode`; "set at receipt #n" = the latest `L` row with `precision=="mode"`; the held box = `S.pending` + its `seq`; mode buttons → `C:unfollow_*` |
| /dev/obd, /dev/ble rows | `S.obd[]`, `S.ble[]`; **status chip = known ⇐ `known==true`; watching ⇐ `!known && status=="monitoring"`; flagged ⇐ `status=="flagged"`**; Block uid 271 → `C:obd_block` |
| Receipt strip | the pinned proof anchor = `L` row `seq==S.proof.since_seq`, then the last 3–4 `L.entries` (30 s leases + `driver\|mode`, `driver\|mode-request`, `guardian\|refused\|cloud:n`); in a copy-test result the window is centred on `bad_entry` |
| Proof card | `S.proof` (D5); fingerprint "head #n · mac8" = the last `L` row's `seq` + `mac[0:8]` (F-16, X-ray only) |
| Copy-test callout and the red #n ticket | the **response** to `C:tamper_demo` (a `ledger_verify` result for a *copy*), kept separate from the live `V`. Big 0 stays green; the lamp stays unlit |
| SOS µs timeline | `E:crash.latency_us` / `e2e_latency_us`, labelled `(mock)` or `(emulated)` by `S.source`. Release marker `left = clamp(8%, latency/e2e × 100%, 92%)`, passed as an attribute hole `{{crash.releasePct}}`; the bar is hidden when `e2e_latency_us` is absent |
| Fault injection / Reset | `C:cloud_noncompliant_on`, `C:crash`, `C:kill_guardian` / `C:reset_demo` (signed via locd) |

---

## 7. Accessibility (WCAG 2.2 AA)

- **Contrast:** text ≥ 6.7:1 (body), ≥ 5.6:1 (worst case). Meaningful dashes use `line-3` (2.8:1, always paired with a caps text label). Unlit lamp glyphs are 4.8:1. Interactive outlines are 3.9:1.
- **Never color alone:** lamps carry words; lanes carry pattern + caps label; chips carry shape + word (watching is dashed, known is solid); verdicts carry an icon + word; the bad receipt has a 2 px border + × + "Edited · MAC mismatch".
- **Semantics:**
  - the schematic is now `role="region" aria-label="QNX data-flow schematic"` with readable children (F-09);
  - decorative connectors and lane lines are `aria-hidden`;
  - pending, alert, SOS and restart cards are `role="status"`;
  - every button is a real `<button>` ≥ 44 px, with `aria-pressed` on segments;
  - the requested segment has `aria-describedby="pend-h"`.
- **Keyboard order:** view toggle → mode → Cancel / Review / Block → (X-ray) Block uid 271 → Verify → Tamper test → fault injection → Reset. `X` toggles the view. Focus is a 3 px cyan ring.
- **Reduced motion:** all animation off.

---

## 8. Finding resolution table (UIUX-r1)

| # | Sev | Resolution |
|---|---|---|
| F-01 | MUST | nav verdict = "In-cabin · exact · served N" from `S.flows.navigation`; nav lane has no packet; packets only on off-car lanes, one per `E:disclosure`, `1000ms linear 1` (no `infinite` anywhere; grep-verified) |
| F-02 | MUST | 3-state device chip; `unknown-1` in Sharing shows **WATCHING** (dashed) in X-ray and the "Watching" chip in Driver; KNOWN only for `known:true`; added to the design-system board |
| F-03 | MUST | added Driver-Unfollow-1440, Xray-Unfollow-1440, Xray-Unfollow-1280; X-ray collapses the left rail into a summary strip; no horizontal scroll at any size; 1280 Driver restores the wordmark, short sub-labels and the SOS reassurance line |
| F-04 | MUST | one header geometry per size (`HEAD[size]`), shared by both views: Δx = 0 on toggle |
| F-05 | MUST | `hmi_button · uid 205 → /dev/location-confirm` connects into **locd**; tt_super stays on locd's supervision port; nav is drawn as an in-cabin endpoint card **left of** the vehicle boundary |
| F-06 | MUST | D6 names used exactly (§5); ledgers rebuilt to the lease model (one receipt per recipient per 30 s, `driver\|mode`, `driver\|mode-request`, `guardian\|refused\|cloud:n` summaries, a single SOS receipt at release); subtitle "30 s lease per recipient" |
| F-07 | MUST | added Driver-Discreet, Xray-Discreet (city lane, no revocation per ADR-0003) and Xray-GuardianRestart; crash boards no longer show a restart (Guardian lamp unlit); "Review and block…" in Unfollow / Pending / Crash; X-ray live mode control + Block uid 271; fault injection grouped and red-iconed, apart from Verify / Reset |
| F-08 | SHOULD | inside vs outside groups; tiles in place of the hollow 330 px boxes (300 px, content top and bottom); records are a 4-row list with the mode receipt pinned |
| F-09 | SHOULD | lamp titles 14 / 13 px; X-ray mono ≥ 14 px; `line-3` for meaningful dashes; `lamp-off` glyphs 4.8:1; `role="region"` schematic; `aria-describedby` on the requested segment |
| F-10 | SHOULD | accurate callouts only: "FD revoked · EACCES" (unfollow; ADR-0003, **not** in Discreet), "Reply-blocked" lane + "rcvid parked" verdict + `_RESMGR_NOREPLY` note, "MsgReply · exact" on release (ADR-0005), `MsgSend →` (gnss_sim, Q6), `uid via ConnectClientInfo` (ADR-0002), `MsgSendPulse · prio 40` (ADR-0004). tt_super is labelled "supervisor" only (G0-11: POSIX, not claimed as QNX) |
| F-11 | SHOULD | finding 1 cites "From signed records #12–#151" + "synthetic week" + a "Rule-based wording" chip; a Proof teaser is kept on the Discovery board. Receipt seqs are offset (~#170+) so the synthetic-week records precede them consistently |
| F-12 | SHOULD | copy test: lamp stays unlit, big 0 stays green, red only in the copy callout + the #177 ticket + "Copy: edit caught" in the verify block; "Live chain intact" shown alongside. A live failure has its own red Driver card (design-system board) and the red lamp |
| F-13 | SHOULD | timeline marker from a %-valued hole (`clamp` rule in §6), bar hidden without `e2e_latency_us`; fonts cut to 5 files |
| F-14 | COULD | done: quiet active segment (surface-3 + green border) while SOS is released; GPS shown as a 16 px "GPS fix sent" pill (4 dp) |
| F-15 | COULD | done (text only, no animated hairline: the Captain ruled out countdowns) |
| F-16 | COULD | done in X-ray ("head #188 · b8e2f051"). **Not** in Driver: the Driver view must contain no hashes (round-2 ruling) |
| Captain (4) | | the guardian restart shows `mode_restored` as a mode string ("unfollow") in the gate chip and card |

---

## 9. Iteration log

**Rounds 1–2:** see git history (v0.1, v0.2).

**Round 3, iteration 1 (first render of 19 boards):**
- X-ray lane labels clipped ("FD REVOKED · EACCE", "REPLY-BLOCKED · FI").
- My nav note "stays in the car" rendered on the **off-car** side of the boundary.
- Dead vertical space under the schematic and between the Driver tiles and records.
- 1440: the legend collided with the receipts header.
- 1280: process chips wrapped their uid, verdict times overflowed the gate, "/dev/location FIFO 25" wrapped, and receipt tickets were clipped vertically.

**Iteration 2:**
- Precision lane widened to ≥ 160 px; the nav note removed.
- Rows 64 → 72; the legend kept at 1920 only.
- Single-line process chips at laptop sizes; the gate header reordered ("locd · FIFO 25" / "/dev/location · pid").
- 1280 gate 210 px and receipts 152 px; laptop-specific short copy ("Verified", "#188 · mac").
- Driver tiles raised to fill the band.

**Iteration 3:**
- The nav card's uid wrapped at 1920, so I dropped its third line and pinned its left block.
- "Reply-blocked · FIFO 35" still clipped, so FIFO 35 moved onto the sos process chip (it's the client's priority, §3) and the lane reads "Reply-blocked".
- `tt_super` "respawned locd" overflowed, so it now reads "respawned".
- Short recipient names at 1280.

**Final:**
- 19 boards, 0 unclosed tags, 0 nested `sc-if`, 0 `infinite` animations;
- no uid / FIFO / pid / `/dev` / hash / demo text on Driver boards;
- no horizontal scroll at any size.

---

## 10. Open issues

**v0.4 open items** (from DQ-2, `uiux-r2.md`):
- hidden inner scroll at 1440/1280 X-ray (G1);
- the dead band under the Screen mode control (G2);
- the pending panel is 5 lines (G3);
- 12 px retry chip and laptop footer (G4);
- the hmi_button → locd connector is not built (G5);
- 390 px and 1920×720 layouts (SHOULD).

**v0.3 open issues:**

1. **The release-marker position uses an attribute hole inside `style`.** If the canvas engine doesn't support attribute holes, it shows the default; the frontend computes it (§6).
2. **Finding-1 receipt range** (#12–#151) is illustrative until `tt_detect` facts (F07/C7) exist. The current `/api/history` count is hard-coded on QNX (D0-F09).
3. **No Driver board for a live ledger failure;** it's defined as a component on the design-system board. **No 1440/1280 boards for states other than Unfollow.** Both are designed responsively from the same rules.
4. **Mock divergences for Web/Core:** the mock emits nav `disclosure` events and `mode_restored:true`. Both must follow S2 and R2.
5. **Fonts** still load from one Google Fonts link in the canvas. Self-hosting is a frontend task.

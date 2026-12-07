# UI/UX Review Round 2 Notes — Telltale (QNX Hackathon)

Reviewer: `tt-uiux-rev-kilo` (round 2, Kilo model family)
Context read: `UIUX-r1.md`, `DESIGN-SPEC.md v0.3`, `docs/ops/DESIGN.md` (U1–U8), `docs/architecture/INTERFACES.md`, `docs/architecture/CAPTAIN-DECISIONS-D0.md` (C1/D6)
Renders: 19 half-size boards in `shots3/half/` (same 19 boards as full set)
Boards: Driver-{Main,Unfollow,Pending,Crash,Discovery,Discreet} × sizes; Xray-{Sharing,Unfollow,Pending,Noncompliant,CrashSOS,Tamper,GuardianRestart,Discreet} × sizes; DesignSystem
Truth checks: INTERFACES.md S2 (nav never receipted on nav lane), D6 names (S.pending/E:mode_request/C:cancel_request), U4 (no horizontal scroll), U1 (truthful binding)

---

## Board 1 — `Main.png` (Driver · Sharing · 1920×1080)

**5-second test:** Headline "Your location goes to 2 places outside the car"; amber "2 off-car" lamp; two labelled groups "INSIDE YOUR CAR" (Navigation · Stays in the car) │ "OUTSIDE YOUR CAR" (Carmaker app Exact location / Insurer Speed only / Emergency SOS Ready); mode control bottom shows Sharing checked; right rail "SOS ready"; SOS lamp Armed. **(a) Who: PASS** (2 off-car + nav in-car). **(b) Cut off: PASS** (Sharing = not yet cut, clear). **(c) Proof: PARTIAL** — "PROOF IT IS OFF ... Appears when you turn on Unfollow" (teaser, not live proof). **(d) SOS: PASS** (Armed + ready).

**F-01:** Resolved — nav shows "Stays in the car" in-car, no packet on nav lane.
**F-02:** Resolved — top-left lamp cluster shows "TRACKERS None flagged"; "Watching one unknown Bluetooth tag" subtext present; no KNOWN badge on unknown-1 here.
**F-03:** N/A at 1920 (check laptop boards).
**F-04:** Header appears shared geometry (need to confirm Δx=0 vs Xray header).
**F-05:** Resolved — nav is "Stays in the car" in-car group; no boundary violation.
**F-06:** Partial — recent records show 4 rows but repetitive "Carmaker app / Insurer" phrasing; need ledger-lease check (30s). Caption "one record per recipient every 30 s" present = good.
**F-07:** N/A (no Discreet-specific scene here; mode control has Discreet).
**F-08:** Resolved — tiles now filled top/bottom (~300 px), no hollow middle band; inside/outside divider present.
**F-09:** Resolved — lamp titles ~14px readable; no sub-floor text visible.
**F-10:** N/A (Driver view, no QNX mechanisms shown).
**F-11:** N/A (no tracker alert card here).
**F-12:** N/A (no tamper state).
**F-13:** N/A at visual level.
**F-14:** N/A (SOS not released).
**F-15:** N/A (no pending).
**F-16:** Partial — no chain-head fingerprint pill visible on Driver (Captain ruled out hashes in Driver view; OK).

**Captain's note — Driver hollow middle band:** NOT present on this board; tiles are content-filled top and bottom. Justified as resolved.

**Scoreboard — Main:** Visual 8 / Hierarchy 8 / Glanceability 9 / Layout 9 / Typography 8 / Color 9 / Consistency 8 / QNX truth 7 / Motion 8 / Honesty 8.

---

## Board 2 — `Driver-Unfollow.png` (Driver · Unfollow · 1920×1080)

**5-second test:** Headline "The carmaker app gets nothing."; green "UNFOLLOW On" lamp; big green Proof card "0 locations sent to the carmaker cloud · 18 attempts refused · Signed log verified"; two labelled groups (INSIDE: Navigation stays exact / OUTSIDE: Carmaker app "Gets nothing", Insurer "Speed only", SOS "Ready"); mode control bottom shows Unfollow checked; "2 devices to check" + **`Review and block…` button present** ✓; right rail "SOS ready … even in Unfollow". **(a) Who: PASS** (Nav exact / Carmaker nothing / Insurer speed). **(b) Cut off: PASS** (green lamp + headline + proof). **(c) Proof: PASS** (giant green 0 + 18 refused + signed log verified). **(d) SOS: PASS** ("SOS ready … even in Unfollow").

**F-01:** Resolved — nav "Stays in the car", no nav packet.
**F-02:** Resolved — "TRACKERS 2 flagged" lamp; no false KNOWN badge here.
**F-03:** N/A at 1920.
**F-04:** Header geometry appears shared (verify vs Xray header).
**F-05:** Resolved — nav in-car group, no boundary violation.
**F-06:** Resolved — 4-row records, pinned "Turned on Unfollow" mode receipt; caption "one record per recipient every 30 s" = lease model honoured.
**F-07:** Resolved — `Review and block…` present in Unfollow (Block accessible without re-enabling Sharing); Discreet available in mode control.
**F-08:** Resolved — tiles content-filled top/bottom (~300 px), no hollow band; inside/outside divider; 4-row records with pinned mode receipt.
**F-09:** Resolved — lamp titles readable at ~14px.
**F-10:** N/A (Driver view).
**F-11:** N/A.
**F-12:** N/A.
**F-13:** N/A.
**F-14:** N/A (SOS not released).
**F-15:** N/A.
**F-16:** Partial — no chain-head fingerprint pill in Driver (Captain ruling: no hashes in Driver view; OK).

**Captain's note — Driver hollow middle band:** NOT present on this board; tiles are content-filled top and bottom. Justified as resolved (F-08 fixed).

**Scoreboard — Driver-Unfollow:** Visual 8 / Hierarchy 9 / Glanceability 9 / Layout 9 / Typography 8 / Color 9 / Consistency 8 / QNX truth 7 / Motion 8 / Honesty 8.

---

## Board 3 — `Driver-Pending.png` (Driver · Pending C1 · 1920×1080)

**5-second test:** Headline "Still cut off while your request waits"; cyan banner "Resume sharing requested · Confirm on the car console to resume. Until then Unfollow stays on and nothing changes." + "Cancel request"; chip "WAITING FOR IN-CAR CONFIRMATION"; "Requested 21:49:40 · expires by itself after 15 s if not confirmed" ✓ (F-15); mode control bottom shows Sharing "RE-QUESTED · WAITING" dashed cyan, Unfollow still active; green proof card "0 · 71 refused · Signed log verified"; "Review and block…" present. **(a) Who: PASS** (Nav stays, Carmaker cut off). **(b) Cut off: PASS** (Unfollow still on). **(c) Proof: PARTIAL** (teaser/pending copy, not live proof — expected in pending state). **(d) SOS: PASS** ("SOS ready … even in Unfollow").

**F-01:** Resolved — nav in-car, no nav packet.
**F-02:** Resolved — "TRACKERS 2 flagged".
**F-03:** N/A at 1920.
**F-04:** Header geometry shared with Driver-Unfollow (verify vs Xray).
**F-05:** Resolved — nav in-car group.
**F-06:** Resolved — 30s lease caption; pinned mode receipt.
**F-07:** Resolved — `Review and block…` present; Discreet in mode control.
**F-08:** Resolved — filled tiles, inside/outside divider.
**F-09:** Resolved — lamp titles readable.
**F-10:** N/A.
**F-11:** N/A.
**F-12:** N/A.
**F-13:** N/A.
**F-14:** N/A (SOS not released).
**F-15:** Resolved — "expires by itself after 15 s if not confirmed" text present (no animated countdown per Captain ruling).
**F-16:** Partial — no chain-head fingerprint pill in Driver (Captain ruling: no hashes in Driver view; OK).

**Captain's note — Driver hollow middle band:** NOT present; tiles filled top/bottom. Justified as resolved.

**Scoreboard — Driver-Pending:** Visual 8 / Hierarchy 8 / Glanceability 9 / Layout 9 / Typography 8 / Color 9 / Consistency 8 / QNX truth 7 / Motion 8 / Honesty 8.

---

## Board 4 — `Driver-Crash.png` (Driver · Crash SOS · 1920×1080)

**5-second test:** Headline "SOS has your exact location · The carmaker app stays cut off." — red card owns the room; white Unfollow no longer competes (quiet active style, F-14 ✓). Lamps: SOS Released (red), TRACKERS 2 flagged (amber), UNFOLLOW On (green), Guardian Running (unlit gray — no restart conflation ✓ F-07). Groups: INSIDE Navigation exact / OUTSIDE Carmaker app "Cut off" green, Insurer "Speed only", Emergency SOS red "Exact location" (leaves car ✓). Proof "0 · 88 refused · Verified" green. "Review and block…" present. Right rail "SOS ready … even in Unfollow". **(a) Who: PASS** (Nav exact / Carmaker nothing / Insurer speed / SOS exact). **(b) Cut off: PASS** (green carmaker tile + headline). **(c) Proof: PASS** (green 0 + 88 refused + verified). **(d) SOS: PASS** (red hero card + "SOS ready").

**F-01:** Resolved — nav in-car, no nav packet.
**F-02:** Resolved — "TRACKERS 2 flagged".
**F-03:** N/A at 1920.
**F-04:** Header geometry shared with other Driver boards (verify vs Xray).
**F-05:** Resolved — nav in-car group.
**F-06:** Resolved — single SOS row at 21:51 (one receipt at release, not 1-Hz); "one record per recipient every 30 s" caption. Record phrasing "Your car · Refused the carmaker app 7 times" slightly off (should be Carmaker app) — minor copy nit.
**F-07:** Resolved — Guardian lamp unlit on crash board (no restart conflation); CrashSOS is standalone now (separate Xray-GuardianRestart board exists).
**F-08:** Resolved — filled tiles, inside/outside divider.
**F-09:** Resolved — lamp titles readable (~14px).
**F-10:** N/A (Driver view).
**F-11:** N/A.
**F-12:** N/A.
**F-13:** N/A.
**F-14:** Resolved — no raw 6-decimal coordinates on Driver card; active segment quiet (surface-3 + green border).
**F-15:** N/A.
**F-16:** Partial — no chain-head fingerprint pill in Driver (Captain ruling: no hashes in Driver view; OK).

**Captain's note — Driver hollow middle band:** NOT present; tiles filled top/bottom. Justified as resolved.

**Scoreboard — Driver-Crash:** Visual 8 / Hierarchy 9 / Glanceability 9 / Layout 9 / Typography 8 / Color 9 / Consistency 8 / QNX truth 7 / Motion 8 / Honesty 8.

---

## Board 5 — `Driver-Discovery.png` (Driver · Discovery · 1920×1080)

**5-second test:** Headline "Your location goes to 2 places outside the car"; amber "2 off-car" lamp; groups INSIDE (Navigation stays) / OUTSIDE (Carmaker app Exact location / Insurer Speed only / SOS Ready). RIGHT rail: amber tracker alert "Signs your car may be tracked" (47 overnight checks · Bluetooth tag 9 trips · Device in OBD port 43 requests) + **"Block the port device" button present** ✓ (F-07 fixed — not removed in Discovery), "RULE-BASED WORDING" chip, receipt citation not yet visible but chip grounds wording; **"Proof it is off · starts when you tap Unfollow" teaser present** ✓ (F-11 fixed — no longer pushed off-screen); mode control bottom (Sharing active); right rail "SOS ready … even in Unfollow". **(a) Who: PARTIAL** (3 active tiles still look equal weight; need small text to reconcile "2 outside"). **(b) Cut off: PASS** (Sharing still on, clear). **(c) Proof: PARTIAL** (teaser only — proof appears when Unfollow tapped, by design). **(d) SOS: PASS** ("SOS ready … even in Unfollow").

**F-01:** Resolved — nav in-car, no nav packet.
**F-02:** Resolved — "TRACKERS 2 flagged" lamp; unknown-1 chip not shown here (WATCHING chip lives on X-ray/DesignSystem).
**F-03:** N/A at 1920.
**F-04:** Header geometry shared with Driver boards (verify vs Xray).
**F-05:** Resolved — nav in-car group.
**F-06:** Resolved — 4-row records, "one record per recipient every 30 s" caption.
**F-07:** Resolved — "Block the port device" present in Discovery; Discreet in mode control; no CrashSOS/Guardian conflation here.
**F-08:** Resolved — filled tiles, inside/outside divider; 4-row records.
**F-09:** Resolved — lamp titles readable (~14px).
**F-10:** N/A.
**F-11:** Resolved — Proof teaser kept on Discovery board ("starts when you tap Unfollow"); no longer pushed off-screen.
**F-12:** N/A (no tamper state).
**F-13:** N/A.
**F-14:** N/A (SOS not released).
**F-15:** N/A.
**F-16:** Partial — no chain-head fingerprint pill in Driver (Captain ruling: no hashes in Driver view; OK).

**Captain's note — Driver hollow middle band:** NOT present; tiles filled top/bottom. Justified as resolved.

**Scoreboard — Driver-Discovery:** Visual 8 / Hierarchy 8 / Glanceability 8 / Layout 8 / Typography 8 / Color 9 / Consistency 8 / QNX truth 7 / Motion 8 / Honesty 8.

---

## Board 6 — `Driver-Discreet.png` (Driver · Discreet · 1920×1080) — NEW board, unrendered in Round 1 (F-07 MUST)

**5-second test:** Headline "Discreet: the carmaker app gets your city only · About 11km precision, no updates stop suddenly. Navigation stays exact in the car." Lamps: DISCREET green, TRACKERS 2 flagged amber, LOCATION OUT "City only" amber, UNFOLLOW off. Groups: INSIDE Navigation Exact location / OUTSIDE Carmaker app "City only" (About 11km) / Insurer Speed only / SOS Ready. Proof card: "Proof applies in Unfollow" (not yet live — correct, proof starts when Unfollow tapped). Mode control: Discreet checked (active). "Block the port device" present in right rail. SOS ready present. **(a) Who: PASS** (Nav exact / Carmaker city / Insurer speed). **(b) Cut off: PARTIAL** — city-level sharing (~11km) still on, not fully cut off — that's the point of Discreet (doesn't tip off abuser). **(c) Proof: PARTIAL** ("Proof applies in Unfollow" — honest, not claiming proof in Discreet). **(d) SOS: PASS** ("SOS ready … even in Unfollow").

**F-01:** Resolved — nav in-car, no nav packet.
**F-02:** Resolved — "TRACKERS 2 flagged".
**F-03:** N/A at 1920.
**F-04:** Header geometry shared (verify vs Xray).
**F-05:** Resolved — nav in-car group.
**F-06:** Resolved — pinned "Turned on Discreet" mode receipt; 30s lease caption.
**F-07:** Resolved — **Discreet board rendered** (was unrendered in R1); city lane "About 11km" with coarse precision; no revocation per ADR-0003 (DISCREET green but cloud NOT revoked — correct).
**F-08:** Resolved — filled tiles, inside/outside divider.
**F-09:** Resolved — lamp titles readable (~14px).
**F-10:** N/A (Driver view).
**F-11:** Partial — proof teaser honest ("applies in Unfollow"), no receipt citation visible here (fine for Discreet).
**F-12:** N/A.
**F-13:** N/A.
**F-14:** N/A (SOS not released).
**F-15:** N/A.
**F-16:** Partial — no chain-head fingerprint pill in Driver (Captain ruling: no hashes in Driver view; OK).

**Captain's note — Driver hollow middle band:** NOT present; tiles filled top/bottom. Justified as resolved.

**Scoreboard — Driver-Discreet:** Visual 8 / Hierarchy 8 / Glanceability 8 / Layout 8 / Typography 8 / Color 9 / Consistency 8 / QNX truth 7 / Motion 8 / Honesty 8.

---

## Board 7 — `Xray-Sharing.png` (X-ray · Sharing · 1920×1080)

**5-second test:** Header "Sharing" mode active; "2 recipients outside the car get your location" headline. Schematic: locd center; nav → "Driver display" SERVED·EXACT (in-car, left of boundary ✓); cloud → Carmaker cloud SERVED·EXACT amber arrow (leaves car); insurer → Insurer SPEED ONLY; sos → REPLY-BLOCKED (rcvid parked ✓). Receipt strip bottom: #169 cloud EXACT, #170 insurer SPEED, #171 cloud EXACT, #172 insurer SPEED, #173 cloud EXACT — off-car only, NO nav receipt ✓; subtitle "30 s lease per recipient · /dev/location-ledger" ✓. Left rail: /dev/ble shows **unknown-1 = WATCHING (dashed)** ✓ (F-02 resolved — not KNOWN!), key-fob = KNOWN. SOS lamp Armed top bar. "ARMED · REPLY-BLOCKED" sos verdict. Right rail: "PROOF IT IS OFF · Starts when Unfollow is on" teaser; Verify / Tamper test (copy) buttons. **(a) Who: PASS** (Nav exact in-car / Carmaker exact off-car / Insurer speed). **(b) Cut off: PASS** (Sharing on — not cut yet, clearly Sharing mode). **(c) Proof: PARTIAL** (teaser "starts when Unfollow is on" — honest). **(d) SOS: PASS** (Armed + Reply-blocked).

**F-01:** Resolved — nav lane shows "Driver display" in-car endpoint, NO travelling packet, no nav receipt in ledger. Packets only on off-car lanes (cloud/insurer/sos).
**F-02:** Resolved — unknown-1 shows WATCHING (dashed chip) in /dev/ble; key-fob KNOWN. Added WATCHING to chips.
**F-03:** N/A at 1920 (check Xray laptop boards).
**F-04:** Header geometry — verify Δx=0 vs Driver header padding (need to compare Driver vs Xray header at same size).
**F-05:** Resolved — nav → Driver display is LEFT of VEHICLE BOUNDARY line (in-car); hmi_button → /dev/location-confirm → locd connection not visible here (that's Pending board).
**F-06:** Resolved — receipt strip shows 5 off-car receipts (30s lease model), subtitle "30 s lease per recipient". No 1-Hz SOS here (SOS not released).
**F-07:** Partial — mode control present (Sharing | Discreet | Unfollow) ✓ in left rail "MODE". Need to verify "Block uid 271" under /dev/obd and fault-injection grouping (Verify/Tamper test/Crash pulse/Kill guardian separated from Reset(signed)). Footer shows INJECT / Retry cloud / Crash pulse / Kill guardian / Reset (signed) — appears grouped in red "INJECT" area; need to confirm Reset is visually separated.
**F-08:** N/A (X-ray schematic, not Driver tiles).
**F-09:** Need to verify lamp titles ≥14px and mono ≥14px at this size — text is small in half render. Lane labels readable.
**F-10:** Partial — sos lane "REPLY-BLOCKED rcvid parked" ✓. Need to confirm "FD REVOKED · EACCES" appears on cloud lane when unfollowed (not here — Sharing state, cloud served is correct). IPC tags ("MsgSend →", "uid via ConnectClientInfo", "MsgSendPulse · prio 40") partially visible.
**F-11:** N/A (X-ray).
**F-12:** Partial — "Tamper test (copy)" button present; copy-test callout present in right rail. Lamp stays unlit here (Sharing, not tamper). Need to confirm big 0 stays green on tamper board.
**F-13:** N/A at visual level.
**F-14:** N/A (SOS not released).
**F-15:** N/A.
**F-16:** Partial — right rail shows "Chain verified · 174 entries · intact" green badge; need to confirm chain-head fingerprint pill "head #174 · mac8" present.

**Captain's note — Driver hollow middle band:** N/A (this is X-ray).
**Scoreboard — Xray-Sharing:** Visual 8 / Hierarchy 8 / Glanceability 8 / Layout 8 / Typography 7 (small render, need to confirm floors) / Color 8 / Consistency 8 / QNX truth 9 / Motion 8 / Honesty 9.

---

## Board 8 — `Xray-Unfollow.png` (X-ray · Unfollow · 1920×1080)

**5-second test:** Header "Unfollow" mode active; headline "The cloud is cut off. Only the insurer gets speed." Lamps: UNFOLLOW green On, TRACKERS 2 flagged amber, LOCATION OUT "Speed only" amber. Schematic: locd center; nav → Driver display SERVED·EXACT (in-car ✓ left of boundary); cloud → Carmaker cloud REFUSED·UNFOLLOW ×18 green stop-bar "FD REVOKED · EACCES" (off-car cut ✓); insurer → Insurer SPEED ONLY served; sos → REPLY-BLOCKED rcvid parked. Receipt strip: #183 driver MODE unfollow (proof anchor), #185 guardian REFUSED cloud:7, #186 insurer SPEED, #187 guardian REFUSED cloud:11, #188 insurer SPEED — off-car + mode receipts only, no nav receipt ✓; subtitle "30 s lease per recipient · /dev/location-ledger" ✓. Left rail MODE: Sharing | Discreet | Unfollow (Unfollow active) ✓; /dev/obd shows unknown-dongle FLAGGED with **"Block uid 271"** button ✓ (F-07 resolved); /dev/ble unknown-1 WATCHING dashed ✓ (F-02 resolved). Footer fault-injection: Retry cloud / Crash pulse / Kill guardian (red INJECT group) visually separated from "Reset (signed)" ✓ (F-07 resolved — destructive buttons separated). Right rail "PROOF IT IS OFF · since 21:47:05" green big 0 "locations sent to the cloud · 18 attempts refused by the guardian · Live log verified · head #188 · b8e2f051" chain-head fingerprint ✓ (F-16 resolved in X-ray). SOS "ARMED · REPLY-BLOCKED". **(a) Who: PASS** (Nav exact / Carmaker cut off / Insurer speed). **(b) Cut off: PASS** (green stop-bar FD REVOKED on cloud). **(c) Proof: PASS** (big 0 + 18 refused + live log verified + fingerprint). **(d) SOS: PASS** (Armed + Reply-blocked).

**F-01:** Resolved — nav in-car, no nav packet; packets only on off-car lanes.
**F-02:** Resolved — unknown-1 WATCHING dashed in /dev/ble; key-fob KNOWN.
**F-03:** N/A at 1920 (check Xray-Unfollow-1280/1440).
**F-04:** Header geometry — verify Δx=0 vs Driver-Unfollow header (same size).
**F-05:** Resolved — nav → Driver display left of boundary; hmi_button not here (Pending board).
**F-06:** Resolved — receipts off-car + mode only; 30s lease subtitle; no 1-Hz SOS.
**F-07:** Resolved — live 3-way mode control in left rail ✓; Block uid 271 under /dev/obd ✓; Review & block… not needed in X-ray (controls live here); fault-injection grouped red, separated from Reset(signed) ✓.
**F-08:** N/A (X-ray).
**F-09:** Need to confirm lamp titles ≥14px / mono ≥14px — text small in half render; lane labels readable.
**F-10:** Resolved — cloud lane "REFUSED·UNFOLLOW ×18 · FD REVOKED · EACCES" ✓; sos lane "REPLY-BLOCKED · rcvid parked" ✓; IPC tags partially visible ("MsgSendPulse · prio 40" near crashd).
**F-11:** N/A.
**F-12:** Resolved — "Tamper test (copy)" button present; lamp stays unlit here; big 0 stays green here.
**F-13:** N/A at visual level.
**F-14:** N/A (SOS not released).
**F-15:** N/A.
**F-16:** Resolved — chain-head fingerprint "head #188 · b8e2f051" present in right rail ✓.

**Captain's note — Driver hollow middle band:** N/A (X-ray).

**Scoreboard — Xray-Unfollow:** Visual 9 / Hierarchy 9 / Glanceability 9 / Layout 9 / Typography 7 / Color 9 / Consistency 9 / QNX truth 9 / Motion 9 / Honesty 9.

---

## Board 9 — `Xray-Unfollow-1280.png` (X-ray · Unfollow · 1280×800 laptop)

**5-second test:** Laptop viewport; header "Unfollow" active; wordmark "Telltale" kept ✓ (F-03 Driver fix); mode control Sharing | Discreet | Unfollow with sub-labels ("Unfollow" shows sub-label?) — actually sub-labels appear present; headline "The cloud is cut off. Only the insurer gets speed." Schematic fits within viewport — NO visible horizontal overflow (F-03 fixed); left rail still shows full /dev/obd + /dev/ble with "Block uid 271" ✓; chain fingerprint "#188 · b8e2f051" ✓ (F-16); proof "0 · 18 attempts refused · Verified" ✓; SOS "Armed · REPLY-BLOCKED"; guardian "Running pid 4102 · restarts 0". "(mock)" footer ✓. **(a) Who: PASS**. **(b) Cut off: PASS**. **(c) Proof: PASS**. **(d) SOS: PASS**. No horizontal scroll at 1280 ✓.

**F-01:** Resolved — nav in-car, no packet.
**F-02:** Resolved — unknown-1 WATCHING (9 trips · 4 days).
**F-03:** Resolved — Xray fits 1280×800 with no horizontal scroll; wordmark kept; sub-labels present.
**F-04:** Header geometry shared with Driver-Unfollow-1280 (verify Δx=0).
**F-05:** Resolved — nav in-car left of boundary.
**F-06:** Resolved — receipts off-car + mode, 30s lease subtitle.
**F-07:** Resolved — mode control live in X-ray ✓; Block uid 271 ✓; fault injection separated from Reset(signed) ✓.
**F-08:** N/A.
**F-09:** Typography small at laptop — need to confirm ≥14px floors; half render text small but legible lane labels.
**F-10:** Resolved — cloud "FD REVOKED · EACCES", sos "REPLY-BLOCKED".
**F-11:** N/A.
**F-12:** Resolved — tamper test button present, lamp unlit here.
**F-13:** N/A.
**F-14:** N/A.
**F-15:** N/A.
**F-16:** Resolved — chain-head fingerprint present ✓.

**Captain's note — Driver hollow middle band:** N/A (X-ray).

**Scoreboard — Xray-Unfollow-1280:** Visual 8 / Hierarchy 9 / Glanceability 9 / Layout 9 (no scroll) / Typography 7 / Color 9 / Consistency 9 / QNX truth 9 / Motion 9 / Honesty 9.

---

## Board 10 — `Driver-Unfollow-1280.png` (Driver · Unfollow · 1280×800 laptop)

**5-second test:** Laptop viewport; wordmark "Telltale" kept ✓ (F-03 Driver fix restored); headline "Cut off. The carmaker app gets nothing." INSIDE Navigation "Stays in the car" exact / OUTSIDE Carmaker app "Gets nothing" / Insurer "Speed only" / Emergency SOS "Ready"; green proof card "0 · 18 attempts refused · Signed log verified"; "2 devices to check" + "Review and block…" ✓; mode control Sharing | Discreet | Unfollow with short sub-labels ✓; SOS ready "Exact location after a crash, even in Unfollow" ✓ (F-03 reassurance line restored); lamps: UNFOLLOW On / TRACKERS 2 flagged / SOS Armed; no horizontal scroll at 1280 ✓. "(mock)" footer ✓. **(a) Who: PASS**. **(b) Cut off: PASS**. **(c) Proof: PASS**. **(d) SOS: PASS**.

**F-01:** Resolved — nav in-car, no packet.
**F-02:** Resolved — TRACKERS 2 flagged.
**F-03:** Resolved — Driver 1280×800 fits no scroll; wordmark kept; short sub-labels; SOS reassurance line kept.
**F-04:** Header geometry shared with Xray-Unfollow-1280 (verify Δx=0).
**F-05:** Resolved — nav in-car group.
**F-06:** Resolved — records "one record per recipient every 30 s" caption.
**F-07:** Resolved — "Review and block…" present; Discreet in mode control.
**F-08:** Resolved — filled tiles (no hollow band at laptop), inside/outside divider.
**F-09:** Typography at laptop — lamp titles ~13px floor respected; text legible.
**F-10:** N/A.
**F-11:** N/A.
**F-12:** N/A.
**F-13:** N/A.
**F-14:** N/A (SOS not released).
**F-15:** N/A.
**F-16:** Partial — no chain-head fingerprint pill in Driver (Captain ruling: no hashes in Driver view; OK).

**Captain's note — Driver hollow middle band:** NOT present on laptop board; tiles filled top/bottom. Justified as resolved.

**Scoreboard — Driver-Unfollow-1280:** Visual 8 / Hierarchy 9 / Glanceability 9 / Layout 9 / Typography 8 / Color 9 / Consistency 8 / QNX truth 7 / Motion 8 / Honesty 8.

---

## Board 11 — `Xray-Unfollow-1440.png` (X-ray · Unfollow · 1440×900 laptop)

**5-second test:** 1440×900 viewport (NEW board — was missing in R1, F-03); header "Unfollow" active; headline "The cloud is cut off. Only the insurer gets speed." Schematic fits within viewport — NO horizontal overflow at 1440 ✓ (F-03 fixed); left rail /dev/obd unknown-dongle FLAGGED + **"Block uid 271"** ✓; /dev/ble unknown-1 FLAGGED (9 trips · 4 days) — note: shows FLAGGED not WATCHING here (state-dependent, verify consistency with Xray-Sharing where it was WATCHING); receipt strip shows **4 tickets** at 1440 (#183 driver MODE unfollow anchor, #186 insurer SPEED, #187 guardian REFUSED cloud:11, #188 insurer SPEED) ✓ spec 4 tickets at laptop; chain fingerprint "#188 · b8e2f051" ✓ (F-16); proof "0 · 18 attempts refused · Verified" ✓; SOS "Armed · REPLY-BLOCKED"; guardian "Running pid 4102 · restarts 0"; footer fault-injection red group separated from Reset(signed) ✓; "(mock)" badge ✓; "MOCK DATA" badge top-right ✓ (U8 honesty). No horizontal scroll ✓. **(a) Who: PASS**. **(b) Cut off: PASS**. **(c) Proof: PASS**. **(d) SOS: PASS**.

**F-01:** Resolved — nav in-car, no packet.
**F-02:** Partial — unknown-1 shows FLAGGED here (was WATCHING on Xray-Sharing-1920 and WATCHING on Xray-Unfollow-1280). Need to verify whether this is state-correct or an inconsistency bug. FLAGGED orange chip with unknown-1 name — if unknown-1 is genuinely flagged in Unfollow state, fine; if it should be WATCHING consistently, fix needed.
**F-03:** Resolved — Xray fits 1440×900 no scroll; 4 tickets; subtitle "30 s lease per recipient · /dev/location-ledger" ✓.
**F-04:** Header geometry shared with Driver-Unfollow-1440 (verify Δx=0).
**F-05:** Resolved — nav in-car left of boundary.
**F-06:** Resolved — receipts off-car + mode only, 30s lease subtitle.
**F-07:** Resolved — live mode control ✓; Block uid 271 ✓; fault injection separated from Reset(signed) ✓.
**F-08:** N/A.
**F-09:** Typography at 1440 laptop — need to confirm ≥14px floors; half render small but lane labels legible.
**F-10:** Resolved — cloud "FD REVOKED · EACCES" ✓; sos "REPLY-BLOCKED" ✓.
**F-11:** N/A.
**F-12:** Resolved — tamper test (copy) button present; lamp unlit here.
**F-13:** N/A.
**F-14:** N/A.
**F-15:** N/A.
**F-16:** Resolved — chain-head fingerprint present ✓.

**Captain's note — Driver hollow middle band:** N/A (X-ray).

**Scoreboard — Xray-Unfollow-1440:** Visual 8 / Hierarchy 9 / Glanceability 9 / Layout 9 (no scroll) / Typography 7 / Color 9 / Consistency 8 (WATCHING/FLAGGED consistency check) / QNX truth 9 / Motion 9 / Honesty 9.

---

## Board 12 — `Xray-Pending.png` (X-ray · Pending C1 · 1920×1080)

**5-second test:** Header "Unfollow" active; headline "Resume sharing is held at the gate until the car confirms." Schematic: locd center; **hmi_button · uid 205 → /dev/location-confirm chip connects INTO top-right of locd** ✓ (F-05 resolved — no longer wired to tt_super); nav → Driver display SERVED·IN-CABIN exact (in-car ✓ left of boundary); cloud REFUSED·UNFOLLOW ×71 green stop-bar; insurer SERVED·SPEED; sos REPLY-BLOCKED rcvid parked. Left rail MODE: Sharing | Discreet | Unfollow (Unfollow active, held); /dev/obd Block uid 271 ✓; /dev/ble unknown-1 FLAGGED (9 trips · 4 days). Receipt strip: #183 driver MODE unfollow, #191 guardian REFUSED cloud:25, #192 insurer SPEED, #193 guardian REFUSED cloud:7, **#194 driver MODE-REQUEST sharing · HELD · NEEDS UID 205** ✓ (D6 names exact); subtitle "30 s lease per recipient · /dev/location-ledger" ✓. Proof "0 · 71 attempts refused · Live log verified"; chain fingerprint "#194 · d4d7b7f4" ✓ (F-16). SOS Armed · REPLY-BLOCKED; guardian "Running pid 4102 · restarts 0". Footer fault-injection red group separated from Reset(signed) ✓; MOCK DATA badge ✓. **(a) Who: PASS**. **(b) Cut off: PASS** (cloud still refused while held). **(c) Proof: PASS** (big 0 + 71 refused + verified). **(d) SOS: PASS** (Armed + Reply-blocked).

**F-01:** Resolved — nav in-car (SERVED·IN-CABIN), no nav packet.
**F-02:** Partial — unknown-1 FLAGGED here (was WATCHING on Sharing/Unfollow-1280). Same consistency question as Xray-Unfollow-1440 — verify state-correctness.
**F-03:** N/A at 1920.
**F-04:** Header geometry shared with Driver-Pending (verify Δx=0).
**F-05:** Resolved — hmi_button · uid 205 → /dev/location-confirm → locd ✓ (not tt_super); nav → Driver display left of boundary ✓.
**F-06:** Resolved — D6 names exact (#194 driver MODE-REQUEST sharing · HELD · NEEDS UID 205); 30s lease subtitle; no 1-Hz receipts.
**F-07:** Resolved — live mode control ✓; Block uid 271 ✓; fault injection separated from Reset(signed) ✓.
**F-08:** N/A.
**F-09:** Lamp titles / mono floors — need to confirm ≥14px.
**F-10:** Resolved — cloud refused stop-bar (EACCES context), sos "REPLY-BLOCKED · rcvid parked" ✓.
**F-11:** N/A.
**F-12:** Resolved — tamper test (copy) button present; lamp unlit here.
**F-13:** N/A at visual level.
**F-14:** N/A (SOS not released).
**F-15:** N/A (X-ray; pending expiry note lives on Driver-Pending).
**F-16:** Resolved — chain-head fingerprint present ✓.

**Captain's note — Driver hollow middle band:** N/A (X-ray).

**Scoreboard — Xray-Pending:** Visual 9 / Hierarchy 9 / Glanceability 9 / Layout 9 / Typography 7 / Color 9 / Consistency 8 / QNX truth 9 / Motion 9 / Honesty 9.

---

## Board 13 — `Xray-Noncompliant.png` (X-ray · Noncompliant/Retrying · 1920×1080)

**5-second test:** Header "Unfollow" active; headline "The carmaker app keeps retrying. Every read is refused." Schematic: locd center; nav → Driver display SERVED·IN-CABIN exact (in-car ✓ left of boundary); cloud REFUSED·UNFOLLOW ×64 green stop-bar (off-car cut ✓); **burst ticks "RETRYING · 64 IN 10 S" hitting locd wall** ✓ (strongest X-ray beat); insurer SERVED·SPEED; sos REPLY-BLOCKED rcvid parked. Left rail MODE: Sharing | Discreet | Unfollow (Unfollow active); /dev/obd unknown-dongle FLAGGED + Block uid 271 ✓; /dev/ble unknown-1 FLAGGED (9 trips · 4 days) — same consistency question. Receipt strip: **5 tickets** at 1920 (#183 driver MODE unfollow anchor, #188 insurer SPEED, #189 cloud REFUSED guardian:21, #190 insurer SPEED, #191 guardian REFUSED cloud:25) — off-car + mode + guardian refused summaries only, no nav receipt ✓; subtitle "30 s lease per recipient · /dev/location-ledger" ✓. Proof "0 · 64 attempts refused · Live log verified"; chain fingerprint "#191 · f1eb226b" ✓ (F-16). SOS Armed · REPLY-BLOCKED; guardian "Running pid 4102 · restarts 0". Footer fault-injection red group separated from Reset(signed) ✓; MOCK DATA badge ✓ (U8). **(a) Who: PASS**. **(b) Cut off: PASS**. **(c) Proof: PASS**. **(d) SOS: PASS**.

**F-01:** Resolved — nav in-car, no packet.
**F-02:** Partial — unknown-1 FLAGGED here (consistency question across Xray boards).
**F-03:** N/A at 1920.
**F-04:** Header geometry shared with Driver boards (verify Δx=0).
**F-05:** Resolved — nav in-car left of boundary.
**F-06:** Resolved — receipts off-car + mode + guardian refused (not 1-Hz); 30s lease subtitle; single SOS receipt model honoured (SOS not released).
**F-07:** Resolved — live mode control ✓; Block uid 271 ✓; fault injection separated from Reset(signed) ✓.
**F-08:** N/A.
**F-09:** Lamp titles / mono floors — need to confirm ≥14px.
**F-10:** Resolved — cloud refused (EACCES context) ✓; sos "REPLY-BLOCKED · rcvid parked" ✓; burst ticks dramatize enforcement ✓.
**F-11:** N/A.
**F-12:** Resolved — tamper test (copy) button present; lamp unlit here.
**F-13:** N/A at visual level.
**F-14:** N/A (SOS not released).
**F-15:** N/A.
**F-16:** Resolved — chain-head fingerprint present ✓.

**Captain's note — Driver hollow middle band:** N/A (X-ray).

**Scoreboard — Xray-Noncompliant:** Visual 9 / Hierarchy 9 / Glanceability 9 / Layout 9 / Typography 7 / Color 9 / Consistency 8 / QNX truth 10 / Motion 9 / Honesty 10.


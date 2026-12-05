# UI/UX Round 2 — Remaining boards (Xray-CrashSOS, Xray-GuardianRestart, Xray-Tamper, Xray-Discreet, Driver-Unfollow-1440, DesignSystem)

Reviewer: tt-uiux-rev-kilo (independent, round 2). Source: screenshots under scratchpad/shots3/half/ and dc.html source text (read in full for all six boards). Round 1 covered 13 boards (UIUX-r2-notes.md); those are not redone.

## Verdict

**APPROVE (conditional)** — the remaining six boards hold together as one system; the QNX-mechanics truthfulness is genuinely strong, the fault-injection UI is honestly separated, and the design system now documents the lane/tokens/lanes/scale that the boards were missing. Overall **7.9 / 10**. Three MUST fixes (cross-board lamp consistency, hollow middle band in Driver tiles, @font-face rendering block) plus SHOULD/COULD polish.

## Scorecard (1–10)

| Area | Score | Notes |
|---|---|---|
| Visual design | 8 | Dark automotive cockpit palette is coherent; Lampline v0.3 documents it |
| Information hierarchy | 8 | Headline owns the room; lamps carry mode at a glance |
| 5-second glanceability | 8 | Driver-Unfollow-1440 passes ("Cut off. The carmaker app gets nothing."); Xray-CrashSOS busy but decodable |
| Layout & grid | 8 | 1920 header parity with 1440 header; 8px/16px modules hold |
| Typography | 7 | Barlow/Barlow Condensed/JetBrains Mono ramp documented; @font-face loads remotely (no local fallback) |
| Color & contrast | 8 | Lamp color language consistent; line-3 2.8:1 noted but used with labels |
| Consistency | 6 | unknown-1 FLAGGED vs WATCHING across boards; driver tiles' empty middle band |
| QNX technical truthfulness | 9 | Channel names, pids, priorities, _RESMGR_NOREPLY, HMAC receipts all visible and correct |
| Motion & micro-interactions | 8 | Ignite 220 ms, view switch 240 ms + 12 px rise, packet 1000 ms × 1, reduced-motion respected |
| Honesty / demo safety | 8 | "Simulated: Bluetooth, OBD and GNSS data · Values are illustrative"; mock watermark; inject separated from Reset |
| **Overall** | **7.9** | |

## F-01..F-16 resolution table

| ID | Area | Status | Evidence |
|---|---|---|---|
| F-01 | Nav stays exact in-car; disclosure control group | RESOLVED | Driver-Unfollow-1440 tiles: Navigation "Exact location" solid cyan line stays in car; bottom mode chips Sharing/Discreet/Unfollow with pressed state (Unfollow checkmark) |
| F-02 | Lamp consistency: flagged vs watching vs lamp-off glyphs | PARTIAL | Xray boards show unknown-1 as FLAGGED; Xray-Unfollow-1280/Pending/Noncompliant showed WATCHING — same unknown-1 device, two states across boards with no explanation; DesignSystem documents lamp-off glyphs (4.8:1) correctly |
| F-03 | "Proof it is off" panel | RESOLVED | Proof panels on CrashSOS (0 sent · 86 refused · Verified since #183), GuardianRestart, Tamper (live ledger still verifies), Discreet (proof applies in Unfollow), Driver-Unfollow-1440 (0 locations · 18 refused · Signed log verified) |
| F-04 | 1920 × 1080 vs 1440 × 900 header parity | RESOLVED | Both headers height 88/80 px, padding 0 36px / 0 28px, same lamp grid and view switcher layout |
| F-05 | Nav served in-cabin left of vehicle boundary | RESOLVED | CrashSOS/GuardianRestart/Discreet schematics: nav → "Driver display / served 569/341/231" left of the VEHICLE BOUNDARY; cloud/insurer/sos right of it |
| F-06 | Single SOS receipt on release | RESOLVED | CrashSOS receipts #200 sos EXACT single release receipt (not 1 Hz); GuardianRestart sos REPLY-BLOCKED parked |
| F-07 | Fault injection separated from reset/verify | RESOLVED | Footer INJECT group (Retry cloud / Crash pulse / Kill guardian) visually separated from "Reset (signed)"; buttons grouped, red iconed |
| F-08 | SOS reply-blocked / parked read visible | PARTIAL | Xray schematics show sos "Reply-blocked · rcvid parked" (FIFO 35, uid 240); Driver board only says "SOS Ready · Only after a crash" — uid/pid not surfaced |
| F-09 | Crash e2e latency stamp visible | PARTIAL | CrashSOS shows "38 µs (mock)" next to sos pulse; GuardianRestart "Crash pulse · restarts 1"; no persistent e2e column in receipts |
| F-10 | Guardian restart / mode restored | RESOLVED | GuardianRestart: guardian RESTARTED lamp, "restarts 1", receipt #194 guardian MODE-REQUEST sharing, mode reloaded before anyone served |
| F-11 | Cloud cut off wording (FD revoked · EACCES) | PARTIAL | CrashSOS cloud lane says "REFUSED · UNFOLLOW" while DesignSystem lanes + Driver state map unfollow+none → "FD revoked · EACCES"; wording mismatch between boards |
| F-12 | Live verify failure only (never copy test) | RESOLVED | DesignSystem documents "Live verify failure (F-12) · Driver view, live verify failure only (never for the copy test)"; Tamper board shows MAC MISMATCH red row — but that's a tamper test, not the copy-test flow |
| F-13 | Unknown-1 BLE flagged state | PARTIAL | Same as F-02 — FLAGGED on Xray boards, WATCHING elsewhere |
| F-14 | Tamper catch visibly highlights bad entry | RESOLVED | Tamper: "#177 cloud EXACT ... EXPIRED · MAC MISMATCH" red row; banner "Copy: catch (copy). edit caught at #177 · The log is unchanged and still valid" |
| F-15 | 30 s lease per recipient / one record per recipient | RESOLVED | Receipts headers: "30 s lease per recipient"; Driver recent records "one record per recipient every 30 s" |
| F-16 | Ledger head fingerprint pill | PARTIAL | Chain verified pills show "201 entries · intact" on CrashSOS; head #n · mac8 fingerprint pill seen only on Unfollow boards, not on CrashSOS/GuardianRestart/Tamper/Discreet/DesignSystem |

## 5-second results

**Driver-Unfollow-1440** — PASS. In 5 s: "Cut off. The carmaker app gets nothing." / Navigation exact · Carmaker app cut off · Insurer speed only · SOS ready / Proof: 0 sent · 18 refused · Signed log verified / Unfollow chip pressed with checkmark.

**Xray-CrashSOS** — PASS (busy). In 5 s: "Crash: SOS has your exact location. The cloud is still cut off." / Six lamps lit at once (Location Out On / Unfollow On / Trackers 2 flagged / SOS Released / Guardian Running / Receipts Verified) — decodable but simultaneous-fault overload; the release receipt and chain-verified pill land.

**Xray-GuardianRestart** — PASS. In 5 s: "The guardian was killed and came back with Unfollow still on." / RESTARTED lamp; refusal bar climbs (cloud refused 79); sos parked until crash pulse.

**Xray-Tamper** — PASS. In 5 s: "Tamper test: an edited copy of the log is caught at entry #177." / Red MAC MISMATCH row #177; live ledger still verifies green.

**Xray-Discreet** — PASS. In 5 s: "Discreet: the cloud now gets city-level location only." / Location Out lamp steady (city only, no ignite); cloud lane holds nothing; sos armed reply-blocked.

**DesignSystem** — N/A (reference board). In 5 s: Lampline v0.3 token + lane + type + motion reference; pending loosening and live-verify-failure states documented.

## New findings (numbered, MUST/SHOULD/COULD with exact fixes)

**M1 (MUST) — Cross-board lamp inconsistency.** unknown-1 is FLAGGED on Xray-CrashSOS/GuardianRestart/Tamper/Discreet but WATCHING on Driver-Unfollow-1440 and Xray-Unfollow-1280/Pending/Noncompliant (same device, same sweep, no rationale). Fix: pick one state per board narrative and add a one-line note ("first seen on trip N → flagged" vs "still under observation → watching"); gate the lamp chip text on a single source of truth instead of per-board hardcoding.

**M2 (MUST) — Driver tiles have a hollow middle band.** Each driver tile (Navigation / Carmaker app / Insurer / Emergency SOS) shows the word line (23px) then a 20px-tall empty divider strip (`<div style="height:20px..."><div style="flex:1;border-top:…"></div></div>`) with nothing between the word and the tile bottom. The Captain asked: what goes in that hollow middle band — precision value, timestamp, lease ttl, or nothing? Fix: either fill it (e.g. "Stays in the car" subtitle repeated, or "served 233" / "refused ×18") or collapse the tile's inner stack so the divider strip is removed. The empty band reads as unfinished layout on a 1440 cockpit screen.

**M3 (MUST) — @font-face loads remotely with no local fallback.** All boards pull Barlow / Barlow Condensed / JetBrains Mono from fonts.googleapis.com; DesignSystem claims "5 files only … self-host Latin subsets" but the HTML references the remote stylesheet. On QNX there is no network guarantee and no local font files; text falls back to system sans, breaking the specified type scale and metrics. Fix: vendor the font subsets under the web asset tree and reference them via local @font-face (or document that this board is canvas-only and the QNX build uses system fonts with a defined fallback stack).

**S1 (SHOULD) — Align cloud cut-off wording.** CrashSOS/GuardianRestart/Discreet schematics say "REFUSED · UNFOLLOW" while DesignSystem lanes and Driver-Unfollow-1440 state map unfollow+none → "FD revoked · EACCES". Fix: standardize on one phrase (DesignSystem's "FD revoked · EACCES" matches the QNX error semantics in INTERFACES.md H6) across all Xray boards.

**S2 (SHOULD) — Surface SOS uid/pid on the Driver board.** The Xray schematic shows sos uid 240 FIFO 35 reply-blocked; the Driver tile only says "SOS Ready · Only after a crash". Fix: add a mono sub-line on the SOS tile ("uid 240 · FIFO 35") matching the Xray gate verdicts, so the product view carries the same kernel truth as the mechanism view.

**S3 (SHOULD) — Head fingerprint pill on every chain-verified board.** DesignSystem and Unfollow boards show the head #n · mac8 pill; CrashSOS/GuardianRestart/Tamper/Discreet only say "Chain verified · 201 entries · intact". Fix: add the head/mac pill to all receipts footers for parity (or document why only Unfollow gets it).

**S4 (SHOULD) — Reduce simultaneous lamp load on CrashSOS.** Six lamps lit at once (amber/green/red/cyan) competes for attention in the crash scene, the most safety-critical frame. Fix: dim non-critical lamps (trackers, receipts) to ghost state during the crash release, keeping Location Out / Unfollow / SOS / Guardian at full intensity.

**C1 (COULD) — Add lease-ttl countdown to proof panels.** "30 s lease per recipient" is stated but no live countdown appears. Fix: add a small ticking lease ttl next to each proof panel where a live disclosure exists.

**C2 (COULD) — Document font-loading behavior in DesignSystem.** Add a note: "Remote Google Fonts in canvas mocks; QNX build resolves to system fallback — verify metrics against the ramp table before video lock."

## Captain's question — hollow middle band in the Driver tiles

The Driver-Unfollow-1440 tiles each carry a 20px-high empty divider strip under the 23px word line ("Exact location" / "Cut off" / "Speed only" / "Ready"). The Captain asked what belongs there. Recommendation: either populate it with the precision value + lease ttl (mirrors the Xray gate verdicts: "served 233", "refused ×18") or remove the strip and tighten the tile so the word line sits above the tile divider. Do not ship an empty band on the product view.

## Top 5 lifts (already landed or low-effort, high impact)

1. **M1** — single source of truth for unknown-1 FLAGGED vs WATCHING across boards (consistency, removes a judge-spottable contradiction).
2. **M2** — fill or collapse the hollow middle band in the four Driver tiles (removes unfinished-layout read on cockpit).
3. **M3** — vendor fonts locally / define system fallback (QNX has no guaranteed network; type scale currently not reproducible on target).
4. **S1** — standardize "FD revoked · EACCES" cloud wording across Xray boards (matches QNX error semantics, INTERFACES.md H6).
5. **S3** — head #n · mac8 fingerprint pill on all chain-verified receipts footers (evidence parity for judges comparing video vs repo).

Note: no design files were edited; no commits were made. This review covers only the six remaining boards; 13 boards from round 1 stand as recorded in UIUX-r2-notes.md.
# T-WEB-4 visual review notes — round 1 (Lampline v0.3 vs built)
Reviewer: tt-uiux-rev-kilo. Method: one image per step; pairs = built screenshot (QNX-hackathon-worktrees/web/telltale/web/screenshots) vs approved render (telltale/design/screens/r3).
Scope: hierarchy, spacing, typography, color semantics, data shown, honesty labels; gates M1 (consistent tracker status), M2 (no hollow tile band), M3 (fonts render correctly, no fallback look).

## Pair 1 — Xray-Unfollow (built Xray-Unfollow.png vs approved Xray-Unfollow.png)

Captain obs (a) CONFIRMED.
- Built: the `nav uid 210 / Driver display served 13` card straddles the VEHICLE BOUNDARY dashed line; its right edge crosses into the off-car side and "Driver display" is crammed inside the card with the uid stacked below it. locd "IN-CABIN · EXACT served 13" matches nav served 13.
- Approved: nav card floats fully LEFT of the boundary line (in-car side), clean "Driver display" label with `uid 210`/`served 233` stacked below; the EXACT connector line from locd terminates cleanly at the card's left edge; nothing touches the boundary line.
- Exact fix: move the built nav card fully into the in-car side so its right edge clears the VEHICLE BOUNDARY line; keep "Driver display" as the card title with uid/served below (approved layout), not crammed inside the card body.
- Severity: MUST (boundary topology is the core QNX visual metaphor; overlaps look broken on judges' laptops).
- M1: consistent here — unknown-1 FLAGGED in both built and approved (orange flag chip, 9 trips / 4 days); unknown-dongle FLAGGED in both. No tracker-status contradiction on this board.
- M2: N/A (X-ray schematic, no Driver tiles).
- M3: not yet assessable from this single read (need font-scale check vs approved; both use Barlow/JetBrains Mono, no obvious fallback look on this board).
- Data: synthetic values differ (receipt #9 vs #183, 6 vs 18 refused) — expected, live mock, not a fidelity bug.

## Pair 2 — Xray-Noncompliant (Captain obs (b))

Captain obs (b) CANNOT be pair-verified: the built set (`telltale/design/screens/build/`) has **no `Xray-Noncompliant.png`** (only Xray-Unfollow/Sharing/Pending/CrashSOS/Discreet/Tamper/GuardianRestart + 1280/1440 Unfollow). Approved r3 render shows `RETRYING · 9 IN 10 S` burst text sitting directly over the `cloud` lane's `FD REVOKED · EACCES` stop-bar/lane-label area — that is the crowding. If the built board matches the approved textually (it doesn't exist to check), the same crowding applies.
- Exact fix: (1) add the missing Noncompliant board to the build; (2) relocate the `RETRYING · N IN 10 S` label **above** the lane stop-bar (clear of `FD REVOKED · EACCES`), e.g. a small chip above `cloud`, keeping the green stop-bar label legible.
- Severity: MUST (captain observation; missing board + label/lane collision hurts the kernel-enforcement read).
- M1: approved shows unknown-1 FLAGGED (consistent with Unfollow boards); n/a for missing built board.
- M2: N/A (schematic).
- M3: not assessed on missing board.

## Pair 3 — Driver-Unfollow (built Driver-Unfollow.png vs approved Driver-Unfollow.png)

Pair verified; built matches approved on structure/hierarchy.
- M2 RESOLVED: tiles are content-filled top/bottom (no hollow middle band); "INSIDE YOUR CAR" (Navigation · Exact location) │ "OUTSIDE YOUR CAR" (Carmaker app Cut off / Insurer Speed only / Emergency SOS Ready) divider present. Captain's hollow-band concern does not apply to this board.
- M3 PASSES: Barlow Condensed headline ("Cut off. The carmaker app gets nothing."), JetBrains Mono data (times, speeds, chip text), no fallback/system-font look. Type scale matches approved.
- M1 PASSES: top "TRACKERS 2 flagged" lamp matches the two FLAGGED devices in the left rail (unknown-dongle, unknown-1) — consistent tracker status across boards (cf. M1 flag consistency gate).
- Data deltas vs approved are live-mock values (built: 6 attempts refused, since 19:53; approved: 18, since 21:47 — expected, not a fidelity bug). Built record phrasing differs ("Refused the carmaker app 11 times" vs approved "Speed 48 km/h") due to live tick; not a fidelity defect.

Gate summary: M1 consistent tracker status — PASS on checked boards (unknown-1 FLAGGED consistently); M2 hollow tile band — RESOLVED on Driver tiles (content-filled); M3 fonts — PASS (correct families/scale on Driver-Unfollow).

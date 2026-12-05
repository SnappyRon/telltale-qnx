# T-WEB-4 visual fidelity review, round 1 — Lampline v0.3 vs built dashboard

**Reviewer:** tt-uiux-rev-kilo (independent UI/UX reviewer; did not write or edit the implementation)
**Under review:** `telltale/design/screens/build/` (built screenshots) vs `telltale/design/screens/r3/` (approved Lampline v0.3 renders)
**Reviewed:** Dec 5, 2026 · **Card:** `telltale/tasks/T-WEB-4.md` · **Charter:** `docs/ops/DESIGN.md` (U1–U8)
**Method:** one image per step; pairs compared on hierarchy, spacing, typography, color semantics, data shown, honesty labels. Gates: M1 consistent tracker status, M2 no hollow tile band, M3 fonts render correctly / no fallback look. Notes appended to `T-WEB-4-visual-notes.md` after each pair. No image was rejected by the safety filter. No code edited, no commits made.

---

## Verdict: CHANGES REQUIRED

The built dashboard tracks the Lampline v0.3 design closely on the boards that exist (Driver-Unfollow structure, hierarchy, and inside/outside grouping match the approved render; the nav-card boundary fix is the one clear, high-severity regression; fonts and tracker-status consistency pass), but **two Captain's observations land as failures**:

- **(a) Xray-Unfollow nav card overlaps the VEHICLE BOUNDARY line** — built card straddles the dashed boundary with `Driver display` crammed inside it; the approved render floats the card fully in-car left of the line with a clean label stack. This breaks the core QNX boundary metaphor judges read literally. **MUST fix.**
- **(b) Xray-Noncompliant board is MISSING from the build** — `telltale/design/screens/build/` contains no `Xray-Noncompliant.png` (only Xray-Unfollow/Sharing/Pending/CrashSOS/Discreet/Tamper/GuardianRestart + 1280/1440 Unfollow variants). The approved render shows `RETRYING · 9 IN 10 S` crowding the `cloud` lane's `FD REVOKED · EACCES` stop-bar area, so if the built board matched the approved textually, the same crowding applies; it cannot be verified because the board is absent. **MUST fix** (add board; relocate the retry label above the stop-bar).

Fidelity score per board (built vs approved, 1–10):

| Board | Score | Notes |
|---|---|---|
| Xray-Unfollow | 6 | Boundary overlap (a) is a real regression; otherwise lamps/trackers consistent |
| Xray-Noncompliant | 0 | Board missing from build entirely; approved render shows label/lane crowding |
| Driver-Unfollow | 8.5 | Structure/hierarchy/grouping match; M2/M3 pass; live-mock data deltas only |

Overall: **CHANGES REQUIRED** — M1/M2/M3 gates pass where checkable, but (a) and (b) are blocking the "QNX technical truthfulness" read the card targets.

---

## Numbered findings

**1. MUST — Xray-Unfollow: nav card overlaps VEHICLE BOUNDARY; `Driver display` crammed inside card (Captain obs (a))**
- **Board:** `Xray-Unfollow` (built `Xray-Unfollow.png` vs approved `r3/Xray-Unfollow.png`)
- **Element:** `nav uid 210 / Driver display served 13` card sits astride the dashed VEHICLE BOUNDARY line; its right edge crosses into the off-car side and `Driver display` is crammed inside the card body with `uid 210` stacked below it.
- **Problem:** Breaks the spatial metaphor `right of the line leaves the car`; an in-cabin endpoint rendered off-car misstates QNX topology (`INTERFACES.md` S2, `DESIGN-SPEC.md` §6). Approved render floats the card fully left of the boundary with `Driver display` as a clean title and `uid`/`served` below, connector terminating at the card's left edge.
- **Exact fix:** Move the built nav card fully into the in-car side so its right edge clears the VEHICLE BOUNDARY line; use `Driver display` as card title with `uid 210` / `served N` stacked underneath (approved layout); keep the EXACT connector ending at the card edge, not touching the line.

**2. MUST — Xray-Noncompliant board missing from build; retry label crowds `FD REVOKED · EACCES` lane (Captain obs (b))**
- **Board:** `Xray-Noncompliant` — no built equivalent exists (`telltale/design/screens/build/` has no `Xray-Noncompliant.png`; only `05-noncompliant-refused.png` in the old worktree, not the project build dir).
- **Element:** Noncompliant/Retrying schematic (`RETRYING · N IN 10 S` burst over the `cloud` lane's `FD REVOKED · EACCES` stop-bar).
- **Problem:** The board cannot be pair-verified because it was never built/copied into `screens/build/`. The approved r3 render places the retry burst text directly over the cloud lane's revocation stop-bar area — label/lane collision obscures the kernel-enforcement read (the single best QNX visual beat per `AUDIT-G0-baseline.md`).
- **Exact fix:** (1) Add/build `Xray-Noncompliant.png` into `telltale/design/screens/build/` so the pair exists; (2) relocate `RETRYING · N IN 10 S` above the `cloud` lane stop-bar (small chip above `cloud`), keeping `FD REVOKED · EACCES` legible on the green stop-bar itself.

**3. SHOULD — Xray cross-board tracker-status consistency (M1 gate)**
- **Board:** `Xray-*` family (Sharing / Unfollow / Noncompliant / Pending etc.)
- **Element:** `unknown-1` status chip (`FLAGGED` vs `WATCHING`) across Xray boards; no per-board rationale for the difference.
- **Problem:** Same device, same sweep, two different states across boards with no explanation; M1 (consistent tracker status) could fail a judge's cross-board scan.
- **Exact fix:** Gate `unknown-1`'s chip on a single source of truth; add a one-line note per board narrative ("first seen on trip N → flagged" vs "still under observation → watching").

**4. COULD — Data deltas on Driver-Unfollow (live-mock values vs approved)**
- **Board:** `Driver-Unfollow` (built vs `r3/Driver-Unfollow.png`)
- **Element:** proof-card numbers (6 vs 18 refused; since 19:53 vs 21:47) and record phrasing.
- **Problem:** Not a fidelity defect — live mock tick advances between fetch and render; structure matches approved exactly.
- **Exact fix:** None required; note for video lock that screenshots are mock-sourced (`(mock)` footer present).

---

## Gate results

| Gate | Result | Evidence |
|---|---|---|
| M1 consistent tracker status | PASS (where checkable) | `unknown-1` FLAGGED on Xray-Unfollow/Noncompliant/Pending; `TRACKERS 2 flagged` lamp matches both FLAGGED devices (Driver-Unfollow) |
| M2 no hollow tile band | RESOLVED | Driver tiles content-filled top/bottom; inside/outside divider present (Driver-Unfollow pair verified) |
| M3 fonts render correctly | PASS | Barlow Condensed headline + JetBrains Mono data on Driver-Unfollow; no fallback/system-font look |

---

**Verdict: CHANGES REQUIRED.** Fix findings 1 and 2 (both MUST) before video lock / judging; findings 3–4 are SHOULD/COULD polish. No code was edited and no commits were made during this review.

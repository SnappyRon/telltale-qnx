# T-WEB-5 visual review, round 1 (insights UI)

Verdict: **CHANGES REQUESTED**

Reviewer: tt-uiux-rev-kilo. Method: one image per step at reduced size.
Spec: telltale/tasks/T-WEB-5.md (W23–W27); telltale/design/DESIGN-SPEC.md (Driver: plain language, no identifiers, source label, "Show evidence"; X-ray: live rejected insight struck through with reason, fact ids + receipt range; OBD unblock pending "Unblock requested · confirm on the car console").
Images reviewed from telltale/design/screens/build/: Xray-AiRejected.png, Xray-Insights.png, Driver-Insight-Evidence.png, Driver-ObdUnblockHeld.png, Xray-ObdUnblockHeld.png.

## Findings

**F-1 (MUST) — Xray-AiRejected.png — rejection reason truncated mid-word.**
The rejected insight text "Your car was checked 52 times overnight, on four nights." is correctly struck through, and four referee reasons are listed below it. The first reason reads "(use a placehol..." — cut off mid-word inside a fixed-width red box. A judge watching at 1080p needs the full referee reason to see the system is principled, not hand-wavy. Fix: widen the rejected box or unwrap/wrap the reason text so the complete reason ("number '52' is not from a fact (use a placeholder)") is readable. (Same truncation noted in T-WEB-5 visual notes round 1.)

**F-2 (SHOULD) — Xray-Insights.png — rule/provenance chips truncated with "…".**
Rule chips R1–R3 all end in "…": "Rule-based summary (synthetic demo we…", "Rule-based summary (from the simulated Bluetooth…", "Rule-based summary (from the simulated OBD gate…". The full provenance wording is cut off; judges comparing video vs repo need complete citation text for W25 honesty. Fix: unwrap or widen chips so full fact-id/receipt citation is readable.

**F-3 (INFO) — Xray-AiRejected.png — struck line faint on dark bg.**
Red strike-through text on `#0B0E11` bg is legible but the struck line is faint. Consider slightly raising text-1 weight on the struck line for 1080p readability. Non-blocking; contrast otherwise passes (≥ 6.7:1 text floor).

**Driver-Insight-Evidence.png — PASS (W23).**
Insight: "Your car's location reached the cloud while it was parked overnight: 47 signed receipts across 4 nights, between midnight and 5 am, from receipt #6." — plain language, no engineering identifiers (no uids/pids/FIFO/paths/hashes). Source label "Explained by AI · checked by your car synthetic demo week" visible. "Show evidence" button present; evidence panel cites signed records #6 to #52. No logos/brand marks.

**Driver-ObdUnblockHeld.png — PASS (W26).**
"Unblock requested · confirm on the car console" is clear and visible in the right panel, with subtext "The port device stays blocked until you confirm in the car. Expires by itself after 15 s if not confirmed." Plain language, no engineering identifiers, no brand marks, green "PORT DEVICE BLOCKED" chip visible.

**Xray-ObdUnblockHeld.png — PASS (W26).**
X-ray left rail shows held state: "HELD IN LOCD · unlock · receipt #53 · needs the uid 205 confirm in the car · 15 s". uid 205 is permitted on the mechanism view per DESIGN-SPEC §1. No truncation, no brand marks.

## Verdict

**CHANGES REQUESTED.** F-1 (MUST) blocks approval: rejection reasons are truncated mid-word on Xray-AiRejected.png and must be fully readable at 1080p. F-2 (SHOULD) should also be fixed for W25 citation completeness. Approve after both are resolved.

# T-WEB-5 visual review, round 2 (insights UI)

Verdict: **APPROVE**

Reviewer: tt-uiux-rev-kilo. Method: one image per step at reduced size.
Spec: telltale/tasks/T-WEB-5.md (W23–W27); telltale/design/DESIGN-SPEC.md.
Images reviewed from telltale/design/screens/build/: Xray-AiRejected.png, Xray-Insights.png, Driver-Insight-Evidence.png.
Baseline: T-WEB-5-visual-r1.md findings F-1 (MUST), F-2 (SHOULD), F-3 (INFO).

## Xray-AiRejected.png

Focal point: PASS — headline "An AI answer was rejected before it reached the driver." plus red "REJECTED · NEVER SHOWN" box remains the clear trust-anchor moment, readable at 1080p.

**F-1 (MUST) — FIXED.** Rejection reasons no longer truncate mid-word. All three reasons now read fully inside the wider rejected column:
- × number '52' is not from a fact (use a placeholder)
- × word 'times' is not in the allowed vocabulary
- × word 'four' is not in the allowed vocabulary
The rejected insight text "Your car was checked 52 times overnight, on four nights." remains struck through. Verdict timestamp "verdict 01:05:18 · POST /api/insights → 422" present.

**F-3 (INFO) — FIXED.** Struck line is now brighter with a thicker strike on dark bg; clearly legible at 1080p. Contrast otherwise ≥ 6.7:1 text floor.

No logos/brand marks: PASS. Alignment/overlap: clean; reasons box right edge no longer cramped.

## Xray-Insights.png

Panel state: AI referee flow shows "4 shown × 0 rejected" (no rejection active here — that's Xray-AiRejected's job).

**F-2 (SHOULD) — static default still truncates; expand-on-click remedy added.** Rule/provenance chips R1–R3 still render with "…" in the default static state: "Rule-based summary (synthetic …", "Rule-based summary (from the simulated …", "Rule-based summary (from the simulated …". I1 insight text also reads "Your car's location reached the cloud whi…". Per designer c5499cc, accepted rows expand on click (full citation reachable in interaction), but I cannot verify expansion from a static image. W25 citation completeness depends on the demo clicking rows. Verify expansion in the demo video/source. Not a gate (SHOULD).

- W25 provenance: PASS-ish otherwise. FACTS panel shows receipt-range citation "#8-#54" on F1; accepted insights carry fact/receipt provenance (head 54).
- Source label: PASS — "AI wording" tag on flow step; rule chips R1–R3.
- No logos/brand marks: PASS. Contrast/alignment/overlap: fine; flow chips legible at 1080p.

## Driver-Insight-Evidence.png

**W23 — PASS.** Insight: "Your car's location reached the cloud while it was parked overnight: 47 signed receipts across 4 nights, between midnight and 5 am, from receipt #8." — plain language, no engineering identifiers (no uids/pids/FIFO/paths/hashes). Source label "Explained by AI · checked by your car synthetic demo week" visible. "Show evidence" button present; evidence panel cites signed records #8 to #54. No logos/brand marks. No truncation, contrast/alignment clean.

## Verdict summary

| Finding | Sev | Image | Status |
|---|---|---|---|
| F-1 rejection reasons truncated mid-word | MUST | Xray-AiRejected | FIXED |
| F-2 rule/provenance chips truncated "…" | SHOULD | Xray-Insights | Static default still truncates; expand-on-click remedy added (verify in demo) |
| F-3 struck line faint | INFO | Xray-AiRejected | FIXED |

The MUST blocker F-1 is resolved and F-3 is fixed. F-2 is a SHOULD addressed by expand-on-click; confirm expansion behavior in the demo video before gate G3. Driver-Insight-Evidence and Xray-ObdUnblockHeld (unchanged from r1 PASS) remain compliant.

APPROVE — pending demo-video verification of row expansion for F-2.

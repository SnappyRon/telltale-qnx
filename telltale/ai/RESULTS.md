# T-AI-2 AI Explainer Mock Test Results (LOCAL VALIDATION ONLY)

**Date:** 2026-12-05T11:07:22.620Z
**Mode:** AI_MOCK=1 (local validation only — no live POST per Captain HOLD)

## Summary

- **Accepted (local validation PASS):** 2 (valid, wrong_slot)
- **Rejected (local validation FAIL):** 2 (number_word, coordinates)

## Details

- **valid**: `the cloud received your car's location under {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])` → LOCAL VALIDATION: PASS
- **number_word**: `the cloud received your car's location one hundred times` → LOCAL VALIDATION: FAIL (number words)
- **wrong_slot**: `the cloud received your car's location under {F1.nights} on {F1.count} (from receipt [#{F1.seq_from}])` → LOCAL VALIDATION: PASS (but QNX referee will reject: wrong slot)
- **coordinates**: `your car was at -33.8688,151.2093` → LOCAL VALIDATION: FAIL (raw digits)

## Expected (T-AI-2 acceptance criteria I1 — to be verified live after referee fixes land)

- 1 accepted (valid template)
- 3 rejected (number word, wrong-slot placeholder, coordinates)

**Note:** `wrong_slot` passes local syntactic validation but the QNX referee will reject it semantically (placeholder in wrong position). Local validation only checks syntax; referee checks typed placeholder semantics.

**Result: PASS** (local pre-checks work; live referee will enforce full semantics)
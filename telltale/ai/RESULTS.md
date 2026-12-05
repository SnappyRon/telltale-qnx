# T-AI-2 AI Explainer Mock Test Results (LOCAL VALIDATION ONLY)

**Date:** 2026-12-05T10:45:00.000Z
**Mode:** AI_MOCK=1 (local validation only — no live POST per Captain HOLD)

## Summary

- **Accepted (local validation PASS):** 1
- **Rejected (local validation FAIL):** 3

## Details

- **valid**: LOCAL VALIDATION: PASS (would be accepted by QNX referee)
- **wrong_number**: LOCAL VALIDATION: FAIL - Template contains raw digits outside placeholders/citations
- **unknown_fact_id**: LOCAL VALIDATION: FAIL - Template contains raw digits outside placeholders/citations
- **coordinates**: LOCAL VALIDATION: FAIL - Template contains raw digits outside placeholders/citations

## Expected (T-AI-2 acceptance criteria I1 — to be verified live after referee fixes land)

- 1 accepted (valid template)
- 3 rejected (wrong number, unknown fact id, coordinates)

## Result: PASS (local validation)

---

**Note:** Per Captain HOLD, live posting to `/api/insights` on target B is paused until QNX referee fixes land (number word bypass, wrong-slot value bypass). This mock test runs local validation only. The live 1-accepted/3-rejected test will be run when the Captain gives the go-ahead.
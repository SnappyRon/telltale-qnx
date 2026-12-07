# Contract Validation Results

**Run:** 2026-12-05T14:48:38.292Z

## Summary

- **Passed:** 21
- **Failed:** 0

## Details

### ✅ PASS GET /api/state

All validations passed.

### ✅ PASS GET /api/ledger

All validations passed.

### ✅ PASS GET /api/ledger/verify

All validations passed.

### ✅ PASS GET /api/history

All validations passed.

### ✅ PASS GET /api/facts

All validations passed.

### ✅ PASS GET /api/insights

All validations passed.

### ✅ PASS POST /api/insights (accepted)

All validations passed.

### ✅ PASS POST /api/insights (rejected)

All validations passed.

### ✅ PASS POST /api/control (unfollow_on)

All validations passed.

### ✅ PASS POST /api/control (unfollow_off)

All validations passed.

### ✅ PASS POST /api/control (cancel_request)

All validations passed.

### ✅ PASS POST /api/control (unfollow_discreet)

All validations passed.

### ✅ PASS POST /api/control (cancel_request)

All validations passed.

### ✅ PASS POST /api/control (crash)

All validations passed.

### ✅ PASS POST /api/control (kill_guardian)

All validations passed.

### ✅ PASS POST /api/control (cloud_noncompliant_on)

All validations passed.

### ✅ PASS POST /api/control (obd_block)

All validations passed.

### ✅ PASS POST /api/control (obd_unblock)

All validations passed.

### ✅ PASS POST /api/control (tamper_demo)

All validations passed.

### ✅ PASS POST /api/control (reset_demo)

All validations passed.

### ✅ PASS SSE /api/events

All validations passed.

## Mock vs Contract Mismatches

The following mismatches were identified between the mock server and the contract schemas:

- **SSE `guardian_restart.mode_restored`**: Fixed in T-WEB-4 (R2) — mock now emits mode string (`"sharing"|"discreet"|"unfollow"`).
- **SSE `disclosure` for navigation**: Fixed in T-WEB-4 (INTERFACES.md S2) — mock no longer emits `disclosure` SSE events for `navigation`.
- **D6 pending loosening**: Added in T-WEB-4 — `state.pending`, `mode_request` SSE events (`held|committed|expired|cancelled`), and `cancel_request` control action.
- **GET `/api/ledger` lease model**: Updated in T-WEB-4 (ADR-0006) — mock writes one receipt per off-car recipient per 30 s, plus `driver|mode`, `driver|mode-request`, and coalesced `guardian|refused|cloud:<n>` summaries.
- **SSE `crash`**: Contract allows optional `latency_us` and `e2e_latency_us`; mock includes placeholder mock values (38, 112).
- **POST `/api/control` request**: Contract defines 11 actions (including `cancel_request`); mock also accepts internal test helper `discover_demo`.

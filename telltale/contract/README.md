# Contract Validation Results

**Run:** 2026-12-04T20:16:05.912Z

## Summary

- **Passed:** 13
- **Failed:** 1

## Details

### ✅ PASS GET /api/state

All validations passed.

### ✅ PASS GET /api/ledger

All validations passed.

### ✅ PASS GET /api/ledger/verify

All validations passed.

### ✅ PASS GET /api/history

All validations passed.

### ✅ PASS POST /api/control (unfollow_on)

All validations passed.

### ✅ PASS POST /api/control (unfollow_discreet)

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

### ❌ FAIL SSE /api/events

**Errors:**

- `guardian_restartmode_restored`: value true not in enum ["sharing", "discreet", "unfollow"]

## Mock vs Contract Mismatches

The following mismatches were identified between the mock server and the contract schemas:

- **SSE `guardian_restart.mode_restored`**: Contract requires mode string (`"sharing"|"discreet"|"unfollow"`) per R2; mock returns boolean `true` (see `mock/server.ts:407`).
- **SSE `crash`**: Contract allows optional `latency_us` and `e2e_latency_us`; mock always includes both with hardcoded placeholder values (38, 112) marked as mock (see `mock/server.ts:386-391`).
- **GET `/api/state.source`**: Contract defines optional `source` enum `["mock","qnx"]` per D4; mock returns `"mock"` (correct).
- **GET `/api/state.proof`**: Contract defines optional `proof` object present only in `unfollow` mode per D5; mock implements correctly (see `mock/server.ts:607-615`).
- **GET `/api/history.synthetic`**: Contract requires `synthetic: true` per R6; mock returns `synthetic: true` (correct).
- **POST `/api/control` request**: Contract requires exact `action` enum (10 actions); mock also accepts `discover_demo` (extra action not in §4).
- **POST `/api/control` response for `tamper_demo`**: Contract expects `{ok:true, verify:{...}}` per R1; mock implements correctly (see `mock/server.ts:744-747`).
- **SSE `disclosure`**: Contract enum for `client` is `["navigation","cloud","insurer","sos"]`; mock emits `navigation` disclosures which QNX does not (INTERFACES.md S2).
- **SSE `refusal.client`**: Contract allows any string; mock only emits the 4 enum values but QNX also emits `unknown`, `uid-N`, `obd-uid-N` (INTERFACES.md S3).
- **GET `/api/ledger` entries**: Contract allows any number of entries; mock caps at 256 and emits one per disclosure (QNX uses 30-s leases, INTERFACES.md H7).
- **SSE `ledger_verify.entries`**: Contract defines `entries` as integer; mock/QNX semantics differ (valid prefix vs total count, INTERFACES.md H8).

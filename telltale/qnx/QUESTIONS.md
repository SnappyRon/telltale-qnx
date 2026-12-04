# Core: open questions for the Captain

Written by `tt-core-impl-agy`, Dec 4, 2026. For each question I went ahead with the interpretation marked **Current**. Nothing here changes the contract.

## Q1. Receipt leases: should a receipt carry a disclosure count?
Current: a ledger line is still `seq|ts_ms|client|precision|data|mac`, as `/api/ledger` (ARCHITECTURE §4) expects. One receipt covers one client at one precision for up to 30 s (see `cover_disclosure()` in `src/locd.c`). Each `disclosure` event carries the `seq` of the receipt that covers it, so several disclosure events can share a `seq`. Exact per-client counts are in `/dev/location-ctl` (`served=`).
Option: add a signed count of the disclosures under the previous lease to the next receipt. This would add a field to `/api/ledger`, which is a contract change. **Needs Captain approval; not done.**

## Q2. Disclosure events share a `seq`
Current: the §4 `disclosure` event `{seq, client, precision, ts_ms}` uses `seq` to mean "the receipt that covers this disclosure", so it is no longer unique per event. Web/AI: please don't use `seq` as a unique key for disclosure events.

## Q3. Ledger and events retention
Current: `ledger.log` and `events.jsonl` are append-only and have no size cap. Leases cut ledger growth from about 1 receipt/s to at most 2/min per leaving flow. Startup verification costs about 18 µs per receipt on QEMU (measured: 1,126 receipts in 0.02 s, emulated). Proposal for a later card: sealed ledger segments, where only the active segment is verified at startup and sealed segments are verified offline with `ttctl verify`, plus a retention window. The retention window would also be a privacy feature, because the ledger itself contains disclosed positions. `events.jsonl` rotation belongs with `tt_httpd`.

## Q4. Reviewer plan file
The handoff points to `telltale/reviews/T-CORE-1-plan.md`, but that file does not exist on any branch or worktree (checked Dec 4, ~22:10 AEDT), so I worked from `telltale/tasks/REVIEW_CHECKLIST.md`.

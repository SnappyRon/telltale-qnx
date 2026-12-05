# ADR-0013: Proof summary (D2 line, D5 field)

- **Status:** Accepted.
  - D2: `proof since_seq= refused= cloud_disclosures= verified=` on `/dev/location-ctl`.
  - D5: `state.proof {since_seq, since_ts_ms, refused, cloud_disclosures, verified}`.
- **Code facts:**
  - `verified` is `ledger.writable` (`locd.c:391`). It is 1 if the boot-time verification passed and no append has failed since, not a verification at read time.
  - `since_ts_ms` has no QNX source.
  - `refused` counts **all** refusals (unknown uids, SOS dormant), not cloud attempts (`locd.c` `log_refusal`).
  - After `reset_demo`, the last mode receipt in the ledger is still `unfollow` (no `sharing` receipt is written). On restart, `tt_ledger_scan` therefore sets `has_unfollow` with the old `since_seq`, and subsequent exact cloud receipts sit in a signed log whose last mode entry says `unfollow`. An auditor reading the log would infer a privacy violation.
- **Deputy: DISSENT (semantics).**
  - Define `verified` as "the chain verified from genesis to head at `<ts>`". Compute it on demand, at the time the proof line is read, through `locd`, which holds the key. Cache it per head-MAC so it stays cheap.
  - Add `since_ts_ms` to the D2 line, taken from the receipt `locd` already wrote.
  - Rename `refused` to `refused_cloud`, or count cloud only, to match the card's sentence.
  - Fix `reset_demo` (ADR-0011).

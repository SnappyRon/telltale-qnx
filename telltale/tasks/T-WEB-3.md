# T-WEB-3: "Proof it's off" card + SOS end-to-end timing (UI for audit G0-01 / G0-02)

**Owner:** `tt-web-backup-impl-agy` (account 5). **Branch:** `tt/web`. Start after T-WEB-2 (`7773aa1`); the T-WEB-2 review runs in parallel and its fixes come first.
**Why:** the auditor's #1 improvement. Judges should *see* the guarantee: "Since you turned on Unfollow: 312 attempts refused, 0 locations sent to the cloud, signed log verified ✓". Core is producing the real data in T-CORE-3 (D1–D3).

## Captain contract decision (binding, additive)
- **D5.** `GET /api/state` gains the optional field
  `"proof": {"since_seq": 41, "since_ts_ms": 0, "refused": 312, "cloud_disclosures": 0, "verified": true}`.
  - It is present only while the mode is `unfollow`.
  - On QNX, `tt_httpd` fills it from the `proof` line of `/dev/location-ctl` (D2).
  - The mock simulates it consistently with its own refusal counts.
- **D3 (already decided).** The `crash` SSE event may carry the optional `e2e_latency_us` (crash → the SOS app has coordinates), next to `latency_us`.

## Scope
1. **Proof card.** While in `unfollow`, show a prominent, calm card:
   - "Since Unfollow (time)": refused attempts, cloud disclosures (0 is shown in green), and a "signed log verified" check that links to the receipts panel.
   - If `verified` is false, or the tamper demo ran, the card turns red: "log altered at entry #N".
   - Restrained tone, no fear language (ARCHITECTURE §6).
2. **SOS timing.**
   - The SOS panel shows two rows: "guardian release" (`latency_us`) and "SOS app has coordinates" (`e2e_latency_us`, when present).
   - Labels: "(mock)" for mock data (D4), "(emulated)" for QNX data.
3. Mock support for D5 and D3, extending `npm run verify`. **Add checks; never remove existing ones.**
4. Regenerate the screenshots and update `HANDOFF.md`.

## Acceptance criteria
- [ ] W12: the proof card appears only in `unfollow`; its numbers match the API; the tamper path turns it red
- [ ] W13: both SOS timings render with the correct mock/emulated labels; missing `e2e_latency_us` is handled gracefully
- [ ] W14: `npm ci && build && verify` pass with 0 console errors; no new dependencies; all existing checks intact
- [ ] W15: no trademarks or PII; honest wording; the card never claims more than the data shows (e.g. "0 sent to the cloud", never "no one can track you")

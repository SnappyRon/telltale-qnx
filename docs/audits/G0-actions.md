# G0 actions (Captain's routing of `AUDIT-G0-baseline.md`)

**Verdict:** PASS WITH ACTIONS.
**Scorecard:** Tech 7 · Design 5 · Impact 7 · Innovation & AI 5 · QNX bonus 7.
The Captain spot-checked G0-02, G0-03, G0-04 and G0-05 against the code: all confirmed. On G0-04, `INADDR_ANY` inside the guest is required for QEMU port forwarding, and the Mac-side forward is bound to 127.0.0.1. So the fix is the request checks and in-car confirmation, not the bind address.

| ID | Action | Owner | When | Gate |
|---|---|---|---|---|
| C-F1/F2 | Already fixed on `tt/core` (Part A APPROVED, `8ddca2b`). Re-measure in M2 | Core (primary) | M2 | G1 |
| **G0-04** | `POST /api/control`: require `Content-Type: application/json` + a custom header (e.g. `X-Telltale-Driver: 1`) + same-origin `Origin`/`Host` check; reject otherwise (403, logged). **Re-enabling sharing (`unfollow_off`) needs in-car confirmation.** Document why `INADDR_ANY` is required (QEMU forward). | Core (primary, `tt_httpd`) | Before the Part B formal handoff | **G1 entry condition** |
| **G0-03** | Mock: no constant presented as measured. Label `latency_us`/downtime as mock values, or replay real numbers from `M2_RESULTS.md`. `/api/history` carries `"synthetic":true` (R6) and the UI labels it "synthetic week". **The video is recorded only against QNX.** | Web (`tt-web-impl-agy`) | After ~07:30 (account 1) | G2 |
| **G0-01** | Sign mode changes and (coalesced) refusals into the ledger, keeping the same line format (`client` = `driver`/`guardian`). Add a "since Unfollow" proof card: N refusals, 0 disclosures to cloud, chain verified. Truncation detection is already done (F5 `ledger.count`). | Core | T-CORE-3 (after M2) | G2 |
| **G0-02** | Measure what matters: crash → **SOS client has coordinates** (not just the flag flip). The SOS client blocks on `locd` (e.g. a blocking read or a reply-on-release), so the release wakes it at FIFO 35. Report both the flag-flip and end-to-end µs (emulated). | Core | T-CORE-3 | G2 |
| **G0-05** | AI detective grounded in QNX: C detectors emit facts with receipt numbers; Claude explains them; a checker verifies every number in the explanation against the facts, with a rules fallback. | AI (phase 7) | Dec 9–10; needs the Operator's API key | G3 |
| Minors (8) | HMAC wording, lease copy, dispatch-thread I/O, tamper demo should edit data rather than the MAC, "Kernel Refusal" wording, Linux-equivalent parts, unbounded refusal events, stale README/legacy dirs | Core/Web/Captain | Polish, Dec 11 | G4 |

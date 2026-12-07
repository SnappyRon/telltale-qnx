# ADR-0014: Synthetic history generated inside `tt_httpd` (R6)

- **Status:** Accepted (R6: "a synthetic week, generated deterministically on QNX from the route data plus the real recent cloud accesses").
- **Code facts:**
  - The overnight pattern is the literal `{11,12,12,12}` (`tt_httpd.c:823`), placed at fixed times.
  - The only real input is the last 32 ledger rows.
  - The browser flags `>= 10` (`historyAnalysis.ts:48`).
- **Consequences:**
  - The "AI discovery" storyboard beat detects a pattern the HTTP server wrote.
  - No record has a receipt seq, so the planned AI checker ("verify every number against receipts") has nothing to verify against.
- **Deputy: DISSENT.**
  - Make the synthetic week an **input**, not an output. At first boot, or on `reset_demo`, a `history_sim` drives the real `cloud` client through `locd` in **accelerated time**: ignition-off segments of the route, with polls at night-time timestamps supplied by the sim clock. The signed ledger then contains real `cloud|exact` receipts while `ignition=0`.
  - Simpler variant: seed a separate, clearly labelled `history.ledger` signed by `locd` at first boot.
  - The detector (ADR-0015) then cites real seqs. The label "synthetic week (simulated)" stays.
  - **Cost:** about 0.5–1 day.

## G1 update (Dec 5 evening)
- **Captain:** C7 accepted. T-AI-1 step 1 (`5b9d056`, WIP) adds a replay route: `tt_replay`, running as **uid 220**, sends a `TT_REPLAY_SUB_TICK` naming a past time; its next read is receipted as `cloud|exact|syn@<t>:<live fix>`, with no lease, no disclosure event and no counters.
- **Deputy: DISSENT (D-AI-01 in `G1-DEPUTY-VERDICT.md`).**
  - This gives the adversary uid a capability to hide live disclosures, choose signed timestamps, and grow the ledger without bound.
  - **Alternative:** `locd` seeds the history itself, on `ttctl history-seed` accepted only from root or uid 205 in a demo build, signing route coordinates (not the live fix). The cloud uid gains nothing.

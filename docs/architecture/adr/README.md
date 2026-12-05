# Architecture Decision Records

**Format:** Context · Decision · Alternatives · Consequences · Status · **Deputy position** (Concur / Concur with note / **DISSENT**).

Reconstructed on Dec 5, 2026 by the Deputy from task cards, reviews and code. The Captain remains the decision-maker. Under `docs/ops/DEPUTY.md`, any decision the Captain keeps against a dissent gets its reason recorded here.

| ADR | Title | Status | Deputy |
|---|---|---|---|
| 0001 | Product: Telltale on QNX 8.0 in QEMU, web dashboard served by QNX | Accepted | Concur with note |
| 0002 | Location guardian as a resource manager with kernel-verified identity | Accepted | Concur |
| 0003 | Revocation by generation counter; discreet does not revoke | Accepted | Concur |
| 0004 | Crash release via a fixed-priority pulse channel at 40 + ClockCycles | Accepted | Concur |
| 0005 | SOS reply-blocked delivery (`_RESMGR_NOREPLY` + `MsgReply` from the crash thread) | Accepted (T-CORE-3) | Concur |
| 0006 | Signed hash-chained ledger: HMAC, leases, D1 kinds, coalesced refusals | Accepted | Concur with note |
| 0007 | Event pipeline = append-only `events.jsonl` tailed by `tt_httpd` | Accepted | **DISSENT** |
| 0008 | Supervisor = fork/exec `tt_super` that also brokers privileged actions | Accepted | **DISSENT (partial)** |
| 0009 | `tt_httpd`: hand-written single-threaded C HTTP/SSE server, uid 200 | Accepted | Concur with note |
| 0010 | The mock is the behavioural reference for §4 | Accepted | **DISSENT** |
| 0011 | Control-plane protection (G0-04): headers + Origin + browser 2-s hold | Accepted | **DISSENT** |
| 0012 | Device interfaces: NDJSON resmgrs; OBD block via the `telltale_obd` channel through `tt_super` | Accepted | **DISSENT** |
| 0013 | Proof summary (D2/D5) | Accepted | **DISSENT (semantics)** |
| 0014 | Synthetic history generated in `tt_httpd` (R6) | Accepted | **DISSENT** |
| 0015 | AI detective architecture | **Proposed by the Deputy** | — |
| 0016 | Runtime `procmgr_ability` instead of a compiled `secpol` | Accepted | Concur with note |

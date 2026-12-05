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
| 0007 | Event pipeline = append-only `events.jsonl` tailed by `tt_httpd` | Accepted (`evtd` = C6 stretch) | **DISSENT** (+ G1-04 rotation loss) |
| 0008 | Supervisor = fork/exec `tt_super` that also brokers privileged actions | C5 accepted, phased (G1-02, after T-AI-1) | Dissent stands until C5-lite lands |
| 0009 | `tt_httpd`: hand-written single-threaded C HTTP/SSE server, uid 200 | Accepted | Concur with note |
| 0010 | The mock is the behavioural reference for §4 | **Revised** (C3 accepted: schemas are the contract) | Partly resolved: no QNX fixtures yet |
| 0011 | Control-plane protection (G0-04): headers + Origin + browser 2-s hold | **Superseded by 0017** (C1 accepted) | Dissent resolved |
| 0012 | Device interfaces: NDJSON resmgrs; OBD block via the `telltale_obd` channel through `tt_super` | **Revised** (C4 accepted: direct `/dev/obd`; channel retired) | Item 1 resolved; item 2 (BLE detection in the sim) still open |
| 0013 | Proof summary (D2/D5) | Accepted | **DISSENT (semantics)** |
| 0014 | Synthetic history generated in `tt_httpd` (R6) | C7 accepted; T-AI-1 WIP replaces it | **New DISSENT** on the replay route (D-AI-01) |
| 0015 | AI detective architecture | **Accepted** (Captain, F07); T-AI-1 in progress | See G1 notes in the file |
| 0016 | Runtime `procmgr_ability` instead of a compiled `secpol` | Accepted | Concur with note |
| 0017 | Privacy loosening held in `locd` until in-car uid 205 confirms (C1/C2/D6) | Accepted, implemented | Concur |
| 0018 | SOS client parks on `locd`'s FIFO-40 crash channel | Accepted, implemented | Concur |
| 0019 | Dashboard as a single self-contained `index.html` (W22) | Accepted | Concur with note (also keep-alive) |
| 0020 | Target-lock discipline for shared QNX targets | Accepted | Concur with note (make it mechanical) |

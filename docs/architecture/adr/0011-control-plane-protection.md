# ADR-0011: Control-plane protection (G0-04)

- **Status:** Accepted (`G0-actions.md`; T-WEB-2: "the existing 2-second hold pattern is fine").
- **Decision:**
  - `POST /api/control` requires `Content-Type: application/json`, `X-Telltale-Driver: 1` and a same-origin `Origin`/`Host`.
  - Re-enabling sharing (`unfollow_off`) is gated by a 2-s hold **in the browser**.
- **Status in code:**
  - The mock enforces the header checks.
  - **`tt_httpd` does not** (B-1 BLOCKER open, `tt_httpd.c:951-1010`).
  - On QNX there is no in-car confirmation at all.
- **Consequences:**
  - The header checks defeat browser CSRF. They do not authenticate: any process that can reach :9090 can send the header.
  - The "in-car" confirmation is a UI gesture, enforced nowhere QNX can see.
  - `reset_demo` reaches `sharing` with no confirmation at all (D0-F03).
- **Deputy: DISSENT.** The product's legal hook (CA SB 1394: "only a driver in the car can re-enable") is exactly the claim a QNX system can *enforce*, and today it only *promises* it, which is the thing the pitch criticizes OEMs for.
  - **Alternative (about 0.5 day, Core):**
    1. `locd` treats every loosening (`unfollow_off`, unfollow → discreet) as **pending**. It writes a signed `driver|mode-request|sharing` receipt and arms a 15 s window.
    2. The loosening commits only when a write arrives on `/dev/location-confirm` from a **kernel-verified in-car uid**: a `hmi_button` process (uid 205), standing for the physical steering-wheel button, driven in the demo from the QNX console (`ttctl press`), never from HTTP.
    3. The dashboard shows "Press the in-car button to confirm" with a countdown.
    4. `reset_demo` is routed through the same path, or allowed only from the console.
  - Narrative: "Re-enabling tracking cannot be done remotely — not even by the dashboard." Evidence: G0-04 correction text (the auditor proposed `ttctl confirm`); the product brief; SB 1394.

## G1 update
**Superseded by ADR-0017** (C1 accepted and implemented). The header, Origin and Host checks remain for POST. GET has no Host check (G1-01, merge condition M-1).

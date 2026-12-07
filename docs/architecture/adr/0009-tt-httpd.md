# ADR-0009: `tt_httpd`, a hand-written C HTTP/1.1 + SSE server (uid 200)

- **Status:** Accepted (Part B; oss.qnx.com was checked for a permissive library first).
- **Decision:**
  - A single-threaded `poll()` loop, 48 connections, 24 SSE clients.
  - Strict request parsing with bounded buffers; static files served from `/data/telltale/web`.
  - Mode changes are written to `/dev/location-ctl`; privileged actions go to `tt_super`.
- **Consequences:**
  - Parsing and traversal hardening held up under attack (B-r0-prelim).
  - However, blocking IPC (`call_super`, 7 s timeout, `tt_httpd.c:476`) and `wait_guardian_ready()` sleeps (`:938`) run **inside the event loop**, so one control action freezes every SSE stream (B-5).
  - `tt_httpd` re-implements policy (`cloud_prec`, `:554`) and parses three ad-hoc text formats.
- **Deputy, concur with note:**
  1. Put blocking IPC on a worker thread, or make control replies asynchronous.
  2. `tt_httpd` should **never derive policy**. Have `locd` publish per-client precision in `/dev/location-ctl`.
  3. Add `source:"qnx"` (D4) and `proof` (D5).
  4. Fix F6 against a schema (INTERFACES §5), not by eye.

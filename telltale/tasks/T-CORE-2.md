# T-CORE-2: QNX core, milestone 2 (review fixes, tt_httpd, obd_gw, ble_sim)

**Department:** Core · **Branch:** `tt/core` (rebase or merge `main` first; M1 and Web M1 are merged at `b55ca08`) · **Worktree:** `../QNX-hackathon-worktrees/core`
**Judging criteria served:** Technological implementation, Bonus (QNX-specific tech), Design (the dashboard runs live from QNX), Potential impact.

**Read first:**
- `telltale/ARCHITECTURE.md` (§3 processes, §4 API, §6 honest scope)
- `telltale/reviews/T-CORE-1-r1.md` (findings F1–F5)
- `telltale/web/QUESTIONS.md`, `telltale/qnx/QUESTIONS.md` (rulings below)
- `telltale/web/HANDOFF.md` and `telltale/web/mock/server.ts`: **the mock is the behavioural reference for §4**. Your `tt_httpd` must make the dashboard behave the same against real QNX.
- `docs/compliance/official-resources.md`: cite the official QNX 8.0 doc page in the HANDOFF for each non-trivial API.

## Captain rulings (binding; they are now part of the contract)
- **R1. `tamper_demo` response.** HTTP returns `{"ok":true,"verify":{"ok":false,"entries":N,"bad_entry":K}}` **and** emits an SSE `ledger_verify` event. It never touches the real ledger.
- **R2. `guardian_restart.mode_restored`.** This is the restored mode **string** (`"sharing"|"discreet"|"unfollow"`). The web already accepts it.
- **R3. Last-Event-ID.** Every SSE event carries `id: <n>`, a monotonic line number in `events.jsonl`. On reconnect with `Last-Event-ID`, replay the events after it (bounded: at most the last 500).
- **R4. `ble` entries.** Known items (`known:true`, `status:"known"`) appear alongside unknown ones (`status:"monitoring"|"flagged"`).
- **R5. Core Q1.** No count field; keep the ledger format. **Q2:** `seq` is not unique per disclosure event; this is accepted. **Q3:** no retention work in M2. `events.jsonl` gets a simple size cap in `tt_httpd`/`tt_super` (rotate to `events.1.jsonl` at 1 MB).
- **R6. `/api/history?hours=168`.** This is a synthetic week, generated deterministically on QNX from the route data plus the real recent `cloud` accesses, and labelled `"synthetic":true` in the response. It must produce the overnight-parked pattern the dashboard shows.

## Scope (in this order; commit after each part)

### Part A: M1 review fixes (do these first)
1. **F1 (MAJOR):** `stat()`/`ls -l /dev/location*` must work for root and uid 200 with no `EACCES` and no false `unknown-app` refusal events. Log `unknown-app` only on real `_IO_CONNECT_OPEN` read attempts.
2. **F2 (MAJOR):** in `release_sos()`, publish `sos_deadline` and sample `ClockCycles()` **immediately**, then persist the crash latch and emit the event. The measured latency must be pulse → in-memory SOS release, with no disk I/O inside it.
3. **F3:** `sharing → discreet` must downgrade an open cloud handle to `city` without a `revoked` refusal. Only `unfollow` bumps the generation.
4. **F4:** untrusted children (uids 210–280) get stdout/stderr on `/dev/null` (or their own capped log), never root's `super.log`.
5. **F5.2:** pin `crashd` and `locd`'s crash thread to one CPU (`ThreadCtl(_NTO_TCTL_RUNMASK)`) so `ClockCycles()` deltas follow the QNX SMP guidance. F5.1 (a persisted entry count, so truncation is detected) is **optional**; do it if it's small.

### Part B: `tt_httpd` (uid 200, :9090)
- **First, check** https://oss.qnx.com/ and https://github.com/qnx-ports for an already-ported, **MIT/BSD/Apache** minimal HTTP library. Record what you found in the HANDOFF. If nothing small fits, write a minimal HTTP/1.1 server in C. **No GPL.**
- Serve `/data/telltale/web/` (the built `telltale/web/dist`, copied by `deploy.sh`). Implement every §4 endpoint exactly, with SSE from `events.jsonl` (tail and stream).
- **Security (reviewer will attack these):**
  - bounded request size (headers ≤ 8 KB, body ≤ 4 KB);
  - reject path traversal (`..`, encoded, absolute);
  - GET/POST only;
  - `action` validated against the fixed §4 list;
  - **no `system()`/shell**;
  - a cap on concurrent SSE clients;
  - a slow or idle client cannot block the server (timeouts).
- **Privilege:** `tt_httpd` runs as uid 200 and never as root.
  - Mode changes go through `/dev/location-ctl` (uid 200 is already allowed).
  - Privileged demo actions (`crash`, `kill_guardian`, `cloud_noncompliant_on`, `obd_block/unblock`, `reset_demo`) go as **messages to a small control channel** (e.g. `name_attach("telltale_super")` in `tt_super`). The receiver checks the **kernel-verified** sender uid (`ConnectClientInfoExt`) is 200 before acting.
  - This is a judge-visible QNX feature, so document it.

### Part C: `obd_gw` + `obd_sim` (§3)
- `/dev/obd` resource manager, identity by kernel-verified uid.
- `scanner` (270) is known. The `dongle` (271) asks for `gps` every 10 s and is **logged and flagged**; it is blocked only after `obd_block` (driver confirm). `obd_unblock` reverses that.
- Emit `obd` events; `/api/state.obd` reflects the live status.

### Part D: `ble_sim` (§3)
- `/dev/ble` with synthetic sightings per trip: the driver phone and key fob (known), plus `unknown-1`, which rotates its address but keeps a stable payload signature and appears on most trips.
- Emit `ble` events. `/api/state.ble` follows R4. Use only the words "Bluetooth tracker tag", never a product name.

### Part E: deploy, tests, results
- `deploy.sh` also builds and copies `telltale/web/dist`.
- `tt_super` supervises all the new processes (uids and priorities per §3).
- `telltale/qnx/test/run_m2.sh` (on target): F1–F4 regressions, every §4 endpoint via `curl` if available on the image (otherwise a tiny C HTTP probe), the SSE stream, the security probes above, and the OBD and BLE flows.
- **Integration proof from the Mac:** with QEMU forwarding :9090, run the web acceptance script against the real QNX server (`telltale/web`, `npm run verify` pointed at `http://localhost:9090`, adding a URL knob if needed; keep that edit minimal and note it in the HANDOFF). Paste the real output.
- `telltale/qnx/test/M2_RESULTS.md`: real, unedited output.

## Acceptance criteria (the reviewer verifies each on QEMU)
- [ ] B1: F1–F4 fixed, with regression tests in `run_m2.sh`. The F2 latency is measured after the fix and labelled emulated.
- [ ] B2: every §4 endpoint and SSE type works from the real QNX server. R1–R6 are honoured.
- [ ] B3: the dashboard served by `tt_httpd` passes the web acceptance run against QNX with 0 console errors.
- [ ] B4: `tt_httpd` security probes pass (oversized request, traversal, bad method, bad action, slowloris, 20 SSE clients); it runs as uid 200 (`pidin` evidence).
- [ ] B5: privileged actions are accepted only from kernel-verified uid 200. An attempt from another uid is refused and logged.
- [ ] B6: OBD flow works (dongle flagged → driver blocks → refused, events), and so does BLE (unknown tag flagged across trips; known items quiet).
- [ ] B7: zero warnings; every QNX call is error-checked; no secrets, binaries or GPL; any third-party code is listed in `THIRD_PARTY_NOTICES.md`.
- [ ] B8: `M2_RESULTS.md` holds real output; the HANDOFF lists every QNX API used, with file:function and an official doc link (feeds README rule C6).

**Out of scope:** AI detective (`telltale/ai/`), UI redesign.

## Follow-ups added by the Captain (Dec 5)
- **Part A APPROVED** by `tt-core-indep-rev-agy` (`telltale/reviews/T-CORE-2-A-r1.md` on `tt/review`, `8ddca2b`).
  - F2 result: crash pulse → SOS release went from ~600–900 µs to **30–49 µs** warm (emulated, A/B only). Record both numbers, labelled, in `M2_RESULTS.md`.
- Fix in Part E (owner: `tt-core-impl-agy`):
  - **A-m1:** `exec_child()` redirects stderr before the `procmgr_ability`/`tt_set_identity` error logs, so those errors are lost (`tt_super.c:110-131`). Log first, or redirect after.
  - **A-m2 (moved to T-CORE-3, owner `tt-core-backup-impl-agy`):** `tt_ledger_open()` leaks `ledger->fd` on `ledger.count` errors, and `ttctl verify` ignores `ledger.count` (`ledger.c:114-126`, `ttctl.c:64-82`).
- **Part B:** an early (preliminary) security review by `tt-core-httpd-rev-agy` will land as `telltale/reviews/T-CORE-2-B-r0-prelim.md`. Fix its findings before the formal Part B handoff.
- **G0-04 (Principal Auditor, MAJOR; G1 entry condition)**, owner `tt-core-impl-agy`, in Part B before the formal handoff:
  - `POST /api/control` requires `Content-Type: application/json`, the header `X-Telltale-Driver: 1`, and a same-origin `Origin`/`Host` check; anything else gets 403 and a log line.
  - `unfollow_off` (re-enabling sharing) needs in-car confirmation.
  - Document why `INADDR_ANY` is needed (QEMU port forward).
  - The Web department adds the header in the dashboard client.
  - See `docs/audits/G0-actions.md`.
- **CD-r1 (`telltale/reviews/T-CORE-2-CD-r1.md` on `tt/review`, `1f85a22`): CHANGES REQUESTED.**
  - **CD-MAJOR, owner `tt-core-impl-agy` (`tt_super.c`, Part B):** `set_obd_blocked()` sends to the name `telltale_obd`, which nothing attaches. The failure is swallowed and `/api/control obd_block` still returns ok.
    - **UPDATE:** the channel side is already fixed by the backup builder: `obd_gw` now attaches `telltale_obd` and checks the sender's kernel uid (`tt/httpd` `a25f5ec`). **Do NOT switch `tt_super` to `/dev/obd` writes**; keep the existing IPC.
    - Primary still owes: propagate any IPC failure as `{"ok":false,"error":...}` (no swallowed errors).
    - Add an end-to-end test: `obd_block` via the API, then the dongle is really refused.
  - **CD minors, owner `tt-core-backup-impl-agy`:**
    1. `obd_gw` restart fails open. Persist the block state to the currently unused `TT_OBD_BLOCK_FILE` and reload it before `resmgr_attach` (fail-closed, like `locd`).
    2. BLE/OBD in-memory history resets on restart: add an honesty note to `DEVICES.md`, or persist it.
    3. Tests grep a stale `super.log`: fix them. **Status:** 1 done (`61fc5f8`); 2 done (DEVICES.md notes); 3 open; the results re-run is open (account 4 exhausted).
  - **Part E (primary):** `deploy.sh` must include `tt_httpd`.
- **B-r0-prelim** (`tt/review` `4af8c22`, `tt-core-httpd-rev-kilo`). Owner `tt-core-impl-agy`; fix these before the formal Part B handoff:
  - **B-1 BLOCKER** (= G0-04): cross-site control requests are accepted.
  - **B-2 MAJOR:** `unfollow_off` has no in-car confirmation.
  - Minors:
    - B-3: JSON escaping;
    - B-4: SSE idle deadline;
    - B-5: control actions stall the event loop;
    - B-6: `"action"` must not be required to be the first key;
    - B-7: `INADDR_ANY` rationale note;
    - B-8: A-m1.
  - The parsing, traversal and limit attacks held up well.
- **CD-r2** (`tt/review` `93ce7da`, `tt-core-httpd-rev-kilo`): all CD-r1 findings were verified FIXED on target. **New F6 MAJOR**, owner `tt-core-impl-agy` (`tt_httpd.c:601`, `:622`):
  - `handle_get_state()` parses `key=value` lines, but `/dev/obd` and `/dev/ble` emit one **JSON object per line** (the agreed interface, `DEVICES.md`).
  - So `/api/state.obd`/`.ble` are always empty.
  - Fix: embed each validated JSON line directly (bounded length; reject a line that is not a single `{...}` object, or contains control characters).
  - Add an API-level test: `obd`/`ble` arrays are populated.
- **T-CORE-3 APPROVED** (`tt/review` `ccb9f37`). Minors:
  - F1 (`deploy.sh` doesn't ship `run_core3.sh`): primary, Part E.
  - F2 (HANDOFF doc citations for `MsgReply`/`_RESMGR_NOREPLY`/unblock) and F3 (e2e anchor wording: the stamp is at pulse receipt in `locd`): backup implementer.
- **Deputy D0 (`docs/architecture/CAPTAIN-DECISIONS-D0.md`): binding G1 entry conditions** for the primary. These replace the earlier routing where they conflict:
  - (1) `tt_httpd` emits OBD/BLE JSON (F6), the G0-04 checks, the `source`/`proof` fields, and `deploy.sh` ships `tt_httpd`;
  - (2) C1/C2/F03: any loosening is held *pending* in `locd` until confirmed from the QNX console by in-car uid 205; `reset_demo` goes through `locd` with a signed receipt;
  - (3) **C4 reverses the earlier note:** `tt_httpd` writes `block 271`/`unblock 271` straight to `/dev/obd`, the `telltale_obd` channel is retired, and errors are propagated;
  - (4) B-5: no event-loop block over 100 ms on control actions;
  - (5) contract schema skeleton.
  - **T-CORE-3-r1 F3 is WITHDRAWN** (the e2e stamp is in `crashd`; the current wording is correct).
- **G1 integration review r1** (`tt/review` `96a3302`): **CHANGES REQUESTED**. All G1 conditions 1–5 are met; B-1..B-8 and F6 are all resolved. Owner: `tt-qnx-principal-claude`, after the SOS study.
  - **N1 (MAJOR):** a POST without `Origin` is accepted (`tt_httpd.c:1490`).
    - **Captain ruling:** REQUIRE a matching `Origin` on every `POST /api/control` (browsers always send it on POST, so the dashboard is unaffected).
    - The mock must match (Web, T-WEB-4).
    - Update the test harnesses to send `Origin`.
  - **N2 (MAJOR):** 13 of 22 parallel SSE clients connected and 0 of 13 received a live event (measured through QEMU port forwarding on target C).
    - First separate the causes: re-run the SSE burst **from inside QNX** (the loopback C probe in `tt/review:telltale/reviews/harness/`, e.g. `tt_sse22.c`), with no QEMU NAT in the path.
    - If `tt_httpd` itself fails: fix the capacity and event fan-out.
    - If only the forwarded path fails: document it as a QEMU user-mode networking limit (see M2_RESULTS root cause 1), and keep the cap.
- **AUDIT-G1-M2: PASS WITH ACTIONS** (no blockers). Owner `tt-qnx-principal-claude`. **Captain:** M2 merges to main after G1-01 + G1-03; G1-02/G1-04 are tracked.
  - **G1-01 (MAJOR, security). Captain-verified, and it also affects POST:** the Origin check compares against the request's own Host, so DNS rebinding (Host = Origin = evil.example) passes; GET requests have no check at all.
    - Fix: a fixed **Host allowlist on EVERY request** (`localhost:<port>`, `127.0.0.1:<port>`, plus an optional configured name); Origin on POST must be in the same allowlist (mirrors the mock's bound allowlist, `4b81a11`).
    - 403 + log otherwise.
    - Add tests.
  - **G1-03 (MAJOR, evidence):** re-run `run_sos_load`, `run_c1` and `run_m2` on the **committed merge commit**, on target C or B (guard rule), paste the output, and add the QEMU caveat to the headline claim wording.
    - The suites that "exit with FAIL" must be green, or explained.
  - **G1-04 (MAJOR):** BLE events are lost after `events.jsonl` rotation (`ble_sim` uid 280 can't reopen the 0640 root:200 file). Fix: rotate in place (truncate) or fix perms/ownership; verify on target.
  - **G1-02 (MAJOR, real-time):** network-triggered work runs at FIFO 30 above locd (`ledger_verify`, `TT_SUP_CRASH` blocking up to 6.5 s). **C5-lite:** a second channel for web actions at the sender's priority, plus an "HTTP flood" row in the SOS study. After T-AI-1.
  - Minors (8): see `docs/audits/AUDIT-G1-M2.md`.

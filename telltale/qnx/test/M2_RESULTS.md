# G1 integration results (`tt/httpd` + `tt/core` 37bb02c), QNX target B (Dec 5)

## Setup

- **QNX binaries** for every run below: merge commit `af1546c`. `tools/qnx-docker.sh 'make -C telltale/qnx clean all'` ran 27 compile/link commands under `-Werror` with **0 warnings and 0 errors**.
- **Deploy:** `telltale/qnx/deploy.sh` ships `tt_httpd`, `web/dist` and every test script.
- **Target:** B, QEMU aarch64le TCG. ssh 2223; the QNX side's `:9090` is forwarded to the Mac's `127.0.0.1:9091`. Every run used the SAFE lock.
- **Web scripts** run on the Mac against the real `tt_httpd`, with `CONTRACT_URL` / `VERIFY_URL` set.
- **Timings are emulated** (QEMU TCG; A/B comparison only).

## Pass/fail

| Suite | Result | Evidence |
|---|---|---|
| Build (all 11 QNX programs + `tt_m2_probe`) | PASS (0 warnings) | above |
| M1 (`run_m1.sh` A1–A7) | **PASS** | chained run, below |
| M2 devices (`run_m2_devices.sh` 1–4) | **PASS** | chained run |
| CORE3 (`run_core3.sh` 1–5) | **PASS** | chained run |
| C1 (`run_c1.sh` 1–9) | **PASS** | chained run (`run_c1.sh` → `run_core3.sh` → M1 + M2 devices), exit 0 |
| M2 + G1 (`run_m2.sh`: B1, B2, C1+D6, C2, G0-04, C8, B4, B5, B6+C4) | **PASS** | exit 0, below |
| Contract (`CONTRACT_URL=… npm run contract`, real `tt_httpd`) | **PASS 16/16** | below. Also 16/16 against `http://localhost:9091` in an earlier run |
| Verify (`VERIFY_URL=… npm run verify`, real `tt_httpd`) | **FAIL (intermittent, transport)** | Every check it reaches passes: W4/W10, W7, W8, W12 (sharing + tamper), W2/W3, W7/W13. It then times out at a varying later step. Root cause below |

## Root causes

### Verify

1. **QEMU user-mode port forwarding resets connections during parallel bursts.**
   - From the Mac, a burst of 6 parallel GETs (state, ledger, verify, history, favicon, css) × 20 rounds to `127.0.0.1:9091` gave **7/120 resets** (curl exit 56).
   - **The same burst inside the guest** against `127.0.0.1:9090` gave **0/120**.
   - So the reset is in the emulator's host-side forwarding, not in `tt_httpd`'s request handling. Headers, `Connection: close` and the listen backlog (64) were all checked.
   - A lingering close (`shutdown(SHUT_WR)` plus drain) in `tt_httpd` was tried and measured: **12/120, no better**. It was reverted.
   - A browser loading the dashboard fires 5–6 requests at once, so a page load loses one with about 70% probability (7/10 loads). When the lost request is the module script, the page stays empty.
   - **Mitigation in the harness (committed, logged when used):** the initial page load is retried at most 3 times against an external target. Assertions are never retried.
   - **Real fix (not done):** a QEMU tap/bridged network for the demo machine, or a dashboard that retries failed fetches.
2. **The mock assumes frozen counters; a live QNX target does not.**
   - W12 compared the proof card with `/api/state` within ±2. With the noncompliant cloud being refused at about 4/s and a 1.5 s UI poll, one poll of lag is about 6.
   - Now a bracketed comparison: one API read, then the DOM read, then another API read. The DOM must lie in [min − 10, max], cloud disclosures must match exactly, and the page's poll count is recorded.
   - A probe showed the card following the API one poll behind, with 0 failed polls.
3. **The mock assumes `reset_demo` → sharing; QNX holds it (Captain's C2 decision).**
   - The verifier now does the in-car confirm (`ttctl confirm`) on the QNX console over ssh (`confirmIfHeld`). It never confirms through HTTP.
- **Still failing:** a later step (for example "Verify Chain" → `/api/ledger/verify`) can still lose its connection to cause 1. This needs either cause 1 fixed at the network level or bounded retries in the dashboard's fetch layer (Web).

## Chained run: C1 → CORE3 → M1 → M2 devices (`run_c1.sh`)
```text
### git af1546c; target B ssh 2223 http 9091; 2026-12-04T21:22:20Z
PASS 1: request seq=941 held; mode stays unfollow; signed driver|mode-request|sharing; held event
PASS 2: uids 0/200/220 refused with EACCES; 5 refusal events; 1 signed confirm-refused (bounded)
PASS 3: request seq=941 committed by uid 205; signed in-car|mode-confirm + driver|mode|sharing; committed event
PASS 4: sharing->unfollow and sharing->discreet applied at once, no hold; unfollow window starts at seq 952
PASS 5: request seq=953 expired after 15008 ms by kernel timer pulse; signed; mode stays unfollow
PASS 6: cancel (uid 200), supersede and tighten each end the hold with a signed mode-cancel
PASS 7: proof stable across held/cancelled/expired/voided requests and SIGKILL restarts
PASS 8: reset signed (driver|demo-reset) and held; commits only on uid 205; unsigned state write rejected
PASS 9
PASS 1: proof line accurate (since_seq=991, refused=11, cloud_disclosures=0, verified=1)
PASS 2: live ledger verified; 1-byte data-edit tamper detected at entry 989
PASS 3: 1,000 refusals coalesced into 2 signed ledger line(s)
10 blocked SOS unblock+disconnect cycles completed cleanly (SOS_WAITERS_MAX=8).
PASS 4: SOS blocks in REPLY, unblock/disconnect leaks 0 slots, survives slay locd
latency_us     (emulated): n=20 min=36 median=40.0 max=97
e2e_latency_us (emulated): n=20 min=331 median=427.0 max=780
PASS 5: 20 SOS wake-up trials recorded (emulated)
PASS A1
PASS A2
PASS A3
PASS A4
PASS A5
PASS A6
PASS A6 growth policy
M1 target checks complete.
PASS 1: metadata stat clean; obd_gw(0/FIFO), obd_sim(270,271/OTHER), ble_sim(280/OTHER) active
PASS 2: scanner known, dongle flagged, spoofed role & non-driver control refused
PASS 3: block/refuse/log/unblock flow verified
PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected
M2 Parts C+D device checks complete.
T-CORE-3 acceptance suite complete.
C1 acceptance suite complete.
### exit=0
```

## `run_m2.sh`
```text
### git af1546c; target B ssh 2223 http 9091; 2026-12-04T21:25:06Z
Telltale M2 + G1 on-target acceptance
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
===== B1: M1 review fixes (F1-F4, F5.2, A-m1) =====
F1 PASS: root & uid 200 ls -l /dev/location* clean (0 false refusals); uid 300 open refused.
F2 + D3 crash release latencies (QEMU emulated, A/B only):
{"type":"crash","latency_us":35,"ts_ms":1796419507141}
{"type":"crash","latency_us":35,"e2e_latency_us":321,"ts_ms":1796419507139}
f3 before: exact -33.868820,151.209290
f3 after: city -33.9,151.2
F3 PASS: held handle downgraded exact -> city with 0 revoked refusals.
F4 + A-m1 PASS: 0 non-root children (uids 200..280) hold super.log.
PASS B1
===== B2 + F6 + D4/D5 + R1-R6: HTTP/SSE endpoints & contract fields =====
D4/D5/F6 state verified (source=qnx, obd+ble populated, proof present in unfollow).
R1 tamper_demo: {"ok":true,"verify":{"ok":false,"entries":1099,"bad_entry":1095}}
R3 PASS: Last-Event-ID anchor=23573 replayed from id=23574.
PASS B2
===== C1 + D6 + C2: Pending loosening, uid 205 confirm, signed reset_demo =====
in-car confirm: switch to sharing (request seq=1103, 14934 ms left)
committed: mode=sharing
C1 + D6 PASS: loosening held pending, uids 200/220/300 refused confirm, uid 205 committed.
C2 PASS: reset_demo transitioned via locd with signed receipt.
===== B4 + G0-04 + C8: tt_httpd uid 200, security attacks, <100ms event loop =====
68587548   1 data/telltale/tt_httpd                                                                  200  10o
G0-04 / B-1 PASS: all 7 cross-origin / headerless / spoofed-Host POSTs rejected with 403.
nul -> HTTP/1.1 400 Bad Request
bogus -> HTTP/1.1 400 Bad Request
http09 -> HTTP/1.1 400 Bad Request
slowloris: 10/10 /api/state 200 OK (max 4 ms), 16/16 slow sockets reaped
C8 PASS: /api/state responded in 0.014457s (< 0.100s) during concurrent kill_guardian.
B4.6 PASS: 20/20 concurrent SSE clients received live event; 0 FDs leaked (10 -> 10).
PASS B4
===== B5: Privileged IPC strictly restricted to uid 200 =====
B5 PASS: 10 non-driver UIDs (30 privileged IPC calls) 100% refused and logged (30 refusal events).
===== B6 + C4: Direct /dev/obd block/unblock & /dev/ble R4 =====
B6 + C4 PASS: direct /dev/obd block/unblock enforced on uid 271 while scanner uid 270 unaffected.
M2 + G1 target checks complete.
### exit=0
```

## Contract (real tt_httpd at http://127.0.0.1:9091)
```text
### git af1546c; target B http 127.0.0.1:9091 (real tt_httpd); 2026-12-04T21:28:18Z

> telltale-web@0.1.0 contract
> PORT=9195 node scripts/validate-contract.ts

Loading schemas...
  ✓ state.schema.json
  ✓ disclosure.schema.json
  ✓ refusal.schema.json
  ✓ mode.schema.json
  ✓ mode_request.schema.json
  ✓ crash.schema.json
  ✓ guardian_restart.schema.json
  ✓ obd.schema.json
  ✓ ble.schema.json
  ✓ ledger_verify.schema.json
  ✓ ledger.schema.json
  ✓ ledger-verify.schema.json
  ✓ control-request.schema.json
  ✓ control-response.schema.json
  ✓ history.schema.json

Validating live server at http://127.0.0.1:9091 ...

Testing GET /api/state...
  ✓ Valid

Testing GET /api/ledger...
  ✓ Valid

Testing GET /api/ledger/verify...
  ✓ Valid

Testing GET /api/history...
  ✓ Valid

Testing POST /api/control...
  Testing action: unfollow_on...
    ✓ Valid response
  Testing action: unfollow_off...
    ✓ Valid response
  Testing action: cancel_request...
    ✓ Valid response
  Testing action: unfollow_discreet...
    ✓ Valid response
  Testing action: crash...
    ✓ Valid response
  Testing action: kill_guardian...
    ✓ Valid response
  Testing action: cloud_noncompliant_on...
    ✓ Valid response
  Testing action: obd_block...
    ✓ Valid response
  Testing action: obd_unblock...
    ✓ Valid response
  Testing action: tamper_demo...
    ✓ Valid response
  Testing action: reset_demo...
    ✓ Valid response

Testing SSE /api/events for 10s...
  Received 26 events
  SSE events: 26 passed, 0 failed

=== CONTRACT VALIDATION SUMMARY ===
  ✓ GET /api/state
  ✓ GET /api/ledger
  ✓ GET /api/ledger/verify
  ✓ GET /api/history
  ✓ POST /api/control (unfollow_on)
  ✓ POST /api/control (unfollow_off)
  ✓ POST /api/control (cancel_request)
  ✓ POST /api/control (unfollow_discreet)
  ✓ POST /api/control (crash)
  ✓ POST /api/control (kill_guardian)
  ✓ POST /api/control (cloud_noncompliant_on)
  ✓ POST /api/control (obd_block)
  ✓ POST /api/control (obd_unblock)
  ✓ POST /api/control (tamper_demo)
  ✓ POST /api/control (reset_demo)
  ✓ SSE /api/events

Total: 16 passed, 0 failed
### exit=0
```

## Verify (real tt_httpd at http://127.0.0.1:9091; last run)
```text
### git af1546c (+ verify-criteria live-target fixes, uncommitted; QNX binaries = af1546c); target B http 127.0.0.1:9091 (real tt_httpd); 2026-12-05T07:52:41Z

> telltale-web@0.1.0 verify
> node scripts/verify-criteria.ts

=== Verifying T-WEB-3 Acceptance Criteria (W1–W15) [http://127.0.0.1:9091] ===
[W4/W10] dist/ total raw: 79.69 KB, gzipped: 25.18 KB (limit: 500 KB)
[W7] Zero "measured" claims found in mock/ or src/.
[W12] Proof card and API "proof" absent in sharing mode.
[W8] /api/history returned synthetic=true
[W8] Detections panel synthetic label verified: "synthetic week (simulated)"
[W2/W3] Final mode pill: "MODE: UNFOLLOW (CUT OFF)"
[W2/W7/W13] SOS guardian latency label: "655 µs (emulated)"
[D3/W13] SOS e2e latency label: "2941 µs (emulated)"
[W2/W7] Guardian downtime label: "68 ms (emulated)"
[W2/W3] Ledger verify badge: "TAMPER DETECTED · ENTRY #1579"
[W12] Proof card tamper state verified: "log altered at entry #1579"
page.waitForFunction: Timeout 30000ms exceeded.
    at main (/Users/ronalbert/Personal Projects/QNX-hackathon-worktrees/httpd/telltale/web/scripts/verify-criteria.ts:365:16) {
  log: [],
  name: 'TimeoutError'
}
### exit=1
```

## Verify, earlier run (got as far as the W12 count comparison, before the bracketed check)
```text
### git af1546c (+ verify-criteria live-target fixes, uncommitted; QNX binaries = af1546c); target B http 127.0.0.1:9091 (real tt_httpd); 2026-12-04T21:32:23Z

> telltale-web@0.1.0 verify
> node scripts/verify-criteria.ts

=== Verifying T-WEB-3 Acceptance Criteria (W1–W15) [http://127.0.0.1:9091] ===
[W4/W10] dist/ total raw: 79.69 KB, gzipped: 25.18 KB (limit: 500 KB)
[W7] Zero "measured" claims found in mock/ or src/.
[W12] Proof card and API "proof" absent in sharing mode.
[W8] /api/history returned synthetic=true
[W8] Detections panel synthetic label verified: "synthetic week (simulated)"
[W2/W3] Final mode pill: "MODE: UNFOLLOW (CUT OFF)"
[W2/W7/W13] SOS guardian latency label: "70 µs (emulated)"
[D3/W13] SOS e2e latency label: "768 µs (emulated)"
[W2/W7] Guardian downtime label: "50 ms (emulated)"
[W2/W3] Ledger verify badge: "TAMPER DETECTED · ENTRY #1233"
[W12] Proof card tamper state verified: "log altered at entry #1233"
Error: W12 FAIL: ProofCard mismatch DOM(refused=41, cloud=0) vs API before={"since_seq":1227,"since_ts_ms":1796419944923,"refused":46,"cloud_disclosures":0,"verified":true} after={"since_seq":1227,"since_ts_ms":1796419944923,"refused":46,"cloud_disclosures":0,"verified":true}
    at main (file:///Users/ronalbert/Personal%20Projects/QNX-hackathon-worktrees/httpd/telltale/web/scripts/verify-criteria.ts:405:13)
    at process.processTicksAndRejections (node:internal/process/task_queues:103:5)
### exit=1
```

## Review r1 follow-up: N1 and N2 (Dec 5)

### N1: Origin required (Captain's ruling)

- **Change:** `tt_httpd.c:check_g0_04()` refuses a control POST that has no `Origin` with 403 (`missing-origin`).
- **Harnesses:**
  - `run_m2.sh` sends `Origin` on every POST it expects to succeed, and adds a check that a POST without `Origin` gets 403. That makes 8 rejected cases.
  - The web scripts already sent `Origin`.
- **Result on target B (same binaries):**
  - `run_m2.sh` → `G0-04 / B-1 + N1 PASS: all 8 cross-origin / headerless / Origin-less / spoofed-Host POSTs rejected with 403.`, exit 0.
  - `CONTRACT_URL=http://127.0.0.1:9091 npm run contract` → `Total: 16 passed, 0 failed`.

### N2: 22 parallel SSE clients, isolated

| Path | Connected | Got the live mode event | Failures |
|---|---|---|---|
| In-guest loopback, `run_sse_burst.sh 22`, 5 rounds | **22/22 every round** | **22/22 every round** | none |
| From the Mac through QEMU port forwarding, 3 rounds, 13 s gaps | 19, 20, 19 / 22 | **every connected client** | curl 7 (could not connect) and 56 (connection reset): transport |

- **Conclusion:** `tt_httpd` has no capacity or fan-out defect at 22 clients. The losses happen only on the forwarded path: the QEMU user-mode network limit already documented above (7/120 resets from the host vs 0/120 in the guest).
- **Pitfall found while measuring:** clients still connected from an earlier burst legitimately hit the 24-client SSE cap, and the server answered 503. My first harness version left all 22 curls alive (killing the `$!` pids had no effect on target B), which produced a 22 / 2 / 22 alternation. The harness now kills by argv and checks none are left.
  - The reviewer's 13/22 is consistent with the forwarded-path losses, possibly plus leftover clients. Re-running on target C with a clean start would confirm it.

```text
### in-guest (loopback 127.0.0.1:9090, no QEMU NAT); a2caadf+N1; 2026-12-05T08:24:50Z
in-guest SSE burst: N=22 connected(200)=22 received_live_mode_event=22 statuses:      22 200;
in-guest SSE burst: N=22 connected(200)=2 received_live_mode_event=2 statuses:       2 200;     20 503;
in-guest SSE burst: N=22 connected(200)=22 received_live_mode_event=22 statuses:      22 200;
### host via QEMU NAT (127.0.0.1:9091), 13 s idle gaps
host NAT round 1: N=22 connected(200)=19 received_live_mode_event=19 statuses:   19 200;   1 none:curl: (56) Recv failure: Connection rese;   2 none:curl: (7) Failed to connect to 127.0.0.1;
host NAT round 2: N=22 connected(200)=20 received_live_mode_event=20 statuses:   20 200;   2 none:curl: (7) Failed to connect to 127.0.0.1;
host NAT round 3: N=22 connected(200)=19 received_live_mode_event=19 statuses:   19 200;   3 none:curl: (7) Failed to connect to 127.0.0.1;
### in-guest (loopback 127.0.0.1:9090, no QEMU NAT), argv-based client cleanup; a2caadf+N1; 2026-12-05T08:27:02Z
in-guest SSE burst: N=22 connected(200)=22 received_live_mode_event=22 statuses:      22 200;
in-guest SSE burst: N=22 connected(200)=22 received_live_mode_event=22 statuses:      22 200;
in-guest SSE burst: N=22 connected(200)=22 received_live_mode_event=22 statuses:      22 200;
in-guest SSE burst: N=22 connected(200)=22 received_live_mode_event=22 statuses:      22 200;
in-guest SSE burst: N=22 connected(200)=22 received_live_mode_event=22 statuses:      22 200;
```

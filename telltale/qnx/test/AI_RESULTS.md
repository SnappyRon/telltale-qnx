# T-AI-1 results: "QNX referees the AI" (QNX target B, Dec 5)

- **Commit:** `tt/httpd` `3872f41`, clean tree.
- **Build** (`make -C telltale/qnx clean all`, `-Wall -Wextra -Werror`): exit=0 diag=0 cmds=29 git=3872f41, **0 diagnostics**.
- **Target:** QNX target B, guarded: `target-b.env` sourced by its absolute main-repo path, ports 2223/9091 asserted, SAFE lock held.
- **Timings are emulated** (QEMU TCG). They are for comparison only.

## Acceptance (T-AI-1 card plus the Captain's G1 decisions)

| # | Criterion | Evidence (output below) | Result |
|---|---|---|---|
| A1 | The synthetic week is real signed receipts through `locd`, labelled synthetic. `/api/history` and F1 derive from the ledger. **D-AI-01:** only the console (root) can seed it; uid 200 and uid 220 are refused | run_ai A1 | PASS |
| A2 | Facts are counts only, with a valid receipt range. **F1 matches an independent awk recount of the ledger.** No coordinates. **D-AI-02:** `evidence` field on every fact | run_ai A2 | PASS |
| A3 | The referee accepts a correct insight (QNX renders the numbers). It rejects a wrong number, an unknown fact id, a receipt outside the fact, a receipt beyond the chain, coordinates, and an insight that cites no fact. **D-AI-03:** a writer's `source=rules` is rejected. Rejections are logged | run_ai A3 | PASS |
| A4 | The rules fallback (R1–R3) states the same facts, labelled "Rule-based summary". F2/F3 say they rest on simulator counters. Every insight carries `verified: numbers-and-receipts` | run_ai A4 | PASS |
| A5 | Privacy and access: no coordinates in facts or insights; a POST without Origin → 403; uid 220 refused on all three `/dev/detect*` paths | run_ai A5 | PASS |
| A5 | Regressions on the same binaries | below | **all exit 0** |
| D7 | Contract: `/api/facts`, `/api/insights` and both POST outcomes validated against the real `tt_httpd` | contract | Total: 20 passed, 0 failed |
| G1-C6 | OBD unblock held for the uid-205 confirm; a reset cancels a held unblock without loosening | run_m2 B6 + G1-C6 | PASS |
| G1-C5 | Keep-alive | measurement below | see below |

## Regressions on `3872f41`

| Suite | Exit |
|---|---|
| `deploy` | exit=0 |
| `run_ai` | exit=0 |
| `run_g1_actions` | exit=0 |
| `run_c1` | exit=0 |
| `run_m2` | exit=0 |
| `contract` | exit=0 |

## G1-C5: keep-alive through the QEMU forward

Measured on `b39acef`. Its `tt_httpd` binary is identical to `3872f41`'s; later commits changed `locd` and tests only.

- Before keep-alive (`M2_RESULTS.md`): 7 of 10 browser loads lost at least one request to a reset, and some left the page empty. The single-request burst lost 7/120 and 12/120.
- **Browser loads:** the dashboard rendered **10/10**. 3/10 loads lost one or two non-critical requests (`/api/history`, favicon), 4 of 143 requests in total.
- **Kept-alive clients** (6 parallel × 5 requests on one connection × 20 rounds): **14/600 failed (2.3%)**, with 466 of 480 possible connection reuses.
- **Clients opening a new connection per request** (6 parallel × 20 rounds): **22/120 failed**. Keep-alive cannot help this pattern, and the QEMU user-mode forwarder still resets connections under parallel connects. The same burst inside the guest loses 0/120 (`M2_RESULTS.md`, N2).
- **`/api/facts` with the cached chain verification** (D7 note): the first read took 58 ms; repeat reads took 15–16 ms while the ledger head was unchanged.

```text
### git b39acef clean; target B; 2026-12-05T09:39:05Z
=== connection reuse (one curl, two URLs) ===
* Connected to 127.0.0.1 (127.0.0.1) port 9091
< Connection: keep-alive
< Keep-Alive: timeout=5, max=100
* Connection #0 to host 127.0.0.1 left intact
* Re-using existing connection with host 127.0.0.1
< Connection: keep-alive
< Keep-Alive: timeout=5, max=100
* Connection #0 to host 127.0.0.1 left intact
=== burst A: 6 parallel single-request clients x 20 rounds (baseline before keep-alive: 7/120 and 12/120 failed) ===
burst A failed=22/120
=== burst B: 6 parallel clients x 5 requests each on ONE kept-alive connection x 20 rounds ===
burst B failed=14/600 requests; connection re-uses=466 (4 possible per client => 480 max)
=== 10 browser page loads ===
load 1: rendered=true failed=2 /api/history?hours=168 net::ERR_CONNECTION_RESET | /favicon.svg net::ERR_CONNECTION_RESET
load 4: rendered=true failed=1 /api/history?hours=168 net::ERR_CONNECTION_RESET
load 7: rendered=true failed=1 /api/history?hours=168 net::ERR_CONNECTION_RESET
SUMMARY http://127.0.0.1:9091: loads=10 rendered=10/10 loads_with_a_failed_request=3/10 failed_requests=4/143
=== /api/facts timing (D7 note: cached verification) ===
facts read 1: 0.058158s HTTP 200
facts read 2: 0.015308s HTTP 200
facts read 3: 0.016014s HTTP 200
scratch: /var/folders/zq/tjwm0c8j635_55k2d_q91fpm0000gn/T//tt-ka.aLDF
```

## run_ai.sh (complete output)
```text
### suite=run_ai branch tt/httpd git 3872f41 clean; target B (ssh 2223); 2026-12-05T09:48:55Z
Telltale T-AI-1 on-target acceptance (QNX referees the AI)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
547274788 data/telltale/tt_detect                                                                 290 RECEIVE       
547328019 data/telltale/tt_detect                                                                 290 REPLY         
===== A1. Synthetic week seeded by the guardian (real signed receipts, labelled) =====
seed refused for uid 200 and uid 220 (console/root only)
locd: seeded 105 synthetic cloud receipts (7 nights) on a console command
synthetic receipts in the ledger: 525 -> 630 (guardian|seed-synthetic marks each seeding)
4869|1796464136178|guardian|seed-synthetic|nights:7
4973|1796464136178|cloud|exact|syn@1796436000000:-33.868610,151.206100
4974|1796464136178|cloud|exact|syn@1796452200000:-33.868610,151.206100
{"ok":true,"entries":4975,"bad_entry":null}
/api/history: synthetic records=573 parked(overnight)=446 (all derived from ledger receipts)
PASS A1
===== A2. Facts: counts only, receipt range valid, recomputed independently =====
{"facts":[{"id":"F1","kind":"overnight_polling","client":"cloud","count":504,"nights":7,"window_start_h":0,"window_end_h":5,"first_ts_ms":1795872000000,"last_ts_ms":1796398320000,"seq_from":2624,"seq_to":4971,"synthetic":true,"chain_verified":true,"source":"ledger","evidence":"signed-receipts"},{"id":"F2","kind":"ble_following","tag":"unknown-1","trips":3,"days":1,"source":"ble","evidence":"simulator-counter"},{"id":"F3","kind":"obd_location_requests","device":"unknown-dongle","uid":271,"requests":1,"status":"blocked","source":"obd","evidence":"simulator-counter"}]}
tt_detect F1: count=504 nights=7 receipts #2624..#4971
independent : count=504 nights=7 receipts #2624..#4971
2624|cloud|exact|syn@1795872000000:...
4971|cloud|exact|syn@1796398320000:...
no coordinate pattern in /api/facts
evidence: F1=signed-receipts, F2/F3=simulator-counter
PASS A2
===== A3. Referee: correct insight accepted, wrong ones rejected =====
correct insight              HTTP 200 {"accepted":true,"insight":{"id":"I1","source":"ai","facts":"F1","text":"While you slept, the cloud read your car's location 504 times on 7 nights (first receipt #2624).","verified":"numbers-and-receipts","ts_ms":1796464137842}}
{"type":"insight","id":"I1","source":"ai","facts":"F1","text":"While you slept, the cloud read your car's location 504 times on 7 nights (first receipt #2624)."
wrong number                 HTTP 422 {"accepted":false,"reasons":["number '47' is not from a fact (use a placeholder)"]}
unknown fact id              HTTP 422 {"accepted":false,"reasons":["unknown fact id F9.count"]}
receipt outside the fact     HTTP 422 {"accepted":false,"reasons":["receipt #3 is not in a fact's range of the verified chain"]}
receipt beyond the chain     HTTP 422 {"accepted":false,"reasons":["receipt #5975 is not in a fact's range of the verified chain"]}
coordinates (privacy)        HTTP 422 {"accepted":false,"reasons":["number '33' is not from a fact (use a placeholder)","number '8688' is not from a fact (use a placeholder)","number '151' is not from a fact (use a placeholder)","number '2093' is not from a fact (use a placeholder)"]}
no fact cited                HTTP 422 {"accepted":false,"reasons":["insight cites no fact"]}
rejections logged as refusal events (client=ai): 7
rejections in detect.log: 21
{"accepted":false,"reasons":["source=rules is produced only by QNX; writers may submit source=ai"]}
PASS A3
===== A4. Rules fallback (no AI needed) =====
{"id":"R1","source":"rules","facts":"F1","text":"Rule-based summary: this car's location went to the cloud service under 504 signed receipts on 7 different nights between midnight and 5 am (receipts #2624 to #4971).","verified":"numbers-and-receipts","ts_ms":1796464137490}
{"id":"R2","source":"rules","facts":"F2","text":"Rule-based summary (from the simulated Bluetooth scanner's counter, not a signed receipt): an unknown tag (unknown-1) was seen on 3 trips over 1 days.","verified":"numbers-and-receipts","ts_ms":1796464137490}
{"id":"R3","source":"rules","facts":"F3","text":"Rule-based summary (from the simulated OBD gateway's counter, not a signed receipt): an unknown device (uid 271) made 1 location requests; status: blocked.","verified":"numbers-and-receipts","ts_ms":1796464137490}
PASS A4
===== A5. Privacy and access control =====
no coordinate pattern in /api/insights
POST /api/insights without Origin: HTTP 403
uid 220 refused on /dev/detect, /dev/detect-insights, /dev/detect-verify
PASS A5
T-AI-1 acceptance suite complete.
### exit=0
```

## Regression summary lines
```text
### suite=run_g1_actions branch tt/httpd git 3872f41 clean; target B (ssh 2223); 2026-12-05T09:48:59Z
PASS G1-01
PASS G1-04
G1 actions checks complete.
### exit=0

### suite=run_c1 branch tt/httpd git 3872f41 clean; target B (ssh 2223); 2026-12-05T09:49:02Z
PASS 1: request seq=4978 held; mode stays unfollow; signed driver|mode-request|sharing; held event
PASS 2: uids 0/200/220 refused with EACCES; 5 refusal events; 1 signed confirm-refused (bounded)
PASS 3: request seq=4978 committed by uid 205; signed in-car|mode-confirm + driver|mode|sharing; committed event
PASS 4: sharing->unfollow and sharing->discreet applied at once, no hold; unfollow window starts at seq 4989
PASS 5: request seq=4990 expired after 15014 ms by kernel timer pulse; signed; mode stays unfollow
PASS 6: cancel (uid 200), supersede and tighten each end the hold with a signed mode-cancel
PASS 7: proof stable across held/cancelled/expired/voided requests and SIGKILL restarts
PASS 8: reset signed (driver|demo-reset) and held; commits only on uid 205; unsigned state write rejected
PASS 9
PASS 1: proof line accurate (since_seq=5025, refused=10, cloud_disclosures=0, verified=1)
PASS 2: live ledger verified; 1-byte data-edit tamper detected at entry 5019
PASS 3: 1,000 refusals coalesced into 2 signed ledger line(s)
10 blocked SOS unblock+disconnect cycles completed cleanly (SOS_WAITERS_MAX=8).
PASS 4: SOS blocks in REPLY, unblock/disconnect leaks 0 slots, survives slay locd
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
normalized: dongle was blocked by an earlier run; unblocked via locd + in-car confirm
PASS 2: scanner known, dongle flagged, spoofed role & non-driver control refused
PASS 3: block/refuse/log/unblock flow verified
PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected
M2 Parts C+D device checks complete.
T-CORE-3 acceptance suite complete.
C1 acceptance suite complete.
### exit=0

### suite=run_m2 branch tt/httpd git 3872f41 clean; target B (ssh 2223); 2026-12-05T09:51:48Z
F1 PASS: root & uid 200 ls -l /dev/location* clean (0 false refusals); uid 300 open refused.
F3 PASS: held handle downgraded exact -> city with 0 revoked refusals.
F4 + A-m1 PASS: 0 non-root children (uids 200..280) hold super.log.
PASS B1
R3 PASS: Last-Event-ID anchor=4997 replayed from id=4998.
PASS B2
C1 + D6 PASS: loosening held pending, uids 200/220/300 refused confirm, uid 205 committed.
C2 PASS: reset_demo transitioned via locd with signed receipt.
G0-04 / B-1 + N1 PASS: all 8 cross-origin / headerless / Origin-less / spoofed-Host POSTs rejected with 403.
C8 PASS: /api/state responded in 0.019560s (< 0.100s) during concurrent kill_guardian.
B4.6 PASS: 20/20 concurrent SSE clients received live event; 0 FDs leaked (10 -> 10).
PASS B4
B5 PASS: 10 non-driver UIDs (30 privileged IPC calls) 100% refused and logged (30 refusal events).
B6 + C4 + G1-C6 PASS: block is immediate; unblock held until the uid-205 confirm; scanner uid 270 unaffected.
M2 + G1 target checks complete.
### exit=0

### suite=contract branch tt/httpd git 3872f41 clean; target B (ssh 2223); 2026-12-05T09:52:03Z
Total: 20 passed, 0 failed
### exit=0

```

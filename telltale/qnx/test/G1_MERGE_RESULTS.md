# G1 merge candidate: evidence on the exact commit (`tt/g1-merge` `942e95f`)

- **Branch:** `tt/g1-merge` = `938706d` + G1-01 (the `check_g0_04` Host check reused on every request) + G1-04 (in-place event-log rotation) + test fixes. **No T-AI-1 WIP.**
- **Build** (Docker `qsc-linux`, `make -C telltale/qnx clean all`, `-Wall -Wextra -Werror`): `exit=0`, 27 compile/link commands, **0 diagnostics**.
- **Target:** QNX target B (QEMU aarch64le TCG).
  - Guard rule: `target-b.env` sourced by its absolute main-repo path, `QNX_SSH_PORT=2223` and `QNX_TELEMETRY_PORT=9091` asserted, SAFE lock held.
  - Every suite header below shows `git 942e95f clean`.
- **Pre-deploy:** no stray processes from other builds (`stray tt_detect left: 0`, `tt_detect running after deploy: 0`).

| Suite | Exit | Result |
|---|---|---|
| `deploy.sh` | 0 | deployed |
| `run_g1_actions.sh` (G1-01, G1-04) | **0** | foreign or rebinding Host → 403 on GET/static/SSE/POST; BLE events keep flowing after rotation (same inode) |
| `run_c1.sh` (C1 1–9 → CORE3 1–5 → M1 A1–A7 → M2 devices 1–4) | **0** | PASS |
| `run_m2.sh` (B1, B2, C1+D6, C2, G0-04 + N1, C8, B4, B5, B6 + C4) | **0** | PASS |
| `run_sos_load.sh 20` (at FIFO 39) | **0** | 4 conditions × 20 crashes (below) |
| `CONTRACT_URL=http://127.0.0.1:9091 npm run contract` (real `tt_httpd`) | **0** | Total: 16 passed, 0 failed |

## SOS under load on this commit

Emulated: QEMU TCG, 2 vCPU, not hardware, A/B comparison only. Values in µs, as min / median / p95 / max.

| Condition | release `latency_us` | SOS `e2e_latency_us` |
|---|---|---|
| idle | 32 / 37.5 / 48 / 48
32 / 37.5 / 48 / 48 | 120 / 142.0 / 186 / 188
120 / 142.0 / 186 / 188 |
| loaded: 1 × FIFO-34 hog + load at 10 | 38 / 44.0 / 50 / 112
38 / 44.0 / 50 / 112 | 324 / 40779.0 / 41626 / 43616
324 / 40779.0 / 41626 / 43616 |
| saturated: 2 × FIFO-34 hogs, bursts | 42 / 48.0 / 60 / 64
42 / 48.0 / 60 / 64 | 378 / 4766.0 / 43343 / 45730
378 / 4766.0 / 43343 / 45730 |
| above SOS: 2 × FIFO-37 hogs | 40 / 45.5 / 55 / 57
40 / 45.5 / 55 / 57 | 876652 / 1049988.5 / 1113076 / 1125456
876652 / 1049988.5 / 1113076 / 1125456 |

## Real output (headers, results and summary lines; full logs on request)
```text
### guard OK: target B ssh 2223 http 9091; git 942e95f (clean); 2026-12-05T09:12:57Z
stray tt_detect left: 0
tt_detect running after deploy: 0

### suite=deploy branch tt/g1-merge git 942e95f clean; target B (ssh 2223, http 9091); 2026-12-05T09:12:58Z
### exit=0

### suite=run_g1_actions branch tt/g1-merge git 942e95f clean; target B (ssh 2223, http 9091); 2026-12-05T09:13:05Z
GET /api/state, Host 127.0.0.1:9090 (allowed)              HTTP 200
GET /api/state, Host evil.example:9090 (rebinding)         HTTP 403
GET / (static), Host evil.example:9090                     HTTP 403
GET /api/ledger, Host 127.0.0.2:9090 (not a loopback name) HTTP 403
GET /api/events (SSE), Host evil.example:9090              HTTP 403
GET /api/state, no Host header                             HTTP 403
POST rebinding: Host = Origin = evil.example:9090          HTTP 403
POST Origin http://localhost:9999 (not this Host)          HTTP 403
POST Origin http://127.0.0.1:9090 (allowed)                HTTP 200
POST Host+Origin = forwarded localhost:9091 (allowed)      HTTP 200
PASS G1-01
before: inode=142 size=242487 bytes
after:  inode=142 size=0 bytes; events.1.jsonl=1104851 bytes
first ble event after rotation (written by ble_sim, uid 280, on its original fd):
PASS G1-04
G1 actions checks complete.
### exit=0

### suite=run_c1 branch tt/g1-merge git 942e95f clean; target B (ssh 2223, http 9091); 2026-12-05T09:13:09Z
PASS 1: request seq=3819 held; mode stays unfollow; signed driver|mode-request|sharing; held event
PASS 2: uids 0/200/220 refused with EACCES; 5 refusal events; 1 signed confirm-refused (bounded)
PASS 3: request seq=3819 committed by uid 205; signed in-car|mode-confirm + driver|mode|sharing; committed event
PASS 4: sharing->unfollow and sharing->discreet applied at once, no hold; unfollow window starts at seq 3830
PASS 5: request seq=3831 expired after 15010 ms by kernel timer pulse; signed; mode stays unfollow
PASS 6: cancel (uid 200), supersede and tighten each end the hold with a signed mode-cancel
PASS 7: proof stable across held/cancelled/expired/voided requests and SIGKILL restarts
PASS 8: reset signed (driver|demo-reset) and held; commits only on uid 205; unsigned state write rejected
PASS 9
PASS 1: proof line accurate (since_seq=3865, refused=10, cloud_disclosures=0, verified=1)
PASS 2: live ledger verified; 1-byte data-edit tamper detected at entry 3860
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
PASS 2: scanner known, dongle flagged, spoofed role & non-driver control refused
PASS 3: block/refuse/log/unblock flow verified
PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected
M2 Parts C+D device checks complete.
T-CORE-3 acceptance suite complete.
C1 acceptance suite complete.
### exit=0

### suite=run_m2 branch tt/g1-merge git 942e95f clean; target B (ssh 2223, http 9091); 2026-12-05T09:15:53Z
F1 PASS: root & uid 200 ls -l /dev/location* clean (0 false refusals); uid 300 open refused.
F3 PASS: held handle downgraded exact -> city with 0 revoked refusals.
F4 + A-m1 PASS: 0 non-root children (uids 200..280) hold super.log.
PASS B1
R3 PASS: Last-Event-ID anchor=4570 replayed from id=4571.
PASS B2
C1 + D6 PASS: loosening held pending, uids 200/220/300 refused confirm, uid 205 committed.
C2 PASS: reset_demo transitioned via locd with signed receipt.
G0-04 / B-1 + N1 PASS: all 8 cross-origin / headerless / Origin-less / spoofed-Host POSTs rejected with 403.
C8 PASS: /api/state responded in 0.019799s (< 0.100s) during concurrent kill_guardian.
B4.6 PASS: 20/20 concurrent SSE clients received live event; 0 FDs leaked (10 -> 10).
PASS B4
B5 PASS: 10 non-driver UIDs (30 privileged IPC calls) 100% refused and logged (30 refusal events).
B6 + C4 PASS: direct /dev/obd block/unblock enforced on uid 271 while scanner uid 270 unaffected.
M2 + G1 target checks complete.
### exit=0

### suite=run_sos_load branch tt/g1-merge git 942e95f clean; target B (ssh 2223, http 9091); 2026-12-05T09:16:08Z
idle                   latency_us     n=20 min=32 median=37.5 p95=48 max=48
idle                   e2e_latency_us n=20 min=120 median=142.0 p95=186 max=188
loaded_hog34x1         latency_us     n=20 min=38 median=44.0 p95=50 max=112
loaded_hog34x1         e2e_latency_us n=20 min=324 median=40779.0 p95=41626 max=43616
saturated_hog34x2      latency_us     n=20 min=42 median=48.0 p95=60 max=64
saturated_hog34x2      e2e_latency_us n=20 min=378 median=4766.0 p95=43343 max=45730
burst_hog37x2          latency_us     n=20 min=40 median=45.5 p95=55 max=57
burst_hog37x2          e2e_latency_us n=20 min=876652 median=1049988.5 p95=1113076 max=1125456
idle                   latency_us     n=20 min=32 median=37.5 p95=48 max=48
idle                   e2e_latency_us n=20 min=120 median=142.0 p95=186 max=188
loaded_hog34x1         latency_us     n=20 min=38 median=44.0 p95=50 max=112
loaded_hog34x1         e2e_latency_us n=20 min=324 median=40779.0 p95=41626 max=43616
saturated_hog34x2      latency_us     n=20 min=42 median=48.0 p95=60 max=64
saturated_hog34x2      e2e_latency_us n=20 min=378 median=4766.0 p95=43343 max=45730
burst_hog37x2          latency_us     n=20 min=40 median=45.5 p95=55 max=57
burst_hog37x2          e2e_latency_us n=20 min=876652 median=1049988.5 p95=1113076 max=1125456
SOS load study complete.
### exit=0

### suite=contract branch tt/g1-merge git 942e95f clean; target B (ssh 2223, http 9091); 2026-12-05T09:17:59Z
Total: 16 passed, 0 failed
### exit=0
```

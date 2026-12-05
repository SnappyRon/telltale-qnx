# T-AI-1 results after the G3a fixes: "QNX referees the AI" (QNX target B, clean ledger)

- **Commit:** `tt/httpd` `1922816`, clean tree.
- **Build** (`make -C telltale/qnx clean all`, `-Wall -Wextra -Werror -DTT_DEMO_BUILD`): exit=0 **0 diagnostics** cmds=29 git=1922816.
- **Target B, guarded:** `target-b.env` sourced by its absolute main-repo path, ports 2223/9091 asserted, SAFE lock held.
- **Clean ledger:** Telltale was stopped, and the previous ledger, events, state and runtime files were **moved** to `/data/telltale/archive-pre-g3a-<ts>/` on the target. Then a fresh `deploy.sh`, and `run_ai.sh` started immediately (`clean.log` below).
- **Timings are emulated** (QEMU TCG).

## G3a findings → evidence in this run

| Finding | Fix (`detect.c` unless noted) | Evidence (`run_ai.sh`, below) |
|---|---|---|
| **G3a-01** number words | Cardinals, ordinals, dozen, once, twice, half, percent and % are rejected at word boundaries | "forty-seven", "a dozen", "twice", "half" → **422** `number word '…' is not from a fact` |
| **G3a-02** wrong slot | Typed placeholders render their own unit (`{F1.count}` → "84 signed receipts", `{F1.nights}` → "7 nights", `{F3.uid}` → "uid 271", `{F1.seq_from}` → "receipt #N"). Citations accept only receipt fields. A unit after any rendered number is rejected | "{F1.seq_from} times on {F3.uid} nights", "{F3.uid} nights", "{F1.count} times", "[#{F1.count}]", "1977 times on 271 nights" → **422** each |
| **G3a-03** synthetic label | Every insight and verdict carries `synthetic` and `evidence`. R1 says "(synthetic demo week)" | The accepted insight has `"synthetic":true,"evidence":"signed-receipts"`; R1 is labelled and has `synthetic:true` |
| **G3a-04** F1 inflation | `locd` seeding is idempotent from the ledger (EEXIST after a `seed-synthetic` with no later `demo-reset`). F1 counts each `syn@` time once, with `count_synthetic`/`count_live` | F1 **84 / 7 nights** (one seeding = 7 × 12). The second seed → **EEXIST**, ledger unchanged. **demo-reset + re-seed → F1 still 84**. The independent awk recount (dedup) matches |
| **G3a-05** empty list | `OUT_CAP` 32 KiB, verdict 2 KiB; `tt_httpd` returns 500 on a read error | 16 long, quote-heavy insights → `GET /api/insights` 200 with ai=16, rules=3 |
| **G3a-06** accusations, label spoof | Deny-list (stalk\*, prove\*, proof\*, guarantee\*, illegal\*, police\*, always, never, criminal\*, "all trackers"). "Rule-based" only from QNX's own rules | Accusation → 422 (`prove`, `stalking`); "Rule-based summary:" in AI text → 422 |
| **G3a-07** provenance | `chain_head`, `receipts "#a-#b"` and `stale` on every insight | The accepted insight carries all three (`stale:false`) |
| **G3a-08** history on the poll thread | `/api/history` is built on the worker; the top-level `synthetic` is computed (D7 amendment) | history top level shown in A1; `run_m2` R6 checks the flag against the records |
| **G3a-09** verifier uid | The key-holding verifier child runs as **uid 291**; the parser runs as 290 | the `pidin` line in A0 lists `tt_detect` processes |
| **G3a-11** fresh deploy | `run_ai.sh` retries `seed-week` on EAGAIN for up to 30 s | "seed-week waited 1 s for the first GPS fix (EAGAIN before it)" |
| **G3a-12** unbounded rejection log | Coalesced: at most one refusal event and one log line per second, with a count | 18 rejections → **2** refusal events |
| G3a-10 SSE trust | Web (T-WEB-5): SSE `insight`/`fact` are refetch triggers only. Event text is capped; `GET /api/insights` is authoritative | not in this suite |

## Suites on `1922816` (one run, in this order, on the clean ledger)

| Suite | Exit |
|---|---|
| `clean` | exit=0 |
| `deploy` | exit=0 |
| `run_ai` | exit=0 |
| `run_g1_actions` | exit=0 |
| `run_c1` | exit=0 |
| `run_m2` | exit=0 |
| `contract` | exit=0 |

Contract against the real `tt_httpd`: Total: 20 passed, 0 failed.

## clean-ledger step and deploy
```text
### suite=clean-ledger branch tt/httpd git 1922816 clean; target B (ssh 2223); 2026-12-05T10:50:32Z
Telltale stopped.
archived to /data/telltale/archive-pre-g3a-1796467833: detect.log events.1.jsonl events.jsonl ledger.count ledger.log obd_blocked runtime state super.state
ledger files left: 0
### exit=0 (archive step)
proof_meta since_ts_ms=1796467835377
Telltale running in QNX (locd + tt_httpd :9090 ready).
### exit=0
```

## run_ai.sh (complete output)
```text
### suite=run_ai branch tt/httpd git 1922816 clean; target B (ssh 2223); 2026-12-05T10:50:35Z
Telltale T-AI-1 on-target acceptance (QNX referees the AI)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
669859875 data/telltale/tt_detect                                                                 290 RECEIVE       
669917205 data/telltale/tt_detect                                                                 291 REPLY         
===== A1. Synthetic week seeded by the guardian (real signed receipts, labelled) =====
seed refused for uid 200 and uid 220 (console/root only)
seed-week waited 1 s for the first GPS fix (EAGAIN before it)
locd: seeded 105 synthetic cloud receipts (7 nights) on a console command
synthetic receipts in the ledger: 0 -> 105
3|1796467837066|guardian|seed-synthetic|nights:7
seed-week: File exists
second seed-week in the same demo session: refused (EEXIST), ledger unchanged
107|1796467837066|cloud|exact|syn@1796436000000:-33.869040,151.208960
108|1796467837066|cloud|exact|syn@1796452200000:-33.869040,151.208960
{"ok":true,"entries":109,"bad_entry":null}
/api/history (built on the worker): synthetic-flag occurrences=106 parked(overnight)=84; top level: {"synthetic":true,"r
PASS A1
===== A2. Facts: counts only, receipt range valid, recomputed independently =====
{"facts":[{"id":"F1","kind":"overnight_polling","client":"cloud","count":84,"nights":7,"window_start_h":0,"window_end_h":5,"first_ts_ms":1795872000000,"last_ts_ms":1796398320000,"seq_from":4,"seq_to":105,"synthetic":true,"count_synthetic":84,"count_live":0,"chain_verified":true,"source":"ledger","evidence":"signed-receipts"},{"id":"F2","kind":"ble_following","tag":"unknown-1","trips":2,"days":1,"source":"ble","evidence":"simulator-counter"},{"id":"F3","kind":"obd_location_requests","device":"unknown-dongle","uid":271,"requests":1,"status":"flagged","source":"obd","evidence":"simulator-counter"}]}
tt_detect F1: count=84 nights=7 receipts #4..#105
independent : count=84 nights=7 receipts #4..#105
4|cloud|exact|syn@1795872000000:...
105|cloud|exact|syn@1796398320000:...
no coordinate pattern in /api/facts
evidence: F1=signed-receipts, F2/F3=simulator-counter
after demo-reset + re-seeding the same week: F1 count=84 nights=7 (was 84 / 7)
PASS A2
===== A3. Referee: correct insight accepted, wrong ones rejected =====
correct insight              HTTP 200 {"accepted":true,"insight":{"id":"I1","source":"ai","facts":"F1","text":"While you slept, the cloud received your car's location under 84 signed receipts on 7 nights (from receipt #4).","verified":"numbers-and-receipts","synthetic":true,"evidence":"signed-receipts","chain_head":219,"receipts":"#4-#105","stale":false,"ts_ms":1796467838593}}
{"type":"insight","id":"I1","source":"ai","facts":"F1","synthetic":true,"text":"While you slept, the cloud received your car's location under 84 signed receipts
wrong number                 HTTP 422 {"accepted":false,"reasons":["number '47' is not from a fact (use a placeholder)"]}
--- G3a-01: numbers written as words ---
number words: forty-seven    HTTP 422 {"accepted":false,"reasons":["number word 'forty' is not from a fact (use a placeholder)","number word 'seven' is not from a fact (use a placeholder)"]}
number words: a dozen        HTTP 422 {"accepted":false,"reasons":["number word 'dozen' is not from a fact (use a placeholder)"]}
number words: twice          HTTP 422 {"accepted":false,"reasons":["number word 'twice' is not from a fact (use a placeholder)"]}
number words: half           HTTP 422 {"accepted":false,"reasons":["number word 'half' is not from a fact (use a placeholder)"]}
--- G3a-02: verified values in the wrong slot ---
wrong slot: seq as count     HTTP 422 {"accepted":false,"reasons":["unit 'times' after a rendered value (placeholders include their unit)","unit 'nights' after a rendered value (placeholders include their unit)"]}
wrong slot: uid as nights    HTTP 422 {"accepted":false,"reasons":["unit 'nights' after a rendered value (placeholders include their unit)"]}
wrong slot: count + unit     HTTP 422 {"accepted":false,"reasons":["unit 'times' after a rendered value (placeholders include their unit)"]}
wrong slot: count as receipt HTTP 422 {"accepted":false,"reasons":["F1.count is not a receipt field"]}
wrong slot: literal 1977/271 HTTP 422 {"accepted":false,"reasons":["number '1977' is not from a fact (use a placeholder)","number '271' is not from a fact (use a placeholder)"]}
--- G3a-06: interpretations and label spoofing ---
accusation                   HTTP 422 {"accepted":false,"reasons":["interpretation not allowed: 'prove'","interpretation not allowed: 'stalking'"]}
rules prefix in ai text      HTTP 422 {"accepted":false,"reasons":["interpretation not allowed: only QNX writes 'Rule-based' text"]}
unknown fact id              HTTP 422 {"accepted":false,"reasons":["unknown fact id F9.count"]}
receipt outside the fact     HTTP 422 {"accepted":false,"reasons":["receipt #3 is not in a fact's range of the verified chain"]}
receipt beyond the chain     HTTP 422 {"accepted":false,"reasons":["receipt #1219 is not in a fact's range of the verified chain"]}
coordinates (privacy)        HTTP 422 {"accepted":false,"reasons":["number '33' is not from a fact (use a placeholder)","number '8688' is not from a fact (use a placeholder)","number '151' is not from a fact (use a placeholder)","number '2093' is not from a fact (use a placeholder)"]}
no fact cited                HTTP 422 {"accepted":false,"reasons":["insight cites no fact"]}
G3a-12: 18 rejections above produced 2 coalesced refusal event(s) (at most 1/s, with a count):
{"type":"refusal","client":"ai","reason":"insight-rejected","count":1,"ts_ms":1796467838793}
{"type":"refusal","client":"ai","reason":"insight-rejected","count":13,"ts_ms":1796467839831}
{"accepted":false,"reasons":["source=rules is produced only by QNX; writers may submit source=ai"]}
PASS A3
===== A4. Rules fallback (no AI needed) =====
{"id":"R1","source":"rules","facts":"F1","text":"Rule-based summary (synthetic demo week): this car's location went to the cloud service under 84 signed receipts on 7 nights between midnight and 5 am (receipts #4 to #105).","verified":"numbers-and-receipts","synthetic":true,"evidence":"signed-receipts","chain_head":219,"receipts":"#4-#105","stale":false,"ts_ms":1796467838451}
{"id":"R2","source":"rules","facts":"F2","text":"Rule-based summary (from the simulated Bluetooth scanner's counter, not a signed receipt): an unknown tag (unknown-1) was seen on 2 trips over 1 day.","verified":"numbers-and-receipts","synthetic":false,"evidence":"simulator-counter","chain_head":219,"receipts":"","stale":false,"ts_ms":1796467838451}
{"id":"R3","source":"rules","facts":"F3","text":"Rule-based summary (from the simulated OBD gateway's counter, not a signed receipt): an unknown device (uid 271) made 1 location request; status: flagged.","verified":"numbers-and-receipts","synthetic":false,"evidence":"simulator-counter","chain_head":219,"receipts":"","stale":false,"ts_ms":1796467838451}
PASS A4
===== A5. Privacy and access control =====
no coordinate pattern in /api/insights
POST /api/insights without Origin: HTTP 403
uid 220 refused on /dev/detect, /dev/detect-insights, /dev/detect-verify
PASS A5
===== A6. G3a-05: long insights never blank the list =====
16 long, quote-heavy insights accepted=16; GET /api/insights HTTP 200: ai=16 rules=3 (9956 bytes)
PASS A6
T-AI-1 acceptance suite complete.
### exit=0
```

## Regression summary lines
```text
### suite=run_g1_actions branch tt/httpd git 1922816 clean; target B (ssh 2223); 2026-12-05T10:50:42Z
PASS G1-01
PASS G1-04
G1 actions checks complete.
### exit=0

### suite=run_c1 branch tt/httpd git 1922816 clean; target B (ssh 2223); 2026-12-05T10:50:47Z
PASS 1: request seq=222 held; mode stays unfollow; signed driver|mode-request|sharing; held event
PASS 2: uids 0/200/220 refused with EACCES; 5 refusal events; 1 signed confirm-refused (bounded)
PASS 3: request seq=222 committed by uid 205; signed in-car|mode-confirm + driver|mode|sharing; committed event
PASS 4: sharing->unfollow and sharing->discreet applied at once, no hold; unfollow window starts at seq 233
PASS 5: request seq=234 expired after 15004 ms by kernel timer pulse; signed; mode stays unfollow
PASS 6: cancel (uid 200), supersede and tighten each end the hold with a signed mode-cancel
PASS 7: proof stable across held/cancelled/expired/voided requests and SIGKILL restarts
PASS 8: reset signed (driver|demo-reset) and held; commits only on uid 205; unsigned state write rejected
PASS 9
PASS 1: proof line accurate (since_seq=268, refused=10, cloud_disclosures=0, verified=1)
PASS 2: live ledger verified; 1-byte data-edit tamper detected at entry 263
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

### suite=run_m2 branch tt/httpd git 1922816 clean; target B (ssh 2223); 2026-12-05T10:53:30Z
F1 PASS: root & uid 200 ls -l /dev/location* clean (0 false refusals); uid 300 open refused.
F3 PASS: held handle downgraded exact -> city with 0 revoked refusals.
F4 + A-m1 PASS: 0 non-root children (uids 200..280) hold super.log.
PASS B1
R3 PASS: Last-Event-ID anchor=1558 replayed from id=1559.
PASS B2
C1 + D6 PASS: loosening held pending, uids 200/220/300 refused confirm, uid 205 committed.
C2 PASS: reset_demo transitioned via locd with signed receipt.
G0-04 / B-1 + N1 PASS: all 8 cross-origin / headerless / Origin-less / spoofed-Host POSTs rejected with 403.
C8 PASS: /api/state responded in 0.018471s (< 0.100s) during concurrent kill_guardian.
B4.6 PASS: 20/20 concurrent SSE clients received live event; 0 FDs leaked (10 -> 10).
PASS B4
B5 PASS: 10 non-driver UIDs (30 privileged IPC calls) 100% refused and logged (30 refusal events).
B6 + C4 + G1-C6 PASS: block is immediate; unblock held until the uid-205 confirm; scanner uid 270 unaffected.
M2 + G1 target checks complete.
### exit=0

### suite=contract branch tt/httpd git 1922816 clean; target B (ssh 2223); 2026-12-05T10:53:45Z
Total: 20 passed, 0 failed
### exit=0

```

## Earlier measurement kept for reference

G1-C5 keep-alive through the QEMU forward was measured on `b39acef` (see git history of this file). Browser loads rendered 10/10, and kept-alive clients lost 14/600 requests; this run does not repeat it.

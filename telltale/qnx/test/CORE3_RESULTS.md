# T-CORE-3 Results (Dec 5, 2026, ~05:57 AEDT, `tt-core-backup-impl-agy` on `tt/httpd`)

Real, unedited output of the clean QNX SDP 8.0 build and `sh /data/telltale/run_core3.sh` (including M1 and M2 device regressions) on QNX 8.0 aarch64le in QEMU Target B (`qnx-cockpit-b`, TCG emulated).

## 20-Trial SOS Wake-Up Latency Summary (emulated, QEMU aarch64le TCG, A/B only)

- `latency_us` (crashd pulse timestamp → `locd` in-memory SOS release, **emulated (QEMU, A/B only)**): `n=20`, **min = 36 µs**, **median = 40.5 µs**, **max = 50 µs**
- `e2e_latency_us` (crashd pulse timestamp → `tt_client sos` FIFO-35 wake-up holding coordinates via `MsgReply`, **emulated (QEMU, A/B only)**): `n=20`, **min = 361 µs**, **median = 511.5 µs**, **max = 624 µs**

## Clean Build (`tools/qnx-docker.sh 'make -C telltale/qnx clean all'`)

```
make: Entering directory '/Users/ronalbert/Personal Projects/QNX-hackathon-worktrees/httpd/telltale/qnx'
rm -rf build
mkdir -p build
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/locd.c -o build/locd.o
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/common.c -o build/common.o
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/ipc.c -o build/ipc.o
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/events.c -o build/events.o
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/ledger.c -o build/ledger.o
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -I../../qnx_core/include -std=gnu17 -O2 -Wall -Wextra -Werror -c ../../qnx_core/src/sha256.c -o build/sha256.o
qcc -Vgcc_ntoaarch64le build/locd.o build/common.o build/ipc.o build/events.o build/ledger.o build/sha256.o  -o build/locd
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/gnss_sim.c -o build/gnss_sim.o
qcc -Vgcc_ntoaarch64le build/gnss_sim.o build/common.o build/ipc.o  -o build/gnss_sim
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/clients.c -o build/clients.o
qcc -Vgcc_ntoaarch64le build/clients.o build/common.o  -o build/tt_client
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/crashd.c -o build/crashd.o
qcc -Vgcc_ntoaarch64le build/crashd.o build/common.o build/ipc.o  -o build/crashd
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/tt_super.c -o build/tt_super.o
qcc -Vgcc_ntoaarch64le build/tt_super.o build/common.o build/ipc.o build/events.o build/ledger.o build/sha256.o  -o build/tt_super
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/ttctl.c -o build/ttctl.o
qcc -Vgcc_ntoaarch64le build/ttctl.o build/common.o build/ipc.o build/ledger.o build/sha256.o  -o build/ttctl
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/tt_httpd.c -o build/tt_httpd.o
qcc -Vgcc_ntoaarch64le build/tt_httpd.o build/common.o build/ipc.o -lsocket -o build/tt_httpd
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/obd_gw.c -o build/obd_gw.o
qcc -Vgcc_ntoaarch64le build/obd_gw.o build/common.o build/ipc.o build/events.o  -o build/obd_gw
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/obd_sim.c -o build/obd_sim.o
qcc -Vgcc_ntoaarch64le build/obd_sim.o build/common.o  -o build/obd_sim
qcc -Vgcc_ntoaarch64le -D_QNX_SOURCE -Iinclude -std=gnu17 -O2 -Wall -Wextra -Werror -MMD -MP -c src/ble_sim.c -o build/ble_sim.o
qcc -Vgcc_ntoaarch64le build/ble_sim.o build/common.o build/events.o  -o build/ble_sim
make: Leaving directory '/Users/ronalbert/Personal Projects/QNX-hackathon-worktrees/httpd/telltale/qnx'
```

## Official QNX 8.0 Documentation Citations (G0-02)

| File & Function | QNX 8.0 API | Official QNX 8.0 Doc Reference |
|---|---|---|
| `src/locd.c` `read_location()`, `wake_sos_waiters()` | `_RESMGR_NOREPLY`, `MsgReply()` | Resource manager delayed reply (`_RESMGR_NOREPLY`) and direct reply via [MsgReply()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgreply.html) (QNX SDP 8.0 *Writing a Resource Manager*: *Returning `_RESMGR_NOREPLY`* / *Handling client unblocking*) |
| `src/locd.c` `unblock_device()`, `close_ocb_device()` | `iofunc_unblock_default()`, `MsgInfo()` (`_NTO_MI_UNBLOCK_REQ`), `MsgError()`, `iofunc_close_ocb_default()`, `_PULSE_CODE_DISCONNECT` | [iofunc_unblock_default()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_unblock_default.html), [MsgInfo()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msginfo.html), [MsgError()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgerror.html), [iofunc_close_ocb_default()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_close_ocb_default.html) |
| `src/locd.c` `init_pi_mutex()`, `on_sos_released_pulse()` | `pthread_mutexattr_setprotocol(PTHREAD_PRIO_INHERIT)`, `pulse_attach()`, `message_connect()`, `MsgSendPulse()` | [pthread_mutexattr_setprotocol()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/pthread_mutexattr_setprotocol.html), [pulse_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/pulse_attach.html) |
| `src/clients.c` `run_sos()`, `report_sos_e2e()` | `ThreadCtl(_NTO_TCTL_RUNMASK)`, `ClockCycles()`, `TimerTimeout()`, `MsgSend()` (`_IO_MSG`) | [ThreadCtl()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/t/threadctl.html), [ClockCycles()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clockcycles.html), [MsgSend()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgsend.html) |

## On-Target Test Output (`sh /data/telltale/run_core3.sh` on Target B)

```
Telltale T-CORE-3 on-target acceptance (G0-01 + G0-02)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
===== 1. G0-01: Signed mode receipts and proof line after unfollow + noncompliant retries =====
after unfollow: proof since_seq=301 refused=0 cloud_disclosures=0 verified=1
non-compliant cloud: 0/10 granted, 10/10 explicitly refused
after 10 retries: proof since_seq=301 refused=10 cloud_disclosures=0 verified=1
PASS 1: proof line accurate (since_seq=301, refused=10, cloud_disclosures=0, verified=1)
===== 2. G0-01: Live ledger verify + data-edit tamper detection (MAC untouched) =====
{"ok":true,"entries":304,"bad_entry":null}
Mutated data byte at offset 32022 (entry 294, '0' -> 'X'); MAC unchanged:
294|1796410398544|sos|exact|-33.870050,151.207900
294|1796410398544|sos|exact|-33.870050,151.20790X
{"ok":false,"entries":294,"bad_entry":294}
PASS 2: live ledger verified; 1-byte data-edit tamper detected at entry 294
===== 3. G0-01: Refusal coalescing bound (1,000 spammed refusals) =====
after 1,000 refusals: proof since_seq=306 refused=1000 cloud_disclosures=0 verified=1
1,000 refusals added 2 coalesced ledger line(s):
307|1796410498116|guardian|refused|cloud:1
309|1796410500512|guardian|refused|cloud:999
PASS 3: 1,000 refusals coalesced into 2 signed ledger line(s)
===== 4. G0-02: Blocking SOS MsgReply, unblock/disconnect cleanup, and slay locd survival =====
     pid tid name                                                                                   euid prio STATE         
50974747   1 data/telltale/tt_client                                                                 240  35f REPLY         
10 blocked SOS unblock+disconnect cycles completed cleanly (SOS_WAITERS_MAX=8).
{"type":"crash","latency_us":118,"ts_ms":1796410501428}
{"type":"crash","latency_us":118,"e2e_latency_us":704,"ts_ms":1796410501426}
slay -f -s KILL -m pid 50974737 (locd while SOS PID 50974747 is REPLY-blocked)
locd restarted (50974737 -> 56537121); SOS PID 50974747 survived and re-entered REPLY state.
{"type":"crash","latency_us":50,"ts_ms":1796410501740}
{"type":"crash","latency_us":50,"e2e_latency_us":390,"ts_ms":1796410501736}
PASS 4: SOS blocks in REPLY, unblock/disconnect leaks 0 slots, survives slay locd
===== 5. G0-02: 20-trial latency_us & e2e_latency_us (emulated QEMU, A/B only) =====
trial  1: latency_us=45 e2e_latency_us=534
trial  2: latency_us=40 e2e_latency_us=460
trial  3: latency_us=41 e2e_latency_us=449
trial  4: latency_us=38 e2e_latency_us=530
trial  5: latency_us=40 e2e_latency_us=624
trial  6: latency_us=42 e2e_latency_us=530
trial  7: latency_us=40 e2e_latency_us=450
trial  8: latency_us=42 e2e_latency_us=424
trial  9: latency_us=44 e2e_latency_us=454
trial 10: latency_us=41 e2e_latency_us=552
trial 11: latency_us=39 e2e_latency_us=515
trial 12: latency_us=42 e2e_latency_us=508
trial 13: latency_us=36 e2e_latency_us=419
trial 14: latency_us=40 e2e_latency_us=597
trial 15: latency_us=40 e2e_latency_us=420
trial 16: latency_us=39 e2e_latency_us=609
trial 17: latency_us=40 e2e_latency_us=361
trial 18: latency_us=42 e2e_latency_us=606
trial 19: latency_us=47 e2e_latency_us=418
trial 20: latency_us=50 e2e_latency_us=584
--- 20-trial summary (emulated, QEMU aarch64le TCG, A/B only) ---
latency_us     (emulated): n=20 min=36 median=40.5 max=50
e2e_latency_us (emulated): n=20 min=361 median=511.5 max=624
PASS 5: 20 SOS wake-up trials recorded (emulated)
===== 6. M1 and M2 device regressions =====
Telltale M1 on-target acceptance
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
===== A1 per-uid precision =====
mode=unfollow sos_released=0 fix=1 lat=-33.866390 lon=151.208170 kmh=42 trip=6 ignition=1
Supervised cloud resumed after sharing was enabled.
uid=210 exact -33.866640,151.209070 46km/h
uid=220 exact -33.866640,151.209070
uid=230 speed 46km/h
uid=240 refused errno=13 (Permission denied)
uid=300 refused errno=13 (Permission denied)
uid=220 city -33.9,151.2
uid=220 refused errno=13 (Permission denied)
PASS A1
===== A2 revoke a held handle and deny 50 retries =====
held before: uid=220 exact -33.866640,151.209070
held step 1: uid=220 refused errno=13 (Permission denied)
held step 2: uid=220 refused errno=13 (Permission denied)
non-compliant cloud: 0/50 granted, 50/50 explicitly refused
uid=210 exact -33.869620,151.208410 29km/h
PASS A2
===== A3 driver and root control and ledger access =====
mode: Permission denied
mode: Permission denied
uid=220 cat: /dev/location-ledger: Permission denied
uid=300 cat: /dev/location-ledger: Permission denied
Root and uid 200 both changed mode and read the ledger.
PASS A3
===== A4 authenticated crash pulse releases SOS =====
crash: Permission denied
uid=240 refused errno=13 (Permission denied)
uid=240 exact -33.869620,151.208410
uid=220 refused errno=13 (Permission denied)
Pulse to SOS release (QEMU emulated, A/B only)
{"type":"crash","latency_us":62,"ts_ms":1796410617166}
{"type":"crash","latency_us":62,"e2e_latency_us":404,"ts_ms":1796410617164}
PASS A4
===== A5 supervised restart, mode restored, SOS still released =====
slay -f -v -s KILL -m pid 56537121 (locd)
uid=220 refused errno=13 (Permission denied)
guardian pid 56537121 -> 73453604
mode=unfollow sos_released=1 fix=1 lat=-33.870050 lon=151.207900 kmh=38 trip=10 ignition=1
navigation served=0 refused=0
cloud served=0 refused=1
insurer served=0 refused=0
sos served=1 refused=0
proof since_seq=366 refused=3 cloud_disclosures=0 verified=1
uid=240 exact -33.870050,151.207900
{"type":"guardian_restart","pid":73453604,"downtime_ms":24,"mode_restored":"unfollow"}
PASS A5
===== A6 persisted ledger, verified prefix, one-byte tamper detection =====
All 371 pre-restart receipts match the post-restart prefix byte for byte.
{"ok":true,"entries":373,"bad_entry":null}
38 67 60
{"ok":false,"entries":0,"bad_entry":0}
PASS A6
===== A6 ledger growth policy: one signed receipt lease per flow =====
5 insurer reads in a row added 1 receipt(s); their disclosure events cite receipt seq: 373 
uid=220 city -33.9,151.2
uid=220 city -33.9,151.2
A precision change (unfollow -> discreet) wrote 1 fresh cloud city receipt(s) before disclosure:
375|1796410618119|cloud|city|-33.9,151.2
{"ok":true,"entries":377,"bad_entry":null}
Ledger grew by 34 receipts during this 52 s run.
PASS A6 growth policy
===== A7 target identities and scheduling (build captured separately) =====
locd: ready pid=73453604 mode=unfollow dispatch_base=25 FIFO
locd dispatch thread ran at 15f right after a FIFO 15 nav read (priority inheritance).
50954260   1 data/telltale/tt_super                                                                    0  30f
50974739   1 data/telltale/gnss_sim                                                                  250  20f
50974741   1 data/telltale/crashd                                                                    260  40f
50974743   1 data/telltale/tt_client                                                                 210  10o
50974745   1 data/telltale/tt_client                                                                 220  10o
50974746   1 data/telltale/tt_client                                                                 230  10o
50974747   1 data/telltale/tt_client                                                                 240  35f
73453604   1 data/telltale/locd                                                                        0  15f
73453604   2 data/telltale/locd                                                                        0  40f
-rw-------  1 root root    32 2026-12-04 18:03 /data/telltale/key
-rw-------  1 root root 40996 2026-12-04 18:56 /data/telltale/ledger.log
-rw-------  1 root root     9 2026-12-04 18:56 /data/telltale/state
M1 target checks complete.
Telltale M2 Part C/D on-target acceptance (/dev/obd + /dev/ble)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
===== 1. Metadata stat/ls -l (F1 parity) and process table =====
-r--r--r--  1 280  280  0 2026-12-04 18:56 /dev/ble
-rw-rw-rw-  1 root root 0 2026-12-04 18:56 /dev/obd
-r--r--r--  1 280  280  0 2026-12-04 18:56 /dev/ble
-rw-rw-rw-  1 root root 0 2026-12-04 18:56 /dev/obd
50974750   1 data/telltale/obd_gw                                                                      0  10f
50974751   1 data/telltale/obd_sim                                                                   270  10o
50974752   1 data/telltale/obd_sim                                                                   271  10o
50974754   1 data/telltale/ble_sim                                                                   280  10o
50974754   2 data/telltale/ble_sim                                                                   280  10o
PASS 1: metadata stat clean; obd_gw(0/FIFO), obd_sim(270,271/OTHER), ble_sim(280/OTHER) active
===== 2. Part C: OBD scanner known, dongle flagged, kernel identity enforced =====
{"device":"scanner","uid":270,"requests":5,"last_pid":"vin","status":"known"}
{"device":"unknown-dongle","uid":271,"requests":14,"last_pid":"gps","status":"flagged"}
uid=271 vin TELLTALE-SYNTH-001
uid=220 block attempt: sh: cannot create /dev/obd: Permission denied
uid=271 block attempt: printf: write: Permission denied
uid=300 block attempt: sh: cannot create /dev/obd: Permission denied
PASS 2: scanner known, dongle flagged, spoofed role & non-driver control refused
===== 3. Part C: Driver blocks uid 271 -> reads refused EACCES & logged -> unblock reverses =====
{"device":"scanner","uid":270,"requests":5,"last_pid":"vin","status":"known"}
{"device":"unknown-dongle","uid":271,"requests":15,"last_pid":"vin","status":"blocked"}
uid=271 refused errno=13 (Permission denied)
uid=270 vin TELLTALE-SYNTH-001
obd_gw restart (50974750 -> 74907678) restored block fail-closed; telltale_obd attached
{"device":"scanner","uid":270,"requests":0,"last_pid":"none","status":"known"}
{"device":"unknown-dongle","uid":271,"requests":1,"last_pid":"gps","status":"flagged"}
uid=271 gps -33.868820,151.209290
PASS 3: block/refuse/log/unblock flow verified
===== 4. Part D: BLE unknown-1 flagged across trips, known items quiet =====
{"tag":"driver-phone","trips_seen":14,"days":5,"known":true,"status":"known"}
{"tag":"key-fob","trips_seen":14,"days":5,"known":true,"status":"known"}
{"tag":"unknown-1","trips_seen":11,"days":5,"known":false,"status":"flagged"}
{"type":"ble","tag":"unknown-1","trips_seen":7,"status":"flagged"}
{"type":"ble","tag":"unknown-1","trips_seen":8,"status":"flagged"}
{"type":"ble","tag":"unknown-1","trips_seen":9,"status":"flagged"}
{"type":"ble","tag":"unknown-1","trips_seen":10,"status":"flagged"}
{"type":"ble","tag":"unknown-1","trips_seen":11,"status":"flagged"}
PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected
M2 Parts C+D device checks complete.
T-CORE-3 acceptance suite complete.
```

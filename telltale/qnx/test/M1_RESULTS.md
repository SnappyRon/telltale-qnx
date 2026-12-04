# M1 results (Dec 4, 2026, ~22:08 AEDT, `tt-core-impl-agy` on `tt/core`)

Unedited output of `sh /data/telltale/run_m1.sh` on QNX 8.0 aarch64le in QEMU (TCG). Timings are emulated, A/B only.

```
Telltale M1 on-target acceptance
QNX qnx-cockpit 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
===== A1 per-uid precision =====
mode=unfollow sos_released=0 fix=1 lat=-33.869040 lon=151.208960 kmh=18 trip=1 ignition=1
Supervised cloud resumed after sharing was enabled.
uid=210 exact -33.869620,151.208410 29km/h
uid=220 exact -33.869620,151.208410
uid=230 speed 29km/h
uid=240 refused errno=13 (Permission denied)
uid=300 refused errno=13 (Permission denied)
uid=220 city -33.9,151.2
uid=220 refused errno=13 (Permission denied)
PASS A1
===== A2 revoke a held handle and deny 50 retries =====
held before: uid=220 exact -33.869620,151.208410
held step 1: uid=220 refused errno=13 (Permission denied)
held step 2: uid=220 refused errno=13 (Permission denied)
non-compliant cloud: 0/50 granted, 50/50 explicitly refused
uid=210 exact -33.866640,151.209070 46km/h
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
uid=240 exact -33.866640,151.209070
uid=220 refused errno=13 (Permission denied)
Pulse to SOS release (QEMU emulated, A/B only)
{"type":"crash","latency_us":925,"ts_ms":1796382533470}
PASS A4
===== A5 supervised restart, mode restored, SOS still released =====
slay -f -v -s KILL -m pid 53153809 (locd)
uid=220 refused errno=13 (Permission denied)
guardian pid 53153809 -> 54603806
mode=unfollow sos_released=1 fix=1 lat=-33.866640 lon=151.209070 kmh=46 trip=4 ignition=1
navigation served=0 refused=0
cloud served=0 refused=1
insurer served=0 refused=0
sos served=1 refused=0
uid=240 exact -33.866640,151.209070
{"type":"guardian_restart","pid":54603806,"downtime_ms":30,"mode_restored":"unfollow"}
PASS A5
===== A6 persisted ledger, verified prefix, one-byte tamper detection =====
All 1571 pre-restart receipts match the post-restart prefix byte for byte.
{"ok":true,"entries":1572,"bad_entry":null}
51 71 60
{"ok":false,"entries":0,"bad_entry":0}
PASS A6
===== A6 ledger growth policy: one signed receipt lease per flow =====
5 insurer reads in a row added 1 receipt(s); their disclosure events cite receipt seq: 1572 
uid=220 city -33.9,151.2
uid=220 city -33.9,151.2
A precision change (unfollow -> discreet) wrote 1 fresh cloud city receipt(s) before disclosure:
1573|1796382534422|cloud|city|-33.9,151.2
{"ok":true,"entries":1574,"bad_entry":null}
Ledger grew by 9 receipts during this 52 s run.
PASS A6 growth policy
===== A7 target identities and scheduling (build captured separately) =====
locd: ready pid=54603806 mode=unfollow dispatch_base=25 FIFO
locd dispatch thread ran at 15f right after a FIFO 15 nav read (priority inheritance).
53133332   1 data/telltale/tt_super                                                                    0  30f
53153811   1 data/telltale/gnss_sim                                                                  250  20f
53153814   1 data/telltale/crashd                                                                    260  40f
53153815   1 data/telltale/tt_client                                                                 210  10o
53153817   1 data/telltale/tt_client                                                                 220  10o
53153818   1 data/telltale/tt_client                                                                 230  10o
53153819   1 data/telltale/tt_client                                                                 240  35f
54603806   1 data/telltale/locd                                                                        0  15f
54603806   2 data/telltale/locd                                                                        0  40f
-rw-------  1 root root     32 2026-12-04 10:41 /data/telltale/key
-rw-------  1 root root 166854 2026-12-04 11:08 /data/telltale/ledger.log
-rw-------  1 root root      9 2026-12-04 11:08 /data/telltale/state
M1 target checks complete.
```

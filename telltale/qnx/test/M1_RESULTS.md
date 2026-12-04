# M1 results (captured by the Captain, Dec 4, 2026, ~21:51 AEDT, during the Codex → Agy handoff)

Unedited output of `sh /data/telltale/run_m1.sh` on QNX 8.0 aarch64le in QEMU (TCG). Timings are emulated, A/B only.

```
Telltale M1 on-target acceptance
QNX qnx-cockpit 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
===== A1 per-uid precision =====
mode=unfollow sos_released=0 fix=1 lat=-33.868610 lon=151.206100 kmh=40 trip=20 ignition=1
Supervised cloud resumed after sharing was enabled.
uid=210 exact -33.868610,151.206100 40km/h
uid=220 exact -33.868610,151.206100
uid=230 speed 40km/h
uid=240 refused errno=13 (Permission denied)
uid=300 refused errno=13 (Permission denied)
uid=220 city -33.9,151.2
uid=220 refused errno=13 (Permission denied)
PASS A1
===== A2 revoke a held handle and deny 50 retries =====
held before: uid=220 exact -33.868610,151.206100
held step 1: uid=220 refused errno=13 (Permission denied)
held step 2: uid=220 refused errno=13 (Permission denied)
non-compliant cloud: 0/50 granted, 50/50 explicitly refused
uid=210 exact -33.868820,151.209290 0km/h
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
uid=240 exact -33.868820,151.209290
uid=220 refused errno=13 (Permission denied)
Pulse to SOS release (QEMU emulated, A/B only)
{"type":"crash","latency_us":846,"ts_ms":1796381469858}
PASS A4
===== A5 supervised restart, mode restored, SOS still released =====
slay -f -v -s KILL -m pid 37552158 (locd)
uid=220 refused errno=13 (Permission denied)
guardian pid 37552158 -> 49446941
mode=unfollow sos_released=1 fix=1 lat=-33.868820 lon=151.209290 kmh=0 trip=23 ignition=0
navigation served=0 refused=0
cloud served=0 refused=1
insurer served=0 refused=0
sos served=0 refused=0
uid=240 exact -33.868820,151.209290
{"type":"guardian_restart","pid":49446941,"downtime_ms":139,"mode_restored":"unfollow"}
PASS A5
===== A6 persisted ledger, verified prefix, one-byte tamper detection =====
All 636 pre-restart receipts match the post-restart prefix byte for byte.
{"ok":true,"entries":637,"bad_entry":null}
51 71 60
{"ok":false,"entries":0,"bad_entry":0}
PASS A6
===== A7 target identities and scheduling (build captured separately) =====
locd: ready pid=49446941 mode=unfollow dispatch_base=25 FIFO
36192276 data/telltale/tt_super                                                                    0  30f
36212755 data/telltale/gnss_sim                                                                  250  20f
36212758 data/telltale/crashd                                                                    260  40f
36212759 data/telltale/tt_client                                                                 210  10o
36212761 data/telltale/tt_client                                                                 220  10o
36212762 data/telltale/tt_client                                                                 230  10o
36212763 data/telltale/tt_client                                                                 240  35f
49446941 data/telltale/locd                                                                        0  10f
49446941 data/telltale/locd                                                                        0  40f
-rw-------  1 root root    32 2026-12-04 10:41 /data/telltale/key
-rw-------  1 root root 68125 2026-12-04 10:51 /data/telltale/ledger.log
-rw-------  1 root root     9 2026-12-04 10:51 /data/telltale/state
M1 target checks complete.
```

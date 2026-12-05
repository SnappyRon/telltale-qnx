# M2 Parts C+D Device Results (Dec 5, 2026, ~05:43 AEDT, `tt-core-backup-impl-agy` on `tt/httpd`)

Real, unedited output of the clean QNX SDP 8.0 build and `sh /data/telltale/run_m2_devices.sh` on QNX 8.0 aarch64le in QEMU Target B (`qnx-cockpit-b`, TCG emulated) after CD-r1 fixes (`a25f5ec`, `61fc5f8`, `5385a4a`, and `super.log` tail-scoping + fail-closed `obd_gw` restart check in `run_m2_devices.sh`).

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

## On-Target Test Output (`sh /data/telltale/run_m2_devices.sh` on Target B)

```
Telltale M2 Part C/D on-target acceptance (/dev/obd + /dev/ble)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
===== 1. Metadata stat/ls -l (F1 parity) and process table =====
-r--r--r--  1 280  280  0 2026-12-04 18:41 /dev/ble
-rw-rw-rw-  1 root root 0 2026-12-04 18:41 /dev/obd
-r--r--r--  1 280  280  0 2026-12-04 18:41 /dev/ble
-rw-rw-rw-  1 root root 0 2026-12-04 18:41 /dev/obd
16584734   1 data/telltale/obd_gw                                                                      0  10f
16584735   1 data/telltale/obd_sim                                                                   270  10o
16584737   1 data/telltale/obd_sim                                                                   271  10o
16584738   1 data/telltale/ble_sim                                                                   280  10o
16584738   2 data/telltale/ble_sim                                                                   280  10o
PASS 1: metadata stat clean; obd_gw(0/FIFO), obd_sim(270,271/OTHER), ble_sim(280/OTHER) active
===== 2. Part C: OBD scanner known, dongle flagged, kernel identity enforced =====
{"device":"scanner","uid":270,"requests":1,"last_pid":"vin","status":"known"}
{"device":"unknown-dongle","uid":271,"requests":1,"last_pid":"gps","status":"flagged"}
uid=271 vin TELLTALE-SYNTH-001
uid=220 block attempt: sh: cannot create /dev/obd: Permission denied
uid=271 block attempt: printf: write: Permission denied
uid=300 block attempt: sh: cannot create /dev/obd: Permission denied
PASS 2: scanner known, dongle flagged, spoofed role & non-driver control refused
===== 3. Part C: Driver blocks uid 271 -> reads refused EACCES & logged -> unblock reverses =====
{"device":"scanner","uid":270,"requests":1,"last_pid":"vin","status":"known"}
{"device":"unknown-dongle","uid":271,"requests":2,"last_pid":"vin","status":"blocked"}
uid=271 refused errno=13 (Permission denied)
uid=270 vin TELLTALE-SYNTH-001
obd_gw restart (16584734 -> 17244190) restored block fail-closed; telltale_obd attached
{"device":"scanner","uid":270,"requests":0,"last_pid":"none","status":"known"}
{"device":"unknown-dongle","uid":271,"requests":1,"last_pid":"gps","status":"flagged"}
uid=271 gps -33.868820,151.209290
PASS 3: block/refuse/log/unblock flow verified
===== 4. Part D: BLE unknown-1 flagged across trips, known items quiet =====
{"tag":"driver-phone","trips_seen":3,"days":1,"known":true,"status":"known"}
{"tag":"key-fob","trips_seen":3,"days":1,"known":true,"status":"known"}
{"tag":"unknown-1","trips_seen":3,"days":1,"known":false,"status":"flagged"}
{"type":"ble","tag":"unknown-1","trips_seen":37,"status":"flagged"}
{"type":"ble","tag":"unknown-1","trips_seen":38,"status":"flagged"}
{"type":"ble","tag":"unknown-1","trips_seen":1,"status":"monitoring"}
{"type":"ble","tag":"unknown-1","trips_seen":2,"status":"monitoring"}
{"type":"ble","tag":"unknown-1","trips_seen":3,"status":"flagged"}
PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected
M2 Parts C+D device checks complete.
```

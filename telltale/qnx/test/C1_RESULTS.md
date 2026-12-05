# C1 / C2 / F03 results: pending loosening with in-car confirm (QNX target B)

- **Run:** `test/run_c1.sh` on QNX 8.0 target B (QEMU aarch64le TCG, ssh 2223), as root, after `deploy.sh`.
- **Code under test:** `tt/httpd` at `c129505`. The later commits only change docs.
- **Build:** `tools/qnx-docker.sh 'make -C telltale/qnx clean all'` ran 25 compile/link commands with `-Wall -Wextra -Werror` and produced **0 warnings and 0 errors**.
- **Static check (D0-F03 a):** `grep -n TT_MODE_FILE src/tt_super.c` finds nothing.
- **Host driver:** deploy and run happen under the SAFE lock on `~/qnx-targets/qemu-aarch64le-b/LOCK`, owner `tt-qnx-principal-claude`.
- **The output below is pasted unedited** from the full run. It ended with `### exit=0` after sections 1–9, then T-CORE-3 (with M1 and M2).

## Acceptance summary

| # | Criterion | Evidence (sections below) | Result |
|---|---|---|---|
| 1 | A loosening (`unfollow off`, or unfollow → discreet) is held, not applied. It writes a signed `driver\|mode-request\|<mode>`, a `pending …` line in `/dev/location-ctl`, and a D6 `mode_request` `held` event. | §1, §6 | PASS |
| 2 | Uid 0 (root), 200 and 220 → EACCES from `locd` on `/dev/location-confirm` (open, read and write). Each attempt is logged as a `refusal` event (`not-in-car`), with exactly **one** signed `confirm-refused` per request. A stale seq → ESTALE. | §2 | PASS |
| 3 | Uid 205 confirms → `mode=sharing`. Signed `in-car\|mode-confirm\|sharing:<seq>`, then `driver\|mode\|sharing`, plus a `committed` event. | §3 | PASS |
| 4 | Tightening (to unfollow, or sharing → discreet) is immediate and creates no hold. | §4 | PASS |
| 5 | With no confirm, the request **expires 15 004 ms** after `held` (from the event `ts_ms` values; a kernel timer pulse, no polling). Signed `guardian\|mode-expired`; the mode stays unfollow. A confirm afterwards → ENOENT. | §5 | PASS |
| 6 | `cancel` from uid 200 ends the hold with a signed `driver\|mode-cancel` and a `cancelled` event. A newer request supersedes an older one; a tightening cancels. Uid 220 cannot cancel; cancelling with nothing held → ENOENT. | §6 | PASS |
| 7 | The proof line is unchanged across held, cancelled, expired and voided requests and SIGKILL restarts. This includes 24 refusals still inside an open coalescing window, which the next guardian signs. A request held when `locd` dies is signed `expired` on restart. After a commit, cloud reads in sharing mode are not counted "since Unfollow". | §7 | PASS |
| 8 | C2: `reset_demo` (`ttctl reset` = `TT_SUP_RESET_DEMO`) writes a signed `driver\|demo-reset\|sharing`, then a held request, and commits only on the uid-205 confirm. Afterwards the last signed mode receipt is `sharing` and `ttctl verify` is OK. After reset + kill_guardian there is no active unfollow. An unsigned `state` file write is pulled back to the signed mode. | §8 | PASS |
| 9 | The ledger verifies, with C1 entry counts. | §9 | PASS |
| 10 | Regressions: T-CORE-3 §1–5 (20-trial SOS, emulated), M1 A1–A7, M2 Parts C+D | tail | PASS |

**Emulated timings** (QEMU TCG, A/B only, from the T-CORE-3 regression in the same run):
- `latency_us`: n=20, min=34, median=46.0, max=58
- `e2e_latency_us`: n=20, min=340, median=452.5, max=916

## Output (sections 1–9)
```text
### git: c129505 (tt/httpd); target B ssh 2223; 2026-12-04T20:49:32Z
Telltale C1/C2/F03 on-target acceptance (pending loosening, in-car confirm)
QNX qnx-cockpit-b 8.0.0 2026/10/30-09:09:47EDT QEMU_virt aarch64le
===== 1. A loosening is held, not applied =====
mode=unfollow sos_released=0 fix=1 lat=-33.869040 lon=151.208960 kmh=18 trip=1 ignition=1
navigation served=1 refused=0
cloud served=0 refused=1
insurer served=1 refused=0
sos served=0 refused=0
proof since_seq=666 refused=0 cloud_disclosures=0 verified=1
pending mode=sharing since_ts_ms=1796417374095 seq=667 remaining_ms=14974
{"type":"mode_request","mode":"sharing","status":"held","seq":667,"ts_ms":1796417374095}
cloud while the request is held (must be refused):
    | uid=220 refused errno=13 (Permission denied)
PASS 1: request seq=667 held; mode stays unfollow; signed driver|mode-request|sharing; held event
===== 2. Every uid other than 205 is refused (EACCES, logged) =====
uid 200 (driver UI) runs ttctl confirm:
    | confirm: Permission denied
uid 220 (cloud) runs ttctl confirm:
    | confirm: Permission denied
root writes the confirm path directly (not the in-car uid):
    | sh: cannot create /dev/location-confirm: Permission denied
uid 200 writes the confirm path directly:
    | sh: cannot create /dev/location-confirm: Permission denied
uid 200 reads the confirm path:
    | cat: /dev/location-confirm: Permission denied
not-in-car refusal events: 5
{"type":"refusal","client":"uid-0","reason":"not-in-car","ts_ms":1796417374336}
{"type":"refusal","client":"uid-200","reason":"not-in-car","ts_ms":1796417374290}
{"type":"refusal","client":"uid-220","reason":"not-in-car","ts_ms":1796417374315}
669|1796417374290|uid-200|confirm-refused|sharing:667
locd: refused in-car confirm from uid=0 (only uid 205)
locd: refused in-car confirm from uid=200 (only uid 205)
locd: refused in-car confirm from uid=200 (only uid 205)
uid 205 names a stale request (ESTALE):
    | confirm: Potentially recoverable i/o error
    | in-car confirm: switch to sharing (request seq=999999, 14437 ms left)
PASS 2: uids 0/200/220 refused with EACCES; 5 refusal events; 1 signed confirm-refused (bounded)
===== 3. The in-car uid 205 confirms -> committed =====
    | in-car confirm: switch to sharing (request seq=667, 14392 ms left)
    | committed: mode=sharing
mode=sharing sos_released=0 fix=1 lat=-33.869040 lon=151.208960 kmh=18 trip=1 ignition=1
navigation served=1 refused=0
cloud served=0 refused=2
insurer served=1 refused=0
sos served=0 refused=0
proof since_seq=666 refused=1 cloud_disclosures=0 verified=1
670|1796417374703|in-car|mode-confirm|sharing:667
671|1796417374706|driver|mode|sharing
{"type":"mode_request","mode":"sharing","status":"committed","seq":667,"ts_ms":1796417374703}
{"type":"mode","mode":"sharing"}
    | uid=220 exact -33.869620,151.208410
PASS 3: request seq=667 committed by uid 205; signed in-car|mode-confirm + driver|mode|sharing; committed event
===== 4. Tightening stays immediate =====
proof since_seq=673 refused=0 cloud_disclosures=0 verified=1
PASS 4: sharing->unfollow and sharing->discreet applied at once, no hold; unfollow window starts at seq 679
===== 5. No confirm within 15 s -> expired =====
{"type":"mode_request","mode":"sharing","status":"held","seq":680,"ts_ms":1796417375261}
{"type":"mode_request","mode":"sharing","status":"expired","seq":680,"ts_ms":1796417390265}
held -> expired: 15004 ms (event timestamps); ~15 s wall clock in this script
uid 205 confirms after expiry (nothing held, ENOENT):
    | confirm: No such file or directory
    | none
PASS 5: request seq=680 expired after 15004 ms by kernel timer pulse; signed; mode stays unfollow
===== 6. Cancel, supersede, and tighten end a hold =====
{"type":"mode_request","mode":"discreet","status":"cancelled","seq":683,"ts_ms":1796417390693}
cancel with nothing held (ENOENT):
    | cancel: No such file or directory
uid 220 cannot cancel:
    | cancel: Permission denied
{"type":"mode_request","mode":"discreet","status":"cancelled","seq":685,"ts_ms":1796417390918}
{"type":"mode_request","mode":"sharing","status":"cancelled","seq":687,"ts_ms":1796417391020}
{"type":"mode_request","mode":"discreet","status":"held","seq":683,"ts_ms":1796417390657}
{"type":"mode_request","mode":"discreet","status":"cancelled","seq":683,"ts_ms":1796417390693}
{"type":"mode_request","mode":"discreet","status":"held","seq":685,"ts_ms":1796417390851}
{"type":"mode_request","mode":"discreet","status":"cancelled","seq":685,"ts_ms":1796417390918}
{"type":"mode_request","mode":"sharing","status":"held","seq":687,"ts_ms":1796417390925}
{"type":"mode_request","mode":"sharing","status":"cancelled","seq":687,"ts_ms":1796417391020}
PASS 6: cancel (uid 200), supersede and tighten each end the hold with a signed mode-cancel
===== 7. Proof line across pending/expired/committed cycles and locd restarts =====
non-compliant cloud: 0/10 granted, 10/10 explicitly refused
after unfollow + 10 refused cloud retries: proof since_seq=689 refused=10 cloud_disclosures=0 verified=1
after held + cancelled requests:  proof since_seq=689 refused=10 cloud_disclosures=0 verified=1
after 25 more refusals:          proof since_seq=689 refused=35 cloud_disclosures=0 verified=1
slay -f -s KILL -m pid 10186769 (locd)
locd restarted: 10186769 -> 15274016
after SIGKILL + restart:         proof since_seq=689 refused=35 cloud_disclosures=0 verified=1
locd: signed 24 cloud refusal(s) left by the previous guardian
slay -f -s KILL -m pid 15274016 (locd)
locd restarted: 15274016 -> 15462432
{"type":"mode_request","mode":"sharing","status":"expired","seq":698,"ts_ms":1796417403030}
held request seq=698 voided on restart; proof unchanged: proof since_seq=689 refused=35 cloud_disclosures=0 verified=1
slay -f -s KILL -m pid 15462432 (locd)
locd restarted: 15462432 -> 15843360
after commit, 2 cloud reads, restart: proof since_seq=689 refused=35 cloud_disclosures=0 verified=1 (window closed at commit, frozen)
PASS 7: proof stable across held/cancelled/expired/voided requests and SIGKILL restarts
===== 8. C2: reset_demo goes through locd, signed, held for the in-car confirm =====
mode=unfollow sos_released=0 fix=1 lat=-33.869040 lon=151.208960 kmh=18 trip=3 ignition=1
navigation served=0 refused=0
cloud served=0 refused=0
insurer served=0 refused=0
sos served=0 refused=0
proof since_seq=704 refused=0 cloud_disclosures=0 verified=1
pending mode=sharing since_ts_ms=1796417403735 seq=706 remaining_ms=14965
705|1796417403732|driver|demo-reset|sharing
706|1796417403735|driver|mode-request|sharing
{"ok":true,"entries":709,"bad_entry":null}
slay -f -s KILL -m pid 15843360 (locd)
locd restarted: 15843360 -> 16334884
after reset + confirm + kill_guardian: mode=sharing sos_released=0 fix=1 lat=-33.869040 lon=151.208960 kmh=18 trip=3 ignition=1
                                     proof since_seq=704 refused=0 cloud_disclosures=0 verified=1 (no active unfollow: sharing reads not counted)
slay -f -s KILL -m pid 16334884 (locd)
locd restarted: 16334884 -> 16752675
locd: state file says sharing but the last signed mode is unfollow; using unfollow
PASS 8: reset signed (driver|demo-reset) and held; commits only on uid 205; unsigned state write rejected
===== 9. Ledger verifies =====
{"ok":true,"entries":711,"bad_entry":null}
C1 entries signed in this ledger:
      2 driver|demo-reset
     10 driver|mode-cancel
     23 driver|mode-request
      4 guardian|mode-expired
      9 in-car|mode-confirm
      3 uid-200|confirm-refused
PASS 9
```

## Output (regression tail)
```text
===== 10. T-CORE-3 (with M1 + M2) regressions =====
===== 1. G0-01: Signed mode receipts and proof line after unfollow + noncompliant retries =====
PASS 1: proof line accurate (since_seq=714, refused=10, cloud_disclosures=0, verified=1)
===== 2. G0-01: Live ledger verify + data-edit tamper detection (MAC untouched) =====
PASS 2: live ledger verified; 1-byte data-edit tamper detected at entry 709
===== 3. G0-01: Refusal coalescing bound (1,000 spammed refusals) =====
PASS 3: 1,000 refusals coalesced into 2 signed ledger line(s)
===== 4. G0-02: Blocking SOS MsgReply, unblock/disconnect cleanup, and slay locd survival =====
10 blocked SOS unblock+disconnect cycles completed cleanly (SOS_WAITERS_MAX=8).
PASS 4: SOS blocks in REPLY, unblock/disconnect leaks 0 slots, survives slay locd
===== 5. G0-02: 20-trial latency_us & e2e_latency_us (emulated QEMU, A/B only) =====
latency_us     (emulated): n=20 min=34 median=46.0 max=58
e2e_latency_us (emulated): n=20 min=340 median=452.5 max=916
PASS 5: 20 SOS wake-up trials recorded (emulated)
===== 6. M1 and M2 device regressions =====
===== A1 per-uid precision =====
PASS A1
===== A2 revoke a held handle and deny 50 retries =====
PASS A2
===== A3 driver and root control and ledger access =====
PASS A3
===== A4 authenticated crash pulse releases SOS =====
PASS A4
===== A5 supervised restart, mode restored, SOS still released =====
PASS A5
===== A6 persisted ledger, verified prefix, one-byte tamper detection =====
PASS A6
===== A6 ledger growth policy: one signed receipt lease per flow =====
PASS A6 growth policy
===== A7 target identities and scheduling (build captured separately) =====
M1 target checks complete.
===== 1. Metadata stat/ls -l (F1 parity) and process table =====
PASS 1: metadata stat clean; obd_gw(0/FIFO), obd_sim(270,271/OTHER), ble_sim(280/OTHER) active
===== 2. Part C: OBD scanner known, dongle flagged, kernel identity enforced =====
PASS 2: scanner known, dongle flagged, spoofed role & non-driver control refused
===== 3. Part C: Driver blocks uid 271 -> reads refused EACCES & logged -> unblock reverses =====
PASS 3: block/refuse/log/unblock flow verified
===== 4. Part D: BLE unknown-1 flagged across trips, known items quiet =====
PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected
M2 Parts C+D device checks complete.
T-CORE-3 acceptance suite complete.
C1 acceptance suite complete.
### exit=0
```

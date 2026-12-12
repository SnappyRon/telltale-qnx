# Public test evidence

These excerpts are from the QNX 8.0 freeze run on target C. The source commit recorded the logs for the tested checkout at 5c26123. Only the cited lines or line prefixes are reproduced below.

## Target C freeze result

Target C passed all 11 scheduled suites at tested commit 5c26123.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/SUMMARY.txt:13–23 (line prefixes)` at recording commit `a736635`.

```text
PASS run_ai
PASS r4_probe_codex
PASS run_r3fix
PASS run_g1_actions
PASS run_c1
PASS run_c5
PASS run_m2
PASS run_proof
PASS button_pty
PASS contract_live
PASS contract_mock
```

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/SUMMARY.txt:28` at recording commit `a736635`.

```text
run_all: ALL PASS (target c, git 5c26123, web 5c26123, logs telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123)
```

## Held descriptor and console confirmation

The cloud read on an open handle was refused, and the held request was committed by UID 205.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c1.log:203–204` at recording commit `a736635`.

```text
held step 1: uid=220 refused errno=13 (Permission denied)
held step 2: uid=220 refused errno=13 (Permission denied)
```

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c1.log:39,55` at recording commit `a736635`.

```text
PASS 2: uids 0/200/220 refused with EACCES; 5 refusal events; 1 signed confirm-refused (bounded)
PASS 3: request seq=476 committed by uid 205; signed in-car|mode-confirm + driver|mode|sharing; committed event
```

## Crash pulse timing trace

In QEMU, the crash pulse reached SOS release in 49 microseconds and the reply arrived in 173 microseconds.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c1.log:221–223` at recording commit `a736635`.

```text
{"type":"crash","latency_us":49,"e2e_latency_us":173,"ts_ms":1796811316035}
{"type":"crash","latency_us":49,"ts_ms":1796811316039}
PASS A4
```

## Guardian restart trace

The guardian restarted with a new PID, a cloud read was refused, and Unfollow was restored after 31 milliseconds of emulated downtime.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c1.log:226–227,236` at recording commit `a736635`.

```text
uid=220 refused errno=13 (Permission denied)
guardian pid 36446246 -> 53866535
{"type":"guardian_restart","pid":53866535,"downtime_ms":31,"mode_restored":"unfollow"}
```

## Referee acceptance and rejection

The QNX referee accepted a valid template and rejected a candidate that supplied its own number.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_ai.log:30,32` at recording commit `a736635`.

```text
correct insight              HTTP 200 {"accepted":true,"insight":{"id":"I1","source":"ai","facts":"F1","text":"Telltale recorded 84 signed receipts for the cloud on 7 nights (from receipt #113).","verified":"numbers-and-receipts","synthetic":true,"evidence":"signed-receipts","chain_head":218,"receipts":"#113-#214","stale":false,"ts_ms":1796811076825}}
wrong number                 HTTP 422 {"accepted":false,"reasons":["number '47' is not from a fact (use a placeholder)","word 'times' is not in the allowed vocabulary","insight could not be parsed to the end by the grammar (R4A-01)"]}
```

These are referee fixtures. See the [separate live Gemini check](#live-gemini-call-and-qnx-readback).

## Live Gemini call and QNX readback

Google Gemini returned HTTP 200, QNX accepted the generated template, and the insight readback listed I1 as AI-sourced.

Source `telltale/video/capture/evidence/I4-gemini-r2-beat8.log:3,29,31` at recording commit `ef0809a`. The last excerpt is the I1 object from the readback.

```text
[diag] gemini 200 {
Insight accepted by QNX
{"id":"I1","source":"ai","facts":"F1,F2,F3","text":"Telltale recorded 84 signed receipts for the cloud on 7 nights between midnight and 5 am. An unknown tag was seen on 13 trips across 4 days. An unknown device made 22 location requests.","verified":"numbers-and-receipts","synthetic":true,"evidence":"mixed","chain_head":146,"receipts":"#8-#109","stale":false,"ts_ms":1797047871833}
```

## Local simulated SOS reply

During Unfollow, the local simulated SOS client received an exact fix while the cloud client remained denied.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c1.log:217–219,221` at recording commit `a736635`.

```text
uid=240 refused errno=13 (Permission denied)
uid=240 exact -33.870050,151.207900
uid=220 refused errno=13 (Permission denied)
{"type":"crash","latency_us":49,"e2e_latency_us":173,"ts_ms":1796811316035}
```

## Supervisor mode restoration

After the supervisor restarted the guardian, the log recorded Unfollow restored, a refused cloud read, and 31 milliseconds of emulated downtime.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c1.log:226–227,230,236–237` at recording commit `a736635`.

```text
uid=220 refused errno=13 (Permission denied)
guardian pid 36446246 -> 53866535
cloud served=0 refused=1
{"type":"guardian_restart","pid":53866535,"downtime_ms":31,"mode_restored":"unfollow"}
PASS A5
```

## Freeze dashboard build size

The freeze build reported 45.13 kB gzipped for the inlined dashboard HTML.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/deploy.log:19–22` at recording commit `a736635`.

```text
rendering chunks...
computing gzip size...
dist/index.html  187.36 kB │ gzip: 45.13 kB
✓ built in 153ms
```

## Sub-millisecond SOS and separate retry test

The emulated SOS release took 49 microseconds, and a separate test refused all 50 cloud retries.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c1.log:201,205,221` at recording commit `a736635`.

```text
===== A2 revoke a held handle and deny 50 retries =====
non-compliant cloud: 0/50 granted, 50/50 explicitly refused
{"type":"crash","latency_us":49,"e2e_latency_us":173,"ts_ms":1796811316035}
```

## Unfollow after guardian restart

The cloud client was denied, the Unfollow proof window still recorded zero cloud disclosures, and guardian downtime was 31 milliseconds in QEMU.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c1.log:226–227,233,236–237` at recording commit `a736635`.

```text
uid=220 refused errno=13 (Permission denied)
guardian pid 36446246 -> 53866535
proof since_seq=596 refused=3 cloud_disclosures=0 verified=1
{"type":"guardian_restart","pid":53866535,"downtime_ms":31,"mode_restored":"unfollow"}
PASS A5
```

## SOS timing under load

In the emulated target B QEMU study, the in-memory release and arrival at the simulated SOS client were measured separately. The two lower-priority load conditions each included 20 trials.

Source `telltale/qnx/test/SOS_LOAD_RESULTS.md:137–140`, final run output recorded in `cb07f0b` on build `bea0880` plus working-tree SOS fixes.

```text
loaded_hog34x1         latency_us     n=20 min=38 median=44.0 p95=49 max=86
loaded_hog34x1         e2e_latency_us n=20 min=938 median=57224.5 p95=59014 max=60061
saturated_hog34x2      latency_us     n=20 min=42 median=47.5 p95=58 max=62
saturated_hog34x2      e2e_latency_us n=20 min=1032 median=5767.5 p95=60897 max=62067
```

## Guardian recovery across 40 restarts

In the emulated target C QEMU freeze run, 40 measured guardian restarts across four conditions ranged from 32 to 141 ms.

Source `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/run_c5.log:67–70`, recorded in `a736635` on build `5c26123`.

```text
idle             restart_ms n=10 min=32 median=41.5 p95=141 max=141
http_flood       restart_ms n=10 min=38 median=43.5 p95=52 max=52
crash_in_flight  restart_ms n=10 min=39 median=68.5 p95=79 max=79
verify_in_flight restart_ms n=10 min=39 median=53.0 p95=72 max=72
```

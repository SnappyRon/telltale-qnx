# Freeze runner (`telltale/qnx/test/run_all.sh`) — WIP, paused for the R4 fix

Status: **WIP** (paused by the Captain on Dec 8 for the R4 fix). The script is tested on target B at `8e6510a`; the raw output is below. Not yet re-run on the R4-fix code.

```
telltale/qnx/test/run_all.sh --env /abs/path/tools/qemu/target-b.env --ssh-port 2223 \
    [--http-port 9091] [--owner NAME] [--build] [--no-deploy]
```

- Refuses (exit 3) unless `--ssh-port` is given and equals `QNX_SSH_PORT` from the env file (`--http-port` asserts `QNX_TELEMETRY_PORT` too).
- Lock: `mkdir $QNX_TARGET_DIR/LOCK` + `owner`/`since`; refuses (exit 4) if held; the release trap is set only after owning and moves LOCK to `~/qnx-targets/lock-archive/`.
- Default: stop Telltale, move its data files into `/data/telltale/archive-freeze-<ts>` (never deleted), deploy, check deployed = built checksums. `--build` builds first (fails on any diagnostic).
- Suites: run_ai (A1–A13+), r4_probe_codex (0 accepted / 31 rejected), run_r3fix, run_g1_actions, run_c1, run_c5, run_m2, run_proof, button_pty.exp (13 VERDICT PASS), contract live.
- Raw logs: `telltale/qnx/logs/freeze/<suite>.log` + `SUMMARY.txt` + `console.out`. Web build hash from the page chip ("dashboard build <hash>"); `/api/state` has no build field.
- Exit 0 only if every suite passes (1 = suite failure, 5 = setup failure).

## Raw summary, target B, git 8e6510a (`logs/freeze/SUMMARY.txt`)

```
run_all: git 8e6510a (dirty files under telltale/ tools/: 0), env /Users/ronalbert/Personal Projects/QNX-hackathon/tools/qemu/target-b.env
run_all: target QNX_SSH_PORT=2223 QNX_TELEMETRY_PORT=9091 dir=/Users/ronalbert/qnx-targets/qemu-aarch64le-b lock owner=tt-qnx-principal-claude
setup build: exit 0, 0 diagnostics
setup archive: archived to /data/telltale/archive-freeze-1796691055:
setup deploy: Telltale running in QNX (locd + tt_httpd :9090 ready).; target checksums match the build
deployed web build (page chip at http://localhost:9091/): 8e6510a
PASS run_ai (29 s) exit=0 | 13 PASS lines, last: PASS A13
PASS r4_probe_codex (3 s) exit=0 | accepted=0 rejected=31 (expect 0/31)
PASS run_r3fix (35 s) exit=0 | 7 PASS lines, last: PASS Q-DQ-ble-days
PASS run_g1_actions (12 s) exit=0 | 2 PASS lines, last: PASS G1-04
PASS run_c1 (165 s) exit=0 | 25 PASS lines, last: PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected
PASS run_c5 (249 s) exit=0 | last line: C5 study complete.
PASS run_m2 (15 s) exit=0 | 3 PASS lines, last: PASS B4
PASS run_proof (4 s) exit=0 | 1 PASS lines, last: PASS PROOF-REPLAY: seeded synthetic week not counted after a locd restart; the Sharing read stays ou
PASS button_pty (63 s) exit=0 | VERDICT PASS=13 FAIL=0 (expect 13/0) | DONE fails=0
PASS contract_live (10 s) exit=0 | Total: 23 passed, 0 failed
deployed web build after the suites: 8e6510a
run_all: ALL PASS (git 8e6510a, web 8e6510a)
lock released 2026-12-08T01:00:44Z -> /Users/ronalbert/qnx-targets/lock-archive/
run_all exit=0
```

## Refusal checks (`logs/freeze/refusals.log`)

```
### refusal checks git 8e6510a 2026-12-08T00:50:40Z
$ run_all.sh --env target-b.env            (no port assertion)
run_all: refusing: assert the SSH port with --ssh-port N (QNX_SSH_PORT from /Users/ronalbert/Personal Projects/QNX-hackathon/tools/qemu/target-b.env is '2223')
exit=3
$ run_all.sh --env target-b.env --ssh-port 2222   (wrong assertion)
run_all: refusing: QNX_SSH_PORT='2223' from /Users/ronalbert/Personal Projects/QNX-hackathon/tools/qemu/target-b.env != asserted --ssh-port 2222
exit=3
$ run_all.sh --env target-b.env --ssh-port 2223 --http-port 9090   (wrong http assertion)
run_all: refusing: QNX_TELEMETRY_PORT=9091 != asserted --http-port 9090
exit=3
$ LOCK held by another owner, then run_all.sh --env target-b.env --ssh-port 2223
run_all: refusing: /Users/ronalbert/qnx-targets/qemu-aarch64le-b/LOCK is held by: refusal-test-holder
exit=4
LOCK owner still: refusal-test-holder
test lock archived
```

An earlier full run at `8b6c790` (identical except the summary's evidence column) also passed every suite: `logs/freeze/prelim-8b6c790/`.

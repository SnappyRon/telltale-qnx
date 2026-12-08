# Freeze runner (`telltale/qnx/test/run_all.sh`), round 3

Status: **ready for review.** Round 3 fixes Codex-2's R2-01..R2-05 (`docs/audits/CODEX-freeze-runner-review-r2.md`) and the contract SSE hang that round 2 introduced. tt/freeze has main @ c94e112 merged in. The latest full run on target B at `366b551` is **ALL PASS** (raw summary below).

```
telltale/qnx/test/run_all.sh --target b --ssh-port 2223 [--http-port 9091] \
    [--owner NAME] [--build] [--no-deploy]
```

- **One target name decides everything.** The SSH port, HTTP port, target directory (and so the LOCK) and guest hostname come from a fixed table. `tools/qemu/target-<name>.env` is loaded in a clean shell and must agree with the table. The runner checks:
  - that the guest's `hostname` matches;
  - that ssh and HTTP reach the same VM: a nonce file written over ssh must be served over HTTP, checked at the start and again at the end;
  - that the lock root is the account's home, so a different `TT_REAL_HOME` is refused.
- **Clean checkout only, with the build tied to the commit.** A deploy always builds fresh and writes `telltale/qnx/build/FREEZE_BUILD` (commit plus binary checksums). The 27 deployed files (15 binaries, 11 test scripts and `web/index.html`) must equal this checkout, and the binaries must equal that build. This is checked at the start and again after the suites. The page chip must equal the git sha, and the served page bytes must be unchanged at the end.
- **A suite passes only with exit 0 plus its expected evidence:**
  - its ordered PASS ids and its completion line(s);
  - no FAIL, ERROR or "skip" line;
  - for C5: all 4 scenarios with n=10, every flood loader served during the samples, and 10/10 in-flight web clients completed in both in-flight scenarios;
  - for the probe: chain-verified F1, an accepted control, P01..P31 each a structured HTTP 422, and the exact final counts;
  - for the button test: 13 ordered VERDICT PASS lines and its transcript.
- **Contracts must pass every row, with exact totals: live 24/0 and mock 23/0.** The rows tie each HTTP status to the body it should carry:
  - control 200 must be `ok:true`;
  - insight 200 must be an accepted insight, and insight 422 must carry nonempty reasons;
  - schema `minItems` is enforced.
- **The SSE row needs a real stream.** It must be HTTP 200 with `text/event-stream`, at least one event, and these event types:
  - live: insight, mode_request, crash, guardian_restart, obd and ledger_verify;
  - mock: fact, insight, obd, obd_request and refusal.

  A separate row requires every setup and trigger request to have its expected outcome.
- **HTTP isolation.** Requests ignore proxy settings and `~/.curlrc`, and never follow a redirect (the validator uses `redirect: 'manual'` and refuses 3xx). The mock never inherits the live variables. ssh ignores `~/.ssh/config`.
- **Lock.** The runner does `mkdir LOCK` and records its inode, sets the trap, then writes owner/token/since, checking each write. Before every stage the LOCK must still be the same directory with this run's token. Release moves only that directory, and happens before the final verdict, which records it. A lost or unreleased lock exits 6.
- **Logs.** Each run gets a new directory, `telltale/qnx/logs/freeze/<target>/<UTC time>-<sha>/`, written with noclobber. Exit codes: 0 all pass, 1 fail, 2 usage, 3 target assertion, 4 lock busy, 5 setup, 6 lock, 7 evidence write.

## Raw summary, target B, git 366b551 (`logs/freeze/b/20261208T183959Z-366b551/SUMMARY.txt`)

```
run_all: git 366b551 (dirty files under telltale/ tools/: 0), target b, env ~/Personal Projects/QNX-hackathon-worktrees/freeze/tools/qemu/target-b.env
run_all: ssh localhost:2223, http http://127.0.0.1:9091, lock ~/qnx-targets/qemu-aarch64le-b/LOCK (owner tt-qnx-principal-claude, token 20261208T183959Z-95738-14266525)
run_all: run directory telltale/qnx/logs/freeze/b/20261208T183959Z-366b551
setup identity: ssh localhost:2223 reaches guest 'qnx-cockpit-b'
setup build: exit 0, 0 diagnostics
setup build-manifest: native artifacts built at commit 366b551ba0166db519ad13afa22bb269cc2ce768
setup stop: deploy.sh --stop exit 0; pidin shows 0 /data/telltale processes
setup archive: archived to /data/telltale/archive-freeze-20261208T183959Z-95738-14266525:
setup deploy: Telltale running in QNX (locd + tt_httpd :9090 ready). (web built with TT_RELEASE=1)
setup manifest: 27 deployed files (15 binaries, 11 test scripts, web/index.html) = this checkout; the 15 binaries = the build of 366b551
binding start: http://127.0.0.1:9091/ served the token file just written over ssh localhost:2223 (HTTP 200)
deployed web build (page chip at http://127.0.0.1:9091/): 366b551 = git 366b551; served page bytes = telltale/web/dist/index.html
PASS run_ai (34 s) exit=0 | 14 PASS ids in order: A1|A2|A3|A4|A5|A6|A7|A8|A9|A10|A11|A12|A13|A14
PASS r4_probe_codex (3 s) exit=0 | F1 chain-verified, control accepted (200); P01..P31 each HTTP 422 with reasons; probe done control=accepted cases=31 rejected=31 accepted=0 errors=0
PASS run_r3fix (35 s) exit=0 | 7 PASS ids in order: R3A-07|R3A-06-mode|Q-DQ-cause-timeout|Q-DQ-cause-restart|R3A-06-obd|Q-DQ-last-crash|Q-DQ-ble-days
PASS run_g1_actions (7 s) exit=0 | 2 PASS ids in order: G1-01|G1-04
PASS run_c1 (165 s) exit=0 | 25 PASS ids in order: 1:|2:|3:|4:|5:|6:|7:|8:|9|1:|2:|3:|4:|5:|A1|A2|A3|A4|A5|A6|A6|1:|2:|3:|4:
PASS run_c5 (250 s) exit=0 | flood 4/4 loaders served, in-flight 10/10 + 10/10 clients completed; 4 scenarios x n=10 restarts: idle median=64.5; http_flood median=41.5; crash_in_flight median=73.5; verify_in_flight median=57.0; 
PASS run_m2 (16 s) exit=0 | 14 PASS ids in order: F1|F3|F4 + A-m1|B1|R3|B2|C1 + D6|C2|G0-04 / B-1 + N1|C8|B4.6|B4|B5|B6 + C4 + G1-C6
PASS run_proof (4 s) exit=0 | 1 PASS ids in order: PROOF-REPLAY:
PASS button_pty (63 s) exit=0 | 13 VERDICT PASS in order (B1|B2a|B2b|B2c|B3|B4|B6a|B6b|TB02-keys|CTRL-C|TB02-TSTP|TB02-QUIT|TB02-TERM), DONE fails=0
PASS contract_live (10 s) exit=0 | Total: 24 passed, 0 failed (24 checks in the summary)
PASS contract_mock (21 s) exit=0 | Total: 23 passed, 0 failed (23 checks in the summary)
binding end: http://127.0.0.1:9091/ served the token file just written over ssh localhost:2223 (HTTP 200)
manifest end: the 27 deployed files are unchanged
deployed web build after the suites: 366b551 (served page bytes unchanged)
lock released 2026-12-08T18:50:24Z -> ~/qnx-targets/lock-archive/qemu-aarch64le-b-LOCK-freeze-20261208T183959Z-95738-14266525
run_all: ALL PASS (target b, git 366b551, web 366b551, logs telltale/qnx/logs/freeze/b/20261208T183959Z-366b551)
```

Evidence lines quoted from the same run:

```
contract_mock.log:83:  SSE event types: fact=7 insight=8 mode=1 ledger_verify=1 disclosure=30 ble=1 obd=6 obd_request=2 refusal=6
contract_mock.log:86:Setup and trigger requests: 6/6 had their expected outcome
contract_live.log:84:  SSE event types: fact=3 insight=1 mode_request=4 disclosure=9 crash=2 obd=2 guardian_restart=1 obd_request=2 ledger_verify=2
contract_live.log:88:Setup and trigger requests: 11/11 had their expected outcome
run_c5.log:37:flood evidence: 4/4 loaders served during the http_flood samples (+405 +405 +420 +454 HTTP 200)
run_c5.log:50:in-flight evidence: crash_in_flight 10/10 web clients completed their request (web_client_exit=0)
run_c5.log:63:in-flight evidence: verify_in_flight 10/10 web clients completed their request (web_client_exit=0)
```

## Earlier runs, kept as history

- `logs/freeze/b/20261208T182922Z-59f3acd/`: everything passed except contract_live (23/1). The live SSE row expected a `mode` event, but QNX holds a loosening for the in-car confirm and emits `mode_request`. The required list now follows the observed stream.
- `logs/freeze/b/20261208T103407Z-c3fcd49/` (round 2): 10 suites passed; contract_live and contract_mock hung in SSE sampling. The cause was round 2's `redirect: 'error'` fetch wrapper (it hangs under Node 24). I killed the hang and the runner recorded both as FAIL (exit 143). Local repro: `contract-mock-hang-local.log`.
- `logs/freeze/b/refusals-args-r2.log`, `refusals-r2.log` and `refusals-r3.log` hold the argument, target and env-mismatch refusals (exit 2/3), the busy lock (exit 4), and the lost lock. A lost lock leaves the foreign or replaced LOCK untouched and exits 6 (r2) or 5 (r3, before the build-manifest lock check was added; it now exits 6).
- `logs/freeze/SUMMARY.txt` and the files around it (round 1, `--env` interface, `8e6510a`) are historical. They do not establish a pass for any later commit.

## Open (not in R2-01..05)

- FZ-02 partial: the probe does not yet require a case-specific reason for each 422, or F2/F3 to be present for the cases that use them.
- The release is an inode and token check followed by `mv`, so a tiny window remains between the two.
- Live SSE coverage is the six types above. The probe's fixed positive-control text is matched by `"accepted":true` in the response, not by a parsed shape.

# Feature-freeze runner review

**Reviewer** `tt-backup-codex-1` · **Baseline** `tt/freeze@8e6510a` · **Verdict** CHANGES REQUESTED

The runner can report ALL PASS after a silent or skipped suite, or when the R4 probe never receives actual referee verdicts. It can also lock one target while using another target's HTTP forwarding, silently replace earlier evidence and report an unknown or changing web build without failing.

Reviewed the pinned runner and its local dependencies. The runner was never executed. No SSH, HTTP, target, build, deploy, archive or suite was run. Only a local Bash 3.2 syntax check and an isolated shell argument check were executed.

## Findings

### FZ-01 · BLOCKER · Generic suite acceptance does not prove that the suite ran

`telltale/qnx/test/run_all.sh:156–169` records the SSH status, then sets `ok=0` on `[ "$rc" = 0 ] && ! grep -q '^FAIL' "$f"`. It counts PASS lines after deciding success and uses the result only in the summary. An empty remote command that exits zero produces only the runner's synthetic header and exit line. It has no `^FAIL` and still passes. A suite that prints a skip message or incomplete positive output and exits zero can also pass. For example, `telltale/qnx/test/run_c1.sh:296–302` distinguishes regression-skip output from full completion. The pinned runner does not pass the skip option, but its verdict logic cannot detect that outcome if the installed suite skips or differs from the local version.

`run_all.sh:193–202` requires a contract total suffix of zero failures, with no positive count or expected-case validation. A zero-test or reduced suite can be accepted. The validator computes the total from the cases it actually added (`telltale/web/scripts/validate-contract.ts:678–703`). The runner schedules live contract checks only. The R4 evidence inventory also lists a separate mock contract run, so the required freeze manifest needs to state explicitly whether mock is in scope (`telltale/qnx/test/R4_RESULTS.md:24–25`).

Require a successful process exit and per-suite completion evidence, including expected test IDs or counts, with an explicit failure on skips. For the C5 timing suite use its completion marker and required scenarios/sample counts, since it does not print ordinary PASS lines (`telltale/qnx/test/run_c5.sh:71`). Require all manifest entries to report a verdict and a complete positive live-contract total.

### FZ-02 · BLOCKER · R4 probe counts transport and wrong-state failures as evidence

`run_all.sh:174–178` accepts an exit-zero run with zero lines starting `ACCEPTED` and exactly 31 starting `REJECTED`. But `telltale/qnx/test/r4_probe_codex.sh:7–9,41` does not require a valid signed F1 snapshot and treats **any status other than 200** as a rejection. Transport errors, gate failures or server errors can count as referee passes. A missing F1 can also make a weak referee reject every sentence for missing facts. The R4 evidence explicitly records an earlier all-rejected run as invalid for precisely that reason (`telltale/qnx/test/R4_RESULTS.md:31–34`).

Use a successful positive control, insist on a present chain-verified F1 and require a structured expected refusal for every negative case. Treat transport and unexpected HTTP status as errors. Exit nonzero for incomplete evidence. Target only the expected negative cases with appropriate status/reason expectations.

### FZ-03 · BLOCKER · The SSH assertion does not bind the HTTP port and lock directory to the same target

`run_all.sh:55–76` clears inherited target values and checks the sourced SSH port against `--ssh-port`. It only requires the HTTP port and target directory to be nonempty, and checking `--http-port` is optional. Even if supplied, it equates the flag to the file value without validating the target tuple. SSH goes through `tools/qemu/ssh.sh:8,15–17`; the lock is based on the independent directory (`run_all.sh:79–82`); the contract and chip use the separate host HTTP port (`run_all.sh:75,147,193–197`). The button harness validates the SSH option and constructs its HTTP endpoint separately (`telltale/qnx/test/button_pty.exp:13–27,42–47`). A stale or mixed env can direct mutating contract/button requests to a different VM or take a different VM's lock. The shipped B and C files have internally consistent tuples (`tools/qemu/target-b.env:4–8`, `target-c.env:3–7`), but the runner does not enforce that consistency.

Also, `validate-contract.ts:200–201,221,513–521,583–599` relies on Fetch's default redirect handling, so the initial loopback URL is not the complete destination restriction. SSH inherits user configuration because `tools/qemu/config.sh:12–17` supplies no isolated config and disables strict host-key checking. That is secondary to the direct tuple mismatch.

Validate the asserted SSH port, HTTP forward and canonical lock directory against the same trusted target definition before side effects. Check the actual transport identity when available. Refuse redirects in freeze HTTP consumers and keep SSH transport strictly tied to the approved loopback forward.

### FZ-04 · MAJOR · Lock acquisition is atomic, but ownership checks are incomplete

`run_all.sh:79–90` correctly calls `mkdir "$lock"` and exits before installing the trap on acquisition failure. After success it installs the EXIT trap, then writes the owner and since files at lines 91–92 without checking either write. The ownership check at line 93 matches only the owner string, which defaults to the same value for all invocations. `run_target()` checks it at line 158, but setup, the R4 probe, button and live contract bypass that check (lines 115–143,174–178,182–202). The EXIT handler moves the lock path unconditionally at lines 84–87. If the original lock was removed or replaced, cleanup can archive the successor's lock. The timestamp-only archive name is also not collision-safe.

Create a unique lock acquisition token and check metadata writes. Recheck that token before each mutating stage and during cleanup, and archive only the lock that this invocation acquired. Fail closed on lost ownership. Use a unique archive destination and surface release failures.

### FZ-05 · MAJOR · Logs are silently overwritten and can collide across targets

`run_all.sh:35,95–101` chooses a worktree-wide `logs/freeze` directory and truncates `SUMMARY.txt`. The shell redirects suite logs with `>"$f"` at lines 160,175,187 and 199. The button also receives a reused transcript path at line 185. Reruns silently replace evidence. Runs against different targets from the same worktree hold different target locks and can write the same paths concurrently. One run can then read another run's exit marker or verdict count. Directory creation and summary writes are unchecked, and the final status depends on `fails` rather than successful evidence writes (`run_all.sh:95–101,207–208`).

Preserve a run-specific evidence directory or refuse an existing output set unless the caller explicitly chooses to archive it. If retaining the exact canonical path, pair the target lock with exclusive ownership of that output set. Write and parse only the current run's logs and abort on evidence I/O failures.

### FZ-06 · MAJOR · The runner does not enforce web build identity or stability

`run_all.sh:146–149` does fetch the page from the configured HTTP forward. The value comes from deployed page bytes when extraction succeeds. `telltale/web/vite.config.ts:8–21,77–84` embeds web Git metadata at build time, and `telltale/web/src/components/TopBar.tsx:234–236` puts that metadata in the build chip/title. The separately printed `git $sha` is local `git rev-parse` (`run_all.sh:97,104`). It identifies neither the target's native binaries nor the tested bundle by itself.

The first probe falls back to `unknown`, and the last probe displays the second result without comparing it to the first (`run_all.sh:147–149,204–208`). A missing or changing label can still leave the run green. Neither label is tied to the SSH peer or expected release web artifact. The checksum list at lines 131–142 omits the web asset, most suite scripts and some deployed binaries, and is skipped entirely with `--no-deploy`. It also ignores the status of the remote checksum invocation and local checksum pipelines. Absence of expected rows is not verified independently.

Fail on missing, invalid or changed web identity. Bind the host HTTP and SSH views to one target and distinguish local checkout metadata, deployed web metadata and deployed native manifest. Require verified output for all required binaries, scripts and the served web asset. With `--no-deploy`, record the existing target versions and require the expected version for a freeze pass.

### FZ-07 · MAJOR · Setup continues after a failed stop and can mask dependency failures

`run_all.sh:115–126` invokes `deploy.sh --stop` without testing its exit status. Since the runner uses `set -uo pipefail`, a stop failure falls through to the archive command. The recorded marker is the archive SSH command's status, so the runner can move live runtime state or acknowledge setup even though the stop failed. Similarly, the host dependency install at lines 196–198 can fail and the script still invokes the contract validator. Only the last exit status is logged.

Require success at each setup step before the next side effect. In particular, stop and verify the target processes are down before moving state. Treat a required dependency installation or checksum failure as setup failure and leave the raw evidence intact.

### FZ-08 · MINOR · Missing option values can hang on Bash 3.2

`run_all.sh:41–50` uses `${2:-}` followed by unguarded `shift 2` for value-taking flags. Local Bash 3.2 returned status 1 and left one argument in the parser for an isolated missing-value check. Inside the loop, the runner sees the same flag again because it does not enable errexit. The existing-file check at line 52 also applies to the original path, while a slash-free `source "$env_file"` at line 58 can search PATH. The file's execution status is unchecked and the script sources it even when no port assertion is supplied.

Validate that every option has a value and validate the asserted port before sourcing. Resolve the checked configuration to a canonical path before loading it and require the load to succeed. Keep the comparison against the file-provided port.

## Checks that passed

- **Target argument comparison on well-formed input.** `run_all.sh:52,55–70,74` requires an existing env file, unsets inherited target selection fields, rejects a missing or nonnumeric SSH assertion after loading the env, and exits on a mismatch. The argument-parser and cross-transport qualifications are in FZ-03/FZ-08.
- **Atomic acquisition sequence.** `run_all.sh:79–90` uses one atomic `mkdir` and sets the trap only after that succeeds. The ownership lifetime is the distinct issue in FZ-04.
- **Bash 3.2 syntax.** The pinned file passed `/bin/bash -n` on GNU Bash `3.2.57(1)-release` for macOS. The functions, array expansion, substitutions and arithmetic used here are compatible with Bash 3.2 syntax. The missing-argument loop is a logic defect, and no target-dependent runtime behavior was exercised.
- **No external `timeout` utility.** No call to `timeout` or `gtimeout` appears in the runner. `curl --max-time` is a curl option (`run_all.sh:147,205`), `ConnectTimeout` is an SSH option (`tools/qemu/config.sh:16`), and the expect timeout at `button_pty.exp:27` is its own setting. This does not establish a finite overall deadline for the SSH suite commands.


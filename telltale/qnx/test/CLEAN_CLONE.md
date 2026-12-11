# Clean-clone rehearsal (pre-freeze, Dec 9)

I followed only the root `README.md` and `SETUP.md`, the way a new judge would, starting from a clone of local `main` @ `5c26123`. The build and the deploy went to **target B** (`tools/qemu/target-b.env`, ssh 2223, http 9091), under B's lock. Target A was not touched. The docs were not changed; this file only reports what I found. Raw log: [`logs/prefreeze/clean-clone.log`](logs/prefreeze/clean-clone.log).

## Result

Once two problems were worked around (issues 1 and 8), the README path works end to end.

| README step | Result |
|---|---|
| 1. `tools/qemu/build-image.sh` | Worked. I pointed `QNX_TARGET_DIR` at a scratch directory so the running A and B disks were not overwritten. It produced `ifs.bin` and `disk-qemu.vmdk`. |
| 2. `tools/qemu/run.sh` | B was already up, and the script correctly said "QNX is already running … Nothing to do." `ssh.sh 'uname -a'` returned `QNX qnx-cockpit-b 8.0.0 … aarch64le`. |
| 3. `tools/qnx-docker.sh 'make -C telltale/qnx'` | Worked, exit 0 with 0 diagnostics, **but only from a clone under `$HOME`** (issue 1). |
| 4. `telltale/qnx/deploy.sh` | Worked, exit 0: `npm ci` (0 vulnerabilities), web built, "Telltale running in QNX". |
| 5. Dashboard | `http://localhost:9091/` returned HTTP 200, 187355 bytes, chip `dashboard build 5c26123`; `/api/state` reported `"source":"qnx","mode":"unfollow"`. |
| 6. `ssh.sh 'cat /dev/location-ctl'`, `deploy.sh --stop` | Both worked (`mode=unfollow …`, "Telltale stopped."). I then started Telltale again so B is left running. |
| Mock: `npm ci`, `npm run build`, `npm run mock` | Worked, but only on a non-default port (issue 8). With `PORT=8088`, `/api/state` returned `"source":"mock"` and `/` returned HTTP 200. |

Two of these steps were rehearsal-only and are not in the docs: I archived B's runtime state before deploying, to simulate a fresh image, and I redeployed at the end.

## Doc issues (15)

| # | Where | Kind | Issue (what a new judge hits) |
|---|---|---|---|
| 1 | README Build & Run, step 3 | **Missing (blocking)** | The clone must live under `$HOME`, because `tools/qnx-docker.sh` mounts only `$HOME` into the build container. From a clone in `/private/tmp/...` the documented command fails with `make: *** telltale/qnx: No such file or directory.` (observed). No doc says this. |
| 2 | README prerequisites | Missing | They say only "QNX SDP 8.0 installed at `~/qnx800`, Docker". They don't say that `qcc` works only after the licence has been activated for the fixed `qsc-linux` container identity (SETUP step 3, `tools/qsc-linux/qsc.sh`). They also don't say Docker must run `linux/amd64` (Rosetta). Without these, step 3 fails with "license check failed". |
| 3 | README prerequisites | Missing | No Node.js version is given. `npm run mock` and the contract validator run `.ts` files directly with `node` (type stripping), which needs a recent Node; I tested 24.12. |
| 4 | README step 1 | Missing | Side effects that aren't stated: it creates `~/.ssh/qnx_qemu_ed25519` and `~/qnx-targets/qemu-aarch64le`, and it rebuilds with `--clean`, so re-running it on an existing target wipes that target's disk, including everything deployed to it. |
| 5 | README step 2 | Ambiguous | There is no ready signal (how long boot takes, or how to check it is up, e.g. `tools/qemu/ssh.sh 'uname -a'`). Steps 3–6 need a second terminal; that is only implied. |
| 6 | `tools/qemu/run.sh` message (seen while following README step 2) | Wrong | When QNX is already running it prints `Deploy code: tools/qemu/deploy-core.sh`, which is the old `qnx_core` deploy. The README's deploy is `telltale/qnx/deploy.sh`. |
| 7 | README step 5 | Ambiguous | "for the default target" hints at other targets, but neither doc explains them or how ports are chosen (`target-b.env`/`target-c.env`, `QNX_TELEMETRY_PORT`). |
| 8 | README "Run the Local Mock Dashboard" | **Wrong/collides** | It uses the same `http://localhost:9090` as the QNX dashboard. When the QEMU forward holds `127.0.0.1:9090`, the mock still starts, and on this Mac `localhost:9090` answered from the mock, so you can't tell which one you are seeing. The mock honours `PORT`, but the docs don't mention it. On this Mac 8080 also belongs to the Operator's mock, so the rehearsal used `PORT=8088`. The default port can collide. |
| 9 | SETUP.md intro | Missing | It is the owner's personal checklist ("Your machine: Apple M5 … Already installed: Homebrew, Python 3, git, Herdr, QEMU …"). There are no install steps for Homebrew, QEMU (`brew install qemu`) or Node, which the README requires. |
| 10 | SETUP.md "How the pieces fit" | Wrong | The diagram is stale: it shows a `qnx-build` container (the build uses `qsc-linux`) and "Your SwiftUI cockpit app" (the dashboard is web, served by `tt_httpd` on QNX). |
| 11 | SETUP.md step 3 | Ambiguous | Two procedures appear as steps: the Linux-QSC-in-Docker path that worked, and the "original plan" with the macOS QSC, which the text says can't install SDP 8.0. The "QNX Software Center 2.0.4 – Linux Hosts" download isn't linked, and the doc doesn't say where the licence key that `qsc.sh sdp` asks for comes from. |
| 12 | SETUP.md step 4 | Wrong/conflicting | It presents cloning and running the third-party `evaaliya/qnx-macos-qemu` `./scripts/up.sh` (about 30 min Docker build) as "the quickest working path". That conflicts with the README's own `tools/qemu/*` scripts, so a judge may do both. |
| 13 | SETUP.md step 5 | Outdated | It asks you to add `hostfwd=…9090` to "the repo's run script", but `tools/qemu/run.sh` already forwards it. The `python3` and `scp` hello-world checks are development notes, not judge steps. |
| 14 | SETUP.md step 6 | Wrong | `docker exec -it qnx-build bash` targets no container that exists (builds use a `--rm` `qsc-linux` container through `tools/qnx-docker.sh`). The Herdr and Claude Code pane layout is internal. |
| 15 | SETUP.md steps 2 and 7 | Ambiguous/internal | Step 2 says "(it asks for your password, which Claude can't type)". Step 7's checklist refers to a README section "Where QNX is used", but the actual heading is "QNX APIs Used". |

## Outside the count

- **Wording rule:** "kernel-verified" appears in the README at lines 3, 20, 22, 53, 69 and 100. The standing rule keeps that phrase out of the README and the video.

## TASK 1 (same branch): freeze runner on target C at main 5c26123

`run_all.sh --target c --ssh-port 2224 --http-port 9092`: **ALL PASS**. Logs: `telltale/qnx/logs/freeze/c/20261209T101057Z-5c26123/`. Afterwards C was left clean: runtime state archived to `/data/telltale/archive-prefreeze-clean-1796811699`, `tt_super` restarted, `mode=unfollow`, chip 5c26123 ([`logs/prefreeze/c-left-clean.log`](logs/prefreeze/c-left-clean.log)).

## Incident during the rehearsal

My first mock cleanup used `pkill -f "mock/server"`. That matches any node mock server, so it also stopped the Operator's mock on 8080; the Captain restarted it. The PORT=8088 rerun stopped only the one process listening on 8088 whose working directory was the clone. The Operator's mock (pid 75825, :8080) was left running.

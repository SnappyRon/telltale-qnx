# Telltale

[![CI](https://github.com/SnappyRon/telltale-qnx/actions/workflows/ci.yml/badge.svg)](https://github.com/SnappyRon/telltale-qnx/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Connected-car location access can be misused to follow someone. Telltale is a QNX 8.0 prototype that shows where simulated vehicle data goes and lets the driver cut off the simulated carmaker client with Unfollow. Signed records show what Telltale recorded during that Unfollow window, and a separate local simulated SOS client can still receive a fix after a crash signal. A telltale is a dashboard warning lamp.

**Why QNX.** Location, OBD-II and Bluetooth data are served through `/dev/*` resource managers that decide per caller, using the user ID supplied by the QNX kernel. Each service is a separate process under a supervisor that receives QNX process-death pulses and restarts crashed children. The crash-to-SOS path runs at a higher `SCHED_FIFO` priority than routine work. In the emulated QEMU SOS study, the worst crash-to-in-memory release time was **86 µs** with one FIFO-34 busy loop, and in the emulated target C freeze run, guardian restart times ranged from **32 to 141 ms** across 40 trials (see [Why a real-time OS](#why-a-real-time-os)).

**Demo video:** [youtu.be/5wTmfV5eI_c](https://youtu.be/5wTmfV5eI_c) · **Evidence:** [docs/evidence/PUBLIC-EVIDENCE.md](docs/evidence/PUBLIC-EVIDENCE.md) · **QNX version:** QNX Neutrino 8.0 (QNX SDP 8.0, QNX Everywhere non-commercial license) · **Target:** QEMU `aarch64le` (`qemu-system-aarch64`, TCG software emulation) via `mkqnximage` · **Toolchain:** `qcc -Vgcc_ntoaarch64le` inside the `qsc-linux` Linux Docker container (see [SETUP.md](SETUP.md))

![Telltale dashboard in Sharing mode, served live from QNX 8.0](telltale/web/screenshots/live-qnx-sharing.png)

*Captured from the dashboard served by QNX 8.0 in QEMU (`LIVE · QNX` badge, top right); sensor inputs are simulated.*

## Try it in 2 minutes (no QNX needed)

This runs the dashboard against a local mock of the QNX API, with simulated data. It needs **Node.js 24** with `npm` (`nvm use` picks it up from [.nvmrc](.nvmrc)).

```bash
cd telltale/web
npm ci
npm run build
npm run mock
```

Expected output from the last command: `[telltale-mock] Listening on http://localhost:8088 + static dist/ from …/telltale/web/dist`. Open `http://localhost:8088`; the top bar shows `MOCK DATA`. Stop the mock with `Ctrl-C`. The mock uses port 8088 by default so it does not collide with the QNX dashboard on 9090; set `PORT` to use another port.

Optional checks, from the same folder:

- `npm run contract` validates every mock endpoint and event against [the API contract](telltale/contract/README.md). Expected last line: `Total: 23 passed, 0 failed`.
- `npm run verify` runs the browser acceptance checks in headless Chrome (set `CHROME_PATH` if Chrome is not found). Expected last line: `=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===`.

The same checks run in [CI](.github/workflows/ci.yml), together with the AI explainer's tests and a host check of the HMAC-SHA256 code against three RFC 4231 test vectors.

## Run on QNX 8.0

These instructions are for macOS on Apple Silicon, which is the host they were tested on.

Prerequisites (see [SETUP.md](SETUP.md) for full installation steps):

- **Clone & target directory location**: The build container mounts the selected home directory, normally `$HOME`. Keep the checkout and the QEMU target directory under that directory, including when setting `QNX_TARGET_DIR` (clones outside `$HOME`, such as `/tmp` or `/private/tmp`, will fail at step 3).
- **Host tools**: Homebrew (macOS), QEMU (`brew install qemu`, providing `qemu-system-aarch64`), Docker Desktop with `linux/amd64` support (Rosetta enabled on Apple Silicon), and **Node.js 24** with `npm` (tested on Node.js 24.12; required because `npm run mock` and the contract scripts run `.ts` files directly with Node type stripping).
- **QNX SDP 8.0 & licence activation**: QNX SDP 8.0 installed at `~/qnx800` with its QNX Everywhere licence activated for the fixed `qsc-linux` container identity via `tools/qsc-linux/qsc.sh` (see [SETUP.md](SETUP.md) Step 3). Without container-identity activation, `qcc` fails with `license check failed`.

Run these commands from the repository root. The default target is A (SSH 2222, dashboard 9090). To use B (SSH 2223, dashboard 9091), run `source tools/qemu/target-b.env` from the repository root in **both** terminals before using the target scripts. For C (SSH 2224, dashboard 9092), use `source tools/qemu/target-c.env` in both terminals. Use the selected dashboard port throughout.

1. **Build the QNX 8.0 `aarch64le` QEMU image** (once per target):
   ```bash
   tools/qemu/build-image.sh
   ```
   Expected: the script lists `ifs.bin` and `disk-qemu.vmdk` and ends with `Image built in <target dir>/output. Boot it with tools/qemu/run.sh`.
   *Side effects*: Creates `~/.ssh/qnx_qemu_ed25519` (if not already present) and writes `ifs.bin` and `disk-qemu.vmdk` under `~/qnx-targets/qemu-aarch64le` (override with `QNX_TARGET_DIR`, kept under the mounted home directory). Because `mkqnximage` runs with `--clean`, re-running this script against an existing target directory wipes that target's disk and anything deployed to it.
2. **Boot QNX in QEMU** (keep this terminal open; quit QEMU with `Ctrl-A` then `X`):
   ```bash
   tools/qemu/run.sh
   ```
   Boot takes roughly 15–30 seconds under TCG emulation. Open a **second terminal** for steps 3–6 (if using B or C, run the same `source tools/qemu/target-*.env` command there first) and verify QNX is reachable over SSH:
   ```bash
   tools/qemu/ssh.sh 'uname -a'
   ```
   Expected: output similar to `QNX qnx-cockpit 8.0.0 ... aarch64le`.
3. **Cross-compile Telltale inside the `qsc-linux` Docker container** (from your clone under `$HOME`):
   ```bash
   tools/qnx-docker.sh 'make -C telltale/qnx'
   ```
   Expected: one `qcc -Vgcc_ntoaarch64le …` line per file, no warnings (the build uses `-Werror`), exit status 0, and 15 programs in `telltale/qnx/build/`.
4. **Build the web UI, deploy to QNX, and start `tt_super`**:
   ```bash
   telltale/qnx/deploy.sh
   ```
   Expected last line: `Telltale running in QNX (locd + tt_httpd :9090 ready).`
5. **Open the dashboard** served directly by `tt_httpd` on QNX (default target A):
   ```text
   http://localhost:9090
   ```
   For the target selected above, open `http://localhost:<QNX_TELEMETRY_PORT>`. Expected: the dashboard loads, and `/api/state` reports `"source":"qnx"`.
6. **Inspect or stop Telltale on QNX**:
   ```bash
   tools/qemu/ssh.sh 'cat /dev/location-ctl'
   telltale/qnx/deploy.sh --stop
   ```
   Expected: a status line starting with `mode=` (for example `mode=sharing sos_released=0 …`), then `Telltale stopped.`
7. **Optional: rerun the on-target evidence suites.** `telltale/qnx/test/run_all.sh` runs every suite behind [the public evidence](docs/evidence/PUBLIC-EVIDENCE.md) against one target. It supports **only targets B and C** (target A is refused), so boot B or C first (steps 1–2 with the matching `target-*.env`). The checkout must be clean, and the script needs `expect` on the Mac. By default it stops Telltale on that target, archives its runtime state, rebuilds and redeploys before running the suites.
   ```bash
   telltale/qnx/test/run_all.sh --target c --ssh-port 2224 [--http-port 9092] [--owner NAME] [--build] [--no-deploy]
   ```
   `--ssh-port` is required and must match the target (B: 2223, C: 2224); `--http-port` is an optional second check (B: 9091, C: 9092). `--no-deploy` tests what is already deployed, which must match this checkout. Expected: one `PASS <suite>` line per suite, ending with `run_all: ALL PASS (target c, git <sha>, web <sha>, logs telltale/qnx/logs/freeze/c/<UTC time>-<sha>)`. Raw logs go to a new directory under `telltale/qnx/logs/freeze/<target>/`. Exit status 0 means all suites passed.

**Troubleshooting:** `license check failed` means the licence is not activated for the `qsc-linux` container identity ([SETUP.md](SETUP.md) Step 3); `make: *** telltale/qnx: No such file or directory` means the clone is outside `$HOME`; if `ssh.sh` cannot connect, wait for the boot to finish and check that the same `target-*.env` is sourced in both terminals.

**Native Linux host (untested):** with QNX SDP 8.0 installed and licensed on the Linux host itself, the Docker wrapper is not needed. Build with `source ~/qnx800/qnxsdp-env.sh && make -C telltale/qnx`, and build the image by running `mkqnximage` directly with the options in [tools/qemu/build-image.sh](tools/qemu/build-image.sh). This path has not been tested for this project.

## Where the QNX-specific code is

| File : function | QNX API | What it does |
| --- | --- | --- |
| [`locd.c` : `attach_devices()`](telltale/qnx/src/locd.c#L1701) | `resmgr_attach()`, `iofunc_attr_init()` | Attaches `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger` and `/dev/location-confirm` as resource managers |
| [`ipc.c` : `tt_client_uid()`](telltale/qnx/src/ipc.c#L7) | `ConnectClientInfo()` | Gets the caller's effective user ID supplied by the QNX kernel, for per-caller access decisions |
| [`crashd.c` : `send_crash()`](telltale/qnx/src/crashd.c#L11) | `MsgSendPulsePtr()`, `ClockCycles()` | Sends the priority-40 crash pulse carrying a `ClockCycles()` timestamp |
| [`locd.c` : `release_sos()`](telltale/qnx/src/locd.c#L1473) | `ClockCycles()`, `MsgSendPulse()` | Releases the simulated SOS fix and samples `ClockCycles()` |
| [`tt_super.c` : `arm_death_pulses()`](telltale/qnx/src/tt_super.c#L753) | `procmgr_event_notify()`, `MsgRegisterEvent()` | Subscribes to QNX process-death pulses so the supervisor can restart crashed children |

On-target evidence for these paths: [held cloud descriptor refused and in-car console confirmation](docs/evidence/PUBLIC-EVIDENCE.md#held-descriptor-and-console-confirmation), [50 refused simulated cloud retries](docs/evidence/PUBLIC-EVIDENCE.md#sub-millisecond-sos-and-separate-retry-test), [emulated crash-to-SOS timings](docs/evidence/PUBLIC-EVIDENCE.md#crash-pulse-timing-trace), [40 emulated guardian restart measurements](docs/evidence/PUBLIC-EVIDENCE.md#guardian-recovery-across-40-restarts), and [QNX rejection and acceptance of referee fixtures](docs/evidence/PUBLIC-EVIDENCE.md#referee-acceptance-and-rejection) (checked by [`detect.c:g_check()`](telltale/qnx/src/detect.c#L976)). The full API inventory, with every call site, is in [docs/README-QNX-APIS.md](docs/README-QNX-APIS.md).

---

## Problem and potential impact

Abusive partners have used connected-car apps to track victims. [Kashmir Hill, “Your Car Is Tracking You. Abusive Partners May Be, Too.”, The New York Times, December 31, 2023](https://www.nytimes.com/2023/12/31/technology/car-trackers-gps-abuse.html).

California SB 1394, signed September 27, 2024 (Chapter 655, Statutes of 2024), requires covered automakers to provide an in-vehicle way to immediately disable connected-vehicle location access. SB 719 (2026) later revised the implementation timeline. [SB 1394](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202320240SB1394), [SB 719](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB719).

An in-car disable control could help carmakers address those requirements and earn drivers’ trust.

---

## What It Does

- **Three privacy modes (`Sharing`, `Discreet`, `Unfollow`)**:
  - **Sharing**: Sharing gives the simulated cloud client exact location. Navigation stays exact in each mode, and the insurer client receives speed only.
  - **Discreet**: Reduces the simulated cloud client to city-level location; navigation stays exact, and the insurer client receives speed only.
  - **Unfollow**: Denies new opens from the simulated cloud client and returns `EACCES` on old cloud handles; navigation stays exact, and the insurer client receives speed only. Simulated SOS is a separate flow.
- **Signed receipt ledger**: Records signed disclosure leases, refusal summaries, mode changes, and request outcomes in a tamper-evident HMAC-SHA256 ledger exposed read-only at `/dev/location-ledger` and verifiable on demand. Simulated SOS can release even if receipt storage is unavailable.
- **Tracker and port-device findings**:
  - A simulated Bluetooth scanner (`/dev/ble`) reports unknown tag sightings across trips and days.
  - An OBD-II gateway (`/dev/obd`) mediates port queries by OS-checked caller UID, flags unknown dongles requesting GPS data, and accepts `block` from the dashboard service (UID 200) or trusted root. The dashboard requests unblock through the confirmation flow. Direct gateway unblock requires trusted root.
  - A dedicated pattern detector (`tt_detect`) exposes structured facts (`/dev/detect`) — combining verified ledger facts with BLE and OBD simulator counters — and accepted insights (`/dev/detect-insights`) for the driver UI.
- **In-car confirmation**: Tightening privacy takes effect immediately. Loosening privacy (for example, moving from `Unfollow` to `Discreet` or `Sharing`, or unblocking a blocked OBD device) is held pending for 15 seconds and only commits when confirmed from the in-car console control (`TT_HMI`, OS-checked effective UID 205) via `/dev/location-confirm` (`tt_button` or `ttctl confirm`). Unconfirmed requests expire automatically on a kernel timer.
- **Screen and QNX X-ray.** Screen shows the active privacy mode, pending confirmations, receipts, and tracker and port findings. On the QNX target, X-ray shows live disclosure and refusal counts, referee verdicts, emulated SOS and restart timings, the guardian PID, and signed receipt entries and chain verification. The process and device map uses fixed labels for the configured role UIDs and `SCHED_FIFO` priorities.

---

## Architecture Summary

Telltale runs as isolated C processes under a `SCHED_FIFO` supervisor (`tt_super`) on QNX 8.0 (`aarch64le`). `tt_super`, `locd`, and `obd_gw` run as root (with `locd` and `obd_gw` denying and locking root-domain abilities after setup), while non-root services drop to dedicated role UIDs (`200`–`291`). Selected services restrict their QNX abilities after startup:

- **`tt_super`** (UID 0, FIFO 30): Spawns and supervises 13 direct child processes, receives `PROCMGR_EVENT_PROCESS_DEATH` pulses on a private channel (reaping children and respawning with backoff on rapid repeated deaths), and serves web control requests on a separate `SCHED_OTHER` (priority 10 base) thread with default message-driven priority inheritance.
- **`locd`** (UID 0, FIFO 25 dispatch base, FIFO 40 crash thread): QNX resource manager owning `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger`, and `/dev/location-confirm`; receives GNSS fixes on `telltale_gnss` and crash pulses on `telltale_locd`.
- **`crashd`** (UID 260, FIFO 40) & **`tt_client` (`sos`, UID 240, FIFO 35)**: `crashd` sends a priority-40 `MsgSendPulsePtr()` crash pulse; `locd`'s FIFO-40 crash thread wakes the reply-blocked SOS waiter and defers crash-path filesystem logging, and `tt_client` (`sos`) receives the reply.
- **`obd_gw`** (UID 0, FIFO 22), **`obd_sim`** (UIDs 270/271), **`ble_sim`** (UID 280), **`gnss_sim`** (UID 250, FIFO 20): Resource-manager OBD-II gateway and simulated vehicle/tracker sources.
- **`tt_detect`** (UID 290, plus forked HMAC key-holding verifier at UID 291): Resource manager owning `/dev/detect`, `/dev/detect-insights`, and `/dev/detect-verify`, with both domains denied and locked via `procmgr_ability()`.
- **`tt_httpd`** (UID 200): Serves the static web dashboard from `/data/telltale/web` and `/api/*` HTTP + SSE endpoints on port `9090`.

---

## Why a real-time OS

The crash path runs at a higher fixed priority than routine work, so the QNX scheduler can give it CPU time while lower-priority tasks are busy. In the emulated QEMU SOS study, the worst crash-to-in-memory release time was **86 µs** with one FIFO-34 busy loop and **62 µs** with two, over 20 trials per condition. The worst crash-to-SOS-client time across those 40 trials was **62,067 µs**. In the separate emulated target C freeze run, guardian restart times ranged from **32 to 141 ms** across 40 trials. [SOS timing under load](docs/evidence/PUBLIC-EVIDENCE.md#sos-timing-under-load), [guardian restart measurements](docs/evidence/PUBLIC-EVIDENCE.md#guardian-recovery-across-40-restarts).

---

## QNX APIs Used

The full inventory of QNX-specific interfaces and the POSIX support calls, with the `file:function` call sites in `telltale/qnx/src/` and `telltale/qnx/include/`, is in [docs/README-QNX-APIS.md](docs/README-QNX-APIS.md). The exact matching source lines are in [docs/README-QNX-APIS-evidence.md](docs/README-QNX-APIS-evidence.md). The table [Where the QNX-specific code is](#where-the-qnx-specific-code-is) above lists the five main entry points.

---

## Honest Scope & Limitations

- **Simulated vehicle inputs**: GNSS fixes (`gnss_sim`), Bluetooth tracker sightings (`ble_sim`), and OBD-II scanner/dongle traffic (`obd_sim`) are software simulators running as separate QNX processes; no physical CAN, OBD-II, BLE, or GNSS hardware is attached.
- **Simulated Emergency SOS**: Crash-triggered SOS delivery is a local simulated client (`tt_client sos`) receiving the fix over QNX IPC inside the QEMU target, not an external cellular eCall dispatch.
- **Emulated QEMU timings**: Crash-to-SOS and guardian recovery timings are emulated in QEMU with TCG and vary by run. The [target C freeze restart](docs/evidence/PUBLIC-EVIDENCE.md#guardian-restart-trace) is one measured example.
- **Prototype scope:** Telltale is for demonstration and evaluation in QEMU.
- **Location path in a real vehicle:** this prototype decides access per caller, using the user ID QNX reports for each client of `/dev/location`. In a production vehicle the GNSS source itself would also have to be reachable only by `locd` (for example through QNX security policies or path-space restrictions), so that every consumer, including a telematics unit, reads through `/dev/location`. That restriction is not part of this prototype.
- **Demo controls:** the dashboard's fault-injection buttons (crash signal, kill the guardian, tamper test on a copy of the log) exist to run the demo; they are not meant for a production build.
- **Demo video audio:** the narration uses the entrant's own voice; the sound design was synthesised in code. No third-party music is used.
- **Bounded AI wording**: QNX referees candidate AI wording. The optional host explainer uses the Google Gemini API with `gemini-3.5-flash-lite` by default. Only counts and fixed labels are sent. Free-tier prompts may be used by the provider. QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

AI-assisted development: Telltale was built with AI coding agents (Claude, Codex, Gemini) working under the entrant's direction. The entrant chose the problem and product direction, approved the scope and key decisions, set up and ran the QNX 8.0 targets, reviewed the results, and the demo narration uses the entrant's own voice. The video's 3D opening was rendered procedurally in Blender by an AI agent; it is labelled as an illustration. AI agents wrote most of the code, tests and documentation. The technical claims are backed by on-target tests whose raw logs are committed in this repo.

---

## Licence

Released under the **MIT License**. See [LICENSE](LICENSE).

---

## Third-Party Notices & Acknowledgements

- No runtime requests to external CDNs, map tiles or hosted font services. The bundle includes the locally served OFL fonts (`Barlow`, `Barlow Condensed`, and `JetBrains Mono`; license texts in [telltale/web/public/fonts/OFL-Barlow.txt](telltale/web/public/fonts/OFL-Barlow.txt) and [telltale/web/public/fonts/OFL-JetBrainsMono.txt](telltale/web/public/fonts/OFL-JetBrainsMono.txt)) and MIT `preact` listed in [telltale/web/THIRD_PARTY_NOTICES.md](telltale/web/THIRD_PARTY_NOTICES.md).
- The QEMU launch flags and the `sshd-auth` image fix adapt the Apache-2.0 `qnx-macos-qemu` project. See the upstream attribution in the [image build script](tools/qemu/build-image.sh).
- QNX SDP 8.0 is used under the free QNX Everywhere non-commercial license. No QNX binaries are included in this repository; build them with your own license.

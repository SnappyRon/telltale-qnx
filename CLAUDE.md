# Project: Telltale (car location privacy on QNX 8.0)

> Development notes for AI coding agents, not user documentation. For the project, see README.md.

Entry for the QNX Global Hackathon 2026 (Devpost), category **Automotive & Mobility**.
Deadline: Dec 15, 2026, 2:00 PM ET. Setup notes are in `SETUP.md`.

The owner is an experienced app developer (TypeScript, Flutter, Swift/macOS, Python, PHP) but new to Unix, C, and QNX. Explain QNX/C concepts briefly when you introduce them.

## Architecture

- `qnx_core/` — **C (C17) that runs on QNX 8.0** (QEMU aarch64le). This is what gets judged, so it must use QNX-specific features, not just POSIX that would run the same on Linux:
  - sensor processes are separate processes (crash isolation)
  - a supervisor/watchdog restarts crashed sensors and logs recovery time in microseconds (`ClockCycles()` / `clock_gettime`)
  - native message passing (`ChannelCreate`, `MsgSend`, `MsgReceive`, `MsgReply`, pulses) between sensors and the hub
  - a resource manager exposing vehicle state as a path such as `/dev/vehicle` (`resmgr_attach`, `iofunc_*`)
  - real-time priorities (`SCHED_FIFO`) so safety alerts preempt non-critical work
  - packets signed with HMAC-SHA256; tampered packets are rejected
  - a TCP server streams telemetry to the Mac and accepts fault-injection commands
- Dashboard — **web UI (TypeScript), served by the QNX hub over HTTP + SSE** (decided Dec 3, 2026; replaces the earlier SwiftUI plan so judges on any OS can run it). The `mac_cockpit/` folder name is stale.
- **Project direction APPROVED (Dec 4, 2026): Telltale** (car anti-stalking privacy on QNX). Contract: `telltale/ARCHITECTURE.md`; org: `docs/ops/ORG.md`. Earlier `qnx_core/` is reference code.
- `ai_copilot/` — Mac-side Python service that explains faults in plain English (local Ollama or an API key from env vars; never commit keys).
- `docs/` — architecture diagram, tutorial draft, demo script.

## Build and run

- QNX SDP 8.0 is installed at `~/qnx800` (Linux host tools, installed with `tools/qsc-linux/qsc.sh`).
- Never compile QNX code on macOS directly. Build inside the `qsc-linux` Docker image. **The QNX license is activated for a fixed container identity**, so every build container needs `--hostname qsc-linux --mac-address 02:42:ac:11:00:42 -e HOME="$HOME" -v "$HOME:$HOME"`, or `qcc` fails with "license check failed":
  `docker run --rm --platform linux/amd64 --hostname qsc-linux --mac-address 02:42:ac:11:00:42 -v "$HOME:$HOME" -e HOME="$HOME" -w "$PWD" qsc-linux bash -c 'source ~/qnx800/qnxsdp-env.sh && make'`
  Shortcut: `tools/qnx-docker.sh '<command>'` does exactly this (no args = shell).
- `mkqnximage` lives at `~/qnx800/host/common/bin/mkqnximage`.
- QEMU target scripts (settings in `tools/qemu/config.sh`, image output in `~/qnx-targets/qemu-aarch64le`, outside the repo):
  - `tools/qemu/build-image.sh`: build the image (~1 min)
  - `tools/qemu/run.sh`: boot QNX; the console stays in that terminal; quit with Ctrl-A then X
  - `tools/qemu/ssh.sh ['cmd']`: shell/command on QNX; `tools/qemu/ssh.sh --put FILE /tmp/` copies a file in
- The target image has **no Python**. Everything on QNX is C. Verified working Dec 2, 2026: build → copy → run of a `ChannelCreate` test program.
- Compiler: `qcc -Vgcc_ntoaarch64le` (or `ntoaarch64-gcc`).
- Target: QNX 8.0 in QEMU. SSH via `ssh -p 2222 root@localhost`, copy via `scp -P 2222`.
- Telemetry port on the Mac: `localhost:9090` (forwarded to the guest).

## Rules that affect the code

- Everything must be original work in a public repo with an MIT license.
- No copyrighted assets, third-party logos or car brand marks in the UI or video.
- The README must name the files and functions that use QNX APIs.
- Don't claim features that don't work. Judges compare the video to the repo.

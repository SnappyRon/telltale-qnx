# Setup Guide — QNX 8.0 on macOS (Apple Silicon)

This guide sets up a macOS host to cross-compile Telltale for **QNX Neutrino 8.0 (`aarch64le`)** inside Docker and run it in **QEMU**. If you only want to explore the web dashboard in mock mode without QNX SDP 8.0 or QEMU, skip straight to [Try it in 2 minutes (no QNX needed)](README.md#try-it-in-2-minutes-no-qnx-needed) in the README (requires Node.js 24).

## How the pieces fit

This Apple Silicon workflow runs the Linux x86-64 QNX SDP tools in Docker and boots the QNX guest in QEMU.

```text
Host Mac (macOS)
├── Clone of this repo under $HOME (mounted into Docker)
├── ~/qnx800 (QNX SDP 8.0 + QEMU target packages, installed via tools/qsc-linux/qsc.sh)
├── Docker container "qsc-linux" (linux/amd64 via Rosetta, fixed hostname + MAC)
│     └── runs QSC for SDP setup and qcc -Vgcc_ntoaarch64le / mkqnximage via tools/qnx-docker.sh
├── QEMU (qemu-system-aarch64, TCG software emulation)
│     └── boots QNX 8.0 aarch64le (localhost:2222 → SSH, localhost:9090 → tt_httpd)
└── Web browser → http://localhost:9090 (dashboard served directly by tt_httpd on QNX)
```

QNX runs inside QEMU as a guest OS; the cross-compiler and image builder run inside the ephemeral `--rm` `qsc-linux` Docker container.

---

## Step 1 — Obtain a free QNX Everywhere licence

1. Go to https://www.qnx.com/getqnx and create a **myQNX** account, then verify your email address.
2. Request the free **QNX Everywhere (non-commercial)** licence and accept the terms.
3. Once approved, open **License Manager** in your myQNX portal, accept the licence, assign it to your myQNX account, and note your **licence key** (you will enter it in Step 3).

---

## Step 2 — Install host prerequisites

1. **Homebrew** (if not already installed): follow https://brew.sh.
2. **QEMU, Node.js 24+, and Docker Desktop**:
   ```bash
   brew install qemu node
   brew install --cask docker-desktop
   ```
   Verify `node -v` reports **v24.x** (required for running `.ts` mock and verification scripts directly with `node`) and `qemu-system-aarch64 --version` works.
3. **Configure Docker Desktop**:
   Open Docker Desktop once, accept its agreement, and in **Settings → General** enable **"Use Rosetta for x86_64/amd64 emulation"**. Verify Docker works:
   ```bash
   docker run --rm hello-world
   ```
4. **Clone this repository under `$HOME`** (for example, `~/telltale`):
   The build container mounts the selected home directory, normally `$HOME`. Keep the checkout and the QEMU target directory under that directory, including when setting `QNX_TARGET_DIR`.

---

## Step 3 — Install QNX SDP 8.0 and activate the licence in `qsc-linux`

QNX Software Center (QSC) 2.x is published for Linux and Windows hosts. The fixed hostname and MAC preserve the identity of the build container for its node-locked QNX licence activation. [QNX licence activation instructions](https://www.qnx.com/developers/docs/qsc/com.qnx.doc.qsc.user_guide/topic/manage_licenses.html). The helper script `tools/qsc-linux/qsc.sh` runs the Linux QSC inside the `qsc-linux` Docker container using a fixed identity (`--hostname qsc-linux --mac-address 02:42:ac:11:00:42`), matching `tools/qnx-docker.sh`.

1. Sign in to the myQNX download portal (https://www.qnx.com/download/) and download **QNX Software Center 2.0.4 – Linux Hosts** (`qnx-setup-*-linux.run`) into `~/Downloads`.
2. Unpack QSC into `~/qnx-qsc-linux` (read the licence text and type `y` to accept):
   ```bash
   tools/qsc-linux/qsc.sh install
   ```
3. Activate your licence and install QNX SDP 8.0 plus the QEMU virtio/startup packages into `~/qnx800`:
   ```bash
   tools/qsc-linux/qsc.sh sdp
   ```
   When prompted, enter your myQNX email, password, and the licence key from your myQNX **License Manager** page (Step 1).
4. Verify the SDP files exist:
   ```bash
   ls ~/qnx800/qnxsdp-env.sh \
      ~/qnx800/host/linux/x86_64/usr/bin/qcc \
      ~/qnx800/target/qnx/aarch64le/boot/sys/startup-qemu-virt
   ```

Do **not** `source ~/qnx800/qnxsdp-env.sh` in a macOS shell; all QNX builds run inside Docker via `tools/qnx-docker.sh`.

---

## Step 4 — Build and boot the QNX 8.0 QEMU image

This repository includes its own QEMU scripts under `tools/qemu/`. The QEMU launch flags and the `sshd-auth` image fix adapt the Apache-2.0 `qnx-macos-qemu` project. See the upstream attribution in the [image build script](tools/qemu/build-image.sh).

Run these commands from the repository root. The default target is A (SSH 2222, dashboard 9090). To use B (SSH 2223, dashboard 9091), run `source tools/qemu/target-b.env` from the repository root in **both** terminals before using the target scripts. For C (SSH 2224, dashboard 9092), use `source tools/qemu/target-c.env` in both terminals. Use the selected dashboard port throughout.

1. **Build the image** (~1 minute):
   ```bash
   tools/qemu/build-image.sh
   ```
   *Side effects*: Creates `~/.ssh/qnx_qemu_ed25519` (if absent) and writes `output/ifs.bin` and `output/disk-qemu.vmdk` into `~/qnx-targets/qemu-aarch64le` (override with `QNX_TARGET_DIR`, kept under the mounted home directory). Re-running this script uses `mkqnximage --clean` and wipes any existing disk in that target directory.
2. **Boot QNX in QEMU** (keep this terminal open; quit QEMU with `Ctrl-A` then `X`):
   ```bash
   tools/qemu/run.sh
   ```
   `run.sh` intentionally uses TCG software emulation (`-accel tcg`); do not switch to HVF on Apple Silicon, as the QNX `qemu-virt` startup stops on Apple Silicon's GICv3 interrupt controller. Both loopback forwards bind only to `127.0.0.1`.
3. **Verify QNX is ready** from a **second terminal** (if using B or C, run the same `source tools/qemu/target-*.env` command there first; allow ~15–30 seconds for boot):
   ```bash
   tools/qemu/ssh.sh 'uname -a'
   ```
   Expect output similar to `QNX qnx-cockpit 8.0.0 ... aarch64le`.

---

## Step 5 — Build, deploy, and verify Telltale

From your repository clone under `$HOME` in the second terminal:

1. **Cross-compile Telltale**:
   ```bash
   tools/qnx-docker.sh 'make -C telltale/qnx'
   ```
2. **Build the web dashboard, deploy to QNX, and start `tt_super`**:
   ```bash
   telltale/qnx/deploy.sh
   ```
3. **Confirm the dashboard and guardian are live**:
   - Open `http://localhost:9090` in a browser (for the target selected above, open `http://localhost:<QNX_TELEMETRY_PORT>`).
   - Run `tools/qemu/ssh.sh 'cat /dev/location-ctl'` to inspect the live QNX resource manager state.
   - To stop Telltale on QNX: `telltale/qnx/deploy.sh --stop`.

For the full list of QNX APIs and files, see [docs/README-QNX-APIS.md](docs/README-QNX-APIS.md); the README's [Where the QNX-specific code is](README.md#where-the-qnx-specific-code-is) table summarises it.

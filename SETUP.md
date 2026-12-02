# Setup checklist — QNX 8.0 on an Apple Silicon Mac

Deadline: **Dec 15, 2026, 2:00 PM ET** (= Dec 16, 3:00 AM GMT+8). Leave a day for the video and the Devpost form.

Your machine: Apple M5, 16 GB RAM, macOS 27. Already installed: Homebrew, Python 3, git, Herdr 0.9.5, QEMU 11.1.4, GitHub CLI.

## How the pieces fit

QNX does not officially support macOS or ARM hosts, so on a Mac you work like this:

```
Your Mac (macOS)
├── QNX Software Center app  → downloads the SDP into ~/qnx800
├── Docker container "qnx-build" (Ubuntu + QNX Linux host tools)
│     └── compiles C/C++ for QNX (qcc / ntoaarch64-gcc)
├── QEMU (Homebrew) → boots a real QNX 8.0 aarch64 system
│     └── reachable by SSH on localhost:2222
└── Your SwiftUI cockpit app → talks to QNX over a forwarded TCP port
```

You never "install QNX on the Mac". QNX runs inside QEMU like a virtual machine, and the compiler runs inside Docker.

## Step 1 — Get the free license (you must do this in the browser)

1. Go to https://www.qnx.com/getqnx and create a **myQNX** account. Verify the email.
2. While logged in, choose the **QNX Everywhere (non-commercial)** license, read the terms, and submit.
3. Wait for the email (often 15–30 min). Open the **License Manager** link, then **Accept License**, then **Deploy to users** with your own myQNX email, then **Save**.
4. On Devpost, tick **"Request free access to QNX SDP 8.0"** once done.

## Step 2 — Install Docker Desktop (needs your Mac password)

Run this in your own terminal (it asks for your password, which Claude can't type):

```bash
brew install --cask docker-desktop
```

Open Docker Desktop once, accept its agreement, and in **Settings → General** make sure "Use Rosetta for x86_64/amd64 emulation" is on. Check it works:

```bash
docker run --rm hello-world
```

## Step 3 — Install QNX Software Center and the SDP

> **What actually worked (Dec 2, 2026):** myQNX only offers QSC 2.x for Linux and Windows, and the macOS QSC is the old 1.7, which can't install SDP 8.0. So we run the **Linux QSC inside Docker** with `tools/qsc-linux/qsc.sh`:
> 1. Download "QNX Software Center 2.0.4 – Linux Hosts" (`qnx-setup-*-linux.run`) into ~/Downloads.
> 2. `tools/qsc-linux/qsc.sh install`: prints the license; type `y`.
> 3. `tools/qsc-linux/qsc.sh sdp`: asks for your myQNX email, password and license key, then syncs, activates and installs SDP 8.0 + the QEMU packages into `~/qnx800`.
>
> Gotchas fixed in the script: Java ignores `$HOME` (fixed with `-Duser.home`); the license must be added with `-addLicenseKey`; and the activation is tied to the machine identity, so containers use a fixed hostname and MAC address.
>
> The original plan (macOS QSC) is below for reference.

1. Download **QNX Software Center for macOS hosts** from your myQNX account: https://www.qnx.com/download/feature.html?programid=58068
   It is an Intel app, so macOS will offer to install Rosetta — accept.
2. Log in inside QSC and activate your license on the License page.
3. **Add Installation…** → **QNX Software Development Platform 8.0** → install to the default `~/qnx800`.
4. **Manage Installation → Available**, search and install each of these:
   - `QNX SDP Host Tools (Linux 64-bit)` (id `com.qnx.qnx800.host.linux.x86_64`): the compiler used inside Docker
   - search "qemu": `com.qnx.qnx800.target.qemuvirt` (QEMU virt startup)
   - `com.qnx.qnx800.target.driver.virtio.devb` (virtio block driver)
   - Optional: **QNX SDP 8.0 Quick Start Target Image for QEMU**

Check the important files exist:

```bash
ls ~/qnx800/qnxsdp-env.sh ~/qnx800/host/linux/x86_64/usr/bin/qcc ~/qnx800/target/qnx/aarch64le/boot/sys/startup-qemu-virt
```

Do **not** `source qnxsdp-env.sh` in a normal Mac terminal. Builds happen in Docker.

## Step 4 — Boot QNX in QEMU (first "hello world")

> **What actually worked (Dec 2, 2026):** our own scripts, which build in the licensed container:
> ```bash
> tools/qemu/build-image.sh      # ~1 min, output in ~/qnx-targets/qemu-aarch64le
> tools/qemu/run.sh              # boots QNX; console in this terminal (Ctrl-A then X to quit)
> tools/qemu/ssh.sh 'uname -a'   # → QNX qnx-cockpit 8.0.0 ... QEMU_virt aarch64le
> ```
> Ports: Mac `localhost:2222` → QNX SSH, Mac `localhost:9090` → QNX 9090 (telemetry).
> The community repo below was used as the reference for the QEMU flags and the sshd-auth fix.

The quickest working path is a community repo that scripts the Docker + QEMU steps on Apple Silicon. It's unofficial, so read its scripts before running them:

```bash
cd ~ && git clone https://github.com/evaaliya/qnx-macos-qemu.git && cd qnx-macos-qemu
```

```bash
./scripts/up.sh
```

- The first run builds the `qnx800` Docker image (about 30 min), using QNX's official https://gitlab.com/qnx/projects/docker-mac.
- Success looks like `Hello QNX!`, then `uname -a` showing `QNX ... 8.0.0 ... aarch64le`.
- SSH into QNX: `ssh -p 2222 root@localhost`
- Stop it: `./scripts/down.sh`
- **Don't** set `QNX_QEMU_ACCEL=hvf`. Hardware acceleration crashes on the GICv3 interrupt controller, so keep the default (TCG).

Then the official QNX Quick Start Guide is worth an hour: https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.quickstart/topic/install_host.html

## Step 5 — Things to verify on the running QNX target

- [ ] `uname -a` shows QNX 8.0
- [ ] Is `python3` present? (`which python3`). Don't build the core on it until you know.
- [ ] Compile and run a C hello-world from Docker, copy it in with `scp -P 2222`
- [ ] Forward one extra port for telemetry (e.g. host 9090 → guest 9090). Add `hostfwd=tcp:127.0.0.1:9090-:9090` to the QEMU `-netdev user,...` line in the repo's run script.

## Step 6 — Herdr layout

Start `herdr` in this folder and split into 4 panes:

| Pane | What runs there |
|---|---|
| 1 | QEMU / QNX serial console (`./scripts/up.sh`) |
| 2 | Docker build shell: `docker exec -it qnx-build bash` |
| 3 | Mac-side services (AI co-pilot, logs) |
| 4 | Claude Code (the "captain"), which reads `CLAUDE.md` in this folder |

## Step 7 — Before submitting (rules checklist)

- [ ] Public GitHub repo **created during Nov 2 – Dec 15, 2026**, with an MIT `LICENSE` visible in the repo's About section
- [ ] Repo clearly shows QNX code: C sources using QNX APIs, the Makefile using `qcc`, the image/build files
- [ ] README: QNX 8.0, target = QEMU aarch64le, toolchain = qcc/gcc from SDP 8.0 via Docker, exact build and run steps
- [ ] README section "Where QNX is used" listing the specific files and functions
- [ ] Category: **Automotive & Mobility**
- [ ] YouTube video under 3 min, public, showing it **running on QNX**, with no copyrighted music
- [ ] All content in English, no third-party logos
- [ ] Optional: tutorial URL for the Best Codelab/Tutorial bonus

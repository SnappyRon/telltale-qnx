#!/usr/bin/env bash
# Boot the QNX 8.0 aarch64le image in Homebrew QEMU on the Mac. The QNX console
# appears in this terminal. Quit QEMU with Ctrl-A then X.
#
# Uses TCG (software emulation). HVF is faster but the QNX qemu-virt startup
# stops on Apple Silicon's GICv3 interrupt controller (reported by
# github.com/evaaliya/qnx-macos-qemu), so it stays off.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/config.sh"
cd "$QNX_TARGET_DIR"

[[ -f output/ifs.bin && -f output/disk-qemu.vmdk ]] || { echo "No image yet. Run tools/qemu/build-image.sh"; exit 1; }

# Ports bind to 127.0.0.1 only, so the VM is not reachable from your network.
exec qemu-system-aarch64 \
  -machine virt -cpu cortex-a57 -smp 2 -accel tcg -m 1G \
  -drive file=output/disk-qemu.vmdk,if=none,id=drv0 \
  -device virtio-blk-device,drive=drv0 \
  -netdev "user,id=net0,hostfwd=tcp:127.0.0.1:${QNX_SSH_PORT}-:22,hostfwd=tcp:127.0.0.1:${QNX_TELEMETRY_PORT}-:${QNX_TELEMETRY_PORT}" \
  -device virtio-net-device,netdev=net0,mac=52:54:00:b4:ae:64 \
  -object rng-random,filename=/dev/urandom,id=rng0 -device virtio-rng-device,rng=rng0 \
  -kernel output/ifs.bin \
  -nographic -serial mon:stdio

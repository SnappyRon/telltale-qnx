#!/usr/bin/env bash
# Build a QNX 8.0 aarch64le image for QEMU with mkqnximage, inside the licensed container.
# Output: $QNX_TARGET_DIR/output/ifs.bin (boot image) and disk-qemu.vmdk (filesystem).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/config.sh"

# SSH key used only for this VM (no passphrase, guest listens on localhost only).
if [[ ! -f "$QNX_SSH_KEY" ]]; then
  mkdir -p "$(dirname "$QNX_SSH_KEY")" && chmod 700 "$(dirname "$QNX_SSH_KEY")"
  ssh-keygen -q -t ed25519 -N "" -C "qnx-qemu" -f "$QNX_SSH_KEY"
  echo "Created SSH key $QNX_SSH_KEY"
fi

mkdir -p "$QNX_TARGET_DIR/local/snippets"
# Newer OpenSSH sshd needs its sshd-auth helper, which stock mkqnximage leaves out.
# (Workaround from github.com/evaaliya/qnx-macos-qemu.)
printf '%s\n' '# OpenSSH privsep helper missing from the stock mkqnximage ssh section.' \
  'bin/sshd-auth=usr/libexec/sshd-auth' > "$QNX_TARGET_DIR/local/snippets/system_files.custom"
printf '%s\n' '# sshd looks for /usr/libexec/sshd-auth on the IFS; point it at the system copy.' \
  '[type=link] /usr/libexec/sshd-auth=/system/bin/sshd-auth' > "$QNX_TARGET_DIR/local/snippets/ifs_files.custom"

cd "$QNX_TARGET_DIR"
# LC_ALL=C: mkqnximage joins option files in glob order and expects C collation.
"$HERE/../qnx-docker.sh" "LC_ALL=C mkqnximage --type=qemu --arch=aarch64le --hostname=$QNX_HOSTNAME \
  --clean --build --noprompt --ssh-ident=$QNX_SSH_KEY.pub"

ls -lh output/ifs.bin output/disk-qemu.vmdk
rm -f output/ssh_known_hosts
echo "Image built in $QNX_TARGET_DIR/output. Boot it with tools/qemu/run.sh"

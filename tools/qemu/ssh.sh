#!/usr/bin/env bash
# SSH into the running QNX VM, or run a command there:
#   tools/qemu/ssh.sh             # interactive shell
#   tools/qemu/ssh.sh 'uname -a'  # one command
# Copy files in:   tools/qemu/ssh.sh --put file1 [file2 ...] /dest/dir/
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/config.sh"

if [[ "${1:-}" == "--put" ]]; then
  shift
  dest="${*: -1}"
  srcs=("${@:1:$#-1}")
  # The QNX image has no sftp-server, so use scp's legacy protocol (-O).
  exec scp -O "${qnx_ssh_opts[@]/#-p/-P}" "${srcs[@]}" "$QNX_SSH_USER@localhost:$dest"
fi
exec ssh "${qnx_ssh_opts[@]}" "$QNX_SSH_USER@localhost" "$@"

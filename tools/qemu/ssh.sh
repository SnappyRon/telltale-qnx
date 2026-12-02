#!/usr/bin/env bash
# SSH into the running QNX VM, or run a command there:
#   tools/qemu/ssh.sh             # interactive shell
#   tools/qemu/ssh.sh 'uname -a'  # one command
# Copy a file in:  tools/qemu/ssh.sh --put local-file /tmp/
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/config.sh"

if [[ "${1:-}" == "--put" ]]; then
  # The QNX image has no sftp-server, so use scp's legacy protocol (-O).
  exec scp -O "${qnx_ssh_opts[@]/#-p/-P}" "$2" "$QNX_SSH_USER@localhost:${3:-/tmp/}"
fi
exec ssh "${qnx_ssh_opts[@]}" "$QNX_SSH_USER@localhost" "$@"

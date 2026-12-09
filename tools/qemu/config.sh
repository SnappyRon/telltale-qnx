# Shared settings for the QNX 8.0 aarch64le QEMU target. Sourced by the other scripts.
_tt_home="${TT_REAL_HOME:-$HOME}"  # real home even if an agent runs with a private $HOME
QNX_TARGET_DIR="${QNX_TARGET_DIR:-$_tt_home/qnx-targets/qemu-aarch64le}"  # build output (QNX binaries, never commit)
QNX_HOSTNAME="${QNX_HOSTNAME:-qnx-cockpit}"
QNX_SSH_PORT="${QNX_SSH_PORT:-2222}"           # Mac localhost:2222 -> QNX :22
QNX_TELEMETRY_PORT="${QNX_TELEMETRY_PORT:-9090}"  # Mac localhost:9090 -> QNX :9090
QNX_GUEST_HTTP_PORT="${QNX_GUEST_HTTP_PORT:-9090}"  # tt_httpd port inside QNX (same for every instance)
QNX_GUEST_MAC="${QNX_GUEST_MAC:-52:54:00:b4:ae:64}"
QNX_SSH_KEY="${QNX_SSH_KEY:-$_tt_home/.ssh/qnx_qemu_ed25519}"
QNX_SSH_USER="${QNX_SSH_USER:-root}"

qnx_ssh_opts=(
  -p "$QNX_SSH_PORT" -i "$QNX_SSH_KEY"
  -o IdentitiesOnly=yes -o StrictHostKeyChecking=no
  -o "UserKnownHostsFile=$QNX_TARGET_DIR/output/ssh_known_hosts"
  -o ConnectTimeout=5 -o LogLevel=ERROR
)
# Freeze runner (FZ-03): QNX_SSH_ISOLATE=1 ignores ~/.ssh/config and
# /etc/ssh/ssh_config, so only the options above decide where ssh connects.
if [ "${QNX_SSH_ISOLATE:-0}" = 1 ]; then qnx_ssh_opts=(-F none "${qnx_ssh_opts[@]}"); fi

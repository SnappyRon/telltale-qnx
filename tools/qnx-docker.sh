#!/usr/bin/env bash
# Run a command inside the licensed QNX build container, with the SDP environment loaded.
#
#   tools/qnx-docker.sh 'qcc -Vgcc_ntoaarch64le -o hello hello.c'
#   tools/qnx-docker.sh            # interactive shell
#
# The QNX license was activated for this exact container identity (hostname +
# MAC address), so qcc and mkqnximage fail with "license check failed" in any
# other container. $HOME is mounted at the same path, so Mac paths work as-is.
set -euo pipefail

IMAGE=qsc-linux
# TT_REAL_HOME: set when an agent runs with a private $HOME (separate Agy login);
# the SDP, license and repo live under the real home.
H="${TT_REAL_HOME:-$HOME}"
HERE="$(cd "$(dirname "$0")" && pwd)"
docker image inspect "$IMAGE" >/dev/null 2>&1 || docker build --platform linux/amd64 -t "$IMAGE" "$HERE/qsc-linux"

tty_flags=(-i)
[[ -t 0 && -t 1 ]] && tty_flags=(-it)

if [[ $# -eq 0 ]]; then
  cmd='exec bash'
else
  cmd="$*"
fi

exec docker run --rm "${tty_flags[@]}" --platform linux/amd64 \
  --hostname qsc-linux --mac-address 02:42:ac:11:00:42 \
  -v "$H:$H" -e HOME="$H" -w "$PWD" \
  "$IMAGE" bash -c "source \"\$HOME/qnx800/qnxsdp-env.sh\" >/dev/null && $cmd"

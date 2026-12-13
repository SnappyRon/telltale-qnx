#!/usr/bin/env bash
# Compile one C file for QNX, copy it into the running QNX VM, and run it there.
#
#   tools/qnx-run.sh archive/playground/hello.c            # build + run
#   tools/qnx-run.sh archive/playground/hello.c arg1 arg2  # pass arguments
#
# Like `flutter run` for a single file: the output you see comes from QNX.
# Needs: Docker Desktop running, and QNX booted (tools/qemu/run.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${1:?usage: tools/qnx-run.sh file.c [args...]}"
shift
[[ -f "$SRC" ]] || { echo "No such file: $SRC"; exit 1; }

SRC_ABS="$(cd "$(dirname "$SRC")" && pwd)/$(basename "$SRC")"
NAME="$(basename "$SRC" .c)"
OUT_DIR="$(dirname "$SRC_ABS")/build"
mkdir -p "$OUT_DIR"

echo "== 1/3 Compiling $SRC for QNX 8.0 (aarch64le)"
(cd "$ROOT" && tools/qnx-docker.sh "qcc -Vgcc_ntoaarch64le -Wall -O2 -I'$ROOT/archive/legacy-cockpit/include' \
   -o '$OUT_DIR/$NAME' '$SRC_ABS' -lm -lsocket")

echo "== 2/3 Copying to QNX:/data/playground/$NAME"
"$ROOT/tools/qemu/ssh.sh" 'mkdir -p /data/playground' 2>/dev/null || {
  echo "Can't reach QNX. Start it with: tools/qemu/run.sh"; exit 1; }
"$ROOT/tools/qemu/ssh.sh" --put "$OUT_DIR/$NAME" /data/playground/ >/dev/null

echo "== 3/3 Running on QNX"
echo "------------------------------------------------------------"
"$ROOT/tools/qemu/ssh.sh" -t "chmod +x /data/playground/$NAME && /data/playground/$NAME $*"

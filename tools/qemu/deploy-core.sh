#!/usr/bin/env bash
# Build qnx_core, copy it into the running QNX VM and (re)start the cockpit.
#   tools/qemu/deploy-core.sh          # build + deploy + start
#   tools/qemu/deploy-core.sh --stop   # stop the cockpit on QNX
# Log on QNX: /data/cockpit/cockpit.log   Black box: /data/cockpit/blackbox.csv
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
SSH="$HERE/ssh.sh"
DEST=/data/cockpit

# Stop, then wait until the processes are really gone: QNX won't overwrite a running binary.
stop_cmd='slay -f -Q cockpit_supervisor vehicle_hub sensor rogue_ecu >/dev/null 2>&1;
  i=0; while pidin -F "%n" | grep -qE "cockpit_supervisor|vehicle_hub|/sensor|rogue_ecu" && [ $i -lt 30 ]; do
    sleep 0.1; i=$((i+1)); done;
  slay -f -Q -s KILL cockpit_supervisor vehicle_hub sensor rogue_ecu >/dev/null 2>&1; sleep 0.2; true'
if [[ "${1:-}" == "--stop" ]]; then "$SSH" "$stop_cmd"; echo "Cockpit stopped."; exit 0; fi

(cd "$ROOT" && tools/qnx-docker.sh 'make -C qnx_core')
"$SSH" "$stop_cmd; mkdir -p $DEST"
"$SSH" --put "$ROOT"/qnx_core/build/aarch64le/{cockpit_supervisor,vehicle_hub,sensor,rogue_ecu} "$DEST/"
"$SSH" "chmod +x $DEST/cockpit_supervisor $DEST/vehicle_hub $DEST/sensor $DEST/rogue_ecu"
"$SSH" "nohup $DEST/cockpit_supervisor </dev/null >$DEST/cockpit.log 2>&1 &"
sleep 2
"$SSH" "cat $DEST/cockpit.log"
echo "Cockpit running on QNX. Telemetry: nc localhost 9090   State: tools/qemu/ssh.sh 'cat /dev/vehicle'"

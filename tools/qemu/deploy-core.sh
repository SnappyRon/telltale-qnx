#!/usr/bin/env bash
# Build the archived legacy cockpit (archive/legacy-cockpit), copy it into the running QNX VM and (re)start the cockpit.
#   tools/qemu/deploy-core.sh          # build + deploy + start
#   tools/qemu/deploy-core.sh --stop   # stop the cockpit on QNX
# Log on QNX: /data/cockpit/cockpit.log   Black box: /data/cockpit/blackbox.csv
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
SSH="$HERE/ssh.sh"
DEST=/data/cockpit

# Stop the supervisor FIRST and wait for it to exit: if the sensors die while it
# is still alive, it does its job and restarts them. Then stop the rest and wait
# until nothing is left, because QNX won't overwrite a running program file.
stop_cmd='wait_gone() { i=0; while pidin -F "%n" | grep -qE "$1" && [ $i -lt 40 ]; do sleep 0.1; i=$((i+1)); done; };
  slay -f -Q cockpit_supervisor >/dev/null 2>&1; wait_gone cockpit_supervisor;
  slay -f -Q -s KILL cockpit_supervisor >/dev/null 2>&1;
  slay -f -Q vehicle_hub sensor rogue_ecu >/dev/null 2>&1; wait_gone "vehicle_hub|/sensor|rogue_ecu";
  slay -f -Q -s KILL vehicle_hub sensor rogue_ecu >/dev/null 2>&1; wait_gone "cockpit_supervisor|vehicle_hub|/sensor|rogue_ecu";
  if pidin -F "%n" | grep -qE "cockpit_supervisor|vehicle_hub|/sensor|rogue_ecu"; then echo "cockpit processes still running" >&2; exit 1; fi'
if [[ "${1:-}" == "--stop" ]]; then "$SSH" "$stop_cmd"; echo "Cockpit stopped."; exit 0; fi

(cd "$ROOT" && tools/qnx-docker.sh 'make -C archive/legacy-cockpit')
"$SSH" "$stop_cmd; mkdir -p $DEST/.incoming" || { echo "Could not stop the old cockpit on QNX." >&2; exit 1; }
# Copy to a staging folder, then rename into place: a rename never hits
# "Resource busy", even if the old program file is still being released.
"$SSH" --put "$ROOT"/archive/legacy-cockpit/build/aarch64le/{cockpit_supervisor,vehicle_hub,sensor,rogue_ecu} "$DEST/.incoming/" \
  || { echo "Copy to QNX failed (see above)." >&2; exit 1; }
"$SSH" "cd $DEST/.incoming && chmod +x cockpit_supervisor vehicle_hub sensor rogue_ecu && \
  mv -f cockpit_supervisor vehicle_hub sensor rogue_ecu $DEST/"
"$SSH" "nohup $DEST/cockpit_supervisor </dev/null >$DEST/cockpit.log 2>&1 &"
sleep 2
"$SSH" "cat $DEST/cockpit.log"
echo "Cockpit running on QNX. Telemetry: nc localhost 9090   State: tools/qemu/ssh.sh 'cat /dev/vehicle'"

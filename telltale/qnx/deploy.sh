#!/usr/bin/env bash
# From the repository root, build with tools/qnx-docker.sh, then run this script.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
ssh_helper="$root/tools/qemu/ssh.sh"
dest=/data/telltale

if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --stop ) ]]; then
  echo "Usage: $0 [--stop]" >&2
  exit 2
fi

# Match only this deployment, so the old spike and other demo services are untouched.
stop_remote='
  pids() {
    listing=$(pidin -F "%a %n") || return
    printf "%s\n" "$listing" | awk -v programs="$1"       '"'"'$2 ~ "^/?data/telltale/(" programs ")$" {print $1}'"'"'
  }
  stop_group() {
    group=$1
    for signal in TERM KILL; do
      active=$(pids "$group") || exit 1
      [ -n "$active" ] || return 0
      for pid in $active; do kill -"$signal" "$pid" 2>/dev/null || :; done
      count=0
      while [ "$count" -lt 40 ]; do
        active=$(pids "$group") || exit 1
        [ -n "$active" ] || return 0
        sleep 0.05
        count=$((count + 1))
      done
    done
    echo "Telltale processes still running: $group" >&2
    exit 1
  }
  stop_group tt_super
  stop_group "locd|gnss_sim|crashd|tt_client|obd_gw|obd_sim|ble_sim" # T-CORE-2 Part C/D
'
if [[ ${1:-} == --stop ]]; then
  "$ssh_helper" "$stop_remote"
  echo "Telltale stopped."
  exit
fi

files=(locd gnss_sim crashd tt_client tt_super ttctl obd_gw obd_sim ble_sim) # T-CORE-2 Part C/D
staged=()
for file in "${files[@]}"; do
  if [[ ! -x "$here/build/$file" ]]; then
    echo "Missing build/$file. Run tools/qnx-docker.sh 'make -C telltale/qnx' first." >&2
    exit 1
  fi
  staged+=("$here/build/$file")
done

archive=
if [[ -d "$here/../web/dist" ]]; then
  archive=$(mktemp /tmp/telltale-web.XXXXXX)
  trap 'rm -f "$archive"' EXIT
  COPYFILE_DISABLE=1 tar -C "$here/../web/dist" -cf "$archive" .
  staged+=("$archive")
fi
remote_stage=$("$ssh_helper" "$stop_remote
  mkdir -p $dest && chmod 0755 $dest && mktemp -d $dest/.incoming.XXXXXX")
"$ssh_helper" --put "${staged[@]}" "$here/test/run_m1.sh" "$here/test/run_m2_devices.sh" "$remote_stage/" # T-CORE-2 Part C/D
web_install=:
if [[ -n "$archive" ]]; then
  web_install="mkdir web && tar -xf $(basename "$archive") -C web && rm $(basename "$archive") &&
    if [ -d $dest/web ]; then mv $dest/web ./old-web; fi &&
    mv web $dest/web && rm -rf ./old-web"
fi
"$ssh_helper" "set -e; cd $remote_stage
  chmod 0755 ${files[*]} run_m1.sh run_m2_devices.sh # T-CORE-2 Part C/D
  $web_install
  mv -f ${files[*]} run_m1.sh run_m2_devices.sh $dest/ # T-CORE-2 Part C/D
  cd $dest
  rmdir $remote_stage
  umask 077
  nohup $dest/tt_super </dev/null >>super.log 2>&1 &"
for ((i=0; i<60; i++)); do
  if "$ssh_helper" 'cat /dev/location-ctl' 2>/dev/null; then
    echo "Telltale running in QNX."
    exit
  fi
  sleep 0.1
done
"$ssh_helper" "tail -30 $dest/super.log"
exit 1

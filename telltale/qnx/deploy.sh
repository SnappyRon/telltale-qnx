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
  stop_group "locd|gnss_sim|crashd|tt_client|tt_httpd|obd_gw|obd_sim|ble_sim|tt_detect"
'
if [[ ${1:-} == --stop ]]; then
  "$ssh_helper" "$stop_remote"
  echo "Telltale stopped."
  exit
fi

files=(locd gnss_sim crashd tt_client tt_super ttctl tt_httpd obd_gw obd_sim ble_sim tt_m2_probe tt_detect tt_c5_probe tt_ai_probe tt_button) # T-AI-1: tt_detect; G1-02: tt_c5_probe; R2-03/06: tt_ai_probe; T-CORE-5: tt_button (copied only, never started here)
staged=()
for file in "${files[@]}"; do
  if [[ ! -x "$here/build/$file" ]]; then
    echo "Missing build/$file. Run tools/qnx-docker.sh 'make -C telltale/qnx' first." >&2
    exit 1
  fi
  staged+=("$here/build/$file")
done

tests=(run_m1.sh run_m2_devices.sh run_core3.sh run_m2.sh run_c1.sh run_ai.sh run_g1_actions.sh run_c5.sh run_r3fix.sh run_proof.sh r4_probe_codex.sh) # freeze: r4_probe_codex.sh; R3-FIX: run_r3fix.sh; C1: G1 integration; T-AI-1: run_ai.sh; G1-01/04; G1-02
test_paths=()
for t in "${tests[@]}"; do
  test_paths+=("$here/test/$t")
done

if [[ -f "$here/../web/package.json" ]] && command -v npm >/dev/null 2>&1; then
  if [[ ! -d "$here/../web/node_modules" ]]; then
    (cd "$here/../web" && npm ci)
  fi
  (cd "$here/../web" && npm run build)
fi

archive=
if [[ -d "$here/../web/dist" ]]; then
  archive=$(mktemp /tmp/telltale-web.XXXXXX)
  trap 'rm -f "$archive"' EXIT
  COPYFILE_DISABLE=1 tar -C "$here/../web/dist" -cf "$archive" .
  staged+=("$archive")
fi

tz_raw=$(date +%z)
tz_sign="${tz_raw:0:1}"
tz_hh=$((10#${tz_raw:1:2}))
tz_mm=$((10#${tz_raw:3:2}))
tz_min=$((tz_hh * 60 + tz_mm))
[[ "$tz_sign" == "-" ]] && tz_min=$((-tz_min))

remote_stage=$("$ssh_helper" "$stop_remote
  mkdir -p $dest && chmod 0755 $dest && mktemp -d $dest/.incoming.XXXXXX")
"$ssh_helper" --put "${staged[@]}" "${test_paths[@]}" "$remote_stage/"
web_install=:
if [[ -n "$archive" ]]; then
  web_install="mkdir web && tar -xf $(basename "$archive") -C web && rm $(basename "$archive") &&
    chmod -R a+rX web &&
    if [ -d $dest/web ]; then mv $dest/web ./old-web; fi &&
    mv web $dest/web && rm -rf ./old-web"
fi
"$ssh_helper" "set -e; cd $remote_stage
  chmod 0755 ${files[*]} ${tests[*]}
  $web_install
  mv -f ${files[*]} ${tests[*]} $dest/
  cd $dest
  rmdir $remote_stage
  umask 077
  printf 'localhost:%s\n127.0.0.1:%s\n' ${QNX_TELEMETRY_PORT:-9090} ${QNX_TELEMETRY_PORT:-9090} >http_hosts && chmod 0644 http_hosts # G1-01: forwarded Host names
  TT_UTC_OFFSET_MIN=$tz_min nohup $dest/tt_super </dev/null >>super.log 2>&1 &"
for ((i=0; i<80; i++)); do
  if "$ssh_helper" 'cat /dev/location-ctl && /system/bin/curl -fsS http://127.0.0.1:9090/api/state >/dev/null' 2>/dev/null; then
    echo "Telltale running in QNX (locd + tt_httpd :9090 ready)."
    exit
  fi
  sleep 0.1
done
"$ssh_helper" "tail -30 $dest/super.log"
exit 1

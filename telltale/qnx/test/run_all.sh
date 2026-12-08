#!/usr/bin/env bash
# Freeze runner (Dec 11 feature freeze): one command that runs every suite we
# rely on against ONE QNX QEMU target, keeps each raw log, and prints a one-line
# PASS/FAIL per suite plus the deployed web build hash.
#
# Usage (from anywhere; paths are resolved from this file):
#   telltale/qnx/test/run_all.sh --env /abs/path/target-b.env --ssh-port 2223 \
#       [--http-port 9091] [--owner NAME] [--build] [--no-deploy]
#
#   --env FILE      target env file (tools/qemu/target-b.env etc.). Required.
#   --ssh-port N    REQUIRED assertion: must equal QNX_SSH_PORT from FILE, or
#                   the runner refuses before touching anything.
#   --http-port N   optional second assertion on QNX_TELEMETRY_PORT.
#   --owner NAME    lock owner written to LOCK/owner (default: run_all).
#   --build         build first with tools/qnx-docker.sh (fails on any
#                   compiler warning or error).
#   --no-deploy     run against what is already deployed (no archive, no
#                   deploy). By default the runner stops Telltale, archives its
#                   data files on the target (moved, never deleted) and
#                   deploys telltale/qnx/build + web, so run_ai starts on a
#                   clean ledger.
#
# Lock protocol: mkdir "$QNX_TARGET_DIR/LOCK" (atomic) + owner file; the
# release trap is installed only after the mkdir succeeded; release moves the
# lock into ~/qnx-targets/lock-archive/. If LOCK exists the runner refuses.
#
# Raw logs: telltale/qnx/logs/freeze/<suite>.log (+ SUMMARY.txt).
# Exit status: 0 only if every suite passed; 1 if any failed; 2 usage;
# 3 port assertion; 4 lock busy; 5 setup (build/deploy) failed.
set -uo pipefail
export LC_ALL=C

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
logs="$root/telltale/qnx/logs/freeze"
probe_expect=31   # r4_probe_codex.sh sentences (all must be REJECTED)
button_expect=13  # button_pty.exp VERDICT lines (all must be PASS)

usage() { sed -n '5,17p' "$0" >&2; exit 2; }
env_file= want_ssh= want_http= owner=run_all do_build=0 do_deploy=1
while [ $# -gt 0 ]; do
  case "$1" in
    --env) env_file=${2:-}; shift 2 ;;
    --ssh-port) want_ssh=${2:-}; shift 2 ;;
    --http-port) want_http=${2:-}; shift 2 ;;
    --owner) owner=${2:-}; shift 2 ;;
    --build) do_build=1; shift ;;
    --no-deploy) do_deploy=0; shift ;;
    *) usage ;;
  esac
done
[ -n "$env_file" ] && [ -f "$env_file" ] || { echo "run_all: --env FILE is required and must exist" >&2; usage; }
[ -n "$owner" ] || usage

# ---- target selection: only the env file decides; then assert the port ----
unset QNX_SSH_PORT QNX_TELEMETRY_PORT QNX_TARGET_DIR QNX_HOSTNAME QNX_GUEST_MAC
# shellcheck disable=SC1090
source "$env_file"
case "$want_ssh" in ''|*[!0-9]*)
  echo "run_all: refusing: assert the SSH port with --ssh-port N (QNX_SSH_PORT from $env_file is '${QNX_SSH_PORT:-unset}')" >&2; exit 3 ;;
esac
if [ "${QNX_SSH_PORT:-}" != "$want_ssh" ]; then
  echo "run_all: refusing: QNX_SSH_PORT='${QNX_SSH_PORT:-unset}' from $env_file != asserted --ssh-port $want_ssh" >&2; exit 3
fi
if [ -z "${QNX_TELEMETRY_PORT:-}" ] || [ -z "${QNX_TARGET_DIR:-}" ]; then
  echo "run_all: refusing: $env_file must set QNX_TELEMETRY_PORT and QNX_TARGET_DIR" >&2; exit 3
fi
if [ -n "$want_http" ] && [ "$QNX_TELEMETRY_PORT" != "$want_http" ]; then
  echo "run_all: refusing: QNX_TELEMETRY_PORT=$QNX_TELEMETRY_PORT != asserted --http-port $want_http" >&2; exit 3
fi
export QNX_SSH_PORT QNX_TELEMETRY_PORT QNX_TARGET_DIR QNX_HOSTNAME QNX_GUEST_MAC
# shellcheck disable=SC1091
source "$root/tools/qemu/config.sh"   # qnx_ssh_opts for button_pty.exp (keeps the env values)
[ "$QNX_SSH_PORT" = "$want_ssh" ] || { echo "run_all: config.sh changed QNX_SSH_PORT" >&2; exit 3; }
http="http://localhost:$QNX_TELEMETRY_PORT"
ssh_t() { "$root/tools/qemu/ssh.sh" "$@"; }

# ---- lock: mkdir + owner, trap only after owning ----
lock="$QNX_TARGET_DIR/LOCK"
lock_archive="${TT_REAL_HOME:-$HOME}/qnx-targets/lock-archive"
if ! mkdir "$lock" 2>/dev/null; then
  echo "run_all: refusing: $lock is held by: $(cat "$lock/owner" 2>/dev/null || echo '?')" >&2; exit 4
fi
release() {
  mkdir -p "$lock_archive"
  mv "$lock" "$lock_archive/$(basename "$QNX_TARGET_DIR")-LOCK-freeze-$(date +%s)" &&
    echo "lock released $(date -u +%FT%TZ) -> $lock_archive/"
}
trap release EXIT
trap 'exit 130' INT TERM
printf '%s\n' "$owner" >"$lock/owner"
printf 'run_all.sh pid %s %s\n' "$$" "$(date -u +%FT%TZ)" >"$lock/since"
lock_ok() { [ "$(head -n 1 "$lock/owner" 2>/dev/null)" = "$owner" ]; }

mkdir -p "$logs"
cd "$root"
sha=$(git rev-parse --short=7 HEAD)
dirty=$(git status --porcelain -- telltale tools ':!telltale/qnx/logs' | wc -l | tr -d ' ')
summary="$logs/SUMMARY.txt"
: >"$summary"
say() { echo "$*" | tee -a "$summary"; }
hdr() { echo "### suite=$1 git=$sha (dirty files: $dirty) QNX_SSH_PORT=$QNX_SSH_PORT QNX_TELEMETRY_PORT=$QNX_TELEMETRY_PORT target=$QNX_TARGET_DIR $(date -u +%FT%TZ)"; }

say "run_all: git $sha (dirty files under telltale/ tools/: $dirty), env $env_file"
say "run_all: target QNX_SSH_PORT=$QNX_SSH_PORT QNX_TELEMETRY_PORT=$QNX_TELEMETRY_PORT dir=$QNX_TARGET_DIR lock owner=$owner"

# ---- setup: build, archive, deploy ----
setup_fail() { say "SETUP FAIL $1 (see $logs/$1.log)"; exit 5; }
if [ "$do_build" = 1 ]; then
  { hdr build; tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx' 2>&1; echo "### exit=$?"; } >"$logs/build.log"
  diag=$(grep -ciE 'warning:|error:' "$logs/build.log")
  tail -n 1 "$logs/build.log" | grep -qx '### exit=0' && [ "$diag" = 0 ] || setup_fail build
  say "setup build: exit 0, $diag diagnostics"
fi
if [ "$do_deploy" = 1 ]; then
  {
    hdr archive
    telltale/qnx/deploy.sh --stop 2>&1
    ssh_t 'set -e; cd /data/telltale; a=archive-freeze-$(date +%s); mkdir $a
      for f in detect.log events.1.jsonl events.jsonl ledger.count ledger.log obd_blocked runtime state super.state super.log; do
        if [ -e $f ]; then mv $f $a/; fi
      done
      echo "archived to /data/telltale/$a:"; ls $a' 2>&1
    echo "### exit=$?"
  } >"$logs/archive.log"
  tail -n 1 "$logs/archive.log" | grep -qx '### exit=0' || setup_fail archive
  say "setup archive: $(grep '^archived to' "$logs/archive.log")"
  {
    hdr deploy
    telltale/qnx/deploy.sh 2>&1; rc=$?
    echo "### deployed checksums (target):"
    ssh_t 'cd /data/telltale; for f in locd tt_detect tt_httpd tt_super ttctl tt_button tt_ai_probe r4_probe_codex.sh run_ai.sh; do cksum $f; done' 2>&1
    echo "### build checksums (Mac):"
    for f in locd tt_detect tt_httpd tt_super ttctl tt_button tt_ai_probe; do cksum "telltale/qnx/build/$f" | sed 's|telltale/qnx/build/||'; done
    for f in r4_probe_codex.sh run_ai.sh; do cksum "telltale/qnx/test/$f" | sed 's|telltale/qnx/test/||'; done
    echo "### exit=$rc"
  } >"$logs/deploy.log"
  tail -n 1 "$logs/deploy.log" | grep -qx '### exit=0' || setup_fail deploy
  mism=$(awk '/^### deployed checksums/ {m = 1; next} /^### build checksums/ {m = 2; next} /^###/ {m = 0}
              m == 1 {t[$3] = $1 " " $2} m == 2 {if (t[$3] != $1 " " $2) bad = bad " " $3}
              END {print bad}' "$logs/deploy.log")
  [ -z "$mism" ] || { say "deploy checksum mismatch:$mism"; setup_fail deploy; }
  say "setup deploy: $(grep -m1 'Telltale running' "$logs/deploy.log"); target checksums match the build"
fi

# ---- deployed web build hash (page chip; /api/state has no build field) ----
web_hash=$(curl -fsS --max-time 10 "$http/" 2>/dev/null | grep -o 'dashboard build [0-9A-Za-z-]*' | head -n 1 | sed 's/dashboard build //')
[ -n "$web_hash" ] || web_hash=unknown
say "deployed web build (page chip at $http/): $web_hash"

# ---- suites ----
fails=0
record() { # SUITE OK(0/1) SECS DETAIL
  if [ "$2" = 0 ]; then say "PASS $1 ($3 s) $4"; else say "FAIL $1 ($3 s) $4"; fails=$((fails + 1)); fi
}
run_target() { # SUITE: /data/telltale/SUITE.sh on the target as root
  local s=$1 f="$logs/$1.log" t0 rc ok last
  lock_ok || { say "FAIL $s (lock lost)"; fails=$((fails + 1)); return; }
  t0=$(date +%s)
  { hdr "$s"; ssh_t "sh /data/telltale/$s.sh" 2>&1; rc=$?; echo "### exit=$rc"; } >"$f"
  rc=$(tail -n 1 "$f" | sed -n 's/^### exit=//p')
  ok=1; [ "$rc" = 0 ] && ! grep -q '^FAIL' "$f" && ok=0
  # Evidence: the count of PASS lines and the last one; a suite without PASS
  # lines (run_c5 is a timing study) is quoted by its last output line.
  np=$(grep -c '^PASS' "$f")
  if [ "$np" -gt 0 ]; then last="$np PASS lines, last: $(grep '^PASS' "$f" | tail -n 1 | cut -c1-100)"
  else last="last line: $(grep -v '^###' "$f" | tail -n 1 | cut -c1-100)"; fi
  [ "$ok" = 0 ] || last=$(grep -m1 '^FAIL' "$f" | cut -c1-110)
  record "$s" "$ok" $(( $(date +%s) - t0 )) "exit=$rc | $last"
}

run_target run_ai

s=r4_probe_codex; f="$logs/$s.log"; t0=$(date +%s)
{ hdr "$s"; ssh_t "sh /data/telltale/$s.sh" 2>&1; echo "### exit=$?"; } >"$f"
rc=$(tail -n 1 "$f" | sed -n 's/^### exit=//p'); acc=$(grep -c '^ACCEPTED' "$f"); rej=$(grep -c '^REJECTED' "$f")
ok=1; [ "$rc" = 0 ] && [ "$acc" = 0 ] && [ "$rej" = "$probe_expect" ] && ok=0
record "$s" "$ok" $(( $(date +%s) - t0 )) "exit=$rc | accepted=$acc rejected=$rej (expect 0/$probe_expect)"

for s in run_r3fix run_g1_actions run_c1 run_c5 run_m2 run_proof; do run_target "$s"; done

s=button_pty; f="$logs/$s.log"; t0=$(date +%s)
{
  hdr "$s.exp"
  expect telltale/qnx/test/button_pty.exp "$logs/$s.transcript.txt" "${qnx_ssh_opts[@]}" root@localhost 2>&1
  echo "### exit=$?"
} >"$f"
rc=$(tail -n 1 "$f" | sed -n 's/^### exit=//p')
vp=$(grep -c 'VERDICT .* PASS:' "$f"); vf=$(grep -c 'VERDICT .* FAIL:' "$f")
ok=1; [ "$rc" = 0 ] && [ "$vf" = 0 ] && [ "$vp" = "$button_expect" ] && grep -q 'DONE fails=0' "$f" && ok=0
record "$s" "$ok" $(( $(date +%s) - t0 )) "exit=$rc | VERDICT PASS=$vp FAIL=$vf (expect $button_expect/0) | $(grep -m1 -o 'DONE fails=[0-9]*' "$f")"

s=contract_live; f="$logs/$s.log"; t0=$(date +%s)
{
  hdr "$s CONTRACT_URL=$http"
  if [ ! -d telltale/web/node_modules ]; then (cd telltale/web && npm ci 2>&1); fi
  (cd telltale/web && CONTRACT_URL="$http" CONTRACT_ALLOW_POST=1 node scripts/validate-contract.ts 2>&1)
  echo "### exit=$?"
} >"$f"
rc=$(tail -n 1 "$f" | sed -n 's/^### exit=//p'); tot=$(grep -m1 '^Total:' "$f")
ok=1; [ "$rc" = 0 ] && echo "$tot" | grep -q ', 0 failed$' && ok=0
record "$s" "$ok" $(( $(date +%s) - t0 )) "exit=$rc | ${tot:-no Total line}"

# The page chip again after the suites (the deployment must not have changed).
web_hash2=$(curl -fsS --max-time 10 "$http/" 2>/dev/null | grep -o 'dashboard build [0-9A-Za-z-]*' | head -n 1 | sed 's/dashboard build //')
say "deployed web build after the suites: ${web_hash2:-unknown}"
if [ "$fails" = 0 ]; then say "run_all: ALL PASS (git $sha, web $web_hash)"; else say "run_all: $fails suite(s) FAILED (git $sha, web $web_hash)"; fi
[ "$fails" = 0 ]

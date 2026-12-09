#!/usr/bin/env bash
# Freeze runner (Dec 11 feature freeze), round 3 after Codex-1's and Codex-2's
# reviews (docs/audits/CODEX-freeze-runner-review.md FZ-01..08 and
# CODEX-freeze-runner-review-r2.md R2-01..05). One command runs every suite we
# rely on against ONE QNX QEMU target, keeps each raw log in a new run
# directory, and prints one PASS/FAIL line per suite plus the deployed web build.
#
# Usage (from anywhere; paths are resolved from this file):
#   telltale/qnx/test/run_all.sh --target b --ssh-port 2223 [--http-port 9091] \
#       [--owner NAME] [--build] [--no-deploy]
#
#   --target NAME   b or c. The name alone fixes the SSH port, the HTTP port,
#                   the target directory (and so the LOCK) and the guest
#                   hostname, from the table below. tools/qemu/target-NAME.env
#                   is loaded in a clean shell and must agree with the table.
#   --ssh-port N    REQUIRED assertion: must equal the target's SSH port.
#   --http-port N   optional second assertion on the target's HTTP port.
#   --owner NAME    lock owner written to LOCK/owner (default: run_all).
#   --build         build with tools/qnx-docker.sh (fails on any compiler
#                   warning or error). Implied by a deploy (the default).
#   --no-deploy     run against what is already deployed: no stop, archive,
#                   build or deploy. The deployed binaries, scripts and web
#                   page must match this checkout, and the binaries must match
#                   telltale/qnx/build/FREEZE_BUILD written by a --build of
#                   this exact commit, or the run fails.
#
# The checkout must be clean (telltale/ and tools/, logs excepted). A suite
# counts PASS only with exit 0 AND its expected completion evidence: its
# ordered PASS ids (or verdict ids / case count), its completion line(s), no
# FAIL, ERROR or "skip" line; C5 also needs its flood and in-flight evidence.
# Contracts: live 24 rows, mock 23 rows, each exactly that many passed and 0
# failed (the rows bind status to body, SSE to real events, and include the
# setup/trigger requests).
#
# Lock: mkdir "$QNX_TARGET_DIR/LOCK" (atomic; its inode is recorded), the EXIT
# trap, then owner/token/since (each write checked). Before every stage the
# lock must still be the same directory with this run's token. Release moves
# only that directory, to a unique name under ~/qnx-targets/lock-archive/, and
# happens BEFORE the final verdict, which records it.
#
# Raw logs: telltale/qnx/logs/freeze/<target>/<UTC time>-<git sha>/ (a new
# directory per run; noclobber, so no log is ever overwritten).
# Exit: 0 all PASS; 1 a suite or end check failed; 2 usage; 3 target
# assertion; 4 lock busy; 5 setup failed; 6 lock lost or not released;
# 7 evidence not written.
set -uo pipefail
set -C   # noclobber: ">" never replaces an existing file
export LC_ALL=C

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../../.." && pwd -P)"

usage() { sed -n '9,26p' "$0" >&2; exit 2; }
need_val() { [ $# -ge 2 ] && [ -n "$2" ] && case "$2" in --*) false ;; *) true ;; esac ||
  { echo "run_all: option $1 needs a value" >&2; usage; }; }
target= want_ssh= want_http= owner=run_all do_build=0 do_deploy=1
while [ $# -gt 0 ]; do
  case "$1" in
    --target) need_val "$@"; target=$2; shift 2 ;;
    --ssh-port) need_val "$@"; want_ssh=$2; shift 2 ;;
    --http-port) need_val "$@"; want_http=$2; shift 2 ;;
    --owner) need_val "$@"; owner=$2; shift 2 ;;
    --build) do_build=1; shift ;;
    --no-deploy) do_deploy=0; shift ;;
    *) echo "run_all: unknown option '$1'" >&2; usage ;;
  esac
done

# ---- FZ-03 / FZ-08: one target name decides every transport; assert first ----
# FZ-03 r2: the lock root comes from the account database, not the environment.
user_home=$(eval echo "~$(id -un)")
real_home=$(cd "$user_home" 2>/dev/null && pwd -P) || { echo "run_all: refusing: cannot resolve the home of $(id -un)" >&2; exit 3; }
if [ -n "${TT_REAL_HOME:-}" ] && [ "$(cd "$TT_REAL_HOME" 2>/dev/null && pwd -P)" != "$real_home" ]; then
  echo "run_all: refusing: TT_REAL_HOME=$TT_REAL_HOME is not $(id -un)'s home $real_home" >&2; exit 3
fi
case "$target" in
  b) t_ssh=2223 t_http=9091 t_dir=qemu-aarch64le-b t_host=qnx-cockpit-b ;;
  c) t_ssh=2224 t_http=9092 t_dir=qemu-aarch64le-c t_host=qnx-cockpit-c ;;
  '') echo "run_all: refusing: --target b|c is required" >&2; exit 3 ;;
  *) echo "run_all: refusing: unknown target '$target' (b or c; target A is not run by this script)" >&2; exit 3 ;;
esac
case "$want_ssh" in ''|*[!0-9]*)
  echo "run_all: refusing: assert the SSH port with --ssh-port N (target $target uses $t_ssh)" >&2; exit 3 ;;
esac
[ "$want_ssh" = "$t_ssh" ] || { echo "run_all: refusing: --ssh-port $want_ssh is not target $target's SSH port $t_ssh" >&2; exit 3; }
if [ -n "$want_http" ] && [ "$want_http" != "$t_http" ]; then
  echo "run_all: refusing: --http-port $want_http is not target $target's HTTP port $t_http" >&2; exit 3
fi
[ -n "$owner" ] || usage
t_tdir="$real_home/qnx-targets/$t_dir"
env_file="$root/tools/qemu/target-$target.env"
[ -f "$env_file" ] && [ ! -L "$env_file" ] || { echo "run_all: refusing: $env_file missing or a symlink" >&2; exit 3; }
# Load the env file in a clean shell (nothing inherited) and compare every field.
load_env() { env -i HOME="$HOME" TT_REAL_HOME="$real_home" PATH=/usr/bin:/bin /bin/bash -c "set -eu; . \"\$1\"; $1" _ "$env_file"; }
got=$(load_env 'printf "%s|%s|%s|%s\n" "$QNX_SSH_PORT" "$QNX_TELEMETRY_PORT" "$QNX_TARGET_DIR" "$QNX_HOSTNAME"') ||
  { echo "run_all: refusing: could not load $env_file" >&2; exit 3; }
if [ "$got" != "$t_ssh|$t_http|$t_tdir|$t_host" ]; then
  echo "run_all: refusing: $env_file gives '$got', target table says '$t_ssh|$t_http|$t_tdir|$t_host'" >&2; exit 3
fi
t_mac=$(load_env 'printf %s "$QNX_GUEST_MAC"') || exit 3
[ -d "$t_tdir" ] && [ "$(cd "$t_tdir" && pwd -P)" = "$t_tdir" ] ||
  { echo "run_all: refusing: target directory $t_tdir does not exist or is not canonical (symlink)" >&2; exit 3; }
unset QNX_SSH_KEY QNX_SSH_USER QNX_GUEST_HTTP_PORT
export QNX_SSH_PORT=$t_ssh QNX_TELEMETRY_PORT=$t_http QNX_TARGET_DIR=$t_tdir QNX_HOSTNAME=$t_host QNX_GUEST_MAC=$t_mac
export QNX_SSH_ISOLATE=1   # ssh ignores ~/.ssh/config (tools/qemu/config.sh)
# shellcheck disable=SC1091
source "$root/tools/qemu/config.sh"
[ "$QNX_SSH_PORT" = "$t_ssh" ] && [ "$QNX_TELEMETRY_PORT" = "$t_http" ] && [ "$QNX_TARGET_DIR" = "$t_tdir" ] ||
  { echo "run_all: refusing: tools/qemu/config.sh changed the target" >&2; exit 3; }
http="http://127.0.0.1:$t_http"
ssh_t() { "$root/tools/qemu/ssh.sh" "$@"; }
# HTTP on the Mac: no redirects, http only, bounded. Prints the status code.
hget() { curl -q --noproxy '*' -sS --proto =http --max-redirs 0 --max-time 15 -o "$2" -w '%{http_code}' "$http$1"; }

# ---- FZ-04: lock with a per-run token ----
lock="$t_tdir/LOCK"
lock_archive="$real_home/qnx-targets/lock-archive"
token="$(date -u +%Y%m%dT%H%M%SZ)-$$-$RANDOM$RANDOM"
if ! mkdir "$lock" 2>/dev/null; then
  echo "run_all: refusing: $lock is held by: $(head -n 1 "$lock/owner" 2>/dev/null || echo '?')" >&2; exit 4
fi
lock_ino=$(stat -f %i "$lock") || { rmdir "$lock"; exit 5; }   # identity of OUR directory
lock_written=0 released=0 release_msg=
lock_ok() { [ "$(stat -f %i "$lock" 2>/dev/null)" = "$lock_ino" ] && [ "$(cat "$lock/token" 2>/dev/null)" = "$token" ]; }
release_lock() { # returns 0 only if this run's own lock was archived; sets release_msg
  local dest
  released=1
  # R2-04: move only the directory this run created (same inode), and, once the
  # metadata is written, only while it still carries this run's token. A
  # replacement lock is never touched, even after a partial initialisation.
  if [ "$(stat -f %i "$lock" 2>/dev/null)" != "$lock_ino" ]; then
    release_msg="LOCK LOST: $lock is not the directory this run created; not touching it"; return 1
  fi
  if [ "$lock_written" = 1 ] && ! lock_ok; then
    release_msg="LOCK LOST: $lock no longer carries token $token; not touching it"; return 1
  fi
  dest="$lock_archive/$t_dir-LOCK-freeze-$token"; [ "$lock_written" = 1 ] || dest="$dest-incomplete"
  if mkdir -p "$lock_archive" && mv "$lock" "$dest"; then
    release_msg="lock released $(date -u +%FT%TZ) -> $dest"; return 0
  fi
  release_msg="LOCK RELEASE FAILED for $lock (token $token); release it by hand"; return 1
}
on_exit() { # early exits: release, and record the result in the run directory when there is one
  local rc=$?
  if [ "$released" = 0 ]; then
    release_lock || rc=6   # a lost or unreleased lock always ends as exit 6
    echo "$release_msg" >&2
    [ -n "${run_dir:-}" ] && [ -d "$run_dir" ] && printf '%s\n' "$release_msg (exit $rc)" >>"$run_dir/SUMMARY.txt"
  fi
  exit "$rc"
}
trap on_exit EXIT
trap 'exit 130' INT TERM
printf '%s\n' "$owner" >"$lock/owner" && printf '%s\n' "$token" >"$lock/token" &&
  printf 'run_all.sh pid %s %s\n' "$$" "$(date -u +%FT%TZ)" >"$lock/since" ||
  { echo "run_all: could not write lock metadata in $lock" >&2; exit 5; }
lock_written=1
summary=/dev/null
need_lock() { lock_ok || { echo "run_all: LOCK LOST before $1 (token $token)" | tee -a "$summary" >&2; exit 6; }; }

# ---- FZ-05: a new run directory, every evidence write checked ----
cd "$root" || exit 5
sha=$(git rev-parse --short=7 HEAD) || exit 5
run_dir="$root/telltale/qnx/logs/freeze/$target/$(date -u +%Y%m%dT%H%M%SZ)-$sha"
mkdir -p "$(dirname "$run_dir")" && mkdir "$run_dir" ||
  { echo "run_all: could not create a new run directory $run_dir" >&2; exit 7; }
summary="$run_dir/SUMMARY.txt"
say() { echo "$*"; printf '%s\n' "$*" >>"$summary" || { echo "run_all: cannot write $summary" >&2; exit 7; }; }
logf() { [ ! -e "$run_dir/$1.log" ] && echo "$run_dir/$1.log"; }
dirty=$(git status --porcelain -- telltale tools ':!telltale/qnx/logs' | wc -l | tr -d ' ')
hdr() { echo "### suite=$1 git=$sha dirty=$dirty target=$target ssh=$t_ssh http=$t_http dir=$t_tdir token=$token $(date -u +%FT%TZ)"; }
say "run_all: git $sha (dirty files under telltale/ tools/: $dirty), target $target, env $env_file"
say "run_all: ssh localhost:$t_ssh, http $http, lock $lock (owner $owner, token $token)"
say "run_all: run directory ${run_dir#$root/}"
# R2-03: evidence is attributed to a commit only from a clean checkout.
[ "$dirty" = 0 ] || { say "run_all: refusing: $dirty uncommitted file(s) under telltale/ tools/ (commit first)"; exit 5; }
full_sha=$(git rev-parse HEAD) || exit 5
[ "$do_deploy" = 1 ] && do_build=1   # R2-03: a deploy always ships a fresh build of this commit

# ---- FZ-07: setup, each step must succeed before the next side effect ----
setup_fail() { say "SETUP FAIL $1 (see ${run_dir#$root/}/$1.log)"; exit 5; }
endmark() { tail -n 1 "$1" | grep -qx '### exit=0'; }
xcode() { tail -n 1 "$1" | sed -n 's/^### exit=//p'; }

need_lock identity; f=$(logf identity) || exit 7
{ hdr identity; ssh_t 'hostname' 2>&1; echo "### exit=$?"; } >"$f" || exit 7
guest=$(sed -n '2p' "$f")
endmark "$f" && [ "$guest" = "$t_host" ] || setup_fail identity
say "setup identity: ssh localhost:$t_ssh reaches guest '$guest'"

if [ "$do_build" = 1 ]; then
  need_lock build; f=$(logf build) || exit 7
  { hdr build; tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx' 2>&1; echo "### exit=$?"; } >"$f" || exit 7
  diag=$(grep -ciE 'warning:|error:' "$f")
  endmark "$f" && [ "$diag" = 0 ] || setup_fail build
  say "setup build: exit 0, $diag diagnostics"
  # R2-03: bind the fresh native artifacts to the commit that built them.
  { echo "commit $full_sha"; for b in $(sed -n 's/^files=(\([^)]*\)).*/\1/p' telltale/qnx/deploy.sh); do
      cksum "telltale/qnx/build/$b" | sed 's|telltale/qnx/build/||'; done; } >telltale/qnx/build/FREEZE_BUILD.tmp &&
    mv -f telltale/qnx/build/FREEZE_BUILD.tmp telltale/qnx/build/FREEZE_BUILD || setup_fail build
fi
# Every run (deploy or not) needs a build manifest written by a build of THIS commit.
need_lock build-manifest
bm=telltale/qnx/build/FREEZE_BUILD
[ "$(sed -n '1s/^commit //p' "$bm" 2>/dev/null)" = "$full_sha" ] ||
  { say "SETUP FAIL build-manifest: $bm is missing or from another commit ($(head -n 1 "$bm" 2>/dev/null)); run with --build"; exit 5; }
cp "$bm" "$run_dir/build-manifest.txt" || exit 7
say "setup build-manifest: native artifacts built at commit $full_sha"

need_lock npm; f=$(logf npm) || exit 7
{
  hdr npm
  if [ -d telltale/web/node_modules ]; then echo "node_modules present"; echo "### exit=0"
  else (cd telltale/web && npm ci 2>&1); echo "### exit=$?"; fi
} >"$f" || exit 7
endmark "$f" || setup_fail npm

if [ "$do_deploy" = 1 ]; then
  need_lock stop; f=$(logf stop) || exit 7
  {
    hdr stop
    telltale/qnx/deploy.sh --stop 2>&1; rc=$?; echo "### deploy.sh --stop exit=$rc"
    if [ "$rc" = 0 ]; then
      echo "### /data/telltale processes still running (pidin):"
      # R2-05: the listing itself must succeed before its rows are counted.
      ssh_t 'l=$(pidin -F "%a %n") || { echo "pidin FAILED"; exit 2; }; [ -n "$l" ] || { echo "pidin EMPTY"; exit 2; }
        printf "%s\n" "$l" | awk '"'"'$2 ~ "^/?data/telltale/" {print; n++} END {print "count=" n + 0; exit (n > 0)}'"'"'' 2>&1
      echo "### exit=$?"
    else
      echo "### exit=$rc"
    fi
  } >"$f" || exit 7
  endmark "$f" && grep -qx 'count=0' "$f" || setup_fail stop
  say "setup stop: deploy.sh --stop exit 0; pidin shows 0 /data/telltale processes"

  need_lock archive; f=$(logf archive) || exit 7
  {
    hdr archive
    ssh_t "set -e; cd /data/telltale; a=archive-freeze-$token; mkdir \$a
      for f in detect.log events.1.jsonl events.jsonl ledger.count ledger.log obd_blocked runtime state super.state super.log; do
        if [ -e \$f ]; then mv \$f \$a/; fi
      done
      echo \"archived to /data/telltale/\$a:\"; ls \$a" 2>&1
    echo "### exit=$?"
  } >"$f" || exit 7
  endmark "$f" || setup_fail archive
  say "setup archive: $(grep '^archived to' "$f")"

  need_lock deploy; f=$(logf deploy) || exit 7
  { hdr deploy; TT_RELEASE=1 telltale/qnx/deploy.sh 2>&1; echo "### exit=$?"; } >"$f" || exit 7
  endmark "$f" || setup_fail deploy
  say "setup deploy: $(grep -m1 'Telltale running' "$f") (web built with TT_RELEASE=1)"
fi

# ---- FZ-06 / R2-03: deployed manifest (every binary, every test script, the web page),
# checked against this checkout and against the commit-bound build manifest, at the
# start and again after the suites. ----
bins=$(sed -n 's/^files=(\([^)]*\)).*/\1/p' telltale/qnx/deploy.sh)
tests=$(sed -n 's/^tests=(\([^)]*\)).*/\1/p' telltale/qnx/deploy.sh)
[ -n "$bins" ] && [ -n "$tests" ] || setup_fail manifest
nbins=$(echo $bins | wc -w | tr -d ' ') ntests=$(echo $tests | wc -w | tr -d ' ')
nexp=$((nbins + ntests + 1))
check_manifest() { # LABEL -> 0 if target = local = build manifest; sets mres
  local f
  need_lock "manifest-$1"; f=$(logf "manifest-$1") || exit 7
  {
    hdr "manifest-$1"
    echo "### target:"
    ssh_t "cd /data/telltale && cksum $bins $tests web/index.html" 2>&1; echo "### target rc=$?"
    echo "### local:"
    ( set -e
      for b in $bins; do cksum "telltale/qnx/build/$b" | sed 's|telltale/qnx/build/||'; done
      for t in $tests; do cksum "telltale/qnx/test/$t" | sed 's|telltale/qnx/test/||'; done
      cksum telltale/web/dist/index.html | sed 's|telltale/web/dist/|web/|' ); echo "### local rc=$?"
    echo "### build manifest ($bm):"
    cat "$bm"
    echo "### exit=0"
  } >"$f" || exit 7
  mres=$(awk -v n="$nexp" -v nb="$nbins" '/^### target:/ {m = 1; next} /^### local:/ {m = 2; next} /^### build manifest/ {m = 3; next} /^###/ {m = 0; next}
    m == 1 && NF == 3 {t[$3] = $1 " " $2; nt++}
    m == 2 && NF == 3 {nl++; l[$3] = $1 " " $2; if (!($3 in t)) bad = bad " " $3 "(missing)"; else if (t[$3] != $1 " " $2) bad = bad " " $3}
    m == 3 && NF == 3 {nm++; if (l[$3] != $1 " " $2) bad = bad " " $3 "(not the commit build)"}
    END {if (nt != n || nl != n || nm != nb) bad = bad " rows target=" nt + 0 " local=" nl + 0 " build=" nm + 0 " expected=" n "/" nb; print bad}' "$f")
  grep -qx '### target rc=0' "$f" && grep -qx '### local rc=0' "$f" && [ -z "$mres" ]
}
check_manifest start || { say "manifest mismatch:${mres:- (a checksum command failed)}"; setup_fail manifest-start; }
say "setup manifest: $nexp deployed files ($nbins binaries, $ntests test scripts, web/index.html) = this checkout; the $nbins binaries = the build of $sha"

# ---- FZ-03 / FZ-06: bind HTTP to the same VM, and pin the web build ----
nonce_check() { # LABEL: write a token file over ssh, read it over HTTP, move it away
  local lbl=$1 nf="freeze-nonce-$token-$1.txt" body code
  need_lock "nonce-$lbl"
  ssh_t "umask 022; printf '%s\n' '$token-$lbl' >/data/telltale/web/$nf" || return 1
  code=$(hget "/$nf" "$run_dir/nonce-$lbl.body") || code="curl-failed:$code"
  body=$(cat "$run_dir/nonce-$lbl.body" 2>/dev/null)
  ssh_t "mkdir -p /data/telltale/freeze-nonces && mv /data/telltale/web/$nf /data/telltale/freeze-nonces/" || return 1
  [ "$code" = 200 ] && [ "$body" = "$token-$lbl" ] || { say "binding $lbl: HTTP $code, body '$(echo "$body" | cut -c1-60)'"; return 1; }
  say "binding $lbl: $http/ served the token file just written over ssh localhost:$t_ssh (HTTP $code)"
}
web_id() { # LABEL -> sets wh (chip hash) and wsum (cksum of the served page)
  local code
  code=$(hget / "$run_dir/web-$1.html") || code="curl-failed:$code"
  wh=$(grep -o 'dashboard build [0-9a-z-]*' "$run_dir/web-$1.html" 2>/dev/null | head -n 1 | sed 's/dashboard build //')
  wsum=$(cksum <"$run_dir/web-$1.html" 2>/dev/null)
  [ "$code" = 200 ] || wh="HTTP-$code"
}
nonce_check start || { say "binding start: FAIL ($http is not shown to be the VM behind ssh localhost:$t_ssh)"; exit 5; }
web_id start; web_start=$wh web_sum_start=$wsum
local_sum=$(cksum <telltale/web/dist/index.html)
same=no; [ "$web_sum_start" = "$local_sum" ] && same=yes
if [ "$web_start" = "$sha" ] && [ "$same" = yes ]; then
  say "deployed web build (page chip at $http/): $web_start = git $sha; served page bytes = telltale/web/dist/index.html"
else
  say "deployed web build (page chip at $http/): '${web_start:-none}', expected $sha; served bytes = local dist: $same"
  exit 5
fi

# ---- FZ-01: suites, each judged by exit status AND expected completion evidence ----
fails=0
record() { # SUITE OK SECS DETAIL
  if [ "$2" = 0 ]; then say "PASS $1 ($3 s) $4"; else say "FAIL $1 ($3 s) $4"; fails=$((fails + 1)); fi
}
pass_sig() { awk '/^PASS / {print $2; next} / PASS(:| |$)/ && !/^###/ {sub(/ PASS.*/, ""); print}' "$1" | tr '\n' '|'; }
# Expected PASS ids (in order) and completion lines, from the suites at the freeze.
expect_for() {
  sig= done_lines=
  case "$1" in
    run_ai) sig='A1|A2|A3|A4|A5|A6|A7|A8|A9|A10|A11|A12|A13|A14|'; done_lines='T-AI-1 acceptance suite complete.' ;;
    run_r3fix) sig='R3A-07|R3A-06-mode|Q-DQ-cause-timeout|Q-DQ-cause-restart|R3A-06-obd|Q-DQ-last-crash|Q-DQ-ble-days|'
      done_lines='R3-FIX on-target checks complete.' ;;
    run_g1_actions) sig='G1-01|G1-04|'; done_lines='G1 actions checks complete.' ;;
    run_c1) sig='1:|2:|3:|4:|5:|6:|7:|8:|9|1:|2:|3:|4:|5:|A1|A2|A3|A4|A5|A6|A6|1:|2:|3:|4:|'
      done_lines='T-CORE-3 acceptance suite complete.|C1 acceptance suite complete.' ;;
    run_m2) sig='F1|F3|F4 + A-m1|B1|R3|B2|C1 + D6|C2|G0-04 / B-1 + N1|C8|B4.6|B4|B5|B6 + C4 + G1-C6|'
      done_lines='M2 + G1 target checks complete.' ;;
    run_proof) sig='PROOF-REPLAY:|' ;;
    run_c5) done_lines='C5 study complete.' ;;
  esac
}
generic_checks() { # FILE -> sets why (empty if fine)
  why=
  endmark "$1" || why="exit=$(xcode "$1")"
  grep -q '^FAIL' "$1" && why="$why; $(grep -m1 '^FAIL' "$1" | cut -c1-100)"
  grep -qi 'skip' "$1" && why="$why; skip: $(grep -m1 -i 'skip' "$1" | cut -c1-80)"
  grep -q '^ERROR' "$1" && why="$why; $(grep -m1 '^ERROR' "$1" | cut -c1-100)"
}
run_target() { # SUITE: /data/telltale/SUITE.sh on the target as root
  local s=$1 f t0 got ok detail l n
  need_lock "$s"; f=$(logf "$s") || exit 7; t0=$(date +%s)
  { hdr "$s"; ssh_t "sh /data/telltale/$s.sh" 2>&1; echo "### exit=$?"; } >"$f" || exit 7
  expect_for "$s"; generic_checks "$f"
  got=$(pass_sig "$f")
  [ "$got" = "$sig" ] || why="$why; PASS ids '$got' != expected '$sig'"
  if [ -n "$done_lines" ]; then
    IFS='|'; for l in $done_lines; do grep -qxF "$l" "$f" || why="$why; missing completion line '$l'"; done; unset IFS
  fi
  if [ "$s" = run_c5 ]; then # timing study: 4 scenarios x 10 restarts in its SUMMARY section
    n=$(awk '/^===== SUMMARY/ {m = 1; next} m && $2 == "restart_ms" && $3 == "n=10" {print $1}' "$f" | sort -u |
        grep -cxE 'idle|http_flood|crash_in_flight|verify_in_flight')
    [ "$n" = 4 ] || why="$why; SUMMARY has $n of 4 scenarios with n=10"
    # R2-02: the flood really loaded tt_httpd during the samples, and every in-flight
    # web client completed its request.
    grep -qE '^flood evidence: 4/4 loaders served during the http_flood samples \(\+[1-9][0-9]* \+[1-9][0-9]* \+[1-9][0-9]* \+[1-9][0-9]* HTTP 200\)$' "$f" ||
      why="$why; no flood evidence (4/4 loaders served)"
    for l in crash_in_flight verify_in_flight; do
      grep -qxF "in-flight evidence: $l 10/10 web clients completed their request (web_client_exit=0)" "$f" || why="$why; no in-flight evidence for $l"
    done
    detail="flood 4/4 loaders served, in-flight 10/10 + 10/10 clients completed; 4 scenarios x n=10 restarts: $(awk '/^===== SUMMARY/ {m = 1; next} m && $2 == "restart_ms" {printf "%s %s; ", $1, $5}' "$f")"
  else
    detail="$(printf '%s' "$sig" | tr -cd '|' | wc -c | tr -d ' ') PASS ids in order: ${sig%|}"
  fi
  ok=0; [ -z "$why" ] || { ok=1; detail="${why#; }"; }
  record "$s" "$ok" $(( $(date +%s) - t0 )) "exit=$(xcode "$f") | $(echo "$detail" | cut -c1-220)"
}

run_target run_ai

s=r4_probe_codex; need_lock "$s"; f=$(logf "$s") || exit 7; t0=$(date +%s)
{ hdr "$s"; ssh_t "sh /data/telltale/$s.sh" 2>&1; echo "### exit=$?"; } >"$f" || exit 7
generic_checks "$f"
probe_ids=$(grep '^REJECTED P[0-9][0-9] ' "$f" | awk '{print $2}' | tr '\n' ' ')
want_ids=$(i=1; while [ $i -le 31 ]; do printf 'P%02d ' $i; i=$((i + 1)); done)
grep -q '^PRECONDITION OK: F1 present, chain_verified=true' "$f" || why="$why; no chain-verified F1 precondition"
grep -q '^CONTROL  accepted HTTP 200 ' "$f" || why="$why; positive control not accepted"
[ "$probe_ids" = "$want_ids" ] || why="$why; REJECTED ids are not P01..P31 in order"
[ "$(grep -c '^REJECTED P[0-9][0-9] .* HTTP 422 {"accepted":false,"reasons":\["' "$f")" = 31 ] || why="$why; not 31 structured HTTP 422 refusals"
grep -qx 'probe done control=accepted cases=31 rejected=31 accepted=0 errors=0' "$f" || why="$why; final line: $(grep '^probe done' "$f")"
ok=0; [ -z "$why" ] || ok=1
record "$s" "$ok" $(( $(date +%s) - t0 )) "exit=$(xcode "$f") | $( [ "$ok" = 0 ] && echo "F1 chain-verified, control accepted (200); P01..P31 each HTTP 422 with reasons; $(grep '^probe done' "$f")" || echo "${why#; }" | cut -c1-200)"

for s in run_r3fix run_g1_actions run_c1 run_c5 run_m2 run_proof; do run_target "$s"; done

s=button_pty; need_lock "$s"; f=$(logf "$s") || exit 7; t0=$(date +%s)
{
  hdr "$s.exp"
  env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u all_proxy \
    expect telltale/qnx/test/button_pty.exp "$run_dir/$s.transcript.txt" "${qnx_ssh_opts[@]}" root@localhost 2>&1
  echo "### exit=$?"
} >"$f" || exit 7
generic_checks "$f"
bsig=$(grep -o 'VERDICT [A-Za-z0-9-]* PASS' "$f" | awk '{print $2}' | tr '\n' '|')
want_b='B1|B2a|B2b|B2c|B3|B4|B6a|B6b|TB02-keys|CTRL-C|TB02-TSTP|TB02-QUIT|TB02-TERM|'
[ "$bsig" = "$want_b" ] || why="$why; VERDICT PASS ids '$bsig' != expected '$want_b'"
grep -q 'VERDICT .* FAIL' "$f" && why="$why; $(grep -m1 'VERDICT .* FAIL' "$f" | cut -c1-100)"
grep -q 'DONE fails=0' "$f" || why="$why; no 'DONE fails=0'"
[ -s "$run_dir/$s.transcript.txt" ] || why="$why; no transcript $s.transcript.txt"
ok=0; [ -z "$why" ] || ok=1
record "$s" "$ok" $(( $(date +%s) - t0 )) "exit=$(xcode "$f") | $( [ "$ok" = 0 ] && echo "13 VERDICT PASS in order (${want_b%|}), DONE fails=0" || echo "${why#; }" | cut -c1-200)"

contract() { # NAME TOTAL [CONTRACT_URL]
  local s=$1 want=$2 url=${3:-} nok
  need_lock "$s"; f=$(logf "$s") || exit 7; t0=$(date +%s)
  {
    hdr "$s${url:+ CONTRACT_URL=$url}"
    # FZ-03 r2: no proxy variables; the mock run never inherits the live target variables.
    noprox="env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u all_proxy -u NODE_USE_ENV_PROXY -u CONTRACT_URL -u CONTRACT_ALLOW_POST"
    if [ -n "$url" ]; then (cd telltale/web && $noprox CONTRACT_URL="$url" CONTRACT_ALLOW_POST=1 node scripts/validate-contract.ts 2>&1)
    else (cd telltale/web && $noprox CONTRACT_NO_README=1 node scripts/validate-contract.ts 2>&1); fi
    echo "### exit=$?"
  } >"$f" || exit 7
  why=; endmark "$f" || why="exit=$(xcode "$f")"
  grep -qx "Total: $want passed, 0 failed" "$f" || why="$why; $(grep -m1 '^Total:' "$f" || echo 'no Total line') (expected $want passed)"
  nok=$(awk '/=== CONTRACT VALIDATION SUMMARY ===/ {m = 1; next} m && /^  ✓ / {n++} END {print n + 0}' "$f")
  grep -q '^  ✗ ' "$f" && why="$why; $(grep -m1 '^  ✗ ' "$f" | cut -c1-90)"
  [ "$nok" = "$want" ] || why="$why; $nok summary checks, expected $want"
  ok=0; [ -z "$why" ] || ok=1
  record "$s" "$ok" $(( $(date +%s) - t0 )) "exit=$(xcode "$f") | $( [ "$ok" = 0 ] && echo "$(grep -m1 '^Total:' "$f") ($nok checks in the summary)" || echo "${why#; }" | cut -c1-200)"
}
# R2-01: each includes the "Setup and trigger requests" row and a stream with required event types.
contract contract_live 24 "$http"
contract contract_mock 23

# ---- FZ-06: the same VM, the same deployed files and the same web build at the end ----
end_ok=0
nonce_check end || { say "binding end: FAIL"; end_ok=1; }
if check_manifest end; then say "manifest end: the $nexp deployed files are unchanged"
else say "manifest end: MISMATCH:${mres:- (a checksum command failed)}"; end_ok=1; fi
web_id end
if [ "$wh" = "$web_start" ] && [ "$wsum" = "$web_sum_start" ]; then
  say "deployed web build after the suites: $wh (served page bytes unchanged)"
else
  say "deployed web build CHANGED during the run: start $web_start, end '${wh:-none}' (bytes same: $([ "$wsum" = "$web_sum_start" ] && echo yes || echo no))"; end_ok=1
fi
# R2-04: release the lock BEFORE the verdict, and record the release in the run directory.
rel_ok=0; release_lock || rel_ok=1
say "$release_msg"
if [ "$fails" = 0 ] && [ "$end_ok" = 0 ] && [ "$rel_ok" = 0 ]; then
  say "run_all: ALL PASS (target $target, git $sha, web $web_start, logs ${run_dir#$root/})"; exit 0
fi
say "run_all: FAILED: $fails suite(s), end checks $([ "$end_ok" = 0 ] && echo ok || echo FAILED), lock release $([ "$rel_ok" = 0 ] && echo ok || echo FAILED) (target $target, git $sha, web $web_start)"
[ "$rel_ok" = 0 ] || exit 6
exit 1

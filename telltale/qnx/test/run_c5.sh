#!/bin/sh
# G1-02 / C5-lite: guardian restart time, idle vs under an HTTP flood, and the
# priority tt_super's threads run at while serving web work. Inside the guest
# as root, deployed. Usage: sh run_c5.sh [TRIALS]
set -u
export LC_ALL=C
D=/data/telltale
N=${1:-10}
CURL=/system/bin/curl
URL=http://127.0.0.1:9090
fail() { echo "FAIL: $*" >&2; cleanup; exit 1; }
loaders=
cleanup() {
    for p in $loaders; do kill -9 "$p" 2>/dev/null; done
    loaders=
    for p in $(pidin -F '%a %A' | awk '/[w]hile :; do c=/ {print $1}'); do kill -9 "$p" 2>/dev/null; done
    for p in $(pidin -F '%a %A' | awk '/[c]url .*127\.0\.0\.1:9090/ {print $1}'); do kill -9 "$p" 2>/dev/null; done
}
trap cleanup EXIT
[ "$(id -u)" -eq 0 ] || fail "run as root"

H='-H Origin:http://127.0.0.1:9090 -H Content-Type:application/json -H X-Telltale-Driver:1'
# R2-02: each loader counts the requests that got HTTP 200 in /tmp/c5.load.K,
# so the run can show every loader was really served during the samples.
loader() { # K CURL-ARGS...
    k=$1; shift
    echo 0 >/tmp/c5.load.$k
    on -p 10r sh -c "n=0; while :; do c=\$($CURL -s -o /dev/null -w '%{http_code}' -m 20 $*); [ \"\$c\" = 200 ] && n=\$((n + 1)) && echo \$n >/tmp/c5.load.$k; done" </dev/null >/dev/null 2>&1 &
    loaders="$loaders $!"
}
flood() { # every loop runs at tt_httpd's own class/priority (OTHER 10)
    loader 1 "$URL/api/ledger/verify"
    loader 2 "$URL/api/ledger/verify"
    loader 3 "-X POST $H -d '{\"action\":\"crash\"}' $URL/api/control"
    loader 4 "$URL/api/state"
}
loads() { for k in 1 2 3 4; do printf '%s ' "$(cat /tmp/c5.load.$k 2>/dev/null || echo 0)"; done; }
stats() { # label file
    awk -v label="$1" '{ v[NR] = $1 }
    END { for (i = 1; i <= NR; i++) for (j = i + 1; j <= NR; j++) if (v[j] < v[i]) { t = v[i]; v[i] = v[j]; v[j] = t }
          med = NR % 2 ? v[(NR + 1) / 2] : (v[NR / 2] + v[NR / 2 + 1]) / 2; k = int(0.95 * NR); if (k < 0.95 * NR) k++
          printf "%-16s restart_ms n=%d min=%d median=%.1f p95=%d max=%d\n", label, NR, v[1], med, v[k], v[NR] }' "$2"
}
restarts() { # label [crash|verify]
    if [ -n "${2:-}" ]; then "$D/tt_c5_probe" restart-with "$2" "$N"; else "$D/tt_c5_probe" restart "$N"; fi | tee "/tmp/c5.$1"
    sed -n 's/.*restart_ms=\([0-9]*\).*/\1/p' "/tmp/c5.$1" >"/tmp/c5.$1.v"
    [ "$(wc -l <"/tmp/c5.$1.v" | tr -d ' ')" -eq "$N" ] || fail "$1: missing restart samples"
    stats "$1" "/tmp/c5.$1.v" | tee -a /tmp/c5.summary
}

echo "Telltale G1-02 / C5-lite: guardian restart vs HTTP flood (EMULATED: QEMU TCG, A/B only)"
uname -a
: >/tmp/c5.summary
echo "tt_super threads (pid tid name prio state):"
pidin -F '%a %b %n %p %J' | awk '$3 ~ /tt_super$/'

echo "===== IDLE ====="
restarts idle

echo "===== HTTP FLOOD (2 x /api/ledger/verify, 1 x POST crash, 1 x /api/state loops at OTHER 10) ====="
flood
sleep 2
echo "tt_super threads under the flood (pid tid name prio state), sampled 5 times:"
for k in 1 2 3 4 5; do pidin -F '%a %b %n %p %J' | awk '$3 ~ /tt_super$/'; sleep 0.2; done | sort | uniq -c
echo "locd dispatch thread under the flood:"
pidin -F '%a %b %n %p %J' | awk '$3 ~ /locd$/ && $2 == 1'
before=$(loads)
restarts http_flood
after=$(loads)
cleanup
echo "flood loaders HTTP 200 counts before the samples: $before; after: $after"
set -- $before; b1=$1 b2=$2 b3=$3 b4=$4; set -- $after
[ "$1" -gt "$b1" ] && [ "$2" -gt "$b2" ] && [ "$3" -gt "$b3" ] && [ "$4" -gt "$b4" ] ||
    fail "a flood loader was not served during the http_flood samples ($before -> $after)"
echo "flood evidence: 4/4 loaders served during the http_flood samples (+$(($1 - b1)) +$(($2 - b2)) +$(($3 - b3)) +$(($4 - b4)) HTTP 200)"

echo "===== WEB REQUEST IN FLIGHT AT THE DEATH: TT_SUP_CRASH (crashd retries while locd is gone) ====="
inflight() { # label: every trial's web client must have completed its request (exit 0)
    ok=$(grep -c 'web_client_exit=0$' "/tmp/c5.$1")
    [ "$ok" -eq "$N" ] || fail "$1: only $ok/$N in-flight web clients completed ($(grep -o 'web_client_exit=[0-9-]*' "/tmp/c5.$1" | sort | uniq -c | tr '\n' ' '))"
    echo "in-flight evidence: $1 $ok/$N web clients completed their request (web_client_exit=0)"
}
restarts crash_in_flight crash
inflight crash_in_flight
echo "===== WEB REQUEST IN FLIGHT AT THE DEATH: TT_SUP_VERIFY_LEDGER (full chain verify) ====="
restarts verify_in_flight verify
inflight verify_in_flight

echo "===== SUMMARY (emulated, QEMU TCG, A/B only) ====="
cat /tmp/c5.summary
echo "C5 study complete."

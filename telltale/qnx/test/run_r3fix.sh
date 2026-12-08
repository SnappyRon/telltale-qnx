#!/bin/sh
# R3-FIX on-target checks (AUDIT-R3 R3A-06/07 and Q-DQ). Runs inside the QNX
# guest as root with Telltale deployed. Every check prints the raw line it
# rests on, then PASS <id>.
set -eu
export LC_ALL=C
D=/data/telltale
CTL=$D/ttctl
CURL=/system/bin/curl
URL=http://127.0.0.1:9090
E=$D/events.jsonl
fail() { echo "FAIL: $*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "run as root"
work=$(mktemp -d /tmp/telltale-r3fix.XXXXXX) || fail "scratch"
trap 'rm -rf "$work"' EXIT

as() { "$CTL" as "$@"; }
ctl_post() { # ACTION -> prints "HTTP <code> <body>"
    code=$("$CURL" -sS -o "$work/ctl" -w '%{http_code}' -X POST "$URL/api/control" \
        -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' \
        -H 'X-Telltale-Driver: 1' -d "{\"action\":\"$1\"}")
    echo "POST /api/control $1 -> HTTP $code $(cat "$work/ctl")"
}
state() { "$CURL" -fsS "$URL/api/state" >"$work/state"; }
pending_seq() { grep '^pending ' /dev/location-ctl | sed -n 's/.* seq=\([0-9]*\).*/\1/p' | head -n 1; }
slog_has() { # TEXT: the last matching slog2info line, or fail
    slog2info 2>/dev/null | grep -F "$1" | tail -n 1 >"$work/slog" || :
    [ -s "$work/slog" ] || fail "no slog line containing: $1"
    echo "slog2info: $(cat "$work/slog")"
}
mode_is() { head -n 1 /dev/location-ctl | grep -q "^mode=$1 "; }

echo "R3-FIX on-target checks"
uname -a
pidin info | head -n 1
date -u

echo "===== R3A-07: ttctl refusal text for a wrong uid (refused at open) ====="
for uid in 200 220; do
    rc=0
    as "$uid" "$CTL" confirm >"$work/out" 2>"$work/err" || rc=$?
    echo "ttctl as $uid ttctl confirm -> rc=$rc stderr: $(cat "$work/err")"
    [ "$rc" = 3 ] && grep -qx 'Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.' "$work/err" ||
        fail "uid $uid refusal text/rc"
done
echo "PASS R3A-07"

echo "===== R3A-06: slog outcome lines (mode: confirmed, expired, cancelled) ====="
ctl_post unfollow_on
ctl_post unfollow_off
seq=$(pending_seq); [ -n "$seq" ] || fail "no held request"
slog_has "Request #$seq. Confirm from the in-car control: ttctl confirm (expires in 15 s)"
"$CTL" confirm
slog_has "[Telltale] Request #$seq (switch to sharing) confirmed by the in-car control (uid 205)"
mode_is sharing || fail "not sharing after confirm"
ctl_post unfollow_on
ctl_post unfollow_off
seq=$(pending_seq); [ -n "$seq" ] || fail "no held request"
ctl_post unfollow_on   # a tightening ends the hold: cancelled
slog_has "[Telltale] Request #$seq (switch to sharing) cancelled, nothing changed"
ctl_post unfollow_off
seq=$(pending_seq); [ -n "$seq" ] || fail "no held request"
echo "waiting 16 s for request #$seq to expire"
sleep 16
slog_has "[Telltale] Request #$seq (switch to sharing) expired, nothing changed"
echo "===== Q-DQ: mode_request expired carries cause=timeout ====="
grep "\"type\":\"mode_request\"" "$E" | grep "\"seq\":$seq," | tee "$work/ev"
grep -Eq '"status":"expired","seq":[0-9]+,"ts_ms":[0-9]+,"cause":"timeout"' "$work/ev" || fail "no cause=timeout"
mode_is unfollow || fail "expired request changed the mode"
echo "PASS R3A-06-mode"
echo "PASS Q-DQ-cause-timeout"

echo "===== Q-DQ: a request voided by a guardian restart carries cause=restart ====="
ctl_post unfollow_off
seq=$(pending_seq); [ -n "$seq" ] || fail "no held request"
ctl_post kill_guardian
n=0
until grep "\"type\":\"mode_request\"" "$E" | grep "\"seq\":$seq," | grep -q '"status":"expired"'; do
    n=$((n + 1)); [ "$n" -lt 50 ] || fail "no expired event after the restart"
    sleep 0.2
done
grep "\"type\":\"mode_request\"" "$E" | grep "\"seq\":$seq," | tee "$work/ev"
grep -Eq '"status":"expired","seq":[0-9]+,"ts_ms":[0-9]+,"cause":"restart"' "$work/ev" || fail "no cause=restart"
slog_has "[Telltale] Request #$seq (switch to sharing) expired, nothing changed"
mode_is unfollow || fail "restart changed the mode"
echo "PASS Q-DQ-cause-restart"

echo "===== R3A-06: slog outcome lines (OBD unblock: confirmed, expired) + 409 wording ====="
ctl_post obd_block
ctl_post obd_unblock
seq=$(pending_seq); [ -n "$seq" ] || fail "no held OBD request"
slog_has "? Request #$seq. Confirm from the in-car control: ttctl confirm (expires in 15 s)"
ctl_post unfollow_off  # one held request at a time -> 409
grep -q 'Another request is waiting for the in-car control.' "$work/ctl" || fail "409 wording"
"$CTL" confirm
slog_has "[Telltale] Request #$seq (unblock port device uid"
grep -q 'confirmed by the in-car control (uid 205)' "$work/slog" || fail "OBD confirm slog"
ctl_post obd_block
ctl_post obd_unblock
seq=$(pending_seq); [ -n "$seq" ] || fail "no held OBD request"
echo "waiting 16 s for OBD request #$seq to expire"
sleep 16
slog_has "[Telltale] Request #$seq (unblock port device uid"
grep -q 'expired, nothing changed' "$work/slog" || fail "OBD expired slog"
grep dongle /dev/obd
echo "PASS R3A-06-obd"

echo "===== Q-DQ: last_crash in /api/state ====="
state
sed -n 's/.*\("last_crash":[^}]*}*\).*/\1/p' "$work/state" | head -c 120; echo
ctl_post crash
n=0
until state && grep -q '"last_crash":{"latency_us":[0-9]*,"e2e_latency_us":[0-9]' "$work/state"; do
    n=$((n + 1)); [ "$n" -lt 50 ] || break
    sleep 0.2
done
lc=$(sed -n 's/.*\("last_crash":{[^}]*}\).*/\1/p' "$work/state")
echo "after a crash: $lc"
echo "$lc" | grep -q '"last_crash":{"latency_us":[1-9][0-9]*,"e2e_latency_us":[0-9][0-9]*,"ts_ms":[1-9][0-9]*}' ||
    fail "last_crash missing or incomplete"
grep '"type":"crash"' "$E" | tail -n 2
echo "PASS Q-DQ-last-crash"
ctl_post reset_demo
if grep -q '^pending ' /dev/location-ctl; then "$CTL" cancel >/dev/null 2>&1 || :; fi

echo "===== Q-DQ: BLE days believable relative to uptime ====="
# R3r2-04: ble_sim adds whole days of SYSTEM uptime (CLOCK_MONOTONIC); bound
# against that clock, read by the same call (tt_ai_probe uptime).
"$D/tt_ai_probe" uptime | tee "$work/up"
up=$(sed -n 's/.* uptime_s=\([0-9]*\).*/\1/p' "$work/up")
[ -n "$up" ] || fail "no system uptime"
cat /dev/ble
max=$(sed -n 's/.*"days":\([0-9]*\).*/\1/p' /dev/ble | sort -n | tail -n 1)
bound=$((4 + (up + 86399) / 86400))
echo "BLE max days=$max; system uptime_s=$up (CLOCK_MONOTONIC); bound 4 + ceil(uptime/24h) = $bound"
[ "$max" -le "$bound" ] || fail "BLE days $max > $bound"
echo "PASS Q-DQ-ble-days"
echo "R3-FIX on-target checks complete."

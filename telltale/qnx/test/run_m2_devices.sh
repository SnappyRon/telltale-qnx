#!/bin/sh
# Runs inside QNX guest (Target B), as root, with Telltale already deployed.
set -eu
export LC_ALL=C
D=/data/telltale
CTL=$D/ttctl
OBD_SIM=$D/obd_sim
E=$D/events.jsonl
OBD=/dev/obd
BLE=/dev/ble
umask 077

fail() { echo "FAIL: $*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "run this script as root"
work=$(mktemp -d /tmp/telltale-m2-dev.XXXXXX) || fail "create scratch directory"
cleanup() { rm -rf "$work"; }
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

as() { "$CTL" as "$@"; }
wait_for() {
    tries=$1
    shift
    count=0
    until "$@"; do
        count=$((count + 1))
        [ "$count" -lt "$tries" ] || fail "deadline waiting for $*"
        sleep 0.2
    done
}
events_since() {
    type=$1
    first=$2
    awk -v start="$first" -v type="$type" 'NR > start && index($0, "\"type\":\"" type "\"")' "$E"
}
super_since() {
    first=$1
    awk -v start="$first" 'NR > start' "$D/super.log"
}
obd_gw_pid() { pidin -F '%a %n' | awk '$2 ~ /^\/?data\/telltale\/obd_gw$/ {print $1}'; }

echo "Telltale M2 Part C/D on-target acceptance (/dev/obd + /dev/ble)"
uname -a

echo "===== 1. Metadata stat/ls -l (F1 parity) and process table ====="
ev_before=$(wc -l <"$E")
ls -l "$OBD" "$BLE"
as 200 ls -l "$OBD" "$BLE"
if events_since refusal "$ev_before" | grep -q 'obd-uid'; then
    fail "stat/ls produced false refusal event"
fi
pidin -F '%a %b %n %W %p' >"$work/procs"
awk '$3 ~ /^\/?data\/telltale\/(obd_gw|obd_sim|ble_sim)$/ {
    print
    if ($3 ~ /\/obd_gw$/ && $4 == 0 && $5 ~ /^[0-9]+f$/) gw = 1
    if ($3 ~ /\/obd_sim$/ && $4 == 270 && $5 ~ /^10[or]$/) scan = 1
    if ($3 ~ /\/obd_sim$/ && $4 == 271 && $5 ~ /^10[or]$/) dong = 1
    if ($3 ~ /\/ble_sim$/ && $4 == 280 && $5 ~ /^10[or]$/) ble = 1
}
END { if (!gw || !scan || !dong || !ble) exit 1 }' "$work/procs" || fail "missing obd/ble process or wrong uid/sched"
echo "PASS 1: metadata stat clean; obd_gw(0/FIFO), obd_sim(270,271/OTHER), ble_sim(280/OTHER) active"

echo "===== 2. Part C: OBD scanner known, dongle flagged, kernel identity enforced ====="
obd_ready() {
    as 200 cat "$OBD" >"$work/obd.json" 2>/dev/null || return 1
    grep -q '"device":"scanner".*"uid":270.*"status":"known"' "$work/obd.json" &&
        grep -q '"device":"unknown-dongle".*"uid":271.*"last_pid":"gps".*"status":"flagged"' "$work/obd.json"
}
# G1-C6: unblocking needs the in-car confirm, so an earlier run (e.g. the
# contract's obd_unblock, held and never confirmed) can leave the dongle
# blocked. Normalize through the real path: locd request + uid-205 confirm.
if as 200 cat "$OBD" | grep -q '"uid":271.*"status":"blocked"'; then
    as 200 "$CTL" cancel >/dev/null 2>&1 || :
    as 200 sh -c "printf 'obd unblock 271\n' > /dev/location-ctl"
    "$CTL" confirm >/dev/null
    echo "normalized: dongle was blocked by an earlier run; unblocked via locd + in-car confirm"
fi
wait_for 60 obd_ready
cat "$work/obd.json"

# Ensure spoofed argv ("scanner" run as uid 271) is still classified as uid 271 (flagged).
ev_before=$(wc -l <"$E")
as 271 "$OBD_SIM" scanner --once vin >"$work/spoof"
cat "$work/spoof"
events_since obd "$ev_before" | grep -q '"device":"unknown-dongle","pid":"vin","status":"flagged"' ||
    fail "spoofed role from uid 271 was not classified as unknown-dongle"

# Non-driver UIDs cannot read /dev/obd state or write block/unblock.
for uid in 220 271 300; do
    if as "$uid" sh -c "printf 'block 271\n' > $OBD" 2>"$work/ctl-err-$uid"; then
        fail "non-driver uid $uid blocked dongle"
    fi
    printf 'uid=%s block attempt: ' "$uid"
    cat "$work/ctl-err-$uid"
    grep -qi 'permission denied' "$work/ctl-err-$uid" || fail "expected Permission denied for uid $uid block"
done
for uid in 220 300; do
    if as "$uid" cat "$OBD" >"$work/unauth-obd" 2>"$work/read-err-$uid"; then
        fail "unauthorized uid $uid read /dev/obd"
    fi
    [ ! -s "$work/unauth-obd" ] || fail "unauthorized /dev/obd output for uid $uid"
    grep -qi 'permission denied' "$work/read-err-$uid" || fail "expected Permission denied reading /dev/obd for uid $uid"
done
echo "PASS 2: scanner known, dongle flagged, spoofed role & non-driver control refused"

echo "===== 3. Part C: Driver blocks uid 271 -> reads refused EACCES & logged -> unblock reverses ====="
ev_before=$(wc -l <"$E")
log_before=$(wc -l <"$D/super.log")
as 200 sh -c "printf 'block 271\n' > $OBD"
as 200 cat "$OBD" >"$work/obd-blocked.json"
cat "$work/obd-blocked.json"
grep -q '"device":"unknown-dongle","uid":271.*"status":"blocked"' "$work/obd-blocked.json" ||
    fail "dongle not marked blocked after driver write"

# Blocked dongle reads must fail with EACCES (exit code 3 from obd_sim --once) and log.
code=0
as 271 "$OBD_SIM" dongle --once gps >"$work/dongle-refused" 2>&1 || code=$?
cat "$work/dongle-refused"
[ "$code" -eq 3 ] || fail "expected exit 3 (EACCES) for blocked dongle obd_sim, got $code"
grep -q 'refused errno=13' "$work/dongle-refused" || fail "missing errno=13 output for blocked dongle"

if as 271 cat "$OBD" >"$work/dongle-cat" 2>"$work/dongle-cat-err"; then
    fail "blocked dongle cat /dev/obd succeeded"
fi
[ ! -s "$work/dongle-cat" ] || fail "blocked dongle received data on cat /dev/obd"
grep -qi 'permission denied' "$work/dongle-cat-err" || fail "missing Permission denied on blocked dongle cat"

# Scanner (uid 270) still succeeds while dongle is blocked.
as 270 "$OBD_SIM" scanner --once vin >"$work/scanner-ok"
cat "$work/scanner-ok"
grep -q 'uid=270 vin TELLTALE-SYNTH-001' "$work/scanner-ok" || fail "scanner failed while dongle blocked"

# Verify blocked events in events.jsonl and refusal log in super.log (since test start).
events_since obd "$ev_before" | grep -q '"device":"unknown-dongle","pid":"gps","status":"blocked"' ||
    fail "missing blocked obd event in events.jsonl"
super_since "$log_before" | grep -q 'obd_gw: refused gps read from unknown-dongle (uid=271, blocked)' ||
    fail "missing blocked read log line in super.log"

# Verify fail-closed persistence across obd_gw restart (CD-r1 F2) and retired telltale_obd (C4).
[ ! -e /dev/name/local/telltale_obd ] || fail "retired /dev/name/local/telltale_obd still present"
old_gw=$(obd_gw_pid)
[ -n "$old_gw" ] || fail "obd_gw PID unavailable"
slay -f -s KILL -m pid "$old_gw" >/dev/null 2>&1 || :
gw_restarted() {
    new_gw=$(obd_gw_pid)
    [ -n "$new_gw" ] && [ "$new_gw" != "$old_gw" ] &&
        as 200 cat "$OBD" >"$work/obd-after-restart.json" 2>/dev/null
}
wait_for 60 gw_restarted
grep -q '"device":"unknown-dongle","uid":271.*"status":"blocked"' "$work/obd-after-restart.json" ||
    fail "obd_gw did not restore block fail-closed after restart"
code=0
as 271 "$OBD_SIM" dongle --once gps >"$work/dongle-after-restart" 2>&1 || code=$?
[ "$code" -eq 3 ] || fail "expected exit 3 (EACCES) after obd_gw restart, got $code"
echo "obd_gw restart ($old_gw -> $new_gw) restored block fail-closed; direct /dev/obd control active"

# Non-driver UID cannot unblock 271.
for uid in 220 271 300; do
    if as "$uid" sh -c "printf 'unblock 271\n' > $OBD" 2>"$work/unblock-err-$uid"; then
        fail "non-driver uid $uid unblocked dongle"
    fi
    grep -qi 'permission denied' "$work/unblock-err-$uid" || fail "expected Permission denied on unblock by uid $uid"
done

# Driver unblocks 271 -> dongle resumes gps reads.
ev_before=$(wc -l <"$E")
# G1-C6: the driver UI can no longer unblock directly (a loosening); it asks
# locd, which holds the request until the in-car console (uid 205) confirms.
if as 200 sh -c "printf 'unblock 271\n' > $OBD" 2>/dev/null; then fail "uid 200 unblocked directly (G1-C6)"; fi
as 200 sh -c "printf 'obd unblock 271\n' > /dev/location-ctl"
grep '^pending obd_unblock uid=271 ' /dev/location-ctl || fail "OBD unblock not held by locd"
as 200 cat "$OBD" | grep -q '"uid":271.*"status":"blocked"' || fail "held unblock already unblocked the dongle"
"$CTL" confirm
as 200 cat "$OBD" >"$work/obd-unblocked.json"
cat "$work/obd-unblocked.json"
grep -q '"device":"unknown-dongle","uid":271.*"status":"flagged"' "$work/obd-unblocked.json" ||
    fail "dongle did not revert to flagged after unblock 271"
as 271 "$OBD_SIM" dongle --once gps >"$work/dongle-restored"
cat "$work/dongle-restored"
grep -q 'uid=271 gps -33\.868820,151\.209290' "$work/dongle-restored" ||
    fail "dongle gps read did not resume after unblock 271"
events_since obd "$ev_before" | grep -q '"device":"unknown-dongle","pid":"gps","status":"flagged"' ||
    fail "missing flagged obd event after unblock"
echo "PASS 3: block/refuse/log/unblock flow verified"

echo "===== 4. Part D: BLE unknown-1 flagged across trips, known items quiet ====="
ble_flagged() {
    as 200 cat "$BLE" >"$work/ble.json" 2>/dev/null || return 1
    grep -Eq '"tag":"unknown-1","trips_seen":([3-9]|[1-9][0-9]+).*"known":false,"status":"flagged"' "$work/ble.json"
}
wait_for 60 ble_flagged
cat "$work/ble.json"
grep -q '"tag":"driver-phone",.*"known":true,"status":"known"' "$work/ble.json" ||
    fail "driver-phone missing or not known"
grep -q '"tag":"key-fob",.*"known":true,"status":"known"' "$work/ble.json" ||
    fail "key-fob missing or not known"

# Confirm ble events exist for unknown-1 and NOT for known devices.
grep '"type":"ble"' "$E" | tail -5
grep '"type":"ble"' "$E" | grep -q '"tag":"unknown-1".*"status":"flagged"' ||
    fail "missing flagged ble event for unknown-1"
if grep '"type":"ble"' "$E" | grep -Eq '"tag":"(driver-phone|key-fob)"'; then
    fail "known BLE item emitted alert event (expected quiet)"
fi

# Non-driver UIDs cannot read /dev/ble; writes are rejected.
for uid in 220 271 300; do
    if as "$uid" cat "$BLE" >"$work/unauth-ble" 2>"$work/ble-err-$uid"; then
        fail "unauthorized uid $uid read /dev/ble"
    fi
    [ ! -s "$work/unauth-ble" ] || fail "unauthorized /dev/ble output for uid $uid"
    grep -qi 'permission denied' "$work/ble-err-$uid" || fail "expected Permission denied on /dev/ble for uid $uid"
done
if as 200 sh -c "printf 'tamper\n' > $BLE" 2>/dev/null; then
    fail "/dev/ble accepted write"
fi

# Compliance: zero product brand names in /dev/ble output or ble events.
if grep -iE 'airtag|apple|tile|smarttag|chipolo' "$work/ble.json" "$E"; then
    fail "prohibited product trademark found in BLE output"
fi
echo "PASS 4: BLE unknown-1 flagged across trips, known items quiet, /dev/ble protected"
echo "M2 Parts C+D device checks complete."

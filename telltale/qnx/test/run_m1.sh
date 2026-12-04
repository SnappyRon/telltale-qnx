#!/bin/sh
# Runs inside the QNX guest, as root, with Telltale already deployed.
set -eu
export LC_ALL=C
D=/data/telltale
CTL=$D/ttctl
CLIENT=$D/tt_client
E=$D/events.jsonl
L=/dev/location-ledger
umask 077

fail() { echo "FAIL: $*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "run this script as root"
work=$(mktemp -d /tmp/telltale-m1.XXXXXX) || fail "create scratch directory"
held=
cleanup() {
    if [ -n "$held" ]; then kill "$held" 2>/dev/null || :; fi
    rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

as() { "$CTL" as "$@"; }
guard_pid() { pidin -F '%a %n' | awk '$2 ~ /^\/?data\/telltale\/locd$/ {print $1}'; }
state() { cat /dev/location-ctl; }
mode() { as 200 "$CTL" mode "$1"; }
once() { as "$1" "$CLIENT" "$2" --once; }
expect() {
    pattern=$1
    shift
    output=$("$@") || fail "$*"
    printf '%s\n' "$output"
    printf '%s\n' "$output" | grep -Eq "$pattern" || fail "expected $pattern"
}
deny() {
    code=0
    "$@" >"$work/refusal" 2>&1 || code=$?
    cat "$work/refusal"
    [ "$code" -eq 3 ] || fail "expected EACCES for $* (status $code)"
}
events_since() {
    type=$1
    first=$2
    awk -v start="$first" -v type="$type" 'NR > start && index($0, "\"type\":\"" type "\"")' "$E"
}
wait_for() {
    tries=$1
    shift
    count=0
    until "$@"; do
        count=$((count + 1))
        [ "$count" -lt "$tries" ] || fail "deadline waiting for $*"
        sleep 0.1
    done
}

echo "Telltale M1 on-target acceptance"
uname -a
has_fix() { state 2>/dev/null | grep -q 'fix=1'; }
dormant() { state 2>/dev/null | grep -q 'sos_released=0'; }
wait_for 60 has_fix
wait_for 650 dormant

echo "===== A1 per-uid precision ====="
echo "$(state | head -1)"
cloud_count() { state | awk '/^cloud / {sub("served=", "", $2); print $2}'; }
cloud_before=$(cloud_count)
cloud_resumed() { [ "$(cloud_count)" -gt "$cloud_before" ]; }
mode sharing
wait_for 30 cloud_resumed
echo "Supervised cloud resumed after sharing was enabled."
expect '^uid=210 exact -33\.[0-9]{6},151\.[0-9]{6} [0-9]+km/h$' once 210 nav
expect '^uid=220 exact -33\.[0-9]{6},151\.[0-9]{6}$' once 220 cloud
expect '^uid=230 speed [0-9]+km/h$' once 230 insurer
deny once 240 sos
deny once 300 nav
mode discreet
expect '^uid=220 city -33\.9,151\.2$' once 220 nav
mode unfollow
deny once 220 cloud
echo "PASS A1"

echo "===== A2 revoke a held handle and deny 50 retries ====="
mode sharing
mkfifo "$work/proceed"
exec 3<>"$work/proceed"
as 220 "$CLIENT" cloud --hold <&3 >"$work/held" &
held=$!
first_read() { grep -q '^held before: uid=220 exact ' "$work/held"; }
wait_for 60 first_read
mode unfollow
printf '\n' >&3
revoked_read() { grep -q '^held step 1: uid=220 refused ' "$work/held"; }
wait_for 60 revoked_read
mode sharing
printf '\n' >&3
wait "$held" || fail "old handle was not permanently revoked"
held=
exec 3>&-
cat "$work/held"
mode unfollow
as 220 "$CLIENT" cloud --noncompliant 50 || fail "non-compliant client results"
expect '^uid=210 exact ' once 210 nav
echo "PASS A2"

echo "===== A3 driver and root control and ledger access ====="
deny as 220 "$CTL" mode sharing
deny as 300 "$CTL" mode sharing
for uid in 220 300; do
    if as "$uid" cat "$L" >"$work/unauthorized" 2>"$work/cat-error"; then
        fail "uid $uid read the ledger"
    fi
    printf 'uid=%s ' "$uid"
    cat "$work/cat-error"
    grep -qi 'permission denied' "$work/cat-error" || fail "ledger error did not establish refusal"
    [ ! -s "$work/unauthorized" ] || fail "unauthorized ledger output"
done
"$CTL" mode discreet
as 200 "$CTL" mode unfollow
cat "$L" >"$work/root-ledger"
as 200 cat "$L" >"$work/driver-ledger"
[ -s "$work/root-ledger" ] && [ -s "$work/driver-ledger" ] || fail "empty ledger export"
echo "Root and uid 200 both changed mode and read the ledger."
echo "PASS A3"

echo "===== A4 authenticated crash pulse releases SOS ====="
deny as 300 "$CTL" crash
deny once 240 sos
before=$(wc -l <"$E")
as 200 "$CTL" crash
expect '^uid=240 exact -33\.[0-9]{6},151\.[0-9]{6}$' once 240 sos
deny once 220 cloud
echo "Pulse to SOS release (QEMU emulated, A/B only)"
expect '"latency_us":[0-9]+,"ts_ms":[0-9]+' events_since crash "$before"
echo "PASS A4"

echo "===== A5 supervised restart, mode restored, SOS still released ====="
as 200 cat "$L" >"$work/before"
old=$(guard_pid)
[ -n "$old" ] || fail "guardian PID unavailable"
before=$(wc -l <"$E")
echo "slay -f -v -s KILL -m pid $old (locd)"
slay -f -v -s KILL -m pid "$old" >"$work/slay" 2>&1 || :
cat "$work/slay"
# Observe every attempted cloud read across the restart window. The only
# acceptable results are an explicit refusal or temporary device unavailability.
changed() {
    code=0
    once 220 cloud >"$work/during" || code=$?
    if [ "$code" -eq 0 ]; then
        cat "$work/during"
        fail "cloud received a location during guardian replacement"
    fi
    current=$(guard_pid)
    [ -n "$current" ] && [ "$current" != "$old" ] && [ "$code" -eq 3 ]
}
wait_for 80 changed
cat "$work/during"
echo "guardian pid $old -> $current"
expect '^mode=unfollow sos_released=1 fix=1' state
expect '^uid=240 exact -33\.[0-9]{6},151\.[0-9]{6}$' once 240 sos
restart_logged() { events_since guardian_restart "$before" | grep -q "\"pid\":$current,"; }
wait_for 80 restart_logged
expect "\"pid\":$current,\"downtime_ms\":[0-9]+,\"mode_restored\":\"unfollow\""     events_since guardian_restart "$before"
echo "PASS A5"

echo "===== A6 persisted ledger, verified prefix, one-byte tamper detection ====="
as 200 cat "$L" >"$work/after"
lines=$(wc -l <"$work/before" | tr -d ' ')
head -n "$lines" "$work/after" >"$work/prefix"
cmp "$work/before" "$work/prefix" || fail "persisted receipts changed"
echo "All $lines pre-restart receipts match the post-restart prefix byte for byte."
expect '^\{"ok":true,"entries":[1-9][0-9]*,"bad_entry":null\}$' "$CTL" verify "$work/after"
cp "$work/after" "$work/tampered"
mac_offset=$(head -1 "$work/after" | awk '{print length($0) - 64}')
original=$(dd if="$work/after" bs=1 skip="$mac_offset" count=1 2>/dev/null)
replacement=0
[ "$original" != "$replacement" ] || replacement=1
printf '%s' "$replacement" | dd of="$work/tampered" bs=1 seek="$mac_offset" count=1 conv=notrunc 2>/dev/null
code=0
cmp -l "$work/after" "$work/tampered" >"$work/byte-diff" || code=$?
[ "$code" -eq 1 ] && [ "$(wc -l <"$work/byte-diff" | tr -d ' ')" -eq 1 ] || fail "exactly one byte must change"
cat "$work/byte-diff"
code=0
"$CTL" verify "$work/tampered" >"$work/verify-tampered" || code=$?
cat "$work/verify-tampered"
[ "$code" -eq 1 ] && grep -q '"ok":false.*"bad_entry":0' "$work/verify-tampered" || fail "tamper detection"
echo "PASS A6"

echo "===== A7 target identities and scheduling (build captured separately) ====="
grep "locd: ready pid=$current mode=unfollow dispatch_base=25 FIFO" "$D/super.log" ||
    fail "guardian dispatch base priority"
pidin -F '%a %n %W %p' >"$work/priorities"
awk '$2 ~ /^\/?data\/telltale\/(tt_super|locd|gnss_sim|crashd|tt_client)$/ {
    print
    if ($2 ~ /\/tt_super$/ && $3 == 0 && $4 == "30f") super = 1
    if ($2 ~ /\/locd$/ && $3 == 0 && $4 == "40f") pulse = 1
    if ($2 ~ /\/gnss_sim$/ && $3 == 250 && $4 == "20f") gnss = 1
    if ($2 ~ /\/crashd$/ && $3 == 260 && $4 == "40f") crash = 1
    if ($2 ~ /\/tt_client$/) {
        if ($3 == 210 && $4 ~ /^10[or]$/) nav = 1
        if ($3 == 220 && $4 ~ /^10[or]$/) cloud = 1
        if ($3 == 230 && $4 ~ /^10[or]$/) insurer = 1
        if ($3 == 240 && $4 == "35f") sos = 1
    }
}
END { if (!super || !pulse || !gnss || !crash || !nav || !cloud || !insurer || !sos) exit 1 }
' "$work/priorities" || fail "runtime UID or scheduling table"
ls -l "$D/key" "$D/state" "$D/ledger.log"
echo "M1 target checks complete."

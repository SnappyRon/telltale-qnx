#!/bin/sh
# Runs inside the QNX guest (Target B), as root, with Telltale already deployed.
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
work=$(mktemp -d /tmp/telltale-core3.XXXXXX) || fail "create scratch directory"
tmp_sos=
cleanup() {
    if [ -n "$tmp_sos" ]; then kill "$tmp_sos" 2>/dev/null || :; fi
    rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

as() { "$CTL" as "$@"; }
state() { cat /dev/location-ctl; }
# C1: a loosening is held by locd until the in-car uid 205 confirms it, so the
# regression helper confirms on the console exactly like the driver would.
confirm_held() { if state | grep -q '^pending '; then "$CTL" confirm >/dev/null; fi; }
mode() { as 200 "$CTL" mode "$1"; confirm_held; }
guard_pid() { pidin -F '%a %n' | awk '$2 ~ /^\/?data\/telltale\/locd$/ {print $1}'; }
sos_pid() { pidin -F '%a %n %W' | awk '$2 ~ /^\/?data\/telltale\/tt_client$/ && $3 == 240 {print $1}'; }
pid_state() { pidin -p "$1" -F '%b %J' | awk '$1 == 1 {print $2}'; }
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

echo "Telltale T-CORE-3 on-target acceptance (G0-01 + G0-02)"
uname -a
has_fix() { state 2>/dev/null | grep -q 'fix=1'; }
wait_for 60 has_fix

echo "===== 1. G0-01: Signed mode receipts and proof line after unfollow + noncompliant retries ====="
mode sharing
state | grep -q '^mode=sharing ' || fail "expected sharing mode"
mode unfollow
proof_line=$(state | grep '^proof ')
echo "after unfollow: $proof_line"
since_seq=$(printf '%s\n' "$proof_line" | sed -n 's/^proof since_seq=\([0-9]*\) refused=0 cloud_disclosures=0 verified=1$/\1/p')
[ -n "$since_seq" ] || fail "unexpected initial proof line: $proof_line"
as 200 cat "$L" | grep -q "^${since_seq}|[0-9]*|driver|mode|unfollow|" ||
    fail "missing signed driver|mode|unfollow ledger entry at seq $since_seq"

as 220 "$CLIENT" cloud --noncompliant 10 || fail "noncompliant cloud retries failed"
proof_after=$(state | grep '^proof ')
echo "after 10 retries: $proof_after"
ref_after=$(printf '%s\n' "$proof_after" | sed -n "s/^proof since_seq=${since_seq} refused=\([0-9]*\) cloud_disclosures=0 verified=1$/\1/p")
[ -n "$ref_after" ] && [ "$ref_after" -ge 10 ] || fail "unexpected proof line after retries: $proof_after"
echo "PASS 1: proof line accurate (since_seq=$since_seq, refused=$ref_after, cloud_disclosures=0, verified=1)"

echo "===== 2. G0-01: Live ledger verify + data-edit tamper detection (MAC untouched) ====="
"$CTL" verify "$D/ledger.log" >"$work/live-verify" || fail "live ledger.log verify failed"
cat "$work/live-verify"
grep -Eq '^\{"ok":true,"entries":[1-9][0-9]*,"bad_entry":null\}$' "$work/live-verify" ||
    fail "unexpected live verify JSON"

as 200 cat "$L" >"$work/ledger.copy"
"$CTL" verify "$work/ledger.copy" >"$work/copy-verify" || fail "exported ledger copy verify failed"

# Choose a disclosure line (cloud/sos) if present, else the unfollow mode line,
# and mutate 1 byte in the data field (2 bytes before '|', never touching the 64-byte MAC).
target_info=$(awk -F'|' '
    {
        len = length($0)
        if ($3 == "cloud" || $3 == "sos") {
            best_line = NR
            best_off = pos + len - 66
            best_mac = substr($0, len - 63)
        } else if (!best_line && $3 == "driver" && $4 == "mode") {
            best_line = NR
            best_off = pos + len - 66
            best_mac = substr($0, len - 63)
        }
        pos += len + 1
    }
    END { if (best_line) printf "%d %d %s\n", best_line - 1, best_off, best_mac }
' "$work/ledger.copy")
[ -n "$target_info" ] || fail "no target entry found for data tamper test"
bad_idx=$(printf '%s' "$target_info" | awk '{print $1}')
edit_off=$(printf '%s' "$target_info" | awk '{print $2}')
orig_mac=$(printf '%s' "$target_info" | awk '{print $3}')

cp "$work/ledger.copy" "$work/tampered"
orig_byte=$(dd if="$work/ledger.copy" bs=1 skip="$edit_off" count=1 2>/dev/null)
new_byte=X
[ "$orig_byte" != "$new_byte" ] || new_byte=Y
printf '%s' "$new_byte" | dd of="$work/tampered" bs=1 seek="$edit_off" count=1 conv=notrunc 2>/dev/null

code=0
cmp -l "$work/ledger.copy" "$work/tampered" >"$work/diff" || code=$?
[ "$code" -eq 1 ] && [ "$(wc -l <"$work/diff" | tr -d ' ')" -eq 1 ] || fail "expected 1-byte data tamper"
tampered_mac=$(sed -n "$((bad_idx + 1))p" "$work/tampered" | awk '{print substr($0, length($0) - 63)}')
[ "$orig_mac" = "$tampered_mac" ] || fail "MAC was unexpectedly modified"
echo "Mutated data byte at offset $edit_off (entry $bad_idx, '$orig_byte' -> '$new_byte'); MAC unchanged:"
sed -n "$((bad_idx + 1))p" "$work/ledger.copy" | cut -d'|' -f1-5
sed -n "$((bad_idx + 1))p" "$work/tampered" | cut -d'|' -f1-5

code=0
"$CTL" verify "$work/tampered" >"$work/tamper-verify" || code=$?
cat "$work/tamper-verify"
[ "$code" -eq 1 ] && grep -q "\"ok\":false.*\"bad_entry\":${bad_idx}" "$work/tamper-verify" ||
    fail "data-edit tamper not detected at entry $bad_idx"
echo "PASS 2: live ledger verified; 1-byte data-edit tamper detected at entry $bad_idx"

echo "===== 3. G0-01: Refusal coalescing bound (1,000 spammed refusals) ====="
mode sharing
mode unfollow
ref_lines_before=$(as 200 cat "$L" | grep -c '|guardian|refused|' || :)
# Spam 1,000 open attempts as uid 220 while in unfollow mode.
as 220 sh -c 'i=0; while [ $i -lt 1000 ]; do (: </dev/location) 2>/dev/null || :; i=$((i + 1)); done'
proof_spam=$(state | grep '^proof ')
echo "after 1,000 refusals: $proof_spam"
spam_count=$(printf '%s\n' "$proof_spam" | sed -n 's/^proof since_seq=[0-9]* refused=\([0-9]*\) cloud_disclosures=0 verified=1$/\1/p')
[ -n "$spam_count" ] && [ "$spam_count" -ge 1000 ] || fail "expected >= 1000 refusals in proof line, got: $proof_spam"
# Flush the coalescing window via mode change, then count ledger refusal lines added.
mode discreet
mode unfollow
ref_lines_after=$(as 200 cat "$L" | grep -c '|guardian|refused|' || :)
added_lines=$((ref_lines_after - ref_lines_before))
echo "1,000 refusals added $added_lines coalesced ledger line(s):"
as 200 cat "$L" | grep '|guardian|refused|' | tail -n "$added_lines" | cut -d'|' -f1-5
[ "$added_lines" -ge 1 ] && [ "$added_lines" -le 4 ] || fail "coalescing bound violated: added $added_lines lines"
"$CTL" verify "$D/ledger.log" >/dev/null || fail "ledger verify failed after coalescing test"
echo "PASS 3: 1,000 refusals coalesced into $added_lines signed ledger line(s)"

echo "===== 4. G0-02: Blocking SOS MsgReply, unblock/disconnect cleanup, and slay locd survival ====="
spid=$(sos_pid)
[ -n "$spid" ] || fail "supervised SOS client missing"
[ "$(printf '%s\n' "$spid" | wc -l | tr -d ' ')" -eq 1 ] || fail "expected 1 supervised SOS client, got: $spid"
sos_blocked() { [ "$(pid_state "$spid")" = "REPLY" ]; }
wait_for 50 sos_blocked
pidin -p "$spid" -F '%a %b %n %W %p %J'

# Exercise unblock + disconnect cleanup beyond SOS_WAITERS_MAX (8) by spawning and
# terminating 10 temporary blocked SOS readers; zero rcvids/waiter slots may leak.
i=0
while [ "$i" -lt 10 ]; do
    "$CTL" as 240 "$CLIENT" sos </dev/null >"$work/tmp-sos" 2>&1 &
    tmp_sos=$!
    tmp_blocked() { [ "$(pid_state "$tmp_sos" 2>/dev/null || :)" = "REPLY" ]; }
    wait_for 40 tmp_blocked
    kill -TERM "$tmp_sos" 2>/dev/null || :
    wait "$tmp_sos" 2>/dev/null || :
    tmp_sos=
    i=$((i + 1))
done
echo "10 blocked SOS unblock+disconnect cycles completed cleanly (SOS_WAITERS_MAX=8)."

# Trigger crash and verify e2e_latency_us event is emitted by woken SOS client.
ev_before=$(wc -l <"$E")
as 200 "$CTL" crash
e2e_ready() { events_since crash "$ev_before" | grep -q '"e2e_latency_us":[0-9]'; }
wait_for 50 e2e_ready
events_since crash "$ev_before"
wait_for 50 sos_blocked

# Kill locd while supervised SOS is REPLY-blocked; verify no hang and SOS works after restart.
old_locd=$(guard_pid)
[ -n "$old_locd" ] || fail "locd PID unavailable"
echo "slay -f -s KILL -m pid $old_locd (locd while SOS PID $spid is REPLY-blocked)"
slay -f -s KILL -m pid "$old_locd" >/dev/null 2>&1 || :
locd_back() {
    new_locd=$(guard_pid)
    [ -n "$new_locd" ] && [ "$new_locd" != "$old_locd" ] && state >/dev/null 2>&1
}
wait_for 80 locd_back
spid_after=$(sos_pid)
[ "$spid_after" = "$spid" ] || fail "SOS client restarted or died across locd restart ($spid -> $spid_after)"
wait_for 50 sos_blocked
echo "locd restarted ($old_locd -> $new_locd); SOS PID $spid survived and re-entered REPLY state."

ev_before=$(wc -l <"$E")
as 200 "$CTL" crash
wait_for 50 e2e_ready
events_since crash "$ev_before"
echo "PASS 4: SOS blocks in REPLY, unblock/disconnect leaks 0 slots, survives slay locd"

echo "===== 5. G0-02: 20-trial latency_us & e2e_latency_us (emulated QEMU, A/B only) ====="
: >"$work/trials"
trial=1
while [ "$trial" -le 20 ]; do
    wait_for 50 sos_blocked
    ev_before=$(wc -l <"$E")
    as 200 "$CTL" crash
    wait_for 50 e2e_ready
    line=$(events_since crash "$ev_before" | grep '"e2e_latency_us":' | head -n 1)
    lat=$(printf '%s\n' "$line" | sed -n 's/.*"latency_us":\([0-9]*\).*/\1/p')
    e2e=$(printf '%s\n' "$line" | sed -n 's/.*"e2e_latency_us":\([0-9]*\).*/\1/p')
    [ -n "$lat" ] && [ -n "$e2e" ] || fail "missing latency fields on trial $trial: $line"
    printf 'trial %2d: latency_us=%s e2e_latency_us=%s\n' "$trial" "$lat" "$e2e"
    printf '%s %s\n' "$lat" "$e2e" >>"$work/trials"
    trial=$((trial + 1))
done

echo "--- 20-trial summary (emulated, QEMU aarch64le TCG, A/B only) ---"
awk '{
    lat[NR] = $1
    e2e[NR] = $2
}
END {
    for (i = 1; i <= NR; i++) {
        for (j = i + 1; j <= NR; j++) {
            if (lat[j] < lat[i]) { t = lat[i]; lat[i] = lat[j]; lat[j] = t }
            if (e2e[j] < e2e[i]) { t = e2e[i]; e2e[i] = e2e[j]; e2e[j] = t }
        }
    }
    if (NR % 2 == 1) {
        lat_med = lat[(NR + 1) / 2]
        e2e_med = e2e[(NR + 1) / 2]
    } else {
        lat_med = (lat[NR / 2] + lat[NR / 2 + 1]) / 2
        e2e_med = (e2e[NR / 2] + e2e[NR / 2 + 1]) / 2
    }
    printf "latency_us     (emulated): n=%d min=%d median=%.1f max=%d\n", NR, lat[1], lat_med, lat[NR]
    printf "e2e_latency_us (emulated): n=%d min=%d median=%.1f max=%d\n", NR, e2e[1], e2e_med, e2e[NR]
}' "$work/trials"
echo "PASS 5: 20 SOS wake-up trials recorded (emulated)"

echo "===== 6. M1 and M2 device regressions ====="
sh "$D/run_m1.sh"
sh "$D/run_m2_devices.sh"
echo "T-CORE-3 acceptance suite complete."

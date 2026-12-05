#!/bin/sh
# C1 / C2 / F03 on-target acceptance. Runs inside the QNX guest (Target B), as
# root, with Telltale deployed and run_core3.sh, run_m1.sh, run_m2_devices.sh
# next to it in /data/telltale. Pass --no-regressions to skip section 10.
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
work=$(mktemp -d /tmp/telltale-c1.XXXXXX) || fail "create scratch directory"
trap 'rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM

as() { "$CTL" as "$@"; }
state() { cat /dev/location-ctl; }
ledger() { as 200 cat "$L"; }
guard_pid() { pidin -F '%a %n' | awk '$2 ~ /^\/?data\/telltale\/locd$/ {print $1}'; }
mark() { wc -l <"$E" | tr -d ' '; }
events_since() {
    awk -v start="$2" -v type="$1" 'NR > start && index($0, "\"type\":\"" type "\"")' "$E"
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
# status CODE CMD...: run CMD, print its output, require exit status CODE
# (ttctl: 0 ok, 2 other errno, 3 EACCES/EPERM).
status() {
    want=$1
    shift
    code=0
    "$@" >"$work/out" 2>&1 || code=$?
    sed 's/^/    | /' "$work/out"
    [ "$code" -eq "$want" ] || fail "expected exit $want from '$*', got $code"
}
# denied CMD...: the open was refused by locd (shell redirects report EACCES as text).
denied() {
    code=0
    "$@" >"$work/out" 2>&1 || code=$?
    sed 's/^/    | /' "$work/out"
    [ "$code" -ne 0 ] && grep -qi 'permission denied' "$work/out" || fail "expected EACCES from '$*'"
}
mode_is() { state | grep -q "^mode=$1 "; }
no_pending() { ! state | grep -q '^pending '; }
pending_seq() { state | sed -n "s/^pending mode=$1 since_ts_ms=[0-9]* seq=\([0-9]*\) remaining_ms=[0-9]*$/\1/p"; }
proof() { state | grep '^proof '; }
# ledger_has REGEX: an entry body (seq|ts|client|precision|data) matches.
ledger_has() { ledger | cut -d'|' -f1-5 | grep -Eq "$1"; }
last_mode_receipt() { ledger | awk -F'|' '$3 == "driver" && $4 == "mode" {m = $5} END {print m}'; }
mode_request_event() { # STATUS SEQ SINCE
    events_since mode_request "$3" | grep "\"status\":\"$1\",\"seq\":$2,"
}
cloud_reads() { as 220 "$CLIENT" cloud --once; }
restart_locd() {
    old=$(guard_pid)
    [ -n "$old" ] || fail "locd PID unavailable"
    echo "slay -f -s KILL -m pid $old (locd)"
    slay -f -s KILL -m pid "$old" >/dev/null 2>&1 || :
    back() { new=$(guard_pid); [ -n "$new" ] && [ "$new" != "$old" ] && state >/dev/null 2>&1; }
    wait_for 100 back
    echo "locd restarted: $old -> $new"
}
# Ends any held request, then reaches unfollow (a tightening is immediate).
to_unfollow() { as 200 "$CTL" mode unfollow; mode_is unfollow || fail "unfollow not applied"; }

echo "Telltale C1/C2/F03 on-target acceptance (pending loosening, in-car confirm)"
uname -a
has_fix() { state 2>/dev/null | grep -q 'fix=1'; }
wait_for 60 has_fix
ls -l /dev/location-confirm
to_unfollow

echo "===== 1. A loosening is held, not applied ====="
ev=$(mark)
status 0 as 200 "$CTL" mode sharing
state
mode_is unfollow || fail "loosening applied without confirm"
seq=$(pending_seq sharing)
[ -n "$seq" ] || fail "no pending line for sharing"
ledger_has "^${seq}\|[0-9]+\|driver\|mode-request\|sharing$" || fail "missing signed mode-request at seq $seq"
mode_request_event held "$seq" "$ev" || fail "missing mode_request held event"
echo "cloud while the request is held (must be refused):"
status 3 cloud_reads
echo "PASS 1: request seq=$seq held; mode stays unfollow; signed driver|mode-request|sharing; held event"

echo "===== 2. Every uid other than 205 is refused (EACCES, logged) ====="
ev=$(mark)
echo "uid 200 (driver UI) runs ttctl confirm:"
status 3 as 200 "$CTL" confirm
echo "uid 220 (cloud) runs ttctl confirm:"
status 3 as 220 "$CTL" confirm
echo "root writes the confirm path directly (not the in-car uid):"
denied sh -c "echo 'confirm $seq' > /dev/location-confirm"
echo "uid 200 writes the confirm path directly:"
denied as 200 sh -c "echo 'confirm $seq' > /dev/location-confirm"
echo "uid 200 reads the confirm path:"
denied as 200 cat /dev/location-confirm
mode_is unfollow || fail "a refused confirm changed the mode"
[ "$(pending_seq sharing)" = "$seq" ] || fail "a refused confirm ended the request"
refusals=$(events_since refusal "$ev" | grep -c '"reason":"not-in-car"' || :)
echo "not-in-car refusal events: $refusals"
events_since refusal "$ev" | grep '"reason":"not-in-car"' | sort -u -t, -k2,2
[ "$refusals" -ge 5 ] || fail "expected >= 5 not-in-car refusal events, got $refusals"
signed=$(ledger | cut -d'|' -f3-5 | grep -c "|confirm-refused|sharing:${seq}$" || :)
ledger | cut -d'|' -f1-5 | grep "|confirm-refused|sharing:${seq}$"
[ "$signed" -eq 1 ] || fail "expected exactly 1 signed confirm refusal for seq $seq, got $signed"
grep 'refused in-car confirm from uid=' "$D/super.log" | tail -n 3
echo "uid 205 names a stale request (ESTALE):"
status 2 "$CTL" confirm 999999
echo "PASS 2: uids 0/200/220 refused with EACCES; $refusals refusal events; 1 signed confirm-refused (bounded)"

echo "===== 3. The in-car uid 205 confirms -> committed ====="
ev=$(mark)
status 0 "$CTL" confirm
state
mode_is sharing || fail "uid 205 confirm did not commit"
no_pending || fail "pending line still present after commit"
ledger | cut -d'|' -f1-5 | tail -n 2
ledger_has "\|in-car\|mode-confirm\|sharing:${seq}$" || fail "missing signed in-car|mode-confirm"
# The entry right after the in-car confirm must be the signed mode change. (A
# live cloud read may append its own receipt immediately after it.)
after_confirm=$(ledger | awk -F'|' -v s="$seq" 'found { print $3 "|" $4 "|" $5; exit } $3 == "in-car" && $4 == "mode-confirm" && $5 == "sharing:" s { found = 1 }')
[ "$after_confirm" = "driver|mode|sharing" ] || fail "entry after the in-car confirm is '$after_confirm', not driver|mode|sharing"
mode_request_event committed "$seq" "$ev" || fail "missing mode_request committed event"
events_since mode "$ev"
status 0 cloud_reads
echo "PASS 3: request seq=$seq committed by uid 205; signed in-car|mode-confirm + driver|mode|sharing; committed event"

echo "===== 4. Tightening stays immediate ====="
ev=$(mark)
as 200 "$CTL" mode unfollow
mode_is unfollow || fail "tightening not immediate"
no_pending || fail "tightening left a pending request"
useq=$(ledger | awk -F'|' '$3 == "driver" && $4 == "mode" && $5 == "unfollow" {s = $1} END {print s}')
proof
# The supervised cloud client's open handle is revoked by the generation bump,
# so its next read may already be a counted refusal; disclosures must be 0.
proof | grep -Eq "^proof since_seq=$useq refused=[0-9]+ cloud_disclosures=0 verified=1$" || fail "proof after unfollow"
as 200 "$CTL" mode sharing
"$CTL" confirm >/dev/null
as 200 "$CTL" mode discreet
mode_is discreet || fail "sharing -> discreet (a tightening) not immediate"
no_pending || fail "sharing -> discreet left a pending request"
to_unfollow
useq=$(ledger | awk -F'|' '$3 == "driver" && $4 == "mode" && $5 == "unfollow" {s = $1} END {print s}')
echo "PASS 4: sharing->unfollow and sharing->discreet applied at once, no hold; unfollow window starts at seq $useq"

echo "===== 5. No confirm within 15 s -> expired ====="
ev=$(mark)
as 200 "$CTL" mode sharing
seq=$(pending_seq sharing)
[ -n "$seq" ] || fail "no pending request to expire"
t0=$(date +%s)
expired() { mode_request_event expired "$seq" "$ev" >/dev/null; }
wait_for 200 expired
t1=$(date +%s)
held_ts=$(mode_request_event held "$seq" "$ev" | sed 's/.*"ts_ms":\([0-9]*\).*/\1/')
exp_ts=$(mode_request_event expired "$seq" "$ev" | sed 's/.*"ts_ms":\([0-9]*\).*/\1/')
mode_request_event held "$seq" "$ev"
mode_request_event expired "$seq" "$ev"
held_ms=$((exp_ts - held_ts))
echo "held -> expired: ${held_ms} ms (event timestamps); ~$((t1 - t0)) s wall clock in this script"
[ "$held_ms" -ge 15000 ] && [ "$held_ms" -le 16500 ] || fail "expiry at ${held_ms} ms, expected 15000..16500"
mode_is unfollow || fail "expired request changed the mode"
no_pending || fail "pending line after expiry"
ledger_has "\|guardian\|mode-expired\|sharing:${seq}$" || fail "missing signed guardian|mode-expired"
echo "uid 205 confirms after expiry (nothing held, ENOENT):"
status 2 "$CTL" confirm
echo "PASS 5: request seq=$seq expired after ${held_ms} ms by kernel timer pulse; signed; mode stays unfollow"

echo "===== 6. Cancel, supersede, and tighten end a hold ====="
ev=$(mark)
as 200 "$CTL" mode discreet
dseq=$(pending_seq discreet)
[ -n "$dseq" ] || fail "unfollow -> discreet must be held too"
status 0 as 200 "$CTL" cancel
no_pending || fail "cancel left a pending request"
mode_is unfollow || fail "cancel changed the mode"
ledger_has "\|driver\|mode-cancel\|discreet:${dseq}$" || fail "missing signed mode-cancel"
mode_request_event cancelled "$dseq" "$ev" || fail "missing cancelled event"
echo "cancel with nothing held (ENOENT):"
status 2 as 200 "$CTL" cancel
echo "uid 220 cannot cancel:"
status 3 as 220 "$CTL" cancel
as 200 "$CTL" mode discreet
s1=$(pending_seq discreet)
as 200 "$CTL" mode sharing
s2=$(pending_seq sharing)
[ -n "$s1" ] && [ -n "$s2" ] && [ "$s2" -gt "$s1" ] || fail "supersede did not replace the request"
mode_request_event cancelled "$s1" "$ev" || fail "superseded request not cancelled"
as 200 "$CTL" mode unfollow
mode_request_event cancelled "$s2" "$ev" || fail "tightening did not cancel the held request"
mode_is unfollow && no_pending || fail "state after tighten-cancel"
events_since mode_request "$ev"
echo "PASS 6: cancel (uid 200), supersede and tighten each end the hold with a signed mode-cancel"

echo "===== 7. Proof line across pending/expired/committed cycles and locd restarts ====="
to_unfollow
sleep 2 # let the supervised cloud client's one-shot "revoked" refusal land first
useq=$(ledger | awk -F'|' '$3 == "driver" && $4 == "mode" && $5 == "unfollow" {s = $1} END {print s}')
as 220 "$CLIENT" cloud --noncompliant 10 || fail "noncompliant cloud retries failed"
p0=$(proof)
echo "after unfollow + 10 refused cloud retries: $p0"
r0=$(printf '%s\n' "$p0" | sed -n "s/^proof since_seq=$useq refused=\([0-9]*\) cloud_disclosures=0 verified=1$/\1/p")
[ -n "$r0" ] && [ "$r0" -ge 10 ] || fail "unexpected proof: $p0"
as 200 "$CTL" mode sharing
as 200 "$CTL" cancel
as 200 "$CTL" mode discreet
as 200 "$CTL" mode unfollow
[ "$(proof)" = "$p0" ] || fail "held/cancelled requests changed the proof: $(proof)"
echo "after held + cancelled requests:  $(proof)"
# Refusals still inside an open 30 s coalescing window are mirrored to the
# runtime dir, so SIGKILL must not lose them from the proof.
as 220 sh -c 'i=0; while [ $i -lt 25 ]; do (: </dev/location) 2>/dev/null || :; i=$((i + 1)); done'
p1=$(proof)
echo "after 25 more refusals:          $p1"
restart_locd
p2=$(proof)
echo "after SIGKILL + restart:         $p2"
[ "$p2" = "$p1" ] || fail "proof changed across locd restart: '$p1' -> '$p2'"
grep 'refusal(s) left by the previous guardian' "$D/super.log" | tail -n 1
# A request held when locd dies is voided and signed expired by the new guardian.
ev=$(mark)
as 200 "$CTL" mode sharing
vseq=$(pending_seq sharing)
[ -n "$vseq" ] || fail "no request to void"
restart_locd
mode_is unfollow && no_pending || fail "held request survived a guardian restart"
ledger_has "\|guardian\|mode-expired\|sharing:${vseq}$" || fail "voided request not signed expired"
mode_request_event expired "$vseq" "$ev" || fail "voided request not emitted as expired"
[ "$(proof)" = "$p1" ] || fail "proof changed after voiding a request: $(proof)"
echo "held request seq=$vseq voided on restart; proof unchanged: $(proof)"
# Commit ends the unfollow window: sharing-mode cloud reads are not counted.
as 200 "$CTL" mode sharing
"$CTL" confirm >/dev/null
mode_is sharing || fail "commit failed"
pc=$(proof)
cloud_reads >/dev/null || fail "cloud read in sharing"
cloud_reads >/dev/null || fail "cloud read in sharing"
[ "$(proof)" = "$pc" ] || fail "sharing-mode disclosures counted as since-Unfollow: $(proof)"
restart_locd
[ "$(proof)" = "$pc" ] && mode_is sharing || fail "proof/mode after restart in sharing: $(proof)"
echo "after commit, 2 cloud reads, restart: $(proof) (window closed at commit, frozen)"
echo "PASS 7: proof stable across held/cancelled/expired/voided requests and SIGKILL restarts"

echo "===== 8. C2: reset_demo goes through locd, signed, held for the in-car confirm ====="
to_unfollow
ev=$(mark)
status 0 as 200 "$CTL" reset
state
mode_is unfollow || fail "reset_demo loosened privacy without the in-car confirm"
rseq=$(pending_seq sharing)
[ -n "$rseq" ] || fail "reset_demo did not create a held request"
ledger | cut -d'|' -f1-5 | tail -n 2
ledger_has "^$((rseq - 1))\|[0-9]+\|driver\|demo-reset\|sharing$" || fail "missing signed demo-reset receipt"
"$CTL" confirm >/dev/null
mode_is sharing || fail "confirm after reset"
[ "$(last_mode_receipt)" = sharing ] || fail "last signed mode receipt is not sharing"
"$CTL" verify "$D/ledger.log" || fail "ledger verify after reset"
restart_locd # the dashboard's kill_guardian is the same SIGKILL
mode_is sharing || fail "mode after reset + kill_guardian"
pr=$(proof)
cloud_reads >/dev/null || fail "cloud read after reset"
[ "$(proof)" = "$pr" ] || fail "cloud reads after reset counted as since-Unfollow: $(proof)"
echo "after reset + confirm + kill_guardian: $(state | head -n 1)"
echo "                                     $pr (no active unfollow: sharing reads not counted)"
# F03 regression: an unsigned write to the state file (the old reset_demo) is
# pulled back to the last signed mode on restart. Test-only direct write.
to_unfollow
printf 'sharing\n' >"$D/state.tmp" && mv -f "$D/state.tmp" "$D/state"
restart_locd
mode_is unfollow || fail "locd trusted an unsigned loosening in the state file"
grep 'state file says sharing but the last signed mode is unfollow' "$D/super.log" | tail -n 1
echo "PASS 8: reset signed (driver|demo-reset) and held; commits only on uid 205; unsigned state write rejected"

echo "===== 9. Ledger verifies ====="
"$CTL" verify "$D/ledger.log" | tee "$work/verify"
grep -Eq '^\{"ok":true,"entries":[1-9][0-9]*,"bad_entry":null\}$' "$work/verify" || fail "ledger verify"
echo "C1 entries signed in this ledger:"
ledger | cut -d'|' -f3-4 | grep -E 'mode-request|mode-confirm|mode-expired|mode-cancel|confirm-refused|demo-reset' |
    sort | uniq -c
echo "PASS 9"

if [ "${1:-}" = "--no-regressions" ]; then
    echo "C1 acceptance suite complete (regressions skipped)."
    exit 0
fi
echo "===== 10. T-CORE-3 (with M1 + M2) regressions ====="
sh "$D/run_core3.sh"
echo "C1 acceptance suite complete."

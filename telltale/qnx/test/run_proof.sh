#!/bin/sh
# R3-FIX (Captain, live target C): after a locd restart the "Proof it is off"
# counter must not count the guardian's seeded synthetic week as cloud
# disclosures. Replay (ledger.c tt_ledger_scan) must match locd's live count.
# Runs inside the QNX guest as root with Telltale deployed.
set -eu
export LC_ALL=C
D=/data/telltale
CTL=$D/ttctl
CURL=/system/bin/curl
URL=http://127.0.0.1:9090
E=$D/events.jsonl
L=/dev/location-ledger
fail() { echo "FAIL: $*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "run as root"
work=$(mktemp -d /tmp/telltale-proof.XXXXXX) || fail "scratch"
trap 'rm -rf "$work"' EXIT

as() { "$CTL" as "$@"; }
ctl_post() {
    code=$("$CURL" -sS -o "$work/ctl" -w '%{http_code}' -X POST "$URL/api/control" \
        -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' \
        -H 'X-Telltale-Driver: 1' -d "{\"action\":\"$1\"}")
    echo "POST /api/control $1 -> HTTP $code $(cat "$work/ctl")"
}
proof() { # prints the proof object from /api/state
    "$CURL" -fsS "$URL/api/state" | sed -n 's/.*"proof":\({[^}]*}\).*/\1/p'
}
pnum() { echo "$1" | sed -n "s/.*\"$2\":\([0-9]*\).*/\1/p"; }
guard_pid() { pidin -F '%a %n' | awk '$2 ~ /telltale\/locd$/ {print $1}' | head -n 1; }
mode_is() { head -n 1 /dev/location-ctl | grep -q "^mode=$1 "; }

echo "R3-FIX proof-replay regression (seeded synthetic week vs cloud_disclosures)"
uname -a
echo "===== 0. New demo session, then Sharing with a REAL cloud read ====="
as 200 "$CTL" reset
as 200 "$CTL" cancel >/dev/null 2>&1 || :
ctl_post unfollow_off
if grep -q '^pending ' /dev/location-ctl; then "$CTL" confirm; fi
mode_is sharing || fail "not in sharing"
ev0=$(wc -l <"$E")
n=0
until awk -v s="$ev0" 'NR > s' "$E" | grep -q '"type":"disclosure".*"client":"cloud"'; do
    n=$((n + 1)); [ "$n" -lt 60 ] || fail "no real cloud read in sharing within 30 s"
    sleep 0.5
done
awk -v s="$ev0" 'NR > s' "$E" | grep '"type":"disclosure".*"client":"cloud"' | tail -n 1
real_seq=$(as 200 cat "$L" | awk -F'|' '$3 == "cloud" && substr($5, 1, 4) != "syn@" {s = $1} END {print s}')
as 200 cat "$L" | awk -F'|' -v s="$real_seq" '$1 == s {print $1 "|" $3 "|" $4 "|" substr($5, 1, 12) "..."}'
echo "real (non-synthetic) cloud receipt in Sharing: #$real_seq"

echo "===== 1. Unfollow, then seed the synthetic week (cloud|exact|syn@... receipts) ====="
ctl_post unfollow_on
mode_is unfollow || fail "not in unfollow"
p=$(proof); echo "proof after Unfollow: $p"
since=$(pnum "$p" since_seq)
[ "$(pnum "$p" cloud_disclosures)" = 0 ] || fail "cloud_disclosures not 0 right after Unfollow"
[ "$since" -gt "$real_seq" ] || fail "the Sharing read is not before the Unfollow receipt"
n=0
until "$CTL" seed-week 7 2>"$work/seed.err"; do
    n=$((n + 1)); [ "$n" -lt 30 ] || { cat "$work/seed.err"; fail "seed-week failed"; }
    sleep 1
done
as 200 cat "$L" | grep '|guardian|seed-synthetic|' | tail -n 1 | cut -d'|' -f1-5
syn_after=$(as 200 cat "$L" | awk -F'|' -v s="$since" '$1 > s && $3 == "cloud" && substr($5, 1, 4) == "syn@"' | wc -l | tr -d ' ')
echo "synthetic cloud receipts after the Unfollow receipt #$since: $syn_after"
[ "$syn_after" -ge 72 ] || fail "seed did not write the synthetic week after Unfollow"
ev1=$(wc -l <"$E")
p0=$(proof); echo "live proof before the restart: $p0"
r0=$(pnum "$p0" refused)
[ "$(pnum "$p0" cloud_disclosures)" = 0 ] || fail "live count includes synthetic receipts"

echo "===== 2. Restart locd via tt_super (kill_guardian) ====="
old=$(guard_pid)
ctl_post kill_guardian
n=0
until new=$(guard_pid) && [ -n "$new" ] && [ "$new" != "$old" ] && "$CURL" -fsS "$URL/api/state" >/dev/null 2>&1 &&
      head -n 1 /dev/location-ctl >/dev/null 2>&1; do
    n=$((n + 1)); [ "$n" -lt 100 ] || fail "locd did not come back"
    sleep 0.1
done
sleep 0.5
echo "locd $old -> $new"
p1=$(proof); echo "replayed proof after the restart: $p1"
ev2=$(wc -l <"$E")
r1=$(pnum "$p1" refused)
k=$(awk -v a="$ev1" -v b="$ev2" 'NR > a && NR <= b' "$E" | grep '"type":"refusal"' |
    grep -cE '"client":"(navigation|cloud|insurer|sos|unknown)"' || :)
echo "refused: before=$r0 after=$r1; locd refusal events in between=$k (live Unfollow refusals keep coming)"
mode_is unfollow || fail "restart changed the mode"
[ "$(pnum "$p1" since_seq)" = "$since" ] || fail "since_seq changed across the restart"
[ "$(pnum "$p1" cloud_disclosures)" = 0 ] || fail "replay counted synthetic receipts as cloud disclosures"
[ "$r1" -ge "$r0" ] && [ "$r1" -le $((r0 + k)) ] || fail "refused changed across the restart beyond new refusals"

echo "===== 3. Independent recount from the signed ledger ====="
# cloud disclosures since Unfollow = non-synthetic cloud receipts after since_seq
indep=$(as 200 cat "$L" | awk -F'|' -v s="$since" '$1 > s && $3 == "cloud" && substr($5, 1, 4) != "syn@"' | wc -l | tr -d ' ')
all=$(as 200 cat "$L" | awk -F'|' -v s="$since" '$1 > s && $3 == "cloud"' | wc -l | tr -d ' ')
echo "ledger after #$since: cloud receipts=$all (synthetic=$syn_after, real=$indep); /api/state cloud_disclosures=$(pnum "$p1" cloud_disclosures)"
[ "$indep" = "$(pnum "$p1" cloud_disclosures)" ] || fail "replay differs from the independent ledger count"
"$CTL" verify "$D/ledger.log" | tee "$work/v"
grep -q '"ok":true' "$work/v" || fail "ledger verify"
echo "PASS PROOF-REPLAY: seeded synthetic week not counted after a locd restart; the Sharing read stays outside the Unfollow window; refused carried over"

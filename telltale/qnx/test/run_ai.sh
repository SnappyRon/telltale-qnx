#!/bin/sh
# T-AI-1 on-target acceptance: "QNX referees the AI". Runs inside the QNX guest
# as root with Telltale deployed (tt_detect, tt_replay, tt_httpd on :9090).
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
work=$(mktemp -d /tmp/telltale-ai.XXXXXX) || fail "scratch"
trap 'rm -rf "$work"' EXIT

as() { "$CTL" as "$@"; }
mode_is() { head -n 1 /dev/location-ctl | grep -q "^mode=$1 "; }
post_insight() { # TEXT -> body in $work/resp, prints HTTP code
    printf '{"text":"%s"}' "$1" >"$work/req"
    "$CURL" -sS -o "$work/resp" -w '%{http_code}' -X POST "$URL/api/insights" \
        -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' \
        -H 'X-Telltale-Driver: 1' --data-binary "@$work/req"
}
jnum() { sed -n "s/.*\"$2\":\([0-9]*\).*/\1/p" "$1" | head -n 1; }
expect_reject() { # LABEL TEXT REASON-SUBSTRING
    code=$(post_insight "$2")
    printf '%-28s HTTP %s %s\n' "$1" "$code" "$(cat "$work/resp")"
    [ "$code" = 422 ] && grep -q '"accepted":false' "$work/resp" && grep -q "$3" "$work/resp" ||
        fail "$1 was not rejected with '$3'"
}

echo "Telltale T-AI-1 on-target acceptance (QNX referees the AI)"
uname -a
pidin -F '%a %n %U %J' | awk '$2 ~ /tt_detect$/'
pidin -F '%U %n' | awk '$2 ~ /tt_detect$/ {print $1}' | grep -qx 290 || fail "tt_detect is not running as uid 290"

echo "===== A1. Synthetic week through locd (real signed receipts, labelled) ====="
before=$(as 200 cat "$L" | grep -c '|syn@' || :)
as 200 "$CTL" mode sharing
"$CTL" confirm >/dev/null          # the in-car confirm (C1): uid 205
mode_is sharing || fail "sharing not committed"
as 220 "$D/tt_replay" 7 | tee "$work/replay"
made=$(sed -n 's/^tt_replay: \([0-9]*\) synthetic polls.*/\1/p' "$work/replay")
as 200 "$CTL" mode unfollow
code=0; as 220 "$D/tt_replay" 1 >/dev/null 2>&1 || code=$?
[ "$code" -eq 3 ] || fail "replay in unfollow must be refused by locd (got $code)"
echo "replay while in unfollow: refused by locd (EACCES), as policy requires"
after=$(as 200 cat "$L" | grep -c '|syn@' || :)
echo "synthetic receipts in the ledger: $before -> $after"
[ -n "$made" ] && [ "$made" -ge 84 ] && [ $((after - before)) -eq "$made" ] ||
    fail "expected $made new synthetic receipts (one signed receipt per replayed poll)"
as 200 cat "$L" | grep '|syn@' | tail -n 2 | cut -d'|' -f1-5
"$CTL" verify "$D/ledger.log" | tee "$work/v"
grep -q '"ok":true' "$work/v" || fail "ledger verify"

"$CURL" -fsS "$URL/api/history?hours=168" >"$work/hist"
syn_recs=$(grep -o '"synthetic":true' "$work/hist" | wc -l | tr -d ' ')
parked=$(grep -o '"parked":true' "$work/hist" | wc -l | tr -d ' ')
echo "/api/history: synthetic records=$syn_recs parked(overnight)=$parked (all derived from ledger receipts)"
[ "$syn_recs" -ge "$made" ] && [ "$parked" -ge 84 ] || fail "history not derived from the synthetic receipts"
echo "PASS A1"

echo "===== A2. Facts: counts only, receipt range valid, recomputed independently ====="
"$CURL" -fsS "$URL/api/facts" >"$work/facts"
cat "$work/facts"; echo
tr '}' '\n' <"$work/facts" | grep '"id":"F1"' >"$work/f1" || fail "no F1 fact"
count=$(jnum "$work/f1" count); nights=$(jnum "$work/f1" nights)
from=$(jnum "$work/f1" seq_from); to=$(jnum "$work/f1" seq_to)
grep -q '"synthetic":true' "$work/f1" && grep -q '"chain_verified":true' "$work/f1" || fail "F1 flags"
# Independent recomputation from the ledger (awk, local time UTC+11, 00:00-05:00).
as 200 cat "$L" | awk -F'|' '
    $3 == "cloud" {
        ts = $2
        if (substr($5, 1, 4) == "syn@") { split(substr($5, 5), a, ":"); ts = a[1] }
        local = ts + 660 * 60000
        if (local % 86400000 < 5 * 3600000) {
            n++; night[int(local / 86400000)] = 1
            if (!f) f = $1
            t = $1
        }
    }
    END { k = 0; for (x in night) k++; printf "%d %d %d %d\n", n, k, f, t }' >"$work/indep"
read icount inights ifrom ito <"$work/indep"
echo "tt_detect F1: count=$count nights=$nights receipts #$from..#$to"
echo "independent : count=$icount nights=$inights receipts #$ifrom..#$ito"
[ "$count" = "$icount" ] && [ "$nights" = "$inights" ] && [ "$from" = "$ifrom" ] && [ "$to" = "$ito" ] ||
    fail "F1 differs from the independent ledger scan"
as 200 cat "$L" | awk -F'|' -v a="$from" -v b="$to" '$1 == a || $1 == b {print $1 "|" $3 "|" $4 "|" substr($5, 1, 18) "..."}'
if grep -Eq -- '-?[0-9]+\.[0-9]{3,}' "$work/facts"; then fail "coordinates found in facts"; fi
echo "no coordinate pattern in /api/facts"
echo "PASS A2"

echo "===== A3. Referee: correct insight accepted, wrong ones rejected ====="
code=$(post_insight "While you slept, the cloud read your car's location {F1.count} times on {F1.nights} nights (first receipt [#{F1.seq_from}]).")
echo "correct insight              HTTP $code $(cat "$work/resp")"
[ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp" || fail "correct insight not accepted"
grep -q "location $count times on $nights nights (first receipt #$from)" "$work/resp" ||
    fail "QNX did not render the fact values"
iid=$(sed -n 's/.*"id":"\(I[0-9]*\)".*/\1/p' "$work/resp")
"$CURL" -fsS "$URL/api/insights" >"$work/ins"
grep -q "\"id\":\"$iid\",\"source\":\"ai\"" "$work/ins" || fail "accepted insight not listed by /api/insights"
grep "\"type\":\"insight\",\"id\":\"$iid\"" "$E" | tail -n 1 | cut -c1-160
expect_reject "wrong number" "The cloud read your location 47 times." "number '47' is not from a fact"
expect_reject "unknown fact id" "It happened {F9.count} times." "unknown fact id F9.count"
expect_reject "receipt outside the fact" "Proof: receipt [#3] shows {F1.count} reads." "receipt #3 is not in a fact"
past=$(( $("$CTL" verify "$D/ledger.log" | sed -n 's/.*"entries":\([0-9]*\).*/\1/p') + 1000 ))
expect_reject "receipt beyond the chain" "Proof: receipt [#$past] shows {F1.count} reads." "is not in a fact's range of the verified chain"
expect_reject "coordinates (privacy)" "Your car was at -33.8688,151.2093 on {F1.nights} nights." "is not from a fact"
expect_reject "no fact cited" "Someone may be tracking you." "cites no fact"
rej=$(grep -c '"client":"ai","reason":"insight-rejected"' "$E" || :)
echo "rejections logged as refusal events (client=ai): $rej"
grep -c 'REJECTED ai insight' "$D/detect.log" | sed 's/^/rejections in detect.log: /'
echo "PASS A3"

echo "===== A4. Rules fallback (no AI needed) ====="
grep -o '{"id":"R[0-9]*","source":"rules"[^}]*}' "$work/ins" | tee "$work/rules"
grep -q "\"id\":\"R1\".*received this car's location $count times on $nights different nights" "$work/rules" ||
    fail "R1 rule summary missing or wrong"
grep -q 'Rule-based summary' "$work/rules" || fail "rules not labelled"
echo "PASS A4"

echo "===== A5. Privacy and access control ====="
if grep -Eq -- '-?[0-9]+\.[0-9]{3,}' "$work/ins"; then fail "coordinates found in insights"; fi
echo "no coordinate pattern in /api/insights"
printf '{"text":"x {F1.count}"}' >"$work/req"
code=$("$CURL" -sS -o /dev/null -w '%{http_code}' -X POST "$URL/api/insights" \
    -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' --data-binary "@$work/req")
echo "POST /api/insights without Origin: HTTP $code"
[ "$code" = 403 ] || fail "insight POST without Origin must be 403"
for path in /dev/detect /dev/detect-insights; do
    if as 220 cat "$path" >/dev/null 2>&1; then fail "uid 220 read $path"; fi
done
if as 220 sh -c 'printf "source=ai\nx {F1.count}" >/dev/detect-verify' 2>/dev/null; then fail "uid 220 used the referee"; fi
echo "uid 220 refused on /dev/detect, /dev/detect-insights, /dev/detect-verify"
"$CTL" verify "$D/ledger.log" | grep -q '"ok":true' || fail "final ledger verify"
echo "PASS A5"
echo "T-AI-1 acceptance suite complete."

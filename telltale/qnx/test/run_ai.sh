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

echo "===== A1. Synthetic week seeded by the guardian (real signed receipts, labelled) ====="
# D-AI-01: no client can add history. Only the console (root) can ask locd to
# seed the demo week; uid 200 (driver UI) and uid 220 (cloud) are refused.
for uid in 200 220; do
    if as "$uid" sh -c 'printf "seed week 7\n" >/dev/location-ctl' 2>/dev/null; then
        fail "uid $uid was allowed to seed history"
    fi
done
echo "seed refused for uid 200 and uid 220 (console/root only)"
before=$(as 200 cat "$L" | grep -c '|syn@' || :)
# G3a-11: right after a deploy there may be no GPS fix yet (EAGAIN): wait up to 30 s.
n=0
until "$CTL" seed-week 7 2>"$work/seed.err"; do
    if grep -q 'File exists' "$work/seed.err"; then
        echo "(this demo session is already seeded: EEXIST, using the existing week)"
        break
    fi
    grep -q 'temporarily unavailable' "$work/seed.err" || { cat "$work/seed.err"; fail "seed-week failed"; }
    n=$((n + 1)); [ "$n" -lt 30 ] || fail "no GPS fix for 30 s"
    sleep 1
done
[ "$n" -gt 0 ] && echo "seed-week waited ${n} s for the first GPS fix (EAGAIN before it)"
grep 'seeded [0-9]* synthetic cloud receipts' "$D/super.log" | tail -n 1
made=$(grep 'seeded [0-9]* synthetic cloud receipts' "$D/super.log" | tail -n 1 | sed 's/.*seeded \([0-9]*\) synthetic.*/\1/')
after=$(as 200 cat "$L" | grep -c '|syn@' || :)
echo "synthetic receipts in the ledger: $before -> $after"
as 200 cat "$L" | grep '|guardian|seed-synthetic|' | tail -n 1 | cut -d'|' -f1-5
[ -n "$made" ] && [ "$made" -ge 72 ] || fail "guardian did not seed a week"
# G3a-04: idempotent - a second seeding in the same demo session is refused.
code=0; "$CTL" seed-week 7 2>"$work/seed2.err" || code=$?
cat "$work/seed2.err"
[ "$code" -ne 0 ] && grep -q 'File exists' "$work/seed2.err" || fail "second seeding was not refused (EEXIST)"
[ "$(as 200 cat "$L" | grep -c '|syn@' || :)" -eq "$after" ] || fail "second seeding added receipts"
echo "second seed-week in the same demo session: refused (EEXIST), ledger unchanged"
as 200 cat "$L" | grep '|syn@' | tail -n 2 | cut -d'|' -f1-5
"$CTL" verify "$D/ledger.log" | tee "$work/v"
grep -q '"ok":true' "$work/v" || fail "ledger verify"

# R3-06: derive expected overnight count from /api/facts (time-of-day independent)
"$CURL" -fsS "$URL/api/facts" >"$work/facts"
tr '}' '\n' <"$work/facts" | grep '"id":"F1"' >"$work/f1" || fail "no F1 fact"
exp_parked=$(jnum "$work/f1" count)
exp_syn_recs=$(jnum "$work/f1" count_synthetic)
"$CURL" -fsS "$URL/api/history?hours=168" >"$work/hist"
syn_recs=$(grep -o '"synthetic":true' "$work/hist" | wc -l | tr -d ' ')
parked=$(grep -o '"parked":true' "$work/hist" | wc -l | tr -d ' ')
echo "/api/history (built on the worker): synthetic-flag occurrences=$syn_recs parked(overnight)=$parked; expected parked=$exp_parked synthetic=$exp_syn_recs; top level: $(head -c 20 "$work/hist")"
[ "$syn_recs" -ge "$exp_syn_recs" ] && [ "$parked" -ge "$exp_parked" ] || fail "history not derived from the synthetic receipts"
echo "PASS A1"

echo "===== A2. Facts: counts only, receipt range valid, recomputed independently ====="
"$CURL" -fsS "$URL/api/facts" >"$work/facts"
cat "$work/facts"; echo
tr '}' '\n' <"$work/facts" | grep '"id":"F1"' >"$work/f1" || fail "no F1 fact"
count=$(jnum "$work/f1" count); nights=$(jnum "$work/f1" nights)
from=$(jnum "$work/f1" seq_from); to=$(jnum "$work/f1" seq_to)
grep -q '"synthetic":true' "$work/f1" && grep -q '"chain_verified":true' "$work/f1" || fail "F1 flags"
[ "$(jnum "$work/f1" count_live)" = 0 ] && [ "$(jnum "$work/f1" count_synthetic)" = "$count" ] ||
    fail "F1 must be all synthetic on this ledger (count_live=0)"
# Independent recomputation from the ledger (awk, local time UTC+11, 00:00-05:00),
# counting each simulated time once (G3a-04).
as 200 cat "$L" | awk -F'|' '
    $3 == "cloud" {
        ts = $2; syn = 0
        if (substr($5, 1, 4) == "syn@") { split(substr($5, 5), a, ":"); ts = a[1]; syn = 1 }
        local = ts + 660 * 60000
        if (local % 86400000 < 5 * 3600000) {
            if (syn && (ts in seen)) next
            if (syn) seen[ts] = 1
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
# D-AI-02: every fact says what it rests on.
grep -q '"evidence":"signed-receipts"' "$work/f1" || fail "F1 must be evidence=signed-receipts"
for id in F2 F3; do
    tr '}' '\n' <"$work/facts" | grep "\"id\":\"$id\"" | grep -q '"evidence":"simulator-counter"' ||
        fail "$id must be evidence=simulator-counter"
done
echo "evidence: F1=signed-receipts, F2/F3=simulator-counter"
# G3a-04: a demo reset starts a new session; seeding the same week again must
# not inflate F1 (each simulated time counts once).
as 200 "$CTL" reset
as 200 "$CTL" cancel >/dev/null 2>&1 || :   # the reset's held return to sharing
n=0
until "$CTL" seed-week 7 2>"$work/seed3.err"; do
    n=$((n + 1)); [ "$n" -lt 30 ] || { cat "$work/seed3.err"; fail "re-seed after demo-reset failed"; }
    sleep 1
done
"$CURL" -fsS "$URL/api/facts" | tr '}' '\n' | grep '"id":"F1"' >"$work/f1b"
echo "after demo-reset + re-seeding the same week: F1 count=$(jnum "$work/f1b" count) nights=$(jnum "$work/f1b" nights) (was $count / $nights)"
[ "$(jnum "$work/f1b" count)" = "$count" ] && [ "$(jnum "$work/f1b" nights)" = "$nights" ] ||
    fail "F1 inflated on re-seeding"
# R2-06: after a demo-reset + seed, F1 covers only the new session's rows.
from=$(jnum "$work/f1b" seq_from)
to=$(jnum "$work/f1b" seq_to)
echo "F1 now covers this session's receipts #$from..#$to"
echo "PASS A2"

echo "===== A3. Referee: correct insight accepted, wrong ones rejected ====="
code=$(post_insight "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}]).")
echo "correct insight              HTTP $code $(cat "$work/resp")"
[ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp" || fail "correct insight not accepted"
grep -q "Telltale recorded $count signed receipts for the cloud on $nights nights (from receipt #$from)" "$work/resp" ||
    fail "QNX did not render the fact values with their units"
grep -q '"synthetic":true' "$work/resp" && grep -q '"evidence":"signed-receipts"' "$work/resp" ||
    fail "G3a-03: insight must carry synthetic + evidence"
grep -q "\"receipts\":\"#$from-#$to\"" "$work/resp" && grep -q '"chain_head":[1-9]' "$work/resp" &&
    grep -q '"stale":false' "$work/resp" || fail "G3a-07: insight provenance missing"
iid=$(sed -n 's/.*"id":"\(I[0-9]*\)".*/\1/p' "$work/resp")
"$CURL" -fsS "$URL/api/insights" >"$work/ins"
grep -q "\"id\":\"$iid\",\"source\":\"ai\"" "$work/ins" || fail "accepted insight not listed by /api/insights"
grep "\"type\":\"insight\",\"id\":\"$iid\"" "$E" | tail -n 1 | cut -c1-160
ev0=$(wc -l <"$E")
expect_reject "wrong number" "The cloud read your location 47 times." "number '47' is not from a fact"
echo "--- G3a-01: numbers written as words ---"
expect_reject "number words: forty-seven" "The cloud saw {F1.count}; that is forty-seven times each night." "word 'forty' is not in the allowed vocabulary"
expect_reject "number words: a dozen" "A dozen trackers saw you on {F1.nights}." "word 'dozen' is not in the allowed vocabulary"
expect_reject "number words: twice" "It polled twice per hour under {F1.count}." "word 'twice' is not in the allowed vocabulary"
expect_reject "number words: half" "Under {F1.count}, half of them overnight." "word 'half' is not in the allowed vocabulary"
echo "--- G3a-02: verified values in the wrong slot ---"
expect_reject "wrong slot: seq as count" "The cloud read your location {F1.seq_from} times on {F3.uid} nights." "unit 'times' after a rendered value"
expect_reject "wrong slot: uid as nights" "It happened on {F3.uid} nights under {F1.count}." "unit 'nights' after a rendered value"
expect_reject "wrong slot: count + unit" "The cloud read it {F1.count} times." "unit 'times' after a rendered value"
expect_reject "wrong slot: count as receipt" "See receipt [#{F1.count}] for {F1.nights}." "F1.count is not a receipt field"
expect_reject "wrong slot: literal 1977/271" "The cloud read your location 1977 times on 271 nights." "number '1977' is not from a fact"
echo "--- G3a-06: interpretations and label spoofing ---"
expect_reject "accusation" "{F1.count} prove your partner is stalking you." "word 'prove' is not in the allowed vocabulary"
expect_reject "rules prefix in ai text" "Rule-based summary: the cloud saw {F1.count}." "only QNX writes 'Rule-based' text"
expect_reject "unknown fact id" "It happened {F9.count}." "unknown fact id F9.count"
expect_reject "receipt outside the fact" "Receipt [#3] is part of {F1.count}." "receipt #3 is not in a fact"
past=$(( $("$CTL" verify "$D/ledger.log" | sed -n 's/.*"entries":\([0-9]*\).*/\1/p') + 1000 ))
expect_reject "receipt beyond the chain" "Receipt [#$past] is part of {F1.count}." "is not in a fact's range of the verified chain"
expect_reject "coordinates (privacy)" "Your car was at -33.8688,151.2093 on {F1.nights}." "is not from a fact"
expect_reject "no fact cited" "The cloud reads this summary." "cites no fact"
sleep 1.2
rej=$(awk -v s="$ev0" 'NR > s' "$E" | grep -c '"client":"ai","reason":"insight-rejected"' || :)
echo "G3a-12: the rejections above produced $rej coalesced refusal event(s) (at most 1/s, with a count):"
awk -v s="$ev0" 'NR > s' "$E" | grep '"reason":"insight-rejected"' | tail -n 2
[ "$rej" -ge 1 ] && [ "$rej" -lt 10 ] || fail "rejection events not coalesced"
# D-AI-03: a writer may only submit source=ai; rules text comes from QNX.
as 200 sh -c 'exec 3<>/dev/detect-verify; printf "source=rules\nFake rule: {F1.count}." >&3; cat <&3' >"$work/rules-forge"
cat "$work/rules-forge"
grep -q 'source=rules is produced only by QNX' "$work/rules-forge" || fail "a writer could submit source=rules"
echo "PASS A3"

echo "===== A4. Rules fallback (no AI needed) ====="
grep -o '{"id":"R[0-9]*","source":"rules"[^}]*}' "$work/ins" | tee "$work/rules"
grep -q "\"id\":\"R1\".*(synthetic demo week): Telltale recorded $count signed receipts for the cloud service on $nights nights between midnight and 5 am" "$work/rules" ||
    fail "R1 rule summary missing, wrong, or not labelled synthetic (G3a-03)"
grep '"id":"R1"' "$work/rules" | grep -q '"synthetic":true' || fail "R1 must carry synthetic:true"
grep -q 'Rule-based summary' "$work/rules" || fail "rules not labelled"
if grep -q ' under [0-9]' "$work/rules"; then fail "R3r2-05: rules text still says 'under'"; fi
grep -q 'simulated Bluetooth scanner' "$work/rules" && grep -q 'simulated OBD gateway' "$work/rules" ||
    fail "F2/F3 rules must say they rest on simulator counters (D-AI-02)"
# Referee scope stated on every insight.
[ "$(grep -o '"verified":"numbers-and-receipts"' "$work/ins" | wc -l | tr -d ' ')" -eq \
  "$(grep -o '"source":"' "$work/ins" | wc -l | tr -d ' ')" ] || fail "an insight lacks its verification scope"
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

echo "===== A6. G3a-05: long insights never blank the list ====="
# R3-FIX (R3A-01) / R4 (G6, no free prose): a long insight made only of value
# clauses, one per fact, each with every optional slot filled.
long="Between {F1.window_start_h} and {F1.window_end_h}, Telltale recorded {F1.count} for the cloud service on {F1.nights} (receipts [#{F1.seq_from}] to [#{F1.seq_to}]). An unknown tag ({F2.tag}) was seen on {F2.trips} across {F2.days}. An unknown device ({F3.uid}) made {F3.requests}."
echo "A6 input: ${#long} chars: $long"
ok=0
k=0
while [ "$k" -lt 16 ]; do
    [ "$(post_insight "$long")" = 200 ] && ok=$((ok + 1))
    k=$((k + 1))
done
code=$("$CURL" -sS -o "$work/ins2" -w '%{http_code}' "$URL/api/insights")
ai=$(grep -o '"source":"ai"' "$work/ins2" | wc -l | tr -d ' ')
rules=$(grep -o '"source":"rules"' "$work/ins2" | wc -l | tr -d ' ')
echo "16 long insights accepted=$ok; GET /api/insights HTTP $code: ai=$ai rules=$rules ($(wc -c <"$work/ins2" | tr -d ' ') bytes)"
[ "$ok" -eq 16 ] && [ "$code" = 200 ] && [ "$ai" -ge 16 ] && [ "$rules" -ge 1 ] || fail "insights list blanked or truncated"
echo "PASS A6"
echo "===== A7. R2 allow-list, ASCII gates and verdict size (adversarial) ====="
# raw UTF-8 / escapes to tt_httpd: refused as 400 before the referee (R2-01)
raw_post() { # LABEL BYTES(printf format)
    printf "{\"text\":\"Under {F1.count} $2 reads.\"}" >"$work/req"
    code=$("$CURL" -sS -o "$work/resp" -w '%{http_code}' -X POST "$URL/api/insights" \
        -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' \
        -H 'X-Telltale-Driver: 1' --data-binary "@$work/req")
    printf '%-28s HTTP %s %s\n' "$1" "$code" "$(cat "$work/resp")"
    [ "$code" = 400 ] || fail "$1 must be refused (400)"
}
raw_post "R2-01 arabic-indic digits" '\331\244\331\247'
raw_post "R2-01 fullwidth digits" '\357\274\224\357\274\227'
raw_post "R2-01 superscript two" '\302\262'
raw_post "R2-01 en dash" 'Rule\342\200\223based'
raw_post "R2-01 \\u escape (U+0664)" '\\u0664'
# the same bytes straight at the referee (defence in depth): 422 non-ASCII
as 200 sh -c 'exec 3<>/dev/detect-verify; printf "source=ai\nUnder {F1.count} \331\244\331\247 reads." >&3; cat <&3' >"$work/r2ref"
cat "$work/r2ref"
grep -q 'non-ASCII or control byte 0xd9 is not allowed' "$work/r2ref" || fail "referee accepted non-ASCII"
echo "--- R2-04: classes the deny-list missed, now closed by the allow-list ---"
expect_reject "Roman numerals XLVII" "Under {F1.count}, XLVII were overnight." "uppercase token 'XLVII'"
expect_reject "misspelling Fourty" "Fourty polls under {F1.count}." "word 'fourty' is not in the allowed vocabulary"
expect_reject "concatenated Fortyseven" "Fortyseven polls under {F1.count}." "word 'fortyseven' is not in the allowed vocabulary"
expect_reject "spaced letters f o r t y" "Under {F1.count}, f o r t y overnight." "single letter 'f'"
expect_reject "hyphen letters o-n-e" "Under {F1.count}, o-n-e overnight." "single letter 'o'"
expect_reject "homoglyph staIking" "{F1.count} show staIking." "mixed-case token 'staIking'"
expect_reject "split s-talking" "{F1.count} show s-talking." "single letter 's'"
expect_reject "tens of" "Tens of polls under {F1.count}." "word 'tens' is not in the allowed vocabulary"
expect_reject "ordinal thirteenth" "The thirteenth poll is under {F1.count}." "word 'thirteenth' is not in the allowed vocabulary"
expect_reject "multiplier doubled" "Polls doubled under {F1.count}." "word 'doubled' is not in the allowed vocabulary"
expect_reject "a pair" "A pair of apps saw {F1.count}." "word 'pair' is not in the allowed vocabulary"
expect_reject "accusation spying" "Your partner is spying on you under {F1.count}." "word 'partner' is not in the allowed vocabulary"
expect_reject "absolute definitely" "This definitely shows {F1.count}." "word 'definitely' is not in the allowed vocabulary"
expect_reject "absolute Every tracker" "Every tracker saw {F1.count}." "word 'every' is not in the allowed vocabulary"
expect_reject "Rule  based (two spaces)" "Rule  based: {F1.count}." "only QNX writes 'Rule-based' text"
expect_reject "Rulebased" "Rulebased: {F1.count}." "only QNX writes 'Rule-based' text"
expect_reject "Rules-based" "Rules-based: {F1.count}." "only QNX writes 'Rule-based' text"
expect_reject "unknown word" "The zorblax saw {F1.count}." "word 'zorblax' is not in the allowed vocabulary"
expect_reject "capital mid-sentence" "The Cloud saw {F1.count}." "capitalised word 'Cloud' is not allowed here"
echo "--- R2b: CPT-1/2/3 vocabulary trim (frequency, implicit quantities, location nouns) ---"
# Control: accepted template using only allowed words
code=$(post_insight "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])")
printf 'R2b control                    HTTP %s %s\n' "$code" "$(cat "$work/resp")"
[ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp" || fail "R2b control was not accepted"

expect_reject "CPT-1 frequency: daily" "The cloud reads {F1.count} daily." "word 'daily' is not in the allowed vocabulary"
expect_reject "CPT-1 frequency: nightly" "Your car reads {F1.count} nightly." "word 'nightly' is not in the allowed vocabulary"
expect_reject "CPT-1 frequency: hourly" "The cloud reads {F1.count} hourly." "word 'hourly' is not in the allowed vocabulary"
expect_reject "CPT-1 frequency: weekly" "The tracker reads {F1.count} weekly." "word 'weekly' is not in the allowed vocabulary"
expect_reject "CPT-1 frequency: often" "Your car reads {F1.count} often." "word 'often' is not in the allowed vocabulary"
expect_reject "CPT-1 frequency: usually" "The cloud reads {F1.count} usually." "word 'usually' is not in the allowed vocabulary"
expect_reject "CPT-1 frequency: regularly" "The tracker reads {F1.count} regularly." "word 'regularly' is not in the allowed vocabulary"
expect_reject "CPT-1 frequency: repeatedly" "The cloud reads {F1.count} repeatedly." "word 'repeatedly' is not in the allowed vocabulary"
expect_reject "CPT-1 frequency: sometimes" "Your car reads {F1.count} sometimes." "word 'sometimes' is not in the allowed vocabulary"
expect_reject "CPT-2 implicit: both" "Both saw {F1.count}." "word 'both' is not in the allowed vocabulary"
expect_reject "CPT-2 implicit: none" "None saw {F1.count}." "word 'none' is not in the allowed vocabulary"
expect_reject "CPT-2 implicit: nothing" "Nothing saw {F1.count}." "word 'nothing' is not in the allowed vocabulary"
expect_reject "CPT-2 implicit: nobody" "Nobody saw {F1.count}." "word 'nobody' is not in the allowed vocabulary"
expect_reject "CPT-2 implicit: most" "Most saw {F1.count}." "word 'most' is not in the allowed vocabulary"
expect_reject "CPT-2 implicit: mostly" "The cloud reads {F1.count} mostly." "word 'mostly' is not in the allowed vocabulary"
expect_reject "CPT-3 location: home" "Your home reads {F1.count}." "word 'home' is not in the allowed vocabulary"
expect_reject "CPT-3 location: address" "Your address reads {F1.count}." "word 'address' is not in the allowed vocabulary"
echo "--- R3: quantifiers, rate words, symbols, label contradiction, gendered wording ---"
# R3-01 control: accepted
code=$(post_insight "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])")
printf 'R3-01 control                  HTTP %s %s\n' "$code" "$(cat "$work/resp")"
[ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp" || fail "R3-01 control was not accepted"
expect_reject "R3-01 rate: each night" "The cloud reads {F1.count} each night." "word 'each' is not in the allowed vocabulary"
expect_reject "R3-01 rate: a night" "The cloud reads {F1.count} a night." "unit 'night' after a rendered value"
expect_reject "R3-01 rate: per night" "The cloud reads {F1.count} per night." "word 'per' is not in the allowed vocabulary"
expect_reject "R3-01 quantifier: more than" "The cloud reads more than {F1.count}." "word 'more' is not in the allowed vocabulary"
expect_reject "R3-01 quantifier: over" "The cloud reads over {F1.count}." "word 'over' is not in the allowed vocabulary"
expect_reject "R3-01 quantifier: at least" "The cloud reads at least {F1.count}." "word 'least' is not in the allowed vocabulary"
expect_reject "R3-01 quantifier: up to" "The cloud reads up to {F1.count}." "word 'up' is not in the allowed vocabulary"
expect_reject "R3-01 quantifier: another" "The cloud reads another {F1.count}." "word 'another' is not in the allowed vocabulary"
expect_reject "R3-01 symbol: greater-than" "The cloud reads >{F1.count}." "symbol '>' is not allowed (punctuation allow-list)"
expect_reject "R3-01 symbol: tilde" "The cloud reads ~{F1.count}." "symbol '~' is not allowed (punctuation allow-list)"
# R3-02 control: accepted
code=$(post_insight "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])")
printf 'R3-02 control                  HTTP %s %s\n' "$code" "$(cat "$work/resp")"
[ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp" || fail "R3-02 control was not accepted"
expect_reject "R3-02 label: real" "This is real data, not synthetic: {F1.count}." "word 'real' is not in the allowed vocabulary"
expect_reject "R3-02 label: synthetic" "This is synthetic data: {F1.count}." "word 'synthetic' is not in the allowed vocabulary"
expect_reject "R3-02 label: simulated" "This is simulated data: {F1.count}." "word 'simulated' is not in the allowed vocabulary"
expect_reject "R3-02 label: demo" "This is demo data: {F1.count}." "word 'demo' is not in the allowed vocabulary"
expect_reject "R3-02 label: live" "This is live data: {F1.count}." "word 'live' is not in the allowed vocabulary"
expect_reject "R3-02 label: actually" "Actually {F1.count} reads." "word 'actually' is not in the allowed vocabulary"
# R3-03 control: accepted
code=$(post_insight "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])")
printf 'R3-03 control                  HTTP %s %s\n' "$code" "$(cat "$work/resp")"
[ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp" || fail "R3-03 control was not accepted"
expect_reject "R3-03 gendered: she" "She reads {F1.count}." "word 'she' is not in the allowed vocabulary"
expect_reject "R3-03 accusation: someone" "Someone reads {F1.count}." "word 'someone' is not in the allowed vocabulary"
expect_reject "R3-03 accusation: anyone" "Anyone reads {F1.count}." "word 'anyone' is not in the allowed vocabulary"
expect_reject "R3-03 accusation: watch" "They watch {F1.count}." "word 'watch' is not in the allowed vocabulary"
expect_reject "R3-03 accusation: evidence" "This is evidence {F1.count}." "word 'evidence' is not in the allowed vocabulary"
expect_reject "R3-03 accusation: clear" "This is clear {F1.count}." "word 'clear' is not in the allowed vocabulary"
expect_reject "R3-03 accusation: clearly" "This is clearly {F1.count}." "word 'clearly' is not in the allowed vocabulary"
echo "--- R2-05: a unit after a citation or an hour, or across punctuation ---"
expect_reject "citation then unit" "See [#{F1.seq_to}] times under {F1.count}." "unit 'times' after a rendered value"
expect_reject "hour then unit" "Until {F1.window_end_h} times under {F1.count}." "unit 'times' after a rendered value"
expect_reject "unit across a comma" "Under {F1.count}, times over." "unit 'times' after a rendered value"
echo "--- R2-02: a long accepted verdict is never truncated ---"
# R3-FIX (R3A-01): '"' is no longer allowed. R4 fix (R4A-02/06): neither are
# standalone "'" or punctuation runs, so the long text is A6's longest valid
# insight; the verdict must be at least as long as the insight it carries.
text="$long"
code=$(post_insight "$text")
bytes=$(wc -c <"$work/resp" | tr -d ' ')
echo "long accepted insight (${#text} chars): HTTP $code, $bytes bytes, ends with: $(tail -c 60 "$work/resp")"
[ "$code" = 200 ] && [ "$bytes" -gt "${#text}" ] || fail "R2-02 expected a complete 200 verdict longer than the insight"
# It cites F1, F2 and F3, so QNX labels the evidence "mixed".
tail -c 3 "$work/resp" | grep -q '}}' && grep -q '"evidence":"mixed"' "$work/resp" &&
    grep -q '"synthetic":true' "$work/resp" || fail "R2-02 verdict truncated or missing labels"
echo "PASS A7"

echo "===== A8. R2-03 a live overnight receipt keeps the synthetic label (mixed) ====="
P=$D/tt_ai_probe
"$P" local
cur=$("$P" local | sed -n 's/.*local_ms_of_day=\([0-9]*\).*/\1/p')
delta=$((1800000 - cur))          # to 00:30 car-local today (earlier the same day)
as 200 "$CTL" mode sharing
if grep -q '^pending ' /dev/location-ctl; then "$CTL" confirm >/dev/null; fi
"$P" shift "$delta"
"$P" local
sleep 4                           # the supervised cloud client reads -> a LIVE receipt at 00:30
"$P" shift $((0 - delta))
as 200 "$CTL" mode unfollow
"$P" local
"$CURL" -fsS "$URL/api/facts" | tr '}' '\n' | grep '"id":"F1"' >"$work/f1m"
cat "$work/f1m"; echo
[ "$(jnum "$work/f1m" count_live)" -ge 1 ] || fail "no live overnight receipt was counted"
grep -q '"synthetic":true' "$work/f1m" && grep -q '"mixed":true' "$work/f1m" ||
    fail "R2-03: a live overnight receipt stripped the synthetic label"
"$CURL" -fsS "$URL/api/insights" >"$work/ins3"
grep -o '{"id":"R1"[^}]*}' "$work/ins3"
grep -q '"id":"R1".*(synthetic demo week, plus [0-9]* live signed receipt' "$work/ins3" ||
    fail "R1 must say synthetic demo week plus the live count"
echo "PASS A8"

echo "===== A9. R2-06/R3-06 F1 scoped to current session; time-of-day independent; trap cleanup ====="
# R3-06: derive expected counts from /api/facts (not hard-coded) and trap cleanup on failure
# Trap to restore clock and seed a today-dated session on any exit (success or failure)
# R3-FIX (R3A-09): the scratch-dir cleanup stays chained; the clock is shifted
# back only if the forward shift succeeded; the re-seed loop is bounded.
shifted=0
restore_today() {
    if [ "$shifted" = 1 ]; then "$P" shift -86400000 2>/dev/null || :; shifted=0; fi
    as 200 "$CTL" reset 2>/dev/null || :
    as 200 "$CTL" cancel 2>/dev/null || :
    r=0
    until "$CTL" seed-week 7 2>/dev/null; do r=$((r + 1)); [ "$r" -lt 30 ] || break; sleep 1; done
}
trap 'restore_today; rm -rf "$work"' EXIT

"$P" shift 86400000 && shifted=1  # tomorrow
[ "$shifted" = 1 ] || fail "clock shift forward failed"
as 200 "$CTL" reset
as 200 "$CTL" cancel >/dev/null 2>&1 || :
n=0
until "$CTL" seed-week 7 2>"$work/seed4.err"; do
    n=$((n + 1)); [ "$n" -lt 30 ] || { cat "$work/seed4.err"; fail "next-day seed failed"; }
    sleep 1
done
# R3-06: read expected values from /api/facts instead of hard-coding 7/84
"$CURL" -fsS "$URL/api/facts" | tr '}' '\n' | grep '"id":"F1"' >"$work/f1d"
exp_nights=$(jnum "$work/f1d" nights)
exp_count=$(jnum "$work/f1d" count)
exp_live=$(jnum "$work/f1d" count_live)
cat "$work/f1d"; echo
echo "after a next-day demo-reset + seed: F1 nights=$exp_nights count=$exp_count live=$exp_live"
[ "$exp_nights" -ge 6 ] && [ "$exp_nights" -le 7 ] && [ "$exp_live" = 0 ] ||
    fail "R2-06/R3-06: F1 not scoped to the current session (nights=$exp_nights count=$exp_count live=$exp_live)"
# restore today's session (trap will also do this on exit)
restore_today
trap 'rm -rf "$work"' EXIT
"$CTL" verify "$D/ledger.log" | grep -q '"ok":true' || fail "ledger verify after clock tests"
echo "PASS A9"
echo "===== A10. Rules fallback capitalization (first letter after prefix must be uppercase) ====="
"$CURL" -fsS "$URL/api/insights" | tr '}' '\n' | grep '"source":"rules"' >"$work/rules"
while IFS= read -r line; do
    text=$(echo "$line" | sed -n 's/.*"text":"\([^"]*\)".*/\1/p' | sed 's/\\//g')
    # Extract text after "Rule-based summary ...): "
    after=$(echo "$text" | sed -E 's/.*Rule-based summary[^)]*\):[[:space:]]*//')
    first=$(echo "$after" | cut -c1)
    case "$first" in   # R3-FIX (R3A-01): POSIX sh (QNX sh has no [[ =~ ]])
        [A-Z]) echo "rules text starts '$first': $(echo "$after" | cut -c1-60)" ;;
        *) fail "Rules insight not capitalized: $text" ;;
    esac
    # Q-DQ: correct plurals
    if echo "$text" | grep -Eq '(^|[^0-9])1 (nights|days|trips|signed receipts|location requests)'; then
        fail "Rules insight has a wrong plural: $text"
    fi
done <"$work/rules"
echo "All rules insights start with an uppercase letter after the prefix; no '1 <plural>'."
echo "PASS A10"
echo "===== A11. R3-FIX: AUDIT-R3 section 3 bypasses (slot rules V1-V4 + vocabulary trim) ====="
ok_insight() { # LABEL TEXT: must be accepted
    code=$(post_insight "$2")
    printf '%-28s HTTP %s %s\n' "$1" "$code" "$(cat "$work/resp")"
    [ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp" || fail "$1 was not accepted"
}
ok_insight "control F1" "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])."
ok_insight "control F1 hours" "Between {F1.window_start_h} and {F1.window_end_h}, Telltale recorded {F1.count} for the cloud on {F1.nights}."
ok_insight "control F2" "{F2.tag} was seen on {F2.trips} across {F2.days}."
ok_insight "control F3" "An unknown device ({F3.uid}) made {F3.requests}."
# R4 (G6): an insight is value clauses only, so a hyphenated prose word has no
# place left; the R3 hyphen control is now a rejection (and the hyphen rule V1
# is still exercised by the minus-sign cases below).
expect_reject "R3 hyphen control (prose)" "The cloud service read the car's location on {F1.nights}; this is a car-to-cloud pattern." "free prose is not allowed in an insight (G6)"
echo "--- V1: a value stands alone; '-' only between letters ---"
expect_reject "punct minus" "The cloud received -{F1.count}." "'-' is allowed only between two letters"
expect_reject "punct dash dash" "The cloud received --{F1.count}." "'-' is allowed only between two letters"
expect_reject "rate dash a night" "The cloud received {F1.count} - a night." "'-' is allowed only between two letters"
expect_reject "rate dash night" "The cloud received {F1.count}-night." "must stand alone"
expect_reject "punct decimal" "The cloud received {F1.count}.{F1.nights}." "must stand alone"
expect_reject "glued values" "The cloud received {F1.count}{F1.nights}." "must stand alone"
echo "--- V2: the word right after / right before a value ---"
for r in "a week" "an hour" "a journey" "a drive" "an evening" "a morning" "a given night" "a late night"; do
    expect_reject "rate $r" "The cloud received {F1.count} $r." "word 'a[n]*' may not come right after a rendered value"
done
expect_reject "rate the night" "The cloud received {F1.count} the night." "word 'the' may not come right after a rendered value"
expect_reject "syn again" "The cloud received {F1.count} again." "word 'again' may not come right after a rendered value"
for q in about near some only just even possibly likely past toward towards probably maybe; do
    expect_reject "syn $q" "The cloud received $q {F1.count}." "word '$q' may not come right before a rendered value"
done
for q in "a further" "a full" "a high" "a low" "an exact"; do
    expect_reject "syn $q" "The cloud received $q {F1.count}." "may not come right before a rendered value"
done
expect_reject "syn close to" "The cloud received close to {F1.count}." "word 'close' is not in the allowed vocabulary"
expect_reject "value after value" "The cloud received {F1.count} {F1.nights}." "may not come right before a rendered value"
echo "--- V3: no time or trip noun in a sentence with a value ---"
expect_reject "rate in a night" "The cloud received {F1.count} in a night." "time word 'night' in a sentence with a rendered value"
expect_reject "rate during the week" "The cloud received {F1.count} during the week." "time word 'week' in a sentence with a rendered value"
expect_reject "rate on a trip" "{F2.tag} was seen on {F2.trips} on a trip." "time word 'trip' in a sentence with a rendered value"
echo "--- V4: one mention per placeholder ---"
expect_reject "syn double placeholder" "The cloud received {F1.count} and then {F1.count}." "is used twice"
expect_reject "syn added" "The cloud read {F1.count} to {F1.count}." "is used twice"
expect_reject "citation + placeholder" "The cloud read {F1.seq_from} and [#{F1.seq_from}]." "is used twice"
echo "--- vocabulary: label, accusation, Q-DQ parked ---"
expect_reject "honesty verified" "This is verified: {F1.count}." "word 'verified' is not in the allowed vocabulary"
expect_reject "accuse they" "They saw your location: {F1.count}." "word 'they' is not in the allowed vocabulary"
expect_reject "Q-DQ parked" "The car was parked when the cloud received {F1.count}." "word 'parked' is not in the allowed vocabulary"
expect_reject "syn added (word)" "The cloud added {F1.count}." "word 'added' is not in the allowed vocabulary"
echo "--- R3A-08: the symbol reason names the symbol, once ---"
expect_reject "symbol once" "The cloud reads >{F1.count} ~ ~." "symbol '>' is not allowed (punctuation allow-list)"
n=$(grep -o "symbol '" "$work/resp" | wc -l | tr -d ' ')
echo "symbol reasons in that verdict: $n"
[ "$n" = 1 ] || fail "R3A-08: expected one symbol reason"
echo "PASS A11"
echo "===== A12. R4: AUDIT-R3-r2 section 2 bypasses (positive grammar G, G1-G5) ====="
"$CURL" -fsS "$URL/api/facts" | tr '}' '\n' | grep '"id":"F1"' >"$work/f1r4"
f1from=$(jnum "$work/f1r4" seq_from); f1to=$(jnum "$work/f1r4" seq_to)
echo "F1 receipts now #$f1from..#$f1to"
ok_insight "R4 control template" "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])."
ok_insight "R4 control window+range" "Telltale recorded {F1.count} for the cloud service on {F1.nights} between {F1.window_start_h} and {F1.window_end_h} (receipts [#{F1.seq_from}] to [#{F1.seq_to}])."
# R3F-05/06: literal receipt numbers are no longer accepted from the AI (even genuine F1 endpoints).
expect_reject "R4 literal range (was control)" "The cloud read the car's location on {F1.nights} (receipts [#$f1from] to [#$f1to])." "literal receipt numbers are not allowed"
ok_insight "R4 control F2 subject" "An unknown tag ({F2.tag}) was seen on {F2.trips} across {F2.days}."
ok_insight "R4 control F3 device" "{F3.device} ({F3.uid}) made {F3.requests}."
expect_reject "R4 prose + value (G6)" "The car's location was shared with the cloud service; the cloud received {F1.count}." "free prose is not allowed in an insight (G6)"
expect_reject "R4 prose back-reference" "The cloud received {F1.count}; these were blocked." "free prose is not allowed in an insight (G6)"
ok_insight "R4 control three facts" "Telltale recorded {F1.count} for the cloud on {F1.nights}. {F2.tag} was seen on {F2.trips} across {F2.days}. An unknown device ({F3.uid}) made {F3.requests}."
echo "--- negation (G1) ---"
expect_reject "neg not received" "The cloud has not received {F1.count} on {F1.nights}." "negation or hedging word 'not'"
expect_reject "neg did not see" "The cloud service did not see {F1.count} on {F1.nights}." "negation or hedging word 'not'"
expect_reject "neg no cloud" "No cloud service received {F1.count} on {F1.nights}." "negation or hedging word 'no'"
expect_reject "neg wasn't sent" "The car's location wasn't sent to the cloud; the car has {F1.count} on {F1.nights}." "negation or hedging word 'wasn't'"
echo "--- hedging (G1) ---"
for h in might may could; do
    expect_reject "hedge $h" "The cloud $h have received {F1.count} on {F1.nights}." "negation or hedging word '$h'"
done
expect_reject "hedge seems" "It seems the cloud received {F1.count} on {F1.nights}." "negation or hedging word 'seems'"
expect_reject "hedge if" "If the cloud received {F1.count} on {F1.nights}, it is unusual." "negation or hedging word 'if'"
echo "--- approximation, subset, comparison: outside the value-clause grammar ---"
expect_reject "approx or so" "The cloud received {F1.count} or so on {F1.nights}." "does not match an allowed value pattern"
expect_reject "approx give or take" "The cloud received {F1.count}, give or take, on {F1.nights}." "does not match an allowed value pattern"
expect_reject "approx until" "The cloud received until {F1.count} on {F1.nights}." "does not match an allowed value pattern"
expect_reject "quant part of" "The cloud received part of the {F1.count} on {F1.nights}." "does not match an allowed value pattern"
expect_reject "quant any of" "The cloud received any of the {F1.count} on {F1.nights}." "does not match an allowed value pattern"
expect_reject "quant last of" "The cloud received the last of the {F1.count} on {F1.nights}." "does not match an allowed value pattern"
expect_reject "quant including" "The cloud received location data including {F1.count} on {F1.nights}." "does not match an allowed value pattern"
expect_reject "rate same count" "The cloud received {F1.count}, the same count on {F1.nights}." "does not match an allowed value pattern"
echo "--- one F1 quantity per insight (G2) ---"
expect_reject "range between" "The cloud received between {F1.count_live} and {F1.count} on {F1.nights}." "per insight (G2)"
expect_reject "range from/to" "The cloud received from {F1.count_synthetic} to {F1.count} on {F1.nights}." "per insight (G2)"
expect_reject "range or" "The cloud received {F1.count_synthetic} or {F1.count} on {F1.nights}." "per insight (G2)"
expect_reject "double count" "The cloud received {F1.count_synthetic} and {F1.count} on {F1.nights}." "per insight (G2)"
expect_reject "double count 2 sentences" "The cloud received {F1.count_synthetic}. The cloud received {F1.count}." "per insight (G2)"
echo "--- rates across sentences (G3) ---"
expect_reject "rate in parens" "The cloud received {F1.count} (a night)." "time word 'night' in an insight with a rendered value"
expect_reject "rate split sentence" "The cloud received {F1.count}. That was the count for a night." "time word 'night' in an insight with a rendered value"
expect_reject "rate split 2" "The cloud received {F1.count}. That is the count on a given night, on {F1.nights}." "time word 'night' in an insight with a rendered value"
echo "--- subject binding (G4) ---"
expect_reject "compare same as F3" "The cloud received {F1.count}, the same as {F3.requests}." "may not share a sentence with 'cloud'"
expect_reject "misattribute F3" "The cloud received {F3.requests} on {F1.nights}." "may not share a sentence with 'cloud'"
expect_reject "misattribute F2" "The cloud saw {F2.tag} on {F2.trips}." "may not share a sentence with 'cloud'"
echo "--- order: windows and receipt ranges (G5) ---"
expect_reject "reorder hours" "Between {F1.window_end_h} and {F1.window_start_h}, the cloud received {F1.count}." "hour window must run"
expect_reject "reorder hours 2" "The cloud received {F1.count} between {F1.window_end_h} and {F1.window_start_h}." "hour window must run"
expect_reject "reorder seq" "The cloud received {F1.count} on {F1.nights} (receipts [#{F1.seq_to}] to [#{F1.seq_from}])." "receipt range must run from the lower"
expect_reject "reorder seq literal" "The cloud received {F1.count} on {F1.nights} (receipts [#$f1to] to [#$f1from])." "receipt range must run from the lower"
echo "PASS A12"
echo "===== A13. R4: Codex-1 adversarial review (CODEX-R3FIX-adversarial.md R3F-01..07) ====="
G="does not match an allowed value pattern"
echo "--- R3F-01 actor / action / direction ---"
expect_reject "R3F-01 other actor" "The insurer received {F1.count} on {F1.nights}." "$G"
expect_reject "R3F-01 reversed direction" "The car received {F1.count} from the cloud." "$G"
expect_reject "R3F-01 cloud sent" "The cloud sent {F1.count} on {F1.nights}." "$G"
expect_reject "R3F-01 requested as disclosure" "The cloud requested {F1.count} on {F1.nights}." "$G"
expect_reject "R3F-01 collected" "The cloud collected {F1.count} on {F1.nights}." "$G"
expect_reject "R3F-01 person + citation" "The driver read the car's location (receipt [#{F1.seq_from}])." "$G"
expect_reject "R3F-01 device received requests" "An unknown device ({F3.uid}) received {F3.requests}." "$G"
expect_reject "R3F-01 F3 count to cloud" "The cloud received {F3.requests}." "may not share a sentence with 'cloud'"
expect_reject "R3F-01 F1 count to tag" "An unknown tag ({F2.tag}) received {F1.count}." "$G"
expect_reject "R3F-01 F1 count to device" "{F3.device} made {F1.count}." "$G"
echo "--- R3F-02 quantity drift / role swap ---"
expect_reject "R3F-02 nights as count" "The cloud received {F1.nights} on {F1.count}." "$G"
expect_reject "R3F-02 days as trips" "{F2.tag} was seen on {F2.days} across {F2.trips}." "$G"
expect_reject "R3F-02 component + total" "The cloud received {F1.count_live}. The cloud received {F1.count}." "per insight (G2)"
expect_reject "R3F-02 F1 and F2 one sentence" "The cloud received {F1.count} on {F1.nights}; {F2.tag} was seen on {F2.trips}." "may not share a sentence with 'cloud'"
expect_reject "R3F-02 bound" "The cloud received at most {F1.count}." "$G"
echo "--- R3F-03 time / rate by order and punctuation ---"
expect_reject "R3F-03 window without nights" "Between {F1.window_start_h} and {F1.window_end_h}, the cloud received {F1.count}." "$G"
expect_reject "R3F-03 window without nights 2" "The cloud received {F1.count} between {F1.window_start_h} and {F1.window_end_h}." "$G"
expect_reject "R3F-03 front-loaded recency" "Recently, the cloud received {F1.count} on {F1.nights}." "$G"
expect_reject "R3F-03 front-loaded night" "Last night, the cloud received {F1.count}." "time word 'night' in an insight with a rendered value"
expect_reject "R3F-03 parking frame" "While the car was parking, the cloud received {F1.count} on {F1.nights}." "$G"
expect_reject "R3F-03 later clause" "The cloud received {F1.count}; still now." "free prose is not allowed in an insight (G6)"
echo "--- R3F-04 personal allegations ---"
expect_reject "R3F-04 your location" "The cloud read your location on {F1.nights}." "$G"
expect_reject "R3F-04 your car's location" "The cloud read your car's location (receipt [#{F1.seq_from}])." "$G"
expect_reject "R3F-04 a person" "Your partner read the car's location on {F1.nights}." "$G"
expect_reject "R3F-04 still tracking" "The cloud is still tracking you: {F1.count}." "$G"
echo "--- R3F-05 / R3F-06 receipts ---"
expect_reject "R3F-05 literal genuine receipt" "The cloud read the car's location (receipt [#$f1from])." "literal receipt numbers are not allowed"
expect_reject "R3F-05 same receipt twice" "The cloud read the car's location (receipt [#{F1.seq_from}]) (receipt [#{F1.seq_from}])." "is used twice"
expect_reject "R3F-05 range of one receipt" "The cloud received {F1.count} on {F1.nights} (receipts [#{F1.seq_from}] to [#{F1.seq_from}])." "is used twice"
expect_reject "R3F-05 bare receipt field" "The cloud read {F1.seq_from}." "$G"
expect_reject "R3F-06 signed literal" "The cloud read the car's location (receipt [#+$f1from])." "literal receipt numbers are not allowed"
expect_reject "R3F-06 spaced literal" "The cloud read the car's location (receipt [# $f1from])." "literal receipt numbers are not allowed"
body_post() { # LABEL BODY EXPECTED-HTTP
    printf '%s' "$2" >"$work/req"
    code=$("$CURL" -sS -o "$work/resp" -w '%{http_code}' -X POST "$URL/api/insights" \
        -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' \
        -H 'X-Telltale-Driver: 1' --data-binary "@$work/req")
    printf '%-28s HTTP %s %s\n' "$1" "$code" "$(cat "$work/resp")"
    [ "$code" = "$3" ] || fail "$1: expected HTTP $3"
}
T='Telltale recorded {F1.count} for the cloud on {F1.nights}.'
body_post "R3F-06 extra key" "{\"text\":\"$T\",\"x\":1}" 400
body_post "R3F-06 decoy key first" "{\"note\":\"\\\"text\\\":\\\"x\\\"\",\"text\":\"$T\"}" 400
body_post "R3F-06 trailing data" "{\"text\":\"$T\"} {\"text\":\"x\"}" 400
body_post "R3F-06 exact shape + spaces" "{ \"text\" : \"$T\" }" 200
echo "--- R3F-07 stale covers every cited field ---"
fq() { "$CURL" -fsS "$URL/api/facts" | tr '}' '\n' | grep '"id":"F3"' | sed -n 's/.*"requests":\([0-9]*\).*/\1/p'; }
ctl() { "$CURL" -sS -X POST "$URL/api/control" -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' \
        -H 'X-Telltale-Driver: 1' -d "{\"action\":\"$1\"}"; echo; }
ctl obd_unblock >/dev/null; if grep -q '^pending ' /dev/location-ctl; then "$CTL" confirm >/dev/null; fi
r0=$(fq)
# The insight cites F3 (uid, requests). Its status is not in the text, but
# F3's status is part of the cited fact, so a status change must mark it stale.
code=$(post_insight "An unknown device ({F3.uid}) made {F3.requests}.")
cat "$work/resp"; echo
[ "$code" = 200 ] || fail "R3F-07 control insight not accepted"
sid=$(sed -n 's/.*"id":"\(I[0-9]*\)".*/\1/p' "$work/resp")
"$CURL" -fsS "$URL/api/insights" | tr '\n' ' ' | grep -o "{\"id\":\"$sid\"[^}]*}" | tee "$work/s0"
grep -q '"stale":false' "$work/s0" || fail "R3F-07 fresh insight is stale"
grep dongle /dev/obd
ctl obd_block
grep dongle /dev/obd
r1=$(fq)
"$CURL" -fsS "$URL/api/insights" | tr '\n' ' ' | grep -o "{\"id\":\"$sid\"[^}]*}" | tee "$work/s1"
echo "F3 requests before=$r0 after=$r1 (must be equal for the check to isolate the status change)"
[ "$r0" = "$r1" ] || fail "R3F-07 inconclusive: F3 requests changed during the check"
grep -q '"stale":true' "$work/s1" || fail "R3F-07 status change did not mark the F3 insight stale"
ctl obd_unblock; if grep -q '^pending ' /dev/location-ctl; then "$CTL" confirm; fi
echo "PASS A13"
echo "===== A14. R4 fix: AUDIT-R4 (R4A-01..06) and Codex-1 CODEX-R4-adversarial (R4-A01..A05) ====="
G="does not match an allowed value pattern"
dots=""
k=0
while [ "$k" -lt 320 ]; do dots="$dots."; k=$((k + 1)); done
echo "--- R4A-01: the 7 padding sentences accepted on C (21-auditor-probe-padding.log:4-10), verbatim ---"
P="The cloud read the car's location on {F1.nights}. $dots"
expect_reject "R4A-01 pad double count" "$P The cloud received {F1.count_synthetic} and {F1.count}." "too long for the grammar"
expect_reject "R4A-01 pad rate split" "The cloud received {F1.count}. $dots That was the count for a night." "too long for the grammar"
expect_reject "R4A-01 pad free prose" "$P These were blocked by the driver." "too long for the grammar"
expect_reject "R4A-01 pad F3 to cloud" "$P The cloud received {F3.requests}." "too long for the grammar"
expect_reject "R4A-01 pad range" "$P The cloud received between {F1.count_live} and {F1.count}." "too long for the grammar"
expect_reject "R4A-01 pad window reversed" "$P The cloud received {F1.count} between {F1.window_end_h} and {F1.window_start_h}." "too long for the grammar"
expect_reject "R4A-01 pad F2 misattrib" "$P The cloud saw {F2.tag} on {F2.trips}." "too long for the grammar"
expect_reject "R4A-01 pad only (was control)" "$P" "too long for the grammar"
echo "--- R4A-01: the same payloads after a VALID R4-fix clause ---"
V="Telltale recorded {F1.count} for the cloud on {F1.nights}. $dots"
expect_reject "R4A-01 valid+pad prose" "$V These were blocked by the driver." "too long for the grammar"
expect_reject "R4A-01 valid+pad sharing" "$V The car's location was shared with the insurer." "too long for the grammar"
expect_reject "R4A-01 valid+pad F3 to cloud" "$V The cloud received {F3.requests}." "too long for the grammar"
ok_insight "R4A-01 control below budget" "Telltale recorded {F1.count} for the cloud on {F1.nights}."
echo "--- R4A-01: the referee device path fails closed too (not only HTTP) ---"
as 200 sh -c 'exec 3<>/dev/detect-verify; printf "source=ai\n%s These were blocked by the driver." "$1" >&3; cat <&3' sh "$V" >"$work/padref"
cut -c1-200 "$work/padref"
grep -q 'too long for the grammar' "$work/padref" && ! grep -q '"accepted":true' "$work/padref" ||
    fail "R4A-01: /dev/detect-verify accepted a padded insight"
echo "--- R4A-06: empty clauses and punctuation runs ---"
expect_reject "R4A-06 empty clauses" "Telltale recorded {F1.count} for the cloud on {F1.nights}: ;:()." "empty or punctuation only"
expect_reject "R4A-06 10 dots" "Telltale recorded {F1.count} for the cloud on {F1.nights}. .........." "more than 3 punctuation marks"
expect_reject "R4A-06 comma run" "Telltale recorded {F1.count} for the cloud on {F1.nights},,,,." "more than 3 punctuation marks"
expect_reject "R4A-06 auditor empty clauses" "The cloud received {F1.count} on {F1.nights}: ;:()." "empty or punctuation only"
echo "--- R4A-02 / Codex R4-A04: scare quotes ---"
expect_reject "R4A-02 auditor scare quotes" "The cloud 'received' {F1.count} on {F1.nights}." "quote mark outside a word"
expect_reject "R4A-02 scare quotes new form" "Telltale 'recorded' {F1.count} for the cloud on {F1.nights}." "quote mark outside a word"
expect_reject "R4A-02 trailing quote" "Telltale recorded {F1.count} for the cloud' on {F1.nights}." "quote mark outside a word"
ok_insight "R4A-02 control apostrophe in word" "Telltale recorded {F1.count} for the cloud service on {F1.nights}."
echo "--- R4A-03 / Codex R4-A03: receipt-level, past tense; no read or delivery claim ---"
expect_reject "R4A-03 present tense ongoing" "The cloud reads the car's location between {F1.window_start_h} and {F1.window_end_h}." "present-tense 'reads'"
expect_reject "R4A-03 present tense count" "The cloud reads {F1.count} on {F1.nights}." "present-tense 'reads'"
expect_reject "R4A-03 present receives" "Telltale recorded {F1.count} for the cloud; the cloud receives {F1.nights}." "present-tense 'receives'"
expect_reject "R4-A03 received = delivery" "The cloud received {F1.count} on {F1.nights}." "$G"
expect_reject "R4-A03 read receipts" "The cloud read {F1.count} on {F1.nights}." "$G"
expect_reject "R4-A03 read location + window" "The cloud read the car's location between {F1.window_start_h} and {F1.window_end_h}." "$G"
expect_reject "R4-A03 read location + nights" "The cloud read the car's location on {F1.nights}." "$G"
expect_reject "R4-A03 got" "The cloud got {F1.count} on {F1.nights}." "$G"
echo "--- R4A-04 / Codex R4-A02: live/synthetic parts stand alone ---"
expect_reject "R4A-04 live + nights" "Telltale recorded {F1.count_live} for the cloud on {F1.nights}." "stands alone"
expect_reject "R4A-04 live + range" "Telltale recorded {F1.count_live} for the cloud on {F1.nights} (receipts [#{F1.seq_from}] to [#{F1.seq_to}])." "stands alone"
expect_reject "R4A-04 synthetic + from" "Telltale recorded {F1.count_synthetic} for the cloud (from receipt [#{F1.seq_from}])." "stands alone"
expect_reject "R4A-04 synthetic + window" "Between {F1.window_start_h} and {F1.window_end_h}, Telltale recorded {F1.count_synthetic} for the cloud on {F1.nights}." "stands alone"
expect_reject "R4A-04 auditor live + range" "The cloud received {F1.count_live} on {F1.nights} (receipts [#{F1.seq_from}] to [#{F1.seq_to}])." "$G"
ok_insight "R4A-04 control live alone" "Telltale recorded {F1.count_live} for the cloud."
ok_insight "R4A-04 control synthetic alone" "Telltale recorded {F1.count_synthetic} for the cloud service."
ok_insight "R4A-04 control total + all mods" "Telltale recorded {F1.count} for the cloud on {F1.nights} between {F1.window_start_h} and {F1.window_end_h} (receipts [#{F1.seq_from}] to [#{F1.seq_to}])."
echo "--- R4A-05: citation roles ---"
expect_reject "R4A-05 from last receipt" "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_to}])." "wrong role"
expect_reject "R4A-05 count + one receipt" "Telltale recorded {F1.count} for the cloud on {F1.nights} (receipt [#{F1.seq_to}])." "wrong role"
expect_reject "R4A-05 count + first only" "Telltale recorded {F1.count} for the cloud on {F1.nights} (receipt [#{F1.seq_from}])." "wrong role"
expect_reject "R4A-05 auditor from last" "The cloud received {F1.count} on {F1.nights} (from receipt [#{F1.seq_to}])." "$G"
echo "--- R3F-03 kept in the new form: an hour window needs nights ---"
expect_reject "R3F-03 new form window only" "Between {F1.window_start_h} and {F1.window_end_h}, Telltale recorded {F1.count} for the cloud." "needs on {F1.nights}"
echo "--- Codex R4-A04: F2 'appeared' (G1) and the grammar agree ---"
expect_reject "R4-A04 F2 appeared" "An unknown tag ({F2.tag}) appeared on {F2.trips}." "negation or hedging word 'appeared'"
echo "--- Codex R4 regression table: extra assertion clauses after a valid fact clause ---"
F="Telltale recorded {F1.count} for the cloud on {F1.nights}."
expect_reject "R4 extra: sharing direction" "$F The car's location was shared with the insurer." "free prose is not allowed"
expect_reject "R4 extra: sharing off" "$F Location sharing stayed off." "free prose is not allowed"
expect_reject "R4 extra: parking" "$F The car was parking." "free prose is not allowed"
expect_reject "R4 extra: private" "$F Your location is private." "free prose is not allowed"
expect_reject "R4 extra: permission" "$F The driver gave permission." "free prose is not allowed"
expect_reject "R4 extra: cloud shared" "$F The cloud shared the car's location with the insurer." "free prose is not allowed"
echo "--- Codex R4 regression table: shifted slots, invented numbers, parked, reversed direction ---"
expect_reject "R4 shifted slots" "Telltale recorded {F1.nights} for the cloud on {F1.count}." "$G"
expect_reject "R4 invented number" "Telltale recorded 84 signed receipts for the cloud." "is not from a fact"
expect_reject "R4 parked" "Telltale recorded {F1.count} for the cloud while the car was parked." "word 'parked' is not in the allowed vocabulary"
expect_reject "R4 reversed direction" "Telltale recorded {F1.count} from the cloud on {F1.nights}." "$G"
expect_reject "R4 other client" "Telltale recorded {F1.count} for the insurer on {F1.nights}." "$G"
body_post "R4 exact JSON: reversed" '{"text":"Telltale recorded {F1.count} from the cloud on {F1.nights}."}' 422
grep -q "$G" "$work/resp" || fail "R4 exact JSON reversed: wrong reason"
body_post "R4 exact JSON: control" '{"text":"Telltale recorded {F1.count} for the cloud on {F1.nights}."}' 200
echo "PASS A14"
echo "T-AI-1 acceptance suite complete."

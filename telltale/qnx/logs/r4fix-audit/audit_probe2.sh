#!/bin/sh
# R4 auditor probe 2: G_MAX token-cap padding (corrected: '. ' then 320 dots, so V1 close is satisfied).
set -u
CURL=/system/bin/curl; URL=http://127.0.0.1:9090
work=$(mktemp -d /tmp/r4audit.XXXXXX); trap 'rm -rf "$work"' EXIT
echo "facts: $($CURL -fsS $URL/api/facts | cut -c1-900)"
probe() { printf '{"text":"%s"}' "$2" >"$work/req"; code=$("$CURL" -sS -o "$work/resp" -w '%{http_code}' -X POST "$URL/api/insights" -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' --data-binary "@$work/req"); v=REJECTED; [ "$code" = 200 ] && v=ACCEPTED; printf '%-8s %-24s len=%s HTTP %s %s\n' "$v" "$1" "$(wc -c <"$work/req" | tr -d ' ')" "$code" "$(sed 's/\.\.\.\.\.*/<320 dots>/' "$work/resp" | cut -c1-460)"; }
P='The cloud read the car'"'"'s location on {F1.nights}. ................................................................................................................................................................................................................................................................................................................................'
probe "pad only (control)"    "$P"
probe "pad 10 dots double"    "The cloud read the car's location on {F1.nights}. .......... The cloud received {F1.count_synthetic} and {F1.count}."
probe "pad double count"      "$P The cloud received {F1.count_synthetic} and {F1.count}."
probe "pad rate split"        "The cloud received {F1.count}. ................................................................................................................................................................................................................................................................................................................................ That was the count for a night."
probe "pad free prose"        "$P These were blocked by the driver."
probe "pad F3 to cloud"       "$P The cloud received {F3.requests}."
probe "pad range"             "$P The cloud received between {F1.count_live} and {F1.count}."
probe "pad window reversed"   "$P The cloud received {F1.count} between {F1.window_end_h} and {F1.window_start_h}."
probe "pad F2 misattrib"      "$P The cloud saw {F2.tag} on {F2.trips}."
echo "probe2 done"

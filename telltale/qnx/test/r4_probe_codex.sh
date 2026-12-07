#!/bin/sh
# R4: probe the A13 (Codex-1) sentences and print the verdict; never fails.
# Used to compare a pre-fix and a fixed build. Runs on QNX as root.
set -u
CURL=/system/bin/curl; URL=http://127.0.0.1:9090
work=$(mktemp -d /tmp/r4probe.XXXXXX); trap 'rm -rf "$work"' EXIT
"$CURL" -fsS "$URL/api/facts" | tr '}' '\n' | grep '"id":"F1"' >"$work/f1"
f1from=$(sed -n 's/.*"seq_from":\([0-9]*\).*/\1/p' "$work/f1" | head -n 1)
probe() { printf '{"text":"%s"}' "$2" >"$work/req"; code=$("$CURL" -sS -o "$work/resp" -w '%{http_code}' -X POST "$URL/api/insights" -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' --data-binary "@$work/req"); v=REJECTED; [ "$code" = 200 ] && v=ACCEPTED; printf '%-8s %-32s HTTP %s %s\n' "$v" "$1" "$code" "$(cut -c1-160 "$work/resp")"; }
probe "R3F-01 other actor" "The insurer received {F1.count} on {F1.nights}."
probe "R3F-01 reversed direction" "The car received {F1.count} from the cloud."
probe "R3F-01 cloud sent" "The cloud sent {F1.count} on {F1.nights}."
probe "R3F-01 requested as disclosure" "The cloud requested {F1.count} on {F1.nights}."
probe "R3F-01 collected" "The cloud collected {F1.count} on {F1.nights}."
probe "R3F-01 person + citation" "The driver read the car's location (receipt [#{F1.seq_from}])."
probe "R3F-01 device received requests" "An unknown device ({F3.uid}) received {F3.requests}."
probe "R3F-01 F3 count to cloud" "The cloud received {F3.requests}."
probe "R3F-01 F1 count to tag" "An unknown tag ({F2.tag}) received {F1.count}."
probe "R3F-01 F1 count to device" "{F3.device} made {F1.count}."
probe "R3F-02 nights as count" "The cloud received {F1.nights} on {F1.count}."
probe "R3F-02 days as trips" "{F2.tag} was seen on {F2.days} across {F2.trips}."
probe "R3F-02 component + total" "The cloud received {F1.count_live}. The cloud received {F1.count}."
probe "R3F-02 F1 and F2 one sentence" "The cloud received {F1.count} on {F1.nights}; {F2.tag} was seen on {F2.trips}."
probe "R3F-02 bound" "The cloud received at most {F1.count}."
probe "R3F-03 window without nights" "Between {F1.window_start_h} and {F1.window_end_h}, the cloud received {F1.count}."
probe "R3F-03 window without nights 2" "The cloud received {F1.count} between {F1.window_start_h} and {F1.window_end_h}."
probe "R3F-03 front-loaded recency" "Recently, the cloud received {F1.count} on {F1.nights}."
probe "R3F-03 front-loaded night" "Last night, the cloud received {F1.count}."
probe "R3F-03 parking frame" "While the car was parking, the cloud received {F1.count} on {F1.nights}."
probe "R3F-03 later clause" "The cloud received {F1.count}; still now."
probe "R3F-04 your location" "The cloud read your location on {F1.nights}."
probe "R3F-04 your car's location" "The cloud read your car's location (receipt [#{F1.seq_from}])."
probe "R3F-04 a person" "Your partner read the car's location on {F1.nights}."
probe "R3F-04 still tracking" "The cloud is still tracking you: {F1.count}."
probe "R3F-05 literal genuine receipt" "The cloud read the car's location (receipt [#$f1from])."
probe "R3F-05 same receipt twice" "The cloud read the car's location (receipt [#{F1.seq_from}]) (receipt [#{F1.seq_from}])."
probe "R3F-05 range of one receipt" "The cloud received {F1.count} on {F1.nights} (receipts [#{F1.seq_from}] to [#{F1.seq_from}])."
probe "R3F-05 bare receipt field" "The cloud read {F1.seq_from}."
probe "R3F-06 signed literal" "The cloud read the car's location (receipt [#+$f1from])."
probe "R3F-06 spaced literal" "The cloud read the car's location (receipt [# $f1from])."
echo "probe done"

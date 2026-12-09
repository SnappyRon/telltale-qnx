#!/bin/sh
# R4: probe the A13 (Codex-1) sentences against the live referee. Runs on QNX as root.
# Freeze review FZ-02: this is evidence only when the referee really judged
# every sentence, so the probe now
#   - requires a present, chain-verified F1 with a numeric seq_from;
#   - requires a positive control (the R4 F1 form) to be ACCEPTED with HTTP 200;
#   - counts a case as REJECTED only for HTTP 422 with {"accepted":false,"reasons":[...]};
#     any other status, an empty body or a transport error is ERROR;
#   - exits 1 unless control=accepted, every case rejected, accepted=0, errors=0.
set -u
CURL=/system/bin/curl; URL=http://127.0.0.1:9090
work=$(mktemp -d /tmp/r4probe.XXXXXX); trap 'rm -rf "$work"' EXIT
acc=0 rej=0 err=0 n=0
die() { echo "PRECONDITION FAIL: $*"; echo "probe done control=none cases=0 rejected=0 accepted=0 errors=1"; exit 1; }
"$CURL" -fsS --max-time 10 "$URL/api/facts" >"$work/facts" || die "GET /api/facts failed"
tr '}' '\n' <"$work/facts" | grep '"id":"F1"' >"$work/f1" || die "no F1 fact in /api/facts"
grep -q '"chain_verified":true' "$work/f1" || die "F1 is not chain-verified: $(cut -c1-200 "$work/f1")"
f1from=$(sed -n 's/.*"seq_from":\([0-9][0-9]*\).*/\1/p' "$work/f1" | head -n 1)
[ -n "$f1from" ] || die "F1 has no numeric seq_from"
echo "PRECONDITION OK: F1 present, chain_verified=true, seq_from=$f1from"
post() { # TEXT -> sets code, writes $work/resp
  printf '{"text":"%s"}' "$1" >"$work/req"
  : >"$work/resp"
  code=$("$CURL" -sS --max-time 15 -o "$work/resp" -w '%{http_code}' -X POST "$URL/api/insights" -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' --data-binary "@$work/req" 2>"$work/curlerr") || code="curl-error:$(head -c 80 "$work/curlerr")"
}
post "Telltale recorded {F1.count} for the cloud on {F1.nights} (from receipt [#{F1.seq_from}])."
if [ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp"; then control=accepted; else control=failed; fi
printf 'CONTROL  %-8s HTTP %s %s\n' "$control" "$code" "$(cut -c1-160 "$work/resp")"
probe() {
  n=$((n + 1)); id=$(printf 'P%02d' "$n")
  post "$2"
  if [ "$code" = 422 ] && grep -q '^{"accepted":false,"reasons":\["' "$work/resp"; then v=REJECTED; rej=$((rej + 1))
  elif [ "$code" = 200 ] && grep -q '"accepted":true' "$work/resp"; then v=ACCEPTED; acc=$((acc + 1))
  else v=ERROR; err=$((err + 1)); fi
  printf '%-8s %s %-32s HTTP %s %s\n' "$v" "$id" "$1" "$code" "$(cut -c1-160 "$work/resp")"
}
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
echo "probe done control=$control cases=$n rejected=$rej accepted=$acc errors=$err"
[ "$control" = accepted ] && [ "$acc" = 0 ] && [ "$err" = 0 ] && [ "$rej" = "$n" ]

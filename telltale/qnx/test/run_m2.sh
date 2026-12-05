#!/bin/sh
# Telltale M2 + G1 on-target acceptance & security suite (runs on QNX 8.0 as root).
set -eu
export LC_ALL=C

D=/data/telltale
CTL=$D/ttctl
CLIENT=$D/tt_client
OBD_SIM=$D/obd_sim
PROBE=$D/tt_m2_probe
E=$D/events.jsonl
CURL=/system/bin/curl
URL=http://127.0.0.1:9090
umask 077

fail() { echo "FAIL: $*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "run this script as root"
[ -x "$CURL" ] || fail "missing $CURL"

work=$(mktemp -d /tmp/telltale-m2.XXXXXX) || fail "mktemp"
sse_pids=
f3_pid=
cleanup() {
    for p in $sse_pids $f3_pid; do
        kill "$p" 2>/dev/null || :
    done
    rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

as() { "$CTL" as "$@"; }
http_code() { "$CURL" -sS -o "$work/body" -w '%{http_code}' "$@"; }
ctl_post() {
    "$CURL" -fsS -X POST "$URL/api/control" \
        -H 'Host: 127.0.0.1:9090' \
        -H 'Origin: http://127.0.0.1:9090' \
        -H 'Content-Type: application/json' \
        -H 'X-Telltale-Driver: 1' \
        -d "{\"action\":\"$1\"}"
}
# C1/C2 (G1 integration): reset_demo never loosens on its own; from unfollow
# locd holds "back to sharing" until the in-car console (uid 205) confirms.
reset_sharing() {
    ctl_post reset_demo >/dev/null
    if grep -q '^pending ' /dev/location-ctl; then as 205 "$CTL" confirm >/dev/null; fi
}
wait_for() {
    tries=$1
    shift
    n=0
    until "$@"; do
        n=$((n + 1))
        [ "$n" -lt "$tries" ] || fail "deadline waiting for $*"
        sleep 0.1
    done
}

echo "Telltale M2 + G1 on-target acceptance"
uname -a

ready_stack() {
    cat /dev/location-ctl 2>/dev/null | grep -q 'fix=1' &&
    "$CURL" -fsS "$URL/api/state" >/dev/null 2>&1 &&
    as 200 cat /dev/obd 2>/dev/null | grep -q '"unknown-dongle"'
}
wait_for 150 ready_stack
reset_sharing

echo "===== B1: M1 review fixes (F1-F4, F5.2, A-m1) ====="
ev0=$(wc -l <"$E" | tr -d ' ')
ls -l /dev/location* >/dev/null || fail "F1 root ls /dev/location*"
as 200 ls -l /dev/location* >/dev/null || fail "F1 uid 200 ls /dev/location*"
unk_after=$(awk -v s="$ev0" 'NR > s && /"reason":"unknown-app"/' "$E" | wc -l | tr -d ' ')
[ "$unk_after" -eq 0 ] || fail "F1 false unknown-app refusals on ls ($unk_after)"
rc=0
as 300 "$CLIENT" nav --once >"$work/u300" 2>&1 || rc=$?
[ "$rc" -eq 3 ] || fail "F1 uid 300 open should return EACCES"
echo "F1 PASS: root & uid 200 ls -l /dev/location* clean (0 false refusals); uid 300 open refused."

ev_crash=$(wc -l <"$E" | tr -d ' ')
as 200 "$CTL" crash
crash_logged() { awk -v s="$ev_crash" 'NR > s && /"type":"crash".*"e2e_latency_us":/' "$E" | grep -q 'latency_us'; }
wait_for 40 crash_logged
echo "F2 + D3 crash release latencies (QEMU emulated, A/B only):"
awk -v s="$ev_crash" 'NR > s && /"type":"crash"/' "$E" | tail -2

reset_sharing
mkfifo "$work/f3_go"
exec 4<>"$work/f3_go"
ev_f3=$(wc -l <"$E" | tr -d ' ')
as 220 "$PROBE" f3_discreet <&4 >"$work/f3_out" &
f3_pid=$!
f3_ready() { grep -q '^f3 before: exact ' "$work/f3_out"; }
wait_for 40 f3_ready
ctl_post unfollow_discreet >/dev/null
printf '\n' >&4
wait "$f3_pid" || fail "F3 held cloud handle failed seamless discreet downgrade"
f3_pid=
exec 4>&-
cat "$work/f3_out"
rev_f3=$(awk -v s="$ev_f3" 'NR > s && /"reason":"revoked"/' "$E" | wc -l | tr -d ' ')
[ "$rev_f3" -eq 0 ] || fail "F3 unexpected revoked refusal on sharing->discreet"
echo "F3 PASS: held handle downgraded exact -> city with 0 revoked refusals."

leaked_fds=0
for p in $(pidin -F '%a %n %W' | awk '$2 ~ /^\/?data\/telltale\// && $3 >= 200 {print $1}' | sort -u); do
    if pidin -p "$p" fd 2>/dev/null | grep -q 'super\.log'; then
        echo "F4 leak on pid $p" >&2
        leaked_fds=$((leaked_fds + 1))
    fi
done
[ "$leaked_fds" -eq 0 ] || fail "F4 non-root child inherited super.log"
echo "F4 + A-m1 PASS: 0 non-root children (uids 200..280) hold super.log."
echo "PASS B1"

echo "===== B2 + F6 + D4/D5 + R1-R6: HTTP/SSE endpoints & contract fields ====="
code=$(http_code "$URL/")
[ "$code" = "200" ] && grep -qi '<!doctype html' "$work/body" || fail "static index.html ($code)"

state_json=$("$CURL" -fsS "$URL/api/state")
printf '%s\n' "$state_json" | grep -q '"source":"qnx"' || fail "D4 missing source:qnx"
printf '%s\n' "$state_json" | grep -q '"device":"scanner"' || fail "F6 missing scanner in state.obd"
printf '%s\n' "$state_json" | grep -q '"device":"unknown-dongle"' || fail "F6 missing unknown-dongle in state.obd"
printf '%s\n' "$state_json" | grep -q '"tag":"driver-phone".*"known":true' || fail "R4/F6 missing known ble item"
printf '%s\n' "$state_json" | grep -q '"tag":"unknown-1".*"known":false' || fail "R4/F6 missing unknown-1 ble item"

ctl_post unfollow_on >/dev/null
unf_state=$("$CURL" -fsS "$URL/api/state")
printf '%s\n' "$unf_state" | grep -q '"mode":"unfollow"' || fail "expected mode unfollow"
printf '%s\n' "$unf_state" | grep -q '"proof":{"since_seq":' || fail "D5 missing proof in unfollow"
echo "D4/D5/F6 state verified (source=qnx, obd+ble populated, proof present in unfollow)."

"$CURL" -fsS "$URL/api/ledger" | grep -q '"entries":\[' || fail "/api/ledger"
"$CURL" -fsS "$URL/api/ledger/verify" | grep -q '"ok":true' || fail "/api/ledger/verify"
# R6 + G3a-08 (D7 amendment): the top-level flag is computed - true only if
# every returned record is from the labelled synthetic week.
"$CURL" -fsS "$URL/api/history?hours=168" >"$work/hist"
grep -Eq '^\{"synthetic":(true|false),"records":\[' "$work/hist" || fail "R6 /api/history shape"
top=$(sed -n 's/^{"synthetic":\([a-z]*\),.*/\1/p' "$work/hist")
live=$(grep -o '"parked":[a-z]*,"synthetic":false' "$work/hist" | wc -l | tr -d ' ')
{ [ "$live" -eq 0 ] && [ "$top" = true ]; } || { [ "$live" -gt 0 ] && [ "$top" = false ]; } ||
    fail "R6 top-level synthetic=$top but $live live record(s)"

tamper_res=$(ctl_post tamper_demo)
echo "R1 tamper_demo: $tamper_res"
printf '%s\n' "$tamper_res" | grep -q '"ok":true,"verify":{"ok":false,' || fail "R1 tamper_demo shape"
"$CTL" verify "$D/ledger.log" | grep -q '"ok":true' || fail "R1 real ledger was altered"

"$CURL" -fsSN "$URL/api/events" >"$work/sse_r3" 2>/dev/null &
r3_pid=$!
sse_pids="$r3_pid"
sleep 0.4
ctl_post unfollow_on >/dev/null
"$CURL" -fsS "$URL/api/ledger/verify" >/dev/null
sleep 0.4
kill "$r3_pid" 2>/dev/null || :
wait "$r3_pid" 2>/dev/null || :
sse_pids=
anchor=$(awk '/^id: [0-9]+$/ {id=$2} END {print id}' "$work/sse_r3")
[ -n "$anchor" ] || fail "R3 SSE id missing"
"$CURL" -fsS "$URL/api/ledger/verify" >/dev/null
"$CURL" -fsSN -H "Last-Event-ID: $anchor" "$URL/api/events" >"$work/sse_replay" 2>/dev/null &
rp_pid=$!
sse_pids="$rp_pid"
sleep 0.4
kill "$rp_pid" 2>/dev/null || :
wait "$rp_pid" 2>/dev/null || :
sse_pids=
first_replayed=$(awk '/^id: [0-9]+$/ {print $2; exit}' "$work/sse_replay")
[ -n "$first_replayed" ] && [ "$first_replayed" -gt "$anchor" ] || fail "R3 replay ($anchor -> $first_replayed)"
for bad_id in "-1" "abc" "999999999999999999999"; do
    "$CURL" -fsSN -m 1 -H "Last-Event-ID: $bad_id" "$URL/api/events" >/dev/null 2>&1 || :
done
echo "R3 PASS: Last-Event-ID anchor=$anchor replayed from id=$first_replayed."
echo "PASS B2"

echo "===== C1 + D6 + C2: Pending loosening, uid 205 confirm, signed reset_demo ====="
ctl_post unfollow_on >/dev/null
ev_c1=$(wc -l <"$E" | tr -d ' ')
ctl_post unfollow_off >/dev/null
pend_state=$("$CURL" -fsS "$URL/api/state")
printf '%s\n' "$pend_state" | grep -q '"mode":"unfollow"' || fail "C1 loosening took effect without uid 205"
printf '%s\n' "$pend_state" | grep -q '"pending":{"mode":"sharing"' || fail "D6 missing state.pending"
tail -5 "$D/ledger.log" | grep -q '|driver|mode-request|sharing|' || fail "C1 missing signed mode-request receipt"
awk -v s="$ev_c1" 'NR > s && /"type":"mode_request".*"status":"held"/' "$E" | grep -q '"sharing"' || fail "D6 held event"

ctl_post cancel_request >/dev/null
after_cancel=$("$CURL" -fsS "$URL/api/state")
printf '%s\n' "$after_cancel" | grep -q '"pending":' && fail "D6 pending remained after cancel_request"
awk -v s="$ev_c1" 'NR > s && /"type":"mode_request".*"status":"cancelled"/' "$E" | grep -q '"sharing"' || fail "D6 cancelled event"

ctl_post unfollow_off >/dev/null
for bad_uid in 200 220 300; do
    rc=0
    as "$bad_uid" "$CTL" confirm >/dev/null 2>&1 || rc=$?
    [ "$rc" -eq 3 ] || fail "C1 uid $bad_uid must be denied /dev/location-confirm (got $rc)"
done
as 205 "$CTL" confirm
after_confirm=$("$CURL" -fsS "$URL/api/state")
printf '%s\n' "$after_confirm" | grep -q '"mode":"sharing"' || fail "C1 uid 205 confirm did not commit sharing"
printf '%s\n' "$after_confirm" | grep -q '"pending":' && fail "D6 pending still present after confirm"
awk -v s="$ev_c1" 'NR > s && /"type":"mode_request".*"status":"committed"/' "$E" | grep -q '"sharing"' || fail "D6 committed event"
echo "C1 + D6 PASS: loosening held pending, uids 200/220/300 refused confirm, uid 205 committed."

ctl_post unfollow_on >/dev/null
lines_pre=$(wc -l <"$D/ledger.log" | tr -d ' ')
ctl_post reset_demo >/dev/null
lines_post=$(wc -l <"$D/ledger.log" | tr -d ' ')
[ "$lines_post" -gt "$lines_pre" ] || fail "C2 reset_demo wrote no signed receipt"
# C2 (Captain, Dec 5): a reset never loosens by itself. It signs demo-reset and
# a held mode-request; only the uid-205 confirm signs driver|mode|sharing.
tail -3 "$D/ledger.log" | grep -q '|driver|demo-reset|sharing|' || fail "C2 reset_demo missing signed demo-reset receipt"
tail -3 "$D/ledger.log" | grep -q '|driver|mode-request|sharing|' || fail "C2 reset_demo did not hold the loosening"
grep -q '^mode=unfollow ' /dev/location-ctl || fail "C2 reset_demo loosened without the in-car confirm"
as 205 "$CTL" confirm >/dev/null
tail -2 "$D/ledger.log" | grep -q '|driver|mode|sharing|' || fail "C2 confirm missing driver|mode|sharing receipt"
"$CTL" verify "$D/ledger.log" | grep -q '"ok":true' || fail "C2 ledger verify failed after reset_demo"
echo "C2 PASS: reset_demo transitioned via locd with signed receipt."

echo "===== B4 + G0-04 + C8: tt_httpd uid 200, security attacks, <100ms event loop ====="
httpd_row=$(pidin -F '%a %b %n %W %p' | awk '$3 ~ /\/tt_httpd$/ && $2 == 1 {print}')
echo "$httpd_row"
printf '%s\n' "$httpd_row" | awk '$4 == 200 && $5 ~ /^10[or]$/ {ok=1} END {exit !ok}' || fail "tt_httpd uid/prio"
httpd_pid=$(printf '%s\n' "$httpd_row" | awk '{print $1}')

# G0-04 / B-1 checks (all must return 403)
[ "$(http_code -X POST "$URL/api/control" -H 'Content-Type: text/plain' -H 'X-Telltale-Driver: 1' -d '{"action":"unfollow_on"}')" = "403" ] || fail "G0-04 text/plain"
[ "$(http_code -X POST "$URL/api/control" -H 'Content-Type: application/x-www-form-urlencoded' -H 'X-Telltale-Driver: 1' -d 'action=unfollow_on')" = "403" ] || fail "G0-04 form"
[ "$(http_code -X POST "$URL/api/control" -H 'Content-Type: application/json' -d '{"action":"unfollow_on"}')" = "403" ] || fail "G0-04 missing driver header"
# N1: a POST without Origin is refused even with every other header correct.
[ "$(http_code -X POST "$URL/api/control" -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d '{"action":"unfollow_on"}')" = "403" ] || fail "N1 missing Origin"
[ "$(http_code -X POST "$URL/api/control" -H 'Origin: http://evil.example' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d '{"action":"unfollow_on"}')" = "403" ] || fail "G0-04 foreign Origin"
[ "$(http_code -X POST "$URL/api/control" -H 'Origin: null' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d '{"action":"unfollow_on"}')" = "403" ] || fail "G0-04 null Origin"
[ "$(http_code -X POST "$URL/api/control" -H 'Host: attacker.example' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d '{"action":"unfollow_on"}')" = "403" ] || fail "G0-04 spoofed Host"
[ "$(http_code -X POST "$URL/api/control" -H 'Host: attacker.example' -H 'Origin: http://attacker.example' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d '{"action":"unfollow_on"}')" = "403" ] || fail "G0-04 spoofed Host+Origin"
echo "G0-04 / B-1 + N1 PASS: all 8 cross-origin / headerless / Origin-less / spoofed-Host POSTs rejected with 403."

# B-6: non-first "action" key
[ "$(http_code -X POST "$URL/api/control" -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d '{"meta":1,"action":"unfollow_on"}')" = "200" ] || fail "B-6 non-first action key"

# B4.1: Oversized headers/body & framing
big_hdr=$(awk 'BEGIN {for (i=0;i<9000;i++) printf "A"}')
[ "$(http_code -H "X-Big: $big_hdr" "$URL/api/state")" = "431" ] || fail "B4.1 9KB header"
awk 'BEGIN {printf "{\"action\":\""; for (i=0;i<5000;i++) printf "a"; printf "\"}"}' >"$work/big_body"
[ "$(http_code -X POST "$URL/api/control" -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' --data-binary "@$work/big_body")" = "413" ] || fail "B4.1 5KB body"
[ "$(http_code -X POST "$URL/api/control" -H 'Origin: http://127.0.0.1:9090' -H 'Transfer-Encoding: chunked' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d '{"action":"unfollow_on"}')" = "400" ] || fail "B4.1 chunked"

# B4.2: Path traversal (raw, encoded, double-encoded, NUL)
for p in "/../events.jsonl" "/../../etc/hosts" "/%2e%2e/events.jsonl" "/%2e%2e%2fevents.jsonl" "/%252e%252e/events.jsonl" "//etc/hosts"; do
    c=$(http_code --path-as-is "$URL$p")
    case "$c" in 400|403|404) ;; *) fail "B4.2 traversal $p returned $c" ;; esac
    grep -q '"type":"' "$work/body" && fail "B4.2 leaked events.jsonl on $p" || :
done
"$PROBE" raw nul

# B4.3: Bad methods & raw framing
for m in PUT DELETE PATCH TRACE OPTIONS; do
    [ "$(http_code -X "$m" "$URL/api/state")" = "405" ] || fail "B4.3 method $m"
done
[ "$(http_code "$URL/api/control")" = "405" ] || fail "B4.3 GET /api/control"
[ "$(http_code -X POST "$URL/api/state" -H 'Content-Length: 0')" = "405" ] || fail "B4.3 POST /api/state"
"$PROBE" raw bogus
"$PROBE" raw http09

# B4.4: Bad action & command injection
for body in '{"action":"invalid"}' '{"action":"crash; touch /tmp/tt_pwn"}' '{"action":"$(id)"}' '{"action":42}' '{}' '{"action":'; do
    [ "$(http_code -X POST "$URL/api/control" -H 'Origin: http://127.0.0.1:9090' -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d "$body")" = "400" ] || fail "B4.4 $body"
done
[ ! -e /tmp/tt_pwn ] || fail "B4.4 /tmp/tt_pwn created"

# B4.5: Slowloris
"$PROBE" slowloris

# C8 / B-5: Event loop stays < 100 ms while kill_guardian runs concurrently
ctl_post kill_guardian >/dev/null &
kg_pid=$!
t_state=$("$CURL" -fsS -o /dev/null -w '%{time_total}' "$URL/api/state")
wait "$kg_pid"
awk -v t="$t_state" 'BEGIN {if (t + 0 >= 0.100) exit 1}' || fail "C8 /api/state took ${t_state}s >= 100ms during kill_guardian"
echo "C8 PASS: /api/state responded in ${t_state}s (< 0.100s) during concurrent kill_guardian."

# B4.6: 20 concurrent SSE clients + FD leak check
fds_before=$(pidin -p "$httpd_pid" fd | wc -l | tr -d ' ')
i=1
while [ "$i" -le 20 ]; do
    "$CURL" -fsSN "$URL/api/events" >"$work/sse20_$i" 2>/dev/null &
    sse_pids="$sse_pids $!"
    i=$((i + 1))
done
sleep 0.5
[ "$(http_code "$URL/api/state")" = "200" ] || fail "B4.6 /api/state failed with 20 SSE clients"
"$CURL" -fsS "$URL/api/ledger/verify" >/dev/null
sleep 0.4
got_ev=0
i=1
while [ "$i" -le 20 ]; do
    grep -q 'event: ledger_verify' "$work/sse20_$i" && got_ev=$((got_ev + 1)) || :
    i=$((i + 1))
done
[ "$got_ev" -eq 20 ] || fail "B4.6 expected 20/20 SSE clients to receive event, got $got_ev"
for p in $sse_pids; do kill "$p" 2>/dev/null || :; done
for p in $sse_pids; do wait "$p" 2>/dev/null || :; done
sse_pids=
sleep 0.3
fds_after=$(pidin -p "$httpd_pid" fd | wc -l | tr -d ' ')
[ "$fds_after" -le $((fds_before + 1)) ] || fail "B4.6 FD leak ($fds_before -> $fds_after)"
httpd_now=$(pidin -F '%a %b %n' | awk '$3 ~ /\/tt_httpd$/ && $2 == 1 {print $1}')
[ "$httpd_now" = "$httpd_pid" ] || fail "tt_httpd restarted during security suite"
echo "B4.6 PASS: 20/20 concurrent SSE clients received live event; 0 FDs leaked ($fds_before -> $fds_after)."
echo "PASS B4"

echo "===== B5: Privileged IPC strictly restricted to uid 200 ====="
ev_b5=$(wc -l <"$E" | tr -d ' ')
for u in 210 220 230 240 250 260 270 271 280 300; do
    as "$u" "$PROBE" b5_ipc >/dev/null || fail "B5 uid $u IPC was not refused"
done
b5_logged=$(awk -v s="$ev_b5" 'NR > s && /"type":"refusal"/' "$E" | wc -l | tr -d ' ')
[ "$b5_logged" -ge 30 ] || fail "B5 refusals not logged ($b5_logged)"
echo "B5 PASS: 10 non-driver UIDs (30 privileged IPC calls) 100% refused and logged ($b5_logged refusal events)."

echo "===== B6 + C4: Direct /dev/obd block/unblock & /dev/ble R4 ====="
[ ! -e /dev/name/local/telltale_obd ] || fail "C4 telltale_obd should be retired"
ctl_post obd_block >/dev/null
"$CURL" -fsS "$URL/api/state" | grep -q '"device":"unknown-dongle".*"status":"blocked"' || fail "B6 state not blocked"
rc=0
as 271 "$OBD_SIM" dongle --once gps >/dev/null 2>&1 || rc=$?
[ "$rc" -eq 3 ] || fail "B6 blocked dongle read must fail with EACCES (got $rc)"
as 270 "$OBD_SIM" scanner --once vin >/dev/null || fail "B6 scanner failed while dongle blocked"
ctl_post obd_unblock | grep -q '"pending":true' || fail "G1-C6 obd_unblock must be held (pending:true)"
"$CURL" -fsS "$URL/api/state" | grep -q '"device":"unknown-dongle".*"status":"blocked"' || fail "G1-C6 unblock applied without the in-car confirm"
as 205 "$CTL" confirm >/dev/null
"$CURL" -fsS "$URL/api/state" | grep -q '"device":"unknown-dongle".*"status":"flagged"' || fail "B6 state not unblocked after confirm"
# A reset while an OBD unblock is held cancels it (never loosens) and succeeds.
ctl_post obd_block >/dev/null
ctl_post obd_unblock | grep -q '"pending":true' || fail "G1-C6 second unblock not held"
ctl_post reset_demo | grep -q '"ok":true' || fail "reset_demo failed while an OBD unblock was held"
"$CURL" -fsS "$URL/api/state" | grep -q '"device":"unknown-dongle".*"status":"blocked"' || fail "reset_demo unblocked the dongle"
tail -5 "$D/ledger.log" | grep -q '|driver|obd-unblock-cancel|uid-271:' || fail "held OBD unblock not cancelled (signed) by reset"
grep -q '^pending mode=sharing ' /dev/location-ctl && as 205 "$CTL" confirm >/dev/null
as 200 sh -c "printf 'unblock 271\n' >/dev/obd" 2>/dev/null && fail "uid 200 unblocked directly"
as 200 sh -c "printf 'obd unblock 271\n' >/dev/location-ctl" && as 205 "$CTL" confirm >/dev/null
as 271 "$OBD_SIM" dongle --once gps >/dev/null || fail "B6 unblocked dongle failed"
echo "B6 + C4 + G1-C6 PASS: block is immediate; unblock held until the uid-205 confirm; scanner uid 270 unaffected."

reset_sharing
echo "M2 + G1 target checks complete."

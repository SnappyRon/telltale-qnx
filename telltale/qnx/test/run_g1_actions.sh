#!/bin/sh
# AUDIT-G1-M2 actions G1-01 (fixed Host allowlist) and G1-04 (BLE events
# survive events.jsonl rotation). Inside the QNX guest, as root, deployed.
set -eu
export LC_ALL=C
D=/data/telltale
CURL=/system/bin/curl
URL=http://127.0.0.1:9090
E=$D/events.jsonl
fail() { echo "FAIL: $*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "run as root"
code() { "$CURL" -sS -o /dev/null -w '%{http_code}' "$@"; }

echo "Telltale G1 actions on-target checks (G1-01, G1-04)"
echo "allowlist file: $(tr '\n' ' ' <"$D/http_hosts")"
grep 'tt_httpd: allowed Host/Origin' "$D/super.log" | tail -n 4

echo "===== G1-01: fixed Host allowlist on EVERY request ====="
check() { # EXPECTED LABEL curl-args...
    want=$1; label=$2; shift 2
    got=$(code "$@")
    printf '%-58s HTTP %s\n' "$label" "$got"
    [ "$got" = "$want" ] || fail "$label: expected $want"
}
check 200 "GET /api/state, Host 127.0.0.1:9090 (allowed)"          "$URL/api/state"
check 403 "GET /api/state, Host evil.example:9090 (rebinding)"     -H 'Host: evil.example:9090' "$URL/api/state"
check 403 "GET / (static), Host evil.example:9090"                 -H 'Host: evil.example:9090' "$URL/"
check 403 "GET /api/ledger, Host localhost:1 (wrong port)"         -H 'Host: localhost:1' "$URL/api/ledger"
check 403 "GET /api/ledger, Host 127.0.0.2:9090 (not a loopback name)" -H 'Host: 127.0.0.2:9090' "$URL/api/ledger"
check 403 "GET /api/events (SSE), Host evil.example:9090"          -m 3 -H 'Host: evil.example:9090' "$URL/api/events"
check 403 "GET /api/state, no Host header"                         -H 'Host:' "$URL/api/state"
J='Content-Type: application/json'; X='X-Telltale-Driver: 1'
check 403 "POST rebinding: Host = Origin = evil.example:9090" -X POST -H 'Host: evil.example:9090' \
    -H 'Origin: http://evil.example:9090' -H "$J" -H "$X" -d '{"action":"unfollow_on"}' "$URL/api/control"
check 403 "POST Origin http://localhost:9999 (not on the list)" -X POST \
    -H 'Origin: http://localhost:9999' -H "$J" -H "$X" -d '{"action":"unfollow_on"}' "$URL/api/control"
check 200 "POST Origin http://127.0.0.1:9090 (allowed)" -X POST \
    -H 'Origin: http://127.0.0.1:9090' -H "$J" -H "$X" -d '{"action":"unfollow_on"}' "$URL/api/control"
fwd=$(sed -n 1p "$D/http_hosts")
check 200 "POST Host+Origin = forwarded $fwd (allowed)" -X POST -H "Host: $fwd" \
    -H "Origin: http://$fwd" -H "$J" -H "$X" -d '{"action":"unfollow_on"}' "$URL/api/control"
sleep 1
grep -c 'tt_httpd rejected an HTTP request (bad-host)' "$D/super.log" | sed 's/^/bad-host refusals logged in super.log (cumulative): /'
echo "PASS G1-01"

echo "===== G1-04: BLE events keep flowing after events.jsonl rotation ====="
ino() { ls -i "$E" | awk '{print $1}'; }
ino0=$(ino)
size0=$(wc -c <"$E" | tr -d ' ')
echo "before: inode=$ino0 size=$size0 bytes"
# Pad past TT_EVENT_MAX_BYTES (1 MiB) with lines no consumer understands.
i=0
while [ "$(wc -c <"$E" | tr -d ' ')" -lt 1100000 ] && [ "$i" -lt 40 ]; do
    awk 'BEGIN { for (k = 0; k < 400; k++) printf "{\"type\":\"pad\",\"n\":%d,\"p\":\"%s\"}\n", k, "................................................................" }' >>"$E"
    i=$((i + 1))
done
echo "padded to $(wc -c <"$E" | tr -d ' ') bytes; waiting for tt_super to rotate"
n=0
until [ "$(wc -c <"$E" | tr -d ' ')" -lt 1000000 ]; do
    n=$((n + 1)); [ "$n" -lt 100 ] || fail "no rotation within 10 s"
    sleep 0.1
done
ino1=$(ino)
echo "after:  inode=$ino1 size=$(wc -c <"$E" | tr -d ' ') bytes; events.1.jsonl=$(wc -c <"$D/events.1.jsonl" | tr -d ' ') bytes"
[ "$ino0" = "$ino1" ] || fail "rotation replaced the file (inode changed): producers would be stranded"
ls -l "$E" "$D/events.1.jsonl"
n=0
until grep -q '"type":"ble"' "$E"; do
    n=$((n + 1)); [ "$n" -lt 600 ] || fail "no ble event reached the live log within 60 s after rotation"
    sleep 0.1
done
echo "first ble event after rotation (written by ble_sim, uid 280, on its original fd):"
grep '"type":"ble"' "$E" | head -n 1
"$CURL" -fsS "$URL/api/state" >/dev/null || fail "tt_httpd unhealthy after rotation"
echo "PASS G1-04"
echo "G1 actions checks complete."

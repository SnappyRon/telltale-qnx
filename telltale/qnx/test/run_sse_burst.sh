#!/bin/sh
# N2 isolation (G1-integration-r1): N parallel SSE clients started at once
# INSIDE the QNX guest (loopback 127.0.0.1:9090, no QEMU port forwarding),
# then one live mode change. Counts clients that connected and that received
# the live "mode" event. Usage: sh run_sse_burst.sh [N=22]
set -u
N=${1:-22}
CURL=/system/bin/curl
URL=http://127.0.0.1:9090
work=$(mktemp -d /tmp/tt-sse.XXXXXX) || exit 1
pids=
cleanup() { for p in $pids; do kill "$p" 2>/dev/null; done; rm -rf "$work"; }
trap cleanup EXIT
post() {
    "$CURL" -fsS -X POST "$URL/api/control" -H 'Origin: http://127.0.0.1:9090' \
        -H 'Content-Type: application/json' -H 'X-Telltale-Driver: 1' -d "{\"action\":\"$1\"}" >/dev/null
}
post unfollow_on
i=1
while [ "$i" -le "$N" ]; do   # all started back to back, no waiting between them
    "$CURL" -sS -N -m 12 -D "$work/h$i" "$URL/api/events" >"$work/b$i" 2>"$work/e$i" &
    pids="$pids $!"
    i=$((i + 1))
done
sleep 3
post unfollow_discreet    # held by locd (C1) -> mode_request event
post unfollow_on          # cancels -> mode_request event; the tightening emits mode
sleep 3
ok=0; got=0; i=1
while [ "$i" -le "$N" ]; do
    grep -q '^HTTP/1.1 200' "$work/h$i" 2>/dev/null && ok=$((ok + 1))
    grep -Eq '"type":"mode(_request)?"|^event: mode' "$work/b$i" 2>/dev/null && got=$((got + 1))
    i=$((i + 1))
done
codes=$(for i in $(seq 1 "$N" 2>/dev/null || echo); do :; done; i=1; while [ "$i" -le "$N" ]; do head -1 "$work/h$i" 2>/dev/null | cut -d' ' -f2 || :; [ -s "$work/h$i" ] || echo "none:$(head -c 60 "$work/e$i" | tr '\n' ' ')"; i=$((i + 1)); done | sort | uniq -c | tr '\n' ';')
echo "in-guest SSE burst: N=$N connected(200)=$ok received_live_mode_event=$got statuses: $codes"
for i in 1 2; do echo "--- client $i headers/first bytes"; head -3 "$work/h$i"; head -c 200 "$work/b$i"; echo; cat "$work/e$i"; done
# Disconnect our clients explicitly before exiting (an EXIT-trap kill alone left
# them connected until curl -m expired, so the next run hit the 24-client cap).
# Kill by argv: on target B, killing the $! pids left all 22 curls alive
# (SIGWAITINFO), still connected, so the next run hit the 24-client cap (503).
for p in $(pidin -F '%a %A' | awk '/curl .*-N .*127\.0\.0\.1:9090\/api\/events/ {print $1}'); do
    kill -9 "$p" 2>/dev/null
done
pids=
sleep 0.5
left=$(pidin -F '%A' | grep -c '[c]url .*-N .*:9090/api/events' || :)
[ "$left" -eq 0 ] || echo "warning: $left SSE test clients still alive"
[ "$ok" -eq "$N" ] && [ "$got" -eq "$N" ]

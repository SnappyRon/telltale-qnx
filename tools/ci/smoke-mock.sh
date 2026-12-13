#!/usr/bin/env bash
# Start the no-QNX mock dashboard, check the page and every API route, then stop it.
set -euo pipefail
PORT="${PORT:-8088}"
cd "$(dirname "$0")/../../telltale/web"
log="$(mktemp "${TMPDIR:-/tmp}/telltale-mock.XXXXXX")"
PORT="$PORT" node mock/server.ts >"$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -f "$log"' EXIT
for _ in $(seq 1 50); do
  curl -fsS -o /dev/null "http://127.0.0.1:$PORT/" 2>/dev/null && break
  sleep 0.2
done
page=$(curl -fsS "http://127.0.0.1:$PORT/") || { cat "$log"; exit 1; }
[[ "$page" == *"<html"* ]] || { echo "index is not HTML"; exit 1; }
for route in state facts history insights ledger ledger/verify; do
  curl -fsS -o /dev/null -w "GET /api/$route %{http_code}\n" "http://127.0.0.1:$PORT/api/$route"
done
state=$(curl -fsS "http://127.0.0.1:$PORT/api/state")
[[ "$state" == *'"source":"mock"'* ]] || { echo "unexpected /api/state: $state"; exit 1; }
sse=$(curl -sN --max-time 3 "http://127.0.0.1:$PORT/api/events" || true)
[[ "$sse" == *"event: "* ]] || { echo "no SSE events in 3 s"; exit 1; }
echo "SSE /api/events ok"
echo "mock smoke: PASS"

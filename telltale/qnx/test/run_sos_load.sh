#!/bin/sh
# "SOS under attack": crash -> SOS timing, idle vs loaded, on QNX target B.
# Runs inside the guest as root with Telltale deployed. Usage:
#   on -p 39f sh /data/telltale/run_sos_load.sh [TRIALS]
# The driver runs at FIFO 39: above every load generator (so it can still
# trigger crashes and read results while CPU hogs run) but below the FIFO-40
# crash path, so it never preempts crashd or locd's crash thread. It sleeps
# while each crash is in flight. Every load generator is started at an
# explicit priority; nothing inherits 39 by accident.
set -eu
export LC_ALL=C
D=/data/telltale
CTL=$D/ttctl
CLIENT=$D/tt_client
E=$D/events.jsonl
N=${1:-20}

fail() { echo "FAIL: $*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "run as root"
work=$(mktemp -d /tmp/telltale-sosload.XXXXXX) || fail "scratch dir"
loaders=
stop_load() {
    for p in $loaders; do kill -9 "$p" 2>/dev/null || :; done
    loaders=
    # Orphans: a flood loop's current tt_client outlives its killed shell. Ours
    # carry an attempt count; the supervised cloud client never does.
    for p in $(pidin -F '%a %A' | awk '/tt_client cloud --noncompliant [0-9]/ {print $1}'); do
        kill -9 "$p" 2>/dev/null || :
    done
    sleep 0.2
}
trap 'stop_load; rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM

state() { cat /dev/location-ctl; }
sos_pid() { pidin -F '%a %n %W' | awk '$2 ~ /^\/?data\/telltale\/tt_client$/ && $3 == 240 {print $1}'; }
pid_state() { pidin -p "$1" -F '%b %J' | awk '$1 == 1 {print $2}'; }
wait_for() {
    tries=$1; shift; count=0
    until "$@"; do
        count=$((count + 1)); [ "$count" -lt "$tries" ] || fail "deadline waiting for $*"
        sleep 0.1
    done
}
spid=$(sos_pid)
[ -n "$spid" ] || fail "supervised SOS client missing"
sos_blocked() { [ "$(pid_state "$spid")" = "REPLY" ]; }
e2e_line() { awk -v s="$1" 'NR > s && index($0, "\"e2e_latency_us\":")' "$E" | head -n 1; }

# hog PRIO SECONDS: one busy loop at FIFO PRIO (QNX `on` execs, so $! is the
# loop itself). It also stops on its own after SECONDS via ksh's SECONDS
# builtin (no fork in the loop), so a hog can never outlive the script by
# more than its cap. Two hogs saturate the 2 vCPUs.
hog() {
    on -p "$1"f sh -c "while [ \$SECONDS -lt $2 ]; do :; done" </dev/null >/dev/null 2>&1 &
    loaders="$loaders $!"
}
start_background_load() {
    # Noncompliant cloud flooding /dev/location (OTHER 10, its real priority).
    on -p 10r "$CTL" as 220 sh -c "while :; do $CLIENT cloud --noncompliant 200 >/dev/null 2>&1 || :; done" </dev/null >/dev/null 2>&1 &
    loaders="$loaders $!"
    # Repeated full ledger verifies (HMAC over every entry).
    on -p 10r sh -c "while :; do $CTL verify $D/ledger.log >/dev/null 2>&1 || :; done" </dev/null >/dev/null 2>&1 &
    loaders="$loaders $!"
    # OBD/BLE traffic on top of the supervised simulators.
    on -p 10r sh -c 'while :; do cat /dev/obd /dev/ble >/dev/null 2>&1 || :; done' </dev/null >/dev/null 2>&1 &
    loaders="$loaders $!"
}

# G1-02: an HTTP flood from clients at tt_httpd's own priority (OTHER 10):
# state, ledger, a full ledger verify (served by tt_super), history and facts.
# No POST crash here: every such POST triggers a real crash release, which
# would corrupt the per-trial measurement (run_c5.sh covers crash in flight).
start_http_flood() {
    for ep in /api/state /api/ledger /api/ledger/verify /api/history /api/facts; do
        on -p 10r sh -c "while :; do /system/bin/curl -s -o /dev/null -m 20 http://127.0.0.1:9090$ep; done" </dev/null >/dev/null 2>&1 &
        loaders="$loaders $!"
    done
}
stop_http_flood() {
    for p in $(pidin -F '%a %A' | awk '/[c]url .*127\.0\.0\.1:9090/ {print $1}'); do kill -9 "$p" 2>/dev/null || :; done
}

# trials LABEL [HOG_PRIO [BURST_S]]: N crashes; with HOG_PRIO, each crash
# happens 0.5 s into a burst of two hogs (both vCPUs) at that priority. The
# e2e value is stamped by the SOS client when it wakes; its event is written
# by locd through the filesystem (devb-virtio workers run at a fixed 21), so
# under a burst above 21 the event appears when the burst ends. Bursts let us
# collect it without changing what was measured.
trials() {
    label=$1; burst=${2:-}; burst_s=${3:-2}
    : >"$work/$label"
    i=1
    while [ "$i" -le "$N" ]; do
        wait_for 100 sos_blocked
        before=$(wc -l <"$E")
        if [ -n "$burst" ]; then
            hogs_before=$loaders
            hog "$burst" "$burst_s"; hog "$burst" "$burst_s"
            sleep 0.5
        fi
        "$CTL" as 200 "$CTL" crash || fail "crash trigger ($label trial $i)"
        got() { [ -n "$(e2e_line "$before")" ]; }
        wait_for 100 got
        line=$(e2e_line "$before")
        lat=$(printf '%s\n' "$line" | sed -n 's/.*"latency_us":\([0-9]*\).*/\1/p')
        e2e=$(printf '%s\n' "$line" | sed -n 's/.*"e2e_latency_us":\([0-9]*\).*/\1/p')
        [ -n "$lat" ] && [ -n "$e2e" ] || fail "bad event: $line"
        printf '%s %s\n' "$lat" "$e2e" >>"$work/$label"
        if [ -n "$burst" ]; then
            sleep 0.2
            loaders=$hogs_before # the burst hogs end on their own (SECONDS cap)
        fi
        i=$((i + 1))
    done
    awk -v label="$label" '
        { lat[NR] = $1; e2e[NR] = $2 }
        function sort(a, n,   i, j, t) { for (i = 1; i <= n; i++) for (j = i + 1; j <= n; j++) if (a[j] < a[i]) { t = a[i]; a[i] = a[j]; a[j] = t } }
        function med(a, n) { return n % 2 ? a[(n + 1) / 2] : (a[n / 2] + a[n / 2 + 1]) / 2 }
        function p95(a, n,   k) { k = int(0.95 * n); if (k < 0.95 * n) k++; return a[k] }
        END {
            sort(lat, NR); sort(e2e, NR)
            printf "%-22s latency_us     n=%d min=%d median=%.1f p95=%d max=%d\n", label, NR, lat[1], med(lat, NR), p95(lat, NR), lat[NR]
            printf "%-22s e2e_latency_us n=%d min=%d median=%.1f p95=%d max=%d\n", label, NR, e2e[1], med(e2e, NR), p95(e2e, NR), e2e[NR]
        }' "$work/$label" | tee -a "$work/summary"
}

echo "Telltale SOS-under-attack timing (EMULATED: QEMU aarch64le TCG, 2 vCPU; A/B comparison only)"
uname -a
echo "driver: $(pidin -p $$ -F '%p' | tail -n 1) ; trials per condition: $N"
has_fix() { state 2>/dev/null | grep -q 'fix=1'; }
wait_for 100 has_fix
echo "crash-path threads (pid tid name prio state):"
pidin -F '%a %b %n %p %J' | awk '$3 ~ /(crashd|locd|tt_client)$/' | head -n 20
pidin -F '%a %n %W %i' | awk '$2 ~ /(crashd|locd|tt_client)$/'

echo "===== IDLE ====="
trials idle

echo "===== LOADED (cloud flood + ledger verify loop + OBD/BLE readers at 10, one CPU hog at FIFO 34) ====="
start_background_load
hog 34 300
sleep 1
pidin -F '%a %n %p %J' | awk '$2 ~ /(sh|ttctl|tt_client)$/' | head -n 20
trials loaded_hog34x1
stop_load

echo "===== SATURATED below 35 (background load + two FIFO-34 hogs, 3 s bursts: both vCPUs busy; crash 0.5 s in) ====="
start_background_load
sleep 1
trials saturated_hog34x2 34 3
stop_load

echo "===== HTTP FLOOD (5 API loops at OTHER 10: state, ledger, ledger/verify via tt_super, history, facts) ====="
start_http_flood
sleep 1
echo "tt_super threads under the HTTP flood:"
pidin -F '%a %b %n %p %J' | awk '$3 ~ /tt_super$/'
trials http_flood
stop_load
stop_http_flood

echo "===== ABOVE THE SOS CLIENT (two FIFO-37 hogs, 2 s bursts; crash 0.5 s in) ====="
trials burst_hog37x2 37 2

echo "===== SUMMARY (emulated, QEMU TCG, A/B only) ====="
cat "$work/summary"
echo "SOS load study complete."

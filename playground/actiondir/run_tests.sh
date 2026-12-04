#!/bin/sh
# THROWAWAY spike runner — executes ON QNX (as root) from /data/playground/actiondir.
D=/data/playground/actiondir
S=/dev/vehicle/state
A=/dev/vehicle/actions
slay -f -Q actiond >/dev/null 2>&1; sleep 0.3
$D/actiond > /tmp/actiond.log 2>&1 &
sleep 0.5

echo "===== V1: the vanishing-actions folder ====="
echo "speed=0 dark=0" > $S
echo "-- parked, daytime: ls $A"; ls $A
echo "-- browsing must NOT fire anything: ls -l, stat, cat, find"
ls -l $A > /dev/null; for f in $A/*; do stat $f > /dev/null; cat $f > /dev/null; done; find $A > /dev/null
grep -E "opens|fires" $S | head -0; cat $S
echo "-- writing fires: echo 1 > $A/window_open"
echo 1 > $A/window_open && echo "   (write accepted)"
echo "speed=100 dark=1" > $S
echo "-- driving at night, 100 km/h: ls $A"; ls $A
echo "-- try headlights_off now:"; echo 1 > $A/headlights_off 2>&1 || echo "   (refused, as intended)"

echo "-- held file descriptor: open while allowed, conditions change, then write"
echo "speed=0 dark=0" > $S
$D/holdwrite $A/headlights_off 2 &
HW=$!
sleep 1
echo "speed=100 dark=1" > $S      # becomes unsafe -> revoked
sleep 0.3
echo "speed=0 dark=0" > $S        # safe again -- old approval must still be dead
wait $HW

echo
echo "===== V2: compromised AI gateway (uid 300) tries to get around it ====="
echo "speed=100 dark=1" > $S
$D/adversary

echo "-- real driver button (uid 200) confirms, then the gateway may fire aeb_disable once:"
$D/runas 200 sh -c "echo aeb_disable > /dev/vehicle/confirm" && echo "   driver confirmation accepted"
$D/runas 300 sh -c "echo 1 > $A/aeb_disable" && echo "   gateway fired aeb_disable after driver confirmation (expected)"
$D/runas 300 sh -c "echo 1 > $A/aeb_disable" 2>/dev/null || echo "   second attempt refused: confirmation is single-use (expected)"

echo
echo "-- final counters:"; cat $S
echo "-- actiond log:"; cat /tmp/actiond.log
slay -f -Q actiond >/dev/null 2>&1

echo
echo "===== V4: shm_revoke (take back another process's memory) ====="
$D/revoketest

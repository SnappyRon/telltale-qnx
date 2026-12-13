#!/bin/sh
# THROWAWAY Telltale spike runner — executes ON QNX (as root) from /data/playground/telltale.
D=/data/playground/telltale
R=/data/playground/actiondir/runas
CTL=/dev/location-ctl
slay -f -Q locd >/dev/null 2>&1; sleep 0.3
$D/locd > /tmp/locd.log 2>&1 &
sleep 0.5

echo "===== 1. Normal driving: each app gets only what it needs ====="
for u in 210 220 230 240; do $R $u $D/client once; done
$R 300 $D/client once      # an unknown app

echo
echo "===== 2. Driver holds Telltale's cut-off (Unfollow) ====="
$R 220 $D/client hold 2 &          # cloud has an open handle from before
HC=$!
sleep 1
$R 200 sh -c "echo 'unfollow on' > $CTL" && echo "  driver: cut-off ON"
wait $HC
$R 220 $D/client once
$R 220 $D/client spam 50
$R 210 $D/client once              # navigation still works inside the car

echo
echo "===== 3. Only the driver controls it ====="
$R 220 sh -c "echo 'unfollow off' > $CTL" 2>/dev/null || echo "  cloud app tried to switch tracking back on: refused"
$R 300 sh -c "echo 'unfollow off' > $CTL" 2>/dev/null || echo "  unknown app tried to switch tracking back on: refused"
$R 220 sh -c "cat /dev/location-ledger" >/dev/null 2>&1 || echo "  cloud app tried to read the receipts: refused"

echo
echo "===== 4. Crash: SOS gets exact location; cloud still cut off ====="
$R 240 $D/client once
$R 200 sh -c "echo crash > $CTL" && echo "  simulated crash"
$R 240 $D/client once
$R 220 $D/client once

echo
echo "===== 5. Discreet mode: owner app sees only the city ====="
$R 200 sh -c "echo 'unfollow discreet' > $CTL"
$R 220 $D/client once

echo
echo "===== 6. Receipts: what left the car ====="
$R 200 sh -c "cat /dev/location-ledger" > /tmp/ledger.txt
cat /tmp/ledger.txt
$D/ledgerverify /tmp/ledger.txt
echo "-- someone edits entry 0 to downgrade a disclosure:"
sed '1s/|exact|/|city|/' /tmp/ledger.txt > /tmp/ledger_tampered.txt
$D/ledgerverify /tmp/ledger_tampered.txt

echo
echo "-- counters:"; cat $CTL
echo "-- locd log (deduplicated):"; uniq -c /tmp/locd.log
slay -f -Q locd >/dev/null 2>&1

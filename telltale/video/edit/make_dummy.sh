#!/usr/bin/env bash
# Generate short dummy capture clips (ffmpeg testsrc) and sample console logs
# for end-to-end testing of telltale/video/edit/build.sh.
set -euo pipefail

OUT_DIR="${1:-$(cd "$(dirname "$0")" && pwd)/dummy-capture}"
VO_DIR="${2:-}"
SCALE="${SCALE_DUR:-1.0}"

mkdir -p "$OUT_DIR"

BEATS=(
  "1:20"
  "2a:9"
  "2b:11"
  "3a:11"
  "3b:14"
  "4a:16"
  "4b:9"
  "5:20"
  "6a:3"
  "6b:4"
  "6c:7"
  "7a:9"
  "7b:11"
  "8:18"
  "9:4"
)

echo "Generating dummy capture clips in $OUT_DIR (scale=$SCALE)..."
for entry in "${BEATS[@]}"; do
  IFS=':' read -r id dur <<< "$entry"
  sdur=$(python3 -c "print(f'{max(0.5, float($dur)*float($SCALE)):.2f}')")
  # Use 1920x1080 VP9/VP8 webm (fast realtime preset) to match Playwright capture format
  ffmpeg -y -hide_banner -loglevel error \
    -f lavfi -i "testsrc2=size=1920x1080:rate=30:duration=${sdur}" \
    -c:v libvpx -b:v 1M -deadline realtime -cpu-used 8 -an \
    "${OUT_DIR}/beat-${id}.webm"
done

cat > "${OUT_DIR}/beat-1.console.txt" <<'EOF'
# pidin arguments
   pid Arguments
  4100 /data/telltale/tt_super
  4102 /data/telltale/locd
  4105 /data/telltale/gnss_sim
  4106 /data/telltale/nav_client
  4107 /data/telltale/cloud_client
  4108 /data/telltale/insurer_client
  4109 /data/telltale/sos_client
  4110 /data/telltale/crashd
  4111 /data/telltale/obd_gw
  4112 /data/telltale/ble_sim
  4113 /data/telltale/tt_detect
  4114 /data/telltale/tt_httpd

# ls -l /dev/location* /dev/obd /dev/ble /dev/detect*
crw-rw-rw- 1 root root 0, 1 /dev/location
crw-rw---- 1 root root 0, 2 /dev/location-ctl
crw-rw---- 1 root root 0, 3 /dev/location-confirm
crw-r--r-- 1 root root 0, 4 /dev/location-ledger
crw-rw-rw- 1 root root 0, 5 /dev/obd
crw-r--r-- 1 root root 0, 6 /dev/ble
crw-rw-rw- 1 root root 0, 7 /dev/detect-verify
EOF

cat > "${OUT_DIR}/beat-6a.console.txt" <<'EOF'
# Waiting for in-car confirmation (uid 205)
Confirm from the in-car control: ttctl confirm (expires in 15 s)
EOF

cat > "${OUT_DIR}/beat-6b.console.txt" <<'EOF'
# /data/telltale/ttctl as 200 /data/telltale/ttctl confirm
Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.
(exit 3 / EACCES)
EOF

cat > "${OUT_DIR}/beat-6c.console.txt" <<'EOF'
# /data/telltale/ttctl confirm
committed: mode=sharing (confirmed by uid 205)
EOF

if [[ -n "$VO_DIR" ]]; then
  mkdir -p "$VO_DIR"
  echo "Generating dummy voice-over files in $VO_DIR..."
  VO_BEATS=("1:18" "2:19" "3:26" "4:22" "5:18" "6:14.5" "7:19" "8:17" "9:7")
  for entry in "${VO_BEATS[@]}"; do
    IFS=':' read -r num dur <<< "$entry"
    sdur=$(python3 -c "print(f'{max(0.5, float($dur)*float($SCALE)):.2f}')")
    ffmpeg -y -hide_banner -loglevel error \
      -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=${sdur}" \
      -af "volume=0.05" -c:a aac -b:a 128k \
      "${VO_DIR}/beat-${num}.m4a"
  done
fi

echo "Done: dummy clips written to $OUT_DIR"

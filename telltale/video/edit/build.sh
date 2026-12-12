#!/usr/bin/env bash
# Telltale 3-minute demo video edit pipeline v2 (ffmpeg, 25 fps, zero third-party assets/logos).
#
# Implements VIDEO-REVIEW.md fixes:
#   1) Native 25 fps (matches r2 sources), bt709 color tags, zero flash-back frames
#   2) Punch-in zooms (crop + lanczos) + 1.5 s amber drawbox outline on the single proof per beat
#   3) Split beats use crop=1280:1080:0:0 (no letterbox), LIVE QNX chip overlay, >=20 px clean
#      console panels stripped of capture metadata and timed so future log lines never leak
#   4) Positioned captions (left pane on split beats, top on Beats 7a/7b/8, bottom elsewhere),
#      <= 2 balanced lines, <= 17 cps, final 'Open source, MIT licensed.' rendered cleanly
#   5) Event-synced timings (pre-action holds on 2b/4a/5, Beat 4 timing cue in 4a, Beat 8 +2 s
#      from Beat 5, Beat 8 cut strictly before '· stale' at +16.3 s)
#   6) Honest Take-2 transition badge ('Demo reset · same QNX 8.0 target')
#   7) Two-pass loudnorm (-16 LUFS, TP -1.5 dB) + silence trim + 10 ms afade for voice files
#   8) Redesigned 5 s dark MIT end card with fade-in and <REPO_URL> placeholder (total 2:51 <= 2:55)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

CAPTURE_DIR="${CAPTURE_DIR:-$HOME/Desktop/telltale-capture/r2}"
VO_DIR="${VO_DIR:-$HOME/Desktop/telltale-vo}"
OUT_DIR="${OUT_DIR:-$SCRIPT_DIR/out}"
OUT_CAPTIONS="${OUT_CAPTIONS:-}"
OUT_VOICE="${OUT_VOICE:-}"
VOICEOVER_MD="${VOICEOVER_MD:-$REPO_ROOT/docs/video/VOICEOVER.md}"
REPO_URL="${REPO_URL:-https://github.com/YOUR_ORG/telltale-qnx}"
CLIP_BEAT8="${CLIP_BEAT8:-}"
SCALE_DUR="${SCALE_DUR:-1.0}"
NO_CAPTIONS=0
CAPTIONS_ONLY=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --capture-dir)   CAPTURE_DIR="$2"; shift 2 ;;
    --vo-dir)        VO_DIR="$2"; shift 2 ;;
    --out-dir)       OUT_DIR="$2"; shift 2 ;;
    --out-captions)  OUT_CAPTIONS="$2"; shift 2 ;;
    --out-voice)     OUT_VOICE="$2"; shift 2 ;;
    --repo-url)      REPO_URL="$2"; shift 2 ;;
    --clip-beat8)    CLIP_BEAT8="$2"; shift 2 ;;
    --scale-dur)     SCALE_DUR="$2"; shift 2 ;;
    --no-captions)   NO_CAPTIONS=1; shift ;;
    --captions-only) CAPTIONS_ONLY=1; shift ;;
    -h|--help)
      sed -n '2,16p' "$0"
      echo "Flags: --capture-dir DIR --vo-dir DIR --out-dir DIR --out-captions FILE --out-voice FILE --repo-url URL --clip-beat8 FILE --scale-dur F --no-captions --captions-only"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

for bin in ffmpeg ffprobe python3 swiftc; do
  command -v "$bin" >/dev/null 2>&1 || { echo "Missing required tool: $bin" >&2; exit 1; }
done

mkdir -p "$OUT_DIR"
[[ -n "$OUT_CAPTIONS" ]] || OUT_CAPTIONS="$OUT_DIR/telltale-captions-v2.mp4"
[[ -n "$OUT_VOICE" ]] || OUT_VOICE="$OUT_DIR/telltale-voice-v2.mp4"

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/telltale-edit2.XXXXXX")"
trap 'rm -rf "$WORK_DIR"' EXIT

RENDERER="$WORK_DIR/render_graphics"
echo "[edit2] Compiling macOS CoreGraphics helper..."
swiftc -O "$SCRIPT_DIR/render_graphics.swift" -o "$RENDERER"

CONS_DIR="$WORK_DIR/console"
python3 "$SCRIPT_DIR/prep_console.py" "$CAPTURE_DIR" "$CONS_DIR"

ENC_FLAGS=(-c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -r 25 -x264-params colorprim=bt709:transfer=bt709:colormatrix=bt709 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv -an)

find_clip() {
  local id="$1"
  if [[ "$id" == "8" && -n "$CLIP_BEAT8" ]]; then
    [[ -f "$CLIP_BEAT8" ]] && { echo "$CLIP_BEAT8"; return 0; }
    [[ -f "$CAPTURE_DIR/$CLIP_BEAT8" ]] && { echo "$CAPTURE_DIR/$CLIP_BEAT8"; return 0; }
    echo "CLIP_BEAT8 not found: $CLIP_BEAT8" >&2; return 1
  fi
  local pad="$id"
  [[ "$id" =~ ^[0-9]$ ]] && pad="0$id"
  [[ "$id" =~ ^[0-9][a-z]$ ]] && pad="0$id"
  for name in "beat-${id}.webm" "beat-${pad}.webm" "beat-${id}.mp4" "beat-${pad}.mp4"; do
    [[ -f "$CAPTURE_DIR/$name" ]] && { echo "$CAPTURE_DIR/$name"; return 0; }
  done
  if [[ "$id" =~ ^6[abc]$ ]]; then
    for name in "beat-6.webm" "beat-06.webm" "beat-6.mp4" "beat-06.mp4"; do
      [[ -f "$CAPTURE_DIR/$name" ]] && { echo "$CAPTURE_DIR/$name"; return 0; }
    done
  fi
  return 1
}

find_vo() {
  local num="$1"
  local pad="0$num"
  for name in "beat-${num}.m4a" "beat-${pad}.m4a" "beat-${num}.wav" "beat-${pad}.wav" "beat-${num}.mp3"; do
    [[ -f "$VO_DIR/$name" ]] && { echo "$VO_DIR/$name"; return 0; }
  done
  return 1
}

probe_duration() {
  ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$1" 2>/dev/null || echo "0"
}

CONCAT_LIST="$WORK_DIR/video_concat.txt"
: > "$CONCAT_LIST"
add_seg() { echo "file '$1'" >> "$CONCAT_LIST"; }

echo "[edit2] Building 25 fps segments from $CAPTURE_DIR..."

# ---- Beat 1 (0:00-0:20, 20.0 s) ----
# 0:00-0:07.5: split 1280+640 (crop=1280:1080:0:0 + chip + uname/pidin prio console + 1.5s amber box on prio col 5.2..6.7s)
# 0:07.5-0:12.0: split 1280+640 (crop=1280:1080:0:0 + chip + /dev/* console + 1.5s amber box on /dev/* 2.3..3.8s = 9.8..11.3s)
# 0:12.0-0:20.0: 1.5x punch-in on Screen headline + 4 tiles (crop=1280:720:0:95)
B1_CLIP="$(find_clip 1)"
CONSOLE_HDR="QNX 8.0 · ssh shell (captured output, target C)"
"$RENDERER" console "$CONS_DIR/beat-1-pidin.txt" "$CONSOLE_HDR" "$WORK_DIR/c1a.png"
"$RENDERER" console "$CONS_DIR/beat-1-devs.txt"  "$CONSOLE_HDR" "$WORK_DIR/c1b.png"

ffmpeg -y -hide_banner -loglevel error \
  -i "$B1_CLIP" -loop 1 -t 7.5 -i "$WORK_DIR/c1a.png" \
  -filter_complex "[0:v]trim=0.5:8.0,setpts=PTS-STARTPTS,fps=25,split=2[main][src];[main]crop=1280:1080:0:0[left];[src]crop=174:44:1714:22[chip];[left][chip]overlay=1092:22[leftc];[1:v]fps=25,scale=640:1080,drawbox=x=270:y=220:w=52:h=260:color=0xF5A623:t=4:enable='between(t,5.2,6.7)'[right];[leftc][right]hstack=inputs=2,setsar=1[v]" \
  -map "[v]" -t 7.5 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-1a.mp4"
add_seg "$WORK_DIR/seg-1a.mp4"

ffmpeg -y -hide_banner -loglevel error \
  -i "$B1_CLIP" -loop 1 -t 4.5 -i "$WORK_DIR/c1b.png" \
  -filter_complex "[0:v]trim=8.0:12.5,setpts=PTS-STARTPTS,fps=25,split=2[main][src];[main]crop=1280:1080:0:0[left];[src]crop=174:44:1714:22[chip];[left][chip]overlay=1092:22[leftc];[1:v]fps=25,scale=640:1080,drawbox=x=14:y=218:w=612:h=316:color=0xF5A623:t=4:enable='between(t,2.3,3.8)'[right];[leftc][right]hstack=inputs=2,setsar=1[v]" \
  -map "[v]" -t 4.5 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-1b.mp4"
add_seg "$WORK_DIR/seg-1b.mp4"

ffmpeg -y -hide_banner -loglevel error \
  -i "$B1_CLIP" \
  -vf "trim=12.5:20.5,setpts=PTS-STARTPTS,fps=25,crop=1280:720:0:95,scale=1920:1080:flags=lanczos,setsar=1" \
  -t 8.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-1c.mp4"
add_seg "$WORK_DIR/seg-1c.mp4"
echo "  beat-1: 20.0s (0-7.5 split uname+pidin prio, 7.5-12 split /dev/*, 12-20 1.5x tiles)"

# ---- Beat 2a (0:20-0:29, 9.0 s) ----
# 0-2 s full Screen -> 2-9 s 1.8x zoom on Discovery card + 1.5 s amber outline
B2A_CLIP="$(find_clip 2a)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B2A_CLIP" \
  -filter_complex "[0:v]trim=1.5:10.5,setpts=PTS-STARTPTS,fps=25,split=2[a][b];[a]trim=0:2.0,setpts=PTS-STARTPTS,setsar=1[a1];[b]trim=2.0:9.0,setpts=PTS-STARTPTS,crop=1067:600:853:80,scale=1920:1080:flags=lanczos,drawbox=x=778:y=46:w=1080:h=860:color=0xF5A623:t=4:enable='lt(t,1.5)',setsar=1[b1];[a1][b1]concat=n=2:v=1:a=0[v]" \
  -map "[v]" -t 9.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-2a.mp4"
add_seg "$WORK_DIR/seg-2a.mp4"
echo "  beat-2a: 9.0s (2s full -> 7s 1.8x discovery zoom)"

# ---- Beat 2b (0:29-0:40, 11.0 s) ----
# ss=1.65 (past +1.53s X-toggle, zero flash), 1.8 s pre-block clone -> click lands ~4.2 s in beat (0:33.2)
# 2.5-9.5 s: 2.0x zoom on unknown-dongle uid 271 (crop=960:540:0:240) + 1.5 s amber outline on BLOCKED
B2B_CLIP="$(find_clip 2b)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B2B_CLIP" \
  -filter_complex "[0:v]trim=1.65:10.85,setpts=PTS-STARTPTS,fps=25,tpad=start_mode=clone:start_duration=1.8,trim=0:11.0,setpts=PTS-STARTPTS,split=3[a][b][c];[a]trim=0:2.5,setpts=PTS-STARTPTS,setsar=1[a1];[b]trim=2.5:9.5,setpts=PTS-STARTPTS,crop=960:540:0:240,scale=1920:1080:flags=lanczos,drawbox=x=38:y=235:w=660:h=215:color=0xF5A623:t=4:enable='between(t,1.6,3.1)',setsar=1[b1];[c]trim=9.5:11.0,setpts=PTS-STARTPTS,setsar=1[c1];[a1][b1][c1]concat=n=3:v=1:a=0[v]" \
  -map "[v]" -t 11.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-2b.mp4"
add_seg "$WORK_DIR/seg-2b.mp4"
echo "  beat-2b: 11.0s (ss=1.65 + 1.8s pre-hold, 2.0x zoom on uid 271 BLOCKED)"

# ---- Beat 3a (0:40-0:51, 11.0 s) ----
# ss=1.65 (past +1.51s X-toggle, zero flash), Unfollow click lands at 1.9 s (0:41.9)
# 1.5 s amber outline on green Proof card at 6.5..8.0 s (0:46.5-0:48.0)
B3A_CLIP="$(find_clip 3a)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B3A_CLIP" \
  -vf "trim=1.65:12.65,setpts=PTS-STARTPTS,fps=25,drawbox=x=1295:y=108:w=594:h=270:color=0xF5A623:t=4:enable='between(t,6.5,8.0)',setsar=1" \
  -t 11.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-3a.mp4"
add_seg "$WORK_DIR/seg-3a.mp4"
echo "  beat-3a: 11.0s (ss=1.65, full Screen + 1.5s Proof card outline)"

# ---- Beat 3b (0:51-1:05, 14.0 s) ----
# ss=1.65 (past +1.52s X-toggle, zero flash)
# 0-2 s full X-ray -> 2-12 s 1.65x zoom on FD REVOKED / RETRYING / cloud refused + 1.5 s amber outline -> 12-14 s full
B3B_CLIP="$(find_clip 3b)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B3B_CLIP" \
  -filter_complex "[0:v]trim=1.65:15.65,setpts=PTS-STARTPTS,fps=25,split=3[a][b][c];[a]trim=0:2.0,setpts=PTS-STARTPTS,setsar=1[a1];[b]trim=2.0:12.0,setpts=PTS-STARTPTS,crop=1160:653:720:90,scale=1920:1080:flags=lanczos,drawbox=x=66:y=420:w=480:h=140:color=0xF5A623:t=4:enable='lt(t,1.5)',setsar=1[b1];[c]trim=12.0:14.0,setpts=PTS-STARTPTS,setsar=1[c1];[a1][b1][c1]concat=n=3:v=1:a=0[v]" \
  -map "[v]" -t 14.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-3b.mp4"
add_seg "$WORK_DIR/seg-3b.mp4"
echo "  beat-3b: 14.0s (ss=1.65, 1.65x zoom on FD REVOKED + Retry burst)"

# ---- Beat 4a (1:05-1:24, 19.0 s) ----
# ss=0.5 + 1.8 s pre-crash clone -> crash click (+2.02 s) lands at 3.3 s (1:08.3)
# 4.0-17.0 s (1:09-1:22): 2.0x zoom on red SOS card (crop=960:540:960:90) + 1.5 s amber outline
B4A_CLIP="$(find_clip 4a)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B4A_CLIP" \
  -filter_complex "[0:v]trim=0.5:17.7,setpts=PTS-STARTPTS,fps=25,tpad=start_mode=clone:start_duration=1.8,trim=0:19.0,setpts=PTS-STARTPTS,split=3[a][b][c];[a]trim=0:4.0,setpts=PTS-STARTPTS,setsar=1[a1];[b]trim=4.0:17.0,setpts=PTS-STARTPTS,crop=960:540:960:90,scale=1920:1080:flags=lanczos,drawbox=x=1085:y=36:w=770:h=650:color=0xF5A623:t=4:enable='lt(t,1.5)',setsar=1[b1];[c]trim=17.0:19.0,setpts=PTS-STARTPTS,setsar=1[c1];[a1][b1][c1]concat=n=3:v=1:a=0[v]" \
  -map "[v]" -t 19.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-4a.mp4"
add_seg "$WORK_DIR/seg-4a.mp4"
echo "  beat-4a: 19.0s (ss=0.5 + 1.8s pre-hold, 2.0x zoom on SOS timings 1:09-1:22)"

# ---- Beat 4b (1:24-1:30, 6.0 s) ----
# ss=1.65 (past +1.51s X-toggle, zero flash)
B4B_CLIP="$(find_clip 4b)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B4B_CLIP" \
  -vf "trim=1.65:7.65,setpts=PTS-STARTPTS,fps=25,setsar=1" \
  -t 6.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-4b.mp4"
add_seg "$WORK_DIR/seg-4b.mp4"
echo "  beat-4b: 6.0s (ss=1.65, full Screen SOS)"

# ---- Beat 5 (1:30-1:46, 16.0 s) ----
# ss=1.65 (past +1.51s X-toggle, zero flash) + 1.8 s pre-kill clone -> Kill click lands at 4.2 s (1:34.2)
# 5.0-14.0 s (1:35-1:44): 2.0x zoom on cyan 4-step restart card (crop=960:540:960:340) + 1.5 s amber outline
B5_CLIP="$(find_clip 5)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B5_CLIP" \
  -filter_complex "[0:v]trim=1.65:15.85,setpts=PTS-STARTPTS,fps=25,tpad=start_mode=clone:start_duration=1.8,trim=0:16.0,setpts=PTS-STARTPTS,split=3[a][b][c];[a]trim=0:5.0,setpts=PTS-STARTPTS,setsar=1[a1];[b]trim=5.0:14.0,setpts=PTS-STARTPTS,crop=960:540:960:340,scale=1920:1080:flags=lanczos,drawbox=x=1085:y=205:w=770:h=605:color=0xF5A623:t=4:enable='lt(t,1.5)',setsar=1[b1];[c]trim=14.0:16.0,setpts=PTS-STARTPTS,setsar=1[c1];[a1][b1][c1]concat=n=3:v=1:a=0[v]" \
  -map "[v]" -t 16.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-5.mp4"
add_seg "$WORK_DIR/seg-5.mp4"
echo "  beat-5: 16.0s (ss=1.65 + 1.8s pre-hold, 2.0x zoom on restart card)"

# ---- Beat 6a (1:46-1:50, 4.0 s; Take 2 start with honest 2 s 'Demo reset' badge) ----
B6_CLIP="$(find_clip 6a)"
"$RENDERER" banner "Demo reset · same QNX 8.0 target" "$WORK_DIR/reset_banner.png"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B6_CLIP" -i "$WORK_DIR/reset_banner.png" \
  -filter_complex "[0:v]trim=1.2:5.2,setpts=PTS-STARTPTS,fps=25[base];[base][1:v]overlay=0:0:eof_action=repeat:shortest=0:enable='lt(t,2.0)',setsar=1[v]" \
  -map "[v]" -t 4.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-6a.mp4"
add_seg "$WORK_DIR/seg-6a.mp4"
echo "  beat-6a: 4.0s (ss=1.2..5.2, Screen held + 2s Demo reset badge)"

# ---- Beat 6b (1:50-1:55, 5.0 s; split crop=1280:1080:0:0 + chip + clean uid 200 refused console) ----
# ss=5.45 (past +5.32s X-toggle, ends 9.85 before +10.0s confirm, +0.6s clean hold = 5.0s)
"$RENDERER" console "$CONS_DIR/beat-6b.txt" "$CONSOLE_HDR" "$WORK_DIR/c6b.png"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B6_CLIP" -loop 1 -t 5.0 -i "$WORK_DIR/c6b.png" \
  -filter_complex "[0:v]trim=5.45:9.85,setpts=PTS-STARTPTS,fps=25,tpad=stop_mode=clone:stop_duration=0.7,trim=0:5.0,split=2[main][src];[main]crop=1280:1080:0:0[left];[src]crop=174:44:1714:22[chip];[left][chip]overlay=1092:22[leftc];[1:v]fps=25,scale=640:1080,drawbox=x=14:y=124:w=612:h=130:color=0xF5A623:t=4:enable='between(t,0.5,2.0)'[right];[leftc][right]hstack=inputs=2,setsar=1[v]" \
  -map "[v]" -t 5.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-6b.mp4"
add_seg "$WORK_DIR/seg-6b.mp4"
echo "  beat-6b: 5.0s (ss=5.45..9.85, split crop 1280+640 uid-200 refused)"

# ---- Beat 6c (1:55-2:02, 7.0 s; split crop=1280:1080:0:0 + chip + uid 205 confirm console) ----
# ss=9.85..16.85 (sits squarely inside +10.26..+16 s 'Sharing resumed' window)
"$RENDERER" console "$CONS_DIR/beat-6c.txt" "$CONSOLE_HDR" "$WORK_DIR/c6c.png"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B6_CLIP" -loop 1 -t 7.0 -i "$WORK_DIR/c6c.png" \
  -filter_complex "[0:v]trim=9.85:16.85,setpts=PTS-STARTPTS,fps=25,split=2[main][src];[main]crop=1280:1080:0:0[left];[src]crop=174:44:1714:22[chip];[left][chip]overlay=1092:22[leftc];[1:v]fps=25,scale=640:1080,drawbox=x=14:y=152:w=612:h=72:color=0xF5A623:t=4:enable='between(t,0.4,1.9)'[right];[leftc][right]hstack=inputs=2,setsar=1[v]" \
  -map "[v]" -t 7.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-6c.mp4"
add_seg "$WORK_DIR/seg-6c.mp4"
echo "  beat-6c: 7.0s (ss=9.85..16.85, split crop 1280+640 uid-205 confirm)"

# ---- Beat 7a (2:02-2:11, 9.0 s) ----
# 0-3 s full X-ray -> 3-9 s 2.0x zoom on Chain verified (crop=960:540:960:540) + 1.5 s amber outline
B7A_CLIP="$(find_clip 7a)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B7A_CLIP" \
  -filter_complex "[0:v]trim=1.2:10.2,setpts=PTS-STARTPTS,fps=25,split=2[a][b];[a]trim=0:3.0,setpts=PTS-STARTPTS,setsar=1[a1];[b]trim=3.0:9.0,setpts=PTS-STARTPTS,crop=960:540:960:540,scale=1920:1080:flags=lanczos,drawbox=x=1260:y=735:w=570:h=130:color=0xF5A623:t=4:enable='lt(t,1.5)',setsar=1[b1];[a1][b1]concat=n=2:v=1:a=0[v]" \
  -map "[v]" -t 9.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-7a.mp4"
add_seg "$WORK_DIR/seg-7a.mp4"
echo "  beat-7a: 9.0s (3s full -> 6s 2.0x Chain verified zoom)"

# ---- Beat 7b (2:11-2:22, 11.0 s) ----
# 0-2 s full X-ray -> 2-10.5 s 1.5x zoom on red #141 ticket + Copy edit caught (crop=1280:720:640:360) + 1.5 s amber outline -> 10.5-11 s full
B7B_CLIP="$(find_clip 7b)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B7B_CLIP" \
  -filter_complex "[0:v]trim=1.0:12.0,setpts=PTS-STARTPTS,fps=25,split=3[a][b][c];[a]trim=0:2.0,setpts=PTS-STARTPTS,setsar=1[a1];[b]trim=2.0:10.5,setpts=PTS-STARTPTS,crop=1280:720:640:360,scale=1920:1080:flags=lanczos,drawbox=x=20:y=820:w=475:h=160:color=0xF5A623:t=4:enable='lt(t,1.5)',setsar=1[b1];[c]trim=10.5:11.0,setpts=PTS-STARTPTS,setsar=1[c1];[a1][b1][c1]concat=n=3:v=1:a=0[v]" \
  -map "[v]" -t 11.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-7b.mp4"
add_seg "$WORK_DIR/seg-7b.mp4"
echo "  beat-7b: 11.0s (2s full -> 8.5s 1.5x tamper #141 zoom)"

# ---- Beat 8 (2:22-2:42, 20.0 s; +2 s headroom, NEVER shows '· stale') ----
# r2 beat-8.webm: rejection at +2.63s, fresh I1 arrives at +9.11s, stale at +16.36s.
# Use +0.5..+16.1s (15.6s real) + 1.4s pre-hold + 3.0s clean hold at +16.1s (fresh I1 + rejection) = 20.0s!
# 0-3.5 s full X-ray -> 3.5-18.5 s 1.71x zoom (crop=1120:630:380:410) + 1.5 s amber outline -> 18.5-20 s full
B8_CLIP="$(find_clip 8)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B8_CLIP" \
  -filter_complex "[0:v]trim=0.5:16.1,setpts=PTS-STARTPTS,fps=25,tpad=start_mode=clone:start_duration=1.4:stop_mode=clone:stop_duration=3.2,trim=0:20.0,setpts=PTS-STARTPTS,split=3[a][b][c];[a]trim=0:3.5,setpts=PTS-STARTPTS,setsar=1[a1];[b]trim=3.5:18.5,setpts=PTS-STARTPTS,crop=1120:630:380:410,scale=1920:1080:flags=lanczos,drawbox=x=1040:y=460:w=790:h=340:color=0xF5A623:t=4:enable='between(t,0.3,1.8)',setsar=1[b1];[c]trim=18.5:20.0,setpts=PTS-STARTPTS,setsar=1[c1];[a1][b1][c1]concat=n=3:v=1:a=0[v]" \
  -map "[v]" -t 20.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-8.mp4"
add_seg "$WORK_DIR/seg-8.mp4"
echo "  beat-8: 20.0s (ss=0.5..16.1 fresh window, 1.71x zoom on AI I1 + rejection, 0 stale)"

# ---- Beat 9 (2:42-2:46, 4.0 s; fade out last 0.4 s into end card) ----
# ss=1.65 (past +1.51s X-toggle, zero flash)
B9_CLIP="$(find_clip 9)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B9_CLIP" \
  -vf "trim=1.65:5.65,setpts=PTS-STARTPTS,fps=25,fade=t=out:st=3.6:d=0.4:color=0x0B0E11,setsar=1" \
  -t 4.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-9.mp4"
add_seg "$WORK_DIR/seg-9.mp4"
echo "  beat-9: 4.0s (ss=1.65, Screen Proof close + 0.4s fade-out)"

# ---- End card (2:46-2:51, 5.0 s; 0.5 s fade-in from #0B0E11) ----
"$RENDERER" endcard "$REPO_URL" "$WORK_DIR/endcard.png"
ffmpeg -y -hide_banner -loglevel error \
  -loop 1 -t 5.0 -i "$WORK_DIR/endcard.png" \
  -vf "fps=25,scale=1920:1080,fade=t=in:st=0:d=0.5:color=0x0B0E11,setsar=1" \
  -t 5.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-endcard.mp4"
add_seg "$WORK_DIR/seg-endcard.mp4"

# Also build a captioned endcard variant so 'Open source, MIT licensed.' renders cleanly 0.5..3.4 s
"$RENDERER" caption bottom "$WORK_DIR/cap-final.png" "Open source, MIT licensed."
ffmpeg -y -hide_banner -loglevel error \
  -loop 1 -t 5.0 -i "$WORK_DIR/endcard.png" -i "$WORK_DIR/cap-final.png" \
  -filter_complex "[0:v]fps=25,scale=1920:1080,fade=t=in:st=0:d=0.5:color=0x0B0E11[bg];[bg][1:v]overlay=0:0:eof_action=repeat:shortest=0:enable='between(t,0.5,3.4)',setsar=1[v]" \
  -map "[v]" -t 5.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-endcard-cap.mp4"
echo "  endcard: 5.0s (dark MIT card + 0.5s fade-in, total 171.0s = 2:51)"

# Concatenate all 25 fps video segments (base_video for voice cut; base_video_cap uses captioned endcard)
BASE_VIDEO="$WORK_DIR/base_video.mp4"
ffmpeg -y -hide_banner -loglevel error \
  -f concat -safe 0 -i "$CONCAT_LIST" \
  -c copy "$BASE_VIDEO"

CONCAT_CAP="$WORK_DIR/video_concat_cap.txt"
sed "s|seg-endcard.mp4|seg-endcard-cap.mp4|g" "$CONCAT_LIST" > "$CONCAT_CAP"
BASE_VIDEO_CAP="$WORK_DIR/base_video_cap.mp4"
ffmpeg -y -hide_banner -loglevel error \
  -f concat -safe 0 -i "$CONCAT_CAP" \
  -c copy "$BASE_VIDEO_CAP"

# ---- Audio track: 9 beats (total 171.0 s), silence-trimmed, <=1.08x fit, 2-pass loudnorm (-16 LUFS, TP -1.5 dB) ----
VOICE_BEATS=("1:20" "2:20" "3:25" "4:25" "5:16" "6:16" "7:20" "8:20" "9:9")
AUDIO_LIST="$WORK_DIR/audio_concat.txt"
: > "$AUDIO_LIST"
VO_FOUND=0

echo "[edit2] Building audio track from $VO_DIR..."
for entry in "${VOICE_BEATS[@]}"; do
  IFS=':' read -r bnum bdur <<< "$entry"
  aseg="$WORK_DIR/aud-${bnum}.wav"
  if vfile="$(find_vo "$bnum")"; then
    VO_FOUND=$((VO_FOUND + 1))
    # Trim up to 1 s lead & tail silence first
    trimmed="$WORK_DIR/vo-trim-${bnum}.wav"
    ffmpeg -y -hide_banner -loglevel error \
      -i "$vfile" \
      -af "highpass=f=80,silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,aresample=48000,aformat=channel_layouts=stereo" \
      "$trimmed"
    vdur="$(probe_duration "$trimmed")"
    read -r tempo warn <<< "$(python3 -c "
vd=float('$vdur'); bd=float('$bdur')
if vd <= bd or vd <= 0:
    print('1.0000 0')
else:
    r = vd / bd
    print(('1.0800 1') if r > 1.08 else f'{r:.4f} 0')
")"
    if [[ "$warn" -eq 1 ]]; then
      echo "  [WARN] beat-${bnum} trimmed voice (${vdur}s) > 1.08x of ${bdur}s; capped at 1.08x." >&2
    fi
    fade_out_st="$(python3 -c "print(f'{max(0.0, float($bdur)-0.015):.3f}')")"
    if [[ "$tempo" == "1.0000" ]]; then
      af="afade=t=in:st=0:d=0.01,apad=whole_dur=${bdur},atrim=0:${bdur},afade=t=out:st=${fade_out_st}:d=0.01"
    else
      af="atempo=${tempo},afade=t=in:st=0:d=0.01,apad=whole_dur=${bdur},atrim=0:${bdur},afade=t=out:st=${fade_out_st}:d=0.01"
    fi
    ffmpeg -y -hide_banner -loglevel error -i "$trimmed" -af "$af" "$aseg"
    echo "  audio beat-${bnum}: voice (${vdur}s trimmed -> ${bdur}s, tempo=${tempo}x)"
  else
    ffmpeg -y -hide_banner -loglevel error \
      -f lavfi -i "anullsrc=r=48000:cl=stereo" -t "$bdur" "$aseg"
  fi
  echo "file '$aseg'" >> "$AUDIO_LIST"
done

RAW_AUDIO="$WORK_DIR/raw_audio.wav"
ffmpeg -y -hide_banner -loglevel error \
  -f concat -safe 0 -i "$AUDIO_LIST" -c:a pcm_s16le "$RAW_AUDIO"

FULL_AUDIO="$WORK_DIR/full_audio.m4a"
if [[ "$VO_FOUND" -gt 0 ]]; then
  echo "[edit2] Running two-pass loudnorm (I=-16 LUFS, TP=-1.5 dB, LRA=11)..."
  STATS="$(ffmpeg -hide_banner -i "$RAW_AUDIO" -af "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json" -f null - 2>&1)"
  LN_FILTER="$(python3 - "$STATS" <<'PYEOF'
import json, re, sys
m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", sys.argv[1], re.S)
if not m:
    print("loudnorm=I=-16:TP=-1.5:LRA=11")
else:
    d = json.loads(m.group(0))
    print(
        f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={d['input_i']}:measured_TP={d['input_tp']}:"
        f"measured_LRA={d['input_lra']}:measured_thresh={d['input_thresh']}:offset={d['target_offset']}:linear=true"
    )
PYEOF
)"
  ffmpeg -y -hide_banner -loglevel error \
    -i "$RAW_AUDIO" -af "$LN_FILTER" -ar 48000 -ac 2 -c:a aac -b:a 192k "$FULL_AUDIO"
else
  echo "  (no voice files in $VO_DIR -> silent 48 kHz stereo AAC track)"
  ffmpeg -y -hide_banner -loglevel error \
    -i "$RAW_AUDIO" -ar 48000 -ac 2 -c:a aac -b:a 192k "$FULL_AUDIO"
fi

# 1. Clean voice cut (no burned-in captions)
if [[ "$CAPTIONS_ONLY" -eq 0 ]]; then
  ffmpeg -y -hide_banner -loglevel error \
    -i "$BASE_VIDEO" -i "$FULL_AUDIO" \
    -map 0:v:0 -map 1:a:0 \
    -c:v copy -c:a copy -movflags +faststart \
    "$OUT_VOICE"
  echo "[edit2] Wrote $OUT_VOICE"
fi

# 2. Captions cut (positioned captions from parse_captions.py)
if [[ "$NO_CAPTIONS" -eq 0 ]]; then
  echo "[edit2] Rendering positioned captions..."
  CUES_JSON="$WORK_DIR/cues.json"
  python3 "$SCRIPT_DIR/parse_captions.py" "$VOICEOVER_MD" 1.0 > "$CUES_JSON"

  python3 - "$CUES_JSON" "$WORK_DIR" "$RENDERER" "$BASE_VIDEO_CAP" "$FULL_AUDIO" "$OUT_CAPTIONS" <<'PYEOF'
import json, subprocess, sys
from pathlib import Path

# Cues >= 166.0 s ('Open source, MIT licensed.') are already rendered on seg-endcard-cap.mp4
cues = [c for c in json.loads(Path(sys.argv[1]).read_text()) if c["start"] < 166.0]
work = Path(sys.argv[2])
renderer = sys.argv[3]
base_video = sys.argv[4]
full_audio = sys.argv[5]
out_mp4 = sys.argv[6]

cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", base_video, "-i", full_audio]
filters = []
for idx, cue in enumerate(cues):
    png = work / f"cap-{idx}.png"
    subprocess.run([renderer, "caption", cue["pos"], str(png), *cue["lines"]], check=True)
    cmd.extend(["-i", str(png)])

prev = "[0:v]"
for idx, cue in enumerate(cues):
    in_idx = idx + 2
    nxt = f"[v{idx}]"
    filters.append(
        f"{prev}[{in_idx}:v]overlay=0:0:eof_action=repeat:shortest=0:enable='between(t,{cue['start']},{cue['end']})'{nxt}"
    )
    prev = nxt

cmd.extend([
    "-filter_complex", ";".join(filters),
    "-map", prev,
    "-map", "1:a:0",
    "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "25",
    "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
    "-c:a", "copy", "-movflags", "+faststart",
    out_mp4,
])
subprocess.run(cmd, check=True)
PYEOF
  echo "[edit2] Wrote $OUT_CAPTIONS"
fi

verify_mp4() {
  local f="$1"
  local info dur
  info="$(ffprobe -v error -show_entries format=duration -show_entries stream=codec_name,width,height,r_frame_rate,color_primaries -of compact "$f")"
  dur="$(probe_duration "$f")"
  python3 -c "
d = float('$dur')
assert d <= 175.0, f'Duration {d:.2f}s exceeds 2:55 (175s) limit!'
print(f'[verify] $f: {d:.2f}s (<= 175s PASS)')
"
  echo "  $info"
}

[[ "$CAPTIONS_ONLY" -eq 0 ]] && verify_mp4 "$OUT_VOICE"
[[ "$NO_CAPTIONS" -eq 0 ]] && verify_mp4 "$OUT_CAPTIONS"

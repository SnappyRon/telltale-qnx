#!/usr/bin/env bash
# Telltale 3-minute demo video edit pipeline v3 (ffmpeg, 25 fps, bt709, zero third-party assets).
#
# Implements VIDEO-REVIEW-v2.md:
#   1) Cue-driven voice placement (voice_align.py: silencedetect sentence split, cue_start - 0.3 s
#      J-cuts, 10 ms afade, two-pass loudnorm -16 LUFS / TP -1.5 dB; silent AAC if no VO files)
#   2) Eased smoothstep + log-space zooms (scale=3840:2160 + zoompan, all 16:9, max 2.09x)
#      with multi-stage direction fixes (Z2 merged, Z4 A->B, Z5 A->B->C, Z6 A->B, Z7->Z8 pull-left, Z9 A->B)
#   3) 10 s illustrated Beat 0 cold open (original ffmpeg shapes, ILLUSTRATION label, NYT source tag,
#      "Who else can see your car?", 0.5 s xfade into Beat 1) + review trims -> total 170.7 s (<= 175 s)
#   4) Beat 1 real QNX uname + pidin priority table (40f/35f/30f/20f/10o) + eased prio box;
#      retarged 1.5 s outline boxes 0.2 s after zoom settles; fixed 6b console box (y=138:h=96)
#   5) 7b->8 0.3 s xfade, Beat 9 cursor delogo, 2.5 s lower-left Demo reset badge,
#      duplicate end caption dropped, <REPO_URL> placeholder variable.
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
    --no-captions)   NO_CAPTIONS=1; shift ;;
    --captions-only) CAPTIONS_ONLY=1; shift ;;
    -h|--help)
      sed -n '2,15p' "$0"
      echo "Flags: --capture-dir DIR --vo-dir DIR --out-dir DIR --out-captions FILE --out-voice FILE --repo-url URL --clip-beat8 FILE --no-captions --captions-only"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

for bin in ffmpeg ffprobe python3 swiftc; do
  command -v "$bin" >/dev/null 2>&1 || { echo "Missing required tool: $bin" >&2; exit 1; }
done

mkdir -p "$OUT_DIR"
[[ -n "$OUT_CAPTIONS" ]] || OUT_CAPTIONS="$OUT_DIR/telltale-captions-v3.mp4"
[[ -n "$OUT_VOICE" ]] || OUT_VOICE="$OUT_DIR/telltale-voice-v3.mp4"

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/telltale-edit3.XXXXXX")"
trap 'rm -rf "$WORK_DIR"' EXIT

RENDERER="$WORK_DIR/render_graphics"
echo "[edit3] Compiling macOS CoreGraphics helper..."
swiftc -O "$SCRIPT_DIR/render_graphics.swift" -o "$RENDERER"

CONS_DIR="$WORK_DIR/console"
python3 "$SCRIPT_DIR/prep_console.py" "$CAPTURE_DIR" "$CONS_DIR"

ENC_FLAGS=(-c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -r 25 -video_track_timescale 12800 -x264-params colorprim=bt709:transfer=bt709:colormatrix=bt709 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv -an)
CONSOLE_HDR="QNX 8.0 · ssh shell (captured output, target C)"

zp_expr() {
  python3 "$SCRIPT_DIR/zp_helper.py" "$1"
}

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

probe_duration() {
  ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$1" 2>/dev/null || echo "0"
}

CONCAT_LIST="$WORK_DIR/video_concat.txt"
: > "$CONCAT_LIST"
add_seg() { echo "file '$1'" >> "$CONCAT_LIST"; }

echo "[edit3] Building Beat 0 cold open + 25 fps eased segments from $CAPTURE_DIR..."

# ---- Beat 0 (0:00.0 - 0:10.5, xfade 0.5 s into Beat 1a at 10.0 s) ----
python3 "$SCRIPT_DIR/render_beat0.py" "$RENDERER" "$WORK_DIR" "$WORK_DIR/seg-0.mp4" 10.5
echo "  beat-0: 10.5s (illustrated cold open -> 0.5s xfade into Beat 1)"

# ---- Beat 1a (0:10.0 - 0:17.0, 7.0 s: split uname+pidin prio + prio box 2.5..4.0 s) ----
B1_CLIP="$(find_clip 1)"
"$RENDERER" console "$CONS_DIR/beat-1-pidin.txt" "$CONSOLE_HDR" "$WORK_DIR/c1a.png"
"$RENDERER" console "$CONS_DIR/beat-1-devs.txt"  "$CONSOLE_HDR" "$WORK_DIR/c1b.png"

ffmpeg -y -hide_banner -loglevel error \
  -i "$B1_CLIP" -loop 1 -t 7.0 -i "$WORK_DIR/c1a.png" \
  -filter_complex "[0:v]trim=0.5:7.5,setpts=PTS-STARTPTS,fps=25,split=2[main][src];[main]crop=1280:1080:0:0[left];[src]crop=174:44:1714:22[chip];[left][chip]overlay=1092:22[leftc];[1:v]fps=25,scale=640:1080,drawbox=x=270:y=220:w=52:h=260:color=0xF5A623:t=4:enable='between(t,2.5,4.0)'[right];[leftc][right]hstack=inputs=2,setsar=1[v]" \
  -map "[v]" -t 7.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-1a.mp4"

# Cross-fade Beat 0 (10.5 s) into Beat 1a (7.0 s) -> 17.0 s combined (0:00.0 - 0:17.0)
ffmpeg -y -hide_banner -loglevel error \
  -i "$WORK_DIR/seg-0.mp4" -i "$WORK_DIR/seg-1a.mp4" \
  -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.5:offset=10.0,setsar=1[v]" \
  -map "[v]" -t 17.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-0-1a.mp4"
add_seg "$WORK_DIR/seg-0-1a.mp4"
echo "  beat-0+1a: 17.0s (0-10 cold open, 0.5s xfade, 10-17 split uname+pidin prio)"

# ---- Beat 1b (0:17.0 - 0:21.0, 4.0 s: split /dev/* + box 1.8..3.3 s) ----
ffmpeg -y -hide_banner -loglevel error \
  -i "$B1_CLIP" -loop 1 -t 4.0 -i "$WORK_DIR/c1b.png" \
  -filter_complex "[0:v]trim=7.5:11.5,setpts=PTS-STARTPTS,fps=25,split=2[main][src];[main]crop=1280:1080:0:0[left];[src]crop=174:44:1714:22[chip];[left][chip]overlay=1092:22[leftc];[1:v]fps=25,scale=640:1080,drawbox=x=14:y=218:w=612:h=316:color=0xF5A623:t=4:enable='between(t,1.8,3.3)'[right];[leftc][right]hstack=inputs=2,setsar=1[v]" \
  -map "[v]" -t 4.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-1b.mp4"
add_seg "$WORK_DIR/seg-1b.mp4"
echo "  beat-1b: 4.0s (17-21 split /dev/*)"

# ---- Beat 1c (0:21.0 - 0:27.0, 6.0 s: Z1 wide -> eased 0.2..0.7 to (0,0,1280) 1.5x, excludes mode bar) ----
ZP_Z1="$(zp_expr '{"kf":[[0.2,0.5,[0,0,1280]]]}')"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B1_CLIP" \
  -vf "trim=11.5:17.5,setpts=PTS-STARTPTS,fps=25,${ZP_Z1},setsar=1" \
  -t 6.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-1c.mp4"
add_seg "$WORK_DIR/seg-1c.mp4"
echo "  beat-1c: 6.0s (21-27 Z1 eased 1.5x tiles)"

# ---- Beat 2a (0:27.0 - 0:32.5, 5.5 s: discovery findings close-up, BT + Port boxes) ----
B2A_CLIP="$(find_clip 2a)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B2A_CLIP" \
  -vf "trim=2.5:8.0,setpts=PTS-STARTPTS,fps=25,crop=980:551:940:80,scale=1920:1080:flags=lanczos,drawbox=x=735:y=500:w=1075:h=100:color=0xF5A623:t=4:enable='between(t,0.5,2.0)',drawbox=x=735:y=625:w=1075:h=100:color=0xF5A623:t=4:enable='between(t,2.3,3.8)',setsar=1" \
  -t 5.5 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-2a.mp4"
add_seg "$WORK_DIR/seg-2a.mp4"
echo "  beat-2a: 5.5s (27-32.5 discovery findings 1.96x + BT/Port row boxes)"

# ---- Beat 2b (0:32.5 - 0:38.0, 5.5 s: block uid 271 action + <=1.5 s hold on BLOCKED) ----
B2B_CLIP="$(find_clip 2b)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B2B_CLIP" \
  -vf "trim=1.65:6.35,setpts=PTS-STARTPTS,fps=25,tpad=start_mode=clone:start_duration=0.8,trim=0:5.5,setpts=PTS-STARTPTS,crop=960:540:0:168,scale=1920:1080:flags=lanczos,drawbox=x=516:y=386:w=180:h=64:color=0xF5A623:t=4:enable='between(t,4.0,5.4)',setsar=1" \
  -t 5.5 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-2b.mp4"
add_seg "$WORK_DIR/seg-2b.mp4"
echo "  beat-2b: 5.5s (32.5-38.0 uid 271 block + <=1.5s BLOCKED hold; Beat 2 total 11.0s)"

# ---- Beat 3a (0:46.0 - 0:57.0, 11.0 s: full Screen + Proof card box 6.5..8.0) ----
B3A_CLIP="$(find_clip 3a)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B3A_CLIP" \
  -vf "trim=1.65:12.65,setpts=PTS-STARTPTS,fps=25,drawbox=x=1295:y=108:w=594:h=270:color=0xF5A623:t=4:enable='between(t,6.5,8.0)',setsar=1" \
  -t 11.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-3a.mp4"
add_seg "$WORK_DIR/seg-3a.mp4"
echo "  beat-3a: 11.0s (46-57 full Screen + Proof card box)"

# ---- Beat 3b (0:57.0 - 1:09.0, 12.0 s: Z4 A (510,180,960) -> B (960,100,960) -> wide) ----
B3B_CLIP="$(find_clip 3b)"
ZP_Z4="$(zp_expr '{"kf":[[1.2,0.5,[510,180,960]],[5.6,0.6,[960,100,960]],[10.8,0.6,[0,0,1920]]]}')"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B3B_CLIP" \
  -vf "trim=1.65:13.65,setpts=PTS-STARTPTS,fps=25,${ZP_Z4},drawbox=x=0:y=30:w=270:h=115:color=0x0B0E11:t=fill:enable='between(t,6.0,11.0)',drawbox=x=505:y=372:w=290:h=80:color=0xF5A623:t=4:enable='between(t,1.9,3.4)',drawbox=x=1110:y=420:w=700:h=100:color=0xF5A623:t=4:enable='between(t,6.4,7.9)',setsar=1" \
  -t 12.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-3b.mp4"
add_seg "$WORK_DIR/seg-3b.mp4"
echo "  beat-3b: 12.0s (57-69 Z4 A->B FD REVOKED + attempts)"

# ---- Beat 4a (1:01.0 - 1:17.0, 16.0 s: Z5 A crashd/pulse -> B fixed crop SOS timings, NO zoom-out + QEMU emulated) ----
B4A_CLIP="$(find_clip 4a)"
"$RENDERER" badge 40 40 F5A623 "QEMU emulated" "$WORK_DIR/qemu_badge.png"
ZP_Z5="$(zp_expr '{"kf":[[3.0,0.5,[500,330,1120]],[6.6,0.6,[1000,70,920]]]}')"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B4A_CLIP" -i "$WORK_DIR/qemu_badge.png" \
  -filter_complex "[0:v]trim=0.5:14.7,setpts=PTS-STARTPTS,fps=25,tpad=start_mode=clone:start_duration=1.8,trim=0:16.0,setpts=PTS-STARTPTS,${ZP_Z5},drawbox=x=0:y=80:w=1040:h=140:color=0x0B0E11:t=fill:enable='gte(t,7.0)',drawbox=x=1075:y=470:w=775:h=170:color=0xF5A623:t=4:enable='between(t,10.5,12.0)'[base];[base][1:v]overlay=0:0:eof_action=repeat:shortest=0:enable='gte(t,7.2)',setsar=1[v]" \
  -map "[v]" -t 16.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-4a.mp4"
add_seg "$WORK_DIR/seg-4a.mp4"
echo "  beat-4a: 16.0s (61-77 Z5 A->B fixed crop 144us/415us/CLOUD STILL CUT OFF, no zoom-out + QEMU emulated)"

# ---- Beat 4b (1:25.0 - 1:31.0, 6.0 s: full Screen SOS) ----
B4B_CLIP="$(find_clip 4b)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B4B_CLIP" \
  -vf "trim=1.65:7.65,setpts=PTS-STARTPTS,fps=25,setsar=1" \
  -t 6.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-4b.mp4"
add_seg "$WORK_DIR/seg-4b.mp4"
echo "  beat-4b: 6.0s (85-91 full Screen SOS)"

# ---- Beat 5 (1:31.0 - 1:47.0, 16.0 s: Z6 A locd pid+chip -> B 4-step card -> wide) ----
B5_CLIP="$(find_clip 5)"
ZP_Z6="$(zp_expr '{"kf":[[4.2,0.5,[500,180,960]],[8.8,0.6,[960,330,960]],[14.6,0.6,[0,0,1920]]]}')"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B5_CLIP" \
  -vf "trim=1.65:15.85,setpts=PTS-STARTPTS,fps=25,tpad=start_mode=clone:start_duration=1.8,trim=0:16.0,setpts=PTS-STARTPTS,${ZP_Z6},drawbox=x=56:y=190:w=465:h=120:color=0xF5A623:t=4:enable='between(t,4.9,6.4)',drawbox=x=1110:y=490:w=700:h=180:color=0xF5A623:t=4:enable='between(t,9.6,11.1)',setsar=1" \
  -t 16.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-5.mp4"
add_seg "$WORK_DIR/seg-5.mp4"
echo "  beat-5: 16.0s (91-107 Z6 A->B locd pid respawn -> 4-step card)"

# ---- Beat 6a (1:47.0 - 1:51.0, 4.0 s: Take 2 start + 2.5 s lower-left Demo reset badge) ----
B6_CLIP="$(find_clip 6a)"
"$RENDERER" banner "Demo reset · same QNX 8.0 target" "$WORK_DIR/reset_banner.png"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B6_CLIP" -i "$WORK_DIR/reset_banner.png" \
  -filter_complex "[0:v]trim=1.2:5.2,setpts=PTS-STARTPTS,fps=25[base];[base][1:v]overlay=0:0:eof_action=repeat:shortest=0:enable='lt(t,2.5)',setsar=1[v]" \
  -map "[v]" -t 4.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-6a.mp4"
add_seg "$WORK_DIR/seg-6a.mp4"
echo "  beat-6a: 4.0s (107-111 Screen held + 2.5s lower-left Demo reset badge)"

# ---- Beat 6b (1:51.0 - 1:56.0, 5.0 s: split + fixed console box y=138:h=96) ----
"$RENDERER" console "$CONS_DIR/beat-6b.txt" "$CONSOLE_HDR" "$WORK_DIR/c6b.png"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B6_CLIP" -loop 1 -t 5.0 -i "$WORK_DIR/c6b.png" \
  -filter_complex "[0:v]trim=5.45:9.85,setpts=PTS-STARTPTS,fps=25,tpad=stop_mode=clone:stop_duration=0.7,trim=0:5.0,split=2[main][src];[main]crop=1280:1080:0:0[left];[src]crop=174:44:1714:22[chip];[left][chip]overlay=1092:22[leftc];[1:v]fps=25,scale=640:1080,drawbox=x=14:y=138:w=612:h=96:color=0xF5A623:t=4:enable='between(t,0.5,2.0)'[right];[leftc][right]hstack=inputs=2,setsar=1[v]" \
  -map "[v]" -t 5.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-6b.mp4"
add_seg "$WORK_DIR/seg-6b.mp4"
echo "  beat-6b: 5.0s (111-116 split uid-200 refused, fixed box y=138:h=96)"

# ---- Beat 6c (1:56.0 - 2:03.0, 7.0 s: split uid-205 confirm, gated to first Sharing frame at +0.40 s) ----
"$RENDERER" console "$CONS_DIR/beat-6c.txt" "$CONSOLE_HDR" "$WORK_DIR/c6c.png"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B6_CLIP" -loop 1 -t 7.0 -i "$WORK_DIR/c6b.png" -i "$WORK_DIR/c6c.png" \
  -filter_complex "[0:v]trim=9.85:16.85,setpts=PTS-STARTPTS,fps=25,split=2[main][src];[main]crop=1280:1080:0:0[left];[src]crop=174:44:1714:22[chip];[left][chip]overlay=1092:22[leftc];[1:v]fps=25,scale=640:1080[rbase];[2:v]scale=640:1080[rconf];[rbase][rconf]overlay=0:0:eof_action=repeat:shortest=0:enable='gte(t,0.40)',drawbox=x=14:y=152:w=612:h=72:color=0xF5A623:t=4:enable='between(t,0.6,2.1)'[right];[leftc][right]hstack=inputs=2,setsar=1[v]" \
  -map "[v]" -t 7.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-6c.mp4"
add_seg "$WORK_DIR/seg-6c.mp4"
echo "  beat-6c: 7.0s (116-123 split uid-205 confirm gated at +0.40s)"

# ---- Beat 7a (2:03.0 - 2:12.0, 9.0 s: Z7 eased to (880,495,1040) 1.85x, NO pull-out -> flows into Z8) ----
B7A_CLIP="$(find_clip 7a)"
ZP_Z7="$(zp_expr '{"kf":[[2.7,0.5,[880,495,1040]]]}')"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B7A_CLIP" \
  -vf "trim=1.2:10.2,setpts=PTS-STARTPTS,fps=25,${ZP_Z7},drawbox=x=1335:y=770:w=520:h=120:color=0xF5A623:t=4:enable='between(t,3.4,4.9)',setsar=1" \
  -t 9.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-7a.mp4"
add_seg "$WORK_DIR/seg-7a.mp4"
echo "  beat-7a: 9.0s (123-132 Z7 eased 1.85x Chain verified, holds into Z8)"

# ---- Beat 7b (2:04.0 - 2:15.0, 11.0 s + side-by-side tamper card) + 0.3 s xfade -> Beat 8 (2:14.7 - 2:25.2, 10.5 s) ----
B7B_CLIP="$(find_clip 7b)"
"$RENDERER" tamper_sbs "Edited copy · mismatch at #141" "Live chain · 145 entries intact" "$WORK_DIR/tamper_sbs.png"
ZP_Z8="$(zp_expr '{"start":[880,495,1040],"kf":[[0.3,0.6,[640,360,1280]],[10.2,0.6,[0,0,1920]]]}')"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B7B_CLIP" -i "$WORK_DIR/tamper_sbs.png" \
  -filter_complex "[0:v]trim=1.0:12.0,setpts=PTS-STARTPTS,fps=25,${ZP_Z8},drawbox=x=20:y=820:w=475:h=160:color=0xF5A623:t=4:enable='between(t,1.8,3.3)'[base];[base][1:v]overlay=0:0:eof_action=repeat:shortest=0:enable='between(t,5.7,10.2)',setsar=1[v]" \
  -map "[v]" -t 11.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-7b.mp4"

# Beat 8: 4.0 s red rejected candidate -> straight cut -> 11.0 s steady close-up on I1 row (boxed + Gemini badge)
B8_CLIP="$(find_clip 8)"
"$RENDERER" badge 828 462 52D98F "Gemini answer · accepted by QNX" "$WORK_DIR/gemini_badge.png" 17
ffmpeg -y -hide_banner -loglevel error \
  -i "$B8_CLIP" -i "$WORK_DIR/gemini_badge.png" \
  -filter_complex "[0:v]trim=3.0:7.0,setpts=PTS-STARTPTS,fps=25,crop=1000:562:760:517,scale=1920:1080:flags=lanczos,drawbox=x=428:y=391:w=907:h=312:color=0xF5A623:t=4:enable='between(t,0.4,2.0)',setsar=1[b8a];[0:v]trim=9.5:16.0,setpts=PTS-STARTPTS,fps=25,tpad=stop_mode=clone:stop_duration=4.5,trim=0:11.0,setpts=PTS-STARTPTS,crop=1024:576:376:474,scale=1920:1080:flags=lanczos,drawbox=x=24:y=454:w=1110:h=168:color=0xF5A623:t=4[b8b_box];[b8b_box][1:v]overlay=0:0:eof_action=repeat:shortest=0,setsar=1[b8b];[b8a][b8b]concat=n=2:v=1:a=0[v]" \
  -map "[v]" -t 15.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-8.mp4"

# Join 7b (11.0 s) -> 8 (15.0 s) with 0.3 s cross-fade = 25.7 s combined (2:04.0 - 2:29.7)
ffmpeg -y -hide_banner -loglevel error \
  -i "$WORK_DIR/seg-7b.mp4" -i "$WORK_DIR/seg-8.mp4" \
  -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.3:offset=10.7,setsar=1[v]" \
  -map "[v]" -t 25.7 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-7b-8.mp4"
add_seg "$WORK_DIR/seg-7b-8.mp4"
echo "  beat-7b+8: 25.7s (124-149.7 Z8 + tamper sbs 4.5s, 0.3s xfade, 4s rejected -> straight cut -> 11s I1 boxed + Gemini badge)"

# ---- Beat 9 (2:29.7 - 2:35.7, 6.0 s: delogo cursor over footer + 0.4 s fade-out) ----
B9_CLIP="$(find_clip 9)"
ffmpeg -y -hide_banner -loglevel error \
  -i "$B9_CLIP" \
  -vf "trim=1.65:5.65,setpts=PTS-STARTPTS,fps=25,tpad=stop_mode=clone:stop_duration=2.0,trim=0:6.0,setpts=PTS-STARTPTS,delogo=x=1640:y=1045:w=40:h=30:enable='between(t,0,6)',fade=t=out:st=5.6:d=0.4:color=0x0B0E11,setsar=1" \
  -t 6.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-9.mp4"
add_seg "$WORK_DIR/seg-9.mp4"
echo "  beat-9: 6.0s (149.7-155.7 Screen close + cursor delogo + fade-out)"

# ---- End card (2:35.7 - 2:41.7, 6.0 s: 0.5 s fade-in, duplicate caption dropped) ----
"$RENDERER" endcard "$REPO_URL" "$WORK_DIR/endcard.png"
ffmpeg -y -hide_banner -loglevel error \
  -loop 1 -t 6.0 -i "$WORK_DIR/endcard.png" \
  -vf "fps=25,scale=1920:1080,fade=t=in:st=0:d=0.5:color=0x0B0E11,setsar=1" \
  -t 6.0 "${ENC_FLAGS[@]}" "$WORK_DIR/seg-endcard.mp4"
add_seg "$WORK_DIR/seg-endcard.mp4"
echo "  endcard: 6.0s (155.7-161.7 dark MIT card + 0.5s fade-in, total ~161.7s = 2:41.7)"

# Concatenate all segments cleanly via concat filter (eliminates any xfade/zoompan timescale drift)
BASE_VIDEO="$WORK_DIR/base_video.mp4"
python3 - "$CONCAT_LIST" "$BASE_VIDEO" <<'PYEOF'
import re, subprocess, sys
from pathlib import Path

segs = [
    m.group(1)
    for line in Path(sys.argv[1]).read_text().splitlines()
    if (m := re.match(r"^file '(.+)'$", line.strip()))
]
out_mp4 = sys.argv[2]
cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
for s in segs:
    cmd.extend(["-i", s])
parts = [f"[{i}:v]fps=25,setpts=PTS-STARTPTS,setsar=1[s{i}]" for i in range(len(segs))]
inputs = "".join(f"[s{i}]" for i in range(len(segs)))
parts.append(f"{inputs}concat=n={len(segs)}:v=1:a=0[v]")
cmd.extend([
    "-filter_complex", ";".join(parts),
    "-map", "[v]",
    "-c:v", "libx264", "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "25",
    "-video_track_timescale", "12800",
    "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
    "-an", out_mp4,
])
subprocess.run(cmd, check=True)
PYEOF
TOTAL_DUR="$(probe_duration "$BASE_VIDEO")"

# Generate cue table (drives BOTH captions AND cue-aligned voice placement)
CUES_JSON="$WORK_DIR/cues.json"
python3 "$SCRIPT_DIR/parse_captions.py" "$VOICEOVER_MD" 1.0 > "$CUES_JSON"

# ---- Audio: sentence-level cue-aligned placement + two-pass loudnorm (-16 LUFS, TP -1.5 dB) ----
FULL_AUDIO="$WORK_DIR/full_audio.m4a"
echo "[edit3] Building cue-aligned audio track from $VO_DIR (total=${TOTAL_DUR}s)..."
VO_STATS="$(python3 "$SCRIPT_DIR/voice_align.py" --cues "$CUES_JSON" --vo-dir "$VO_DIR" --total-dur "$TOTAL_DUR" --out "$FULL_AUDIO" --work "$WORK_DIR")"
echo "  audio stats: $VO_STATS"

# 1. Clean voice cut (no burned-in captions)
if [[ "$CAPTIONS_ONLY" -eq 0 ]]; then
  ffmpeg -y -hide_banner -loglevel error \
    -i "$BASE_VIDEO" -i "$FULL_AUDIO" \
    -map 0:v:0 -map 1:a:0 \
    -c:v copy -c:a copy -movflags +faststart \
    "$OUT_VOICE"
  echo "[edit3] Wrote $OUT_VOICE"
fi

# 2. Captions cut
if [[ "$NO_CAPTIONS" -eq 0 ]]; then
  echo "[edit3] Rendering positioned captions..."
  python3 - "$CUES_JSON" "$WORK_DIR" "$RENDERER" "$BASE_VIDEO" "$FULL_AUDIO" "$OUT_CAPTIONS" <<'PYEOF'
import json, subprocess, sys
from pathlib import Path

cues = json.loads(Path(sys.argv[1]).read_text())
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
  echo "[edit3] Wrote $OUT_CAPTIONS"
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

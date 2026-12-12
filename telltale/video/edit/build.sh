#!/usr/bin/env bash
# Telltale 3-minute demo video edit pipeline (ffmpeg, zero third-party assets/logos).
#
# Inputs:
#   CAPTURE_DIR (default: ~/Desktop/telltale-capture) -> beat-*.webm, beat-*.console.txt
#   VO_DIR      (default: ~/Desktop/telltale-vo)      -> beat-1.m4a .. beat-9.m4a (optional)
#   VOICEOVER   (default: docs/video/VOICEOVER.md)    -> lower-third captions
#
# Outputs (in OUT_DIR, default: telltale/video/edit/out):
#   telltale-captions.mp4  1920x1080 H.264 + AAC, burned-in captions (<= 2:55)
#   telltale-voice.mp4     1920x1080 H.264 + AAC, clean video without captions (<= 2:55)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

CAPTURE_DIR="${CAPTURE_DIR:-$HOME/Desktop/telltale-capture}"
VO_DIR="${VO_DIR:-$HOME/Desktop/telltale-vo}"
OUT_DIR="${OUT_DIR:-$SCRIPT_DIR/out}"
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
    --repo-url)      REPO_URL="$2"; shift 2 ;;
    --clip-beat8)    CLIP_BEAT8="$2"; shift 2 ;;
    --scale-dur)     SCALE_DUR="$2"; shift 2 ;;
    --no-captions)   NO_CAPTIONS=1; shift ;;
    --captions-only) CAPTIONS_ONLY=1; shift ;;
    -h|--help)
      sed -n '2,15p' "$0"
      echo "Flags: --capture-dir DIR --vo-dir DIR --out-dir DIR --repo-url URL --clip-beat8 FILE --scale-dur F --no-captions --captions-only"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

for bin in ffmpeg ffprobe python3; do
  command -v "$bin" >/dev/null 2>&1 || { echo "Missing required tool: $bin" >&2; exit 1; }
done

mkdir -p "$OUT_DIR"
WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/telltale-edit.XXXXXX")"
trap 'rm -rf "$WORK_DIR"' EXIT

# Check whether ffmpeg has drawtext compiled in; if not (stock Homebrew ffmpeg),
# compile our tiny macOS CoreGraphics/CoreText Swift renderer once.
HAS_DRAWTEXT=0
if ffmpeg -hide_banner -filters 2>/dev/null | grep -q " drawtext "; then
  HAS_DRAWTEXT=1
fi

RENDERER="$WORK_DIR/render_graphics"
if [[ "$HAS_DRAWTEXT" -eq 0 ]]; then
  command -v swiftc >/dev/null 2>&1 || {
    echo "ffmpeg lacks drawtext and swiftc is unavailable; install ffmpeg-full or Xcode CLT." >&2
    exit 1
  }
  echo "[edit] ffmpeg has no drawtext; compiling macOS CoreGraphics helper..."
  swiftc -O "$SCRIPT_DIR/render_graphics.swift" -o "$RENDERER"
fi

# System font fallback when drawtext is available
MONO_FONT="/System/Library/Fonts/SFNSMono.ttf"
[[ -f "$MONO_FONT" ]] || MONO_FONT="/System/Library/Fonts/Menlo.ttc"

scale_sec() {
  python3 -c "print(f'{float($1)*float($SCALE_DUR):.3f}')"
}

find_clip() {
  local id="$1"
  if [[ "$id" == "8" && -n "$CLIP_BEAT8" ]]; then
    if [[ -f "$CLIP_BEAT8" ]]; then
      echo "$CLIP_BEAT8"
      return 0
    elif [[ -f "$CAPTURE_DIR/$CLIP_BEAT8" ]]; then
      echo "$CAPTURE_DIR/$CLIP_BEAT8"
      return 0
    fi
    echo "CLIP_BEAT8 not found: $CLIP_BEAT8" >&2
    return 1
  fi
  local pad="$id"
  [[ "$id" =~ ^[0-9]$ ]] && pad="0$id"
  [[ "$id" =~ ^[0-9][a-z]$ ]] && pad="0$id"
  for name in "beat-${id}.webm" "beat-${pad}.webm" "beat-${id}.mp4" "beat-${pad}.mp4"; do
    if [[ -f "$CAPTURE_DIR/$name" ]]; then
      echo "$CAPTURE_DIR/$name"
      return 0
    fi
  done
  # Support combined beat-6.webm for sub-beats 6a, 6b, 6c
  if [[ "$id" =~ ^6[abc]$ ]]; then
    for name in "beat-6.webm" "beat-06.webm" "beat-6.mp4" "beat-06.mp4"; do
      if [[ -f "$CAPTURE_DIR/$name" ]]; then
        echo "$CAPTURE_DIR/$name"
        return 0
      fi
    done
  fi
  return 1
}

find_console() {
  local id="$1"
  local pad="$id"
  [[ "$id" =~ ^[0-9]$ ]] && pad="0$id"
  [[ "$id" =~ ^[0-9][a-z]$ ]] && pad="0$id"
  for name in "beat-${id}.console.txt" "beat-${pad}.console.txt"; do
    if [[ -f "$CAPTURE_DIR/$name" ]]; then
      echo "$CAPTURE_DIR/$name"
      return 0
    fi
  done
  return 1
}

find_vo() {
  local num="$1"
  local pad="0$num"
  for name in "beat-${num}.m4a" "beat-${pad}.m4a" "beat-${num}.wav" "beat-${pad}.wav" "beat-${num}.mp3"; do
    if [[ -f "$VO_DIR/$name" ]]; then
      echo "$VO_DIR/$name"
      return 0
    fi
  done
  return 1
}

probe_duration() {
  ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$1" 2>/dev/null || echo "0"
}

probe_width() {
  ffprobe -v error -select_streams v:0 -show_entries stream=width -of default=nw=1:nk=1 "$1" 2>/dev/null || echo "1920"
}

render_console_png() {
  local txt="$1" title="$2" out_png="$3"
  if [[ "$HAS_DRAWTEXT" -eq 1 ]]; then
    # Use ffmpeg drawtext directly when available
    ffmpeg -y -hide_banner -loglevel error \
      -f lavfi -i "color=c=0x090B0D:s=640x1080:d=0.1" \
      -vf "drawbox=x=0:y=0:w=2:h=1080:color=0x232B34:t=fill,drawbox=x=2:y=0:w=638:h=56:color=0x11161C:t=fill,drawtext=fontfile=${MONO_FONT}:text='${title}':x=22:y=18:fontsize=15:fontcolor=0x8FA3B8,drawtext=fontfile=${MONO_FONT}:textfile='${txt}':x=20:y=76:fontsize=15:line_spacing=6:fontcolor=0xDCE4EC" \
      -frames:v 1 "$out_png"
  else
    "$RENDERER" console "$txt" "$title" "$out_png"
  fi
}

render_endcard_png() {
  local out_png="$1"
  if [[ "$HAS_DRAWTEXT" -eq 1 ]]; then
    local line="Telltale · built on QNX 8.0 · MIT License · ${REPO_URL}"
    ffmpeg -y -hide_banner -loglevel error \
      -f lavfi -i "color=c=0x0B0E11:s=1920x1080:d=0.1" \
      -vf "drawtext=fontfile=${MONO_FONT}:text='Telltale':x=(w-text_w)/2:y=(h/2)-70:fontsize=56:fontcolor=0xF5F7FA,drawtext=fontfile=${MONO_FONT}:text='${line}':x=(w-text_w)/2:y=(h/2)+18:fontsize=28:fontcolor=0xB8C7D9" \
      -frames:v 1 "$out_png"
  else
    "$RENDERER" endcard "$REPO_URL" "$out_png"
  fi
}

# Exact SHOTLIST.md order (166 s of live beats + 4 s end card = 170 s = 2:50)
# Format: id:dur_s:ss_s:mode:console_title
# Start offsets (ss_s) are aligned to CAPTURE_LOG.md so each beat captures its trigger & result
# (for beat-6.webm, 6c sits inside +9.8..+16.8 s covering the +10.4..+16 s 'Sharing resumed' window).
# If a clip is shorter than ss_s + dur_s (e.g. dummy clips), ss_s automatically clamps to 0.
SHOTS=(
  "1:20:0.5:split1:QNX 8.0 CONSOLE · QEMU AARCH64LE"
  "2a:9:1.5:full:"
  "2b:11:1.2:full:"
  "3a:11:1.2:full:"
  "3b:14:1.2:full:"
  "4a:16:1.0:full:"
  "4b:9:1.2:full:"
  "5:20:1.2:full:"
  "6a:3:1.2:split:QNX 8.0 CONSOLE · IN-CAR CONTROL"
  "6b:4:5.2:split:QNX 8.0 CONSOLE · UID 200 REFUSED"
  "6c:7:9.8:split:QNX 8.0 CONSOLE · UID 205 CONFIRM"
  "7a:9:1.2:full:"
  "7b:11:1.0:full:"
  "8:18:1.0:full:"
  "9:4:1.2:full:"
)

CONCAT_LIST="$WORK_DIR/video_concat.txt"
: > "$CONCAT_LIST"

echo "[edit] Processing beats from $CAPTURE_DIR..."
for spec in "${SHOTS[@]}"; do
  IFS=':' read -r id base_dur base_ss mode ctitle <<< "$spec"
  dur="$(scale_sec "$base_dur")"
  clip="$(find_clip "$id")" || {
    echo "Missing capture clip for beat-${id} in $CAPTURE_DIR" >&2
    exit 1
  }
  out_seg="$WORK_DIR/seg-${id}.mp4"
  in_dur="$(probe_duration "$clip")"
  # Clamp start offset when clip is shorter than base_ss + dur (e.g. dummy test clips)
  ss="$(python3 -c "
in_d=float('$in_dur'); d=float('$dur'); s=float('$base_ss')*float('$SCALE_DUR')
if s + d > in_d + 0.05:
    s = max(0.0, in_d - d)
print(f'{s:.3f}')
")"
  end_t="$(python3 -c "print(f'{float($ss)+float($dur):.3f}')")"
  pad_dur="$(python3 -c "d=float('$ss')+float('$dur')-float('$in_dur'); print(f'{max(0.0, d+0.5):.3f}')")"

  if [[ "$mode" == "split" || "$mode" == "split1" ]]; then
    if ctxt="$(find_console "$id")"; then
      cpng="$WORK_DIR/console-${id}.png"
      render_console_png "$ctxt" "$ctitle" "$cpng"
      in_w="$(probe_width "$clip")"

      if [[ "$mode" == "split1" && "$in_w" -gt 1360 ]]; then
        # SHOTLIST Beat 1: split (1280+640) for first half -> full 1920x1080 Screen for second half
        half="$(python3 -c "print(f'{float($dur)/2.0:.3f}')")"
        mid_t="$(python3 -c "print(f'{float($ss)+float($half):.3f}')")"
        seg_a="$WORK_DIR/seg-${id}a.mp4"
        seg_b="$WORK_DIR/seg-${id}b.mp4"
        ffmpeg -y -hide_banner -loglevel error \
          -i "$clip" -loop 1 -t "$half" -i "$cpng" \
          -filter_complex "[0:v]tpad=stop_mode=clone:stop_duration=${pad_dur},trim=${ss}:${mid_t},setpts=PTS-STARTPTS,fps=30,scale=1280:1080:force_original_aspect_ratio=decrease,pad=1280:1080:(ow-iw)/2:(oh-ih)/2:color=0x0B0E11,setsar=1[left];[1:v]fps=30,scale=640:1080,setsar=1[right];[left][right]hstack=inputs=2[v]" \
          -map "[v]" -t "$half" -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -an "$seg_a"
        ffmpeg -y -hide_banner -loglevel error \
          -i "$clip" \
          -vf "tpad=stop_mode=clone:stop_duration=${pad_dur},trim=${mid_t}:${end_t},setpts=PTS-STARTPTS,fps=30,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x0B0E11,setsar=1" \
          -t "$half" -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -an "$seg_b"
        echo "file '$seg_a'" >> "$CONCAT_LIST"
        echo "file '$seg_b'" >> "$CONCAT_LIST"
        echo "  beat-${id}: ${dur}s (ss=${ss}s..${end_t}s, split 1280+640 -> full 1920, $(basename "$clip"))"
        continue
      else
        ffmpeg -y -hide_banner -loglevel error \
          -i "$clip" -loop 1 -t "$dur" -i "$cpng" \
          -filter_complex "[0:v]tpad=stop_mode=clone:stop_duration=${pad_dur},trim=${ss}:${end_t},setpts=PTS-STARTPTS,fps=30,scale=1280:1080:force_original_aspect_ratio=decrease,pad=1280:1080:(ow-iw)/2:(oh-ih)/2:color=0x0B0E11,setsar=1[left];[1:v]fps=30,scale=640:1080,setsar=1[right];[left][right]hstack=inputs=2[v]" \
          -map "[v]" -t "$dur" -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -an "$out_seg"
        echo "file '$out_seg'" >> "$CONCAT_LIST"
        echo "  beat-${id}: ${dur}s (ss=${ss}s..${end_t}s, split 1280+640, $(basename "$clip"))"
        continue
      fi
    fi
  fi

  # Full 1920x1080 beat
  ffmpeg -y -hide_banner -loglevel error \
    -i "$clip" \
    -vf "tpad=stop_mode=clone:stop_duration=${pad_dur},trim=${ss}:${end_t},setpts=PTS-STARTPTS,fps=30,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x0B0E11,setsar=1" \
    -t "$dur" -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -an "$out_seg"
  echo "file '$out_seg'" >> "$CONCAT_LIST"
  echo "  beat-${id}: ${dur}s (ss=${ss}s..${end_t}s, full 1920x1080, $(basename "$clip"))"
done

# 4 s dark end card
END_DUR="$(scale_sec 4)"
END_PNG="$WORK_DIR/endcard.png"
END_SEG="$WORK_DIR/seg-endcard.mp4"
render_endcard_png "$END_PNG"
ffmpeg -y -hide_banner -loglevel error \
  -loop 1 -t "$END_DUR" -i "$END_PNG" \
  -vf "fps=30,scale=1920:1080,setsar=1" \
  -t "$END_DUR" -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -an "$END_SEG"
echo "file '$END_SEG'" >> "$CONCAT_LIST"
echo "  endcard: ${END_DUR}s (1920x1080 dark MIT card)"

# Concatenate all segments with straight cuts (Take 1 -> Take 2 cut between beat 5 and beat 6a)
BASE_VIDEO="$WORK_DIR/base_video.mp4"
ffmpeg -y -hide_banner -loglevel error \
  -f concat -safe 0 -i "$CONCAT_LIST" \
  -c copy "$BASE_VIDEO"

# Build audio track (9 beats matching VOICEOVER.md; voice if present, else silence)
VOICE_BEATS=("1:20" "2:20" "3:25" "4:25" "5:20" "6:14" "7:20" "8:18" "9:8")
AUDIO_LIST="$WORK_DIR/audio_concat.txt"
: > "$AUDIO_LIST"
VO_FOUND=0

echo "[edit] Building audio track from $VO_DIR..."
for entry in "${VOICE_BEATS[@]}"; do
  IFS=':' read -r bnum bdur_base <<< "$entry"
  bdur="$(scale_sec "$bdur_base")"
  aseg="$WORK_DIR/aud-${bnum}.m4a"
  if vfile="$(find_vo "$bnum")"; then
    VO_FOUND=$((VO_FOUND + 1))
    vdur="$(probe_duration "$vfile")"
    read -r tempo warn <<< "$(python3 -c "
vd=float('$vdur'); bd=float('$bdur')
if vd <= bd or vd <= 0:
    print('1.0000 0')
else:
    r = vd / bd
    if r > 1.08:
        print('1.0800 1')
    else:
        print(f'{r:.4f} 0')
")"
    if [[ "$warn" -eq 1 ]]; then
      echo "  [WARN] beat-${bnum} voice (${vdur}s) exceeds max 8% speed-fit for ${bdur}s; capped at 1.08x and trimmed." >&2
    fi
    if [[ "$tempo" == "1.0000" ]]; then
      af="aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=${bdur},atrim=0:${bdur}"
    else
      af="aresample=48000,aformat=channel_layouts=stereo,atempo=${tempo},apad=whole_dur=${bdur},atrim=0:${bdur}"
    fi
    ffmpeg -y -hide_banner -loglevel error \
      -i "$vfile" -af "$af" -c:a aac -b:a 192k "$aseg"
    echo "  audio beat-${bnum}: voice (${vdur}s -> ${bdur}s, tempo=${tempo}x)"
  else
    ffmpeg -y -hide_banner -loglevel error \
      -f lavfi -i "anullsrc=r=48000:cl=stereo" -t "$bdur" \
      -c:a aac -b:a 192k "$aseg"
  fi
  echo "file '$aseg'" >> "$AUDIO_LIST"
done

FULL_AUDIO="$WORK_DIR/full_audio.m4a"
ffmpeg -y -hide_banner -loglevel error \
  -f concat -safe 0 -i "$AUDIO_LIST" \
  -c:a aac -b:a 192k "$FULL_AUDIO"

if [[ "$VO_FOUND" -eq 0 ]]; then
  echo "  (no voice files in $VO_DIR -> silent AAC track)"
fi

# 1. Output telltale-voice.mp4 (clean video + audio, no burned-in captions)
VOICE_MP4="$OUT_DIR/telltale-voice.mp4"
if [[ "$CAPTIONS_ONLY" -eq 0 ]]; then
  ffmpeg -y -hide_banner -loglevel error \
    -i "$BASE_VIDEO" -i "$FULL_AUDIO" \
    -map 0:v:0 -map 1:a:0 \
    -c:v copy -c:a copy -movflags +faststart -shortest \
    "$VOICE_MP4"
  echo "[edit] Wrote $VOICE_MP4"
fi

# 2. Output telltale-captions.mp4 (burned-in captions from VOICEOVER.md + audio)
CAPTIONS_MP4="$OUT_DIR/telltale-captions.mp4"
if [[ "$NO_CAPTIONS" -eq 0 ]]; then
  echo "[edit] Rendering lower-third captions from $VOICEOVER_MD..."
  CUES_JSON="$WORK_DIR/cues.json"
  python3 "$SCRIPT_DIR/parse_captions.py" "$VOICEOVER_MD" "$SCALE_DUR" > "$CUES_JSON"

  # Render each cue PNG and build ffmpeg overlay filtergraph
  CAP_ARGS_FILE="$WORK_DIR/cap_cmd.py"
  python3 - "$CUES_JSON" "$WORK_DIR" "$RENDERER" "$HAS_DRAWTEXT" "$MONO_FONT" "$BASE_VIDEO" "$FULL_AUDIO" "$CAPTIONS_MP4" <<'PYEOF'
import json, subprocess, sys
from pathlib import Path

cues = json.loads(Path(sys.argv[1]).read_text())
work = Path(sys.argv[2])
renderer = sys.argv[3]
has_drawtext = sys.argv[4] == "1"
mono_font = sys.argv[5]
base_video = sys.argv[6]
full_audio = sys.argv[7]
out_mp4 = sys.argv[8]

cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", base_video, "-i", full_audio]
filters = []

if has_drawtext:
    prev = "[0:v]"
    for idx, cue in enumerate(cues):
        txt_file = work / f"cap-{idx}.txt"
        txt_file.write_text("\n".join(cue["lines"]), encoding="utf-8")
        nxt = f"[v{idx}]"
        filters.append(
            f"{prev}drawtext=fontfile={mono_font}:textfile='{txt_file}':"
            f"x=(w-text_w)/2:y=h-120:fontsize=30:fontcolor=0xF5F7FA:"
            f"box=1:boxcolor=0x0B0E11@0.86:boxborderw=18:"
            f"enable='between(t,{cue['start']},{cue['end']})'{nxt}"
        )
        prev = nxt
    final_v = prev
else:
    for idx, cue in enumerate(cues):
        png = work / f"cap-{idx}.png"
        subprocess.run([renderer, "caption", str(png), *cue["lines"]], check=True)
        cmd.extend(["-i", str(png)])
    prev = "[0:v]"
    for idx, cue in enumerate(cues):
        in_idx = idx + 2
        nxt = f"[v{idx}]"
        filters.append(
            f"{prev}[{in_idx}:v]overlay=0:0:eof_action=repeat:shortest=0:enable='between(t,{cue['start']},{cue['end']})'{nxt}"
        )
        prev = nxt
    final_v = prev

cmd.extend([
    "-filter_complex", ";".join(filters),
    "-map", final_v,
    "-map", "1:a:0",
    "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
    "-c:a", "copy", "-movflags", "+faststart", "-shortest",
    out_mp4,
])
subprocess.run(cmd, check=True)
PYEOF
  echo "[edit] Wrote $CAPTIONS_MP4"
else
  echo "[edit] --no-captions set; skipped telltale-captions.mp4"
fi

# Verify outputs (1920x1080 H.264, AAC, total <= 175 s = 2:55)
verify_mp4() {
  local f="$1"
  local info
  info="$(ffprobe -v error -show_entries format=duration -show_entries stream=codec_name,width,height -of compact "$f")"
  local dur
  dur="$(probe_duration "$f")"
  python3 -c "
d = float('$dur')
assert d <= 175.0, f'Duration {d:.2f}s exceeds 2:55 (175s) limit!'
print(f'[verify] $f: {d:.2f}s (<= 175s PASS)')
"
  echo "  $info"
}

if [[ "$CAPTIONS_ONLY" -eq 0 ]]; then
  verify_mp4 "$VOICE_MP4"
fi
if [[ "$NO_CAPTIONS" -eq 0 ]]; then
  verify_mp4 "$CAPTIONS_MP4"
fi

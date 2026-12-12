# Telltale demo video

## V5 · The Other Side of the Bridge

See the [recording and camera notes](../../../docs/video/EDIT-v5-NOTES.md). This build replaces frames 0–499. It uses the original first 100 frames of the r2 Sharing capture in the illustrated bezel and stream-copies the approved v4 picture from frame 500 to the end. Leave `telltale-captions-v4.mp4` in the destination directory. The v4 instructions below can rebuild that source if needed.

Run from this directory on macOS with Blender 5.3.1 and Metal, Python 3.11+, Swift with AppKit, FFmpeg with libx264 and ffprobe. The Swift renderer supplies the system-font texture before Blender runs. No external scene files or downloaded graphics are used.

```bash
dest="$HOME/Desktop/telltale-out"
python3 build_v5.py --prepare

# Six seconds at 480 x 270, 25 fps. Inspect frames-v5/lift-test.mp4 at normal speed.
blender -b --factory-startup --python-exit-code 1 -P intro3d/bridge.py -- lift --test --samples 12
python3 build_v5.py --test --dest "$dest"

# Full size, EEVEE at 64 samples. The screen is the existing v4 bezel.
blender -b --factory-startup --python-exit-code 1 -P intro3d/bridge.py -- lift
blender -b --factory-startup --python-exit-code 1 -P intro3d/bridge.py -- map
blender -b --factory-startup --python-exit-code 1 -P intro3d/scene.py -- screen

python3 build_v5.py --dest "$dest"
python3 review_v5.py "$dest"
```

The scene accepts a zero-based `--still N` or inclusive `--start N --end M` within a shot. The 150 lift frames and 79 map frames are in `out/v5/full/`. The map stays on the last rendered position for the rest of its 200 frames. Pass `--capture DIR` to the editor for a different r2 folder. The complete cue list is in `out/v5/cues.json`. The build defaults to `out/` for delivery when `--dest` is omitted.

The reviewer checks encoded timestamps, colour tags, silent audio, both illustration labels, all opening captions, the amber line and the selected Sharing state. It compares decoded picture hashes and timestamps for the entire body against v4. It writes the indexed quarter-second contact sheet, transition frames and beat stills to `frames-v5/`.

## V4 · silent captions cut

The [edit notes](../../../docs/video/EDIT-v4-NOTES.md) give the recording windows, source trims and review points. Use the **r2** recordings and console transcripts. The editor reads them from `~/Desktop/telltale-capture/r2`. All generated intermediates stay in the ignored `out/` directory. This build uses no voice files and always creates silent stereo AAC.

Run from this directory on macOS with Blender 5.3 (EEVEE and Metal), Python 3.11+, FFmpeg with libx264 and ffprobe, and the Swift compiler. The tested versions were Blender 5.3.1, Python 3.15 and FFmpeg 9.1. The renderer reuses the existing system sans and Menlo fonts.

```bash
# Once if needed
brew install --cask blender

# Render the original miniatures. Reuse these frames on subsequent edits.
for shot in street link lamp screen; do
  blender -b --factory-startup --python-exit-code 1 -P intro3d/scene.py -- "$shot" || break
done

# Make and review out/telltale-captions-v4.mp4
python3 build_v4.py
python3 review_v4.py
```

For a single checkpoint render use `-- street --still 21` after the scene path. The Swift overlays are applied in the edit. The lamp animates for 25 frames before the hold. The empty cockpit screen needs just one frame because the inset uses moving capture pixels.

- `python3 build_v4.py --dest ~/Desktop/telltale-out` writes the movie there. Use `python3 review_v4.py ~/Desktop/telltale-out` to verify that movie and generate its `frames-v4/` review set. The script checks all decoded pictures for format changes, the illustration tag, body margins and caption presence, and checks every decoded audio sample for silence. Inspect the evidence and edit points visually as well.
- `--capture DIR` changes the recording directory. `--repo-url URL` adds the published URL once known. A blank value omits the link.
- `--only timings restored` rebuilds named shots using other existing segments in `out/v4/`. Rebuild without this flag before delivery. The frame list, local review stills, cue timings for future narration and edit segments are under `out/v4/`.
- `build_v4.py` keeps simultaneous dashboard excerpts on the same source frame as the recording plays. All UI dimensions are tied to the 1920×1080 r2 layout. Recheck the crops and the confirmation frame if the captures change.

## Earlier edit pipeline

Deterministic, script-driven edit pipeline for the 3-minute Telltale demo video.
Uses `ffmpeg` only — no CapCut, no stock music, no third-party assets, no logos.

## Inputs

| Input | Default path | Format |
| --- | --- | --- |
| Captured clips | `~/Desktop/telltale-capture/beat-*.webm` | `beat-1`, `beat-2a`, `beat-2b`, `beat-3a`, `beat-3b`, `beat-4a`, `beat-4b`, `beat-5`, `beat-6a`, `beat-6b`, `beat-6c`, `beat-7a`, `beat-7b`, `beat-8`, `beat-9` |
| Console transcripts | `~/Desktop/telltale-capture/beat-*.console.txt` | Used for split-screen beats (`1`, `6a`, `6b`, `6c`) at `1280×1080` dashboard + `640×1080` dark monospace console |
| Voice-over (optional) | `~/Desktop/telltale-vo/beat-1.m4a` … `beat-9.m4a` | Placed at each beat start; padded with silence if short, gently speed-fitted up to max `1.08×` (+8%) if slightly over. If absent, outputs clean silent AAC. |
| Captions source | `docs/video/VOICEOVER.md` | Parsed by `parse_captions.py` into timed lower-third cues (at most 2 lines per cue). |

## Outputs (in `telltale/video/edit/out/`, gitignored)

- **`telltale-captions.mp4`** — `1920×1080` H.264 MP4, 48 kHz AAC, with burned-in lower-third captions (`2:50` / `170 s`, verified `<= 2:55`).
- **`telltale-voice.mp4`** — `1920×1080` H.264 MP4, 48 kHz AAC, clean video without burned-in captions (`2:50` / `170 s`, verified `<= 2:55`).

## Usage

```bash
# Default run (reads ~/Desktop/telltale-capture and ~/Desktop/telltale-vo)
REPO_URL="https://github.com/<owner>/<repo>" telltale/video/edit/build.sh

# Captions-only cut (e.g. before voiceover lands)
telltale/video/edit/build.sh --captions-only --out-dir ~/Desktop/telltale-out

# Swap beat 8 (e.g. beat-8-r2.webm) without renaming files
CLIP_BEAT8=beat-8-r2.webm telltale/video/edit/build.sh --captions-only --out-dir ~/Desktop/telltale-out

# Disable burned-in captions (writes telltale-voice.mp4 only)
telltale/video/edit/build.sh --no-captions

# Custom input/output directories
telltale/video/edit/build.sh \
  --capture-dir ~/Desktop/telltale-capture \
  --vo-dir ~/Desktop/telltale-vo \
  --out-dir telltale/video/edit/out \
  --repo-url "https://github.com/<owner>/<repo>"
```

## Text Rendering Note

If `ffmpeg` is built with `drawtext` (`libfreetype`), `build.sh` renders console panels, captions, and the 4 s dark end card directly with `ffmpeg drawtext` using the macOS system monospace font (`/System/Library/Fonts/SFNSMono.ttf` / `Menlo.ttc`).

On stock Homebrew `ffmpeg` builds without `libfreetype`, `build.sh` automatically compiles `render_graphics.swift` (macOS CoreGraphics/AppKit + system fonts only, zero third-party packages) to render the PNG overlays and composites them with `ffmpeg` (`hstack` + `overlay`).

## Testing with Dummy Clips

```bash
# 1. Generate dummy testsrc clips + sample console logs (and optional dummy VO)
telltale/video/edit/make_dummy.sh telltale/video/edit/dummy-capture telltale/video/edit/dummy-vo

# 2. Run the full edit pipeline against the dummy inputs
telltale/video/edit/build.sh \
  --capture-dir telltale/video/edit/dummy-capture \
  --vo-dir telltale/video/edit/dummy-vo \
  --repo-url "https://github.com/example/telltale-qnx"
```

# Telltale demo video

## Final UHD masters

The approved [cockpit journey](../../../docs/video/INTRO-V8.md) occupies frames 365–535 in the v7 timeline. The [final edit](final_v7.py) uses the v7.4 check intermediates below as references. Keep those and the source plates in place. The two masters share the same encoded picture. Only the soundtrack changes.

Run in this directory on the edit Mac. The [centre display](intro3d/centre.mjs) uses the installed web dependencies and local Playwright Chromium offline. The sequence renderer resumes at missing PNGs in `out/v8/cabin-2560` and `out/v8/glass-2560`. Use fresh directories for those two sequences if the screen texture or camera changes.

```sh
python_bin=/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13
node intro3d/centre.mjs
"$python_bin" style_v8.py prepare
blender -b --factory-startup --python-exit-code 1 -P intro3d/cockpit.py -- cabin 2560 128 365-485
blender -b --factory-startup --python-exit-code 1 -P intro3d/cockpit.py -- glass 2560 128 477-502
"$python_bin" final_v7.py art audio plates street verdict body interior cockpit mux deliver
```

The [review](review_final.py) checks the selected MP3s, picture timings, masks, source-frame choices and decoded audio. It compares all video packet hashes and verifies the effects-only version against its stem. `deliver` runs these checks before copying both MP4s and `frames-v7/` to `~/Desktop/telltale-out/`. Run `"$python_bin" final_v7.py review` for another check of the local masters in `out/v7/final/` without copying them. The two Cycles directories and the final edit directory each record measured costs in `times.tsv`.

## V7.4 · Recorded narration check cut

The [picture and sound notes](../../../docs/video/EDIT-v7-NOTES.md) give the word and frame timings. Keep `CLIP-MANIFEST.md` and its ten selected MP3s in `~/Desktop/telltale-vo/`. The builder checks the manifest against the [locked script](../../../docs/video/SCRIPT-FULL-LOCKED.md) and the approved file list. Beats 2, 3, 4, 5, 7 and 8 use the `-v2` files. The input recordings are read-only.

Run from this directory on the edit Mac with Swift, AppKit, FFmpeg, ffprobe and Python with NumPy. Use Blender 5.3 with Metal only to create the locked processor still if missing.

```sh
if [ ! -f out/v73/gate/guardian-2560.png ]; then
    blender -b --factory-startup --python-exit-code 1 -P intro3d/guardian.py -- matte 2560
fi
python_bin=/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13
"$python_bin" build_v72.py art opening body audio mux deliver
# To repeat the checks without exporting
"$python_bin" build_v72.py review
```

The check uses the individual 1080p evidence shots under `out/v4/`, the v6 track, street plates 96–281, proof row and original effects WAV. [survey.py](intro3d/survey.py) computes the route. [NavigationMap.swift](intro3d/NavigationMap.swift) draws the night map and the companion app from the same coordinates. The reviewer checks the app, its external caption and the position of the live and frozen dots on the decoded frames. The map requires no city plate or 3D render.

Use `picture_v72.render` for both the check and final. It replaces the subtitle strip, checks the space under the Beat 4 and 6 labels and replaces the provider name in Beat 8 with “AI” before scaling. The [cover coordinates](../../../docs/video/EDIT-v7-NOTES.md#beat-8-provider-cover) follow the accepted example through all 275 frames.

Intermediates stay in `out/v74/check/`. The edit writes the subtitle windows to `cues.json`, the audio measurements and source hashes to `audio.json`, and the frame choices to `frames.json`. After verification, `deliver` copies the checked movie to `~/Desktop/telltale-out/telltale-v7.4-CHECK.mp4`.

## V7.1 · The second dot · Documentary animatic

See the [concepts, storyboard and script](../../../docs/video/INTRO-V7.md). Start in `telltale/video/edit` with the same Mac tools as v6.2. Keep `out/v6/track.json`, street frames 96–225 in `out/v6/plates/`, the guardian macro, `out/v6/proof-row.png` and the original `~/Desktop/telltale-out/telltale-v6-sfx.wav`.

```sh
# Only if the original v7 district.png and route.json are missing
blender -b --factory-startup --python-exit-code 1 -P intro3d/district.py

python3 build_v7.py say
python3 build_v7.py audio art encode deliver
```

Reuse the six-sample city preview and route coordinates in `out/v7/animatic/`. The optional Blender command regenerates that pair. The Swift compositor reads the same positions for the aerial move and the phone, then reuses the v6 tracked roof position, guardian, captions and illustration fade. The audio step uses the v6.2 speech fitter. `deliver` checks the decoded draft before copying it to `~/Desktop/telltale-out/telltale-v7.1-ANIMATIC.mp4`. It contains the 33-second opening only, including temporary speech. Run `python3 build_v7.py review` to repeat the checks. The checks cover the Addendum 2 wording and timings, the shared dot and roof positions, caption coverage, the carmaker colours and the quiet gap over the frozen phone. New intermediates stay under `out/v71/animatic/`.

## V6.2 · Subtitles and review voice

This pass uses the existing v6.1 street PNGs, camera tracking data, guardian plate, captured proof row and body movie under `out/v6/`. Keep the previous silent and sound-design deliveries and the original WAV in `~/Desktop/telltale-out/` for comparison. The steps below only redraw 2D graphics and use the Mac’s installed Samantha voice. They never invoke the Blender renderer. The mix and review use NumPy from the Python interpreter bundled with Blender 5.3.

```sh
python3 build_v62.py art say mix intro body mux
python3 review_v6.py --story
```

See the [complete cue sheet](../../../docs/video/EDIT-v6-NOTES.md). The script checks all spoken text against the brief and `VOICEOVER.md`. `out/v62/` holds the temporary voice takes, fitted sample ranges, intermediate pictures and reference text masks. The muxer writes three independent files under `~/Desktop/telltale-out/`. Only `telltale-v6.2-TEMPVOICE-preview.mp4` uses the synthetic voice. The reviewer checks the audio and compares each subtitle’s full footprint with the protected picture areas. It refreshes `frames-v6/intro-contact.png` and extracts `frames-v6/sub-01.png` through `sub-37.png` from the subtitled master. Running the original reviewer without `--story` will replace the contact sheet with the earlier version.

## V6 · The location streams

See the [timing, voice and measurement notes](../../../docs/video/EDIT-v6-NOTES.md). Run from `telltale/video/edit` on a Metal Mac with Blender 5.3 on the path, Swift, Python 3 and FFmpeg including libx264. The sound generator uses the NumPy bundled with Blender. Preserve the previous edit intermediates `out/v4/proof.mp4` and `out/v5/body.mp4`. The v4 build below produces the former. If needed, the v6 builder can recover the latter from the delivered `telltale-captions-v5.mp4`.

Run Blender processes sequentially to keep the entire GPU allocation available to each. The scene prints measured render times. Reuse the selected sizes below for this edit.

```sh
mkdir -p out/modules out/v6
blender -b --factory-startup --python-exit-code 1 -P intro3d/night.py -- --width 3840 --frames 0 --dir final4k
blender -b --factory-startup --python-exit-code 1 -P intro3d/night.py -- --width 2560 --frames 0 235 --dir bench
blender -b --factory-startup --python-exit-code 1 -P intro3d/night.py -- --width 2560 --track --frames 225 --dir plates
blender -b --factory-startup --python-exit-code 1 -P intro3d/guardian.py -- 3840
python3 build_v6.py style

blender -b --factory-startup --python-exit-code 1 -P intro3d/night.py -- --width 2560 --sequence --dir plates
python3 build_v6.py body art sound street gate match mux
python3 review_v6.py
```

`--sequence` resumes from complete street PNGs. Use a fresh plates directory after changing the model or lighting. Camera and shell are locked between frames 225 and 270. The builder holds that one plate while the tracked particles continue. The compositor uses frame 50 of the v4 proof clip for the final match. All intermediate files stay in `out/v6/`.

The two movies, sound stem and `frames-v6/` go to `~/Desktop/telltale-out/`. The reviewer checks packet hashes, timestamps, colour tags, the opening bitrate, audio windows and label coverage. It also extracts the full-size proofs, beat frames and time-indexed half-second contact sheet from the silent master.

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

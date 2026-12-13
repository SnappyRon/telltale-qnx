# Telltale · Edit 6.2 · The location streams

Start with the person who has left an abusive partner. The new phone and address establish why access through the carmaker’s account matters. The roof fix then gives the viewer something to follow from the car to the app, and the refused connection shows what Unfollow changes. The street is fictional. The dashboard is a recording of the prototype on QNX 8.0 in QEMU with simulated inputs.

## Final opening read

Keep the first line matter-of-fact. Leave a short pause after “partner”. Give “whoever has the account” time to land. Let the picture carry the retries. The table shows each timing adjustment from the [Captain’s draft](INTRO-V6.2-STORY.md). All six lines retain the exact wording. None uses a phrase on the [excluded list](INTRO-V6-BRIEF.md#10-truth-constraints-non-negotiable).

| Draft seconds | Final seconds | Words/s | Read |
| --- | --- | ---: | --- |
| 0.50–4.20 | 0.32–4.36 | 2.48 | Imagine you've left an abusive partner. New phone, new address. |
| 4.60–10.60 | 4.48–10.64 | 2.76 | But your car still reports where it is, through the carmaker's app, to whoever has the account. |
| 10.80–13.60 | 10.76–13.76 | 2.67 | Abusers have used exactly this to follow people. |
| 14.00–19.30 | 14.00–19.28 | 2.46 | On QNX, Telltale's guardian decides who gets your location, and signs a record. |
| 19.70–24.00 | 19.44–24.20 | 2.73 | Turn on Unfollow, and the carmaker's app is cut off. Navigation keeps working. |
| 24.50–26.80 | 24.52–26.80 | 1.75 | Here's the real system. |

The second read is split at 7.32 s after “where it is,” for a breath and a subtitle change. Together the six reads occupy seven subtitle windows. The largest change to a window edge is 0.26 s. The reporting credit moved from y=1010 to y=149 in 1920 × 1080 design coordinates, under the illustration label and above the two remote destinations. Its wording and timing are unchanged. This leaves a steady bottom position for the subtitles without covering the port device. The gate uses a slightly lower baseline so the backing clears the receipts.

The picture uses the original v6.1 plates at their original frame numbers. The opening was recomposited with type only. No 3D was rendered for v6.2. Beats 1–8 retain the existing subtitles, which match [VOICEOVER.md](VOICEOVER.md) word for word, including the approved Beat 8 sentence. Beat 9’s former single caption, 166.20–171.48 s, omitted the license line. It now has two cues, 166.08–169.76 and 169.76–171.96 s. The second reads “Open source, MIT licensed.” No body wording changed from the script.

## Shot list

Times are presentation seconds at 25 fps. Frames start at zero. Each interval ends just before the next one begins.

| Seconds | Frames | Picture and sound |
| --- | ---: | --- |
| 0.00–4.24 | 0–105 | Low 52 mm tracking shot. Silver paint, sodium reflections and a cool rim light. A tyre hush fades as the car slows. The opening subtitle starts at 0.32 s. |
| 4.24–10.80 | 106–269 | The orbit widens. The shell thins and the roof fix pulses once. The app gets an exact position, the insurer gets speed and navigation stays local. Simulated SOS is idle. A request travels *from* the port. Two separate beacon pulses illustrate the tag recurring across trips. The camera settles at 9.00. |
| 10.80–13.80 | 270–344 | The camera pushes toward the copper face of the computer. The last second blends into a 57 mm macro view. Two low tones converge. |
| 13.80–19.52 | 345–487 | The strands gather at one aperture. The cloud request moves inward. The QNX user ID resolves beside the guardian. The ledger receives two disclosure leases. Navigation gets an exact fix, the app receives an exact fix in Sharing, the insurer gets speed alone and a separate driver block applies to the port device. |
| 19.52–24.00 | 488–599 | Unfollow is selected. The cloud flow ends. The mode entry precedes the refusal on the open connection. A muted contact sound lands at 20.24. The settled verdict holds for 2.04 s before motion resumes. Two retries turn back at the gate. Navigation and speed remain available, and simulated SOS stays ready. |
| 24.00–27.00 | 600–674 | Match the four verdicts to the captured Unfollow cards. Hold for 1.50 s, then ease the surround away. The live label names QNX 8.0 and simulated inputs. |
| 27.00–178.00 | 675–4449 | A separate recorded run begins in Sharing. All 3,775 existing body frames remain, including the Beat 9 proof and the silent end card. No trims. |

The source line is fully visible from 6.36 through 10.72, with fades either side. It reads “Reported: abusers have tracked partners through connected-car apps · The New York Times, Dec 31, 2023”. See the [reporting reference](../../README.md#problem-and-potential-impact). Frames 0–599 carry `ILLUSTRATION · not a real incident or place` at full strength. In v6.1 it fades with its backing from 24.00 to 24.50 s, leaving the live label alone.

## What the picture represents

The single gate represents the QNX resource manager, the process that serves requests on a device path. The [demo identities](../../telltale/qnx/include/telltale.h) assign 220 to the cloud. The user ID comes from QNX. The illustrated PCB, cable routing, timing and button treatment are visual explanations. The live evidence is the recorded dashboard and console. In particular, the port device is blocked separately from Unfollow. The Bluetooth tag is flagged across trips and has no connection to the GNSS stream.

The strip follows [ADR-0006](../architecture/adr/0006-signed-ledger.md), [the guardian](../../telltale/qnx/src/locd.c) and [the ledger](../../telltale/qnx/src/ledger.c).

- `read_location` skips the disclosure lease for local navigation. Neither navigation nor the port block gets a tile in this illustration.
- `cover_disclosure` calls `tt_receipt` before the first outbound disclosure it covers. **Cloud · exact** and **Insurer · speed** stand for leases of up to 30 seconds at the named precision. The ledger links the records using HMAC-SHA256.
- `record_mode_receipt` supplies **Mode · Unfollow**. The open cloud handle is revoked. The next read produces **Refused · cloud**. The first refusal starts a window in `record_refusal_ledger`. Further refusals are grouped, so the two illustrated retries add no individual tiles.
- The hand-off uses a still from the existing Beat 9 proof. The four measured top edges are at y=626 for navigation and y=639 for the other three in 1920 × 1080 design coordinates. The row moves up 254 design pixels to meet the framing used in Beat 1. Its two states are separate captured moments.

## Recording windows

Use the six opening lines above and the [spoken text for Beats 1–9](VOICEOVER.md). Follow these picture times for v6.2. Record one file per beat. Maximum durations include pauses within the take and exclude quiet handles.

| Beat | Start | End | Max seconds | Picture cue |
| --- | ---: | ---: | ---: | --- |
| 0 | 0:00 | 0:27 | 27 | Car, X-ray, guardian, Unfollow and captured proof row. |
| 1 | 0:27 | 0:44 | 17 | Sharing. Processes at 0:29.40, device paths at 0:34.60, simulated inputs at 0:39. |
| 2 | 0:44 | 0:55 | 11 | Tag and port discovery. Port view at 0:49.52. |
| 3 | 0:55 | 1:18 | 23 | Unfollow, zero, open connection and retries. |
| 4 | 1:18 | 1:40 | 22 | Crash signal, simulated SOS, emulated timings, cloud still cut off. |
| 5 | 1:40 | 1:56 | 16 | Guardian restart, restored mode and verified log. |
| 6 | 1:56 | 2:12 | 16 | Reset for second take. User 200 refused. User 205 confirms at 2:04.80. |
| 7 | 2:12 | 2:31 | 19 | Live chain, test the copy at 2:20, compare at 2:24.80. |
| 8 | 2:31 | 2:46 | 15 | Rejected test answer. Accepted Gemini output at 2:35. Begin the approved final sentence at 2:37.80. |
| 9 | 2:46 | 2:52 | 6 | Actual Cut off tile and zero in the displayed Unfollow window. Finish with “Open source, MIT licensed.” |
| End card | 2:52 | 2:58 | 0 | Six seconds of silence. |

Keep the approved Beat 8 sentence verbatim in [the script](VOICEOVER.md). The [evidence limits in v4](EDIT-v4-NOTES.md#evidence-and-limitations) still apply.

## Subtitle and voice cue sheet

The first time range is the subtitle window. The second is the fitted Samantha take, including short guards at both ends. All times are seconds from the first frame. A cue number also identifies its `frames-v6/sub-NN.png` still. Record the owner’s voice to the subtitle windows. The temporary timing is a guide.

| Cue | Beat | Subtitle | Temp voice | Final text |
| ---: | ---: | --- | --- | --- |
| 01 | 0 | 0.32–4.36 | 0.382–4.298 | Imagine you've left an abusive partner. New phone, new address. |
| 02 | 0 | 4.48–7.32 | 4.534–7.266 | But your car still reports where it is, |
| 03 | 0 | 7.32–10.64 | 7.361–10.598 | through the carmaker's app, to whoever has the account. |
| 04 | 0 | 10.76–13.76 | 10.800–13.720 | Abusers have used exactly this to follow people. |
| 05 | 0 | 14.00–19.28 | 14.065–19.215 | On QNX, Telltale's guardian decides who gets your location, and signs a record. |
| 06 | 0 | 19.44–24.20 | 19.474–24.166 | Turn on Unfollow, and the carmaker's app is cut off. Navigation keeps working. |
| 07 | 0 | 24.52–26.80 | 24.754–26.566 | Here's the real system. |
| 08 | 1 | 27.32–33.20 | 27.423–33.097 | It runs live on QNX 8.0, in QEMU, as separate processes. |
| 09 | 1 | 33.40–38.00 | 33.439–37.961 | Its guardian decides which clients get location, through QNX device paths. |
| 10 | 1 | 38.60–43.40 | 38.850–41.363 | The sensor inputs here are simulated. |
| 11 | 2 | 44.12–49.32 | 44.157–49.283 | First, discovery. Telltale flags a simulated tag and a port dongle asking for location. |
| 12 | 2 | 49.52–54.60 | 49.623–54.497 | QNX reports each caller's user ID, so we block that dongle. |
| 13 | 3 | 55.20–58.12 | 55.235–58.085 | Now, Unfollow. It cuts off the demo cloud. |
| 14 | 3 | 58.20–61.40 | 58.232–61.368 | Navigation stays exact; the insurer gets speed only. |
| 15 | 3 | 61.48–65.80 | 61.517–65.763 | Since Unfollow began, zero locations have been sent to the demo cloud. |
| 16 | 3 | 66.28–71.60 | 67.333–71.127 | Even the connection the cloud already had open is refused, |
| 17 | 3 | 71.80–77.40 | 72.050–76.476 | and when the demo client retries, the guardian keeps refusing. |
| 18 | 4 | 78.28–81.00 | 78.530–80.177 | But what about a crash? |
| 19 | 4 | 81.20–84.40 | 81.233–84.367 | The crash process sends a high-priority QNX pulse, |
| 20 | 4 | 84.60–88.28 | 84.630–88.250 | and the guardian gives the simulated SOS client the exact fix. |
| 21 | 4 | 88.40–93.60 | 88.650–93.286 | The timings on screen come from QEMU, so they're labelled emulated. |
| 22 | 4 | 94.40–99.60 | 94.650–97.608 | And the demo cloud? It stays cut off. |
| 23 | 5 | 100.28–103.80 | 100.530–103.439 | Next, we kill the guardian itself. |
| 24 | 5 | 104.00–108.60 | 104.046–108.554 | Telltale's supervisor gets a QNX death notification and restarts it. |
| 25 | 5 | 108.80–115.40 | 109.006–115.194 | The guardian reloads its saved mode, checks the signed log, and comes back still in Unfollow. |
| 26 | 6 | 116.28–119.80 | 116.318–119.762 | Turning sharing back on is different. The request is held. |
| 27 | 6 | 120.28–124.80 | 120.326–124.754 | The dashboard's identity, user 200, is refused. |
| 28 | 6 | 125.40–131.40 | 125.650–130.094 | The in-car control, user 205, confirms it. |
| 29 | 7 | 132.12–136.12 | 132.164–136.076 | Telltale signs its disclosure records and mode changes. |
| 30 | 7 | 136.20–139.88 | 136.450–139.007 | Here, the live chain verifies. |
| 31 | 7 | 140.12–144.64 | 140.370–143.224 | Now we edit one byte in a copy of the log, |
| 32 | 7 | 144.80–150.80 | 145.050–149.918 | and the verifier points to the exact entry. The live log is untouched. |
| 33 | 8 | 151.12–154.92 | 151.370–154.160 | QNX rejects our bad test answer. |
| 34 | 8 | 155.00–157.72 | 155.157–157.563 | A real Gemini answer passes. |
| 35 | 8 | 157.80–165.80 | 157.841–165.759 | QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown. |
| 36 | 9 | 166.08–169.76 | 166.115–169.725 | Telltale: location privacy you can check, built on QNX. |
| 37 | 9 | 169.76–171.96 | 169.796–171.924 | Open source, MIT licensed. |

## Original plate render

The [rebuild steps](../../telltale/video/edit/README.md) use only procedural assets, system type and existing local captures. Measurements below are elapsed Cycles render times, including the PNG write, on the Apple M5 10-core GPU.

| Test | Pixels | Seconds per frame |
| --- | --- | ---: |
| First material and haze test | 3840 × 2160 | 183.61 |
| Finished hero, frame 0 | 3840 × 2160 | 53.38 |
| Finished hero, frame 0 | 2560 × 1440 | 23.26 |
| Transparent car, frame 235 | 2560 × 1440 | 48.00 |
| Tiled guardian, separate Metal run | 2560 × 1440 | 13.73 |
| Tiled guardian, separate Metal run | 3840 × 2160 | 27.99 |

The final car exceeded 40 seconds at UHD. Even the faster 1440p hero sample projected to 3.88 hours for 600 moving frames at 50 fps. The film therefore uses 25 fps and true Cycles motion blur with a 0.53-frame shutter. The 300 distinct street plates use 2560 × 1440 and a Lanczos enlargement. The locked 57 mm gate plate and all type and stream overlays use 3840 × 2160. The gate had to render separately to fit GPU memory. The existing 1080p demo has a single Lanczos enlargement.

Blender 5.3.1 uses Cycles Metal, AgX Medium High Contrast, 256 adaptive samples, OpenImageDenoise, up to five bounces and a fixed sampling seed. Adaptive thresholds are 0.12 on the moving street and 0.075 on the macro. The car has flaked clear coat, transmissive glass, rotating wheels and individual rounded lamps. Nine-blade apertures, area lights, wet aggregate and volumetric scattering are part of the scene. AppKit draws the tracked graphics after the view transform.

The production run took 14,978.5 seconds of Cycles time for 300 distinct street frames, averaging 49.93 seconds each. The solid track averaged 45.15 seconds, the shell transition and orbit 51.34 seconds, and the push 54.49 seconds. Those sustained times include GPU contention at the start of the job.

## Audio and delivery

All files are under `~/Desktop/telltale-out/`.

| File | Use | Audio |
| --- | --- | --- |
| `telltale-v6.2.mp4` | Subtitled master | Silent throughout |
| `telltale-v6.2-sfx-preview.mp4` | Sound design only | Original 27 s effects stem, then silence |
| `telltale-v6.2-TEMPVOICE-preview.mp4` | Timing review only | Samantha on Beats 0–9 and ducked effects. Replace this voice before release. |

The [sound script](../../telltale/video/edit/intro3d/sound.py) supplied the existing 24-bit, 48 kHz stereo stem, `telltale-v6-sfx.wav`. The unmodified stem measures −42.0 LUFS integrated. The [review mixer](../../telltale/video/edit/mix_v62.py) lowers that bed by another 6 dB during the voice, with 68 ms attack and 160 ms release. The isolated voice and decoded temporary mix each measure −16.0 LUFS integrated and −4.1 dBTP. The six-second end card stays silent in every delivery.

macOS `say` produced one local Samantha take per cue. FFmpeg’s `atempo` fitted each take without shifting pitch. Short takes leave space before the next cue. For pronunciation, the speech input spells out QNX, SOS, ID, MIT and the letters in AI’s, sounds out QEMU as “Kee moo”, and expands 8.0 and the two numeric user IDs. The displayed script keeps the original spelling.

All three exports use H.264 High, 3840 × 2160 at 25 fps, CRF 14, preset slow, limited-range 4:2:0 BT.709 and AAC-LC stereo at 48 kHz with a 320 kbit/s target. The [rebuild instructions](../../telltale/video/edit/README.md) describe the separate outputs. In `frames-v6/`, the refreshed `intro-contact.png` samples the subtitled opening every half second through the first live frame. The index gives the actual frame times. The original `style-`, `wow-` and `beat-` images remain available for comparison.

### Final measurements

`ffprobe` measured **178.000 seconds** and **4,450 frames** in each file. The first 675 video packets by presentation time average **82.213 Mbit/s**. The full picture averages 13.879 Mbit/s. File bitrates including audio are 13.887 Mbit/s for the silent master, 13.934 Mbit/s for the effects preview and 14.138 Mbit/s for the temporary voice preview.

The [extended reviewer](../../telltale/video/edit/review_v6.py) checked the illustration label through frame 599, the half-second fade, the live title and the relocated reporting credit. All three files have identical video packets. The 3,475 packets for Beats 1–8 match v6.1. The [story checks](../../telltale/video/edit/review_story.py) also compared every recomposited frame with v6.1 outside the changed text regions. The minimum downsampled luma PSNR was 55.1 dB.

All 37 subtitle cues cleared the protected picture areas, including the ledger, verdicts, tamper comparison, console and Gemini attribution. The decoded lettering matched the reference on all 3,995 subtitled frames. The shortest cue lasts 2.20 s. All 37 speech clips fit inside their windows with intact ends. The master decodes to silence. The effects preview decodes to the same audio as v6.1.

### Editorial self-review

- **Story.** The first line names the person at risk before the data appears. The second links the app to whoever has the account. The report credit stays visible without competing for the subtitle area.
- **Pace.** The six opening reads range from 1.75 to 2.76 words per second. The camera holds on the full X-ray for 1.8 seconds and on the refusal for 2.04 seconds before the retries. The account sentence breaks at a comma. The gate subtitles each stay in place long enough to read the verdict row separately.
- **Detail.** The opening subtitles use the system sans at UHD. The original 1440p moving plates and 1080p captures retain their source detail. The full-size cue stills show the final encoded result.

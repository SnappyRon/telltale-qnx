# Telltale · v7 picture and dialogue notes

## Final UHD masters

The two files in `~/Desktop/telltale-out/` run **176.840 s** each. The owner’s last word ends at 173.645 s, leaving **3.195 s** on the end card. Both versions have burned-in subtitles. The main file uses the ten manifest recordings and ducked effects. The second uses the original effects alone, with silence after the opening sound design ends at 41.76 s.

### Measured exports

`ffprobe` reports **4,421 frames**, 3840 × 2160 at 25/1 fps, H.264 High, 8-bit `yuv420p`, TV range, BT.709 matrix, primaries and transfer. The video time base is 1/12800. Both tracks run 176.840 s. All four x264 segments use **CRF 15**. The audio encoder used AAC-LC stereo at 48 kHz with a **320 kb/s target**. The measured averages include silence, which AAC encodes with very few bits.

| File | Bytes | Video bit/s | Audio bit/s | Container bit/s |
| --- | ---: | ---: | ---: | ---: |
| `telltale-v7.mp4` | 109,398,497 | 4,631,220 | 311,612 | 4,949,038 |
| `telltale-v7-novoice.mp4` | 103,523,808 | 4,631,220 | 45,902 | 4,683,275 |

The SHA-256 checksums of the delivered copies match the reviewed exports.

```text
6ca2498f340f5e978d5c6da745f645e5e2d9fa3813414b6356f8c4b951903723  telltale-v7.mp4
8ab843d531c28abd7eed427f98c7bee93898b0367222f8734fbad5cd44e14daf  telltale-v7-novoice.mp4
```

### Opening and render times

The [approved camera move](INTRO-V8.md) replaces frames 365–535. It passes the driver in soft shadow, holds on the four lamps and clear fifth position, then slides to the centre display. The [offline Screen capture](../../telltale/video/edit/intro3d/centre.mjs) uses the actual components with the source badge hidden. It makes no live connection claim. The amber cloud reads “2 off-car”. The carmaker card continues through the refracting glass into the labelled software diagram. The first verdict stays at 21.44 s.

Blender 5.3.1 Cycles on the Apple M5 GPU rendered the new plates at 2560 × 1440, up to 128 samples with an adaptive threshold of 0.06. The two passes overlap for nine frames. Render times include PNG writes. The editor upscaled the plates with Lanczos, drew the maps, app, diagram and opening type at UHD and reused the original night street and matte processor renders. The body uses the 1080p evidence edit with the overlays applied before Lanczos scaling.

| Stage | Measured seconds |
| --- | ---: |
| Cabin and centre display, 121 frames | 1,407.199 |
| Through the glass, 26 frames | 290.593 |
| **New Cycles work** | **1,697.792** |
| Street and processor upscale | 13.62 |
| Cabin and glass upscale | 9.70 |
| UHD composition and encoding, opening through X-ray | 59.12 |
| UHD composition and encoding, cockpit through diagram | 28.21 |
| UHD composition and encoding, verdicts through dashboard | 50.19 |
| Evidence edit, end card and body encoding | 65.25 |
| Audio preparation | 7.24 |
| Both MP4 muxes | 1.91 |
| Final review, stills and delivery | 54.56 |

Times cover the passes used for delivery. Some ran concurrently. The final glass transition uses a soft wipe and compensates for refraction to keep one legible carmaker label. This revision reused the Cycles plates.

### Final review

- The [master review](../../telltale/video/edit/review_final.py) matched every video packet and timestamp between exports. The selected source frames, route, clock, subtitle file and three PCM stems matched v7.4 byte for byte.
- All 64 cues appeared across 3,983 frames. The 40 word anchors were within 0.20 s. The review checked the illustration fade, reporting credit, phone labels, 327 frames with evidence overlays, the 275 AI covers and both end-card lines. The largest mean luma difference at the 36 source anchors was 0.986 code values on the capture grid.
- Both full-screen maps and the handset use the night theme. The shared dots differed by at most 0.354 px over 93 frames on the 1920 × 1080 comparison grid. The frozen phone view had zero mean change while navigation continued. The four warning icons and empty fifth position, amber cloud, carmaker tile and badge-free centre display were checked in the final picture.
- The decoded main mix measured **−16.0 LUFS, −2.0 dBTP**. The lowest zero-lag correlation across the take and mix checks was 0.99829. The effects-only version measured **−32.3 LUFS, −17.2 dBTP**. Both active sections correlated with the original effects at 0.9999 or better. The Unfollow pause and the quiet body passed the silence checks.
- `frames-v7/intro-contact.png` has 84 half-second opening samples, read left to right. The same folder has 24 UHD PNGs pulled from the main export, including `beat-1.png` through `beat-9.png`, the cockpit progression and the end card.

[Rebuild and verify the final masters](../../telltale/video/edit/README.md#final-uhd-masters).

## v7.4 check cut

`~/Desktop/telltale-out/telltale-v7.4-CHECK.mp4` runs **2:56.840** (176.84 s). It has 4,421 frames at 25 fps, 1920 × 1080 H.264 in BT.709 and 48 kHz stereo AAC. This is the timing reference for the final edit.

The ten full takes selected by `~/Desktop/telltale-vo/CLIP-MANIFEST.md` total 172.225 s. Beats 2, 3, 4, 5, 7 and 8 use the revised files. All 64 subtitle cues come from the [locked script](SCRIPT-FULL-LOCKED.md) at `bd20b47`. **No stretching, pitch change, word cuts, silence trims or edits to sentence gaps.** The gaps between sections are 0.370–0.425 s. The new gap target also applies at the first dashboard cut. The navigation move ends 0.68 s earlier to meet it.

The end card fades in at 166.92 s. The last word ends at 173.645 s, leaving 3.195 s with the card alone. It shows one link, `github.com/SnappyRon/telltale-qnx`. The feature line reads “Separate QNX processes · /dev/location gated by uid · HMAC-SHA256 signed log · AI summaries checked on QNX”.

## Recorded narration windows

Seconds from the start of the movie. Start and end mark the placement of the whole decoded file. Max is the length of that slot, including the file’s own quiet edges. First and last mark detected speech. Gap measures the time to the next audible phrase, or to the end of the film for Beat 9. Rounding is independent in each column.

| File | Start | End | Max seconds | First word | Last word ends | Gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 01-opening.mp3 | 0.280 | 39.046 | 38.766 | 0.325 | 38.860 | 0.425 |
| 02-beat-1.mp3 | 39.240 | 56.246 | 17.006 | 39.285 | 56.100 | 0.385 |
| 03-beat-2-v2.mp3 | 56.400 | 73.406 | 17.006 | 56.485 | 73.245 | 0.370 |
| 04-beat-3-v2.mp3 | 73.560 | 89.442 | 15.882 | 73.615 | 89.240 | 0.395 |
| 05-beat-4-v2.mp3 | 89.560 | 108.316 | 18.756 | 89.635 | 108.140 | 0.385 |
| 06-beat-5-v2.mp3 | 108.480 | 122.429 | 13.949 | 108.525 | 122.255 | 0.390 |
| 07-beat-6.mp3 | 122.560 | 136.274 | 13.714 | 122.645 | 136.030 | 0.405 |
| 08-beat-7-v2.mp3 | 136.360 | 148.873 | 12.513 | 136.435 | 148.690 | 0.380 |
| 09-beat-8-v2.mp3 | 149.000 | 160.886 | 11.886 | 149.070 | 160.715 | 0.380 |
| 10-beat-9.mp3 | 161.040 | 173.788 | 12.748 | 161.095 | 173.645 | 3.195 |

## Word and picture sync

I matched pauses in a 5 ms speech energy trace to the locked sentences, then used changes in frequency and energy within phrases to estimate word onsets. The extra decimal places make the sums reproducible. Onsets inside continuous speech are estimates. Picture times are frame boundaries. Offset is picture time minus estimated word time in the film. A negative value means the picture leads. All listed offsets are within 0.20 s.

Each position under “In clip” is relative to the corresponding MP3. Panel frame numbers refer to the [existing evidence edit](EDIT-v4-NOTES.md) and start at zero. For a result that is already visible, the picture event is the change in emphasis.

| Beat | Spoken cue | In clip | Word in film | Picture | Offset (s) | Picture event |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Opening | The New York Times | 5.390 | 5.670 | 5.52 | -0.150 | Reporting credit up, phone starts to appear |
| Opening | The car itself | 9.870 | 10.150 | 10.08 | -0.070 | Dot meets the roof |
| Opening | The carmaker’s app | 12.420 | 12.700 | 12.64 | -0.060 | Amber line reaches the phone |
| Opening | can’t see that line | 15.230 | 15.510 | 15.48 | -0.030 | The camera moves past the driver toward the four warning lamps and empty fifth position |
| Opening | Telltale, a guardian | 17.270 | 17.550 | 17.52 | -0.030 | The amber cloud comes into view during the slide to the centre display |
| Opening | checks each location request | 21.360 | 21.640 | 21.44 | -0.200 | First verdict, then the remaining four |
| Opening | switches Telltale | 25.270 | 25.550 | 25.56 | +0.010 | Driver switch starts moving |
| Opening | Unfollow | 26.360 | 26.640 | 26.64 | 0.000 | Switch settles, amber feed and effects end |
| Opening | cut off | 28.660 | 28.940 | 28.92 | -0.020 | Green Cut off result, signed refusal and two retries |
| Opening | On the phone | 30.640 | 30.920 | 30.84 | -0.080 | Return to the grey phone and its last shared position |
| Opening | stays at the pool | 32.750 | 33.030 | 33.12 | +0.090 | Pool label reaches half strength beside the swimmer pin on the main map |
| Opening | navigation continues | 35.900 | 36.180 | 36.16 | -0.020 | Cyan dot begins the onward leg |
| 1 | That was the idea | 0.045 | 39.285 | 39.24 | -0.045 | Dashboard replaces the illustration |
| 1 | Telltale is running live | 4.000 | 43.240 | 43.44 | +0.200 | QNX processes alongside the dashboard |
| 1 | Every app | 9.950 | 49.190 | 49.12 | -0.070 | Device paths appear |
| 2 | First | 0.085 | 56.485 | 56.32 | -0.165 | Both findings |
| 2 | It finds a tracking tag | 3.870 | 60.270 | 60.28 | +0.010 | Tag outlined |
| 2 | and a device | 6.285 | 62.685 | 62.68 | -0.005 | Port request outlined |
| 2 | block that one device | 14.000 | 70.400 | 70.36 | -0.040 | Green port verdict on block frame 75 |
| 3 | turns on Unfollow | 1.380 | 74.940 | 75.00 | +0.060 | Unfollow selected on frame 46 |
| 3 | zero locations | 11.920 | 85.480 | 85.52 | +0.040 | Zero and its label outlined |
| 3 | tries again | 13.900 | 87.460 | 87.48 | +0.020 | Retry count advances on frame 194 |
| 3 | refused | 15.040 | 88.600 | 88.64 | +0.040 | Refused attempts counter changes on frame 249 |
| 4 | high-priority QNX signal | 4.600 | 94.160 | 94.16 | 0.000 | Crash pulse and SOS lane light on pulse frame 84. The priority outline stays through “signal”. |
| 4 | exact location | 11.870 | 101.430 | 101.48 | +0.050 | Release verdict outlined next to the timings |
| 5 | kill the guardian | 2.360 | 110.840 | 110.88 | +0.040 | Kill and immediate process change on death frame 105 |
| 5 | restarts it in about fifty milliseconds | 6.480 | 114.960 | 114.96 | 0.000 | Cut to the restarted guardian and the serving time |
| 5 | fifty milliseconds | 7.650 | 116.130 | 116.08 | -0.050 | Outline on the captured 50 ms (emulated) value |
| 5 | still in Unfollow | 8.945 | 117.425 | 117.44 | +0.015 | Outline moves to RESTARTED · UNFOLLOW |
| 6 | A request | 3.430 | 125.990 | 126.00 | +0.010 | Pending confirmation on request frame 25 |
| 6 | user 200 | 5.040 | 127.600 | 127.60 | 0.000 | Refused command appears in the console |
| 6 | is refused | 6.110 | 128.670 | 128.68 | +0.010 | Highlight on refusal, gate frame 12 |
| 6 | user 205 | 9.410 | 131.970 | 132.00 | +0.030 | Mode and console change together on gate frame 120 |
| 6 | confirm | 10.870 | 133.430 | 133.44 | +0.010 | Committed mode outlined on gate frame 130 |
| 7 | change one byte | 3.280 | 139.640 | 139.68 | +0.040 | Test copy result on copy frame 14 |
| 7 | exact record that changed | 6.690 | 143.050 | 142.96 | -0.090 | Mismatch at #141 beside 145 intact entries |
| 8 | Telltale also uses AI | 0.070 | 149.070 | 148.92 | -0.150 | Rejected test answer. The separate accepted excerpt joins at 149.92 s. |
| 8 | only approved wording is shown | 9.815 | 158.815 | 158.80 | -0.015 | Rejection leaves. The accepted synthetic answer remains alone and settles at 159.60 s. |
| 9 | So with Telltale | 0.055 | 161.095 | 160.92 | -0.175 | Unfollow proof and signed result |
| 9 | Telltale · closing title | 5.880 | 166.920 | 166.92 | 0.000 | Single-link end card begins to fade in |

## Picture decisions

- [NavigationMap.swift](../../telltale/video/edit/intro3d/NavigationMap.swift) draws the fictional district at night. The roads step from mid-grey to a lighter arterial against a `#1C222B` base. The street names have dark outlines, and the parks and water are muted green and deep blue. The [route generator](../../telltale/video/edit/intro3d/survey.py) reproduces the original coordinates. The Home and Pool pins use house and swimmer symbols. The map needs no Blender render.
- The map, X-ray and return use the same 336 × 728 handset (9:19.5), with a 9 px bezel, round camera hole and side buttons. “Someone else's phone · carmaker app” sits above the handset, beside the reporting credit during the opening. The amber line still meets the bezel at (1372, 502).
- The map extends behind the status bar and translucent My Car header. It keeps the 40% crop from x = 240 to 1035. The v7.4 check cut measured a maximum offset of 0.687 px between the dots in the 93 fully visible shared map frames.
- At 30.84 s the phone returns with a grey Offline badge in place of Live. The sheet reads “Last seen near Larkbend Park” and “Last updated Thu 18:10”. The dimmed phone map stays still while the cyan route continues on the main map.
- The [locked processor still](../../telltale/video/edit/intro3d/guardian.py) took **13.864 s** including the PNG write on the Apple M5 GPU. Cycles rendered 2560 × 1440 at up to 256 adaptive samples. The 57 mm camera projects the lid centre, output and input to (960, 350), (960, 494) and (960, 249). The grey print sits on textured black epoxy under neutral area lights. The metal lip catches the rim light. The original data lines, question, verdicts and receipts remain registered.
- The amber dot reaches the pool before the follower’s phone appears. The [reporting credit](../../README.md#problem-and-potential-impact) stays above the two maps. The week and streets are illustrative. The illustration label fades over the first half second of the dashboard.
- The mode change precedes the refusal. Between the two, the carmaker card clears its Exact result. Cloud and insurer disclosure receipts, the Unfollow mode change and the grouped cloud refusal are the only receipts shown on the chip. The phone keeps the last shared position through “on Thursday”. Only the navigation dot continues.
- At 41.76 s the view changes from the recorded Unfollow example to a separate Sharing capture. The subtitle for “Now here is the real software” uses the same lettering on both sides of this cut.
- The [picture edit](../../telltale/video/edit/picture_v72.py) shortens repeated pictures and lengthens holds. It checks every luma and chroma plane above the caption strip. A change greater than eight code values at any pixel protects that frame. This allows for small compression differences between stills. Each marked result and the frames on either side of the console change stay in order. The shot index is saved locally in `out/v7/final/frames.json`.
- The Beat 5 restart card reads **50 ms (emulated)** in the Serving column. The close-up lands on “restarts it”, then the outline moves from the measurement to the retained mode.
- The proof comparison keeps the 145-entry live record separate from the changed copy at entry 141. Beat 8 compares two excerpts from different moments of the capture until the approved wording cue.

## Evidence labels

The labels sit in empty space in the [original panels](../../telltale/video/edit/build_v4.py#L264-L280). The compositor checks the space under the labels and outlines on every frame before applying them. Times run up to the next cut.

| Beat | Exact overlay | Placement and timing |
| --- | --- | --- |
| 4 | `this run · QEMU, emulated` | 99.72–104.16 s, immediately below the [144 µs and 415 µs readings](EDIT-v4-NOTES.md#evidence-and-limitations). |
| 6 | `the in-car tool runs as user 205` | 132.00–136.24 s, alongside the root console’s `/data/telltale/ttctl confirm` in 6c. Begins on source frame 120, after the `as 200` refusal. |
| 6 | `(UTC)` | Beside the system log header in 6b at 127.60–132.00 s (03:56:57.350) and in 6c at 132.00–136.24 s (03:57:06.056). The dashboard clock is unchanged. |

**User 205.** In the [recorded build](../../telltale/video/capture/CAPTURE_LOG.md#L224-L231) (`af142f8`), [`ttctl confirm`](../../telltale/qnx/src/ttctl.c#L77-L83) calls [`tt_set_identity`](../../telltale/qnx/src/common.c#L173-L180) when launched as root. It must switch to [`TT_HMI`, user ID 205](../../telltale/qnx/include/telltale.h#L37-L44), before opening `/dev/location-confirm`. [`tt_super`](../../telltale/qnx/src/tt_super.c#L33-L47) starts the dashboard server as user 200. The console tool makes its own identity change. [Request 137](../../telltale/video/capture/CAPTURE_LOG.md#L295-L307) shows the refusal for 200 followed by confirmation as 205.

**Log clock.** The [target C](../../tools/qemu/target-c.env#L2-L4) boot configuration at `~/qnx-targets/qemu-aarch64le-c/output/build/ifs.build`, line 30, sets `setconf TIMEZONE UTC0`. The [capture script](../../telltale/video/capture/capture.ts#L326-L329) reads the QNX log with `slog2info`. The two times for request 137 agree to within one second with the UTC capture events in `r2/net-take2.log` and `r2/beat-6c.console.txt`.

## Beat 8 provider cover

The only visible Google mark was “Gemini” in the green heading of the accepted example. The heading now reads “AI answer · accepted by QNX”. The patch uses the original system semibold at 33 px in `#62DFA0` on `#0B0E11`. The right edge of “AI” aligns with the old word’s right edge. The rest of the heading stays in place. The rejection has no provider mark. The old v4 captions, including the provider reference, are already removed by the full caption strip replacement.

The [body compositor](../../telltale/video/edit/picture_v72.py) covers source rectangle `700, 392, 116, 44` in `out/v4/gemini.mp4` on source frames 0–274. It applies the cover before upscaling. The table gives **x, y, width, height** in pixels from the upper left. Film frames start at zero, run at 25 fps and include both endpoints. The 275 covered frames run from 149.92 s up to the cut at 160.92 s. The last column gives the corresponding positions in the 4K masters.

| Film frames | 1920 × 1080 check | 3840 × 2160 mapping |
| ---: | --- | --- |
| 3748–3970 | 700, 604, 116, 44 | 1400, 1208, 232, 88 |
| 3971 | 700, 602, 116, 44 | 1400, 1204, 232, 88 |
| 3972 | 700, 598, 116, 44 | 1400, 1196, 232, 88 |
| 3973 | 700, 592, 116, 44 | 1400, 1184, 232, 88 |
| 3974 | 700, 582, 116, 44 | 1400, 1164, 232, 88 |
| 3975 | 700, 570, 116, 44 | 1400, 1140, 232, 88 |
| 3976 | 700, 558, 116, 44 | 1400, 1116, 232, 88 |
| 3977 | 700, 544, 116, 44 | 1400, 1088, 232, 88 |
| 3978 | 700, 530, 116, 44 | 1400, 1060, 232, 88 |
| 3979 | 700, 514, 116, 44 | 1400, 1028, 232, 88 |
| 3980 | 700, 498, 116, 44 | 1400, 996, 232, 88 |
| 3981 | 700, 482, 116, 44 | 1400, 964, 232, 88 |
| 3982 | 700, 466, 116, 44 | 1400, 932, 232, 88 |
| 3983 | 700, 452, 116, 44 | 1400, 904, 232, 88 |
| 3984 | 700, 438, 116, 44 | 1400, 876, 232, 88 |
| 3985 | 700, 426, 116, 44 | 1400, 852, 232, 88 |
| 3986 | 700, 414, 116, 44 | 1400, 828, 232, 88 |
| 3987 | 700, 404, 116, 44 | 1400, 808, 232, 88 |
| 3988 | 700, 398, 116, 44 | 1400, 796, 232, 88 |
| 3989 | 700, 394, 116, 44 | 1400, 788, 232, 88 |
| 3990–4022 | 700, 392, 116, 44 | 1400, 784, 232, 88 |

I checked the header, counts, rejection and accepted example against their source strips across all 300 Beat 8 frames (3723–4022). Every luma and chroma sample outside the cover matched before encoding, including the numbers, “synthetic” and both verdicts. The reviewer checks the replacement letters and background after decoding.

## Sound and verification

A gentle single-pole 80 Hz high-pass filter precedes gain matching. A lookahead limiter at four times the sample rate catches peaks. The dialogue has no added de-essing or broadband compression. Effects duck 9 dB under the voice. The paired pings end at 26.64 s. Only the recording plays until the sustained chord at the dashboard cut.

| Stage | Integrated LUFS | True peak dBTP |
| --- | ---: | ---: |
| Dialogue | −16.0 | −2.2 |
| Decoded check cut | −16.0 | −2.0 |

The [reviewer](../../telltale/video/edit/review_v72.py) checks each source hash and decoded length, compares all ten complete takes with the voice track at zero lag, and checks the encoded sound against the mix. The lowest correlation was 0.998. The v7.3 and v7.4 encoded audio streams have identical SHA-256 hashes. The route, shot timings, subtitles and body movie are unchanged. The picture check covers all 4,421 frame times, the source credit, the illustration fade, the repository and feature lines, 327 frames with editorial labels, 64 subtitle cues and 36 source-frame comparisons. The subtitle text comes from the lock and uses at most two lines. The body caption strip begins below the dashboard evidence. The guardian uses a single lower line to clear the signed receipts.

[Rebuild the check cut](../../telltale/video/edit/README.md#v74--recorded-narration-check-cut).

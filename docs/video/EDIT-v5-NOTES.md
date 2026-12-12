# Telltale · Edit 5 · The Other Side of the Bridge

The [approved opening](INTRO-CONCEPTS.md#p--the-other-side-of-the-bridge) replaces the first 20 seconds. The viewer follows a car, discovers whose phone it appears on, and sees exactly which connection to watch in the QNX demo. The recorded dashboard supplies the ending. The captions cut is silent.

## Final Beat 0 narration

Read as though you’re pointing something out to one person. Leave the camera lift silent. Start the second line when the phone is fully in view. Keep the line about the reported abuse level and matter-of-fact.

> That’s your car.
>
> This isn’t your phone.
>
> Your car can share its location through the carmaker’s app.
>
> Abusive partners have used that access to follow people.
>
> Drivers may never see this.
>
> Telltale shows the app.
>
> Unfollow stops that sharing.

The read is 39 words in 20 seconds. The average is 1.95 words per second including the pause. The fastest cues are 2.5. The question above the display and the prototype label are visual only.

| Time | Frames | Read cue | What changes on screen |
| --- | ---: | --- | --- |
| 0:00.00–0:01.80 | 0–44 | That’s your car. | Low 52 mm front three-quarter track. One white hatchback, one lane, no pin. |
| 0:01.80–0:04.20 | 45–104 | Leave 2.40 s silent. | The camera rises and pulls back. The crossing fits on a handset beside a coffee cup. The app name, roof ring and amber pin come into view. |
| 0:04.20–0:06.00 | 105–149 | This isn’t your phone. | Hold the camera still for 45 frames. The car keeps rolling. |
| 0:06.00–0:10.00 | 150–249 | Your car can share… | Cut to the same crossing on a flat fictional map. One pin updates on the carmaker’s app. |
| 0:10.00–0:14.00 | 250–349 | Abusive partners… | Hold that one position while the reporting line lands. |
| 0:14.00–0:16.40 | 350–409 | Drivers may never see this. | The amber span becomes the underline under Exact location. The surround asks “Who gets your location?” |
| 0:16.40–0:18.00 | 410–449 | Telltale shows the app. | The recipient row stays put. The title identifies the QNX 8.0 prototype and simulated inputs. |
| 0:18.00–0:20.00 | 450–499 | Unfollow stops that sharing. | A fine blue outline draws attention to the available control and clears. Sharing stays selected. No click. |

## Recording windows

Use this table for the v5 cut and the [spoken text for Beats 1–9](VOICEOVER.md). The earlier script has different timestamps. Record one take per beat. The maximum includes pauses within the take and excludes quiet handles before and after it. End times are exclusive.

| Beat | Start | End | Max seconds | Picture to follow |
| --- | ---: | ---: | ---: | --- |
| 0 | 0:00 | 0:20 | 20 | Bridge, phone, map, recorded recipient and control. Use the read above. |
| 1 | 0:20 | 0:37 | 17 | The bezel clears to Sharing. Processes at 0:22.40, device paths at 0:27.60, simulated inputs at 0:32. |
| 2 | 0:37 | 0:48 | 11 | The tag and port device are separate findings. Port view at 0:42.52. |
| 3 | 0:48 | 1:11 | 23 | Unfollow, zero, refusal of the open connection and retries. |
| 4 | 1:11 | 1:33 | 22 | Crash signal, simulated SOS, emulated timings, cloud still cut off. |
| 5 | 1:33 | 1:49 | 16 | Guardian restart, restored mode and verified log. |
| 6 | 1:49 | 2:05 | 16 | Second take after reset. User 200 refused, then user 205 confirms at 1:57.80. |
| 7 | 2:05 | 2:24 | 19 | Verify the live chain, test the copy at 2:13, compare at 2:17.80. |
| 8 | 2:24 | 2:39 | 15 | Rejected test answer. Gemini acceptance at 2:28. Start the approved sentence at 2:30.80. |
| 9 | 2:39 | 2:45 | 6 | The real Cut off tile and the zero in the displayed Unfollow window. Finish with “Open source, MIT licensed.” |
| End card | 2:45 | 2:51 | 0 | Six silent seconds. |

Keep the approved final sentence of Beat 8 verbatim.

> QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

## What the images establish

- **0–5 s.** The same bridge and car come into view on someone else’s phone. A single continuous lift preserves the car’s identity.
- **5–10 s.** The carmaker’s app can show a location. The miniature gives way to a single map pin. The illustration depicts no remote video feed or trip history.
- **10–15 s.** [The reported misuse](../../README.md#problem-and-potential-impact) explains why this matters. The match leads directly to the recorded app tile. The prototype identifies the recipient app. It does not identify the person looking at a handset.
- **15–20 s.** The recipient and available control are visible together. The first actual Unfollow action is in Beat 3. It cuts access for the simulated carmaker cloud. Navigation remains exact, the insurer receives speed only, the port device has its own Block action and local simulated SOS is separate.

Every illustrated frame carries `ILLUSTRATION · not a real incident or place` and `Reported: The New York Times, Dec 31, 2023`. Both clear with the bezel at frame 500. The cockpit is an illustration containing real captured screen excerpts. The recorded run uses QNX 8.0 in QEMU with simulated inputs.

## Finish and hand-off

The [Blender scene](../../telltale/video/edit/intro3d/bridge.py) builds the bridge, river, lit model, unbranded handset, cup, saucer and walnut table procedurally. The compact keeps its individual round lamps and five-spoke wheels. The crane eases in both angle and distance on a fixed 52 mm lens. Only the car and axles have shutter motion. The camera, pin and lettering stay fixed within each exposure. The driver’s screen, captions and source labels remain outside the 3D colour transform.

The [edit](../../telltale/video/edit/build_v5.py) holds the first captured frame for an additional 50 frames in the illustrated cockpit. It then uses frames 0–99 of `beat-1.webm` at native scale, followed by the existing Beat 1 shot beginning at source frame 100. The three excerpts stay at (320, 200), (320, 330) and (320, 660). Those excerpts retain their positions when the illustrated surround disappears. The last six seconds of demo footage show the real proof before the silent card. The [v4 evidence notes](EDIT-v4-NOTES.md#evidence-and-limitations) still apply to the body.

## Delivery and review

The [rebuild instructions](../../telltale/video/edit/README.md) cover the quarter-size test, the production render and the [verification pass](../../telltale/video/edit/review_v5.py). The local delivery directory is `~/Desktop/telltale-out/`.

- `telltale-captions-v5.mp4` is the silent captions master. The owner’s voice has yet to be recorded.
- `frames-v5/lift-test.mp4` is the full-speed 480 × 270 motion test at 25 fps. It uses fewer samples than the final.
- `frames-v5/intro-contact.png` reads left to right, top to bottom. It includes both 0.00 and 20.00 seconds. Each of the 81 cells gives the requested quarter second and the nearest actual frame. At 25 fps each quarter second is 6.25 frames. Ties go to the later frame. The index lists the exact presentation times.
- `frames-v5/match-349.png` and `match-350.png` straddle the cut. Compare `illustration-last-499.png` with `first-live-500.png` for the bezel hand-off. `beat-9-cut-off.png` is the recorded bookend. All frame numbers are zero-based.

### Final checks

- `ffprobe` measured **171.000 s** at 1920 × 1080, 25 fps, 4,275 frames, H.264 BT.709. Every decoded sample of the 48 kHz stereo AAC track was zero.
- Both text labels and the scheduled caption states passed on all 500 illustrated frames. The camera reached its final position at frame 105 and stayed there through frame 149. The handset uses a plain bezel without the concept still’s gesture bar.
- On decoded frames 349 and 350, the amber line spans **x714–955 at y576** in both images. The Sharing selection remained active throughout the inset and first live frame.
- The 3,775 decoded frame hashes and presentation times from frame 500 through the end match v4. That includes Beat 9 and the six-second end card.

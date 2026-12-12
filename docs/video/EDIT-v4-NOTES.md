# Telltale demo · edit 4

**2:51.00 · 4,275 frames · 1920×1080 · 25 fps · BT.709.** The captions cut is silent. The picture gives the opening 20 seconds and the discovery sequence 11 seconds. The last six seconds belong to the end card.

## What a viewer understands

| Time | First viewing |
| --- | --- |
| 0:00–0:05 | The car itself can be the tracker. The orange pin stays above its roof as the street passes. |
| 0:05–0:10 | The car keeps sending its position to the carmaker’s app. Someone looking at the phone can follow it. |
| 0:10–0:15 | People have used this access to follow partners. From the driver’s seat, who can see that location is unclear. |
| 0:15–0:20 | The dashboard warning lamp leads into Telltale. The driver can see the recipients and has an Unfollow control on QNX. |

## Proposed Beat 0 for owner approval

Read one line every four seconds. Leave space after “car.” The dashboard asks “Who gets your location?” on screen during line four.

> The tracker was the car.
>
> Your car can keep sending its location to the carmaker’s app.
>
> Abusive partners have used car apps to follow people.
>
> From the driver’s seat, you may have no idea.
>
> Telltale on QNX lets you see and stop that sharing.

The captions use these lines. [VOICEOVER.md](VOICEOVER.md) remains unchanged. The [report cited in the project README](https://www.nytimes.com/2023/12/31/technology/car-trackers-gps-abuse.html) appears as plain text from the opening frame through 0:12. The illustration label stays up through frame 499. A single remote phone keeps the meaning of the pin precise. In this demo the insurer gets speed only, and an unknown device requesting location is a separate finding.

## Recording windows

Use these times in place of the v3 timecodes. The maximum covers the spoken take, excluding silence around the recording. Times are minutes and seconds. End times are exclusive.

| Beat | Start | End | Max seconds | Picture cue |
| --- | ---: | ---: | ---: | --- |
| 0 | 0:00 | 0:20 | 20 | Car, app, reported misuse, warning lamp, Telltale |
| 1 | 0:20 | 0:37 | 17 | Live Sharing, QNX processes, device paths, simulated inputs |
| 2 | 0:37 | 0:48 | 11 | Two findings, then the port-device view at 0:42.52 |
| 3 | 0:48 | 1:11 | 23 | Unfollow, zero, open connection refused, retries |
| 4 | 1:11 | 1:33 | 22 | Crash signal, simulated SOS, emulated timings, cloud still cut off |
| 5 | 1:33 | 1:49 | 16 | Guardian restart, restored mode and checked log |
| 6 | 1:49 | 2:05 | 16 | Reset, request held, user 200 refused, user 205 confirms |
| 7 | 2:05 | 2:24 | 19 | Verify, test the copy at 2:13, compare at 2:17.80 |
| 8 | 2:24 | 2:39 | 15 | Rejection, Gemini acceptance at 2:28, approved line at 2:30.80 |
| 9 | 2:39 | 2:45 | 6 | Unfollow proof and close |
| End card | 2:45 | 2:51 | 0 | Hold in silence |

Beat 8 ends with the approved sentence verbatim.

> QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

The narrator should still read “Open source, MIT licensed.” at the end of Beat 9. The end card carries that information once, as in v3.

## Camera and edit decisions

In v3 the crop often changed scale and direction while counters advanced. The viewer had to find the same number again, and the crop crossed neighbouring headlines and panel edges. V4 uses two tracking shots at constant speed, then locks the camera. The body uses straight cuts between fixed views at native size, 1.5× and 2×. Amber outlines direct attention within a view. A dedicated lower strip keeps captions off the evidence.

| Time | From | To | Reason |
| --- | --- | --- | --- |
| 0:00–0:04 | Three-quarter view, road position 0 m | Same framing at 8.02 m | Follow the only car and let the hook land. |
| 0:04–0:12 | Cut to a side view at 8.10 m, car left | Same framing at 24.22 m, app right | Track at the same speed as the car. Three pins cross the arc as the phone marker advances. The angle holds through the change of caption at 0:08. |
| 0:12–0:16 | Fixed dashboard, dim lamp | Lit lamp and question | The light rises over 0.8 s and holds. This is the warning light that gives Telltale its name. |
| 0:16–0:20 | Lamp | Captured tiles and mode selector in the same bezel | Show the proposed answer and label the prototype. |
| 0:20–0:37 | Illustrated cockpit | Same tiles, then process and path panels at 0:22.40 and 0:27.60, then Screen at 0:32 | The bezel drops away with the tiles at identical coordinates. The split keeps the carmaker tile beside the QNX evidence. |
| 0:37–0:48 | Complete findings card at 1.5× | Port device at 2× | Hold the control through the click and the blocked state. |
| 0:48–1:11 | Screen at 1× | At 0:59, connection at 2× beside proof at 1.5× | Follow the refusal from left to right. The zero and retry count stay visible together. |
| 1:11–1:33 | Process diagram and controls at 1.5× | At 1:17.60, guardian and SOS card at 2×, then Screen at 1:27 | Show the lane changing before reading the two separate timings. |
| 1:33–1:49 | Same diagram and controls | At 1:41.80, guardian at 2× and recovery cards at 1.5× | Compare the restored mode with the restart and log evidence. |
| 1:49–2:05 | Screen at 1× | At 1:53, fixed X-ray and console | Preserve the held request through the last refused frame. Only the console contents change at confirmation. |
| 2:05–2:24 | Mode control and latest records | Same 2× verify controls, then paired 2× excerpts | Keep the click in place. Compare the edited record and live chain from the same source frame. |
| 2:24–2:39 | Rejected text at 2× | Accepted row at 2× | The 1.5× referee strip stays put. The AI and synthetic labels travel with the accepted text. |
| 2:39–2:51 | Screen at 1× | Six-second MIT card | Hold the proof, then fade into the closing credit. |

## Evidence and limitations

- All 3D objects came from the [Blender scene](../../telltale/video/edit/intro3d/scene.py). The revised compact car has a rounded shell, separate circular lamps, five-spoke wheels, an orange pin and a roof ring. The miniature street and phone grid are fictional. The illustrated cockpit is a composite. The demonstration runs on QNX 8.0 in QEMU with simulated inputs.
- The recorded panels are excerpts. The first console insert is a separate, abridged scheduling capture. The process map’s user IDs and priorities describe the configuration. The console shows measured scheduling output. A process ID identifies one running instance and may differ between captures.
- The edit uses short setup holds before blocking, the crash signal, restart and the Sharing request. At 1:49 the second take begins after a reset. The console confirmation first appears at 1:57.80, frame 2945, on the first Sharing frame. Frame 2944 still shows the refusal. The confirmation control in this test is the in-car console tool.
- The filmed SOS values are 144 µs for release by the guardian and 415 µs for receipt by the simulated SOS client. The restart card shows 50 ms. These are individual emulated readings. The copy test catches entry 141 while the live chain reports 145 entries intact.
- Beat 8 skips the provider wait between source seconds 7.00 and 9.52. The last fresh frame used is at 15.80 s in `beat-8.webm`. It holds for 4.68 s to finish the sentence. The rejected text and fresh synthetic row are separate excerpts. The final proof holds two seconds. The edit does not measure provider latency.
- The real voice has yet to be recorded. No public repository URL was supplied, so the existing card omits the placeholder. The [build instructions](../../telltale/video/edit/README.md) describe the URL option and the separate v4 build.

## Delivery check

`ffprobe` reports 171.000 seconds. All 4,275 pictures decoded with consistent colour metadata. The decoded 48 kHz stereo AAC samples were zero. The [review script](../../telltale/video/edit/review_v4.py) checks the label region, body margins and burned-in cue intervals. I inspected the rendered opening, body views, crop boundaries, verdicts and confirmation change. The longest caption rate is 16.85 characters per second.

The delivery directory is `~/Desktop/telltale-out/`. The movie is `telltale-captions-v4.mp4`. Under `frames-v4/`, `intro-contact.png` reads left to right in rows of five, from 0:00 to 0:19.5. Half-second samples alternate 13 and 12 frames. The folder includes the updated checkpoint, start/middle/end frames, beat stills, extra evidence frames and `index.tsv` with zero-based indices.

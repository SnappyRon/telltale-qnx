# Telltale v8.1 · From the instrument cluster to the centre display

The five 1920 × 1080 stills are in `~/Desktop/telltale-out/frames-v8/`. The driver sees the usual warning lamps behind the wheel. The camera travels sideways to the **centre display**, where Telltale's Screen view identifies the recipients. The push through the glass starts on the carmaker's amber card.

## Shot list

Times are seconds from the start of [v7.4](EDIT-v7-NOTES.md). Frame intervals include both numbered frames, at 25 fps. The three shots join in one continuous move. The five stills sample the move.

| Shot | Window | Frames | Duration | Camera and narration |
| --- | --- | --- | ---: | --- |
| 1 · Over the shoulder to the cluster | 14.60–17.00 | 365–424 | 60 frames · 2.40 s | Leave the X-ray after “shows it live.” The driver stays in soft shadow. Follow his right thumb toward the selector, then ease into his view of the wheel. Hold on the four lamps and clear fifth position during “The driver can't see that line or cut it.” |
| 2 · Cluster to centre display | 17.00–19.04 | 425–475 | 51 frames · 2.04 s | As the sentence ends, slide right along the dashboard trim. Bring the centre display into view on “Telltale.” Settle on the amber cloud and four recipients, then move closer to the carmaker card. |
| 3 · Through the centre glass | 19.04–21.44 | 476–535 | 60 frames · 2.40 s | Keep the card's amber underline aligned with the incoming request. Let the refracting edge cross the frame as focus shifts to the software diagram. Level out over the matte chip on “on QNX.” Fade the diagram labels in place for the first verdict. |

The move uses the last 2.44 s of the X-ray hold, the 0.48 s dissolve and 3.92 s of the original chip build-up. **171 frames replace 171 frames.** The [locked words](SCRIPT-FULL-LOCKED.md), audio and subtitle windows stay at their v7.4 times. The first verdict remains at 21.44 s, Unfollow settles at 26.64 s and the film remains **176.84 s**. The [final edit](EDIT-v7-NOTES.md) uses these same windows.

## Style frames

| File | Time | Frame | What to check |
| --- | ---: | ---: | --- |
| `cockpit.png` | 15.20 | 380 | Both displays lead the eye. The driver's head, shoulder and hands are dark and slightly out of focus. The car is stationary. |
| `cluster.png` | 16.96 | 424 | The original oil, tyre pressure, battery and seat-belt symbols and clear fifth space. Speed is zero and P is selected. |
| `centre.png` | 18.24 | 456 | Screen is selected. The amber LOCATION OUT lamp reads “2 off-car”. Navigation, the carmaker app, the insurer and emergency SOS appear above the Sharing control. |
| `through.png` | 19.44 | 486 | The same carmaker card, including “Last sent 18:10” and “Exact location”, remains on the near side of the centre glass as the guardian comes into focus. |
| `architecture.png` | 20.00 | 500 | The approved “QNX 8.0 · Software diagram” with the five callers aligned to the upcoming verdicts. The recomposited PNG matches the approved v8 frame byte for byte. |

### Screen source

The [dashboard footer](../../telltale/web/src/App.tsx#L926-L935) identifies Screen as the car's centre display. The [offline capture](../../telltale/video/edit/intro3d/centre.mjs) renders the actual [TopBar](../../telltale/web/src/components/TopBar.tsx) and [DriverView](../../telltale/web/src/components/DriverView.tsx) components using the project's styles, fonts and icons. The console layout keeps the header, headline, recipient row and mode controls in one column. The records, activity strip and side rail are outside this view. The original review stills include the sample-data badge. For the film the offline capture hides the badge and checks that neither a sample-data nor a live-source claim appears. The illustration label remains on screen.

The [README screenshot](../../telltale/web/screenshots/01-sharing.png) shows 44 km/h. This illustration uses a stationary Sharing example at 0 km/h and 18:10 to match the cluster. The [lamp count](../../telltale/web/src/components/TopBar.tsx#L52-L94) includes the carmaker cloud receiving exact location and the insurer receiving speed alone. The compositor takes the carmaker tile's bounds from the rendered layout, so the transition uses the same pixels as the centre screen. The conventional cluster has no Telltale controls.

## How to read the diagram

- [Simulated GNSS](../../telltale/qnx/src/gnss_sim.c#L35-L44) supplies position to [`locd`](../../telltale/qnx/src/locd.c#L1441-L1467). This process is the QNX resource manager, the program that [handles reads of `/dev/location`](../../telltale/qnx/src/locd.c#L1701-L1735). The chip is the existing visual shorthand for the software. Its screen position makes no claim about hardware placement.
- [QNX supplies the caller's effective user ID](../../telltale/qnx/src/ipc.c#L7-L15). The guardian [checks it on reads](../../telltale/qnx/src/locd.c#L1105-L1133). Navigation is 210, the carmaker cloud 220, the insurer 230 and simulated SOS 240. The dashed SOS path shows readiness. The [supervisor](../../telltale/qnx/src/tt_super.c#L33-L46) runs the processes and restarts them after failure. The [signed record](../../telltale/qnx/src/ledger.c#L297) covers disclosures such as cloud location and insurer speed.
- The [port device](../../telltale/qnx/src/obd_gw.c#L310-L329) uses ID 271 and a separate gateway, `obd_gw` at `/dev/obd`. The illustrated state assumes the driver has already blocked that device, matching the next verdict. The vertical divider keeps this path separate from the four location clients.

## Measured still costs

Seconds measured on the edit Mac, Apple M5 10-core GPU, Blender 5.3.1 Cycles with Metal, adaptive threshold 0.045 and up to 128 samples. Scene preparation and the Cycles render including the intermediate PNG write were timed separately. The Swift pass includes reading the plate, drawing the graphics and writing the finished PNG.

| Frame | Scene setup | Cycles | Swift | Total seconds |
| --- | ---: | ---: | ---: | ---: |
| Cockpit | 0.658 | 9.449 | 0.090 | 10.197 |
| Cluster | 0.574 | 10.146 | 0.085 | 10.805 |
| Centre | 0.552 | 8.359 | 0.084 | 8.995 |
| Through | 0.040 | 7.792 | 0.081 | 7.913 |
| Architecture | — | — | 0.102 | 0.102 |

The diagram reuses the [matte processor still](EDIT-v7-NOTES.md#picture-decisions) at its existing registration. Generating the shared Swift artwork took 0.403 s once. The one-time offline screen capture, process launch, compilation, proofing and file delivery are outside the table. The [master build instructions](../../telltale/video/edit/README.md#final-uhd-masters) cover the moving camera and production resolution.

## Rebuild the five stills

Run from `telltale/video/edit` with the v7.4 check intermediates, the v6 camera track, the matte plate and the approved narration manifest in place. The Screen capture uses Node, installed web dependencies in this or the main checkout and locally installed Playwright Chromium. It runs offline. [The scene](../../telltale/video/edit/intro3d/cockpit.py) produces individual plates. [The artwork](../../telltale/video/edit/intro3d/CockpitArt.swift) supplies the instrument textures, the diagram and the final overlays. [The proof step](../../telltale/video/edit/style_v8.py) checks the 171-frame timing, dimensions, four illuminated symbols, clear position and amber screen details. It compares the illustration label and subtitles to the corresponding v7.4 frames.

```sh
python_bin=/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13
node intro3d/centre.mjs
"$python_bin" style_v8.py prepare
blender -b --factory-startup --python-exit-code 1 -P intro3d/cockpit.py -- cockpit 1920 128
blender -b --factory-startup --python-exit-code 1 -P intro3d/cockpit.py -- cluster 1920 128
blender -b --factory-startup --python-exit-code 1 -P intro3d/cockpit.py -- centre 1920 128
blender -b --factory-startup --python-exit-code 1 -P intro3d/cockpit.py -- through 1920 128
"$python_bin" style_v8.py deliver
```

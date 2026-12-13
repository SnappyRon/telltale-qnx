# Telltale opening v7.1c · The second dot

## Concept round

Seven equally weighted scores out of ten. The last column before the mean estimates how readily the shot fits five hours on the edit machine.

| Idea | Anchor | First viewing | Twist | Payoff | Feeling | Honesty | Build | Mean |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| The second dot | 10 | 10 | 9 | 10 | 9 | 9 | 9 | 9.43 |
| The forwarding address | 8 | 8 | 9 | 8 | 9 | 7 | 8 | 8.14 |
| The empty lamp | 9 | 7 | 7 | 9 | 6 | 7 | 9 | 7.71 |
| Carbon copy | 7 | 8 | 8 | 9 | 8 | 7 | 8 | 7.86 |
| The spare key | 8 | 7 | 8 | 7 | 9 | 6 | 8 | 7.57 |

1. **The second dot.** Follow the familiar dot on a navigation map. A second view of the very same turn lights up on someone else’s phone. Cut from the dot to the car’s roof at the same point in the frame. On the return, one dot moves and the other has become a last known position. The viewer can see which information survives the cut.
2. **The forwarding address.** A driver peels an old house number off a moving box. Through the windscreen a new number comes into focus. It is already visible on another screen. The app might show a fix without resolving a house number, and the removal needs a convincing human gesture.
3. **The empty lamp.** A cluster runs its ignition test. One unlit position reflects a distant map. The empty space becomes a telltale. The instrument is memorable but the viewer has to infer too much of the relationship. It also risks suggesting a production warning lamp.
4. **Carbon copy.** A strip of thin paper records a week of destinations. Lift it and a second copy sits underneath. Unfollow leaves the bottom sheet blank on the next line. A strong physical reveal, though it could confuse the app’s view with the guardian’s signed records.
5. **The spare key.** Two sets of keys used to hang together. One is returned, yet a map still updates beside the empty hook. Losing an account and surrendering a key are different things. The metaphor could imply that the prototype revokes a key.

**Choice** — The second dot clears 8.5 with a floor of 9. [Addendum 2](INTRO-V7.1-BRIEF.md#addendum-2-supersedes-the-narration-in-addendum-1-plain-documentary-narration) pairs a documentary read with a simulated trip. The view on the phone shows what the carmaker app receives. The last shared position remains visible after Unfollow. The dashboard then shows the prototype’s actual result.

## Picture lock for review

25 fps. Ranges include the first frame and exclude the end.

| Seconds | Frames | Direction |
| --- | --- | --- |
| 0.00–5.60 | 0–139 | Open on Monday 07:42 at Home. Set “Simulation · a car’s trips” below the illustration label. The amber trail starts on the Home pin and reaches the pool on Thursday at 18:10. |
| 5.60–9.60 | 140–239 | Hold on the pool. The narrator introduces the possibility of a second viewer, then names the newspaper. Fade the reporting credit in from 9.00 s. |
| 9.60–13.20 | 240–329 | “Someone else’s phone · Carmaker app” slides in. Both views share the same crop and pulses. Keep the source above the picture through the last map frame. Hold the dot over the roof position for 0.40 s. |
| 13.20–15.60 | 330–389 | Match the dot to the v6 roof. Leave the cut clear of the source line and phone. |
| 15.60–18.40 | 390–459 | One amber X-ray trace reaches the same handset. |
| 18.40–25.40 | 460–634 | Reveal the guardian, QNX user ID and verdicts in sequence. Dim the previous detail. The amber carmaker result and its receipt appear together. |
| 25.40–27.24 | 635–680 | Unfollow stops the amber flow and the pings. The green Cut off result holds for 1.76 s. Two red retries turn back. |
| 27.24–30.48 | 681–761 | The grey phone keeps its last update at Thursday 18:10. The cyan navigation route continues beyond the pool on the car’s map. |
| 30.48–33.00 | 762–824 | Fade out the illustration label on the recorded Unfollow row. Hold the dashboard at 115% for 1.50 s, then ease it into the body framing. The closing voice and a sustained chord resolve here. The Sharing run that follows is a separate capture. |

## Spoken read

Use the [recommended read](INTRO-V7-NARRATION.md#recommended-read) with the owner’s revised 1b and closing line. Give “who else” a little weight, then let “you decide” answer it over the dashboard. Read lines 7 and 8 in one breath.

| Line | Seconds | Words/s | Narration |
| ---: | --- | ---: | --- |
| 1 | 0.32–4.40 | 2.45 | That dot on your dashboard helps you find your way. |
| 2 | 4.40–8.36 | 2.53 | But you may not know who else is watching it. |
| 3 | 8.36–13.16 | 2.50 | The New York Times reported that abusers tracked partners through car apps. |
| 4 | 13.52–16.00 | 2.42 | The car itself sends its location. |
| 5 | 16.24–18.88 | 2.27 | The carmaker’s app shows it live. |
| 6 | 19.12–22.12 | 2.33 | Inside the car, Telltale checks who’s asking. |
| 7 | 22.20–25.32 | 2.56 | To stop sending location updates to that app, |
| 8 | 25.32–27.28 | 2.04 | the driver chooses Unfollow. |
| 9 | 27.72–30.48 | 2.54 | The app’s dot stops. Navigation keeps working. |
| 10 | 30.52–32.96 | 2.46 | Now you decide who sees it. |

### Timing changes from the recommended read

- The opening returns to 0.32–4.40 s. The revised second line runs from 4.40 to 8.36 s, starting 0.12 s earlier and ending 0.04 s later. Its ten words have 3.96 s.
- The report through the two maps keeps the recommended timing. The switch at 25.32 s is a subtitle change within a single spoken sentence.
- The closing line fills 30.52–32.96 s of the 30.48–33.00 s dashboard shot. The original 33.00 s duration and end-card budget remain in place.

## Credibility pass

- Keep `ILLUSTRATION · not a real incident or place` on all fictional images. The separate source credit reads `Reported: abusers have tracked partners through connected-car apps · The New York Times, Dec 31, 2023`. The [reporting reference](../../README.md#problem-and-potential-impact) concerns the pattern of abuse. This particular week is invented.
- The app illustrates access through the carmaker’s account. In the [prototype](../../telltale/qnx/src/locd.c) the external recipient is the demo cloud, user 220. The guardian is a QNX resource manager, the process serving requests to a device path. The ID belongs to the requesting QNX process.
- Navigation gets an exact fix, the insurer gets speed, and simulated SOS stays ready. The port block is separate. The body shows the Bluetooth tag being flagged. Follow [ADR-0006](../architecture/adr/0006-signed-ledger.md) for the signed records. Cloud and insurer entries cover disclosure windows. Show the mode change and the grouped cloud refusal once. Old information on the phone survives Unfollow.
- The street, map, handset, timing and optics explain the mechanism. The captured row comes from the existing QNX 8.0 demo with simulated sensor inputs.

## Body budget

Keep all spoken body words and every frame of changing evidence. Use the explicit still extensions in [the original edit](../../telltale/video/edit/build_v4.py). Take 10 frames from the 21-frame port lead, 32 from the 45-frame crash lead, 25 from the 45-frame restart lead and 8 from the 16-frame confirmation-request lead. Take 75 frames from the end card, leaving three seconds. Refit the affected subtitle and voice windows when assembling the master. Total savings are 150 frames. The 825-frame opening plus 3,625 remaining body frames is 178.00 s.

## V7.1c animatic checkpoint

The [editor](../../telltale/video/edit/README.md) writes `~/Desktop/telltale-out/telltale-v7.1-ANIMATIC.mp4`. The 33.00 s preview uses 1920 × 1080 H.264 at 25 fps, BT.709 and a temporary Samantha voice. The original six-sample v7 city, v6 street frames 96–225, guardian and captured row supply all the plates. No new 3D render was needed.

- The fitted 1b read runs from 4.440 to 8.320 s at 2.58 words/s. The report is spoken from 8.405 to 13.115 s. The source fades in from 9.00 to 9.28 s and remains above the two maps through frame 329. The roof cut at 13.20 s has a clean frame.
- The guardian reveals one card every 0.60 s starting at 21.44 s. The carmaker card and Cloud · exact receipt appear together at 22.04 s. At 25.48 s, amber gives way to the dashboard’s green, `#52D98F`. The last pair of red pulses represent rejected retries on the same feed.
- The location pings end at 25.48 s. The 0.51 s pause over the frozen phone starts at 27.239 s. The dashboard cut at 30.48 s brings in one sustained chord. The top note resolves from G to F sharp over D and A, then the chord fades out before 33.00 s. The closing take runs from 30.562 to 32.918 s. Decoded review audio measures −16.0 LUFS and −4.2 dBTP.
- The decoded checks covered 825 frames including 781 subtitled frames. The largest measured offset between corresponding live dots was 0.95 pixels in the phone view. The phone holds the same Thursday fix throughout the return. The exclusion check passed for the script and labels. The visual review checked the revised hook, the “Who’s asking?” label, the Unfollow subtitle change and clearance below the dashboard during the move.

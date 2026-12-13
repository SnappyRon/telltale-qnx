# Telltale · Opening film decision

**Make The Other Side of the Bridge (local review file `frames-v4/concept-bridge.png`, not included in the repo).** “That’s your car.” The camera lifts. The bridge you’re crossing fits on a phone beside a cup of coffee. “This isn’t your phone.” At six seconds the car becomes one map pin. At fourteen the bridge under it (local review file `frames-v4/concept-bridge-match.png`, not included in the repo) becomes the amber line under Exact location in the real dashboard (local review file `frames-v4/check-live-first.png`, not included in the repo). Now the audience knows which connection to watch when Unfollow is tested. The shadow (local review file `frames-v4/concept-shadow.png`, not included in the repo) has the strongest silhouette. The receipt (local review file `frames-v4/concept-receipt.png`, not included in the repo) has the closest tie to the signed log. All four reviewers chose the bridge after challenge, **9.14/10**, because it shows the car and another person’s access in the same shot.

## How to read the boards

These are proposals for the opening 20 seconds of [v4](EDIT-v4-NOTES.md). The film and recorded demo are unchanged. The four 1920 × 1080 PNGs linked here are local to this worktree layout, under `~/Desktop/telltale-out/frames-v4/`. They stay outside the public repository.

- Times are elapsed seconds at 25 fps. The right column is the complete read and doubles as the exact bottom caption. A silent beat clears that caption. Keep the action legible on mute.
- Every illustrated frame, including the cockpit composite, carries `ILLUSTRATION · not a real incident or place` at top left and `Reported: The New York Times, Dec 31, 2023` at top right. The [report cited in the project](../../README.md#problem-and-potential-impact) supports the line on misuse. The bridge, car, phone, wall and receipt are fictional.
- The last six seconds use a common hand-off. The question and prototype identification are editorial text on the surround, clear of the capture. Keep `Sharing` selected. At 20.00 the illustrated surround and its labels disappear. Beat 1 begins with `Telltale / Sharing`, `Captured dashboard` and the existing QNX, simulation and emulation labels. The recorded run follows its own timing.
- All three use original procedural geometry, the [rounded v4 compact](../../telltale/video/edit/intro3d/scene.py) with separate round lamps and five-spoke wheels, and the existing renderer’s system sans and Menlo. No external assets, badges, logos, geographic names, people or incident reconstructions. No sound cue has to sell the reveal.

## P · The Other Side of the Bridge

**Logline.** A driver crosses a bridge and we discover whose view of the journey we’ve been watching.

**Aha at 4.20 s (local review file `frames-v4/concept-bridge.png`, not included in the repo)** · The bridge your car is crossing stands on someone else’s phone.

Start so low the parapet hides the limits of the world. Keep the car near centre throughout a 52 mm crane back. At the stop, the near edge of the phone cuts diagonally across the lower third. Two machined keys catch light. The bridge, white car, open amber pin and roof ring sit on one axis above `Carmaker app`. A soft cup and saucer at upper right put the phone in a kitchen. Leave the owner of the phone out of frame. The ordinary setting is what makes the shot uncomfortable.

| Seconds | Camera, action and additional screen text | Read and caption |
| --- | --- | --- |
| 0.00–1.80 | Low front three-quarter track. Pearl hatch, moving wheels, lit arch running past the windows. Keep the phone edge and pin hidden. | That’s your car. |
| 1.80–4.20 | Rise and pull back on the same lens. Follow the roof in screen space. The river ends at glass. A side key, the complete bezel and the table enter in that order. The pin appears over the roof ring as the scale becomes clear. | *Silence* |
| 4.20–6.00 | Camera fully settled. Hold the entire handset for 45 frames. Let the car creep forward beneath the pin. `Carmaker app` is on the glass. | This isn’t your phone. |
| 6.00–10.00 | Cut on the crossing to a straight-down, flat map on that handset. Replace the entire model with a single updated position. The river and crossing preserve the geography. `Carmaker app` stays. | Your car can share its location through the carmaker’s app. |
| 10.00–14.00 | Hold the map (local review file `frames-v4/concept-bridge-match.png`, not included in the repo). One amber pin over the short amber span. No video feed, trail, second marker or watcher. | Abusive partners have used that access to follow people. |
| 14.00–16.40 | Cut on the span to the underline of `Exact location` in the real `Carmaker app` tile, in the illustrated bezel. Above it, `Who gets your location?` | Drivers may never see this. |
| 16.40–18.00 | Hold the recorded tiles. Replace the question with `Telltale · QNX 8.0 prototype · Simulated inputs`. | Telltale shows the app. |
| 18.00–20.00 | Keep that title. A fine editorial outline draws the eye to `Unfollow / Cut off the carmaker app`, then clears. No click. Cut away the bezel at 20.00. | Unfollow stops that sharing. |

**Owner’s read.** Say the first two lines as if you’re pointing something out to one person. Leave the lift silent. Give “phone” its ordinary weight. Keep the reporting line level.

> That’s your car.
>
> This isn’t your phone. Your car can share its location through the carmaker’s app. Abusive partners have used that access to follow people.
>
> Drivers may never see this. Telltale shows the app. Unfollow stops that sharing.

**The match.** In the second render, the bridge crosses x713–955 at y576. The pixels of the captured amber rule there span x714–955. Cut straight across that one-pixel difference. Keep the source tiles at 1× and the selector in place through frame 499 and the first live frame (local review file `frames-v4/check-live-first.png`, not included in the repo) at 500. Beat 3 refuses even the connection the demo cloud already had open, then its retries. Beat 9 returns to the same tile marked `Cut off` and zero locations sent to the carmaker cloud in the displayed window. Use that six-second proof as the bookend. No illustrated return, and no suggestion that earlier data disappears.

**Look and build.** Walnut under cool sapphire glass, satin metal, teal water, porcelain bodywork and one apricot marker. Warm backlight on the arch, broad cool key on the paint, blue edge on the chamfer. Focus on the roof and bridge, with enough depth for the label. Ease the crane into its stop, leave the wheels turning and keep the type free of motion blur. In Blender EEVEE, budget **91 render seconds per moving second** for the model and **53** for the map at the still settings.

**7.8 h** from approval. Allow 1.4 h to extend the set beyond the low camera and refine materials, 1.8 h for car travel, wheel rotation, camera and focus, 0.9 h for the map and registration, 1.0 h for captions, read timing and capture composite, 0.6 h for rendering, 1.2 h for one review and revision, 0.9 h for export and full playback. Test the move at quarter size and full speed first. If the phone reads late, cut from the same arch at road level to the locked wide by 4.20. Drop extra moving reflections before sacrificing the hold or flat map.

## S · The Wrong Shadow

**Logline.** A driver has the road to themselves until the light gives away a second kind of following.

**Aha at 4.60 s (local review file `frames-v4/concept-shadow.png`, not included in the repo)** · The only car on an empty road casts the shadow of a giant map pin.

Keep a 53 mm lens just off profile, the moving hatch low on the right and half the frame behind it empty. A warm pool on the wall has room for a shadow much taller than the car. As the next lamp takes over, the dark shape points back to the rear of the hatch. Its open centre stays lit. The viewer has already seen what an ordinary shadow looks like in this exact framing.

| Seconds | Camera, action and additional screen text | Read and caption |
| --- | --- | --- |
| 0.00–3.00 | Parallel track. Show the road behind, a first pool of light and a recognisable car shadow travelling with the hatch. | There’s nobody behind you. |
| 3.00–6.00 | Pass through the gap between lamps. In the next pool the shadow resolves into a hollow map pin by 4.60. Hold the same profile and speed. | Someone can still follow you. |
| 6.00–10.00 | Cut in on the pin’s bright centre. Keep the silhouette registered as it turns amber on a flat map filling the wall. Add `Carmaker app` immediately. | Your car can share its location through the carmaker’s app. |
| 10.00–14.00 | Hard cut square to the map. One location update. Hold `Carmaker app` beside that pin. Its open centre sits over the position of the captured app icon. | Abusive partners have used that access to follow people. |
| 14.00–16.40 | Replace the open circle with the round amber cloud icon in the filmed Sharing tile. Reveal the whole cockpit composite with `Who gets your location?` | Drivers may never see this. |
| 16.40–18.00 | Lock on the recipient row. `Telltale · QNX 8.0 prototype · Simulated inputs` replaces the question. | Telltale shows the app. |
| 18.00–20.00 | Outline the available `Unfollow` control briefly. Hold Sharing. The bezel drops away on the cut to Beat 1. | Unfollow stops that sharing. |

**Payoff.** The round cloud icon at about (733, 424) gives the shadow a recipient. The first six seconds alone could mean navigation. Beat 9 supplies the answer through the real `Cut off` tile beside Navigation still receiving exact location. Keep the filmed ending. Making the shadow vanish would imply the car lost its own position.

**Look and build.** Raked limestone with cast joints, wet blue-black road, ribbed edges and a tungsten pool against a cool door reflection. Keep the car and wall within focus. Move two procedural masks in step with the wheels’ travel, switching at the dark seam. Keep the contact shadow under the tyres independent. Use EEVEE at **87 render seconds per moving second**. No animated mesh transformation is needed.

**6.6 h** including 1.1 h for wall, lamps and road, 1.3 h for the projected shapes and alignment, 0.9 h for tracking and the map, 1.0 h for captions and cockpit, 0.5 h for rendering, 1.0 h for review and revision, 0.8 h for export and playback. If late, cut directly from the silhouette to the labelled app map and lose the push into the wall. Keep the ordinary first shadow.

## R · A Receipt for the Drive

**Logline.** A strip of roadway curls up behind a moving car and hands the driver a record of what just left it.

**Aha at 4.50 s (local review file `frames-v4/concept-receipt.png`, not included in the repo)** · The road rolls up into a receipt for your location.

Look down the strip from the front quarter at 48 mm. The hatch drives towards the lower right. Behind it, the asphalt turns to paper and curls into the upper left. Broken lane paint becomes the dashed rule on the slip. A raking light catches the torn edge. Keep both the bend and the type in focus so the viewer can trace the road into the paper in a single glance.

| Seconds | Camera, action and additional screen text | Read and caption |
| --- | --- | --- |
| 0.00–6.00 | Track past two road dashes. At 1.80 the trailing edge lifts. Pull out as the first dash turns to ink. By 4.50 hold the complete curl. One question stays up throughout. Slip reads `LOCATION RECEIPT`, `Carmaker app`, `Exact location`. | What if your car gave you a receipt for sharing your location? |
| 6.00–10.00 | Square the camera to the printed face. The car leaves frame. Hold on the app name and amber location field. | Your car can share its location through the carmaker’s app. |
| 10.00–14.00 | One quiet cut closer. Align the same pair of fields with the captured tile. Keep this one slip, with no price, times, route or second transaction. | Abusive partners have used that access to follow people. |
| 14.00–16.40 | Match the printed words to the actual `Carmaker app / Exact location` tile inside the illustrated bezel. Above it, `Who gets your location?` | Drivers may never see this. |
| 16.40–18.00 | Replace the question with `Telltale · QNX 8.0 prototype · Simulated inputs`. Keep the other recipients readable. | Telltale shows the app. |
| 18.00–20.00 | Briefly outline `Unfollow` with Sharing still selected. Cut away the bezel, retaining the native tiles for Beat 1. | Unfollow stops that sharing. |

**Payoff.** Match the two fields by wording and order. The paper is a hypothetical posed in the first line. The actual signed records cover periods of access and include summaries. The film promises neither printing nor an entry for each location fix. Beat 7 provides the visual return when the verifier identifies the edited entry in a copy at #141 and the live chain verifies with 145 entries. Beat 9 retains the final word on the cloud. Add no reprise.

**Look and build.** Ivory fibre against slate, a narrow amber highlight, cool edge on the road, warm low light inside the roll. A single subdivided strip changes from road to paper at a fixed seam. Key its curl, keep type on a stable portion, finish with a small recoil of the lip. EEVEE at **88 render seconds per moving second**.

**7.6 h** including 1.9 h for the fold and print mapping, 1.2 h for motion and lens, 0.8 h for lighting, 1.0 h for the match and captions, 0.6 h for rendering, 1.2 h for review and revision, 0.9 h for export and playback. If the lettering swims, lock the curl and reveal it by tracking past the edge of the frame. The greatest risk is a toll-road reading. The word `LOCATION` must appear before any printed detail.

## Panel and selection

Four independent agent roles applied the [v2 brief](CONCEPT-BRIEF.md). The lead took the creative director seat. Three separate agents took motion, automotive HMI and credibility. These are editorial assessments, with no claim of a human jury or audience test. Each first proposed at least two openings in isolation. The table preserves the overlap because it affected the shortlist.

| Seat | Independent proposals before discussion | What survived selection |
| --- | --- | --- |
| A · Principal Creative Director | A bridge pulls back to another person’s kitchen table. The road peels into a receipt. An empty rear view gives way to a pin shadow. | An ordinary cup establishes distance without casting a pursuer. Keep the road-to-paper idea for its link to verification. |
| B · Principal 3D and Motion Design Lead | A dogleg street ends at a silver phone bezel. Two pools of light give the same car two different shadows. | Use a single continuous change of scale for P. Give S an ordinary shadow first so the impossible one has a setup. |
| C · Principal Automotive HMI Expert | A left turn repeats on a remote map beside a cluster. A whole street sinks into handset glass. | Keep the repeated location. Lose the simultaneous screens, which can look like an in-car phone mount. Separate the indicator from the location signal. |
| D · Principal Hackathon Judge and Credibility Auditor | A whole junction collapses to one remote position. A field of 215 refusal marks forms an enormous zero around the car. | Keep the flat position. The zero spends the demo’s payoff early and the count covers refusals across clients. A viewer could mistake it for 215 attacks. |

Four takes on the phone became one finalist. S tests whether a shadow can make the same risk felt without showing anyone’s device. R asks what evidence a driver ought to have. We scored these alongside the Captain’s complete proposal on one common ballot. Reviewers did not see each other’s numbers before submitting. Each then challenged the leading choice and reviewed the finished stills. Scores held after the corrections below.

### Scorecard

Each cell is out of ten. Clarity is first viewing on mute, emotion includes restraint, honesty includes claim safety, craft is the procedural visual ceiling, auto covers cockpit credibility, hand-off measures how well the picture sets up QNX, build includes deadline margin, and fit includes the full running time. Each of the 36 scores per concept carries equal weight. Means use unrounded inputs.

| Idea | Seat | Aha | Clarity | Emotion | Honesty | Craft | Auto | Hand-off | Build | Fit | Mean |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| P | A | 10 | 9 | 9 | 9 | 10 | 8 | 9 | 8 | 10 | 9.11 |
| P | B | 9 | 10 | 9 | 9 | 10 | 8 | 9 | 8 | 10 | 9.11 |
| P | C | 10 | 9 | 9 | 9 | 10 | 9 | 9 | 8 | 10 | 9.22 |
| P | D | 10 | 10 | 9 | 9 | 9 | 8 | 9 | 8 | 10 | 9.11 |
| S | A | 9 | 7 | 8 | 8 | 10 | 8 | 8 | 9 | 10 | 8.56 |
| S | B | 10 | 8 | 9 | 9 | 10 | 8 | 9 | 9 | 10 | 9.11 |
| S | C | 9 | 8 | 10 | 9 | 10 | 8 | 8 | 9 | 10 | 9.00 |
| S | D | 9 | 8 | 9 | 9 | 9 | 8 | 8 | 9 | 10 | 8.78 |
| R | A | 8 | 8 | 6 | 7 | 9 | 7 | 9 | 8 | 10 | 8.00 |
| R | B | 9 | 8 | 7 | 8 | 9 | 7 | 10 | 8 | 10 | 8.44 |
| R | C | 8 | 8 | 7 | 9 | 9 | 8 | 10 | 8 | 10 | 8.56 |
| R | D | 9 | 8 | 7 | 9 | 9 | 7 | 9 | 8 | 10 | 8.44 |
| M | A | 7 | 6 | 5 | 5 | 9 | 6 | 8 | 4 | 8 | 6.44 |
| M | B | 7 | 6 | 6 | 5 | 8 | 7 | 8 | 4 | 8 | 6.56 |
| M | C | 8 | 6 | 7 | 5 | 8 | 5 | 8 | 3 | 8 | 6.44 |
| M | D | 8 | 6 | 6 | 4 | 9 | 7 | 8 | 3 | 7 | 6.44 |

| Concept | Total / 360 | Mean / 10 | Lowest score | Decision |
| --- | ---: | ---: | ---: | --- |
| P · The Other Side of the Bridge | 329 | **9.14** | 8 | Recommend. The same image reveals access and names the app. |
| S · The Wrong Shadow | 319 | 8.86 | 7 | Reserve. A pin alone could mean the car’s own navigation. |
| R · A Receipt for the Drive | 301 | 8.36 | 6 | Fails both numerical gates. A transaction feels remote from the human stakes. |
| M · The Missing Light | 233 | 6.47 | 3 | Fails both numerical gates. D vetoes the implied scope. |

### Challenge round

| Seat | Strongest objection to P | Case for the alternative | Resolution |
| --- | --- | --- | --- |
| A | The picture alone cannot establish ownership. A judge could see an attractive map on the driver’s own phone. | R makes the missing record tangible. The same two printed fields reappear in the real interface and earn a second payoff in Beat 7. | Keep P. The first caption establishes whose car it is. Withhold the second until the bezel reads. The table and that short correction do more emotional work than a receipt. |
| B | A late crane leaves 1.2 seconds to recognise a completely new scale. The car can get lost. | S keeps the profile stable and puts everything on one silhouette, with more time in reserve. | Start the lift at 1.80, settle by 4.20 and hold 1.80 seconds. Keep the cup soft. Full-speed playback is the first production test. |
| C | The first model straddled a centreline. That makes the road look like a toy before the intended reveal. | S shows a driver seeing nothing unusual while the audience sees the risk. | P’s final render uses one centred lane, solid edges and a clear arch. Hold Sharing through the hand-off. The first real selection of Unfollow belongs to Beat 3. |
| D | “Someone else’s phone” followed by “Telltale shows you” risks promising the identity of a person. | S conveys pursuit without a person or handset and costs less. It still needs another shot to establish remote access. | Keep P’s immediate map cut. Say “Telltale shows the app. Unfollow stops that sharing.” D reviewed all four finished frames and signed off on P with no honesty objection. |

### M · The Missing Light

The search is the Captain’s strongest beat. A beam checks underneath a car and finds nothing. When the entire car lights up, the audience has to reconsider where it was looking. The dark slot is also a good way to teach the product name. A telltale is a dashboard warning light. Each idea deserves its own setup.

We gave the complete treatment the same reporting line, illustration labels, app explanation, captions and registered demo hand-off. A generous schedule would give the search and orange car 0–6 s, the miniature city and puppet strings 6–11 s, the oil, tyre and battery lamps, dark slot and lit `TELLTALE` 11–16 s, then the cockpit 16–20 s. A four-second return to the city before the end card takes 171 to **175 seconds**. It fits on paper. It also asks the audience to solve three successive reveals while listening to the reported harm. The broad warning-lamp line overstates what a cluster indicates. Simultaneous lamps can read as a bulb check, several faults or one failed lamp.

**D vetoes this version.** A fruitless search can suggest the car is clear of devices moments before the demo flags a tag and a port device. The puppet image suggests control of the vehicle. Cutting all but two strings makes several services look as if they previously received location and Unfollow shut them down together. In the [actual demo](../../README.md#what-it-does), Unfollow cuts the simulated carmaker cloud. Navigation stays exact. The insurer gets speed only throughout. The unknown port device makes a request and has its own Block action in Beat 2. Local simulated Emergency SOS has a separate release after a crash signal in Beat 4. The final green zero applies to the demo cloud over the displayed interval.

A presentable underside and moving beam, city rig, original cluster artwork, separate lighting setups and return shot put the full version at **11–14 h** against an 8.4 h cap. Retain the insight that the driver lacks a visible sign. The actual illuminated app tile carries that job in P. The panel scored the complete M treatment and rendered the three selected finalists.

## Production and acceptance check

The baseline is the [v4 timing sheet](EDIT-v4-NOTES.md#recording-windows), the [spoken proof beats](VOICEOVER.md), the captured beat stills and the [on-target design](../../telltale/ARCHITECTURE.md). The [contest snapshot](../compliance/rules-snapshot-2026-12-04.txt) calls for original work, a sub-three-minute demo and functioning project footage. The illustrative sections give context. QNX 8.0 in QEMU with simulated inputs supplies the evidence.

**Measured stills, estimated motion.** Blender 5.3.1, EEVEE, Metal, AgX medium-high contrast, 64 samples, 1080p. The render logs reached save at 3.62 s for P, 2.10 s for its map, 3.47 s for S and 3.53 s for R. The rates above multiply those single-frame times by 25. They include startup effects and are planning estimates. Even 500 frames at 3.62 s each would take about 30 minutes. The flat holds and existing cockpit reduce that load. Check a short moving sample for flicker, focus, wheel motion and frame cost before queuing a production sequence. No animation or voice take was made in this round.

| Requirement for P | Check |
| --- | --- |
| Mean ≥ 8.5 and each score ≥ 7 | **329 ÷ 36 = 9.14**, minimum **8**. All four independently selected P. |
| Credibility | **D signed off** after reviewing the corrected frame, flat map and final language. The product shows the receiving app and controls the simulated feed. No identification of a human viewer. |
| Aha by eight seconds | **4.20 s**, frame 105. “The bridge your car is crossing stands on someone else’s phone.” Full view holds for 45 frames. |
| Natural read ≤ 2.6 words/s | **39 words in 20 s = 1.95 words/s**, counting contractions as one. The busiest cues run at 2.5. Read it once, conversationally. Let the camera do the work during the 2.4 s pause. The QNX title is visual here and Beat 1 says the name aloud. Timing is calculated pending the owner’s recording. |
| Opening and total | **20 s** replaces 20 s. Beats 1–9 retain 145 s and the silent card retains 6 s. **171 s · 4,275 frames**. No growth, no trims and four seconds clear of the 175 s cap. |
| By Dec 14 with ≥ 30% margin | Budget assumes a single 12-hour window starting by noon Dec 13 Sydney time. **7.8 h** through playback leaves **4.2 h / 35%**. The estimate includes one revision and assumes the selected procedural setup and v4 captures remain available. If approval slips, use the cut on the arch and recheck the available hours. |

**First playback test after approval.** Show just the opening once on mute at half size. By six seconds a fresh viewer should be able to say whose car and whose phone they saw. By twenty they should be able to point to the recipient and the control. If they describe a remote camera, bring the flat map cut forward. If they think sharing is already off, remove the outline and let the selected Sharing state lead into the live test.

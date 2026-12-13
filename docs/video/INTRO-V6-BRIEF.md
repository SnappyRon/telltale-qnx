# Brief: Telltale cinematic opening, v6 (Codex-1, from the Captain)

Create a premium, cinematic, 3D-rendered opening sequence for the Telltale demo video. It should show **how a modern car silently broadcasts its location to many parties, and how Telltale, a guardian running on QNX inside the car, makes every one of those invisible location streams visible, accountable and controllable.**

Act as a senior CGI director, automotive visualisation specialist, embedded-systems explainer and 3D motion designer with more than 10 years' experience creating premium technology launch films and automotive reveal sequences. You build everything procedurally in Blender (Python, headless) and you hold yourself to the finish of a flagship product launch, not a hackathon.

The owner has rejected two openings: v4 (a city with a phone) and v5 (a bridge on a phone). Their verdict both times: **"corny, too fast, not HD."** Treat that as your three primary failure modes:
- **Corny:** captions that *tell* the story, cute one-liners, and toy-like miniatures.
- **Too fast:** shots under 3 s, reveals with no hold, and camera moves that rush.
- **Not HD:** soft EEVEE renders, low samples, and a starved export bitrate. v5 was about 0.8 Mbit/s, which is unacceptable.

The central innovation of this opening must be the moment the viewer *sees* the car's invisible location streams for the first time, and then sees all of them forced through one QNX guardian that decides, stream by stream, who gets what.

## 1. The car, in silence

Open on a cinematic, near-photoreal hero shot of a generic, unbranded modern car at night:
- a calm residential street after rain, with wet asphalt reflecting sodium and cool LED street light;
- a slow, low dolly alongside the car at walking pace;
- shallow depth of field, real motion blur on the wheels and reflections, and light haze.

Hold long enough for the viewer to settle in (at least 4 s). There is no text except the persistent `ILLUSTRATION · not a real incident or place` label. The mood is ordinary, quiet and private.

## 2. The X-ray reveal: the streams nobody sees

This must be the first wow moment.

As the camera slowly orbits, the car's body becomes translucent in an elegant, physically motivated X-ray effect: glass-like shell, faint wireframe of the structure and soft internal glow. It reveals the GNSS antenna in the roof and the in-car computer behind the dashboard.

From the antenna, a single precise point of light, the car's location, pulses once. Then thin, luminous data streams begin to leave the car, each one a distinct, restrained colour and shape, each travelling toward its recipient:
- **Navigation:** stays inside the cabin. A short, solid stream to the in-car display.
- **Carmaker cloud / app:** a long stream rising out of the car toward a distant server silhouette on the skyline.
- **Insurer:** a stream to a second distant node.
- **Emergency SOS (simulated):** a dormant stream that exists but is not flowing.
- **An unknown device on the diagnostic port:** a small module plugged under the dashboard, quietly requesting location. A thin, suspicious stream.
- **A Bluetooth tag:** a small tag hidden in the boot. Do not show it pulling the car's location. Show it as a separate beacon that keeps reappearing across trips. That is what the demo detects.

Pull the camera back slowly so the viewer sees the full picture: one quiet car, many invisible streams reaching far beyond it. Use a single restrained text line, appearing for at least 4 s: `Reported: abusers have tracked partners through connected-car apps · The New York Times, Dec 31, 2023`.

The audience should understand, with the sound off, that **a parked-looking, ordinary car is constantly telling other parties where it is, and the driver sees none of it.**

## 3. The guardian: every stream through one gate

This must be the primary visual highlight of the opening.

Push the camera smoothly into the in-car computer. Inside, reveal the architecture as an elegant, abstract 3D environment: an operating-system space labelled minimally `QNX 8.0`.

Show the streams being re-routed. Every location request now has to pass through **one guardian** at the centre, a luminous gate labelled `/dev/location`. Visually demonstrate what the guardian actually does, step by step and at readable pace:
1. A request arrives from a client process.
2. The guardian reads the requester's identity, a user ID supplied by the QNX kernel, shown as a small tag on the request, e.g. `uid 220 · cloud`.
3. It applies the driver's mode and issues a verdict per recipient:
   - **Navigation:** exact location passes (solid, bright).
   - **Insurer:** only speed passes; the coordinates are stripped (the stream thins to a dotted line).
   - **Carmaker cloud:** refused (the stream stops at the gate).
   - **Unknown port device:** blocked.
4. Every decision drops a small **signed receipt** into a ledger strip beneath the gate, a growing chain of linked tiles.

Make the transformation from many uncontrolled streams to one governed gate exceptionally clear and intuitive, even for viewers who have never heard of an operating system. **The audience should immediately understand that nothing leaves the car without passing the guardian, and that the guardian keeps a record.**

## 4. Unfollow: the cut

Show the single most important driver action:
- The driver selects **Unfollow**.
- The long stream to the carmaker cloud is **cut at the gate**. Even the connection that was already open is severed and does not reconnect when it retries; show two or three retry pulses bouncing off the gate.
- Navigation keeps flowing, exact. The insurer keeps receiving speed only.
- The dormant SOS stream stays ready.

Then hold. Let the cut breathe for at least 2 s before anything else moves.

## 5. Hand-off to the real product

Match-cut from the 3D guardian gate to the real Telltale dashboard. The geometry should align, so the gate's verdict row becomes the dashboard's recipient row. The bezel or surround falls away and Beat 1 of the live QNX demo begins. A minimal label: `Telltale · running live on QNX 8.0 · simulated sensor inputs`.

The message lands without narration: *what you just saw as a concept, you are now going to see running for real.*

## 6. Cinematic visual direction

Combine the restraint of premium automotive launch films (Porsche, Volvo, Polestar), the clarity of Apple product-reveal sequences, and the technical precision of NVIDIA Omniverse and Unreal Engine 5 cinematic demos.

Use:
- a generic, unbranded modern car with credible proportions and premium materials: clear-coat paint with flakes, glass with real refraction, rubber and brushed metal. No signature light bars, grille shapes or silhouettes of any real make;
- Cycles with GPU (Metal), adaptive sampling with at least 256 samples, OpenImageDenoise, AgX view transform, and realistic global illumination and contact shadows;
- volumetric haze, wet-road reflections and physically correct bokeh;
- elegant data streams: thin, luminous, slightly emissive ribbons with subtle particle flow. These are not lasers or neon tubes;
- precise, minimal motion graphics: labels in the existing renderer's system sans and Menlo, small, aligned and readable, each on screen for at least 2.5 s;
- smooth camera work: real lens choices (35–85 mm), eased dolly, orbit and push moves, no whip pans, rotation no faster than 15° per second, and no cut shorter than 3 s.

**Palette:**
- graphite and deep blue-black environment;
- warm sodium street light;
- **amber** for the location signal (the Telltale accent);
- **cyan** for streams that are allowed;
- restrained **red** for refused or blocked streams;
- soft green only for the signed-receipt ledger.

**Avoid:**
- cute or toy-like miniatures and cartoon proportions;
- excessive neon and generic sci-fi holograms;
- clutter and spinning HUD rings;
- glitch effects, Matrix code, padlock or shield icons, and "hacker" imagery;
- captions that narrate the story;
- anything technically misleading.

## 7. Storytelling structure

Structure the opening around this progression:

**Quiet car → Invisible streams revealed → Too many recipients → One QNX guardian → Per-recipient verdicts and signed receipts → Unfollow cuts the cloud → Match cut to the live product**

Make every transition purposeful. The most impressive moment is when the tangle of streams is pulled into the single guardian gate and resolves into clean, per-recipient decisions.

Let the visuals explain. On-screen text is minimal labels only. Narration will be at most 3–4 short, plain, spoken lines from the owner. **Propose** them in your notes; do not use one-liners or rhetorical-question chains, and do not edit `VOICEOVER.md`.

Create subtle, original sound design **synthesised in code** (for example numpy or ffmpeg `aevalsrc` and `anoisesrc`): a low ambient bed, soft rain or tyre hush, a tonal pulse for the location ping and a muted cut sound at Unfollow. Mix it at least 18 dB below where narration will sit, and deliver it as a separate stem plus a mixed preview. Use no downloaded audio.

## 8. Timing

- The opening runs **24–28 s**. The whole video must stay **≤ 178 s**, so trim the body if needed: name each trim and keep every evidence beat intact.
- Minimum shot length is 3 s, and every reveal holds for at least 1.5 s after it completes.
- The pacing should feel *calm and confident*, never rushed.

## 9. Final output

- Render the opening at **3840×2160** if a test frame renders in 40 s or less on this Mac; otherwise render 2560×1440 at full samples and upscale. Measure first and report the per-frame time.
- **Frame rate:** 50 fps for the opening if the render budget allows (total render time 3 h or less); otherwise 25 fps with true motion blur. Conform the whole video to one frame rate.
- **Deliver the whole video at 3840×2160** (Lanczos-upscale the recorded demo body) with H.264 High, CRF 14–16, preset slow, BT.709, AAC 320k. YouTube serves 4K uploads with its higher-quality codec, so this is how we get a crisp result online. Target bitrate is at least 25 Mbit/s for the opening.
- Files:
  - `~/Desktop/telltale-out/telltale-v6.mp4` (silent captions cut);
  - `~/Desktop/telltale-out/telltale-v6-sfx-preview.mp4` (with the sound design);
  - the stem `~/Desktop/telltale-out/telltale-v6-sfx.wav`.
- Frames in `~/Desktop/telltale-out/frames-v6/`:
  - a contact sheet of the opening every 0.5 s;
  - a full-resolution still of each wow moment (X-ray reveal, guardian gate, the Unfollow cut, match cut);
  - one still per beat.
- Commit the Blender scripts on `tt/edit4` under `telltale/video/edit/intro3d/`, and write `docs/video/EDIT-v6-NOTES.md`. The notes cover:
  - the shot list with timings;
  - the proposed narration;
  - render settings and measured times;
  - the export settings, with the `ffprobe` bitrate;
  - a new per-beat recording table;
  - a self-review against the three failure modes (corny, too fast, not HD).

**Checkpoint:** after look development, render one full-quality style frame of the guardian gate (section 3) and one of the X-ray reveal (section 2). Save them as `frames-v6/style-gate.png` and `frames-v6/style-xray.png`, print `v6 style ready`, and keep working. The Captain may send corrections.

When done and self-reviewed, reply exactly: `v6 done <sha>`.

## 10. Truth constraints (non-negotiable)

Treat the 3D opening as an **illustrated concept of what the live demo then proves**, not as footage of a real car.

- `ILLUSTRATION · not a real incident or place` stays on every illustrated frame.
- Everything shown must exist in the demo: the recipients, the uid-based decisions, exact versus speed-only versus refused, the port-device block, the Bluetooth tag *flagged* (not blocked), Unfollow refusing the already-open connection and retries, signed receipts, and SOS ready.
- **Do not depict:**
  - the guardian protecting against hackers, network attacks or the phone;
  - seeing through walls;
  - SOS being "sent to emergency services";
  - any safety certification.
- **Banned words:**
  - "physical button", "only the driver", "phone or the internet can't";
  - coercion protection, "parked" (as a product claim), "sent to emergency services", "or phone";
  - "first ever", "blocks all trackers", "instantly", "every decision", "kernel-verified";
  - any overbroad "can't be done" claim.
- **Assets:** procedural only. No downloaded models, HDRIs, textures, fonts, audio, templates or stock. No brands, logos, real places or real people.
- **Operational:** no git push, nothing paid, no sign-ins, no QNX targets or ports (8080, 9090–9092), and do not read `~/.config/telltale/`. Commit only on `tt/edit4`.

**The opening should feel like a premium automotive technology film that reveals, for the first time, the hidden location traffic of an ordinary car, and then shows a single QNX guardian bringing every stream under the driver's control.**

Do not merely show a car with glowing lines around it. Make the journey of seeing, revealing, routing, deciding, recording and cutting the central visual experience.

The defining wow factor must be the moment the tangle of invisible location streams is pulled into one QNX guardian and resolves into clear, per-recipient decisions the driver controls.

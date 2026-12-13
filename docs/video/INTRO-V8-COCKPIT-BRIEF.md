# Brief v8: the cockpit-to-guardian journey (Codex-1, from the owner and the Captain)

## The owner's request (verbatim intent)

Before introducing Telltale Guardian and how it works inside the vehicle, create a short, cinematic sequence that connects the driver, the digital instrument cluster and the underlying technology, as **one continuous camera journey**:

**Driver → Cockpit → Instrument cluster → Telltale indicators → Internal system architecture → Telltale Guardian**

1. **Cockpit establishing shot.** A photorealistic 3D interior of a premium modern vehicle, with a male driver behind the steering wheel. Realistic materials, sophisticated ambient lighting and cinematic camera movement.
2. **The driver's perspective.** Move smoothly to an over-the-shoulder shot, then to the driver's point of view of the digital instrument cluster while he interacts with the controls. The car is stationary.
3. **Dashboard focus.** Move gradually closer to the cluster as its interface responds. Direct attention to the telltale warning indicators, so it is clear what the driver sees and relies on.
4. **A seamless internal reveal.** No abrupt cut. The camera travels *through* the cluster display and reveals the system underneath, as a high-quality 3D cutaway or layered technical visualisation of the relevant components and data flows.
5. **Telltale Guardian introduction.** Continue to the guardian. Show where it operates in the actual architecture, what it monitors, and how it relates to what the driver sees on the dashboard.

Use photorealistic rendering, realistic depth of field, smooth camera tracking, precise motion graphics, subtle lighting and seamless transitions. Take inspiration from premium automotive commercials and technology product films. Keep it brief and purposeful. Judges should understand the link between the dashboard and Telltale Guardian before the detailed explanation begins.

## Where it goes and how long it runs (hard constraints)

- **Placement:** after the X-ray street shot, and in place of the current cut into the guardian chip. It plays under the opening's line 6, "The driver can't see that line or cut it.", and line 7, "Telltale, a guardian running inside the car, on QNX, checks each location request against the driver's settings." The cockpit visually answers "the driver can't see that line": the cluster shows warning lamps for everything **except** who is receiving the car's location. The journey then ends **on the existing matte guardian-chip shot**, which carries line 7's verdict cards and line 8's Unfollow.
- **Runtime:** the whole video stays **≤ 178.5 s**, and v7.4 is about 176.8 s. Fit the sequence by reusing time you already have: the X-ray hold, the chip build-up, and the gaps between lines, plus at most about 1.5 s extra. **Do not change, re-time beyond ±0.3 s or cut any narration words.** The narration is locked and recorded.
- **Shots:** each lasts at least 2.5 s, with eased moves. It should feel calm, not rushed.

## Accuracy (non-negotiable)

Show only what our prototype has (see `telltale/ARCHITECTURE.md` and `telltale/qnx/src/`):
- the simulated GNSS source;
- QNX 8.0 processes, including `locd` serving `/dev/location` as a resource manager;
- the per-caller user ID supplied by QNX;
- recipients: navigation, carmaker cloud/app, insurer (speed only), simulated SOS and the port device;
- the signed record;
- the supervisor.

Do not invent physical hardware, ECUs, buses, chip locations or capabilities. Label the architecture layer as a diagram or illustration, not a physical part.

**Telltales:**
- Use original, ISO-2575-*style* warning lamps (oil, tyre, battery, seat belt). Draw them yourself; never copy a manufacturer's icons.
- If a "location sharing" or privacy lamp appears, it must match what the Telltale UI actually shows. Check `telltale/web` (for example `lampline.css`, `Icons.tsx`) and reuse that real icon or state. If no such lamp exists, show the empty spot on the cluster and **do not** claim one.

**The driver:** a male driver, stationary. Make him tasteful and non-uncanny:
- shoot from behind or over the shoulder, with shallow depth of field;
- show his face only in soft silhouette or out of focus;
- show his hands on the wheel or touching a control;
- no recognisable real person, no brand, badge, logo or real car interior design.

Keep the `ILLUSTRATION · not a real incident or place` label throughout.

## Look

- Night, to match the street: warm ambient strips, cool cluster glow, leather, brushed metal, glass and soft reflections.
- The cluster UI is crisp and modern, in the same design language as the Telltale palette (amber, cyan, restrained red).
- The pass through the display is a refractive, layered dissolve into a clean, dark architecture view. Data flows are thin amber lines, and they resolve into the guardian chip.
- No sci-fi HUD rings, no glowing glass slabs, no neon.

## Gate: style frames first (required)

Before any full render, produce these at 1920×1080 in `~/Desktop/telltale-out/frames-v8/`:
1. `cockpit.png`: the establishing shot, including the driver;
2. `cluster.png`: the point of view of the cluster with its telltales;
3. `through.png`: mid-transition through the display;
4. `architecture.png`: the layered architecture, just before the chip.

Also write a shot list with timings in `docs/video/INTRO-V8.md`, and measure the render time per frame. Then print exactly `v8 style ready` and **wait** for the Captain's go. This gate exists because a photoreal human and cockpit are high-risk to build procedurally. The owner approves the look before hours of rendering.

## Rules

Everything in INTRO-V7-BRIEF §8 applies:
- procedural assets only: no downloaded models, HDRIs or textures;
- no brands;
- no banned words;
- no push, nothing paid, no QNX targets or ports;
- do not read `~/.config/telltale/`;
- commit on `tt/edit4` only;
- **plain commit messages, with no Co-Authored-By or AI attribution lines.**

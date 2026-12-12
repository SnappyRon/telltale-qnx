# Brief: creative concepts for the Telltale intro (Codex-1, from the Captain)

## Your role

You are the **creative director** at a top motion-design studio. You have made launch films that people still talk about: product reveals where one image makes the whole idea click. You are also a strong Blender technical artist, so every idea you pitch is one you know how to build in code.

This round is **ideas, not a build**. Do not edit the video yet.

## The owner's feedback on v4 (verbatim intent)

> "The hook in the intro sounds plain, very corny and weird. There's no real hard anchor that would leave an aha moment for the audience. I need a more creative, cleaner, more polished demo video that would really make judges shock. Something more creative, more 3D polished rendered."

Your v4 build quality was good. The problem is the **idea**: it narrates facts ("your car can keep sending its location…") instead of creating a moment the viewer *feels*.

## What the intro must achieve (15–25 s)

- **One unforgettable "aha" image** in the first 5–8 s that a judge would describe to a colleague afterwards.
- An ordinary viewer understands four things:
  - connected cars share their location with apps and companies;
  - this has been used to follow people (reported by The New York Times, Dec 31, 2023);
  - the driver can't see who gets it;
  - Telltale makes that visible and controllable, on QNX.
- A clean hand-off into the live product demo (2:00+ of real QNX footage follows).
- Optionally, a short **bookend** (≤ 6 s) near the end that pays off the intro image.

## A starting idea from the Captain (critique it, beat it)

**"The Missing Light":**
1. A flashlight searches under a parked car for a hidden tracker and finds nothing; then the whole car glows orange: "The tracker was the car."
2. The camera rises over a miniature city with glowing threads from the car to many recipients, like a puppet on strings.
3. A macro shot of the dashboard: warning lamps light up (oil, tyre, battery); one slot stays dark: "Your car warns you about almost everything. Except this." It lights orange: TELLTALE. A "telltale" is a dashboard warning lamp.
4. Bookend: pull back to the city; the threads are now cut, except navigation and a speed-only insurer line.

## Your task

1. **Pitch three genuinely different concepts.** Each one needs:
   - a name and a one-sentence logline;
   - the aha image;
   - a shot-by-shot storyboard with timings;
   - exact narration lines: plain spoken English, short, no clichés, no rhetorical-question pile-ups;
   - how it hands off to the live demo;
   - an optional bookend.

   At least one concept should be bold and unexpected rather than literal. Examples of directions to explore (don't limit yourself to these):
   - an x-ray or "invisible made visible" reveal;
   - the car as a lighthouse broadcasting to strangers;
   - a single location pin's journey told from the pin's point of view;
   - a sound-off visual pun on "telltale";
   - a scale shift from one car to a whole city of beacons;
   - a "receipt" or ledger metaphor.
2. **Stress-test each concept, including the Captain's**, scoring 1–5 on:
   - aha strength;
   - clarity for a layperson on first watch;
   - honesty, meaning it doesn't imply the product does anything it doesn't;
   - judge appeal, given Design and Potential Impact are scored;
   - buildability in procedural Blender by Dec 14, with hours;
   - runtime fit.

   Name the biggest risk of each and how to defuse it. Say plainly if any idea is corny.
3. **Recommend one**, and say why it beats the others.
4. Render **one style frame per concept**: the aha image, procedural Blender, 1920×1080, the same asset rules as before. Save them to `~/Desktop/telltale-out/frames-v4/concept-<name>.png`, so the owner can compare them visually.

## Hard rules (unchanged from EDIT-v4-BRIEF.md)

- Use only procedural assets: no downloads, stock, templates, brands, logos, real places or real people. Show no violence.
- The car must be generic. Keep `ILLUSTRATION · not a real incident or place` on illustrated shots, and the source as plain text.
- Recipients must match the demo: "Carmaker app" / cloud, "Insurer" (speed only after Unfollow), "Unknown device" / port dongle, navigation, emergency SOS (simulated). Do not invent capabilities.
- Banned claims:
  - "physical button", "only the driver", "phone or the internet can't";
  - coercion protection, "parked", "sent to emergency services", "or phone";
  - "first ever", "blocks all trackers", "instantly", "every decision", "kernel-verified";
  - any safety certification, or any overbroad "can't be done" claim.

  Note: "parked" is banned as a *claim* about the product. A parked car may appear in an illustration, but the narration must not say Telltale works while parked.
- The total video must stay under 3:00. v4 is 171 s with a 20 s intro, so a longer intro or a bookend must be paid for by trimming elsewhere; say where.
- No git push, nothing paid, no QNX targets or ports, and do not read `~/.config/telltale/`.

## Deliverable

- `docs/video/INTRO-CONCEPTS.md`, committed on `tt/edit4`: three concepts, the scorecard table, the recommendation, and links to the style frames.
- The style frames in `~/Desktop/telltale-out/frames-v4/`.

When done, reply exactly: `concepts done <sha>`.

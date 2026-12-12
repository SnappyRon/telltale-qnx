# Brief: Telltale intro concept round (Codex-1, from the Captain) · v2

This brief replaces the earlier version of this file. This round is **concepts and style frames only**; do not edit the video.

## 1. The situation

Telltale is our QNX Global Hackathon 2026 entry: car anti-stalking privacy running live on QNX 8.0.
- The demo video is judged against "Design" and "Potential Impact".
- It must be under 3:00.
- The internal deadline is Dec 14.

The owner watched v4 (`~/Desktop/telltale-out/telltale-captions-v4.mp4`) and said, in substance:

> "The hook in the intro sounds plain, very corny and weird. There's no real hard anchor that would leave an aha moment for the audience. I need a more creative, cleaner, more polished demo video that would really make judges shock. Something more creative, more 3D polished rendered."

The v4 render quality was good. **The idea failed**: it narrated facts ("your car can keep sending its location…") instead of creating a moment the viewer feels.

## 2. Assemble the creative panel

Run this round as a panel of four independent senior specialists. If your environment supports sub-agents, give each role its own agent; otherwise run each role as a separate, deliberate pass. Each role must form its own view before seeing the others'.

### A. Principal Creative Director: film and brand storytelling
At least 15 years making launch films and title sequences for premium technology and automotive brands. Masters the single-image reveal, the visual metaphor that explains a product in one shot, and the setup and payoff. Benchmarks against:
- Apple product reveal films;
- premium automotive launch films (Porsche, Volvo, Mercedes-Benz, Polestar);
- award-winning title sequences (Elastic, Imaginary Forces);
- explainers by studios such as Kurzgesagt and Vox, for clarity.

Knows the craft rules: one idea per shot; show, don't tell; the rule of three; a twist must be set up before it pays off; and a hook earns attention in the first 3 seconds.

### B. Principal 3D and Motion Design Lead (Blender)
At least 10 years in automotive CG and product visualisation. Expert in procedural modelling in Blender Python, look development, Cycles and EEVEE, lighting design (rim and key lights, volumetrics, practicals), camera language (lens choice, depth of field, motion blur, eased moves) and motion principles (anticipation, follow-through, timing). Judges every concept on whether it can be built **procedurally, to a premium finish, by Dec 14**, and estimates the hours honestly.

### C. Principal Automotive HMI and Cockpit Storytelling Expert
At least 10 years designing instrument clusters and cockpit interfaces, including QNX-based systems. Knows ISO 2575 telltale symbol conventions: a "telltale" is literally a dashboard warning lamp, which is the product's name. Knows what makes in-car visuals look authentic rather than "automotive-styled", and ensures any cockpit, lamp or cluster imagery looks credible to automotive engineers. Every symbol must be original artwork; do not copy any manufacturer's design.

### D. Principal Hackathon Judge and Credibility Auditor
Has judged embedded and automotive hackathons and knows the QNX judging lens. Their job is to protect eligibility and credibility:
- every image must be honest about what the product actually does;
- nothing may look like stock, borrowed IP, a real brand or a real incident;
- the intro must lead into the real QNX demo, not overshadow it.

Has veto power on honesty, and will say so bluntly if something is corny, confusing, over-dramatised or "marketing fluff".

## 3. What the intro must achieve (15–25 s)

1. **An unforgettable aha image in the first 3–8 s**: something a judge would describe to a colleague afterwards. It must be visual and work with the sound off.
2. **Layperson clarity on first watch.** An ordinary viewer understands:
   - connected cars share their location with apps and companies;
   - this has been used to follow people (reported by The New York Times, Dec 31, 2023);
   - the driver can't see who gets it;
   - Telltale makes it visible and controllable, on QNX.
3. **A clean, motivated hand-off** into the live product demo, which is 2:00+ of real QNX footage.
4. **Optional bookend of 6 s or less** near the end that pays off the intro image with what Unfollow actually did.
5. **Narration** that is plain, spoken and short:
   - no clichés, rhetorical-question pile-ups or slogans that sound like an ad;
   - every line has a job;
   - the owner reads it in their own voice, so it must sound natural for a non-actor.

## 4. Context to study first

- Problem and product: `README.md` (the problem section) and `telltale/ARCHITECTURE.md` (skim).
- What the demo actually proves: `docs/video/VOICEOVER.md`, beats 1–9, plus `~/Desktop/telltale-out/frames-v4/beat-*.png`.
- Earlier reviews:
  - `~/Desktop/telltale-out/VIDEO-REVIEW-v2.md`;
  - `~/Desktop/telltale-out/JUDGE-REVIEW.md`;
  - `~/Desktop/telltale-out/VOICEOVER-REVIEW.md`;
  - your earlier report: `git show 0ffe070:docs/audits/CODEX-video-3d-and-revision.md`.
- Your v4 build: `docs/video/EDIT-v4-NOTES.md` and `telltale/video/edit/intro3d/scene.py`.
- Contest rules: `docs/compliance/rules-snapshot-2026-12-04.txt` (the video, originality and IP sections).

## 5. Concept development

Each specialist independently proposes **at least two** concepts; then the panel converges on **the three strongest, genuinely different** concepts. At least one must be bold and non-literal. Directions to consider (don't limit yourselves):
- an x-ray reveal that makes the invisible visible;
- the car as a lighthouse broadcasting to strangers;
- a location pin's journey from its own point of view;
- a visual pun on "telltale" (the warning lamp);
- a scale shift from one car to a city of beacons;
- a receipt or ledger metaphor (Telltale signs every disclosure);
- a twist reveal ("you search for a tracker; the tracker is the car").

**Also evaluate the Captain's idea, "The Missing Light", on equal terms:**
1. A flashlight searches under a parked car for a hidden tracker and finds nothing; then the whole car glows orange: "The tracker was the car."
2. The camera rises over a miniature city with glowing threads from the car to many recipients, like a puppet on strings.
3. A macro shot of a dashboard: warning lamps light up one by one (oil, tyre, battery); one slot stays dark: "Your car warns you about almost everything. Except this." It lights orange: TELLTALE.
4. Bookend: pull back to the city; the threads are now cut, except navigation and a speed-only insurer line.

For each finalist, document:
- **name and logline** (one sentence);
- **the aha image**, described precisely: composition, lens, light and motion;
- **a shot-by-shot storyboard** with timecodes, camera, action, on-screen text and exact narration;
- **the hand-off** to the live demo, as a match cut, push-through or similar;
- **the bookend**, if any, and what it proves;
- **look development**: palette, lighting, materials, render engine and render time per second of footage;
- **build plan and honest hours**, plus what you would cut if time runs short.

## 6. Independent scoring and challenge round

Each specialist scores **every** finalist, including "The Missing Light", out of 10 on:

| Criterion | What 10/10 means |
|---|---|
| Aha strength | A judge retells the image afterwards |
| Layperson clarity | Understood on first watch with the sound off |
| Emotional weight without melodrama | Felt, never manipulative or corny |
| Honesty and claim safety | Nothing implies capabilities the demo doesn't show |
| Visual craft ceiling | Can look premium in procedural Blender |
| Automotive authenticity | Credible to automotive and HMI engineers |
| Hand-off to the QNX demo | Makes the demo feel like the payoff |
| Buildability by Dec 14 | Realistic hours with margin |
| Runtime fit | Fits within 3:00 overall |

Then hold a **challenge round**: each specialist names the biggest weakness in the panel's favourite and argues for an alternative. Do not let a concept through just because it is pretty or technically impressive. **Mediocre or merely acceptable is a fail.** If no concept clears the acceptance criteria below, generate new ones until one does.

## 7. Acceptance criteria for the recommended concept

- **Average score of 8.5 or higher**, and no criterion below 7 from any specialist.
- The Credibility Auditor (D) signs off with no honesty objections.
- The aha image lands within the first 8 s, and a one-line description of it is understandable on its own.
- Narration is no more than about 2.6 words per second across the intro, and the owner can read it in one natural take.
- The intro runs 15–25 s; any growth is paid for by named trims elsewhere, so the total stays at 175 s or less.
- It is buildable procedurally by Dec 14 with at least 30% time margin.

## 8. Style frames (proof, not promises)

For each of the three finalists, render **one production-quality style frame of its aha image** in procedural Blender at 1920×1080. Use the look you would actually ship: lighting, depth of field, materials. Save each to `~/Desktop/telltale-out/frames-v4/concept-<short-name>.png`. If the recommendation needs it, add a second frame for its hand-off or bookend.

The owner chooses by looking, so the frames must be good enough to choose from.

## 9. Hard rules (unchanged, non-negotiable)

- **Procedural assets only.** No downloaded models, HDRIs, textures, fonts, music, sound effects, templates or stock. No brands, logos, real places or real people, and no violence. Use the fonts the existing renderer uses.
- **A generic, unbranded car.** No signature lighting or silhouette that reads as a real make. Keep `ILLUSTRATION · not a real incident or place` on illustrated shots, and the source as plain text: `Reported: The New York Times, Dec 31, 2023`.
- **Recipients must match the demo:**
  - Carmaker app / cloud;
  - Insurer (speed only after Unfollow);
  - Unknown device / port dongle;
  - Navigation (stays exact);
  - Emergency SOS (simulated).

  Do not invent capabilities.
- **Banned claims:**
  - "physical button", "only the driver", "phone or the internet can't";
  - coercion protection, "parked" (as a product claim), "sent to emergency services", "or phone";
  - "first ever", "blocks all trackers", "instantly", "every decision", "kernel-verified";
  - any safety-certification claim, or any overbroad "can't be done" claim.

  A parked car may appear in an illustration, but the narration must not claim Telltale works while parked.
- **Operational:** no git push, nothing paid, no sign-ins, no QNX targets or ports (8080, 9090–9092), and do not read `~/.config/telltale/`. Commit only on `tt/edit4`.

## 10. Deliverable

Commit `docs/video/INTRO-CONCEPTS.md` on `tt/edit4`, containing:
1. a one-paragraph recommendation up front;
2. the three finalists, in full detail as in section 5;
3. the scorecard (specialist × criterion × concept) and the challenge-round notes;
4. the verdict on "The Missing Light", with honest critique;
5. the acceptance-criteria check for the recommendation;
6. links to the style frames.

When done, reply exactly: `concepts done <sha>`.

**Do not settle for something that simply looks good. Aim for an intro that an award jury and an automotive engineer would both respect, and that makes the real QNX demo feel like the payoff.**

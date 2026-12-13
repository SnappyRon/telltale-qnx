# Brief v7: the Telltale opening, rebuilt around a story (Codex-1, from the Captain)

Create a premium, cinematic, story-driven opening for the Telltale demo video. In about 30 seconds it must make an ordinary viewer *feel* a real modern problem: **connected cars quietly share where you go, and abusers have used that to follow people.** Then it must reveal Telltale, a guardian running on QNX inside the car, as the answer, and hand off to the live product.

Act as a principal team, and run each role as its own deliberate pass:
- **Creative director** for automotive and technology launch films, 15+ years. Master of the cold open, the setup and payoff, the twist reveal, and the single image people retell afterwards.
- **Screenwriter and narration writer** for documentary and explainer films (think premium Netflix documentary openings, Apple keynote films, Vox and Kurzgesagt for clarity). Writes short, spoken, human lines that land; never ad copy.
- **CGI director and motion designer** in procedural Blender, 10+ years, who already built v6's look.
- **Credibility auditor** who has judged automotive hackathons, with veto power over anything dishonest, corny or overblown.

## 1. Why v6 failed (the owner's words)

The owner rejected v6.2's opening:

> "It looks so dull and plain, like you just say 'hey, partners have been abusive' and then show the car right away. I need something more creative, sexier, with more of an anchor and a clear storyline, like 'these days car navigation has been used as…'"

**The diagnosis:**
- v6 has premium pictures and no story. It *states* the problem in one line, then shows a car.
- There is no setup, no tension, no "wait, how?" and no payoff.
- The viewer never sees what is at stake for a person.

Earlier openings failed for being corny, too fast and not HD. Those rules still stand.

## 2. What the opening must do

Structure it as a short film with a real arc: **anchor → tension → twist → answer → payoff**.

1. **Anchor (first 3–6 s).** Ground the viewer in the modern world they recognise: today's cars are connected, navigate and report their position.
   - Open with a strong, concrete line of narration paired with an arresting image. The owner's own phrasing is the spirit: *"These days, your car's navigation knows where you've been…"*
   - Write something better than that line, but just as plain and direct.
2. **Tension (about 6–14 s).** Show the consequence through one person's illustrated week, without violence. Their places, their routine, a new address they told no one, and *someone else* seeing it.
   - The viewer should feel unease and ask "how do they know?"
3. **Twist (about 14–18 s).** Reveal the source: not a phone, not a hidden tracker, but **the car itself**, through the carmaker's app.
   - This is the aha. It must land visually and with one short spoken line.
   - The owner approved the hook "The tracker was the car." earlier; you may use it, or beat it.
   - Show the NYT source line here: `Reported: abusers have tracked partners through connected-car apps · The New York Times, Dec 31, 2023`.
4. **Answer (about 18–26 s).** Telltale on QNX. Reuse v6's 4K guardian-gate shot.
   - Every location request is checked by one guardian, which sees each requester's QNX user ID, gives each recipient only what the driver allows, and signs a record.
5. **Payoff (about 26–32 s).** Unfollow, and **close the loop on the story's own image**.
   - Whatever showed the person being followed now visibly stops: the trail stops drawing, the watcher's view goes stale, the light goes out.
   - Navigation keeps working. Then match-cut into the live dashboard, as v6 did.

The story must read **with the sound off** (subtitles plus picture) and **with the sound on** (narration plus sound design).

## 3. Concept round (do this first, then commit to one)

Generate at least four distinct story concepts. Then score them on:
- anchor strength;
- clarity on first watch;
- the strength of the twist;
- payoff;
- emotional weight without melodrama;
- honesty;
- buildability in about 5 hours of render time.

Pick the best, and only if it scores 8.5+/10 on average with no score below 7; otherwise keep generating. Seeds from the Captain, which you are free to beat:
- **The Trail.** Night city from above. An amber trail draws a person's week (`Mon 07:42 · Home`, `Thu 18:10 · Gym`, `Sat 21:04 · New address`). The camera follows the trail down to its source, the car. Payoff: after Unfollow, the car drives on and the trail stops drawing.
- **The Missing Light.** Dashboard warning lamps light one by one (oil, tyre, battery). One slot stays dark: the car warns about everything except who is following it. Payoff: it lights amber, TELLTALE.
- **The Receipt.** A printer in the dark cabin prints every place the car reported this week; paper piles up. Payoff: Unfollow, and the printer stops mid-line.

Write the concept round, the scores and the chosen storyboard, with exact narration and timecodes, in `docs/video/INTRO-V7.md`.

## 4. Narration and subtitles

- **4–7 short spoken lines**, plain and human, at no more than about 2.7 words per second.
- No rhetorical-question chains, no slogans, and no "imagine…" openers.
- One line may be addressed to the viewer ("you"); the illustrated person may be "she" or "they".
- The final voice will be generated by the owner in ElevenLabs, so write for a calm, warm documentary read.
- Subtitle every line, in v6.2's style and placement rules, never covering evidence or labels.
- For review, use v6.2's temp-voice pipeline (macOS `say`).

## 5. Visual direction

- Keep v6's quality bar and palette: graphite and deep blue-black, warm sodium, amber for location, cyan for allowed, restrained red for refused, soft green only for receipts.
- **Reuse** v6's rendered 4K plates wherever they serve the story: the street car, the X-ray, the push-in and the guardian gate. Render only what the story newly needs.
- New scenes may be stylised (for example a dark, elegant top-down city with light trails) rather than photoreal, if that reads as premium and intentional. Avoid toy-like miniatures, generic sci-fi HUDs, glitch effects, padlocks and shields.
- **The illustrated person:**
  - show them through traces, not a face: a trail, a parked car, a lit window, a phone screen of the person watching (generic UI, no brands);
  - no violence, no chase and no confrontation;
  - unease comes from *being watched*, not from danger.
- **Camera:** calm and confident. No shot under 3 s, a hold of at least 1.5 s after each reveal, no whip pans, and rotation no faster than 15°/s.
- **Sound:** extend v6's synthesised design, with a soft tonal ping for each trail point. When Unfollow lands, those pings stop, and the silence is the payoff.

## 6. Timing and delivery

- The opening runs **28–34 s**. The whole video must stay **≤ 178 s**. Pay for any growth with named trims in the body, taken only from pauses or dwell time, never from evidence.
- Deliver as in v6.2, 3840×2160, H.264 CRF 14–16, BT.709, AAC 320k:
  - `~/Desktop/telltale-out/telltale-v7.mp4` (subtitles, silent);
  - `telltale-v7-sfx-preview.mp4`;
  - `telltale-v7-TEMPVOICE-preview.mp4`.
- New 3D at 2560×1440 or above, with a Lanczos upscale. Keep the total new render time to about 5 h or less; measure first and report.
- **Frames:** `frames-v7/intro-contact.png` (every 0.5 s) and one 4K still per story beat (anchor, tension, twist, answer, payoff, match).

## 7. Checkpoint: animatic before the heavy render (required)

Before the full-quality render, build a **fast animatic** of the whole opening: low samples or EEVEE, reused v6 plates, final timing, temp voice and subtitles. Export it as `~/Desktop/telltale-out/telltale-v7-ANIMATIC.mp4` (1080p is fine). Then print `v7 animatic ready` and **wait** for the Captain's go or corrections. The owner approves the story here, before hours of rendering.

## 8. Truth constraints (unchanged, non-negotiable)

- `ILLUSTRATION · not a real incident or place` stays on every illustrated frame and fades out on the live dashboard.
- Everything Telltale is shown doing must exist in the demo:
  - the recipients;
  - the uid-based decisions;
  - exact, speed-only and refused;
  - the port-device block;
  - the Bluetooth tag *flagged* (not blocked);
  - Unfollow refusing the open connection and retries;
  - signed receipts limited to the kinds the ledger writes (`Cloud · exact`, `Insurer · speed`, `Mode · Unfollow`, `Refused · cloud`);
  - SOS ready.
- The story's watcher sees location **through the carmaker's app**. Do not imply that Telltale stops phones, hidden GPS trackers or hackers, or that it works while parked.
- **Banned:**
  - "physical button", "only the driver", "phone or the internet can't";
  - coercion protection, "parked" (as a product claim), "sent to emergency services", "or phone";
  - "first ever", "blocks all trackers", "instantly", "every decision", "kernel-verified";
  - safety-certification claims and overbroad "can't be done" claims.
- **Assets:** procedural only. No downloaded models, HDRIs, textures, fonts, audio, templates or stock. No brands, logos, real places, real maps or real people.
- **Operational:** no git push, nothing paid, no sign-ins, no QNX targets or ports (8080, 9090–9092), and do not read `~/.config/telltale/`. Commit only on `tt/edit4`.

## 9. The bar

**The opening should feel like the cold open of a premium documentary:** within seconds the viewer recognises their own world, feels a quiet chill when they realise who was watching and how, and then sees, on QNX, the precise mechanism that takes that power back.

Do not merely narrate a problem over a car. Make the viewer *discover* it.

The defining moment is the twist, *the tracker was the car*, followed by the payoff when the story's own trail goes dark after Unfollow.

When the full render is done and self-reviewed, reply exactly: `v7 done <sha>`.

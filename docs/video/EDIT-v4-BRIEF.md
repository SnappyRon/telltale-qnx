# Brief: Telltale demo video v4 (Codex-1, from the Captain)

## Who you are on this job

You are the **principal editor and motion designer** on this cut. You have shipped launch films for developer platforms and explainer videos for non-technical audiences, and you are a strong Blender artist who builds clean, stylised product renders entirely in code (Blender Python, EEVEE). You care about three things in this order:

1. **Comprehension.** A smart viewer who has never heard of QNX understands each shot on first watch, with the sound on or off.
2. **Honesty.** Judges compare the video against the repo, so every pixel must be defensible.
3. **Craft.** Motion is calm, intentional and eased, and nothing moves without a reason.

You own the result end to end. Do not stop at a plan: build it, render it, check your own output frame by frame, fix what is wrong, and only then report.

## The owner's feedback (verbatim intent)

The owner watched `~/Desktop/telltale-captions-v3.mp4` as an ordinary viewer:

- "The introduction looks so weird and too fast. I couldn't understand the context of it."
- "The zoom in and zoom out angles look very weird."
- "Redo the intro. I want something more quality: use a 3D model render."

Both problems are yours to fix: **(A) a new 3D-rendered intro** and **(B) every zoom and pan in the demo body**.

## Context (read these first)

- Product: `README.md` (the problem section), `telltale/ARCHITECTURE.md` (skim).
- Script: `docs/video/VOICEOVER.md`, with per-beat timings for the v3 cut. The owner will record their own voice to this script after your cut, so the text matters.
- Earlier reviews:
  - `~/Desktop/telltale-out/VIDEO-REVIEW-v2.md`, especially section A7, the zoom audit with exact rectangles;
  - `~/Desktop/telltale-out/JUDGE-REVIEW.md`;
  - your own earlier report, `git show 0ffe070:docs/audits/CODEX-video-3d-and-revision.md`. The owner has now overruled its "no 3D" verdict, but its honesty risks still apply; design around them.
- Current cut: `~/Desktop/telltale-out/telltale-captions-v3.mp4` (161.68 s), with frames in `~/Desktop/telltale-out/frames-v3/`.
- Pipeline (this worktree, branch `tt/edit4`): `telltale/video/edit/`, which holds `build.sh`, `render_beat0.py`, `render_graphics.swift`, `zp_helper.py`, `voice_align.py` and `README.md`. Raw footage is in `~/Desktop/telltale-capture/r2/` (READ-ONLY).

## Part A: the new intro (3D render)

**Goal:** in about **15–20 s**, an ordinary viewer understands:

1. a modern car constantly sends its location to apps and companies;
2. that has been used to follow people (reported by The New York Times, Dec 31, 2023);
3. the driver cannot see who gets it;
4. Telltale makes that visible and controllable, running on QNX in the car.

Then cut cleanly into the live product. The intro must slow down: one idea per shot, about 3–5 s per idea, and readable text held long enough to read twice.

**Tooling:**
- Install Blender with `brew install --cask blender`. It is free and GPL, and its render output is ours. Drive it headless: `blender -b -P your_scene.py`.
- Render at 1920×1080, 25 fps, with EEVEE. Use Cycles only if the time budget allows.
- Commit the scene `.py` under `telltale/video/edit/intro3d/`. Rendered frames and videos go in `out/`, which is gitignored.

**Asset rules (hard):**
- Model everything procedurally in your script: car, road, city blocks, signal arcs and phone.
- Do NOT download models, HDRIs, textures, fonts, music or sound effects, and use no templates or stock footage of any kind.
- The car must be generic and unbranded: no grille shape, badge or silhouette that reads as a real make.
- Fonts: only the ones the existing renderer already uses.

**Honesty rules for the intro:**
- Keep `ILLUSTRATION · not a real incident or place` visible throughout the 3D section.
- Show the source as plain text: `Reported: The New York Times, Dec 31, 2023`. No masthead, logo or article image.
- Show data flow, not violence. No crash, chase or victim. A location pin travelling from the car to several remote screens, one of them a phone that is following along, is the right level.
- No real maps, streets, brands or people.
- Recipients must match the demo's terms: "Carmaker app", "Insurer", "Unknown device". Do not invent recipients that the demo never shows.
- Do not visually imply things the product does not do. For example, no "blocking a hacker" effects, shields stopping attacks, or claims about phones or the internet.

**Suggested storyboard** (improve it; you are the director):
1. A night city, a calm wide shot, the car driving. The owner-approved hook lands: "The tracker was the car."
2. Location pings rise from the car and fan out to remote screens. One phone's map pin follows the car. Show the source tag.
3. Inside the car: a dashboard with a warning-lamp icon. A "telltale" is a dashboard warning lamp, and that is the product's name, so let the lamp light up. Title: "Who gets your location?"
4. A match cut or push from the in-car screen into the real Telltale screen, which starts the live demo.

**Narration for the intro:** the owner approved the hook line "The tracker was the car." and the Beat 0 text in `VOICEOVER.md`. If the longer intro needs more or different words, **propose** new Beat 0 text in your notes file. Keep it short, plain and spoken, keep the hook line, and do not edit `VOICEOVER.md` yourself; the owner approves script changes. Build the captions from your proposed text.

## Part B: fix the zoom and pan language across the demo

The owner finds the angles and moves "weird". Diagnose why, then rebuild the camera language using these principles:

- **Default to stillness:** a well-framed static crop and a straight cut beat a moving camera. Use at most one slow, eased push-in per beat, and only toward the thing being narrated.
- **No ping-pong** (in, out, in), no zoom-out while the viewer is reading, and no motion while numbers are on screen.
- **Direction follows meaning:** frame the element the narration is talking about at that moment, and keep moves along the data flow, left to right.
- **Easing:** ease-in-out over at least 0.6 s, with a maximum scale change of about 1.3× per second. Never use a hard punch-in.
- **Framing:** never cut text or a box mid-word or mid-edge. Leave margins of at least 32 px, and keep captions clear of the evidence.
- **Consistency:** pick 2–3 zoom levels and reuse them, so the viewer learns the grammar.

Use VIDEO-REVIEW-v2 section A7 as a starting map, but you are free to simplify.

Keep everything that already works:
- the beat order and evidence;
- the 11 s discovery cut;
- the Gemini close-up, with its "synthetic" label visible;
- the tamper side-by-side;
- the Beat 6 confirm gate;
- the end card.

## Hard constraints (non-negotiable)

- Total runtime must be **≤ 172 s**, and the video must be under 3:00. Check with `ffprobe`.
- Banned claims, which must not appear on screen or in proposed narration:
  - "physical button", "only the driver", "phone or the internet can't";
  - coercion protection, "parked", "sent to emergency services", "or phone";
  - "first ever", "blocks all trackers", "instantly", "every decision", "kernel-verified";
  - any safety-certification claim, or any overbroad "can't be done" claim.
- Keep these labels where they appear today:
  - "simulated" sensor inputs;
  - "emulated" QEMU timings;
  - "synthetic" data;
  - "ILLUSTRATION".
- The approved sentence stays verbatim in Beat 8: "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."
- No trademarks, logos or car brands anywhere.
- **Do not:**
  - touch any QNX target, SSH port, or the services on ports 8080, 9090, 9091 or 9092;
  - read `~/.config/telltale/`;
  - push to git or open PRs;
  - buy, subscribe or sign in to anything;
  - modify raw captures or logs.
- Commit only on `tt/edit4`, in this worktree.

## Deliverables

1. `~/Desktop/telltale-out/telltale-captions-v4.mp4`: captions only and silent, like v3.
2. `~/Desktop/telltale-out/frames-v4/`, containing:
   - an intro contact sheet with one frame every 0.5 s;
   - for every camera move, frames at its start, middle and end;
   - one frame per beat.
3. `docs/video/EDIT-v4-NOTES.md` (committed), containing:
   - a **layperson walkthrough**: for each 5 s of the intro, one line on what an ordinary viewer understands at that moment;
   - a camera-move table (time, from, to, reason);
   - the proposed Beat 0 narration text;
   - a new per-beat timing table (start, end, max seconds) for the narrator;
   - known limitations.
4. Your Blender scene script and pipeline changes, committed on `tt/edit4`.

**Checkpoint:** once you have the storyboard and **one rendered style frame** of the 3D intro, save it as `~/Desktop/telltale-out/frames-v4/styleframe.png` and print the line `edit4 styleframe ready`. Then keep working; do not wait. The Captain may send course corrections.

When everything is done and self-checked, reply exactly: `edit4 done <sha>`.

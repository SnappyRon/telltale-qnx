# Brief v6.2: give the opening a spoken story (Codex-1, from the Captain)

The owner watched v6.1 on mute (the deliveries have no voice yet) and said: "The intro doesn't have a proper storyline and narration. It just shows the car running and doesn't reflect what the actual problem was."

They're right. The picture is premium, but nothing tells a first-time viewer *who* is harmed and *how*. The fix is a spoken story with subtitles, plus a temporary voice so the owner can judge it. **Do not re-render any 3D. Keep every v6.1 frame.**

## 1. The narration (Captain draft; fit it to these windows)

| Window (s) | Picture | Line |
|---|---|---|
| 0.5–4.2 | Quiet car | Imagine you've left an abusive partner. New phone, new address. |
| 4.6–10.6 | X-ray, streams leave the car | But your car still reports where it is, through the carmaker's app, to whoever has the account. |
| 10.8–13.6 | Push into the computer | Abusers have used exactly this to follow people. |
| 14.0–19.3 | Guardian gate, verdicts, receipts | On QNX, Telltale's guardian decides who gets your location, and signs a record. |
| 19.7–24.0 | Unfollow cut | Turn on Unfollow, and the carmaker's app is cut off. Navigation keeps working. |
| 24.5–26.8 | Match cut to the live dashboard | Here's the real system. |

You may nudge the windows by up to 0.5 s and change at most a word or two for rhythm. Keep the meaning, keep it at or below about 3 words per second, and check it against the banned list in `INTRO-V6-BRIEF.md` §10. List every change in the notes.

## 2. Subtitles (both masters)

- Burn the lines in as subtitles in the existing renderer's system sans: white, a soft dark backing, lower third, at most two lines, and at least 1.2 s on screen.
- **Subtitles must never overlap** the NYT source line (6.36–10.72 s), the verdict cards, the receipt strip or the `ILLUSTRATION` label. Move the NYT line up, or raise the subtitles, whichever reads cleaner, and say which you chose.
- Do the same for Beats 1–9: subtitle the current `docs/video/VOICEOVER.md` text at the v6 timings in your `EDIT-v6-NOTES.md` table, so the whole film reads with the sound off. Never cover evidence (numbers, console lines, the Gemini "synthetic" label or the tamper panels). Where a line would cover evidence, shift it to clear space or split it.

## 3. A temporary voice, for review only

- Use macOS `say` (built in and free; use the "Samantha" voice or the most natural en_US voice installed), rendered per line, then time-fitted to each window without changing pitch. Generate the Beat 1–9 lines too, at the v6 windows.
- Mix: voice at about −16 LUFS, with the v6 sound design ducked a further 6 dB under speech.
- Output **`~/Desktop/telltale-out/telltale-v6.2-TEMPVOICE-preview.mp4`** (4K, same video settings). The owner records the real voice later, so the temp voice must never go into `telltale-v6.2.mp4`.
- Also output `~/Desktop/telltale-out/telltale-v6.2.mp4` (subtitles, silent) and `telltale-v6.2-sfx-preview.mp4` (subtitles plus sound design).

## 4. Checks

- Duration ≤ 178 s; 3840×2160; the opening is still ≥ 25 Mbit/s.
- `review_v6.py` (extended) passes: label checks, subtitle-versus-evidence overlap check, no clipped speech, and every line inside its window.
- Frames: `frames-v6/sub-*.png`, one per subtitle line, plus a refreshed `intro-contact.png`.
- Update `EDIT-v6-NOTES.md` with the final lines, timings and any changes.
- **Operational rules are unchanged:** no push, nothing paid, no sign-ins, no QNX targets or ports, and don't read `~/.config/telltale/`. Commit on `tt/edit4` only.

When done, reply exactly: `v6.2 done <sha>`.

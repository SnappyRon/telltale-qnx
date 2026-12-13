# Brief: v7 final build to the locked script (Codex-1, from the Captain)

The owner has **locked the full narration**: `docs/video/SCRIPT-FULL-LOCKED.md`. Every word is approved, so do not change any wording. The owner has also approved the start of the final build. Build the finished video around this script.

## 1. Re-time the opening to the locked lines

- Keep the v7.1 shot order and visuals: map → the follower's phone → roof → X-ray → guardian chip → Unfollow → maps → dashboard.
- Fit the 11 opening lines to the picture. Use the beat-to-picture alignment in `INTRO-V7-ENDING.md` (P1) as your guide:
  - "The driver can't see that line or cut it" lands on the amber line;
  - "Telltale, a guardian running inside the car, on QNX…" lands on the chip and the verdicts;
  - "The driver switches Telltale to Unfollow" lands on the switch;
  - "cut off… even when it tries to reconnect" lands on the Cut off card and the retries;
  - "the dot stays at its last known point: the pool, on Thursday" lands on the grey phone;
  - "navigation continues" lands on the cyan dot, then into the dashboard.
- The opening may run 34–36 s.

## 2. Body narration and subtitles

- Subtitle Beats 1–9 with the locked text, at the same placement rules as v6.2: never cover evidence, labels or the credit.
- The new body lines are longer than the old ones. Measure each beat with temp-voice takes (macOS `say`, Samantha, a natural rate of about 2.5–2.7 words/s).
  - Where a beat's narration runs longer than its footage, extend holds on static frames.
  - Take time back from dead pauses, lead-ins and the end card, which may go down to 3 s.
  - **Never cut evidence frames.**
- **Hard limit:** the whole video is at most **177.0 s**, a margin under the 3:00 rule. If the locked words cannot fit at a natural pace, **stop and report the shortfall per beat** before changing anything. Do not cut words.
- The Beat 8 footage may keep its existing on-screen labels. The narration no longer mentions Gemini.

## 3. Deliverables

1. **First**, a fast 1080p check cut of the whole film with the temp voice and subtitles: `~/Desktop/telltale-out/telltale-v7.2-CHECK.mp4`. Print `v7.2 check ready` and **keep going**; do not wait.
2. Then the full-quality 4K render of the new opening scenes, as in INTRO-V7-BRIEF §6: 2560×1440 or above with a Lanczos upscale, and a measured render time. Then the final assembly at 3840×2160, H.264 CRF 14–16, BT.709, AAC 320k:
   - `~/Desktop/telltale-out/telltale-v7.mp4` (subtitles, silent);
   - `telltale-v7-sfx-preview.mp4`;
   - `telltale-v7-TEMPVOICE-preview.mp4`.
3. Add a per-section narration timing table, with the start, end and max seconds for each of `opening`, `beat-1` … `beat-9`, to `docs/video/EDIT-v7-NOTES.md`. The owner will generate ElevenLabs clips per section, and these windows tell them each clip's maximum length.
4. `frames-v7/`: a contact sheet of the opening every 0.5 s, plus one 4K still per beat.
5. Commit on tt/edit4 and reply exactly: `v7 done <sha>`.

## 4. Rules

All truth, asset and operational rules in INTRO-V7-BRIEF §8 apply:
- the ILLUSTRATION label on illustrated frames, faded out on the live dashboard;
- signed receipts only of the kinds the ledger writes;
- no banned words;
- procedural assets only;
- no push, nothing paid, no sign-ins, no QNX targets or ports;
- do not read `~/.config/telltale/`.

---

## UPDATE: the owner's final narration is recorded. Build to the real voice.

The owner approved the trimmed script and recorded it in their own voice, polished with ElevenLabs. **These clips replace the temp voice everywhere.** The locked text is in `docs/video/SCRIPT-FULL-LOCKED.md`, and it matches the clips word for word.

Clips (READ-ONLY; MP3, mono, 44.1 kHz, 128 kbit/s; integrated loudness about −27 to −29 LUFS):

| Clip | Length (s) | Old window (s) |
|---|---:|---:|
| ~/Desktop/telltale-vo/01-opening.mp3 | 38.77 | 36 (the opening may grow) |
| 02-beat-1.mp3 | 17.01 | 17 |
| 03-beat-2.mp3 | 14.84 | 11 |
| 04-beat-3.mp3 | 15.57 | 23 |
| 05-beat-4.mp3 | 18.13 | 22 |
| 06-beat-5.mp3 | 14.29 | 16 |
| 07-beat-6.mp3 | 13.71 | 16 |
| 08-beat-7.mp3 | 12.43 | 19 |
| 09-beat-8.mp3 | 12.51 | 15 |
| 10-beat-9.mp3 | 12.75 | 6 (runs into the end card) |

Ignore `ALL-telltale-narration.mp3`. The speech totals 170.0 s, so the picture fits the voice, not the other way round.

### Who you are for this job

Act as a **senior dialogue editor and picture editor** with 10+ years cutting documentary and launch films to narration. Your standard is that a viewer never notices the edit: each spoken idea lands on the picture that shows it, nothing is rushed, nothing hangs, and the voice sounds natural throughout.

### Sync rules

1. **Never time-stretch or pitch-shift the voice,** except a stretch of at most ±2% if a cue truly needs it; report every use. Never cut words. You may trim leading and trailing silence, and you may open or close the natural gaps *between sentences* by up to 0.4 s to land a cue.
2. **Cut the picture to the voice.** Extend holds on static frames, and take dead time out of lead-ins and pauses. In the body, Beats 3, 5, 6, 7 and 8 have spare footage; Beats 2 and 9 need more. **Never cut evidence frames:** numbers, console lines, verdicts, the tamper panels, the "simulated", "emulated" and "synthetic" labels, or the ILLUSTRATION label.
3. **Key-word landings.** Find word timings from the audio: energy and silence segmentation against the known text, or any local, free method. Land these cues within about ±0.25 s:
   - opening: "can't see that line" on the amber line; "Telltale, a guardian…" on the chip; "switches Telltale to Unfollow" on the switch; "cut off" on the Cut off card; "stays at the pool, on Thursday" on the grey phone; "navigation continues" on the cyan dot;
   - body: "blocks it" on the port block; "turns on Unfollow" on the mode change; "zero locations" on the zero counter; "tries again… refused" on a retry refusal; "urgent, top-priority signal" on the crash pulse; "exact location" on the SOS lane; "kill the guardian" on the kill; "still in Unfollow" on the restored mode; "user 200… refused" and "user 205… confirm" on their moments; "change one byte… exact change" on the tamper result; "AI built in" on the summary panel;
   - Beat 9 runs over the Unfollow proof and then the end card.
4. **Breathing room.** Leave 0.3–0.7 s between sections, and at least 1.0 s of picture after the opening's last line before Beat 1 starts ("That was the idea…" plays as the live dashboard appears).
5. **Subtitles** follow the *actual* speech timing, phrase by phrase, at most two lines each, never covering evidence. Use the locked text.
6. **Mix.** Normalise the voice to −16 LUFS integrated, with true peak at or below −1.5 dBTP. Apply gentle high-pass at about 80 Hz, light de-essing only if sibilance is harsh, and no heavy compression. Duck the sound design 8–10 dB under speech. Keep the sound design's silence payoff after Unfollow in the opening.
7. **Total ≤ 177.0 s.** The end card shows the repository and video URL placeholders and holds for at least 3 s after the last word.

### Deliverables (these replace the earlier list)

1. A **1080p check cut** with the real voice and subtitles: `~/Desktop/telltale-out/telltale-v7.2-CHECK.mp4`. Then print exactly `v7.2 check ready` and **wait** for the Captain's go before the 4K render.
2. In `docs/video/EDIT-v7-NOTES.md`, a sync table listing each cue with its word time, picture event time and offset, plus any stretch you used.
3. After the go: the 4K render and the final deliverables as in §3, with `telltale-v7.mp4` now **including the voice**. Also export `telltale-v7-novoice.mp4` with subtitles and sound design only. Then reply `v7 done <sha>`.

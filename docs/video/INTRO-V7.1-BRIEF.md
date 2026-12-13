# Brief v7.1: re-cut the v7 opening around a clear story (Codex-1, from the Captain)

## What the owner said

The owner likes the v7 *animation* ("it was already good, it just needs more polish"). They found the **story and voice-over confusing** ("this doesn't make sense").

An independent senior story editor reviewed the animatic frame by frame. Their verdict:

> v7 tells its story backwards. It shows the answer ("the tracker was the car") before anyone has asked the question. It changes whose story it is three times (you, then she, then "his dot"). Its happy ending leaves the ex holding her new address, which is the very secret the story set out to protect.

The three rules v7 broke:
1. **One person, one point of view, one map.** v7 has two maps that don't match and two phones (the "Her ex's phone" handset and a separate "Carmaker's app" icon).
2. **Plant before you pay off.** "Tracker", "still had access", "Unfollow" and "QNX user ID" all arrive with no setup.
3. **The ending must undo the exact harm shown.** In v7 his phone freezes *on her new address*. The guardian chip shot also shows about 20 labels in 6 s, and the carmaker line is drawn in "allowed" cyan.

Rebuild the opening as specified below, **reusing the v7 and v6 assets**. This is a re-cut and polish, not a new concept. Keep v6's quality bar and the v6.2 subtitle and temp-voice pipeline.

## The replacement: "His map froze on Thursday" (33.0 s)

**The idea:** one amber dot runs through every shot: car roof, then city map, then *his* phone. He watches her ordinary week live. On moving day she switches on Unfollow. His map freezes on Thursday at the pool, and her navigation takes her to the new address, which never reaches him.

**Colour rules, for the whole opening:**
- **amber:** her location going out to the carmaker app;
- **cyan:** hers, or allowed;
- **red:** refused.
- The carmaker card or line is **never cyan**. Use the dashboard's green for "Cut off", so the colour meaning holds across the match cut.

| # | Time | Picture (reused asset) | Voice-over | On-screen text |
|---|---|---|---|---|
| 1 | 0.0–4.0 | **v6 4K night-street car**, slow push-in. At about 2.5 s a soft amber dot lights on the roof with one quiet ping, and a thin amber thread rises out of frame. | 0.4–3.6 "These days, cars know exactly where they are." | ILLUSTRATION · not a real incident or place |
| 2 | 4.0–7.8 | **X-ray car.** Show only **one** stream: roof to dashboard to a generic handset labelled "Carmaker app". Keep the other streams hidden. | 4.2–7.4 "And they send it to the carmaker's app." | Carmaker app · exact location |
| 3 | 7.8–12.0 | **v7 city map with amber trail.** The trail **starts at** "Home" (fix the v7 geometry). The **same handset from shot 2** slides in on the right, and its header changes to "Her ex's phone · Carmaker app". The phone shows the *same plate and crop* as the main map, and the two dots move in lockstep. | 8.0–11.8 "She left him. He still had her car's app." | MON 07:42 · Home; phone: "Live" |
| 4 | 12.0–15.6 | The same shot continues. The trail draws to the pool, and each stop pings on **both** screens at once. | 12.2–15.0 "Every drive she took, he watched live." | THU 18:10 · Pool; phone: "THU 18:10 · Live" |
| 5 | 15.6–19.4 | **Match cut** from the map dot to the **roof dot on the street car**, then dissolve to the X-ray. The single amber line now ends at the **same handset**, still labelled "Her ex's phone". Hold for 1.5 s after the line lands. | 15.8–18.6 "No hidden tracker. The car told him." | The NYT credit, fading in **after** the line, at 18.4: "Reported: abusers have tracked partners through connected-car apps · The New York Times, Dec 31, 2023" |
| 6a | 19.4–25.4 | **v6 4K guardian chip.** Push in through the dashboard to the chip, with **one idea at a time** and everything else dimmed. First "TELLTALE GUARDIAN · /dev/location · QNX 8.0". Then a small chip: "Who's asking? → QNX user ID · uid 220 · carmaker cloud". Then the verdict cards, 0.6 s apart: Navigation · **Exact** (cyan); Insurer · **Speed only**; Port device · **Blocked** (red); Emergency SOS · **Ready (simulated)**; Carmaker app · **Exact** in **amber**, still sharing. Receipts strip: `Cloud · exact` and `Insurer · speed`. | 19.6–22.4 "Telltale runs inside the car, on QNX."<br>22.6–25.4 "Each app gets only what she allows." | The labels above, revealed one by one |
| 6b | 25.4–28.6 | The same shot continues. Driver mode flips Sharing → **Unfollow**. The amber carmaker line breaks. The card turns to **Cut off · open link refused** (in green), and two retry pulses bounce off in red. Receipts add `Mode · Unfollow` and `Refused · cloud`. | 25.8–28.4 "Saturday, moving day, she chose Unfollow." | Driver mode: Unfollow |
| 7 | 28.6–31.8 | **City map and the same handset.** The phone dims to grey: "Last update · THU 18:10 · Pool". On the main map **only**, a **cyan** "Navigation" route draws from Home to a new pin, "SAT · New address". The pings stop and the soundtrack goes quiet. | 28.8–31.6 "His map froze. Her navigation kept going." | Phone: "Last update · THU 18:10"; map: "SAT · New address" |
| 8 | 31.8–33.0 → body | **Match cut** from the grey handset to the live dashboard, "Cut off from the carmaker app". Fade out the ILLUSTRATION label. | (silence, then the body begins) | Telltale · running live on QNX 8.0 · simulated sensor inputs |

**Fixes along the way:**
- No "you" anywhere.
- Phone and map use the same plate and crop.
- Remove the overshoot at the new-address pin.
- **Never show the new address on his phone.**
- The Bluetooth tag, insurer detail and ledger evidence stay in the body.
- She is always shown driving, never parked.

## Polish (the owner wants it to feel premium)

- Ease every move.
- Hold at least 1.5 s after each reveal.
- Never put two lines of text on screen while a voice line is playing, apart from small fixed labels.
- Subtitles never cover evidence or the credit.
- Keep the ping sound design, and make the silence in shot 7 audible.

## Delivery and gate

1. **First**, rebuild the animatic as `~/Desktop/telltale-out/telltale-v7.1-ANIMATIC.mp4` (1080p, with temp voice and subtitles). Update `docs/video/INTRO-V7.md` with this storyboard, and commit.
2. Print `v7.1 animatic ready` and **wait** for the Captain's go before any heavy render.
3. After the go, the final delivery is as in brief v7 §6: 4K, `telltale-v7-*.mp4`, the whole video ≤ 178 s using the body trims you already documented, and `frames-v7/`. Then reply `v7 done <sha>`.

## Rules

All truth, asset and operational rules from `INTRO-V7-BRIEF.md` §8 still apply:
- no banned words;
- signed receipts only of the kinds the ledger writes;
- procedural assets only;
- no push, nothing paid, no QNX targets or ports;
- do not read `~/.config/telltale/`;
- commit on `tt/edit4` only.

You may adjust the timings by up to 0.5 s, or a word or two, for rhythm. Keep the meaning, keep the pace at or below about 2.6 words per second, and list every change.

---

## ADDENDUM (supersedes the storyboard table above): keep v7's shot order

The owner said the v7 animation "was already good, it just needs more polish". So **keep v7's shots, order and approximate timings** (map first, then phone, roof, X-ray, chip, map, dashboard). Change only the narration, the labels and the polish below. The colour rules and the delivery gate above still apply.

**The one structural change:** the first map pass ends at **Pool**. The "New address" pin appears **only on the return**, on *her* map, and never on his phone.

| v7 shot (time) | Narration | Label changes |
|---|---|---|
| City map, Mon → Thu (0.0–5.6) | 0.3–5.0 "These days, the map in her car knows her whole week." | Small top-left label from 0.5 to 5.0 s: "Her car's navigation". Keep "MON 07:42 · Home" and "THU 18:10 · Pool". Draw the trail **from** the Home pin. |
| Map holds on Pool (5.6–9.6) | 5.4–9.8 "She had left her partner, and planned to move on Saturday." | No new label. No new-address pin and no overshoot. |
| The ex's phone slides in (9.6–13.2) | 10.0–13.1 "Her ex still watched every drive, live." | Header: "Her ex's phone · Carmaker app". Footer: "THU 18:10 · Live". The phone uses the **same crop** as the main map, and the dot moves in lockstep with matching pings. |
| Dot lands on the roof (13.2–15.6) | 13.3–16.2 "No hidden tracker. It was her car." | Hold the map dot centred for 0.3–0.5 s before the match. Land the line on a clean frame. |
| X-ray, roof → app (15.6–18.4) | 16.4–19.0 "He had kept her car's app." | Same handset graphic and header as on the map: "Her ex's phone · Carmaker app". There is one phone. The NYT credit fades in from 16.0. |
| Chip, verdicts (18.4–25.4) | 19.2–22.6 "Telltale guards her car's location, on QNX."<br>22.8–25.5 "Each app gets only what she allows." | One element at a time, with everything else dimmed. Remove "GNSS" and the small card subtitles. Rename the user-ID label "Who's asking: QNX user ID". The carmaker card is **amber** before Unfollow, never cyan. The "Cloud · exact" receipt appears when the **carmaker** card lights. |
| Chip, Unfollow (25.4–27.0) | 25.6–27.4 "Saturday, she chose Unfollow." | Toggle label: "SAT · Driver mode". Card: "Cut off · retries refused", in the dashboard's **green**. Hold 1.5 s on "Cut off". |
| Return to the map (27.0–30.0) | 27.6–30.4 "His map froze. Her navigation kept going." | Phone: "Last update · THU 18:10 · Pool" (greyed). Main map only: a cyan "Navigation" route draws from Home and **ends at** a new pin, "SAT · New address". Delete v7's "SAT 21:04 · Last update" callout. |
| Match cut to the dashboard (30–33) | Silence; the pings have stopped. | Live label; the ILLUSTRATION label fades out. Scale the dashboard up about 15%, or use a slow push. |

**Sound:** the pings stop the moment the toggle flips. Leave about 0.5 s of silence over the frozen phone. That silence is the payoff.

---

## ADDENDUM 2 (supersedes the narration in Addendum 1): plain documentary narration

The owner wants it told **straight**, like a documentary narrator: start from the general truth, name the real reported problem, and let the simulation show it happening. There is no fictional "she left him" plot, and there are **no gendered pronouns**. Keep Addendum 1's visuals, order, one-phone rule, colour rules, chip polish and sound payoff.

| v7 shot (approx. time) | Narration | Label changes vs Addendum 1 |
|---|---|---|
| City map, Mon → Thu (0.0–5.6) | 0.3–4.6 "These days, a connected car knows where it goes." | Top-left: "Simulation · a car's trips". Keep "MON 07:42 · Home" and "THU 18:10 · Pool". |
| Map holds on Pool (5.6–9.6) | 4.8–8.6 "That helps with navigation. It can also be misused." | No change. |
| The tracking phone slides in (9.6–13.2) | 8.8–13.4 "The New York Times reported abusers tracking their partners through connected-car apps." | Phone header: **"Someone else's phone · Carmaker app"**, with the dot moving in lockstep, "Live". **Show the NYT credit here**, with the narration, from about 9.0 until the phone shot ends, placed clear of the subtitle. |
| Dot lands on the roof (13.2–15.6) | 13.6–16.0 "No hidden tracker. The car itself." | Clean frame. |
| X-ray, roof → the same phone (15.6–18.4) | 16.3–18.9 "Its app showed every trip, live." | Same phone graphic and header. |
| Chip, verdicts (18.4–25.4) | 19.2–22.4 "Telltale runs inside the car, on QNX."<br>22.7–25.4 "Each app gets only what the driver allows." | As in Addendum 1. |
| Chip, Unfollow (25.4–27.0) | 25.6–27.3 "The driver turns on Unfollow." | Toggle label: "Driver mode". Card: "Cut off · retries refused", in green. |
| Return to the map (27.0–30.0) | 27.6–30.4 "The app's map freezes. Navigation keeps working." | Phone: "Last update · THU 18:10" (greyed). Main map: a cyan "Navigation" route continues onward. No "New address" pin is needed. |
| Match cut to the dashboard (30–33) | Silence. | As in Addendum 1. |

Keep the pace at or below about 2.6 words per second. You may adjust each window by up to 0.5 s. Run the banned-word check again.

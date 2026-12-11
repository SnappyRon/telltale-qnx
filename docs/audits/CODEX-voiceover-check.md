# Voice-over claim check

**Verdict — FIX before recording.** Reviewed `docs/video/VOICEOVER.md` and `telltale/video/SHOTLIST.md` on `main@3c38328`. The edits below scope claims to the simulation and the visible take. Beat 8’s final sentence stays verbatim. This review checked the script and source, with the live footage and delivery timing still to be confirmed during recording.

No literal forbidden phrase appears in the spoken script. “Speed only” describes a payload and carries no claim about who can act. Two on-screen cues in the shot list still use the prohibited caller-identity phrasing and broad app/web wording (`SHOTLIST.md:26,32`). The spoken replacements below avoid both.

## Sentence checks and exact replacements

| Beat and voice-over lines | Finding and evidence | Exact spoken wording |
| --- | --- | --- |
| 1 · 21–22 | **FIX both.** The opener addresses the audience’s actual car, beyond this simulated demo. QNX 8.0 in QEMU and separate processes are supported by `SHOTLIST.md:5,24` and `telltale/qnx/src/tt_super.c:34–46`. The clients and simulators do not each own a device path. They can share one, such as `/dev/location`, with access checked by the guardian (`locd.c:755–800,1701–1734`). | In this demo, several clients ask for location. Telltale runs live on QNX 8.0 in QEMU. Separate processes and QNX device paths show how access is controlled. |
| 1 · 23 | **PASS.** The inputs are simulated (`README.md:164–168`, `SHOTLIST.md:38`). | Keep: “The sensor inputs in this demo are simulated.” |
| 2 · 28 | **FIX for scope and timing.** “First, discovery” works as a cue. Bluetooth trips and the flagged dongle are simulator evidence (`ble_sim.c:187–208`, `obd_gw.c:248–263`, `SHOTLIST.md:25`). “Our trips” can sound like real observations. | In this simulation, Telltale flags a Bluetooth tag seen across trips and a dongle asking for location. |
| 2 · 29 | **PASS in substance, shorten and name the scope.** QNX returns caller credentials, and the control writes the block for the simulated dongle (`ipc.c:7–13`, `obd_gw.c:79–95`, `tt_httpd.c:1358–1363`, `SHOTLIST.md:26`). | QNX reports the caller’s user ID. Here, we click Block and the demo dongle is blocked. |
| 3 · 34–35 | **FIX.** “Now, Unfollow” is a valid cue. The gate denies the simulated cloud’s opens and reads after Unfollow takes effect. “Instantly” is an unmeasured timing claim. Navigation keeps exact location and the insurer receives speed data. The proof count is for the demo cloud in the active Unfollow window (`locd.c:274–283,775–778,966–979,1064–1078,1095–1099`, `SHOTLIST.md:27`). | Unfollow cuts off the demo cloud. Navigation stays exact. The insurer gets speed data. This Unfollow window shows zero cloud disclosures. |
| 3 · 36 | **FIX the universal.** The code rejects reads on the already-open cloud handle, and the take shows the demo client retrying (`locd.c:973–979`, `SHOTLIST.md:28`). | The open cloud handle is refused, and the guardian refuses the demo client’s retries. |
| 4 · 41 | **PASS.** The question introduces the simulated crash pulse (`SHOTLIST.md:29–30`). | Keep: “But what about a crash?” |
| 4 · 42 | **FIX.** The pulse uses configured priority 40, which supports “high-priority.” The code wakes a local simulated client with the available exact fix. The cloud remains cut off in Unfollow (`telltale/qnx/include/telltale.h:50`, `crashd.c:17–19`, `locd.c:959–979,1489–1507`, `SHOTLIST.md:29–30`). | The crash process sends a high-priority QNX pulse. The guardian gives the local simulated SOS client the exact fix. The demo cloud stays cut off. |
| 4 · 43 | **PASS.** The configured recording uses QEMU and the two timings are labelled emulated (`SHOTLIST.md:5,29,52`). | Keep: “These timings come from QEMU, so they're labelled emulated.” |
| 5 · 48 | **PASS.** The shot uses the guardian kill action (`SHOTLIST.md:31`, `tt_httpd.c:1366–1379`). | Keep: “Next, we kill the guardian itself.” |
| 5 · 49 | **FIX both sentences as a sequence.** The project’s own supervisor receives QNX’s process-death notification. The source restores saved state and reconciles it after verifying and scanning the ledger. Prior target C evidence shows 31 ms, so avoid “a few milliseconds” for the recording take (`tt_super.c:751–763`, `locd.c:1813–1841`, target C freeze `run_c1.log:224–237`, `SHOTLIST.md:31`). | Telltale’s supervisor gets a QNX death notification and restarts the guardian. It reloads the saved mode, checks the signed log, and comes back in Unfollow. |
| 6 · 54–55 | **FIX.** Specify the request for Sharing instead of claiming tracking itself is toggled. The shot tries confirmation under the dashboard’s identity, UID 200, then confirms under UID 205 from the console. Neither the claim nor the footage establishes who the human operator is (`locd.c:1156–1165`, `SHOTLIST.md:32–34`). | Sharing is held. The dashboard identity is refused. The in-car console confirms. |
| 7 · 60 | **FIX the scope of logging.** “Every decision” is too broad. Eligible disclosures may share a signed lease, refusals can be summarized, and SOS can release when receipt storage is unavailable. Signed mode changes and live verification are supported (`locd.c:264–285,1044–1052,1088–1099`, `README.md:17`, `SHOTLIST.md:35`). | Telltale signs disclosure records and mode changes. Here, the live chain verifies. |
| 7 · 61 | **PASS both sentences.** The tamper test changes one byte in a temporary copy, reports the bad entry, and opens the live source read-only (`ledger.c:389–393,457–479`, `SHOTLIST.md:36`). | Keep: “Now we edit one byte in a copy of the log, and the verifier points to the exact entry. The live log is untouched.” |
| 8 · 66 | **FIX both sentences.** The live test submits a canned candidate, and the QNX referee rejects it. The shot does not establish that a provider supplied that answer (`telltale/web/src/App.tsx:783–794`, `SHOTLIST.md:37`). | QNX rejects this canned answer live. |
| 8 · 67 | **PASS · APPROVED · verbatim.** Matches the shot list and `docs/video/SCRIPT.md:116`. The referee resolves typed placeholders and validates vocabulary and grammar in `detect.c`. | QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown. |
| 9 · 74 | **PASS.** The proof-card and MIT close match `SHOTLIST.md:38`, `README.md:175–177` and root `LICENSE:1`. Fit “Open source, MIT licensed” over the end card and verify the public source link before export. | Keep: “Telltale: location privacy you can check, built on QNX. Open source, MIT licensed.” |

## Timing after edits

Counts exclude stage directions. “Spoken units” count individually read initials separately and count “8.0” as “eight point oh”. Hyphenated words count as one. Times at 2.3 units/sec are estimates for the edited audio. Trim the recording handles at the start and end before placing it under the picture. Keep Beat 8’s approved sentence at a natural pace, and check Beat 9 against the four-second Screen and four-second end-card split.

| Beat | Max | Printed words, current → edited | Edited spoken units | Estimated edited read |
| --- | ---: | ---: | ---: | ---: |
| 1 | 20 s | 47 → 35 | 41 | 17.8 s |
| 2 | 20 s | 45 → 33 | 36 | 15.7 s |
| 3 | 25 s | 45 → 35 | 35 | 15.2 s |
| 4 | 25 s | 43 → 39 | 43 | 18.7 s |
| 5 | 20 s | 36 → 31 | 33 | 14.3 s |
| 6 | 14 s | 27 → 12 | 12 | 5.2 s |
| 7 | 20 s | 39 → 36 | 36 | 15.7 s |
| 8 | 18 s | 40 → 25 | 32 | 13.9 s |
| 9 | 8 s | 13 → 13 | 17 | 7.4 s |

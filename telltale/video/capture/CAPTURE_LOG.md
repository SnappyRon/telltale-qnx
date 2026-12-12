# Capture log: raw clips, live from target C

All clips were recorded live from **target C** (ssh 2224, http 9092), with the chip reading
`LIVE · QNX · web 95ad633` in every beat. Target A, target B and the :8080 mock were not used.

The script is `capture.ts` in this folder: Playwright, local headless Chrome at 1920×1080, with the cursor
drawn by `page.screencast.showActions`. Each beat gets one `page.screencast` clip on the same page, so
dashboard state carries over from beat to beat. The whole take is also recorded as a continuous backup.
Console commands run through `tools/qemu/ssh.sh` with `target-c.env`, and the script asserts port 2224.

```
node --no-warnings telltale/video/capture/capture.ts take1
# stop: the Captain makes the one real Gemini call against C; the script makes no provider call
CAPTURE_SHA=95ad633 node --no-warnings telltale/video/capture/capture.ts take2
```

Set `CAPTURE_SHA` to the build that is deployed on C. For Take 2 it had to be set by hand: docs-only
commits (04e9a77, b53dc2d) had moved HEAD after the deploy, and
`git diff 95ad633 HEAD -- telltale/web telltale/qnx tools` is empty.

The clips are not committed. They are in `~/Desktop/telltale-capture/`:

| File | Contents |
|---|---|
| `beat-*.webm` | One clip per beat |
| `take1-full.webm`, `take2-full.webm` | Each take as one continuous recording |
| `beat-1.console.txt`, `beat-6b.console.txt`, `beat-6c.console.txt` | Real console output with UTC times and offsets into the clip |
| `capture-log-take{1,2}.jsonl` | Per-beat marks and end checks |
| `net-take{1,2}.log` | The dashboard's own POSTs, with Origin, Content-Type and X-Telltale-Driver headers |
| `deploy-c.log`, `c-left-clean.log` | Deploy and clean-up logs |

All clips are 1920×1080 at 25 fps (ffprobe). Each clip runs about 1 s longer than its scheduled
length, which is the screencast start and stop time. In the beat tables below:

- **Offset** is the time from the start of that clip.
- **"seen [...]"** means the script found that text in the page at that moment.
- `check end` runs at the last scheduled second of the clip.

## Take 1: 2026-12-11 (UTC), build 95ad633

Prep was not recorded:

| UTC | Step | Result |
|---|---|---|
| 19:45:49 | Dashboard **Sharing** click, then `ttctl confirm` | `in-car confirm: switch to sharing (request seq=10, 14565 ms left)` / `committed: mode=sharing` |
| 19:45:54 | `ttctl seed-week` | Exit 0. The rule-based sentence appeared on screen within 5 s. |

| Clip | Start UTC | Length | Offset | What happens / what is on screen |
|---|---|---|---|---|
| beat-1.webm | 19:45:55.474 | 24.4 s | +2.00 | Console: `pidin arguments` (exit 0) |
| | | | +8.00 | Console: `ls -l /dev/location* /dev/obd /dev/ble /dev/detect*` (exit 0). Output is in `beat-1.console.txt`. |
| | | | +24.0 | Seen: "LIVE · QNX · web 95ad633", "Location goes to 2 places", "2 off-car", "Exact location", "Speed only", "Ready" |
| beat-2a.webm | 19:46:19.631 | 13.2 s | +2.04 | Hover on the tracker alert |
| | | | +12.0 | Seen: "Telltale recorded", "signed receipts for the cloud service", "Bluetooth tag follows your car", "Port device asks for location", "Block the port device" |
| beat-2b.webm | 19:46:31.901 | 15.8 s | +1.53 | Key X: switch to X-ray |
| | | | +4.04 | Click **Block uid 271** |
| | | | +4.14 | BLOCKED shown |
| | | | +14.0 | Seen: "Location flows through /dev/location, gated by each caller's uid.", "BLOCKED", "uid 271" |
| beat-3a.webm | 19:46:46.260 | 15.3 s | +1.51 | Key X: switch to Screen |
| | | | +3.52 | Click **Unfollow** |
| | | | +3.62 | Headline shown |
| | | | +14.0 | Seen: "Cut off from the carmaker app", "locations sent to the carmaker cloud", "Signed log verified" |
| beat-3b.webm | 19:47:00.478 | 19.1 s | +1.51 | Key X: switch to X-ray |
| | | | +3.00 | Seen: "FD REVOKED · EACCES" |
| | | | +6.04 | Click **Retry cloud** |
| | | | +6.95 | Headline shown |
| | | | +18.0 | Seen: "The carmaker app keeps retrying. Every read is refused.", "RETRYING" |
| beat-4a.webm | 19:47:18.651 | 20.0 s | +2.02 | Click **Crash pulse** |
| | | | +2.13 | Headline shown |
| | | | +19.0 | Seen: "Crash: SOS has your exact location. The cloud is still cut off.", "MSGREPLY · EXACT", "(emulated)", "CLOUD STILL CUT OFF". `sos_released` is true. |
| beat-4b.webm | 19:47:37.831 | 13.2 s | +1.51 | Key X: switch to Screen |
| | | | +12.0 | Seen: "SOS has your exact location", "Released by the crash signal to Emergency SOS (simulated).", "GPS FIX SENT", "CARMAKER APP STILL CUT OFF" |
| beat-5.webm | 19:47:50.010 | 24.9 s | +1.51 | Key X: switch to X-ray |
| | | | +4.01 | Click **Kill guardian** |
| | | | +4.11 | Headline shown |
| | | | +24.0 | Seen: "The guardian was killed and came back with Unfollow still on.", "RESTARTED · UNFOLLOW", "Respawned", "Mode reloaded", "Serving" |
| take1-full.webm | 19:45:48 | 147.9 s | | All of the above, continuous |

A frame from beat-5 shows:

- the cursor on Kill guardian;
- locd pid 5640209 → 6000657;
- crash timings of 313 µs and 732 µs (emulated).

The dashboard made 6 POSTs (`net-take1.log`), all with `Origin: http://localhost:9092` and `X-Telltale-Driver: 1`.

Take 2 prep ran over ssh at 19:48:14, with every command exiting 0:

1. `ttctl as 200 /data/telltale/ttctl reset`
2. `ttctl confirm`, which returned `request seq=136 … committed: mode=sharing`
3. `ttctl mode unfollow`

The result was mode Unfollow, `sos_released:false`, nothing pending. The capture then stopped. The Captain made
the one real Gemini call against C (model gemini-3.5-flash-lite) and the QNX referee accepted it as I1.

## Take 2: 2026-12-12 (UTC), build 95ad633

At Take 2 start (02:26:59), I1 was in `/api/insights` with `source:"ai"`, but its `stale` flag was **true**.
See DIFF 1.

| Clip | Start UTC | Length | Offset | What happens / what is on screen |
|---|---|---|---|---|
| beat-6.webm (6a–6c) | 02:27:00.302 | 21.6 s | +1.54 | **6a**: click **Sharing** |
| | | | +1.65 | Seen: "Still cut off while waiting", "Resume sharing requested", "WAITING FOR IN-CAR CONFIRMATION", "expires by itself after 15 s" |
| | | | +4.50 | **6b**: console `ttctl as 200 /data/telltale/ttctl confirm`, exit 3: `Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.` |
| | | | +5.36 | Key X: switch to X-ray |
| | | | +5.37 | Seen: "Resume sharing is held at the gate until the car confirms.", "NEEDS UID 205", "CONFIRM-REFUSED" |
| | | | +10.00 | **6c**: console `ttctl confirm`, exit 0: `in-car confirm: switch to sharing (request seq=933, 6299 ms left)` / `committed: mode=sharing` |
| | | | +10.36 | Notice "Confirmed by the in-car control. Sharing resumed." shown (frame at +11.5 s) |
| | | | +20.0 | Seen: "CONFIRMED · UID 205". The notice line is no longer shown (DIFF 2). |
| beat-7a.webm | 02:27:20.823 | 13.8 s | +1.53 | Click **Unfollow** (X-ray mode bar) |
| | | | +4.01 | Click **Verify Chain** |
| | | | +12.0 | Seen: "PROOF ANCHOR", "Chain verified", "intact" |
| beat-7b.webm | 02:27:33.085 | 15.1 s | +1.54 | Click **Tamper test (copy)**, with no re-verify (per PREFLIGHT) |
| | | | +14.0 | Seen: "Tamper test: an edited copy of the log is caught at entry", "EDITED · MAC MISMATCH", "Copy: edit caught at", "Live chain:". The frame shows entry #937. |
| beat-8.webm | 02:27:47.422 | 23.9 s | +0.00 | Seen: "1 AI ·" (I1, the Captain's accepted Gemini insight) |
| | | | +2.04 | Click **Try a bad AI answer** |
| | | | +2.14 | Headline shown |
| | | | +22.0 | Seen: "An AI answer was rejected before it reached the driver.", "REJECTED · NEVER SHOWN", "POST /api/insights → 422". The frame at +10 s shows both cards (described below). |
| beat-9.webm | 02:28:09.796 | 9.8 s | +1.51 | Key X: switch to Screen |
| | | | +9.0 | Seen: "LIVE · QNX · web 95ad633", "Cut off from the carmaker app", "PROOF IT IS OFF", "Counts, receipts and timings come from QNX" |
| take2-full.webm | 02:26:59 | 79.9 s | | All of the above, continuous |

The beat-8 frame at +10 s shows two cards side by side:

- **AI I1, expanded.** It shows the full accepted wording: "Telltale recorded 84 signed receipts for the
  cloud on 7 nights (receipts #16 to #117). An unknown tag was seen on 614 trips across 4 days. An unknown
  device made 2421 location requests."
- **REJECTED · NEVER SHOWN.** It shows "Your car was checked 52 times overnight, on four nights." struck
  through, with 4 reasons.

`beat-6b.console.txt` also contains locd's slog2 lines for request #933, with QNX timestamps:

```
Dec 12 02:27:00.924  locd.6000657  [Telltale] Turn tracking back on (sharing)? Request #933. Confirm from the in-car control: ttctl confirm (expires in 15 s)
Dec 12 02:27:09.624  locd.6000657  [Telltale] Request #933 (switch to sharing) confirmed by the in-car control (uid 205)
```

The QNX timestamp is 02:27:09.624, about 0.7 s before the capture host logged its `ttctl confirm` at
02:27:10.303. The two clocks are not synchronised.

The dashboard made 4 POSTs (`net-take2.log`): `unfollow_off`, which returned `{"ok":true,"pending":true}`;
`unfollow_on`; `tamper_demo`, which returned `verify ok:false, bad_entry 937`; and `/api/insights`, which
returned 422. All 4 carried `Origin: http://localhost:9092` and `X-Telltale-Driver: 1`.

## DIFFs

1. **I1 is shown as stale in beats 6–8.** I1 cites F1+F2+F3. F2 (BLE trips) and F3 (OBD requests) are live
   simulator counters that keep counting. By 02:26:14, 22 s after I1 was accepted, they had already moved
   from 614 to 615 and from 2421 to 2423, so `fact_sig` (detect.c) marks the insight stale. By design, the
   dashboard then shows the provenance line as "I1 · F1+F2+F3 · #16–#117 · head 931 · synthetic · **stale**".
   The AI card is still listed and counted ("1 AI · 3 rules", "4 shown"), and in beat 8 its wording is in
   full view. The wording says 614 and 2421, while the live counts on screen are 617 and 2433. An AI
   insight that cites F1 alone would stay current, because F1 is fixed by the seeded ledger. This capture
   did not change product code and made no further AI call.
2. **The 6c notice is transient.** "Confirmed by the in-car control. Sharing resumed." appeared at +10.36 s
   and had gone by the end check at +20 s, where the sub-line was back to "locd inspects
   ConnectClientInfo…". The receipt card "✓ CONFIRMED · UID 205 · #935" and "CONFIRMED · UID 205" stay
   on screen. The editor should hold on about +10.4–+16 s of beat-6.
3. **Run aborted before any action (`aborted-1/`).** The first take1 run used `showActions` with a 10-minute
   duration. Playwright waits for the decoration on every action, so the first Sharing click timed out after
   30 s. No POST was sent, and the mode stayed Unfollow with nothing pending. The duration was set to
   500 ms, and every recorded action then took about 0.9 s.

## Beat 8 retake: `beat-8-r2.webm` (2026-12-12, build 95ad633)

The retake was needed because I1 showed "· stale" in Take 2's beat 8 (DIFF 1). `beat-8.webm` is kept.

**Prep** (`deploy-c-r2.log`), with C's lock held from 02:32:15 to 02:34:08Z:

| Step | Result |
|---|---|
| Build from a detached worktree of 95ad633 | 0 diagnostics, exit 0 |
| `deploy.sh --stop`, then archive | Moved to `/data/telltale/archive-video-r2-pre-1797042765` |
| `TT_RELEASE=1 deploy.sh` | Exit 0. The chip reads `dashboard build 95ad633`. |
| `ttctl seed-week`, first try | `Resource temporarily unavailable`, exit 2. locd returns EAGAIN until it has a valid GNSS fix, which it did not have just after the start. |
| `ttctl seed-week`, retry | Exit 0 |
| Check state | Insights R1, R2, R3 (rules only). Mode Unfollow, nothing pending, `sos_released:false`. |

The lock was released before the capture. During the capture the target received only the page's own reads
and one POST.

**Run** (`CAPTURE_ONLY=8 CAPTURE_SHA=95ad633 … capture.ts take2`, log `capture-log-beat8-r2.jsonl`):

| UTC | Step |
|---|---|
| 02:35:13.666 | X-ray open, READY-AI written |
| 02:35:15.284 | GO-AI seen, after the Captain's real Gemini call. This script made no provider call. |

The clip started at 02:35:15.286 and is 21.4 s long, 1920×1080 at 25 fps.

| Offset | What happens / what is on screen |
|---|---|
| +0.32 | Seen: "1 AI ·", in the pipeline row "✓ 4 shown ✕ 0 rejected · 1 AI · 3 rules". While a row is open the pipeline row is hidden; it returns with the rejection. |
| +0.46 | I1's row is on screen: "I1 · F1+F2+F3 · #6–#107 · head 112 · synthetic", not stale |
| +1.54 | Click on I1, which opens the full wording: "Telltale recorded 84 signed receipts for the cloud on 7 nights between midnight and 5 am (receipts #6 to #107). An unknown tag was seen on 12 trips across 4 days. An unknown device made 15 location requests." |
| +4.54 | Click **Try a bad AI answer**. `POST /api/insights` returned 422 (`net-beat8-r2.log`). |
| +4.64 | "An AI answer was rejected before it reached the driver." and "REJECTED · NEVER SHOWN" appear next to I1's open wording |
| +5.24 | The API reports I1 `stale:true` (02:35:20.522) |
| **+5.65** | The screen shows "I1 · … · synthetic · **stale**" (02:35:20.932). It stays stale until the end of the clip. |
| +20.0 | Seen: "An AI answer was rejected before it reached the driver.", "REJECTED · NEVER SHOWN", "POST /api/insights → 422" |

**Editor:** cut beat-8-r2 before **+5.6 s**. These are the usable stretches:

| Stretch | What is on screen |
|---|---|
| +1.6 to +5.6 s (about 4 s) | I1's full wording, with no stale tag |
| +4.7 to +5.6 s (about 1 s) | I1's full wording and the rejection card side by side, with no stale tag |

The live F2/F3 counts in the left rail move during the clip. F3 reads 15 req at +3 s, which matches the
wording, and 16 req at +5.2 s. The cause is the same as in DIFF 1: I1 cites F2 and F3, which are live
simulator counters.

## C left clean (`c-left-clean.log`)

| UTC | Step | Result |
|---|---|---|
| 02:28:55 | `deploy.sh --stop` | Stopped |
| | Archive runtime files on the target | Moved to `/data/telltale/archive-video-clean-1797042535`: detect.log, events*.jsonl, ledger.*, obd_blocked, runtime, state, super.* (nothing deleted) |
| | `TT_RELEASE=1 deploy.sh` | Redeployed from the worktree at b53dc2d, whose product sources are identical to 95ad633. The chip now reads `web b53dc2d`. |
| | Check state | `/dev/location-ctl`: `mode=unfollow sos_released=0`. `/api/state`: `"source":"qnx","mode":"unfollow","sos_released":false`. Insights: R2 and R3 (rules) only. |
| 02:29:10 | Release C's lock | Moved to `~/qnx-targets/lock-archive/qemu-aarch64le-c-LOCK-video-*` |

## r2 full re-record: build af142f8 (2026-12-12 UTC)

Both takes were re-recorded on af142f8, which merges tt/copy2 and adds the new 6a sub-line: "Turning tracking
back on waits for confirmation on the in-car control. This screen can only send the request." Every clip shows
`LIVE · QNX · web af142f8`. The clips are in `~/Desktop/telltale-capture/r2/` under the same names; the r1
clips are kept one folder up. All clips are 1920×1080 at 25 fps (ffprobe).

**Deploy** (`r2/deploy-c.log`), with C's lock held from 03:54:02 to 03:54:23Z:

| Step | Result |
|---|---|
| Clean detached worktree of af142f8 | `git status` showed 0 changes before and after the build |
| `make clean && make` | 0 diagnostics, exit 0 |
| `deploy.sh --stop`, then archive | Moved to `/data/telltale/archive-video-r2-1797047654` (nothing deleted) |
| `TT_RELEASE=1 deploy.sh` | Exit 0 |
| Check state | `dashboard build af142f8` (no `-dirty`). Mode Unfollow, nothing pending, `sos_released:false`. Insights R2, R3. |

The lock was released before capturing. Changes to `capture.ts` for r2:

- The guard accepts a free lock and refuses only one held by someone else.
- `seed-week` retries on EAGAIN.
- 6a checks the new sub-line.
- The transient 6c notice is checked right after it appears instead of at the end of the clip.
- Beat 8 uses the new order.

Commands:

```
CAPTURE_OUT=~/Desktop/telltale-capture/r2 CAPTURE_SHA=af142f8 node --no-warnings telltale/video/capture/capture.ts take1
CAPTURE_OUT=~/Desktop/telltale-capture/r2 CAPTURE_SHA=af142f8 node --no-warnings telltale/video/capture/capture.ts take2
```

### r2 Take 1 (`r2/capture-log-take1.jsonl`)

Prep:

| UTC | Step | Result |
|---|---|---|
| 03:54:26 | Sharing, then `ttctl confirm` | `request seq=3, 14551 ms left` / `committed: mode=sharing` |
| 03:54:32 | `seed-week` | Exit 0 on the first try. The sentence was on screen. |

| Clip | Start UTC | Length | Offsets |
|---|---|---|---|
| beat-1 | 03:54:32.614 | 24.6 s | `pidin arguments` at +2.00 (exit 0); `ls -l /dev/location* …` at +8.00 (exit 0). Output is in `beat-1.console.txt`. End check: chip, "Location goes to 2 places", "2 off-car", "Exact location", "Speed only", "Ready". |
| beat-2a | 03:54:56.795 | 13.7 s | Hover the tracker alert at +2.03. End check: all 5 strings. |
| beat-2b | 03:55:09.111 | 15.0 s | X at +1.53; Block uid 271 at +4.03; BLOCKED at +4.13. End check: the uid-gated headline. |
| beat-3a | 03:55:23.252 | 15.3 s | X at +1.51; Unfollow at +3.52; headline at +3.62 |
| beat-3b | 03:55:37.479 | 19.0 s | X at +1.52; FD REVOKED at +3.00; Retry cloud at +6.02; headline at +6.94 |
| beat-4a | 03:55:55.656 | 20.2 s | Crash pulse at +2.02; headline at +2.13. `sos_released` is true. |
| beat-4b | 03:56:14.842 | 13.2 s | X at +1.51. End check: all 4 strings. |
| beat-5 | 03:56:27.016 | 25.2 s | X at +1.51; Kill guardian at +4.03; headline at +4.13 |
| take1-full | 03:54:25 | 147.8 s | Continuous |

The dashboard made 6 POSTs, all with `Origin: http://localhost:9092` and `X-Telltale-Driver: 1`.

Take 2 prep at 03:56:51, every command exiting 0: reset as uid 200, then `confirm` (seq=131, `committed:
mode=sharing`), then `mode unfollow`. The result was mode Unfollow, nothing pending, `sos_released:false`, no AI
insight.

### r2 Take 2 (`r2/capture-log-take2.jsonl`)

| Clip | Start UTC | Length | Offsets |
|---|---|---|---|
| beat-6 | 03:56:56.740 | 21.6 s | See below |
| beat-7a | 03:57:17.325 | 13.6 s | Unfollow at +1.52; Verify Chain at +4.02. End check: "PROOF ANCHOR", "Chain verified", "intact". |
| beat-7b | 03:57:29.587 | 15.9 s | Tamper test (copy) at +1.52. End check: "EDITED · MAC MISMATCH", "Copy: edit caught at", "Live chain:". The frame shows #141. |
| beat-8 | 03:57:43.983 | 18.0 s | See below |
| beat-9 | 03:58:01.371 | 9.5 s | X at +1.51. End check: chip af142f8, "Cut off from the carmaker app", "PROOF IT IS OFF", "Counts, receipts and timings come from QNX". |
| take2-full | 03:56:56 | 74.7 s | Continuous |

**beat-6:**

| Offset | Step |
|---|---|
| +1.53 | Click **Sharing** (6a) |
| +1.63 | Seen: "Still cut off while waiting", "Resume sharing requested", "WAITING FOR IN-CAR CONFIRMATION", "expires by itself after 15 s", and the new line "Turning tracking back on waits for confirmation on the in-car control. This screen can only send the request." |
| +4.50 | `ttctl as 200 … confirm`, exit 3 (6b) |
| +5.32 | X |
| +5.33 | Seen: "Resume sharing is held at the gate until the car confirms.", "NEEDS UID 205", "CONFIRM-REFUSED" |
| +10.00 | `ttctl confirm`, exit 0: `request seq=137, 6291 ms left` / `committed: mode=sharing` (6c) |
| +10.26 | Seen: "Confirmed by the in-car control. Sharing resumed." |
| +20.0 | Seen: "CONFIRMED · UID 205" |

`beat-6b.console.txt` contains locd's slog2 lines for request #137 (QNX time 03:56:57.350 and 03:57:06.056).

The dashboard made 4 POSTs (`net-take2.log`): `unfollow_off`, which returned pending; `unfollow_on`; `tamper_demo`;
and `/api/insights`, which returned 422.

### r2 beat 8, new order: rejection first, then the real AI insight arrives live

The marks and the 200 ms monitor timeline are in `capture-log-take2.jsonl`.

| Offset | UTC | Event |
|---|---|---|
| +0.00 | 03:57:43.983 | Seen: "0 AI ·" and the RULES rows (R1–R3); no AI insight |
| +2.53 | | Click **Try a bad AI answer** |
| +2.63 | | Seen: "An AI answer was rejected before it reached the driver.", "REJECTED · NEVER SHOWN", "POST /api/insights → 422" |
| +2.70 | 03:57:46.682 | The rejection card is on screen. It stayed until the end of the clip. |
| +7.00 | 03:57:50.985 | READY-AI written; recording continues |
| +8.82 | | GO-AI seen (the Captain's real Gemini call; this script made no provider call) |
| +8.91 | 03:57:52.898 | API: I1 `source:ai stale:false` |
| **+9.11** | 03:57:53.104 | **I1 first shown on screen**, already expanded (the AI row opens by itself while the rejection card is fresh): "I1 · F1+F2+F3 · #8–#109 · head 146 · synthetic", next to the rejection |
| +9.41 | | Seen: "1 AI ·", "REJECTED · NEVER SHOWN", and I1's wording: "Telltale recorded 84 signed receipts for the cloud on 7 nights between midnight and 5 am. An unknown tag was seen on 13 trips across 4 days. An unknown device made 22 location requests." |
| +15.94 | 03:57:59.925 | API: I1 `stale:true` |
| **+16.36** | 03:58:00.338 | **The screen shows "· stale"** |
| +17.11 | | 8 s after I1 appeared. Seen: "REJECTED · NEVER SHOWN" and I1's wording. |
| +17.19 | | Clip ends (18.0 s file) |

**Editor:** I1 and the rejection are side by side with no stale tag from **+9.1 to +16.3 s**, about 7.2 s.
Cut before +16.3 s. The frame at +12 s shows I1 open beside the 4-reason rejection card, the chip reading
`web af142f8`, and F2 = 13 trips and F3 = 22 req, which match I1's wording.

### r2 DIFFs

1. **I1 still goes stale, but now after the usable window.** The insight cites F2 and F3, which are live
   simulator counters (as in r1 DIFF 1). It went stale 7.2 s after it appeared, which is inside the "8 s after
   I1" hold, so the last ~0.8 s of the clip shows "· stale".
2. **I1's wording has no receipt range.** This AI answer does not include "(receipts #8 to #109)" in its
   wording. The range is still on its provenance line ("#8–#109"). This is the model's wording, which the
   referee accepted.
3. **One false alarm in my own wait loop, no effect on the capture.** My shell wait loop stopped early on
   "CONFIRM-REFUSED", because it matched "REFUSE". The capture process was not affected.

After the run C is left in Unfollow, `sos_released:false`, with I1 (stale), R1–R3 and one rejection. The lock
is free. The temporary worktree `QNX-hackathon-worktrees/video-af142f8` is still in place.

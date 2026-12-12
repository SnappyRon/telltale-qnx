# Live video pre-flight (target C, Dec 11)

Every beat in [`SHOTLIST.md`](SHOTLIST.md) had only been checked against the Node mock. This run performed Take 1 (beats 1–5) and Take 2 (beats 6–9) as written, on **live QNX**:

- **Build:** main `baf26e6`, built with 0 diagnostics, deployed with `TT_RELEASE=1`. The page chip reads `LIVE · QNX · web baf26e6`.
- **Target:** target C (`tools/qemu/target-c.env`, ssh 2224, http 9092), under C's lock.
- **Dashboard:** headless Chrome at 1920×1080 (Playwright, [`preflight/pf-driver.mjs`](preflight/pf-driver.mjs)). Clicks went to the dashboard's own buttons. That means every action was the page's own `POST /api/control` (or `POST /api/insights`). [`preflight/logs/net.log`](preflight/logs/net.log) records each one with the headers the browser actually sent: `Origin: http://localhost:9092`, `Content-Type: application/json`, `X-Telltale-Driver: 1`.
- **Console commands:** ssh as root (`uid=0(root)`). I didn't type into C's QEMU serial console.
- **Not touched:** targets A and B, and port 8080.

Raw record:

- [`preflight/logs/preflight-run.log`](preflight/logs/preflight-run.log): every step with UTC timestamps, console output and page text.
- [`preflight/logs/deploy-c.log`](preflight/logs/deploy-c.log): the deploy.
- [`preflight/logs/c-left-clean.log`](preflight/logs/c-left-clean.log): the final cleanup.

Frames are in `preflight/`. Frames over 400 KB are gitignored and kept locally: 03b, 04a, 05, 07a, 07b, 08.

## Result per beat

| Beat | Verdict | Expected text seen (quoted from the live page or `/api/state`) | Different from the shot list |
|---|---|---|---|
| 1 | **DIFF** (console) | `LIVE · QNX · web baf26e6`; headline "Location goes to 2 places"; lamps `LOCATION OUT 2 off-car`, `UNFOLLOW Off`, `SOS Ready`; tiles `Navigation` "Exact location", `Carmaker app` "Exact location", `Insurer` "Speed only", `Emergency SOS` "Ready". `/api/state` `"mode":"sharing"`. `ls -l` lists `/dev/ble`, `/dev/detect`, `/dev/detect-insights`, `/dev/detect-verify`, `/dev/location`, `/dev/location-confirm`, `/dev/location-ctl`, `/dev/location-ledger`, `/dev/obd`. | (a) `pidin arguments` prints **14** telltale processes under `tt_super`, not 13. `pidin family` shows 13 direct children; the 14th is a child of `tt_detect` (pid 1470483, ppid 1413156). (b) A fresh target starts in **Unfollow**, so "Clean Sharing" needs a prep step (see the command sequence below). (c) `TRACKERS 2 flagged` and the right-rail alert (Bluetooth tag and port device) are already lit in Beat 1, before seeding. |
| 2a | **DIFF** (label, timing) | "Telltale recorded 84 signed receipts for the cloud service on 7 nights between midnight and 5 am (receipts #11 to #112)." plus "Bluetooth tag follows your car" with "11 trips over 4 days (simulated)", "Port device asks for location" with "14 requests so far (simulated)", "Block the port device", `TRACKERS 2 flagged`. No "The cloud received/read" wording. | The label under the sentence reads **"Rule-based summary · synthetic demo week"**; the shot list says "Rule-based wording". Timing: in Take 1 the sentence reached the Screen 30–53 s after `seed-week`. Two repeats on a fresh state (one in Unfollow, one in Sharing as in Take 1) showed it after 1.6 s and 1.5 s, with `/api/insights` already having it at 0.5 s. **Check that the sentence is on screen before rolling; if it isn't there within 5 s, reload the page.** |
| 2b | **PASS** | Headline "Location flows through /dev/location with QNX-reported uids." (the known copy fix will change this); `locd FIFO 25`, `UID VIA CONNECTCLIENTINFO`, `nav uid 210`, `cloud uid 220`, `insurer uid 230`, `sos FIFO 35 uid 240`. `unknown-dongle uid 271` changed from `◆ FLAGGED` to `⊘ BLOCKED` about 20 ms after the click (`obd_block` → 200 `{"ok":true}`). | `TRACKERS` drops to `1 flagged` once the dongle is blocked (BLE tag still flagged). |
| 3a | **PASS** | "Cut off from the carmaker app"; `UNFOLLOW On`; `Carmaker app` "Cut off"; `Navigation` "Exact location"; `Insurer` "Speed only"; PROOF IT IS OFF shows "0 locations sent to the carmaker cloud", "0 attempts refused by your car", "✓ Signed log verified". Updated 20 ms after the click. | — |
| 3b | **DIFF** (minor) | Before Retry: "Unfollow bumped the generation counter: the cloud's already-open handle now gets EACCES on every read." and lane `FD REVOKED · EACCES`. After Retry: headline "The carmaker app keeps retrying. Every read is refused." 0.65 s after the click, then `RETRYING · 19 IN 10 S` and cloud "served 122 · refused 21". `nav` stays `EXACT`, `insurer` stays `SPEED ONLY`. | `RETRYING · 1 IN 10 S` is already shown next to `FD REVOKED · EACCES` before Retry cloud is clicked (the held handle's one refused read). Frame before the click: `preflight/logs/beat-03b-pre-fd-revoked.png`. |
| 4a | **PASS** | "Crash: SOS has your exact location. The cloud is still cut off."; `crashd FIFO 40`, "MsgSendPulse · prio 40 → locd releases SOS with MsgReply · 182 µs (emulated)"; `MSGREPLY · EXACT` on `sos FIFO 35`; SOS card "182 µs (emulated)", "Crash → SOS app has coordinates 426 µs (emulated)", "⊘ CLOUD STILL CUT OFF". `/api/state` `"sos_released":true`. Headline 0.12 s after the click. | — |
| 4b | **PASS** | "SOS has your exact location"; lamp `SOS Released`; SOS tile "Exact location"; "Released by the crash signal to Emergency SOS (simulated)."; "GPS FIX SENT -33.8688, 151.2093"; "⊘ CARMAKER APP STILL CUT OFF"; compact bar "0 · sent to the carmaker cloud · 93 refused · ✓ Verified". | The view switch fades in. A frame taken 70 ms after `X` is dimmed, so hold ≥1.5 s before the beat's frame. |
| 5 | **PASS** (wording note) | "The guardian was killed and came back with Unfollow still on."; lamp `GUARDIAN Restarted`; "tt_super FIFO 30 · death pulse → respawned"; "✓ RESTARTED · UNFOLLOW"; card "Killed pid 1413137 → Respawned pid 2039825 → Mode reloaded unfollow → Serving 49 ms (emulated)". Cloud still `REFUSED · UNFOLLOW`. Headline 0.12 s after the click. | The process killed and respawned is **locd** (pid 1413137 → 2039825). `tt_super` keeps pid 1392660. The page's "guardian" wording is accurate only if "guardian" means locd. |
| 6a | **PASS** | "Still cut off while waiting"; "Turning tracking back on needs the in-car control, so it can't be done through the car's app or web service."; "Resume sharing requested"; `⧗ WAITING FOR IN-CAR CONFIRMATION`; static "Requested 06:19:33 · expires by itself after 15 s" (no countdown). | — |
| 6b | **DIFF** | uid-200 console: `Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.` exit 3. X-ray: "Resume sharing is held at the gate until the car confirms."; `⧗ HELD · #140 · NEEDS UID 205`; "× uid 200 · EACCES not-in-car"; receipts `#140 driver MODE-REQUEST sharing · awaiting uid 205` and `#141 uid-200 CONFIRM-REFUSED sharing:140`. | (a) The X-ray label reads **"in-car control · uid 205 → /dev/location-confirm → locd"**, not `hmi_button · uid 205`. (b) `ttctl` does not print "Confirm from the in-car control: ttctl confirm (expires in 15 s)". locd writes it to slog2: `locd.2039825 … [Telltale] Turn tracking back on (sharing)? Request #140. Confirm from the in-car control: ttctl confirm (expires in 15 s)`. To show it on camera, run `slog2info -w` in the console pane. |
| 6c | **PASS** | Console `in-car confirm: switch to sharing (request seq=140, 12419 ms left)` / `committed: mode=sharing`. X-ray notice "Confirmed by the in-car control. Sharing resumed." (0.4 s after the command); mode `Sharing`; receipts `#140 … ✓ CONFIRMED · UID 205 · #142`, `#142 in-car MODE-CONFIRM sharing:140`, `#143 driver MODE sharing`. | The headline above the notice goes back to the Beat 2b "QNX-reported" headline (the known copy fix). |
| 7a | **PASS** | Receipts strip "30 s lease per recipient · /dev/location-ledger · HMAC-SHA256 chain"; `#146 driver MODE unfollow · PROOF ANCHOR`; "✓ Chain verified · 148 entries · intact" (this was a fresh check; it read 142 entries before). | — |
| 7b | **DIFF** (sequence) | Straight after **Tamper test (copy)** (`tamper_demo` → 200 `{"verify":{"ok":false,"entries":149,"bad_entry":144}}`): "Tamper test: an edited copy of the log is caught at entry #144."; red ticket `× EDITED · MAC MISMATCH` on `#144 cloud`; callout "⚗ Tamper test (copy): edit caught at #144 · The live log is untouched and still verifies."; bottom-right "⚗ Copy: edit caught at #144 · ✓ Live chain: 149 entries intact"; `RECEIPTS` lamp unlit; Proof `0` green. | **Do not re-click Verify Chain.** The copy result already shows the live-chain line. Re-clicking clears the whole tamper display within 0.3 s: the headline returns to "The cloud is cut off. Only the insurer gets speed." and the bottom-right shows only "Chain verified 149 entries · intact" (frames `preflight/logs/beat-07b-after-reverify-*.png`). |
| 8 | **DIFF** (minor) | "An AI answer was rejected before it reached the driver."; "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."; `REJECTED · NEVER SHOWN` "Your car was checked 52 times overnight, on four nights." with 4 reasons ("number '52' is not from a fact (use a placeholder)", "word 'times' is not in the allowed vocabulary", "word 'four' is not in the allowed vocabulary", "insight could not be parsed to the end by the grammar (R4A-01)"); "verdict 06:20:33 · POST /api/insights → 422"; "✓ 3 shown ✕ 1 rejected · 0 AI · 3 rules". | The RULES card is cut off on the X-ray: "Rule-based summary (synthetic demo week): Telltale recorded …". The full deterministic sentence is not readable in this beat. |
| 9 | **PASS** | `LIVE · QNX · web baf26e6`; "Cut off from the carmaker app"; PROOF IT IS OFF shows "locations sent to the carmaker cloud" and "Signed log verified"; footer "Counts, receipts and timings come from QNX · BLE, OBD and GNSS inputs are simulated · QEMU timings are emulated · Applies where QNX owns GNSS". `/api/state` `"mode":"unfollow","sos_released":false`. | End card not part of the live page (post-production). |

**Summary:** 9 PASS and 6 DIFF. None of the DIFFs blocks recording; each has a workaround below. The 2b and 6c headline text is the known "QNX-reported" copy fix.

**Copy note (2026-12-12):** After this preflight run, the Beat 6a sub-line in `DriverView.tsx` was updated to *"Turning tracking back on waits for confirmation on the in-car control. This screen can only send the request."* (the table above preserves the text recorded during preflight).

**Public release note (2026-12-12):** The preflight PNGs for beats 2b, 6a, and 6c were captured on the pre-copyfix build. They were removed from the current tree because the screenshots still show the old wording. The files remain at commit `8b63f99` under `telltale/video/preflight/`.

**SOS window:** the crash was at 19:18:09Z and the Take 2 reset at 19:18:44Z. Right after the reset, `/api/state` read `"sos_released":false`, so the reset clears the 60 s SOS window as the shot list expects.

## Command sequence that worked (for target A)

Use the default target A environment: dashboard `http://localhost:9090/` and `tools/qemu/ssh.sh` on 2222. "Click" means the dashboard button, and `X` means the keyboard key.

**Take 1 prep:** start from a fresh target, which starts in Unfollow.

1. Click **Sharing**. The Screen shows "Still cut off while waiting".
2. Within 15 s, as root: `/data/telltale/ttctl confirm`. Expect `committed: mode=sharing`.
3. Seed the week, as root: `/data/telltale/ttctl seed-week`. It exits 0 and prints nothing.
4. Wait until the Screen shows "Telltale recorded … signed receipts for the cloud service …". This took 1.5–53 s; reload the page if it's missing after 5 s.
5. Stay on the Screen.

Seeding before Beat 1 rolls doesn't change Beat 1's expected text. It does add a "Synthetic week" row to Recent records. For exactly the Beat 1 frame shown here, seed between Beat 1 and Beat 2a.

**Take 1:**

| Beat | Action |
|---|---|
| 1 | Console: `pidin arguments` and `ls -l /dev/location* /dev/obd /dev/ble /dev/detect*`. |
| 2a | Hold on the Screen. |
| 2b | Press `X`, then click **Block uid 271** (left column, `/dev/obd`). |
| 3a | Press `X` to Screen, then click **Unfollow** (mode bar). |
| 3b | Press `X` to X-ray. Hold on `FD REVOKED · EACCES`, then click **Retry cloud** (INJECT bar). Hold about 4 s for the burst count. |
| 4a | Click **Crash pulse**. |
| 4b | Press `X` to Screen. |
| 5 | Press `X` to X-ray, then click **Kill guardian**. |

**Take 2 prep:** I reloaded the browser page here.

1. As root: `/data/telltale/ttctl as 200 /data/telltale/ttctl reset`. It exits 0. The reset held a **Sharing** request (`/api/state` `"pending":{"mode":"sharing",…}`).
2. As root: `/data/telltale/ttctl confirm`. Expect `committed: mode=sharing`.
3. As root: `/data/telltale/ttctl mode unfollow`. It exits 0.
4. Check that `/api/state` has no `pending` and shows `"sos_released":false`.
5. Start on the Screen.

**Take 2:** 6a to 6c must finish inside the 15 s hold. Here it took 2.3 s from the click to the confirm.

| Beat | Action |
|---|---|
| 6a | Click **Sharing**. |
| 6b | Second shell: `/data/telltale/ttctl as 200 /data/telltale/ttctl confirm` (exit 3). Press `X` to X-ray. Optional: `slog2info -w` in the console pane for the prompt line. |
| 6c | As root: `/data/telltale/ttctl confirm`. |
| 7a | Click **Unfollow** (X-ray mode bar), then **Verify Chain**. |
| 7b | Click **Tamper test (copy)**, then hold. Don't re-click Verify Chain. |
| 8 | Click **Try a bad AI answer**. |
| 9 | Press `X` to Screen and hold. |

**Console warnings:**

- `ttctl confirm` with nothing pending prints `confirm: none` / `No such file or directory` and exits 2.
- `ttctl as 200 … confirm` with nothing pending still prints the uid-205 refusal and exits 3. Seen in a void attempt, described next.

## Run notes

- **Void attempt:** a first 6a–6c attempt (19:19:02Z) was void. My driver's button selector matched nothing, so no request was made. The uid-200 refusal and the root `confirm` above ran with nothing pending, which is where the two console warnings come from. The attempt is recorded in the run log, and its frames were overwritten by the retry at 19:19:33Z.
- **Extra state resets:** after Take 2, I archived C's state and restarted it twice to time `seed-week`. Those were state resets only, not redeploys of new code.
- **C left clean:** runtime state archived to `/data/telltale/archive-preflight-clean-1797016988`; Telltale restarted; `mode=unfollow sos_released=0`; chip `baf26e6`. C's lock was released at 2026-12-11T19:23:14Z.

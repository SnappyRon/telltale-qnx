# Telltale — 3-Minute Demo Video Script

- **Target duration:** **2:50 (170 s)** — strictly under the 3:00 Devpost limit (`COMPLIANCE.md` C7).
- **Recording source:** Record directly from the live QNX 8.0 QEMU target. Verify the build on the recording target and capture its real source indicator. If the LIVE chip is unavailable, the accepted-AI branch is ineligible.
- **Layout (verify zero scroll and legibility at the actual 1920/1280 crop on the recording build):**
  - **Primary full-screen scenes:** Browser at `http://localhost:9090/` (`1920×1080`), toggling between **Screen** view and **QNX X-ray** view with the `X` key on the same live moment.
  - **Split-screen scenes (Scene 1 proof-of-target & Scene 6 in-car confirm):** Left `1280×1080` browser (`Screen` / `QNX X-ray`); Right `640×1080` QEMU QNX serial console (`tools/qemu/run.sh`, dark theme, ≥18 pt mono, titled `"In-car confirm control (QNX console)"`).
- **Music & assets:** None (or royalty-free with saved license). Zero third-party trademarks, car brand names, or logos. Zero PII (synthetic Sydney CBD loop coordinates only).

---

## Pre-Flight Checklist (Before Recording Each Take)

1. Boot the QNX target (`tools/qemu/run.sh`). Use `pidin arguments` to identify the 13 direct children of `tt_super` by executable and role, and list the resource-manager paths with `ls -l /dev/location* /dev/obd /dev/ble /dev/detect*`.
2. Run `/data/telltale/ttctl as 200 /data/telltale/ttctl reset`. If the reset holds Sharing, confirm the held request from the root console with `/data/telltale/ttctl confirm`.
3. Check Sharing, the expected seeded demo state and the OBD block state separately. Verify the build on the recording target and its real source indicator.
4. Prepare the UID-200 refusal command (`/data/telltale/ttctl as 200 /data/telltale/ttctl confirm`) in a second shell, and pre-type `/data/telltale/ttctl confirm` (or launch `tt_button` as UID 205) in the root console window.
5. Before recording, check each visible frame against the approved wording. Use the DQ-compliant dashboard build and omit any shot that exposes older unapproved wording or timing qualifiers. **Default to the live bad-answer rejection.** Show an accepted AI insight only after reading it back from the recording target with `source: "ai"`, capturing the LIVE chip in the same frame, and verifying Q-DQ on that target (DQ-1 ruling 8).

---

## Scene-by-Scene Script (Total: 2:50 / 170 s)

| # | Time | Dur | On Screen | QNX Feature Proved |
|---|---|---|---|---|
| 1 | 0:00–0:20 | 20 s | Split: QNX console (`pidin arguments`, `ls -l /dev/location* /dev/obd /dev/ble /dev/detect*`) + **Screen** (Sharing) | Real QNX 8.0 target; resource manager paths (`/dev/location*`, `/dev/obd`, `/dev/ble`, `/dev/detect*`) |
| 2 | 0:20–0:40 | 20 s | **Screen** (Discovery) → press `X` → **QNX X-ray** (Sharing) | Separate `tt_client` roles with kernel-verified effective UIDs 210, 220, 230 and 240. `/dev/obd` and `/dev/ble` expose simulated device state. |
| 3 | 0:40–1:05 | 25 s | **Screen** (Unfollow + Proof card) → press `X` → **QNX X-ray** (Unfollow + Noncompliant burst) | Generation revocation (`EACCES` on already-open fd); per-uid policy in `locd`; `nav` stays in-cabin |
| 4 | 1:05–1:30 | 25 s | **QNX X-ray** (Crash pulse → SOS release) → press `X` → **Screen** (Emergency SOS (simulated)) | `crashd` FIFO 40, `locd` crash thread FIFO 40, SOS client FIFO 35, guardian dispatch base FIFO 25. `MsgSendPulsePtr`, reply-blocked SOS `MsgReply`, and emulated cycle-counter timing. |
| 5 | 1:30–1:50 | 20 s | **QNX X-ray** (Kill guardian → `tt_super` respawn) | `tt_super` FIFO 30 handles process-death notifications. `locd` reloads saved mode and reconciles it with the verified ledger before serving. Use the observed emulated downtime. |
| 6 | 1:50–2:04 | 14 s | Split: **Screen** → **QNX X-ray** + QEMU console (`ttctl as 200` refused, `ttctl confirm` / `tt_button` UID 205) | Effective UID 205 confirmation gate on `/dev/location-confirm`, a 15-second expiry and signed request/confirmation records. Trusted root can launch the console control as UID 205. |
| 7 | 2:04–2:24 | 20 s | **QNX X-ray** (Receipts strip → Verify Chain → Tamper test on copy) | HMAC-SHA256 receipt chain. Copy tamper test and separate live ledger verification. |
| 8 | 2:24–2:42 | 18 s | **QNX X-ray** (AI Referee: live 422 bad-answer rejection; optional accepted AI only if ruling 8 holds) | Live bad-answer rejection. Accepted AI is optional and requires all three ruling 8 conditions. `tt_detect` checks wording as UID 290 and uses a separate ledger verifier at UID 291. |
| 9 | 2:42–2:50 | 8 s | **Screen** (Unfollow Proof card) + honest-scope close | Honest scope, simulated-input qualifier, MIT repo summary |

---

### Scene 1 — The Problem & Live QNX 8.0 Target (0:00–0:20 · 20 s)

- **On screen:** For Scene 1, show `pidin arguments` and `ls -l /dev/location* /dev/obd /dev/ble /dev/detect*` on the QNX 8.0 QEMU console, then expand the Sharing **Screen** (`1920×1080`) with the target's real source indicator visible.
- **Action:** Point to the observed Location Out, Unfollow and SOS lamp values and the Inside vs Outside tiles (`Navigation` in-cabin; `Carmaker app`, `Insurer`, `Emergency SOS (simulated)` outside).
- **Narration:**
  > "In this simulation, Telltale shows which clients receive location from our QNX guardian. Here are the separate processes and resource-manager paths on QNX 8.0 in QEMU. GNSS, Bluetooth, OBD and emergency inputs in this demo are simulated."
- **QNX feature proved:** Real QNX 8.0 aarch64le runtime in QEMU; resource manager paths attached via `resmgr_attach()`.

---

### Scene 2 — Discovery & Under-the-Hood X-ray (0:20–0:40 · 20 s)

- **On screen:** Show the three detections on **Screen** after checking the seeded synthetic-week (`ttctl seed-week`, default 7 nights, after a valid GNSS fix) and simulator state. *(Note: a pre-seeded opening may already contain Discovery, so frame Scene 1 on recipients or make the transition to Discovery an intentional cut.)* The cloud-receipt summary reads **`Telltale recorded N signed receipts for the cloud [service] on N nights (from receipt #N).`** (or `(receipts #a to #b)` for the QNX rule summary — never `"The cloud received/read …"`). Verify the live receipt tally on the target; do not cite mock counts or imply receipts prove delivery. Press **`X`** to switch to **QNX X-ray** on the same live moment (shared top bar stays aligned).
- **Action:** Highlight `locd` (dispatch base `FIFO 25`), the separate `tt_client` roles (`nav` UID 210, `cloud` UID 220, `insurer` UID 230, `sos` UID 240), `/dev/obd`, and `/dev/ble`. Click **Block uid 271** on `/dev/obd` and show its updated status.
- **Narration:**
  > "The separate demo client processes open `/dev/location`. The guardian asks QNX for each caller's effective UID. The OBD gateway uses kernel credentials too. Here we block the simulated unknown dongle, UID 271, and check its new status."
- **QNX feature proved:** Separate `tt_client` roles with kernel-verified effective UIDs 210, 220, 230 and 240 (`ConnectClientInfo` / `iofunc_client_info_ext`); `/dev/obd` and `/dev/ble` expose simulated device state.

---

### Scene 3 — Unfollow Cut-Off & Non-Compliant Retry Storm (0:40–1:05 · 25 s)

- **On screen:** Press **`X`** back to **Screen**, tap **Unfollow**. The **Carmaker app** tile flips to green **Cut off**, **Navigation** stays **Exact location**, and the green **Proof it is off** card appears (`0 locations sent to the carmaker cloud` for the visible Unfollow proof window, displayed refusal count, and `Signed log verified` once live verification succeeds). Press **`X`** to **QNX X-ray**, show the held-handle revocation (`FD REVOKED · EACCES`) **before** clicking **Retry cloud** (`cloud_noncompliant_on`), because `tt_super` restarts the cloud role for the retry storm.
- **Action:** Show `FD REVOKED · EACCES` on the already-open handle first, then trigger **Retry cloud** and show the green stop-bar, burst ticks, `RETRYING · N IN 10 S`, and the `Carmaker cloud` refusal counter climbing while `nav` continues serving exact coordinates in-cabin and `insurer` receives speed only.
- **Narration:**
  > "Tap Unfollow and the carmaker app is cut off immediately. Navigation keeps exact location inside the car, the insurer still gets speed only, and the proof card shows zero locations sent to the cloud in this Unfollow window. In X-ray, turning on Unfollow bumps a generation counter in `locd`, so the old descriptor's reads return `EACCES`. The restarted demo client keeps trying, and the guardian refuses its attempts."
- **QNX feature proved:** Generation-based file-descriptor revocation (`EACCES` on open handles) and per-uid precision enforcement in `locd`.

---

### Scene 4 — Crash Pulse and Simulated Emergency SOS (1:05–1:30 · 25 s)

- **On screen:** **QNX X-ray** → click **Crash pulse** (`crash`). The `crashd` (`FIFO 40`) lane highlights (`MsgSendPulse · prio 40`), the `sos` (`uid 240`, `FIFO 35`) lane turns red (`MSGREPLY · EXACT`), and the red **SOS** card appears with the two `ClockCycles()` timings labelled `(emulated)`. Press **`X`** to **Screen** showing `Emergency SOS (simulated)` with `GPS FIX SENT` and `CARMAKER APP STILL CUT OFF`.
- **Narration:**
  > "In this take, the SOS client at FIFO 35 is reply-blocked on the guardian's dedicated FIFO-40 crash thread. The simulated crash process sends a priority-40 `MsgSendPulsePtr` pulse. The guardian replies with the exact fix to the local simulated SOS process while the carmaker demo client remains cut off. The two timings come from `ClockCycles()` in QEMU and are labelled emulated."
- **QNX feature proved:** `crashd` FIFO 40, `locd` fixed-priority crash thread FIFO 40, SOS client FIFO 35, guardian dispatch base FIFO 25. `MsgSendPulsePtr`, reply-blocked SOS `MsgReply` on the fixed-priority `telltale_locd` channel, and emulated cycle-counter timing.

---

### Scene 5 — Microkernel Crash Isolation & Fail-Closed Restart (1:30–1:50 · 20 s)

- **On screen:** Press **`X`** to **QNX X-ray** → click **Kill guardian** (`kill_guardian`). Show the old and new guardian PIDs, restored mode, and observed emulated downtime (measuring death detection to guardian readiness) on the cyan 4-step card (`Killed pid <old>` → `Respawned pid <new>` → `Mode reloaded unfollow` → `Serving <N> ms (emulated)`), while the cloud remains refused.
- **Narration:**
  > "We send SIGKILL to the user-space guardian. The FIFO-30 supervisor receives a process-death pulse and starts a replacement. The guardian loads its saved mode and reconciles it against the verified receipt ledger before serving. In this take it returns in Unfollow."
- **QNX feature proved:** `tt_super` FIFO 30 handles process-death notifications (`procmgr_event_notify`). `locd` reloads saved mode and reconciles it with the verified ledger before serving.

---

### Scene 6 — In-Car Confirm Gate, UID 205 (1:50–2:04 · 14 s)

*(Follows `docs/architecture/CONFIRM-WORKFLOW.md` §2.3 and Auditor errata.)*

- **On screen:** Split screen: Left **Screen** (then **`X`** to **QNX X-ray**); Right QEMU QNX console (`In-car confirm control (QNX console)`).
- **Action & timing:**
  - `1:50` — Click **Sharing** and show the held request on **Screen** (`Still cut off while waiting`, static 15-second expiry note, no countdown).
  - `1:53` — Run `/data/telltale/ttctl as 200 /data/telltale/ttctl confirm` in the second shell and show its refusal (`Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.`, exit 3 / `EACCES`). Press **`X`** to show the held gate and refusal in **QNX X-ray**.
  - `1:57` — Confirm the held request using the root console's `/data/telltale/ttctl confirm` or answer `y` in `tt_button` running as UID 205.
  - `1:58` — Show the observed Sharing commit, the `Confirmed by the in-car control` notice, and the matching signed receipts (`in-car · mode-confirm` and `driver · mode · sharing`).
- **Narration:**
  > "The dashboard can request Sharing. The request expires after 15 seconds unless the in-car control confirms it. QNX supplies the caller's effective UID, and the guardian refuses the dashboard service's UID 200. The console stands in for the in-car control and runs the confirm operation as UID 205. The signed receipt records confirmation by that control."
- **QNX feature proved:** Effective UID 205 confirmation gate on `/dev/location-confirm` (checked at open and write), 15-second monotonic expiry timer pulse, and signed request/confirmation records. *(Operator note: trusted root on the target can launch the console control as UID 205. If the request expires during a take, show `Request expired. Nothing changed.`)*

---

### Scene 7 — Signed Receipts & Tamper Test on a Copy (2:04–2:24 · 20 s)

- **On screen:** **QNX X-ray** (switch back to **Unfollow** so the Proof Anchor is visible). Show signed receipts and the 30-second lease used for eligible repeated off-car disclosures (`/dev/location-ledger`).
- **Action:** Run **Verify Chain** and wait for a successful live result. Run **Tamper test (copy)** (`tamper_demo`) and show its reported mismatch at the affected entry alongside the separate live result (topbar **Receipts** lamp stays `Verified`). Recheck live verification (**Verify Chain**) before stating the live ledger still verifies.
- **Narration:**
  > "The guardian chains receipts with HMAC-SHA256. We change a byte in a temporary copy and show the verifier finding the affected entry. The live ledger is untouched."
- **QNX feature proved:** HMAC-SHA256 receipt chain (`ledger.c`), copy tamper test, and separate live ledger verification.

---

### Scene 8 — QNX-Refereed AI Explainer (2:24–2:42 · 18 s)

- **On screen:** In **QNX X-ray**, select **Try a bad AI answer** and show the live `422` rejection and its referee reason. `GET /api/facts` returns structured facts without raw GPS coordinates. `POST /api/insights` submits candidate wording to the QNX referee. Both the deterministic QNX rule summary and any accepted AI cloud-receipt sentence use the R4 receipt-level form **`Telltale recorded N signed receipts for the cloud [service] on N nights (from receipt #N).`** (or `(receipts #a to #b)`) — never `"The cloud received/read …"`.
- **Narration (exact approved claim wording):**
  > "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."
- **Conditional branch (DQ-1 ruling 8):**
  - **Default (fallback):** If any DQ-1 ruling 8 condition is missing on the recording target (Q-DQ is in the reviewed R4 source; verify it on the recording build before using any accepted insight), end the AI beat after the live `422` rejection (the rejected candidate is displayed in X-ray's red card and is never shown as an accepted Screen insight; the deterministic QNX rules card remains visible as background fallback, not a second AI demonstration).
  - **Optional accepted AI:** If all three ruling 8 conditions hold on the recording target (insight read back with `source: "ai"` using the R4 wording `Telltale recorded N signed receipts for the cloud on N nights (from receipt #N).`, `LIVE · QNX · web <hash>` chip in the same frame, and `tt/r4` / Q-DQ verified on that target), show the accepted insight alongside the LIVE chip in the same frame. Credit Google Gemini API in plain text only if it supplied that accepted insight. Keep AI Studio and logos out of frame, and use a separately verified data disclosure.
- **QNX feature proved:** Live bad-answer rejection. `tt_detect` checks wording as UID 290 against a compiled ASCII vocabulary allow-list and positive clause grammar (`g_check()`) on `/dev/detect-verify` (requiring receipt-level phrasing `Telltale recorded … for the cloud …` and rejecting `"The cloud received/read …"`), and uses a separate key-holding ledger verifier at UID 291.

---

### Scene 9 — Honest Scope & Close (2:42–2:50 · 8 s)

- **On screen:** Press **`X`** to **Screen** view in **Unfollow** mode showing the Proof card and real source indicator. Hold 4 s, then fade to a clean dark end card (MIT license, repo URL, no logos).
- **Narration:**
  > "In this QNX simulation, Telltale shows what the demo clients received. Unfollow cuts off the simulated carmaker client, and signed receipts show what happened in this run. Simulated Emergency SOS still receives its fix. QEMU timings are emulated. The source is MIT-licensed."
- **QNX feature proved:** End-to-end summary grounded strictly in the simulated demo clients and measured proof window.

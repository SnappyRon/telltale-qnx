# Telltale — 3-Minute Demo Video Script

- **Target duration:** **2:50 (170 s)** — strictly under the 3:00 Devpost limit (`COMPLIANCE.md` C7).
- **Recording frame:** `1920×1080` at 30/60 fps, captured directly from a real QNX 8.0 (`aarch64le`) QEMU target (`LIVE · QNX · web <hash>` chip visible in frame).
- **Layout:**
  - **Primary full-screen scenes:** Browser at `http://localhost:9090/` (`1920×1080`, zero scroll), toggling between **Screen** view and **QNX X-ray** view with the `X` key on the same live moment.
  - **Split-screen scenes (Scene 1 proof-of-target & Scene 6 in-car confirm):** Left `1280×1080` browser (`Screen` / `QNX X-ray`); Right `640×1080` QEMU QNX serial console (`tools/qemu/run.sh`, dark theme, ≥18 pt mono, titled `"In-car confirm control (QNX console)"`).
- **Music & assets:** None (or royalty-free with saved license). Zero third-party trademarks, car brand names, or logos. Zero PII (synthetic Sydney CBD loop coordinates only).

---

## Pre-Flight Checklist (Before Recording Each Take)

1. Boot QNX 8.0 target (`tools/qemu/run.sh`), verify `pidin` shows all 13 supervised processes and `ls /dev/location* /dev/obd /dev/ble /dev/detect*` lists every resource manager path.
2. Reset cleanly via `tt_super` (full paths required, since `tt_super` accepts reset from uid 200):
   ```sh
   /data/telltale/ttctl as 200 /data/telltale/ttctl reset
   /data/telltale/ttctl confirm
   ```
3. Confirm the browser shows `LIVE · QNX · web <hash>` (no `MOCK DATA` badge) and `Screen` view in `Sharing` mode with 0 console errors.
4. For Scene 6 (in-car confirm), pre-type `/data/telltale/ttctl confirm` in the QEMU console window (or launch `tt_button`, uid 205) without pressing Enter yet, and have a second terminal ready with `/data/telltale/ttctl as 200 /data/telltale/ttctl confirm`.
5. **AI beat gate (DQ-1 ruling 8):** Include **Scene 8 Option A (Real AI)** *only* if all three conditions hold on the recording target: (a) the insight was read back from the recording target with `source: "ai"`, (b) the `LIVE · QNX · web <hash>` chip is in the same frame, and (c) Q-DQ (`vocab.h` cleanup) has landed. Otherwise record **Scene 8 Option B (Fallback — live bad-answer rejection + QNX rules text)**.

---

## Scene-by-Scene Script (Total: 2:50 / 170 s)

| # | Time | Dur | On Screen | QNX Feature Proved |
|---|---|---|---|---|
| 1 | 0:00–0:20 | 20 s | Split: QNX console (`pidin`, `ls /dev/location*`) + **Screen** (Sharing) | Real QNX 8.0 target; resource manager paths (`/dev/location*`, `/dev/obd`, `/dev/ble`, `/dev/detect*`) |
| 2 | 0:20–0:40 | 20 s | **Screen** (Discovery) → press `X` → **QNX X-ray** (Sharing) | Separate client processes; `ConnectClientInfo` kernel-verified uids (210/220/230/240); `/dev/obd` & `/dev/ble` |
| 3 | 0:40–1:05 | 25 s | **Screen** (Unfollow + Proof card) → press `X` → **QNX X-ray** (Unfollow + Noncompliant burst) | Generation revocation (`EACCES` on already-open fd); per-uid policy in `locd`; `nav` stays in-cabin |
| 4 | 1:05–1:30 | 25 s | **QNX X-ray** (Crash pulse → SOS release) → press `X` → **Screen** (SOS released) | `SCHED_FIFO` priorities (`crashd` 40 > `sos` 35 > `locd` 25); `MsgSendPulsePtr`; reply-blocked SOS (`MsgReply` on `telltale_locd`); `ClockCycles()` latency `(emulated)` |
| 5 | 1:30–1:50 | 20 s | **QNX X-ray** (Kill guardian → `tt_super` respawn) | Microkernel crash isolation; `tt_super` FIFO-30 death pulse (`procmgr_event_notify`); fail-closed reload of persisted mode |
| 6 | 1:50–2:04 | 14 s | Split: **Screen** → **QNX X-ray** + QEMU console (`ttctl as 200` refused, `ttctl confirm` uid 205) | Kernel-vouched uid 205 gate on `/dev/location-confirm`; 15 s timer pulse; signed `mode-request` / `mode-confirm` receipts |
| 7 | 2:04–2:24 | 20 s | **QNX X-ray** (Receipts strip → Verify Chain → Tamper test on copy) | Append-only HMAC-SHA256 hash-chained ledger (`/dev/location-ledger`), copy-test MAC mismatch detection while live chain stays intact |
| 8 | 2:24–2:42 | 18 s | **QNX X-ray** (AI Referee: bad-answer rejection + Option A real AI / Option B rules fallback) | Process-isolated `tt_detect` (uid 290) + key-holding verifier (uid 291); fixed vocabulary allow-list on `/dev/detect-verify`; counts-only `/api/facts` |
| 9 | 2:42–2:50 | 8 s | **Screen** (Unfollow Proof card) + honest-scope close | Honest scope, prior art, MIT repo summary |

---

### Scene 1 — The Problem & Live QNX 8.0 Target (0:00–0:20 · 20 s)

- **On screen:** Split screen for 8 s showing the QEMU QNX 8.0 console running `pidin -p tt_super,locd,gnss_sim,crashd,obd_gw,ble_sim,tt_detect,tt_httpd` and `ls -l /dev/location* /dev/obd /dev/ble /dev/detect*`, then expand the browser (`1920×1080`) on **Screen** view in **Sharing** mode (`LIVE · QNX · web <hash>` chip visible).
- **Action:** Point to the telltale lamp bar (`LOCATION OUT: 2 off-car`, `UNFOLLOW: Off`, `SOS: Armed`) and the Inside vs Outside tiles (`Navigation` in-cabin; `Carmaker app`, `Insurer`, `Emergency SOS (simulated)` outside).
- **Narration:**
  > "Modern cars share location with carmaker apps, insurers, and diagnostic devices — but give drivers no dashboard warning light for it. Telltale is a privacy guardian running natively on QNX 8.0. Here are our separate QNX processes and `/dev/location` resource manager paths live in QEMU. On the screen, you can see at a glance what stays inside the car and what leaves it. All GNSS, Bluetooth, OBD, and emergency inputs in this demo are simulated."
- **QNX feature proved:** Real QNX 8.0 aarch64le runtime in QEMU; resource manager paths attached via `resmgr_attach()`.

---

### Scene 2 — Discovery & Under-the-Hood X-ray (0:20–0:40 · 20 s)

- **On screen:** **Screen** view showing the Discovery alert (`3 to check`: overnight cloud checks from the synthetic week, a simulated Bluetooth tracker tag seen across trips, and a simulated diagnostic-port device requesting location). Press **`X`** to crossfade to **QNX X-ray** on the exact same moment (header stays pixel-identical).
- **Action:** Hover/highlight `locd` (`FIFO 25`, `UID VIA CONNECTCLIENTINFO`), the four client processes (`nav` uid 210, `cloud` uid 220, `insurer` uid 230, `sos` uid 240), `/dev/obd`, and `/dev/ble`. Click **Block uid 271** on `/dev/obd`.
- **Narration:**
  > "Telltale flags three patterns from our simulated sensors and synthetic 7-day history: repeated overnight cloud checks, an unknown Bluetooth tracker tag, and an unknown diagnostic-port device requesting location. Press X to switch to QNX X-ray on the same moment. Every app is an isolated QNX process. When a client reads `/dev/location`, `locd` asks the QNX kernel for its numeric user ID via `ConnectClientInfo` — never trusting an app's self-reported name. Blocking the unknown port device, uid 271, takes effect immediately on `/dev/obd`."
- **QNX feature proved:** Process isolation; kernel-verified client identity (`iofunc_client_info_ext` / `ConnectClientInfo`) on `/dev/location` and `/dev/obd`.

---

### Scene 3 — Unfollow Cut-Off & Non-Compliant Retry Storm (0:40–1:05 · 25 s)

- **On screen:** Press **`X`** back to **Screen**, tap **Unfollow**. The **Carmaker app** tile flips to green **Cut off**, **Navigation** stays **Exact location**, and the green **Proof it is off** card appears (`0 locations sent to the carmaker cloud`, refusal counter rising, `Signed log verified`). Press **`X`** to **QNX X-ray**, click **Retry cloud** (`cloud_noncompliant_on`).
- **Action:** Show `FD REVOKED · EACCES`, the green stop-bar and burst ticks, `RETRYING · N IN 10 S`, and the `Carmaker cloud` refusal counter climbing while `nav` continues serving exact coordinates in-cabin and `insurer` receives speed only.
- **Narration:**
  > "Tap Unfollow and the carmaker app is cut off immediately. Navigation keeps exact location inside the car, the insurer still gets speed only, and the proof card shows zero locations sent to the cloud. In X-ray, turning on Unfollow bumps a generation counter in `locd`, so even the cloud process's already-open file descriptor now receives `EACCES`. When we trigger a simulated non-compliant cloud process that hammers `/dev/location`, every single read is refused at the resource manager gate."
- **QNX feature proved:** Generation-based file-descriptor revocation (`EACCES` on open handles) and per-uid precision enforcement in `locd`.

---

### Scene 4 — Crash Pulse Preempts & Releases Emergency SOS (1:05–1:30 · 25 s)

- **On screen:** **QNX X-ray** → click **Crash pulse** (`crash`). The `crashd` (`FIFO 40`) lane flashes red (`MsgSendPulse · prio 40`), the `sos` (`uid 240`, `FIFO 35`) lane turns red (`MSGREPLY · EXACT`), and the red **SOS** card appears with the microsecond timeline bar (`Pulse → guardian release` and `Crash → SOS app has coordinates`, both labelled `(emulated)`). Press **`X`** to **Screen** showing the red **Emergency SOS (simulated)** card with `GPS FIX SENT` and `CARMAKER APP STILL CUT OFF`.
- **Narration:**
  > "Cutting off tracking must never break emergency response. Our simulated Emergency SOS process, uid 240 at FIFO priority 35, waits reply-blocked on `locd`'s dedicated FIFO-40 crash channel. When the simulated airbag sensor `crashd` fires a priority-40 pulse with `MsgSendPulsePtr`, it preempts normal traffic and `locd` immediately wakes SOS via `MsgReply` with exact coordinates — measured in microseconds with `ClockCycles()` in QEMU, labelled emulated — while the carmaker app stays cut off."
- **QNX feature proved:** Real-time `SCHED_FIFO` priority preemption (`crashd` 40 > `sos` 35 > `locd` 25 > `OTHER` 10), native `MsgSendPulsePtr` + reply-blocked `MsgReply` on a dedicated non-blocking channel (`telltale_locd`), `ClockCycles()` timing.

---

### Scene 5 — Microkernel Crash Isolation & Fail-Closed Restart (1:30–1:50 · 20 s)

- **On screen:** Press **`X`** to **QNX X-ray** → click **Kill guardian** (`kill_guardian`). `tt_super` (`FIFO 30`) lights up `respawned`, `locd`'s PID increments, the cyan **Guardian killed and restarted. Privacy kept.** 4-step card displays `Killed (old pid) → Respawned (new pid) → Mode reloaded (unfollow) → Serving (downtime ms, emulated)`, and the cloud remains refused.
- **Narration:**
  > "What if the privacy guardian itself crashes or is killed? We send `SIGKILL` to `locd`. Because QNX is a microkernel, `locd` is an isolated user-space process. Our FIFO-30 supervisor `tt_super` receives a kernel death pulse via `procmgr_event_notify` and respawns `locd` in milliseconds, emulated in QEMU. Before serving a single read, `locd` reloads Unfollow from the signed ledger — fail-closed, without a reboot."
- **QNX feature proved:** User-space driver isolation; `tt_super` FIFO-30 death-pulse supervision (`procmgr_event_notify`); fail-closed mode recovery from the signed ledger.

---

### Scene 6 — In-Car Confirm Gate, uid 205 (1:50–2:04 · 14 s)

*(Follows `docs/architecture/CONFIRM-WORKFLOW.md` §2.3 and Auditor errata.)*

- **On screen:** Split screen: Left **Screen** (then **`X`** to **QNX X-ray**); Right QEMU QNX console (`In-car confirm control (QNX console)`).
- **Action & timing:**
  - `1:50.0` — Click **Sharing** on **Screen**. Screen shows `Still cut off while your request waits` and static `expires by itself after 15 s` (no countdown). Console prints the held request line.
  - `1:53.0` — In the second shell, run `/data/telltale/ttctl as 200 /data/telltale/ttctl confirm` → `Permission denied`. Press **`X`** to show the X-ray gate (`1 REQUEST HELD`, `hmi_button · uid 205 → /dev/location-confirm`, and the `uid-200 · not-in-car` refusal).
  - `1:57.0` — In the QEMU console, press Enter on the pre-typed `/data/telltale/ttctl confirm` (which drops to uid 205 and writes to `/dev/location-confirm`; or confirm `y` in `tt_button`).
  - `1:58.0` — Mode commits to **Sharing**, calm notice reads `Confirmed by the in-car control`, and the X-ray receipt strip shows `in-car · mode-confirm` followed by `driver · mode · sharing`.
- **Narration:**
  > "Turning tracking off is instant. Turning tracking back on needs the in-car control, so it can't be done through the car's app or web service. The screen can only ask, and the request expires after 15 seconds if not confirmed. Even the dashboard's own service, uid 200, is refused. QNX's kernel vouches for who is asking; the guardian refuses anyone but the in-car control — uid 205, simulated here by the QNX console. Once confirmed by the in-car control, the mode changes and the car signs a receipt of who allowed it."
- **QNX feature proved:** Kernel-vouched uid 205 gate on `/dev/location-confirm` (checked on both `open` and `write`), one-shot `CLOCK_MONOTONIC` timer pulse (`15 s`), signed request/confirm receipts. *(Note: root is trusted on the target; if a take runs past 15 s, letting the request expire on camera is an equally valid beat showing "Request expired. Nothing changed.")*

---

### Scene 7 — Signed Receipts & Tamper Check on a Copy (2:04–2:24 · 20 s)

- **On screen:** **QNX X-ray** (switch back to **Unfollow** via tap so Proof Anchor is visible). Point to the **Receipts** strip (`/dev/location-ledger`, 30 s lease per off-car recipient, HMAC-SHA256 chain) and click **Tamper test (copy)** (`tamper_demo`), then **Verify Chain**.
- **Action:** Show the red ticket (`× EDITED · MAC MISMATCH`) and the red copy-test callout (`Tamper test (copy): edit caught at #<n> — The live log is untouched and still verifies`) while the topbar **Receipts** lamp stays unlit `Verified` and the big `0` stays green. Click **Verify Chain** to return to intact view.
- **Narration:**
  > "Every off-car disclosure lease, mode change, and refusal summary is chained with HMAC-SHA256 inside `locd` using a root-only key. When we run Tamper test on a copy of the ledger, altering one byte breaks the hash chain and is caught immediately at the exact entry — while the live log remains untouched and verified."
- **QNX feature proved:** Tamper-evident HMAC-SHA256 hash-chained ledger persisted by `locd` and exposed read-only via `/dev/location-ledger`.

---

### Scene 8 — QNX-Refereed AI Explainer (2:24–2:42 · 18 s)

- **On screen:** **QNX X-ray** AI / Referee panel showing `/api/facts` (counts only — zero raw coordinates leave the car) and `/dev/detect-verify` (`tt_detect`, uid 290, with key-holding verifier uid 291).
- **Action (always shown — live bad-answer rejection):** Post a bad candidate insight (containing an invented number or disallowed word) to `/api/insights` → QNX referee rejects it live on screen with the rejection reason (`rejected`, never shown on **Screen**).
- **Branch A — OPTIONAL Real AI (record ONLY if all DQ-1 ruling 8 conditions hold: `source: "ai"` read back from recording target + `LIVE · QNX · web <hash>` chip in frame + Q-DQ landed):**
  - Show the accepted `Explained by AI` card (via Google Gemini API, counts only sent, no logos or AI Studio UI shown) alongside its signed receipt provenance.
- **Branch B — Fallback (default if any DQ-1 ruling 8 condition is not met):**
  - After showing the live bad-answer rejection, show the QNX-generated deterministic rules insight (`source: "rules"`) with its receipt provenance — demonstrating graceful offline/referee fallback on QNX.
- **Narration (exact approved claim wording):**
  > "To explain findings in plain English without trusting a language model with raw GPS or numbers, our QNX detector `tt_detect` exports counts-only facts. QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown. When a candidate answer invents a number or uses a disallowed word, the QNX referee rejects it on the spot, and the car falls back cleanly to verified rule wording."
- **QNX feature proved:** Process-isolated `/dev/detect`, `/dev/detect-insights`, `/dev/detect-verify` (`tt_detect` uid 290 + verifier uid 291) enforcing a compiled ASCII vocabulary allow-list on QNX.

---

### Scene 9 — Honest Scope & Close (2:42–2:50 · 8 s)

- **On screen:** Press **`X`** to **Screen** view in **Unfollow** mode (`Cut off. The carmaker app gets nothing.`, green `0` Proof card, `LIVE · QNX · web <hash>`). Hold 4 s, then fade to a clean dark end card (MIT license, repo URL, no logos).
- **Narration:**
  > "Telltale on QNX 8.0: see who's tracking your car, cut them off, and get signed proof it's off — while simulated Emergency SOS keeps working. GNSS, Bluetooth, OBD, and crash inputs are simulated and QEMU timings are emulated. Full source is MIT-licensed in the repo."
- **QNX feature proved:** End-to-end story tying resource managers, kernel-verified identity, FIFO preemption, fail-closed supervision, signed receipts, and the QNX referee together.

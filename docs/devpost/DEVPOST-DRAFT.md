# Telltale — Devpost Submission Draft

**Tagline:** The warning light your car never had: see who is receiving your car's location, cut off off-car tracking, and get signed proof it is off — while simulated Emergency SOS keeps working on QNX 8.0.

**Category:** Automotive & Mobility (Software-Defined Vehicle) · **License:** MIT

---

## Inspiration

Modern connected vehicles routinely stream GPS coordinates and vehicle telemetry to carmaker apps, insurers, and diagnostic-port devices, yet drivers have no dashboard telltale showing who is receiving location right now, no clear proof when sharing is turned off, and no way to know whether cutting off tracking could interfere with emergency crash response.

Privacy and emergency safety are both real-time, isolation-critical problems inside a software-defined vehicle. A privacy guardian needs to enforce per-client precision rules without trusting app-supplied names, survive process crashes without failing open, and still let an airbag crash signal wake Emergency SOS immediately. That combination is a natural fit for the QNX 8.0 microkernel.

---

## What it does

Telltale runs natively on QNX 8.0 (`aarch64le` in QEMU) and provides two synchronized views of the same live moment in a browser dashboard served directly from QNX (press `X` to switch between them):

- **Screen view** — a glanceable, night-safe automotive telltale cluster and privacy panel showing:
  - what stays inside the car (**Navigation**, exact location) versus what leaves the car (**Carmaker app**, **Insurer**, and **Emergency SOS (simulated)**);
  - three privacy modes (**Sharing**, **Discreet** city-level ~11 km, and **Unfollow** cut-off);
  - a **Proof it is off** card in Unfollow mode showing `0` locations sent to the carmaker cloud, refused attempt counts, and live signature verification status;
  - tracker alerts derived from simulated Bluetooth sightings, simulated diagnostic-port (`OBD`) requests, and a synthetic 7-day access history, with one-tap blocking for flagged port devices;
  - an **in-car confirmation gate** for privacy loosening: tightening privacy or blocking a device is instant, while turning tracking back on (or unblocking a port device) is held pending for 15 seconds until confirmed by the in-car control (`uid 205`, simulated by the QNX console). Turning tracking back on needs the in-car control, so it can't be done through the car's app or web service.
- **QNX X-ray view** — a live under-the-hood view for engineers and judges showing the `/dev/location` resource manager gate, kernel-verified client UIDs, `SCHED_FIFO` priorities, refusal bursts, microsecond crash-to-SOS release timings `(emulated)`, supervisor restart recovery, the HMAC-SHA256 receipt chain with a non-destructive copy tamper test, and the QNX AI referee rejecting invalid candidate wording.

---

## How we built it

### 1. Native QNX 8.0 Core (`telltale/qnx/`, C17 compiled with `qcc -Vgcc_ntoaarch64le`)
- **Resource managers (`resmgr_attach`, `iofunc_*`):**
  - `locd` (dispatch base `FIFO 25`, fixed crash thread `FIFO 40`) owns `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger`, and `/dev/location-confirm`, then restricts root-domain abilities via `procmgr_ability()`.
  - `obd_gw` (base `FIFO 22`) owns `/dev/obd`, logging and flagging unknown diagnostic-port requesters (`uid 271`), blocking them on confirmation, and granting read-only access to `tt_detect` (`uid 290`).
  - `ble_sim` (`uid 280`, `OTHER 10`) owns `/dev/ble` for simulated Bluetooth tag sightings and locks down root-domain abilities and non-root `PATHSPACE`.
  - `tt_detect` (drops to `uid 290`, spawning a key-holding verifier child at `uid 291` that reads `/data/telltale/ledger.log` via an inherited read-only file descriptor) owns `/dev/detect`, `/dev/detect-insights`, and `/dev/detect-verify`.
- **Kernel-verified identity (`ConnectClientInfo` / `iofunc_client_info_ext`):** Every client (`tt_client` roles `nav` uid 210, `cloud` uid 220, `insurer` uid 230, `sos` uid 240, plus `tt_httpd` uid 200 and in-car confirm `uid 205`) runs as a separate process. On every open, read, and write, the resource managers obtain the caller's kernel-supplied effective UID rather than trusting client-supplied names.
- **Generation revocation:** Switching to Unfollow increments a generation counter in `locd`, so an already-open file descriptor held by `cloud` (`uid 220`) receives `EACCES` on every subsequent read.
- **Native message passing, `SCHED_FIFO` priorities, and reply-blocked SOS:**
  - `gnss_sim` (`uid 250`, `FIFO 20`) sends simulated route fixes to `locd` via `MsgSend` on named channel `telltale_gnss`.
  - `sos` (`uid 240`, `FIFO 35`) waits reply-blocked via `MsgSend` (`TT_MSG_SOS_WAIT`) on `locd`'s dedicated fixed-priority `FIFO 40` crash channel (`telltale_locd`), isolated from filesystem/ledger I/O.
  - When simulated airbag sensor `crashd` (`uid 260`, `FIFO 40`) sends a priority-40 pulse via `MsgSendPulsePtr`, `locd`'s fixed `FIFO 40` crash thread wakes the local simulated `sos` process via `MsgReply` with exact coordinates, measuring pulse-to-release and crash-to-reply latency with `ClockCycles()` (labelled `(emulated)` in QEMU).
- **Fail-closed microkernel supervision (`tt_super`):** `tt_super` runs its main supervision thread at `FIFO 30`, receives kernel process-death pulses via `procmgr_event_notify`, and respawns crashed children. A separate web-action thread on `telltale_super` starts at `OTHER 10` base and uses message-driven priority inheritance so network requests never preempt supervision or `locd`. If `locd` is killed (`SIGKILL`), `tt_super` respawns it and `locd` reloads the saved mode and reconciles it against the verified receipt ledger before serving any read, reporting the emulated restart time (`Serving <N> ms (emulated)`).
- **HMAC-SHA256 signed receipt chain:** `locd` chains eligible off-car disclosure leases (one per recipient every 30 s), mode transitions, mode requests/confirmations, and coalesced refusal summaries with HMAC-SHA256 using a root-only key persisted to `/data/telltale/ledger.log`. A non-destructive **Tamper test (copy)** edits a byte in a temporary copy of the ledger and verifies it, exposing the affected entry while live verification remains separate and intact.
- **In-car confirmation (`uid 205`):** Loosening requests write a signed `driver|mode-request` receipt and arm a 15-second `CLOCK_MONOTONIC` timer pulse in `locd`. Reading a held request and confirming it on `/dev/location-confirm` require kernel-verified effective `uid 205` (`ttctl confirm` or `tt_button` on the QNX console; trusted root can launch the console control as `uid 205`). Any other UID (including `tt_httpd` `uid 200`) is refused with `EACCES`.

### 2. Offline-Capable Web Dashboard (`telltale/web/`, Preact + TypeScript + Vite)
- Served directly by `tt_httpd` (`uid 200`, `OTHER 10` base, TCP `:9090`) from `/data/telltale/web/index.html` at `/` over HTTP/1.1 + Server-Sent Events (`/api/events`), with zero external runtime dependencies.
- Built into a single inlined `index.html` (~30 KB gzipped) plus 5 self-hosted SIL OFL `.woff2` font files so QEMU user-mode networking serves the full application reliably without multi-file request storms.
- Protected with strict loopback `Host`, matching `Origin`, `Content-Type: application/json`, and `X-Telltale-Driver: 1` validation on `POST /api/control` and `POST /api/insights`, bounded `fetch` retries, and `Last-Event-ID` SSE reconnection.

### 3. QNX-Refereed AI Explainer (`tt_detect` + optional host explainer)
- QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.
- `tt_detect` exposes structured facts without raw GPS coordinates at `GET /api/facts`.
- `POST /api/insights` hands a candidate explanation to `tt_httpd`, which writes it to `/dev/detect-verify` and reads the verdict. Inside `tt_detect`, a compiled ASCII vocabulary allow-list and positive clause grammar (`g_check()`) reject invented numbers, disallowed words, present-tense claims, or non-grammar clauses fail-closed (`422`). Cloud-receipt sentences must use receipt-level wording — **`Telltale recorded N signed receipts for the cloud on N nights (from receipt #N).`** (never `"The cloud received/read …"`, because a signed receipt proves Telltale recorded a cloud read rather than delivery) — while a separate `uid 291` verifier child isolates the HMAC key from input parsing.
- An optional host explainer (separate integration, e.g. using the Google Gemini API) can read `GET /api/facts` and submit candidate wording to `POST /api/insights`; when offline, without a key, or when a candidate is rejected, the QNX-generated deterministic rules insight (`source: "rules"`, using the same `Telltale recorded … for the cloud …` form) covers it.

---

## Challenges we ran into

- **QEMU user-mode networking resets:** Firing 5–6 parallel static asset requests on page load caused frequent connection resets through QEMU's user-mode port forwarder. Inlining all JS and CSS into a single `index.html`, staging initial API fetches, and adding bounded `fetch` retries with `Last-Event-ID` SSE reconnection brought consecutive live page loads to 10/10.
- **Preventing priority inversion and I/O blocking on SOS:** Moving the reply-blocked SOS wait onto `locd`'s dedicated `FIFO 40` crash channel (`telltale_locd`) ensured SOS wake-up cannot queue behind ledger `fsync` calls on the dispatch thread, and splitting `tt_super` into a `FIFO 30` death-pulse thread plus a priority-inheriting web thread kept web controls from running above `locd`.
- **Hardening the AI referee beyond a deny-list:** Early deny-list checks had bypass edge cases (number words, punctuation, or contradicting the `synthetic` flag). Replacing the deny-list with a compiled ASCII allow-list, a positive clause grammar (`g_check()`) enforcing receipt-level wording (`Telltale recorded N signed receipts for the cloud on N nights (from receipt #N).`, never `"The cloud received/read …"`), typed value placeholders rendered by QNX, and process-isolated HMAC verification (`uid 291`) closed those classes structurally.
- **Making the in-car confirm gate truthful:** A browser hold gesture still arrives over `tt_httpd` (`uid 200`). Moving the gate into `locd` on `/dev/location-confirm` (`uid 205` only) turned a UI gesture into a kernel-vouched QNX rule.

---

## Accomplishments that we're proud of

- End-to-end QNX 8.0 multi-process architecture running live in QEMU (`aarch64le`), with 13 direct children supervised by `tt_super` (plus the detector's separate `uid 291` verifier), 9 resource manager paths, native message passing, `SCHED_FIFO` priority separation, and `-Wall -Wextra -Werror` clean C17 code.
- Sub-millisecond `(emulated)` crash-pulse-to-SOS release measured with `ClockCycles()` while simultaneously refusing a non-compliant cloud retry storm.
- Fail-closed guardian restart in milliseconds `(emulated)` via `procmgr_event_notify` death pulses without rebooting or dropping privacy enforcement.
- A cohesive, night-safe automotive HMI (**Lampline**) with WCAG AA contrast, zero idle animations, `prefers-reduced-motion` support, and a ~30 KB gzipped single-file build that switches between **Screen** and **QNX X-ray** on the same live moment.
- A QNX-side allow-list and positive-grammar referee (`g_check()`) that checks candidate AI wording against structured QNX facts (without raw GPS coordinates), enforces receipt-level phrasing (`Telltale recorded … for the cloud …`, never `"The cloud received/read …"`), and rejects bad candidate answers live on screen.

---

## What we learned

- How QNX resource managers (`resmgr_attach`, `iofunc_client_info_ext`) make per-process access control and file-descriptor generation revocation clean and natural in user space.
- Why separating real-time pulse channels (`SCHED_FIFO` 40) from filesystem-writing dispatch threads matters even in a small multi-process system.
- How designing a strict JSON schema contract (`telltale/contract/*.schema.json`) shared between a local mock and live QNX `tt_httpd` catches subtle integration bugs early.
- How honest-scope engineering (clear simulated/emulated labels, allow-list refereeing, and explicit trust boundaries) makes a demo stronger and easier to verify.

---

## What's next for Telltale

- Running the same QNX binaries on physical `aarch64` hardware (such as a Raspberry Pi 4 with a real GNSS receiver and CAN/OBD interface) to replace simulated sensors and emulated QEMU timings with real hardware measurements.
- Wiring a dedicated hardware-backed automotive HMI input for `uid 205` confirmation and hardware-backed key storage for the HMAC-SHA256 ledger key.
- Expanding the QNX detector suite with additional receipt-grounded anomaly detectors while keeping raw GPS coordinates out of `/api/facts`.

---

## Built with

- QNX SDP 8.0 (`qcc`, `aarch64le`, Neutrino RTOS microkernel)
- C17 (`resmgr_attach`, `iofunc_*`, `ConnectClientInfo`, `ChannelCreate`, `MsgSend`, `MsgReceive`, `MsgReply`, `MsgSendPulsePtr`, `procmgr_ability`, `procmgr_event_notify`, `ClockCycles`, `SCHED_FIFO`, HMAC-SHA256)
- QEMU (`aarch64` virt) & `mkqnximage`
- TypeScript, Preact, Vite, HTML5, CSS3, Server-Sent Events (SSE), SVG
- Node.js (contract validator, local mock server, Playwright verification)
- Google Gemini API (optional host-side explainer; structured facts without raw GPS coordinates, QNX rules fallback)
- SIL OFL 1.1 self-hosted fonts (Barlow, Barlow Condensed, JetBrains Mono)

---

## Honest Scope, Prior Art & Disclosures

- **Simulated inputs & emulated timings:** All GNSS, Bluetooth (BLE), diagnostic-port (OBD), Emergency SOS (simulated), and airbag crash inputs are simulated; 7-day history data is synthetic; all microsecond/millisecond timings are measured in QEMU `(emulated)` and are not hardware or safety-certification claims.
- **Trust model:** Root access on the QNX target is trusted and can adopt UID 205 to confirm requests. Turning tracking back on needs the in-car control (`uid 205`, simulated by the QNX console), so it can't be done through the car's app or web service.
- **External AI API disclosure:** When an optional host explainer uses the Google Gemini API, it reads structured facts from `GET /api/facts` (no raw GPS coordinates); free-tier prompts may be used by the provider under its terms. No provider logos or studio interfaces appear in the UI or video.
- **Prior art:** Built with awareness of prior work in automaker privacy modes, US10531341B1, US12696094, and IETF DULT.
- **AI-assisted development:** AI coding assistants were used during development under the entrant's direction, architecture decisions, and verification on QNX 8.0. All submitted code and assets are original work under the MIT License.

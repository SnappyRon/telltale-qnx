# Telltale — Devpost Submission Draft

**Tagline:** See which simulated clients receive location, cut off the simulated carmaker client in Unfollow, and inspect signed evidence from that Unfollow window. A separate simulated SOS flow remains available on QNX 8.0.

**Category:** Automotive & Mobility (Software-Defined Vehicle) · **License:** MIT  
**Public source and judge instructions:** https://github.com/SnappyRon/telltale-qnx (free and unrestricted access through Jan 29, 2027)  
**Public YouTube demo:** https://youtu.be/5wTmfV5eI_c (2:57; the 3D opening is a labelled illustration, and everything after "That was the idea" is the live QNX 8.0 prototype in QEMU with simulated sensors)

---

## Inspiration and potential impact

Abusive partners have used connected-car apps to track victims. [Kashmir Hill, “Your Car Is Tracking You. Abusive Partners May Be, Too.”, The New York Times, December 31, 2023](https://www.nytimes.com/2023/12/31/technology/car-trackers-gps-abuse.html).

California SB 1394, signed September 27, 2024 (Chapter 655, Statutes of 2024), requires covered automakers to provide an in-vehicle way to immediately disable connected-vehicle location access. SB 719 (2026) later revised the implementation timeline. [SB 1394](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202320240SB1394), [SB 719](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB719).

An in-car disable control could help carmakers address those requirements and earn drivers’ trust.

A telltale is a dashboard warning lamp. The prototype explores how that kind of dashboard cue can show who receives simulated location and give the driver an in-car control over the simulated carmaker client.

---

## What it does

Telltale is a simulated in-vehicle location-privacy prototype running natively on QNX Neutrino / SDP 8.0 (`aarch64le` in QEMU TCG, built with `mkqnximage` and `qcc -Vgcc_ntoaarch64le` via a Linux Docker container — see [README.md](https://github.com/SnappyRon/telltale-qnx/blob/main/README.md)). It provides two synchronized views of the same live moment in a browser dashboard served directly from QNX (press `X` to switch between them):

- **Screen view** — a glanceable, dark dashboard designed for low-glare viewing:
  - shows per-client access clearly: **Navigation** receives exact location, the simulated **Carmaker app** client receives the precision allowed by the mode, the **Insurer** receives speed only, and the local simulated **Emergency SOS (simulated)** client receives an exact fix after a crash signal;
  - offers three privacy modes (**Sharing**, **Discreet** city-level ~11 km, and **Unfollow** cut-off for the simulated carmaker client);
  - displays a **Proof it is off** card in Unfollow mode showing `0` carmaker-cloud disclosures within the active Unfollow proof window, refused attempt counts, and live signature verification status;
  - surfaces tracker alerts derived from simulated Bluetooth (`BLE`) sightings, simulated diagnostic-port (`OBD`) requests, and a synthetic 7-day access history, and blocks the flagged simulated dongle on the dashboard's block request;
  - enforces an **in-car confirmation gate** for privacy loosening: tightening privacy or blocking a flagged dongle applies on the dashboard request, whereas the dashboard can only request more sharing (or unblock a blocked dongle). QNX holds the request for up to 15 seconds and requires confirmation from its UID-205 console control. Trusted root can run that control.
- **QNX X-ray view.** On the QNX target, X-ray shows live disclosure and refusal counts, referee verdicts, emulated SOS and restart timings, the guardian PID, and signed receipt entries and chain verification. The process and device map uses fixed labels for the configured role UIDs and `SCHED_FIFO` priorities. The view also provides a tamper test on a copy of the receipt log.

---

## Judge Testing Path

1. **Quick local exploration (no QNX SDP required; simulated mock data):**
   Requires **Node.js 24+**. From the repository root run `cd telltale/web && npm ci && npm run build && PORT=8088 npm run mock`. Open `http://localhost:8088/` and press `X` to switch views. See [README.md](https://github.com/SnappyRon/telltale-qnx/blob/main/README.md) for details. *(If running both the live QNX target on `:9090` and the local mock on the same host, keep the mock on a separate port such as `8088`.)*
2. **Full QNX 8.0 build, boot, and live check:**
   Follow [SETUP.md](https://github.com/SnappyRon/telltale-qnx/blob/main/SETUP.md) and [README.md](https://github.com/SnappyRon/telltale-qnx/blob/main/README.md) to build with `qcc -Vgcc_ntoaarch64le`, boot QEMU `aarch64le`, and deploy via `telltale/qnx/deploy.sh`. After deploying to default target A, run `curl -fsS http://localhost:9090/api/state` and look for `"source":"qnx"`. For B or C, follow the README's target selection instructions and use that target's HTTP port. *(Note: the automated freeze runner `telltale/qnx/test/run_all.sh` targets dedicated test targets B/C rather than default target A.)*
3. **Archived on-target freeze run:**
   The archived QNX 8.0 Target C run recorded **11 suites passed** at `5c26123`. See [on-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#target-c-freeze-result).

---

## Compact QNX 8.0 Evidence Block

- **Resource managers & kernel-supplied caller identity:** [`telltale/qnx/src/locd.c:attach_devices()`](https://github.com/SnappyRon/telltale-qnx/blob/main/telltale/qnx/src/locd.c#L1732) calls `resmgr_attach()` (line 1732); [`telltale/qnx/src/ipc.c:tt_client_uid()`](https://github.com/SnappyRon/telltale-qnx/blob/main/telltale/qnx/src/ipc.c#L10) calls `ConnectClientInfo()` for kernel-supplied effective UID. Held-descriptor `EACCES` refusal and UID-205 confirmation output: [On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#held-descriptor-and-console-confirmation) (sanitized Target C `run_c1.log` excerpt).
- **Fixed-priority crash pulse & `ClockCycles()` timing:** [`telltale/qnx/src/crashd.c:send_crash()`](https://github.com/SnappyRon/telltale-qnx/blob/main/telltale/qnx/src/crashd.c#L17-L19) calls `MsgSendPulsePtr()` (lines 17–19); [`telltale/qnx/src/locd.c:release_sos()`](https://github.com/SnappyRon/telltale-qnx/blob/main/telltale/qnx/src/locd.c#L1493) samples `ClockCycles()` (line 1493). Emulated pulse-to-release and end-to-end trace: [On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#crash-pulse-timing-trace) (sanitized Target C `run_c1.log:215–223` excerpt).
- **Process-death supervision & fail-closed restart:** [`telltale/qnx/src/tt_super.c:arm_death_pulses()`](https://github.com/SnappyRon/telltale-qnx/blob/main/telltale/qnx/src/tt_super.c#L762) calls `procmgr_event_notify()` (line 762). In the target C freeze run, the guardian came back with a new PID, restored Unfollow, and refused the simulated cloud client. Restart timing is emulated in QEMU and varies by run: [On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#guardian-restart-trace) (sanitized Target C `run_c1.log:224–237` excerpt).
- **QNX AI referee & vocabulary/grammar check:** [`telltale/qnx/src/detect.c:referee()`](https://github.com/SnappyRon/telltale-qnx/blob/main/telltale/qnx/src/detect.c) and `g_check()` verify typed facts and compiled vocabulary. On-target QNX test of invalid and valid candidates (with the optional external provider labelled separately): [On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#referee-acceptance-and-rejection) (sanitized Target C `run_ai.log` excerpt).

---

## Why a real-time OS

The crash path runs at a higher fixed priority than routine work, so the QNX scheduler can give it CPU time while lower-priority tasks are busy. In the emulated QEMU SOS study, the worst crash-to-in-memory release time was **86 µs** with one FIFO-34 busy loop and **62 µs** with two, over 20 trials per condition. The worst crash-to-SOS-client time across those 40 trials was **62,067 µs**. In the separate emulated target C freeze run, guardian restart times ranged from **32 to 141 ms** across 40 trials. [SOS timing under load](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#sos-timing-under-load), [guardian restart measurements](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#guardian-recovery-across-40-restarts).

---

## How we built it

### 1. Native QNX 8.0 Core (`telltale/qnx/`, C17 compiled with `qcc -Vgcc_ntoaarch64le`)
- **Resource managers (`resmgr_attach`, `iofunc_*`):**
  - `locd` (dispatch base `FIFO 25`, fixed crash thread `FIFO 40`) owns `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger`, and `/dev/location-confirm`, then restricts root-domain abilities via `procmgr_ability()`.
  - `obd_gw` (base `FIFO 22`) owns `/dev/obd`, logging and flagging unknown diagnostic-port requesters (`uid 271`), blocking the flagged simulated dongle on the dashboard's block request, and granting read-only access to `tt_detect` (`uid 290`). Dashboard-initiated unblock requires in-car confirmation (direct gateway unblock requires trusted root).
  - `ble_sim` (`uid 280`, `OTHER 10`) owns `/dev/ble` for simulated Bluetooth tag sightings and restricts root-domain abilities and non-root `PATHSPACE`.
  - `tt_detect` (drops to `uid 290`, spawning a key-holding verifier child at `uid 291` that reads `/data/telltale/ledger.log` via an inherited read-only file descriptor) owns `/dev/detect`, `/dev/detect-insights`, and `/dev/detect-verify`.
- **Kernel-supplied identity (`ConnectClientInfo` / `iofunc_client_info_ext`):** These simulated roles (`nav` uid 210, `cloud` uid 220, `insurer` uid 230, `sos` uid 240, plus `tt_httpd` uid 200 and in-car confirm `uid 205`) run as separate processes under dedicated UIDs. The privacy-sensitive resource-manager handlers enforce access using effective UIDs supplied by QNX.
- **Generation revocation:** Switching to Unfollow increments a generation counter in `locd`, so an already-open file descriptor held by `cloud` (`uid 220`) receives `EACCES` on every subsequent read.
- **Native message passing, `SCHED_FIFO` priorities, and reply-blocked SOS:**
  - `gnss_sim` (`uid 250`, `FIFO 20`) sends simulated route fixes to `locd` via `MsgSend` on named channel `telltale_gnss`.
  - `sos` (`uid 240`, `FIFO 35`) waits reply-blocked via `MsgSend` (`TT_MSG_SOS_WAIT`) on `locd`'s dedicated fixed-priority `FIFO 40` crash channel (`telltale_locd`), keeping the SOS reply path separate from ledger filesystem work.
  - When simulated airbag sensor `crashd` (`uid 260`, `FIFO 40`) sends a priority-40 pulse via `MsgSendPulsePtr`, `locd`'s fixed `FIFO 40` crash thread wakes the local simulated `sos` process via `MsgReply` with exact coordinates, measuring pulse-to-release and crash-to-reply latency with `ClockCycles()` (labelled `(emulated)` in QEMU; see [On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#local-simulated-sos-reply), sanitized Target C `run_c1.log:215–223` excerpt).
- **Fail-closed microkernel supervision (`tt_super`):** `tt_super` runs its main supervision thread at `FIFO 30`, receives kernel process-death pulses via `procmgr_event_notify`, and respawns crashed children. The web thread starts at `OTHER 10` and inherits the sending client's priority. In the target C freeze run, the guardian came back with a new PID, restored Unfollow, and refused the simulated cloud client. Restart timing is emulated in QEMU and varies by run ([On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#supervisor-mode-restoration), sanitized Target C `run_c1.log:224–237` excerpt).
- **HMAC-SHA256 signed receipt chain:** `locd` chains eligible off-car disclosure leases (one per recipient every 30 s), mode transitions, mode requests/confirmations, and coalesced refusal summaries in `/data/telltale/ledger.log`. The ledger is signed with an HMAC-SHA256 key stored in a separate protected file (`/data/telltale/key`). A non-destructive **Tamper test (copy)** edits a byte in a temporary copy of the ledger and verifies it, exposing the affected entry while live verification remains separate and intact.
- **In-car confirmation (`uid 205`):** Loosening requests write a signed `driver|mode-request` receipt and arm a 15-second `CLOCK_MONOTONIC` timer pulse in `locd`. Reading a held request and confirming it on `/dev/location-confirm` require kernel-supplied effective `uid 205` (`ttctl confirm` or `tt_button` on the QNX console; trusted root can run that control). Any other UID (including `tt_httpd` `uid 200`) is refused with `EACCES`.

### 2. Offline-Capable Web Dashboard (`telltale/web/`, Preact + TypeScript + Vite)
- Served directly by `tt_httpd` (`uid 200`, `OTHER 10` base, TCP `:9090`) from `/data/telltale/web/index.html` at `/` over HTTP/1.1 + Server-Sent Events (`/api/events`), with zero external runtime dependencies.
- Built into a single inlined `index.html` (`45.13 kB` gzipped in the freeze build — [On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#freeze-dashboard-build-size)) plus 5 separately served, self-hosted SIL OFL `.woff2` font files so QEMU user-mode networking serves the application reliably without multi-file request storms.
- Protected with allowlisted loopback `Host` and HTTP `Origin`, `Content-Type: application/json`, and `X-Telltale-Driver: 1` validation on `POST /api/control` and `POST /api/insights`, bounded `fetch` retries, and `Last-Event-ID` SSE reconnection.

### 3. QNX-Refereed AI Explainer (`tt_detect` + optional host explainer)
- QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.
- `tt_detect` exposes structured facts without raw GPS coordinates at `GET /api/facts`.
- `POST /api/insights` hands a candidate explanation to `tt_httpd`, which writes it to `/dev/detect-verify` and reads the verdict. Inside `tt_detect`, a compiled ASCII vocabulary allow-list and positive clause grammar (`g_check()`) reject invented numbers, disallowed words, present-tense claims, or non-grammar clauses fail-closed (`422`). Cloud-receipt sentences must use receipt-level wording — **`Telltale recorded N signed receipts for the cloud on N nights (from receipt #N).`** (never `"The cloud received/read …"`, because a signed receipt proves Telltale recorded a cloud read rather than delivery) — while a separate `uid 291` verifier child isolates the HMAC key from input parsing.
- The video shows QNX rejecting a canned bad answer and accepting an answer generated by the Google Gemini API. The “Try a bad AI answer” control submits the canned candidate. The deterministic QNX rules fallback is also available. [Live Gemini call and QNX readback](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#live-gemini-call-and-qnx-readback).

---

## Challenges we ran into

- **QEMU user-mode networking resets:** Firing 5–6 parallel static asset requests on page load caused frequent connection resets through QEMU's user-mode port forwarder. Inlining all JS and CSS into a single `index.html`, staging initial API fetches, and adding bounded `fetch` retries with `Last-Event-ID` SSE reconnection brought consecutive live page loads to 10/10 ([`telltale/web/HANDOFF.md#L194-L205`](https://github.com/SnappyRon/telltale-qnx/blob/main/telltale/web/HANDOFF.md#L194-L205)).
- **Keeping SOS separate from ledger I/O and web traffic:** Moving the reply-blocked SOS wait onto `locd`'s dedicated `FIFO 40` crash channel (`telltale_locd`) separated the SOS reply path from ledger `fsync` calls on the dispatch thread, and splitting `tt_super` into a `FIFO 30` death-pulse thread plus an `OTHER 10` priority-inheriting web thread kept web controls from running on the supervision thread.
- **Hardening the AI referee beyond a deny-list:** Early deny-list checks had bypass edge cases (number words, punctuation, or contradicting the `synthetic` flag). Replacing the deny-list with a compiled ASCII allow-list, a positive clause grammar (`g_check()`) enforcing receipt-level wording (`Telltale recorded N signed receipts for the cloud on N nights (from receipt #N).`, never `"The cloud received/read …"`), typed value placeholders rendered by QNX, and process-isolated HMAC verification (`uid 291`) closed those classes structurally.
- **Making the in-car confirm gate truthful:** A browser hold gesture still arrives over `tt_httpd` (`uid 200`). Moving the gate into `locd` on `/dev/location-confirm` (`uid 205` only) turned a UI gesture into a kernel-enforced QNX rule.

---

## Accomplishments that we're proud of

- End-to-end QNX 8.0 multi-process architecture running live in QEMU (`aarch64le`), with 13 direct children supervised by `tt_super` (plus the detector's separate `uid 291` verifier), 9 resource manager paths, native message passing, `SCHED_FIFO` priority separation, and `-Wall -Wextra -Werror` clean C17 code.
- Sub-millisecond `(emulated)` crash-pulse-to-SOS release measured with `ClockCycles()` ([On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#sub-millisecond-sos-and-separate-retry-test), sanitized Target C `run_c1.log:215–223` excerpt), alongside separate verified refusal testing against a 50-retry simulated cloud storm (sanitized Target C `run_c1.log:201–207` excerpt).
- Fail-closed guardian restart via `procmgr_event_notify` death pulses: the target C freeze run recorded a new guardian PID, restored Unfollow, and refused the simulated cloud client. Its emulated QEMU timing is one measurement ([On-target test evidence](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/evidence/PUBLIC-EVIDENCE.md#unfollow-after-guardian-restart), sanitized Target C `run_c1.log:224–237` excerpt).
- A cohesive dark dashboard (**Lampline**) designed for low-glare viewing with audited WCAG AA text contrast ([`auditor-r2.md#L30`](https://github.com/SnappyRon/telltale-qnx/blob/main/docs/reviews/dashboard-quality/auditor-r2.md#L30)), zero idle animations, `prefers-reduced-motion` support, and a `45.13 kB` gzipped inlined HTML build (plus self-hosted fonts) that switches between **Screen** and **QNX X-ray** on the same live moment.
- A QNX-side allow-list and positive-grammar referee (`g_check()`) that checks candidate wording against structured QNX facts (without raw GPS coordinates), enforces receipt-level phrasing (`Telltale recorded … for the cloud …`, never `"The cloud received/read …"`), and shows the verdict from QNX.

---

## What we learned

- How QNX resource managers (`resmgr_attach`, `iofunc_client_info_ext`) make per-process access control and file-descriptor generation revocation clean and natural in user space.
- Why separating real-time pulse channels (`SCHED_FIFO` 40) from filesystem-writing dispatch threads matters even in a small multi-process system.
- How designing a strict JSON schema contract (`telltale/contract/*.schema.json`) shared between a local mock and live QNX `tt_httpd` catches subtle integration bugs early.
- How honest-scope engineering (clear simulated/emulated labels, allow-list refereeing, and explicit trust boundaries) makes a demo stronger and easier to verify.

---

## What's next for Telltale

- Porting and validating Telltale on supported physical aarch64 hardware, with real GNSS and vehicle interfaces.
- Exploring a dedicated in-car control and protected ledger-key storage.
- Expanding the QNX detector suite with additional receipt-grounded anomaly detectors while keeping raw GPS coordinates out of `/api/facts`.

---

## Built with

- QNX SDP 8.0 (`qcc`, `aarch64le`, Neutrino RTOS microkernel)
- C17 (`resmgr_attach`, `iofunc_*`, `ConnectClientInfo`, `ChannelCreate`, `MsgSend`, `MsgReceive`, `MsgReply`, `MsgSendPulsePtr`, `procmgr_ability`, `procmgr_event_notify`, `ClockCycles`, `SCHED_FIFO`, `slogf`, HMAC-SHA256)
- QEMU (`aarch64` virt) & `mkqnximage`
- TypeScript, Preact, Vite, HTML5, CSS3, Server-Sent Events (SSE), SVG
- Node.js 24+ (contract validator, local mock server, Playwright verification)
- Google Gemini API (optional host-side explainer, default model `gemini-3.5-flash-lite`, counts and fixed labels only, QNX rules fallback)
- SIL OFL 1.1 self-hosted fonts (Barlow, Barlow Condensed, JetBrains Mono)

---

## Honest Scope, Prior Art & Disclosures

- **Simulated inputs & emulated timings:** All GNSS, Bluetooth (BLE), diagnostic-port (OBD), Emergency SOS (simulated), and airbag crash inputs are simulated; 7-day history data is synthetic; all microsecond/millisecond timings are measured in QEMU `(emulated)` and are not hardware or safety claims.
- **Trust model:** The dashboard can request more sharing. QNX holds the request for up to 15 seconds and requires confirmation from its UID-205 console control. Trusted root can run that control.
- **External AI API disclosure:** The video shows QNX rejecting a canned bad answer and accepting an answer generated by the Google Gemini API. The optional host-side Google Gemini API integration defaults to `gemini-3.5-flash-lite`. It sends only counts with fixed fact and placeholder labels. Free-tier prompts may be used by the provider. No provider logos or studio interfaces appear in the UI or video.
- **Prior art:** Built with awareness of prior work in automaker privacy modes, US10531341B1, US12696094, and IETF DULT.
- **Demo video audio:** the narration uses the entrant's own voice; the sound design was synthesised in code. No third-party music is used.
- **Licenses and third-party notices:** Original Telltale code and artwork are released under MIT ([LICENSE](https://github.com/SnappyRon/telltale-qnx/blob/main/LICENSE)). Third-party libraries, self-hosted OFL fonts, and Apache-2.0 QEMU tooling adaptations are credited separately in [THIRD_PARTY_NOTICES.md](https://github.com/SnappyRon/telltale-qnx/blob/main/telltale/web/THIRD_PARTY_NOTICES.md) and [README.md](https://github.com/SnappyRon/telltale-qnx/blob/main/README.md) and retain their own licenses.

AI-assisted development: Telltale was built with AI coding agents (Claude, Codex, Gemini) working under the entrant's direction. The entrant chose the problem and product direction, approved the scope and key decisions, set up and ran the QNX 8.0 targets, reviewed the results, and the demo narration uses the entrant's own voice. The video's 3D opening was rendered procedurally in Blender by an AI agent; it is labelled as an illustration. AI agents wrote most of the code, tests and documentation. The technical claims are backed by on-target tests whose raw logs are committed in this repo.

# AUDIT G0: baseline of milestone M1 on `main`

- **Auditor:** `tt-principal-auditor-claude` (Principal QNX Technical Auditor, charter `docs/ops/AUDITOR.md`)
- **Date:** Dec 5, 2026
- **Scope:** `main` at `19a038c`: `telltale/qnx/` (core M1) and `telltale/web/` (dashboard M1, mock API). In-flight M2 work (`tt/core`, `tt/httpd`) was looked at only for context and is not graded.
- **Method:** I read every core source file, the headers, the Makefile, `deploy.sh`, `run_m1.sh`, both handoffs, both departmental reviews, the contract, the brief, the rules snapshot and the research notes. I rebuilt both halves myself. I did not use a QNX target in this gate, so every on-target claim below rests on the recorded output and is marked **not independently verified on target**.

## Verdict: **PASS WITH ACTIONS**

M1 is a sound, honest baseline. The core is small, careful C that genuinely uses QNX. It has a resource manager with per-I/O kernel credentials, a fixed-priority pulse channel, and message-driven priority inheritance demonstrated with `pidin`. It also has `procmgr_ability` and a fail-closed supervised restart, and the timings are labelled emulated. Nothing found is a blocker for M1.

Three gaps matter, though. The product's two headline promises are not yet backed by the code: **"proof it's really off"** and **"SOS gets location instantly"**. The dashboard's visible numbers come from mock constants. And the "AI" in the judging criterion does not exist yet. The actions below must be planned into M2/G1 and the video script, or the submission will over-claim.

### Independent verification I ran

| Check | Result |
|---|---|
| `tools/qnx-docker.sh 'make -C telltale/qnx clean all'` | exit 0, **0 warnings** under `-Wall -Wextra -Werror`; six aarch64le binaries (`locd gnss_sim crashd tt_client tt_super ttctl`) |
| `npm ci && npm run build` in `telltale/web` | exit 0; `tsc` clean; JS 57.58 kB (19.47 kB gz), CSS 15.12 kB (3.72 kB gz) |
| Mock numbers vs QNX numbers | `mock/server.ts:363` hard-codes `latency_us = 38`; `:373` hard-codes downtime `14` ms. The only real M1 values are **925 µs** and **30 ms** (`test/M1_RESULTS.md:39,51`, emulated) |
| On-target behaviour (A1–A7) | **Not independently verified on target.** I relied on `M1_RESULTS.md` and `T-CORE-1-r1.md`, whose adversarial probes are detailed and consistent with the code I read |
| Repo hygiene | `git status` clean after builds (`build/`, `dist/`, `node_modules/` ignored); no key/secret files tracked; root `LICENSE` is MIT |

## Scorecard (as the project stands on `main` today, 1–10)

| Criterion | Score | Justification |
|---|---|---|
| Technological implementation | **7** | Clean, bounded, error-checked C17. It builds warning-free, and the on-target acceptance suite is real, unedited output. It loses points because nothing is end-to-end yet: there is no `tt_httpd` on main, so the dashboard runs only on the mock. SOS delivery is a 1 Hz poll. The events bus is a JSONL file. |
| Design | **5** | The dashboard is polished and legible at 1080p, with original art and an honest footer. But it is not connected to QNX, it shows mock constants, and the repo README still describes the abandoned "Self-Healing Cockpit". As a "complete, coherent product" it is not there yet. |
| Potential impact | **7** | A real, sourced, specific problem: the NYT/Reuters cases, CA SB 1394, and eCall Art. 6. The honest-scope caveats (TCU-owned GNSS, SIM trackers) are stated. The "why a real-time OS" case is only half made, because the SOS path is not real-time end to end (F-03). |
| Innovation & AI creativity | **5** | The theme is genuinely empty in the field (`competitor-repos-2026-12-04.md`: "None found"), and using a resource manager as a privacy gate is non-obvious. But there is no AI at all yet. The "AI discovery" storyboard step is a `>= 10` threshold in the browser (`src/historyAnalysis.ts:48`). |
| Best Use of QNX-specific Technologies (bonus) | **7** | These parts are native and essential: the resmgr with `ConnectClientInfo` on every open, read and write (this defeats fd passing; reviewer probe `fd_escalate`), the `_NTO_CHF_FIXED_PRIORITY` crash channel at 40, priority inheritance shown live (`15f` after a FIFO-15 read), `procmgr_ability` deny+lock, and `MsgSend` with `TimerTimeout` for GNSS. These parts are superficial: the supervisor (plain fork/exec/waitpid), file-based event IPC, the SOS poll, and no security policy (`secpol`). |

## Findings

Severity is BLOCKER / MAJOR / MINOR. "Carried" means the issue is already tracked in `T-CORE-2.md` and claimed fixed on `tt/core` (not verified by me; it will be re-checked at G1).

### Carried from T-CORE-1-r1 (still open on `main`)

| ID | Sev | Where | Status |
|---|---|---|---|
| C-F1 | MAJOR | `telltale/qnx/src/locd.c:172-177`: `stat()`/`ls /dev/location*` by root/uid 200 gets `EACCES` and logs false `unknown-app` refusals | Claimed fixed on `tt/core` `483206c`; **must be shown fixed at G1**, because the video plans `ls /dev/location*` (COMPLIANCE C7) |
| C-F2 | MAJOR | `locd.c:475-479`: `tt_store()` file I/O runs in the FIFO-40 thread **before** `atomic_store(&sos_deadline)` and `ClockCycles()` | Claimed fixed on `tt/core` (30–49 µs after, emulated). The 925 µs in `M1_RESULTS.md` includes filesystem I/O and must not be quoted as pulse latency |
| C-F3/F4/F5 | MINOR | discreet revocation, child stdout to root log, prefix-only verify / SMP `ClockCycles` | Tracked in T-CORE-2 Part A |

### New findings

**G0-01 · MAJOR · "Proof it's really off" is not provable from the ledger**
- **Where:** `telltale/qnx/src/locd.c:120-149` (`change_mode()` writes no receipt), `src/ledger.c:62-104` (verifies a prefix only), `src/locd.c:79-91` (refusals go only to `events.jsonl`, which is unsigned).
- **Evidence:**
  - The signed ledger contains only disclosures. Turning Unfollow on, every refused cloud attempt and every mode loosening leave **no signed trace**.
  - So the "proof" is proof by absence. But absence cannot be distinguished from tail truncation. `tt_verify()` returns `ok` for any line prefix, including an empty file. The reviewer showed this (T-CORE-1-r1 F5.1), and on `main` nothing persists an expected entry count.
  - The tagline and the brief ("get proof it's really off") therefore over-claim what M1 delivers.
- **Correction:**
  - (1) In `change_mode()`, after the mode is persisted, append a receipt `seq|ts|driver|mode|unfollow|discreet|sharing`. Use the existing `tt_receipt()`; the line format is unchanged, so this is no contract change. Do it *before* loosening takes effect, as the existing ordering rule requires.
  - (2) Coalesce cloud refusals into one signed receipt per lease window, for example `cloud|refused|n=18`, reusing the lease machinery in `cover_disclosure()`.
  - (3) Land the persisted entry count (A-m2 on `tt/core`) so truncation is detected.
  - (4) The dashboard then shows a signed statement: "Unfollow ON at 22:07:47 (receipt #N) → 0 cloud disclosures, 18 refusals since".
- **Owner:** Core (1–2), Web (4), Captain (approve the receipt kinds in §4).

**G0-02 · MAJOR · The SOS "instant" release is a flag flip; the SOS client learns of it up to 1 s later**
- **Where:**
  - `src/locd.c:459-491`: the latency is measured from the crashd `ClockCycles()` stamp to `atomic_store` of the deadline.
  - `src/clients.c:118-155`: the SOS client polls `read()` once per second (`tt_sleep_ms(1000)` at `:151`).
  - `src/locd.c:334-346`: the first SOS read after release also pays a receipt `fsync`.
  - `web/src/components/SosGuardianPanel.tsx:64-70` shows "Pulse → SOS Release Latency".
- **Evidence:** No code path delivers the location to the SOS process when the pulse arrives. End-to-end crash → SOS-has-coordinates is between about 0 and 1000 ms plus an fsync, and it is not measured anywhere. A judge who reads `clients.c` will see the poll. The brief's "A crash pulse releases exact location to SOS instantly" is not what is measured.
- **Correction (QNX-native, ~0.5–1 day):**
  - Make the SOS client **reply-blocked** on `locd`. In `read_location()`, when `client == SOS && !sos_released()`, save `ctp->rcvid` (one slot) and return `_RESMGR_NOREPLY`.
  - In `release_sos()`, after the atomic store, `MsgReply()` that rcvid with the current fix. Any thread may reply.
  - Stamp `ClockCycles()` in the client on return and report **crash sensor → SOS process holds coordinates** end to end, labelled emulated.
  - Handle the receipt for this release asynchronously, after the reply, or pre-write an "SOS armed" receipt. Also handle `_IO_CLOSE`/unblock for the parked rcvid (`_NTO_CHF_UNBLOCK` semantics via `iofunc_unblock_default` or a custom unblock handler).
  - Until this lands, the UI and video must say "pulse → SOS release flag (in locd)", not "SOS gets location".
- **Owner:** Core; Web (label).

**G0-03 · MAJOR · Dashboard numbers come from mock constants, including a "measured" comment that is false**
- **Where:**
  - `telltale/web/mock/server.ts:362-363` (`// Measured pulse -> SOS release latency ... const latencyUs = 38;`) and `:373` (`lastRestartMs = 14`).
  - `mock/server.ts:125-127` (the "47 overnight checks" is a hand-picked `[11,12,12,12]`).
  - The screenshots `screenshots/06-*.png` and `08-*.png` display "38 µs (emulated)" and "14 ms (emulated)".
- **Evidence:** The only real M1 measurements are 925 µs and 30 ms (`test/M1_RESULTS.md:39,51`). 38 µs predates the F2 fix and does not trace to any recorded run on `main`. The web reviewer accepted it as "reproduces" (T-WEB-1-r1 W5), but it reproduces only because it is a constant. The 47-record week is synthetic, yet the UI labels it "Account access log (7D)" with no "synthetic" marker. Contract ruling R6 requires `"synthetic":true`.
- **Correction:**
  - (1) Change the mock comment to `// Placeholder, not a measurement` and set the values to `null`, so the UI shows "Released (emulated)", or to a value copied from a dated `M*_RESULTS.md` line with the file referenced.
  - (2) Show a "synthetic week" tag on the access-log card whenever `/api/history` says `synthetic:true`.
  - (3) Rule: **no screenshot from the mock goes into the README, Devpost or video**. Record only from `tt_httpd` on QNX (COMPLIANCE B3).
- **Owner:** Web (1, 2), Captain (3).

**G0-04 · MAJOR (G1 entry condition) · The HTTP control plane can loosen privacy with no authentication**
- **Where:**
  - Contract `telltale/ARCHITECTURE.md` §4 (`POST /api/control unfollow_off`).
  - The in-flight `tt/core:telltale/qnx/src/tt_httpd.c:1543` binds `INADDR_ANY`, and a search of that file found no Origin, Host, token or Content-Type checks.
- **Evidence:**
  - The product's own premise (SB 1394) is that only the driver *in the car* can re-enable sharing.
  - As designed, any host that can reach :9090 can POST `unfollow_off`, and so can any web page open in the driver's browser. A cross-site `fetch` with `mode:'no-cors'` and a `text/plain` body is a CORS "simple request" with no preflight.
  - `GET /api/ledger` exposes the disclosed-location history to any network peer.
  - The QEMU forward is bound to 127.0.0.1 (`tools/qemu/run.sh:28`), which limits demo exposure but not the design.
- **Correction (2–4 h):**
  - In `tt_httpd`, require `Content-Type: application/json` on POST.
  - Reject a POST whose `Origin`/`Host` is not the server's own.
  - Require a per-boot random token. `tt_super` prints it on the QNX console and the page receives it via a `?t=` bootstrap.
  - Make **loosening** actions (`unfollow_off`, and `unfollow_discreet` when coming from unfollow) require an in-car confirmation, e.g. `ttctl confirm` on the QNX console, or a second message on the `tt_super` channel from a uid that only the console has.
  - This turns a weakness into a demo line: "re-enabling tracking cannot be done remotely".
- **Owner:** Core (impl), Captain (contract note in §4).

**G0-05 · MAJOR (competitiveness) · No AI exists; one judging criterion is literally "Innovation & AI Creativity"**
- **Where:** No `telltale/ai/` on main. The "AI discovery" storyboard (`screenshots/02-ai-discovery.png`) is `analyzeHistoryRecords()` (`web/src/historyAnalysis.ts:15-49`, flag at `>= 10`).
- **Evidence:** The research notes (`docs/research/qnx-hackathon-winners.md` §5, item 2) say 2026 winners ran intelligence on QNX and validated the LLM's output against deterministic numbers. An LLM that only paraphrases mock data would read as bolted on.
- **Correction:**
  - Put the deterministic detectors on QNX in C. They should emit facts with receipt seqs: BLE tag co-occurrence over N trips and D days; overnight parked cloud reads; OBD requester uid and PID rate.
  - The Claude-based detective consumes `/api/*` and writes the plain-English explanation and safety-plan note, citing receipt numbers.
  - A validator rejects any AI statement whose number does not match the QNX facts.
  - Never label a threshold as "AI" in UI or video text.
- **Owner:** AI + Core (detector facts), Captain (scope).

**G0-06 · MINOR · The HMAC "proof" proves less than the copy implies**
- **Where:** `src/tt_super.c:50-76` (key generated on the device), `src/common.c:119-133` (root-only key), `src/ledger.c:16-32`.
- **Evidence:** The key is symmetric and sits next to the ledger. Anyone with root, which includes the carmaker software stack in the threat model, can rewrite and re-sign the whole chain. Verification requires the signing key, so the verifier could also forge. What the chain proves is that nothing *without the guardian's key* (any non-root process, an offline edit of the file) altered or reordered receipts.
- **Correction:** Use exactly that wording in the README and video: "tamper-evident against anyone without the guardian key". Avoid "cryptographic proof" toward third parties.
  - Optional (small): show the chain head (entries + last MAC prefix) as a "receipt fingerprint" the driver can photograph. A later truncation or rewrite is then detectable against it.
  - Do not attempt asymmetric signatures in C this late.
- **Owner:** Captain (wording), Web (fingerprint display).

**G0-07 · MINOR · The receipt-lease policy contradicts "a receipt of every disclosure"**
- **Where:** `src/locd.c:47-57, 262-288` (one receipt covers up to 30 s; only the first position is recorded); `docs/strategy/telltale-brief.md` §"What Unfollow does" item 5; the mock ledger writes one row per disclosure (`mock/server.ts`, around `:263`), so screenshots look denser than QNX will.
- **Evidence:** The lease design is sound and honestly documented in `HANDOFF.md` §4. But the brief and the likely voice-over say "every disclosure".
- **Correction:** Say "a signed receipt before any location leaves the car, renewed every 30 s per recipient". Make the mock emit leases the same way, so the UI matches QNX.
- **Owner:** Captain (copy), Web (mock fidelity).

**G0-08 · MINOR · Blocking file I/O in the single resmgr dispatch thread**
- **Where:**
  - `src/locd.c:444` (`tt_store(TT_FIX_FILE)`: open, write, close and rename on every 1 Hz fix).
  - `src/ledger.c:155` (`fsync` in the read path via `cover_disclosure()`).
  - `src/locd.c:675-686` (one dispatch thread).
- **Evidence:** A FIFO-35 SOS read that arrives while the thread is inside a cloud/insurer receipt `fsync` (running at the sender's priority 10) waits for it. Whether QNX boosts a *busy* server thread for a higher-priority sender on this channel was **not verified**. Either way the SOS read's worst case includes a filesystem flush.
- **Correction:**
  - Cache the last fix in memory and persist it at most every 10 s, or only on ignition-off.
  - Use `resmgr` thread-pool attributes (`thread_pool_create` with 2 threads), or serve SOS ahead of the receipt write as in G0-02.
  - Measure SOS read latency with a concurrent receipt fsync once, and label it emulated.
- **Owner:** Core.

**G0-09 · MINOR · The tamper demo flips a hex digit of a MAC, not data**
- **Where:** `telltale/qnx/test/run_m1.sh:169-189` (byte at `mac_offset`).
- **Evidence:** Correct, but it is the least convincing edit for a judge. The reviewer separately showed that line deletion is detected (T-CORE-1-r1 A6).
- **Correction:** For `tamper_demo` and the video, edit a **payload**: change a cloud row's coordinates, or delete the cloud receipt that followed "Unfollow off". Show that `bad_entry` points at it. Keep the MAC-flip as a unit test.
- **Owner:** Core.

**G0-10 · MINOR · "Kernel Refusal" wording is technically wrong for QNX**
- **Where:** `telltale/web/src/components/XRayStage.tsx:184`.
- **Evidence:** The refusal is made by `locd`, a user-space resource manager, based on kernel-supplied credentials. On a microkernel that distinction *is* the story. A QNX judge will notice the error.
- **Correction:** Use "Guardian refusal (kernel-verified uid)".
- **Owner:** Web.

**G0-11 · MINOR · Superficial QNX spots that must not be claimed as QNX features**
- **Where:**
  - `src/tt_super.c` throughout: fork/execv/waitpid/sigtimedwait, identical on Linux.
  - `src/events.c` and `TT_EVENT_FILE`: the inter-process event bus is an appended JSONL file.
  - `src/clients.c:151`: a sleep-poll.
- **Correction:**
  - In the README's QNX-API table, list only the native items. Describe `tt_super` as "POSIX supervisor; the QNX part is that the restarted component is a user-space device driver (resource manager) restarted without a reboot".
  - Optional, cheap: use `posix_spawn` with QNX `posix_spawnattr_setxflags`/`setrunmask`, or `procmgr_event_notify`. Low priority.
- **Owner:** Captain (README), Core (optional).

**G0-12 · MINOR · Refusal events are unbounded and attacker-driven**
- **Where:** `src/locd.c:79-91`, `:174-176`, `:301-304`.
- **Evidence:** Every refused open or read by any local uid appends a line. The dormant SOS logs one each second, and a noncompliant client logs one per attempt. `events.jsonl` has no cap on `main` (ruling R5 adds a 1 MB rotation in M2).
- **Correction:** Rate-limit refusal events per (client, reason) to one per second, with a count field. Confirm R5 at G1.
- **Owner:** Core.

**G0-13 · MINOR · Repo coherence for judges**
- **Where:** `README.md:1-10` ("QNX Self-Healing Digital Cockpit"); `CLAUDE.md` architecture section; `telltale/qnx/Makefile:16-17` builds `../../qnx_core/src/sha256.c`; legacy `qnx_core/`, `mac_cockpit/`, `ai_copilot/`, `playground/`.
- **Evidence:** A judge cloning the repo first meets a different project, and Telltale silently depends on it.
- **Correction:**
  - Copy `sha256.c` into `telltale/qnx/src/` (it is original MIT code, and its HMAC was verified against `openssl` by the reviewer).
  - Rewrite `README.md` for Telltale at G4.
  - Move legacy directories under `archive/` with a one-line note, or delete them before the repo goes public.
- **Owner:** Captain.

## Judge's view

**Strongest moments (lead with these):**
1. **Revocation of an already-open handle.** The cloud app holds an open fd, the driver taps Unfollow, and the next `read()` fails with `EACCES`. It stays revoked even after sharing returns, and it survives `fork()` (fd passing). This is the clearest "the OS enforces it, it's not a promise" moment, and it is real (A2).
2. **Priority inheritance made visible.** `pidin` shows `locd` at `15f` after a FIFO-15 read and the crash thread pinned at `40f`. This is rare in the field ("Deep QNX-specific APIs: Weak" among past winners), and it is real (A7).
3. **Kill the guardian.** `slay -s KILL locd` leads to a restart in about 30 ms (emulated). Unfollow is restored before anyone is served, and SOS stays released. This is a microkernel story: a device driver was restarted without a reboot.
4. **An empty, human theme.** Car anti-stalking, backed by real cases and statutes, with careful honest scope.

**Weakest moments (a demanding judge will probe these):**
1. "SOS instantly": the code polls at 1 Hz (G0-02).
2. "Proof it's off": nothing in the signed log says it was off (G0-01).
3. Numbers on screen that do not match the repo's results files (G0-03). Judges compare the video to the repo.
4. "AI discovery" that is a threshold (G0-05).
5. A demo where anyone can POST `unfollow_off` contradicts the SB 1394 narrative (G0-04).
6. Today the dashboard is not fed by QNX at all. G2 integration is the single biggest risk to the Design score.

## Top 5 improvements, ranked by impact ÷ effort

| # | Improvement | Impact | Effort | Owner |
|---|---|---|---|---|
| 1 | **Signed mode receipts + a "since Unfollow" proof card** (G0-01 steps 1, 2, 4). This makes the tagline true with the existing ledger code and no format change. | High (tagline, Design, Impact) | ~3 h Core + 2 h Web | Core, Web |
| 2 | **Real numbers only**: strip the mock constants, add a synthetic label, and record video only from QNX (G0-03). This removes the largest credibility risk. | High (judges compare video to repo) | ~1 h | Web, Captain |
| 3 | **SOS reply-blocked delivery with end-to-end µs** (G0-02). It shows QNX Send/Receive/Reply semantics as the safety mechanism and gives the demo one honest, impressive end-to-end number. | Very high (Tech + QNX bonus + Impact) | ~0.5–1 day | Core |
| 4 | **"Tracking can't be re-enabled remotely"**: Origin/Content-Type/token checks plus in-car confirmation for loosening (G0-04). A security fix that becomes a narrative beat. | High | ~3–4 h | Core, Captain |
| 5 | **Grounded AI detective**: deterministic detectors in C on QNX that emit facts with receipt seqs, then Claude explains and a validator checks every number (G0-05). | Very high (a whole criterion) | ~1.5 days | AI, Core |

Cheap extras that are not in the top 5: a payload-edit tamper demo (G0-09, ~1 h); the "Kernel Refusal" wording fix (G0-10, 5 min); a split-screen QNX console with `pidin` during the restart and priority beats (video only).

## Not verified in this gate
- Every on-target behaviour (A1–A7). I relied on `test/M1_RESULTS.md` and `T-CORE-1-r1.md`; I used no QNX emulator.
- Whether the C-F1…F5 fixes on `tt/core` work (G1 scope).
- Whether QNX boosts a busy resmgr thread for a higher-priority sender on this channel (G0-08).
- `procmgr_ability(... PROCMGR_ADN_ROOT|PROCMGR_AOP_DENY|PROCMGR_AOP_LOCK|PROCMGR_AID_EOL)` denying *all* remaining root abilities: consistent with my reading of the docs, but I did not check it with `pidin` on the target.

# In-car confirm: the canonical workflow (product, demo, mock)

- **Author:** `tt-deputy-architect-claude`
- **Date:** Dec 6, 2026
- **Status:** advice. Untracked.
- **Basis:** read on `main` @ `0b222ca`:
  - `locd.c` (`request_loosening`, `request_obd_unblock`, `confirm_pending`, `confirm_obd`, `log_confirm_refusal`, the open/write gates on `/dev/location-confirm`);
  - `ttctl.c` (`confirm`, `as`, `reset`);
  - D8;
  - `DEPUTY-CONFIRM-UX.md`;
  - `tools/qemu/run.sh` (the QEMU console is `-serial mon:stdio` in the terminal that booted QNX).

  I used no targets. Items marked *(not verified)* need a target check.

**Rule (D8):** anything arriving over the network can only ask to loosen privacy; only the in-car control (kernel-verified uid 205) can grant it. Tightening and blocking are instant. Navigation is never gated.

## 1. Final product workflow (what the submission claims and shows)

### 1.1 Surfaces

| Surface | Stands for | Identity at QNX | Can do |
|---|---|---|---|
| **Screen** (browser, served by `tt_httpd`) | The driver's display **or** a phone: both arrive over the network service | uid 200 (`tt_httpd`) | Tighten instantly; block a device; **request** a loosening; cancel a request |
| **QNX console** (`ttctl confirm`) | The **in-car confirm button** (demo stand-in) | Runs as root, drops to **uid 205** before opening `/dev/location-confirm` | **Grant** the held request (one seq) |
| **QNX X-ray** (browser view) | The explanation of the above | read-only | Shows the gate, the held request, the uid-205 path, receipts and refusals |

### 1.2 Mode loosening (Unfollow → Discreet or Sharing; Discreet → Sharing)

| t | Who / where | What happens in QNX | Screen shows | X-ray shows | Signed receipt |
|---|---|---|---|---|---|
| 0 | Driver taps **Sharing** on the Screen | `tt_httpd` writes `unfollow off` to `/dev/location-ctl`. `locd` calls `request_loosening()`, **the mode does not change**, and a 15 s timer→pulse is armed | Headline "Still cut off while your request waits"; panel "Resume sharing requested · Press the in-car confirm button…"; chip "Waiting for in-car confirmation"; static "expires by itself after 15 s" (**no countdown**, D8) | Gate "1 request held"; a dashed cyan path `hmi_button · uid 205 → /dev/location-confirm → locd` | `driver\|mode-request\|sharing` (seq N) |
| 0 | — | **[queued, tt/r3 item 7]** `locd` prints one console line: the request, seq N, "run `ttctl confirm`", expires in 15 s | — | — | — |
| ≤15 s | Driver presses the in-car button (`ttctl confirm` on the console) | `ttctl` drops to uid 205, reads `pending mode=sharing seq=N remaining_ms=…`, writes `confirm N`. `locd` checks the kernel uid at open **and** at write, then `change_mode(sharing)` | Pending panel clears; mode = Sharing; the carmaker-app tile goes exact | The `mode_request committed` event; the receipt strip shows confirm + mode | `in-car\|mode-confirm\|sharing:N`, then `driver\|mode\|sharing` |
| — | Console | `ttctl` prints "in-car confirm: switch to sharing (request seq=N, … ms left)" and "committed: mode=sharing" (+ the queued outcome line) | — | — | — |

### 1.3 OBD unblock (G1-C6, the same rule)

| t | Who / where | QNX | Screen | X-ray | Receipt |
|---|---|---|---|---|---|
| 0 | Driver taps **Unblock** on the port-device alert | `request_obd_unblock(271)`; the device **stays blocked** | `{"ok":true,"pending":true}` → "Unblock requested · Press the in-car confirm button…" | `obd_request held` | `driver\|obd-unblock-request\|uid-271` |
| ≤15 s | `ttctl confirm` on the console | `confirm_obd()`: `locd` (root) writes `unblock 271` to `/dev/obd` | Device status → flagged | `obd_request committed` | `in-car\|obd-unblock-confirm\|uid-271` |

### 1.4 Failure paths

| Case | Behaviour (code) | Screen | Receipt / event |
|---|---|---|---|
| **Expiry** (no confirm within 15 s) | The timer pulse runs `end_pending("expired")` and the stricter mode stays | The panel clears with "Request expired. Nothing changed." (wording task W-3) | `guardian\|mode-expired` (or `obd-unblock-expired`); `mode_request expired` |
| **Cancel** (Screen "Cancel request", or `ttctl cancel`) | `end_pending("cancelled")` | The panel clears | `driver\|mode-cancel`; event `cancelled` |
| **Confirm from the wrong uid** (`ttctl as 200 …/ttctl confirm`, or uid 220, or a root process that does not drop) | `open()` of `/dev/location-confirm` → **EACCES** (`locd.c:741-746`). A passed-on fd is re-checked at write (`:1123`) | No change; the request stays held | **One** signed `uid-200\|confirm-refused` per request (bounded) + a `refusal{client:"uid-200", reason:"not-in-car"}` event for every attempt |
| **Stale confirm** (`ttctl confirm 41` while 42 is held) | `ESTALE`; nothing commits | — | — |
| **Second mode request while one is held** | Same target → no-op, keeps the seq. Different target → the old one is cancelled (superseded), and a new request + seq is created | The panel shows the new target | `mode-cancel` then `mode-request` |
| **Mode request while an OBD unblock is held** (or the reverse) | `EBUSY`: one held request at a time | Gap W-4: it shows an error toast today *(not verified)* | — |
| **Tightening while held** | Unfollow/Discreet apply instantly. A held *mode* request is cancelled; a held *OBD* request is untouched | Instant | `mode-cancel` (mode case) |
| **`locd` crash or restart while held** | The pending request is in memory only, so it is **dropped** (fail-closed). The mode is restored from the **signed** ledger (`reconcile_mode`). No outcome receipt is written: the ledger shows a request with no outcome, which an auditor reads as "never granted" | The panel must clear on `guardian_restart` or the state resync. Gap W-5 *(not verified)* | `guardian_restart{mode_restored:"unfollow"}` |
| **SOS (crash) while held** | Independent. The crash thread releases exact location to SOS; mode and pending are unchanged | SOS card; the request stays visible | the usual SOS receipt |
| **`reset_demo`** | Signs `demo-reset`, then a **held** request to Sharing (C2) | Pending panel | `driver\|demo-reset`, `driver\|mode-request` |

**Never claimed:**
- a physical button (the demo uses a console);
- "only the driver" (root is trusted; anyone in the car can press);
- protection against coercion;
- a trusted path through `tt_httpd`.

**Claimed:** *"Turning tracking back on can't be done from a phone or the internet; it needs a control inside the car. QNX checks the identity of that control at the kernel level."*

## 2. Demo and video workflow

### 2.1 Layout (1920×1080 recording)

| Region | Size | Content |
|---|---|---|
| Left | 1280×1080 | Browser at `http://localhost:9090/` (Screen view; press `X` for the X-ray) |
| Right top | 640×620 | **QEMU console terminal**, the one that ran `tools/qemu/run.sh`, titled "In-car button (QNX console)". Font ≥ 18 pt, dark theme |
| Right bottom | 640×460 | Optional second terminal, `tools/qemu/ssh.sh`, for `pidin`. Leave it out of the confirm beat |

**Use the QEMU console window, not SSH, for `ttctl confirm`.** The queued `/dev/console` prompt appears there *(not verified: which device `/dev/console` maps to in the qemu-virt image; check that the line appears in the run.sh terminal)*. Then the prompt and the answer are in one window.

### 2.2 Pre-flight (before each take)

1. `ttctl reset` in the console. This signs `demo-reset`, and its held "Sharing" request is then confirmed or left to expire.
2. `ttctl mode unfollow` (tighten, instant), or tap Unfollow on the Screen.
3. Wait 16 s, so no held request remains. `cat /dev/location-confirm` as uid 205 should print nothing pending *(it prints the pending line when one exists)*.
4. Clear the console with `clear` and type `ttctl confirm` **without pressing Enter**.
5. The Screen is in the Unfollow state; the proof card is visible.

### 2.3 Script, beat "Turning it back on" (about 8 s, plus 6 s for the refused confirm)

| t | Action | Window | Narration |
|---|---|---|---|
| 0.0 | Click **Sharing** on the Screen | Browser | "Turning tracking off is instant. Turning it back on…" |
| 0.5 | Screen: "Still cut off while your request waits"; the console prints the request line | both | "…can't be done from a phone or the internet. The screen can only ask." |
| 3.0 | **Refused-confirm beat (optional, strong):** in the second terminal, `ttctl as 200 /data/telltale/ttctl confirm` → "Permission denied". Press `X`: the X-ray shows the refusal `uid-200 · not-in-car` | SSH + browser | "Even the dashboard's own service, uid 200, is refused. QNX checks who is pressing, in the kernel." |
| 6.0 | Press Enter on the pre-typed `ttctl confirm` | Console | "Only the in-car control, here the QNX console standing in for a button, can grant it." |
| 6.5 | Screen flips to Sharing; the X-ray receipt strip shows `in-car · mode-confirm` | Browser | "And the car keeps a signed receipt of who allowed it." |

Everything must finish well within 15 s. If a take runs long, let the request **expire on camera**: that is a valid, honest beat ("nothing changed").

**OBD unblock:** the same shape. Tap Unblock → held → `ttctl confirm` → flagged. Record it only if time allows; a mention in the voice-over is enough ("the same rule applies to unblocking a device").

### 2.4 Between takes
Run `ttctl reset`, then `ttctl mode unfollow`, then wait 16 s. Refusal receipts are bounded (one per request), so takes don't pollute the ledger much. Never edit `state` by hand.

## 3. The mock's role

**Recommendation:** add a **mock-only "In-car button (MOCK)"** control, rendered **outside** the Screen.
- It is a separate strip styled like a console, labelled "Mock car console. Not QNX: on real QNX this is `ttctl confirm` on the QNX console".
- It is visible **only when `source === "mock"`**.
- It calls a **mock-only route** (`POST /mock/in-car-confirm`), never `/api/control`, so the contract and `tt_httpd` gain nothing.

**Why not refuse:**
- Judges without QNX would see "requested", then an expiry, and conclude it is broken. That is what confused the Operator on `localhost:8080`.
- The MOCK badge plus the separate console-styled strip keeps it honest.

**Also add:** when `source === "mock"` and a request is held, the pending panel shows one line: "Mock data: no QNX console is connected."

**Guard:** a contract test asserting that `tt_httpd` answers 404 for `/mock/*` and that the Screen never renders the strip when `source === "qnx"`.

## 4. Gaps → tasks

| # | Gap | Task | Owner | Size |
|---|---|---|---|---|
| C-1 | The console is silent when a request is held (queued in tt/r3 item 7) | **Keep it, with constraints:** (a) open `/dev/console` **once at start, `O_WRONLY\|O_NONBLOCK\|O_NOCTTY`**, while still root and before the ability drop; (b) one `write()` **after the reply** to `tt_httpd`, dropping the line on EAGAIN, never retrying or blocking (a flow-controlled serial console must not stall `locd`'s dispatch thread, which serves every client); (c) **no** `/dev/console` write from the FIFO-40 crash thread; (d) also `slog2f` the same line, because slogger2 is the QNX-native log and judges may run `slog2info`. The console line is the *prompt*, the slog is the *record*; the ledger stays the proof. Wording: `[Telltale] Turn tracking back on (sharing)? Request #N. In-car button: ttctl confirm  (expires in 15 s)` and `[Telltale] Request #N confirmed by in-car control (uid 205)` / `expired, nothing changed` / `cancelled` | tt-ai-explainer-kilo (tt/r3), reviewed by Core | S (1–2 h) |
| C-2 | `ttctl confirm` output is fine, but a refusal prints only a bare `perror` | `ttctl confirm` run as non-root (uid ≠ 205) prints "refused: only the in-car control (uid 205) can confirm" | Core | XS |
| C-3 | `ttctl as 200 …` requires the full path | Document the exact command in HANDOFF/README (`ttctl as 200 /data/telltale/ttctl confirm`) | Core | XS |
| W-3 | The expiry outcome may not be stated on the Screen | On `mode_request{expired}`, show a 4 s transient: "Request expired. Nothing changed." (no nag) | Web | XS |
| W-4 | The `EBUSY` path (mode request while an OBD unblock is held) | Show "Another request is waiting for the in-car button" | Web | XS |
| W-5 | A stale pending panel after a `locd` restart | Clear `pending` on `guardian_restart` and on the resync from `/api/state` (verify on target) | Web | XS |
| M-1 | The mock dead-ends | §3: a mock-only in-car button strip + a `/mock/in-car-confirm` route + the guard test | Web | S |
| V-1 | The video layout | §2 layout and pre-flight in `docs/` demo script; a rehearsal on target C | Captain | S |
| R-1 | README | A "How to confirm in the car" section with the exact commands and the never-claim list | Captain | XS |

---
## Errata from the Principal Auditor's claims check (Dec 6; `docs/audits/AUDIT-confirm-workflow.md`), binding
- **§1.4 corrected:** if `locd` restarts while a **mode** request is held, it signs `guardian|mode-expired` and emits `mode_request expired` (locd.c:1802-1828). "No outcome receipt" is true only for a held **OBD unblock**.
- **Reset between takes:** `ttctl reset` as root fails (tt_super accepts reset only from uid 200, tt_super.c:529). Use `/data/telltale/ttctl as 200 /data/telltale/ttctl reset`. Always use full paths.
- **Wording (replaces D8's "phone or the internet"):** "Turning tracking back on needs the in-car button, so it can't be done through the car's app or web service." Add **"root access"** to the never-claim list: root (e.g. SSH as root) is trusted and can confirm.
- **Narration:** not "QNX checks in the kernel", but "QNX's kernel vouches for who is asking; the guardian refuses anyone but the in-car control."
- **Video timing:** feasible. The confirm lands about 6.5 s after the click; fix the "8 s plus 6 s" heading so it matches the table. Risks: QEMU connection reset, window switches.
- **Console notice constraints (added to tt/r3 item 7):**
  - one bounded `write()`, no stdio;
  - the same non-blocking path for the expiry line (priority-25 timer pulse);
  - "after the reply" needs a real mechanism, or else state that a single non-blocking write before returning is acceptable;
  - rate-limited;
  - never coordinates;
  - slog2 registered before dropping privileges;
  - O_NONBLOCK on the QEMU console must be verified on target.

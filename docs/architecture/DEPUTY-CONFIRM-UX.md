# Deputy: "Why does turning sharing back on say *requested*?" (confirm UX)

- **Author:** `tt-deputy-architect-claude`
- **Date:** Dec 6, 2026
- **Status:** advice for the Operator's decision. Untracked.
- **Read:**
  - `ARCHITECTURE.md`;
  - `CAPTAIN-DECISIONS-D0.md` (C1, D6, G1-C6);
  - `DESIGN-SPEC.md` §5 and the F-05 data-binding table;
  - `telltale/design/screens/build/Driver-Pending.png`;
  - ADR-0017.

I made no code or target changes.

## 0. The framing needs one correction

The question assumes that the browser page *is* the car's screen, and that the problem is a UX contradiction. The real issue is an **architectural fact the UI currently hides**: this screen reaches QNX through a network service (`tt_httpd`, TCP :9090). In our demo that service really is reached from outside the guest, through QEMU's forwarder from the Mac.

QNX can tell *which process* writes to `locd`, by kernel uid. It cannot tell *where a human tapped*. A phone app or a website that gets past the Host/Origin checks looks exactly like the centre screen at that boundary.

So the honest statement is not "the driver must confirm their own tap". It is:

> **Anything that arrives over the car's network service can only *ask* to re-enable tracking. Only a control wired to the car can grant it.**

This is also the point of the product. In the NYT case in our brief, the abuser held the *owner app*. The danger is a loosening that arrives from a screen the abuser controls.

The friction is also narrow. **Three of the four privacy actions are instant from the screen:**
- Unfollow on (tighten);
- Discreet from Sharing (tighten);
- blocking a device.

Only the two loosenings (back towards Sharing, and `obd_unblock`) are held. Navigation is never gated, because it never leaves the car.

## 1. Option A (reframe and reword, no QNX change): honest and coherent, with three wording fixes

A is honest **if** the UI stops claiming that the page is the trusted car screen. Asking for a second step on a safety-relevant setting is a familiar pattern: a physical control for the action that matters.

**Exact wording:**

| Where | Now (Driver-Pending.png) | Proposed |
|---|---|---|
| View toggle | "Driver \| QNX X-ray" | **"Screen \| QNX X-ray"**. Footer chip: **"Screen = what the driver's display or phone shows (simulated in a browser)"** |
| Pending headline | "Still cut off while your request waits" | Keep it |
| Pending sub-line | "Nothing changes until you confirm in the car." | **"Turning tracking back on needs the in-car button, so it can't be done from a phone or the internet."** |
| Pending panel title | "Resume sharing requested" | Keep it |
| Pending body | "Confirm on the car console to resume…" | **"Press the in-car confirm button to resume. Until then Unfollow stays on."** Small grey line: **"Demo: the QNX console stands in for the in-car button."** |
| Chip | "WAITING FOR IN-CAR CONFIRMATION" | Keep it |
| Mode buttons | "Sharing · REQUESTED · WAITING" | Keep it. Add a lock glyph and the tooltip "Needs the in-car button" on Sharing and Discreet *when coming from Unfollow* |
| X-ray | `hmi_button · uid 205 → /dev/location-confirm` | Keep it: this is where the judge sees *why* |

**Should "Driver view" be split into a car screen and a companion app?**

No. That doubles the UI and the video beats for no truth gain: both would be untrusted HTTP clients, and both would show "requested". Rename the view to **"Screen"** and state, once, that it could be the centre display *or* a phone. That is exactly the point.

**Video:**
- One 6–8 s beat in split screen: tap "Resume sharing" → "requested" → cut to the QNX console `ttctl confirm 194` → the screen flips to Sharing, and the X-ray shows `in-car|mode-confirm`.
- Voice-over: *"Turning tracking off is instant. Turning it back on can't be done from a phone or the internet: Telltale asks for a control inside the car."*

## 2. Option B: is there a cheap, honest variant?

**Trusting the browser is not possible honestly.** Every browser request reaches QNX through the same network service. Any "local-only" HTTP channel would be a label, not a fact, because in our setup *all* browser traffic comes in from outside the guest. Claiming otherwise would be the kind of over-claim the rules (B3) and our ADRs forbid.

**The honest variant (B-lite)** is a **native in-car control process on QNX**:
- a small `tt_hmi` (uid 205) running on the QEMU console, as a line-mode "steering-wheel/HMI" panel with keys 1/2/3 for the modes;
- it sets the mode **directly**: `locd` accepts `set sharing|discreet|unfollow` from uid 205 on `/dev/location-confirm` and commits immediately, with a signed `in-car|mode` receipt;
- the browser stays the network screen and keeps "requested".

**Cost:**
- About 120 lines for `tt_hmi` and about 40 lines in `locd` (a new command, reusing `change_mode`).
- `run_c1.sh` cases.
- One review (Kilo) plus an Auditor spot-check.
- About **0.5 day of Specialist time plus about 0.5 day of review**, inside the Dec 11 freeze, but it competes with T-AI-2/T-WEB-5.

**What it buys:**
- A one-step in-car path, and a clearer "two channels" story.
- It does **not** remove "requested" from the browser, which is what the Operator asked about. It also still runs on the console, so the optics are nearly the same as A.

## 3. Recommendation: A now. B-lite only as a stretch after T-AI-2, and only if the video wants a one-step in-car beat

**Risks of A:**
- **Coherence.** Judges may still read the page as "the car". Mitigation: the rename plus the single sentence "a phone or the internet".
- **Demo friction.** The 15 s expiry can lapse on camera. Script the confirm, or record the beat in one take with the console ready.

**What would weaken our security claims (avoid):**
1. **Any "trusted screen" path through `tt_httpd`** (B as framed). It turns C1 back into a promise. The Host/Origin/header checks stop browsers from other sites; they do not authenticate a person or a device.
2. **Wording that over-claims:**
   - never "a physical button" (the demo uses a console);
   - never "only the driver" (root is trusted, and anyone *in* the car can press it);
   - never "protects against coercion".

   Say: *"can't be re-enabled from a phone or the internet; needs a control inside the car (simulated by the QNX console)."*
3. **Inconsistency with `obd_unblock`.** If the UI makes mode loosening one step but `obd_unblock` remains held (G1-C6), or the reverse, the story breaks. Keep both under the same rule and the same wording.
4. **A countdown or nagging in the UI.** Keep it static (DESIGN-SPEC §5), so the screen never pressures the driver.

**Decision needed from the Operator:**
- A (wording + rename; Web about 1 h, plus screenshots and design review);
- whether to schedule B-lite as a post-T-AI-2 stretch.

---

## Addendum: `tt_button` review (Dec 6; T-CORE-5 / D9; R3 item 7)

**Inputs read:**
- `T-CORE-5.md`, D9;
- the Errata in `CONFIRM-WORKFLOW.md` (they correct me: a `locd` restart while a **mode** request is held does sign `guardian|mode-expired`);
- `locd.c` confirm paths, `ttctl.c confirm`.

I made no code or target changes.

### 1. Is `tt_button` the best approach?

**Yes. It is the right approach for both the demo and the product story, and it is simpler for the Operator than (1) + typing `ttctl confirm`.**
- The Operator's mental model, "I am the person in the car; the car asks me; I answer yes", is exactly what a confirm button is. `tt_button` *is* that button in software: a separate process with its own kernel identity (uid 205), whose only power is to say yes to the one request on screen.
- `ttctl confirm` stays the scriptable equivalent, for tests and README commands.

**What I would change: one console writer, not two. Drop the `/dev/console` write from R3 item 7, and keep only its slog2 record.**
- *Garbling.* With both, `locd` can write a line while the user is typing `y` at `tt_button`'s prompt, or between the prompt and the outcome. That is the exact confusion we are fixing.
- *Real-time risk in the guardian.* A console write is the only new I/O that R3 item 7 adds to `locd`'s single dispatch thread, which serves every client. The Auditor's errata already needed five constraints to make it safe (non-blocking, bounded, rate-limited, expiry path, O_NONBLOCK verified on target). Removing it removes that risk entirely.
- *Clear roles.* The ledger is the proof, slog2 (`slog2info`) is the system record, and `tt_button` is the human interface.
- *If `tt_button` is not running*, the Screen still says "Press the in-car confirm button", and the README says "start `/data/telltale/tt_button` on the QNX console (or use `ttctl confirm`)". Nothing silently fails.

### 2. The T-CORE-5 design

The card is right on identity (drop to 205 first), on the shared path (`/dev/location-confirm`), on confirming the exact seq, and on ESTALE. Three points:

**How it learns about a request (ranked):**

| Option | `locd` change | QNX-native value | Risk before the freeze | Verdict |
|---|---|---|---|---|
| **(a) Poll `read(/dev/location-confirm)` at 2 Hz while idle** | none | low | none | **Build this.** About 2 reads/s at OTHER 10, served under priority inheritance; no receipts, negligible load. Prompt latency ≤ 0.5 s meets B1 (≤ 1 s) |
| (b) `ionotify()`/`poll()` on the confirm fd: `locd` implements `io_notify` (`iofunc_notify`, `iofunc_notify_trigger` when a request is held or ends) | about 40–60 lines in `locd` | **high**: textbook resmgr notification. `tt_button` could then `poll()` stdin and the device together | medium: touches the guardian's I/O table after review | Stretch **after** the freeze, if at all |
| (c) A parked blocking read (`_RESMGR_NOREPLY`, like SOS) | about 60 lines plus unblock/close handling | high | medium–high (rcvid lifecycle in the guardian) | No |
| (d) `MsgDeliverEvent` to a registered client | a new registration protocol | medium | medium | No |

Justify the 2 Hz poll in the card in one line: "polling keeps the guardian unchanged before the freeze; `io_notify` is the native upgrade".

**Prompt loop:**
- When a request appears, print the prompt once, including the request number so it matches the X-ray receipt:
  `Turn tracking back on (Sharing)? Request #194  [y/N]  (15 s)`
- Wait on stdin with `poll()` and a timeout of `remaining_ms`. Don't keep polling `locd` while prompting.
- On `y`, write `confirm <seq>`. ESTALE or ENOENT prints "That request is no longer pending (expired, cancelled or replaced)".
- After any answer or timeout, read once to print the outcome (confirmed / still pending / gone), then go back to idle polling.

**Hard rules to add to the card:**
- **No auto-confirm option** (`--yes`, a config, an env var). A standing uid-205 process that confirms without a keystroke would be a remote-grant daemon.
- Ignore input that arrived before the prompt: flush stdin with `tcflush(0, TCIFLUSH)` when printing the prompt, so a stray Enter or a buffered `y` can't confirm a request nobody saw.
- Not supervised by `tt_super` and never started by `deploy.sh`. A person starts it on the console. This is part of the honesty: the button is "in the car", not a service.
- It prints no coordinates, and no "physical", "only the driver", "coercion" or "root can't" (Errata).

### 3. Risks and cost

**Real-time:**
- Option (a) adds about 2 reads/s at OTHER 10 to `locd`'s dispatch thread. That is negligible next to the 1 Hz client polls.
- The SOS path is untouched: the crash channel is FIFO 40, and `tt_button` never uses it.
- Dropping `locd`'s console write *removes* a risk.

**Security claims:**
- **Unchanged trust model.** uid 205 was already reachable by root through `ttctl`; `tt_button` adds no new identity and no network path.
- **The residual (state it honestly):** anyone at the console can press `y`. Root is trusted (Errata). Use the D8/Errata wording: "Turning tracking back on needs the in-car button, so it can't be done through the car's app or web service."
- **Watch for:** a stdin-from-pipe bypass in tests (`echo y | tt_button`) is fine on a console, but no wrapper script may ship that does it.

**Cost before Dec 11:**
- `tt_button` with option (a): about 150–200 lines of C, about 0.5 day.
- Tests B1–B6 plus `BUTTON_RESULTS.md`: about 0.25 day.
- Kilo + Auditor review: about 0.5 day.
- Dropping the console write from R3 item 7 (keeping slog2): **saves** about 1–2 h and one review item.
- Net: **about 1 day of specialist plus reviewer time.**

### 4. Recommendation (for the Operator)

1. Build `tt_button` (T-CORE-5): it matches "I'm in the car and the car asks me yes/no", with the same uid-205 path as `ttctl confirm`, and no new trust.
2. Have one console writer. Drop `locd`'s `/dev/console` notice from R3 item 7 and keep only its slog2 record. This avoids garbled prompts and keeps new I/O out of the guardian.
3. Learn about requests by polling the confirm device at 2 Hz for now (no guardian change before the freeze). QNX `io_notify` is the native upgrade later.
4. Print the request number, ignore keystrokes typed before the prompt, have no auto-yes option, and let a person start it on the console (not `deploy.sh` or `tt_super`).
5. Cost is about 1 day including review, inside the Dec 11 freeze. The claim stays: "needs the in-car button; can't be done through the car's app or web service" (root is trusted).

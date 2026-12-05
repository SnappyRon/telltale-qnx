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

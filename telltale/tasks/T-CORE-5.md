# T-CORE-5: `tt_button`, the in-car confirm button as a native QNX program

**Owner:** `tt-qnx-principal-claude` (after G2). **Branch:** `tt/button` from main. **Reviewers:** Kilo first pass, then the Principal Auditor.
**Decision:** D9 (Operator approved, Dec 6). **Background:** `docs/architecture/CONFIRM-WORKFLOW.md` (incl. Errata), `DEPUTY-CONFIRM-UX.md` (B-lite).

## What it does
- A small native program started on the QNX console. It stands in for the car's confirm button.
- It runs as uid **205**: started as root, it drops to 205 before doing anything else, like `ttctl confirm`.
- It waits for a held loosening (mode back towards Sharing/Discreet, or OBD unblock). When one appears, it prints:
  ```
  Turn tracking back on (Sharing)?  [y/N]  (15 s)
  Unblock the port device?  [y/N]  (15 s)
  ```
- `y` + Enter → confirms **that exact seq** (a superseded request gives ESTALE: "That request is no longer pending").
- Anything else, or a timeout → it does nothing, and locd's own 15 s expiry stands.
- It prints the outcome (confirmed / expired / cancelled / refused). Then it waits for the next request. Ctrl-C exits cleanly.

## Rules
- It uses the **same** `/dev/location-confirm` path and checks as `ttctl confirm`: no new trusted path, and nothing through `tt_httpd`.
- No busy loop. Prefer a notification (pulse/event) from locd if it's cheap; otherwise poll at most 2 Hz, and justify it.
- It never prints coordinates. Every QNX call is error-checked. Bounded buffers. `-Wall -Wextra -Werror` clean.
- Wording per D8 + Errata. Never "physical button", "only the driver", "coercion", or anything implying root can't confirm.
- It must coexist with the R3 console notice (locd's one-line notice): no garbled output in the demo.

## Acceptance
- [ ] B1: a request from the Screen → the prompt appears within 1 s; `y` → mode switches, with receipts `driver|mode-request` → `in-car|mode-confirm` → `driver|mode`.
- [ ] B2: `N`, or no answer → expires after 15 s, nothing changes.
- [ ] B3: OBD unblock, same flow.
- [ ] B4: a superseded request → ESTALE message, no wrong confirm.
- [ ] B5: run as uid 200 (`ttctl as 200 tt_button`) → refused (EACCES) with a clear message.
- [ ] B6: locd restart while waiting → `tt_button` recovers and keeps waiting.
- [ ] B7: results in `telltale/qnx/test/BUTTON_RESULTS.md` (real output, target A or B under lock + guard); README/HANDOFF section updated.

## Deputy review (Dec 6; `docs/architecture/DEPUTY-CONFIRM-UX.md` "Addendum: tt_button review"), binding
- **One console writer:** `tt_button` is the only thing that writes the prompt. locd does **not** write to `/dev/console` (R3 item 7 is reduced to a slog2 record only).
- **Discovery:** read `/dev/location-confirm` at 2 Hz while idle (no locd change before the freeze). `ionotify`/`poll` is a possible post-freeze upgrade.
- The prompt shows the request seq. Discard anything typed before the prompt appears (flush stdin when the prompt opens). No auto-yes flag.
- A person starts it on the console. Never from `deploy.sh` or `tt_super`.
- The SOS path is untouched. Cost about 1 day including review; it lands before the Dec 11 freeze.

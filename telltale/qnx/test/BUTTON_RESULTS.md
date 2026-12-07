# T-CORE-5: `tt_button` (native in-car confirm program), results

- **Branch:** `tt/button`, based on main `e3e188d` (= `070dbc1` + the binding Deputy review of T-CORE-5, docs only).
- **Code:** new `telltale/qnx/src/tt_button.c`, plus additive entries in `Makefile` and `deploy.sh`. deploy.sh only copies the binary; nothing starts it.
  - `locd`, `ttctl`, `tt_super` and `tt_httpd` are untouched. `tt/r3` owns locd/ttctl.
- **Final commit tested:** `94c294b`.
- **Build:** `tools/qnx-docker.sh 'make -C telltale/qnx clean all'` exit=0, 35 qcc commands, **0 diagnostics** (`-Wall -Wextra -Werror`).
- **Target:** QNX 8.0 target **A** (QEMU TCG aarch64le; ssh 2222, http 9090).
  - Guard: no target env sourced; `QNX_SSH_PORT=2222` asserted before every deploy/test.
  - Safe lock `~/qnx-targets/qemu-aarch64le/LOCK`, owner `tt-qnx-principal-claude`.
  - Before deploying, I archived the old binaries to `/data/telltale-archive-button-20261205T144500Z` (nothing deleted).
- **Timings are emulated (QEMU TCG), A/B only.**

## Acceptance (final binary `94c294b`)

How each check was driven:
- **Harness:** `telltale/qnx/test/button_pty.exp`. Mac-side `expect` drives `/data/telltale/tt_button` through a **real pty** on QNX (`ssh -tt`). The Screen's requests go to `tt_httpd` exactly as the dashboard sends them (`POST /api/control`, uid 200). State and receipts are read from `/dev/location-ctl` and `/dev/location-ledger`.
- **B5:** a plain ssh command.
- **Real QEMU console:** I drove it through the console pane (below).

| # | Check | Observed (real output) | Verdict |
|---|---|---|---|
| B1 | Request from the Screen → prompt ≤ 1 s → `y` → mode switches with receipts `driver\|mode-request` → `in-car\|mode-confirm` → `driver\|mode` | Prompt `Turn tracking back on (Sharing)? Request #1417  [y/N]  (15 s)` **323 ms** after the POST was sent (earlier runs: 323, 326 ms). `Confirmed request #…: tracking is back on (Sharing).` → `mode=sharing`. Receipts in that order (e.g. console run: `1452\|driver\|mode-request\|sharing`, `1453\|in-car\|mode-confirm\|sharing:1452`, `1454\|driver\|mode\|sharing`) | PASS |
| B2 | `N` or no answer → expires after 15 s, nothing changes | `n` → `Not confirmed. Nothing changes; request #1423 expires on its own in 15 s.`; `mode=unfollow` right after and 16 s later; `guardian\|mode-expired\|discreet:1423`. No answer → `Request #… expired. Nothing changed.` **14 855 ms** after the prompt (earlier: 14 729, 14 757); `guardian\|mode-expired` | PASS |
| B2c | Deputy rule: input typed **before** the prompt is discarded | A `y` typed 1.5 s before the request did not confirm it; it expired, `mode=unfollow`. **On the real console this failed in the first design. That defect was found and fixed in this task (below)** | PASS (`94c294b`) |
| B3 | OBD unblock, same flow | `obd_block` → `obd_unblock` → `Unblock the port device? Request #…  [y/N]  (15 s)`. While prompting, `/dev/obd` still says `blocked`. `y` → `Confirmed request #…: the port device is unblocked.` → `flagged`; receipt `in-car\|obd-unblock-confirm\|uid-271:…` | PASS |
| B4 | Superseded request → ESTALE message, no wrong confirm | Prompted `#1434`. The Screen then asked for Discreet (`#1436`; locd signs `driver\|mode-cancel\|sharing:1434`). `y` → `That request is no longer pending (expired, cancelled or replaced). Nothing changed.` No `in-car\|mode-confirm` receipt; `mode=unfollow`. Then it prompts for `#1436` | PASS |
| B5 | Run as uid 200 → refused (EACCES) with a clear message | `/data/telltale/ttctl as 200 /data/telltale/tt_button` → `tt_button: refused by the guardian (EACCES). Only the in-car control identity (uid 205) may confirm. Start it as root on the QNX console; it switches to uid 205 itself.` rc=3. The same for uid 220. locd logs `refused in-car confirm from uid=200 (only uid 205)`. `/data/telltale/tt_button --yes` → usage, rc=2 (no auto-yes) | PASS |
| B6 | locd restart while waiting → recovers and keeps waiting | (a) Supervisor paused 2 s with locd SIGKILLed, so the path is really gone: `tt_button: guardian not reachable (No such file or directory); still waiting.` → `tt_button: guardian is back; waiting for a request.` (new locd pid); the next request is confirmed. (b) Guardian killed **while a prompt is open**: locd's restart signs `guardian\|mode-expired\|sharing:1443`; `y` → "no longer pending"; the next request is confirmed | PASS |
| — | Ctrl-C | `tt_button: stopped. Nothing was confirmed on exit.`; no `tt_button` left in `pidin`. Also SIGINT/SIGTERM sent by `kill`: same message, process gone. I couldn't capture tt_button's own exit code through the QNX shell; the code path returns 0 | PASS |
| — | Identity | `pidin -F '%a %U %W %Y %n'`: `… 205 205 205 data/telltale/tt_button` (uid, euid and saved uid all 205). After dropping, the program checks that `setuid(0)` fails, and refuses to run if it succeeds | PASS |
| B7 | Results + HANDOFF | this file, `BUTTON_PTY_TRANSCRIPT.txt` (full harness output on `94c294b`), HANDOFF section below | done |

Harness runs: three full runs exited 0 (9/9), at 14:46:21Z (`4f77b22`), 14:48:40Z (`fca134c`) and 14:57:07Z (final binary, committed as `94c294b`). The B5/identity/signal checks ran on each binary.

## Defect found on the real QEMU console, and fixed: typed-ahead `y` confirmed a request nobody saw

The ssh pty harness passed B2c with the first design: canonical stdin, `tcflush(TCIFLUSH)` when the prompt opens, then `poll()` + `read()`. **On the real console it failed:**
- The console driver is `devc-serpl011 -e -F 0x9000000,33` (`-e` = edit mode).
- With tt_button idle, I typed `y` + Enter (no echo appeared). Three seconds later the Screen asked for Sharing (`#1373`). The prompt opened, and about 6–9 s later the old `y` answered it: `Confirmed request #1373`, with no keystroke after the prompt.
- It reproduced twice (`#1356`, `#1373`).
- Answers typed *after* the prompt were also slow (~10 s) in that mode, while a shell `read()` on the same console echoes instantly.

**What the QNX docs say** (`sys_arch/topic/char_INPUTMODES.html`, `char_io-char_communication.html`):
- received bytes go to a raw input queue;
- io-char consumes it "only when an application asks for data";
- in edit mode, io-char does the line editing.

I didn't determine the exact interaction with `tcflush`/`poll()` in edit mode. The observable fact is that the bytes survived the flush.

**Fix (`94c294b`, tt_button only):** on a terminal, tt_button runs the line in **raw mode**:
- `ICANON`/`ECHO` cleared, `ISIG` kept so Ctrl-C works, `VMIN=1`, `VTIME=0`;
- `tcsetattr(TCSAFLUSH)` (`lib_ref/topic/t/tcsetattr.html`);
- when a prompt opens: `tcdrain(stdout)` so the prompt is on screen, then `tcflush(TCIFLUSH)` ("discard all data that's received, but not yet read", `tcflush.html`), plus a `readcond(fd, …, 0, 0, 0)` drain (returns at once with whatever is queued);
- the answer is read key by key with QNX's **`readcond(fd, &c, 1, 1, 0, tenths)`** (deadman timeout in tenths of a second, `lib_ref/topic/r/readcond.html`). tt_button echoes accepted keys itself, so a discarded key never appears;
- the terminal is restored at exit (`atexit`). A non-terminal stdin keeps the line path.

**After the fix, on the real console:**
- the typed-ahead `y` was discarded and never shown; `#1406` expired, nothing changed;
- an answer after the prompt was processed in **0.17 s**;
- the full pty harness passed again (B2c included).

## Manual run on the real QEMU console (pane "QNX console - target A (2222)", w9:p9)

- I typed into the console pane with `herdr pane send-text/run`; the Screen requests came from the Mac (`POST /api/control`).
- Exact console text (`herdr pane read --source recent-unwrapped`).
- Requests, in UTC (Mac): `unfollow_off` 14:58:31, `unfollow_discreet` 14:58:35, `obd_block`+`obd_unblock` 14:58:52, `unfollow_off` 14:58:59.
- I typed `y` (Sharing), `n` (Discreet) and `y` (OBD). Then a **typed-ahead `y` while idle**, then no answer to `#1463`, then Ctrl-C.

```text
# echo "=== T-CORE-5 console session $(date -u +%FT%TZ)"; id; /data/telltale/tt_button
=== T-CORE-5 console session 2026-12-05T14:58:29Z
uid=0(root) gid=0(root) groups=0(root)
tt_button: in-car confirm button (uid 205, /dev/location-confirm). Ctrl-C to stop.
Waiting for a request to turn tracking back on...

Turn tracking back on (Sharing)? Request #1452  [y/N]  (15 s) y
Confirmed request #1452: tracking is back on (Sharing).
Waiting for a request to turn tracking back on...

Turn tracking back on (Discreet)? Request #1458  [y/N]  (15 s) n
Not confirmed. Nothing changes; request #1458 expires on its own in 13 s.
Waiting for a request to turn tracking back on...

Unblock the port device? Request #1461  [y/N]  (15 s) y
Confirmed request #1461: the port device is unblocked.
Waiting for a request to turn tracking back on...

Turn tracking back on (Sharing)? Request #1463  [y/N]  (15 s)
Request #1463 expired. Nothing changed.
Waiting for a request to turn tracking back on...

tt_button: stopped. Nothing was confirmed on exit.
#
```
The matching receipts (`/data/telltale/ttctl as 200 cat /dev/location-ledger`; fields seq|client|precision|data):
```text
1452|driver|mode-request|sharing
1453|in-car|mode-confirm|sharing:1452
1454|driver|mode|sharing
1456|driver|mode|unfollow
1458|driver|mode-request|discreet
1460|guardian|mode-expired|discreet:1458
1461|driver|obd-unblock-request|uid-271
1462|in-car|obd-unblock-confirm|uid-271:1461
1463|driver|mode-request|sharing
1465|guardian|mode-expired|sharing:1463
```

## Notes
- **Shared target.** During this task a Chrome tab on the Mac had the target A dashboard open and sent requests:
  - ledger 1300–1307 at 14:47:29–35Z, and 1361–1368 at 14:50:59–51:13Z;
  - both windows fall *between* harness runs. Each harness run's ledger window was checked: 1267–1298 and 1311–1344 contain only the harness's own actions.
  - The Captain has since asked the Operator to stay off A until this task ends.
- **The early console attempt at 14:50** had a sequencing error of mine: `obd_unblock` was refused ("Control action failed") because a mode request was still held, since locd holds one loosening at a time. That is what exposed the typed-ahead defect above.

## HANDOFF: `tt_button` (T-CORE-5 / D9)

**What it is:**
- A native QNX program that a **person starts on the QNX console**: `/data/telltale/tt_button`, as root. It is never started by `deploy.sh` or `tt_super`.
- It becomes **uid 205** (`TT_HMI`) before touching anything. The kernel supplies that uid to locd and locd checks it, exactly as with `/data/telltale/ttctl confirm`. (Keep "kernel-verified" out of README and video wording.)
- It uses the **same** device and checks as `ttctl confirm` (`/dev/location-confirm`, `confirm <seq>`). There is no new trusted path, nothing goes through `tt_httpd`, and it has no options (so there is no auto-yes).

**How it works (QNX APIs, `src/tt_button.c`):**
- `main()`: `tt_set_identity(205)` (`setgroups`/`setgid`/`setuid`), then a check that `setuid(0)` now fails. `sigaction` for SIGINT/SIGTERM/SIGHUP (no `SA_RESTART`).
- `read_pending()`: discovery. While idle it does `open`/`read`/`close` on `/dev/location-confirm` at **2 Hz** (`nanosleep` 500 ms).
  - Why polling: it keeps the guardian unchanged before the freeze (Deputy review). `io_notify` (`iofunc_notify`) on that device is the native upgrade.
  - Opening the path afresh on every poll is what makes a locd restart harmless (B6).
- `setup_tty()`, `flush_typed_ahead()`, `wait_answer_tty()`: raw-mode console input with `tcsetattr`/`tcflush`/`tcdrain` and **`readcond()`** with a deadman timeout of the request's remaining time. While a prompt is open, it does not poll locd.
- `send_confirm()`: writes `confirm <seq>` for the seq it printed. `ESTALE`/`ENOENT` → "That request is no longer pending (expired, cancelled or replaced)"; `EACCES` → a clear refusal, exit 3.

**Outcome lines:**
- `Confirmed request #N: tracking is back on (Sharing|Discreet).` / `… the port device is unblocked.`
- `Not confirmed. Nothing changes; request #N expires on its own in S s.`
- `Request #N expired. Nothing changed.`
- `Request #N was replaced by request #M. Nothing changed.`
- `That request is no longer pending (expired, cancelled or replaced). Nothing changed.`
- It never prints coordinates.

**Wording (D8 + Errata):**
- Say: "Turning tracking back on needs the in-car button, so it can't be done through the car's app or web service."
- Never "physical button", "only the driver", "coercion", or anything implying root can't confirm. Root is trusted and could also confirm with `ttctl confirm`.

**One console writer:**
- Only tt_button writes the prompt. locd writes nothing to `/dev/console` (R3 item 7 is reduced to slog2 by the Deputy review), so prompts are not garbled.
- locd's stderr goes to `super.log`, not the console.

**Demo use:** start `/data/telltale/tt_button` (full path: `ttctl as` uses `execvp`, so a bare name only works if `/data/telltale` is on `PATH`) in the console window before the take. Tap a loosening on the Screen, then answer `y` in the console within 15 s. `/data/telltale/ttctl confirm` remains the scriptable equivalent for tests.

**Docs used (QNX SDP 8.0):**
- `lib_ref/topic/r/readcond.html` (min/time/timeout, tenths of a second, RAW-mode semantics);
- `lib_ref/topic/t/tcflush.html`, `lib_ref/topic/t/tcsetattr.html`, `lib_ref/topic/t/termios.html`;
- `sys_arch/topic/char_INPUTMODES.html` (edit vs raw input), `sys_arch/topic/char_io-char_communication.html` (raw, canonical and output queues);
- earlier study notes on `/dev/location-confirm` and `ConnectClientInfo` (`docs/specialist/STUDY-NOTES.md` §1, §3).

**Open, for review:**
- the exact io-char edit-mode mechanism behind the defect (I observed it and worked around it; I didn't explain it);
- an `io_notify` upgrade after the freeze.

## TB fixes (Auditor actions on `AUDIT-T-CORE-5.md`), branch `tt/button-fix`
See `BUTTON_TB_RESULTS.md`.

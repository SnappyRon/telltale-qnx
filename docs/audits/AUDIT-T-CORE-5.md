# AUDIT T-CORE-5: `tt_button`, the in-car confirm program (D9), on `tt/button` @ `eb88126`

- **Auditor:** `tt-principal-auditor-claude`. This is the strong second review, after `telltale/reviews/T-CORE-5-r1-kilo.md` (APPROVE).
- **Date:** Dec 6, 2026.
- **Spec:** `telltale/tasks/T-CORE-5.md` (including the binding Deputy review), `CONFIRM-WORKFLOW.md` (Errata), and my own `AUDIT-confirm-workflow.md`. Code quotes are from `git show eb88126:telltale/qnx/src/tt_button.c`.

## My own evidence (target C, guarded)

- **Build** (`git archive eb88126`, `tools/qnx-docker.sh 'make -C telltale/qnx clean all'`): exit 0, 35 `qcc` commands, 0 diagnostics.
- **Guard and lock:** I sourced the main repo's `target-c.env` by its absolute path, asserted `QNX_SSH_PORT=2224`, and held the lock. I did not touch target A (its console pane `w9:p9` was left alone).
- **Deploy:** runtime files were archived to `/data/telltale/archive-auditor-btn-1796485753/` first, then `deploy.sh` ran (exit 0).
- **pty harness:** `button_pty.exp`, **with its hard-coded `localhost:9090` changed to `localhost:9092`** (see TB-01). Run over `ssh -tt` to C, it passed **9/9, `fails=0`**:
  ```
  B1   PASS: prompt in 343 ms (<= 1000), confirmed, mode=sharing, receipts driver|mode-request -> in-car|mode-confirm -> driver|mode
  B2a  PASS: N -> not confirmed; mode=unfollow right after, mode=unfollow after 16 s; guardian|mode-expired for #8
  B2b  PASS: no answer -> 'expired' 14760 ms after the prompt
  B2c  PASS: a 'y' typed 1.5 s before the request did not confirm it; it expired
  B3   PASS: held while prompting (blocked), y -> confirmed, dongle flagged, in-car|obd-unblock-confirm
  B4   PASS: prompted #18, Screen superseded it with #20, y -> 'no longer pending' (ESTALE), no confirm receipt, then prompted #20
  B6a  PASS: locd killed (supervisor paused 2 s) -> 'not reachable', 'back' with a new locd, next request confirmed
  B6b  PASS: prompt #26 open, guardian killed+restarted -> locd signed mode-expired, y -> 'no longer pending'; next request #29 confirmed
  CTRL-C PASS: clean exit
  ```
- **The real QEMU serial console of target C** (Herdr pane `w9:pA`, "QNX console - target C (2224)"; keys sent with `herdr pane send-text/send-keys`; Screen requests via `POST /api/control` to `:9092`):
  ```
  === auditor console session 2026-12-05T15:51:40Z
  tt_button: in-car confirm button (uid 205, /dev/location-confirm). Ctrl-C to stop.
  Waiting for a request to turn tracking back on...
                                                    <- "y"+Enter typed while idle at 15:51:43
  Turn tracking back on (Sharing)? Request #38  [y/N]  (15 s)      <- request at 15:51:46
  Request #38 expired. Nothing changed.
  Waiting for a request to turn tracking back on...

  Turn tracking back on (Sharing)? Request #40  [y/N]  (15 s) y    <- request 15:52:03, "y" 15:52:05
  Confirmed request #40: tracking is back on (Sharing).
  Waiting for a request to turn tracking back on...
  tt_button: stopped. Nothing was confirmed on exit.               <- Ctrl-C
  # echo console-ok
  console-ok
  ```
  The receipts match:
  ```
  39|guardian|mode-expired|sharing:38
  40|driver|mode-request|sharing
  41|in-car|mode-confirm|sharing:40
  42|driver|mode|sharing
  ```
  `pidin` showed no `tt_button` left afterwards.
- **Identity:** `pidin -F "%a %U %V %W %X %Y %n %p"` gives `205 205 205 205 205 data/telltale/tt_button 10r`.
- **Wrong uid:** `ttctl as 200 …/tt_button` and `ttctl as 220 …/tt_button` both print `tt_button: refused by the guardian (EACCES). Only the in-car control identity (uid 205) may confirm…` with `rc=3`. `tt_button --yes` prints usage, `rc=2`.
- **Signals not handled** (interactive ssh pty, see TB-02):
  - Ctrl-\ prints `Quit (core dumped)`;
  - Ctrl-Z prints `[1] + Stopped /data/telltale/tt_button`, and a later SIGTERM left it `Stopped (tty output)` while it restored the tty from the background.

## Verdict: **PASS WITH ACTIONS**

`tt_button` meets every point of the spec and the binding Deputy review, and I verified the key safety property myself on the real QEMU console: a typed-ahead "y" can't confirm a request nobody saw. The specialist's console fix (raw mode + `tcflush` + `readcond`) holds on a second target.

The actions are small:
- TB-01: the harness is hard-wired to target A's HTTP port.
- TB-02: Ctrl-\ and Ctrl-Z are not handled.
- TB-03: wording and docs nits.

## Focus points

| # | Question | Result | Evidence |
|---|---|---|---|
| 1 | Drops to 205 first; root can't be regained; wrong uid refused | **YES** | `:308-318`: `if (geteuid() == 0) { if (tt_set_identity(TT_HMI) == -1) {…return 1;} if (setuid(0) == 0) { /* must be irreversible */ … refusing to run\n", TT_HMI); return 1; } }`. This is the first work after argument parsing. Wrong uid: `:328-330` `if (read_pending(&probe) == -1 && errno == EACCES) refused_exit();`, which runs before the banner; `locd`'s open gate (`locd.c:742`) is the real enforcement. On target: all ids 205; uid 200 and 220 → rc 3 |
| 2 | Only `/dev/location-confirm`; no new trusted path | **YES** | The only `open()` calls are `:60` `open(TT_CONFIRM, O_RDONLY \| O_CLOEXEC)` and `:271` `open(TT_CONFIRM, O_WRONLY \| O_CLOEXEC)`. No sockets, no `tt_httpd`, no `/dev/location-ctl`. No change to `locd`/`ttctl`/`tt_super`/`tt_httpd` (diff: `Makefile`, `deploy.sh`, new files) |
| 3 | Confirms the exact seq shown; a superseded request gets ESTALE; no race | **YES** | The prompt prints `req.seq` (`:373-376`), and `send_confirm(req.seq)` writes `"confirm %llu\n"` (`:275`). `locd` returns `ESTALE` for any other held seq (`locd.c:563-564`) and `ENOENT` if none is held. Both print `"That request is no longer pending … Nothing changed."` (`:404-405`). Seqs are ledger entry numbers, so they are never reused. A supersede during an open prompt was verified (B4, B6b) |
| 4 | Typed-ahead defect fix complete on the real console | **YES on target C's real console** (`devc-serpl011`, same image) | `:136-140` raw mode (`ICANON\|ECHO…` cleared, `ISIG` kept, `TCSAFLUSH`); `:379` `tcdrain(STDOUT_FILENO)` then `:384` `flush_typed_ahead()` = `tcflush(STDIN_FILENO, TCIFLUSH)` + `readcond(…, 0, 0, 0)` drain (`:156-162`); answer read key by key with `readcond(STDIN_FILENO, &c, 1, 1, 0, tenths)` (`:200`). Console run above: the idle "y" was discarded (#38 expired), and a post-prompt "y" was processed (#40). **Residual:** keys are flushed only when a prompt opens, which is the right point. The root cause in edit mode is still unexplained (the specialist says so); raw mode sidesteps it |
| 5 | 2 Hz discovery, no busy loop, no added load on `locd` | **YES** | `:40` `IDLE_POLL_MS = 500`; `sleep_idle()` uses `nanosleep` (`:291-299`). Each tick is one open+read+close: about 6 small messages per second to `locd`'s dispatch thread, served at the sender's priority (**10r** on target, below `locd`'s base) through QNX priority inheritance. `read_confirm` is O(1). While a prompt is open there is no `locd` traffic (`:227` comment, `wait_answer*`). An unreachable guardian also sleeps 500 ms between tries (`:356`). It never touches the FIFO-40 SOS thread |
| 6 | Error checks, bounded buffers, Ctrl-C | **Mostly**; see TB-02 | Buffers: `text[160]`, `command[48]`, `line[16]` (raw: `len < sizeof line - 1`), `line[64]`, `junk[64]`; `sscanf "%15s"`. Checked: `open`, `read`, `close`, `tcgetattr`, `tcsetattr`, `tcflush`, `tcdrain`, `readcond`, `poll`, `clock_gettime`, `sigaction`, `atexit`. Not checked: `vprintf`/`fflush` in `say()` (console output; acceptable). Ctrl-C: SIGINT/TERM/HUP set a flag without `SA_RESTART` → loop exits → `atexit(restore_tty)`. Verified on the real console; the shell was usable after |
| 7 | Wording overclaims | **None in program output** | "in-car confirm button", "in-car control identity (uid 205)", "Start it as root … it switches to uid 205 itself" (honest that root can confirm, per Errata). HANDOFF uses the Errata sentence ("can't be done through the car's app or web service") and "Root is trusted and could also confirm". No "physical", "only the driver" or "coercion". It never prints coordinates (the confirm device carries none) |

**Deputy rules:**
- one console writer: `locd` is unchanged and writes no console line;
- seq in the prompt;
- flush typed-ahead;
- no auto-yes (`argc != 1` → usage);
- started by a person: `deploy.sh` only copies it ("copied only, never started here"), and `tt_super` is unchanged;
- SOS untouched.

All met.

## Findings

**TB-01 · MINOR (process and safety of the harness) · `button_pty.exp` is hard-wired to target A's HTTP port**
- **File:** `test/button_pty.exp:26-27` `-H "Origin: http://localhost:9090" … http://localhost:9090/api/control`.
- **Evidence:** the SSH target comes from arguments, but every Screen request goes to `localhost:9090`, which is **target A**. A reviewer guarding target C or B, as the guard rule requires, would drive C's `tt_button` while posting requests to **A** (the Operator's target). The harness would then fail confusingly, or quietly change A's mode. I had to patch it to 9092 for this run.
- **Correction:** take the HTTP port from an argument or from `QNX_TELEMETRY_PORT` (exported by the env files), and abort if it is unset. Never default to 9090.
- **Owner:** Core (the specialist).

**TB-02 · MINOR · Ctrl-\ and Ctrl-Z bypass the clean exit**
- **File:** `:136-137` (`ISIG` kept, so `VQUIT`/`VSUSP` stay active); `:319-321` (only SIGINT/TERM/HUP handled).
- **Evidence (target C, ssh pty):**
  - Ctrl-\ gives `Quit (core dumped)`: no "stopped" line, `atexit(restore_tty)` does not run, and a core is written as uid 205.
  - Ctrl-Z gives `[1] + Stopped /data/telltale/tt_button`. A later SIGTERM left it `Stopped (tty output)` (SIGTTOU when `restore_tty` ran from the background).
  - ksh redrew a usable prompt both times, so the demo is not blocked, but a stopped `tt_button` could linger (with uid 205) on the console.
  - Kilo's claim "terminal attributes restored on all exit paths (normal, error, signal)" is therefore wrong.
- **Correction:** in `setup_tty`, set `t.c_cc[VQUIT] = t.c_cc[VSUSP] = _POSIX_VDISABLE` (keep `VINTR`), or catch SIGQUIT/SIGTSTP into the same flag. Optionally ignore SIGTTOU around `restore_tty`.
- **Owner:** Core.

**TB-03 · XS · Docs and wording nits**
- (a) BUTTON_RESULTS/HANDOFF write B5 as `ttctl as 200 tt_button`. `as_user` uses `execvp`, so this works only if `/data/telltale` is on `PATH`. Document the full path, as in my confirm-workflow audit, item C-3.
- (b) The header comment says "the kernel-verified in-car one". Same nuance as my O2: the kernel supplies the uid and `locd` checks it. Fine for a code comment; keep it out of README and video wording.
- (c) The prompt's "(15 s)" is static, as D8 requires. After a long discovery delay it can overstate by up to about 0.5 s (rounded up), which is acceptable.

## Ruling on Kilo's T-CORE-5-r1

Kilo's line numbers drift by about 25–35. For example, it cites `IDLE_POLL_MS` at `:36` (actually `:40`), identity at `:277-287` (actually `:308-318`), the probe at `:299-300` (actually `:328-330`), `setup_tty` at `:137-173` (actually `:129-149`), and `flush_typed_ahead` at `:176-191` (actually `:152-164`).

| Kilo item | Ruling | Evidence |
|---|---|---|
| Criteria 1–5, 7–9 | **CONFIRMED** | My code reading and the runs above (harness 9/9 on C, real console, identity, B5) |
| Criterion 6 "All … checked" | **CONFIRMED with a nit** | `say()` ignores `vprintf`/`fflush` errors (acceptable) |
| Finding 1 (irreversible drop) | CONFIRMED | `:314` |
| Finding 4 (console fix correct) | **CONFIRMED on target C's real console** | Session above |
| Finding 5 (`tcdrain` before flush) | CONFIRMED | `:379-384` |
| Finding 8 (clean signal handling) | **PARTLY**: true for INT/TERM/HUP only | TB-02 |
| Finding 10 ("`atexit` restores terminal on all exit paths … signal") | **REJECTED** | SIGQUIT (core dump) and SIGTSTP bypass it (TB-02) |
| N1 (`readcond` clamp), N2 (drain) | CONFIRMED, no action | — |

## State left on target C

`tt/button` @ `eb88126` is deployed, on a fresh ledger: the harness's requests, plus my console session, ending with mode Sharing (request #40 confirmed). No `tt_button` process is running, and the console shell is at a prompt.

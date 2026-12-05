# T-CORE-5 TB fixes (Auditor actions TB-01..03, `docs/audits/AUDIT-T-CORE-5.md`)

- **Branch:** `tt/button-fix` from main `db5486b`.
- **Build:** `tools/qnx-docker.sh 'make -C telltale/qnx clean all'` exit=0, 35 qcc commands, **0 diagnostics**.
- **Target:** QNX target **A** (ssh 2222, http 9090).
  - Guard: no target env sourced beforehand; `QNX_SSH_PORT=2222` asserted.
  - Safe lock owner `tt-qnx-principal-claude`.
  - Only `/data/telltale/tt_button` was replaced. The previous binary was copied to `/data/telltale-archive-button-20261205T144500Z/tt_button.db5486b`.

## Changes

| Action | Change |
|---|---|
| **TB-01** | `test/button_pty.exp` takes the HTTP port from `QNX_TELEMETRY_PORT` and checks the ssh port against `QNX_SSH_PORT`. It **refuses to run** (exit 2) if either is unset or not numeric, or if the `-p` in the ssh args differs from `QNX_SSH_PORT`. **No port is hard-coded** (`grep -c 9090 button_pty.exp` = 0). The usage line documents exporting both after sourcing the target's config/env file |
| **TB-02** | `src/tt_button.c`, raw mode only:<br>• `setup_tty()` sets `VQUIT` and `VSUSP` (and `VDSUSP` if defined) to `_POSIX_VDISABLE`. `VINTR` stays live, so Ctrl-C still exits cleanly.<br>• `main()` also routes `SIGQUIT` and `SIGTSTP` (sent with `kill`) to the same flag as SIGINT/SIGTERM/SIGHUP, so every one of them takes the clean exit: the terminal is restored and nothing is confirmed.<br>• `restore_tty()` ignores `SIGTTOU` while it restores, then puts back the previous disposition, so it can't be stopped from the background |
| **TB-03** | (a) Full paths in the docs: `/data/telltale/ttctl as 200 /data/telltale/tt_button`, `/data/telltale/tt_button --yes`, `/data/telltale/ttctl confirm` (`BUTTON_RESULTS.md`, `HANDOFF.md`), with a note that `ttctl as` uses `execvp`.<br>(b) The header comment now reads "the kernel supplies that uid to locd … and locd checks it". The HANDOFF says to keep "kernel-verified" out of README and video wording.<br>(c) Static "(15 s)": accepted by the Auditor, no change |

## Results (target A, 2026-12-05 15:56–16:00 UTC)

TB-01 refusals (real output):
```text
$ env -u QNX_SSH_PORT -u QNX_TELEMETRY_PORT expect button_pty.exp … -p 2222 … root@localhost
button_pty.exp: QNX_SSH_PORT is unset or not a port; source the target env and export it
exit=2
$ QNX_SSH_PORT=2223 QNX_TELEMETRY_PORT=9090 expect button_pty.exp … -p 2222 … root@localhost
button_pty.exp: ssh args must contain -p 2223 (QNX_SSH_PORT)
exit=2
```

**Full harness run, 15:59:12Z, `QNX_SSH_PORT=2222 QNX_TELEMETRY_PORT=9090` exported from `tools/qemu/config.sh`: exit=0, 13/13 PASS.** Full output: `BUTTON_TB_PTY_TRANSCRIPT.txt`.
```text
VERDICT B1 PASS: prompt in 329 ms (<= 1000), confirmed, mode=sharing, receipts driver|mode-request -> in-car|mode-confirm -> driver|mode
VERDICT B2a PASS: N -> not confirmed; mode=unfollow right after, mode=unfollow after 16 s; guardian|mode-expired for #1663
VERDICT B2b PASS: no answer -> 'expired' 14753 ms after the prompt; mode=unfollow; guardian|mode-expired
VERDICT B2c PASS: a 'y' typed 1.5 s before the request did not confirm it; it expired; mode=unfollow
VERDICT B3 PASS: held while prompting (blocked), y -> confirmed, dongle flagged, in-car|obd-unblock-confirm
VERDICT B4 PASS: prompted #1674, Screen superseded it with #1676, y -> 'no longer pending' (ESTALE), no confirm receipt, mode=unfollow, then prompted #1676
VERDICT B6a PASS: locd 72478722 killed (supervisor paused 2 s) -> 'not reachable', 'back' with locd 74039298, next request confirmed, mode=sharing
VERDICT B6b PASS: prompt #1682 open, guardian killed+restarted -> locd signed mode-expired, y -> 'no longer pending', mode=unfollow; next request #1685 confirmed
VERDICT TB02-keys PASS: Ctrl-\ then Ctrl-Z: no quit, no stop (pidin: 73150496 data/telltale/tt_button NANOSLEEP); still answers (#1690, n), nothing confirmed, mode=unfollow
VERDICT CTRL-C PASS: clean exit, wait status: 53423 exp6 0 255
VERDICT TB02-TSTP PASS: kill -TSTP: clean stop line, rc=0, terminal restored (+icanon=1 +echo=1)
VERDICT TB02-QUIT PASS: kill -QUIT: clean stop line, rc=0, terminal restored (+icanon=1 +echo=1)
VERDICT TB02-TERM PASS: kill -TERM: clean stop line, rc=0, terminal restored (+icanon=1 +echo=1)
DONE fails=0
```
The new kill cases also capture the **exit code: rc=0**, which the T-CORE-5 run could not capture.

**Earlier runs on this branch, both harness bugs I fixed before the final run** (not tt_button defects):
- **15:56:24Z:** the stty check matched nothing. Into a pipe, QNX `stty -a` prints the flags grouped on a few lines, not one per line, so the line-anchored grep missed them.
- **15:57:51Z:**
  - B1 failed because two disclosure receipts landed between the confirm and `tail -n 4`. The tail is now 8; the receipts themselves were correct (`1619 mode-request`, `1620 in-car|mode-confirm|sharing:1619`, `1621 driver|mode`).
  - `+echo` sits on a different stty line from `+icanon`.

In both runs, every tt_button behaviour check passed.

**Real QEMU console (pane w9:p9), 16:00:23Z:** I started `/data/telltale/tt_button` and sent Ctrl-\ and then Ctrl-Z with `herdr pane send-keys`. Nothing was printed, and the process kept waiting:
```text
=== TB-02 console check 2026-12-05T16:00:23Z
tt_button: in-car confirm button (uid 205, /dev/location-confirm). Ctrl-C to stop.
Waiting for a request to turn tracking back on...
74768386        205        205 data/telltale/tt_button      NANOSLEEP
```

## Target A left for the Operator
- `mode=unfollow`; `/dev/location-confirm` says `none` (no pending request).
- SOS armed; dongle `flagged`.
- `/data/telltale/tt_button` waiting on the QEMU console (pane w9:p9), uid 205.
- The lock was released after the commit.

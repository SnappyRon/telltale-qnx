# T-CORE-5 Review (r1) — `tt_button` on branch `tt/button` @ eb88126

**Reviewer:** Kilo (first pass)  
**Date:** 2026-12-05  
**Decision:** **APPROVE**  
**Branch diff:** `git diff main tt/button` (main @ e3e188d)  
**Artifacts reviewed:** `telltale/qnx/src/tt_button.c`, `telltale/qnx/test/BUTTON_RESULTS.md`, `telltale/qnx/test/BUTTON_PTY_TRANSCRIPT.txt`, `telltale/qnx/test/button_pty.exp`, `telltale/qnx/Makefile`, `telltale/qnx/deploy.sh`, spec `telltale/tasks/T-CORE-5.md`, errata `docs/architecture/CONFIRM-WORKFLOW.md`.

---

## Criteria Table

| # | Requirement | Verdict | Evidence (file:line) |
|---|-------------|---------|----------------------|
| 1 | Drops to uid 205 before any other work; refuses wrong uid | **PASS** | `tt_button.c:277-287` (identity drop + `setuid(0)` irreversibility check); `:299-300` (probe `read_pending` → `refused_exit()` on EACCES) |
| 2 | Uses only `/dev/location-confirm` (same as `ttctl confirm`); no new trusted path; nothing through `tt_httpd` | **PASS** | `tt_button.c:86` (`TT_CONFIRM` in `read_pending`); `:259` (`TT_CONFIRM` in `send_confirm`); no `tt_httpd` references |
| 3 | Confirms the exact seq shown; superseded request → ESTALE message | **PASS** | `tt_button.c:336` (`last_prompted = req.seq`); `:268` (`send_confirm(req.seq)`); `:272-274` (ESTALE/ENOENT → "That request is no longer pending…") |
| 4 | Typed-ahead input discarded (tcflush + readcond drain) | **PASS** | `tt_button.c:176-191` (`flush_typed_ahead`: `tcflush(TCIFLUSH)` + `readcond(…,0,0,0)` drain); `:193-237` (`wait_answer_tty` uses `readcond` with deadman timeout); `:347-349` (flush called **after** `tcdrain` so prompt is on screen first) |
| 5 | 2 Hz discovery, no busy loop | **PASS** | `tt_button.c:36` (`IDLE_POLL_MS = 500`); `:292-297` (`sleep_idle` uses `nanosleep` with EINTR restart) |
| 6 | Every QNX call error-checked; bounded buffers; Ctrl-C exits without confirming | **PASS** | All `open/read/write/close/tcsetattr/tcflush/tcdrain/nanosleep/poll/readcond/clock_gettime/sigaction` checked; bounded `text[160]`, `command[48]`, `line[16]`/`[64]`, `junk[64]`; `:280-287` (SIGINT/TERM/HUP → `stop_requested`); main loop breaks on `stop_requested`; exit message `:396` "Nothing was confirmed on exit" |
| 7 | No coordinates printed; wording per D8/Errata (no "physical button", "only the driver", "coercion") | **PASS** | Output strings at `:342-344`, `:360-361`, `:364-367`, `:370-374` — none contain forbidden terms; uses "in-car confirm button", "in-car control identity (uid 205)"; errata wording at `:23` (comment) and `:303-304` (refusal message) |
| 8 | Not started by `deploy.sh` or `tt_super` | **PASS** | `deploy.sh:46` comment "T-CORE-5: tt_button (copied only, never started here)"; no `tt_super` changes in diff |
| 9 | `BUTTON_RESULTS.md` has real output for B1–B7 | **PASS** | `BUTTON_RESULTS.md` table shows PASS for B1–B7 with real timestamps, prompts, receipts, ledger entries; includes B2c typed-ahead fix verification |

---

## Numbered Findings

| # | Severity | Finding | Code Reference |
|---|----------|---------|----------------|
| 1 | **Info** | **Irreversible drop verified at runtime.** The `setuid(0)` check after `tt_set_identity(TT_HMI)` proves the process cannot regain root — a strong defense-in-depth measure. | `tt_button.c:281-286` |
| 2 | **Info** | **Probe read before any UI.** A `read_pending()` probe at `:299-300` catches EACCES early (B5) and exits with a clear message *before* printing the "Waiting for a request…" banner. | `tt_button.c:299-300` |
| 3 | **Info** | **Polling survives locd restart.** Each `read_pending()` opens/closes `/dev/location-confirm`; when locd restarts, the next poll simply gets a new fd from the re-attached resmgr. Verified in B6a transcript: "guardian not reachable (No such file or directory); still waiting." → "guardian is back". | `tt_button.c:86-122` (`read_pending`); `BUTTON_PTY_TRANSCRIPT.txt` lines around B6a |
| 4 | **Info** | **Raw-mode console input with `readcond` deadman timeout.** The fix for the QEMU console `devc-serpl011 -e` edit-mode bug (typed-ahead `y` surviving `tcflush`) is correct: raw mode (ICANON/ECHO off, ISIG on) + `tcflush(TCIFLUSH)` + `readcond` drain + per-key `readcond(…, tenths)` with deadline tracking. Harness B2c and manual console session both pass. | `tt_button.c:137-173` (`setup_tty`); `:176-191` (`flush_typed_ahead`); `:193-237` (`wait_answer_tty`) |
| 5 | **Info** | **Prompt flush ordering is correct.** `tcdrain(STDOUT_FILENO)` **before** `flush_typed_ahead()` ensures the prompt is physically on the terminal before the input queue is cleared — a typed-ahead key can never be echoed or acted on. | `tt_button.c:347-349` |
| 6 | **Info** | **No re-prompt (nag) for same request.** `last_prompted` tracks the seq; the loop skips re-printing while the same request is held. | `tt_button.c:336`, `:338-339` |
| 7 | **Info** | **Graceful locd-away handling.** `guardian_away` flag suppresses repeated "not reachable" logs; prints a single "guardian is back" when the path returns. | `tt_button.c:323-332` |
| 8 | **Info** | **Clean signal handling.** `sigaction` without `SA_RESTART` ensures `poll`/`nanosleep`/`readcond` return `EINTR`; the loop checks `stop_requested` and exits with "Nothing was confirmed on exit". | `tt_button.c:289-296`, `:396` |
| 9 | **Info** | **Bounded, safe buffers.** `text[160]` for `/dev/location-confirm` read (max one line), `command[48]` for `confirm NNN\n`, `line[16]` for raw answer, `line[64]` for cooked answer, `junk[64]` for drain — all sized for worst case with margin. | `tt_button.c:90`, `:263`, `:217`, `:251`, `:184` |
| 10 | **Info** | **`atexit` restores terminal.** Terminal attributes restored on all exit paths (normal, error, signal). | `tt_button.c:158-164` (`restore_tty` + `atexit` in `setup_tty`) |

---

## Minor Nit (non-blocking)

| # | Note | Code Reference |
|---|------|----------------|
| N1 | `readcond` timeout parameter is tenths of a second (int, max 32767). The clamp `tenths > 32767 ? 32767 : (int)tenths` is defensive but never triggered (max request remaining = 15 000 ms → 150 tenths). Could add a comment noting the 54-minute ceiling. | `tt_button.c:225` |
| N2 | `tcflush(TCIFLUSH)` + `readcond(…,0,0,0)` drain loop — the `readcond` with min=0/time=0/timeout=0 returns queued bytes immediately per QNX docs. Verified working on target. No change needed. | `tt_button.c:186-189` |

---

## B1–B7 Verification from `BUTTON_RESULTS.md`

| Check | Observed | Verdict |
|-------|----------|---------|
| **B1** | Prompt 323 ms after POST; `y` → mode=sharing; receipts `driver|mode-request` → `in-car|mode-confirm` → `driver|mode` | PASS |
| **B2a** | `n` → not confirmed; mode=unfollow at once and after 16 s; `guardian|mode-expired` | PASS |
| **B2b** | No answer → "expired" at 14 855 ms; mode=unfollow; `guardian|mode-expired` | PASS |
| **B2c** | Typed-ahead `y` 1.5 s before prompt discarded; request expired; mode=unfollow | PASS (fixed in `94c294b`) |
| **B3** | OBD unblock: blocked while prompting; `y` → flagged; `in-car|obd-unblock-confirm` receipt | PASS |
| **B4** | Superseded `#1434` → `y` → "no longer pending (ESTALE)"; no confirm receipt; next request `#1436` prompted | PASS |
| **B5** | `ttctl as 200 tt_button` → EACCES refusal message, rc=3; same for uid 220; `--yes` rejected (usage, rc=2) | PASS |
| **B6a** | Supervisor paused + locd SIGKILL → "not reachable" → "back" (new pid) → next request confirmed | PASS |
| **B6b** | Prompt open, guardian killed+restarted → locd signs `mode-expired`; `y` → "no longer pending"; next request confirmed | PASS |
| **Ctrl-C** | Clean exit, "Nothing was confirmed on exit", no `tt_button` left in `pidin` | PASS |

---

## Summary

All nine acceptance criteria are satisfied with verified target output. The implementation is careful, well-commented, and follows QNX patterns (polling at 2 Hz with `nanosleep`, raw-mode `readcond` for typed-ahead hardening, irreversible uid drop, bounded buffers, clean signal handling). The typed-ahead defect found on the real QEMU console was correctly diagnosed and fixed using QNX-native `readcond` deadman timeouts.

**Decision: APPROVE.** No changes requested.
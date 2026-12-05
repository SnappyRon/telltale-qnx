# AUDIT: the in-car confirm workflow claims (`CONFIRM-WORKFLOW.md` and D8, on `main` @ `2ac16d6`)

- **Auditor:** `tt-principal-auditor-claude`
- **Date:** Dec 6, 2026
- **Method:** a read-only claims check, no targets. Every claim is checked against `git show main:` of:
  - `telltale/qnx/src/locd.c`, `ttctl.c`, `tt_httpd.c`, `tt_super.c`, `common.c`, `ledger.c`;
  - `telltale/qnx/test/run_c1.sh`.
- **Section mapping:** the Captain's "§1 final product / §2 failure paths / §3 video / §5 console notice" are, in the doc's own numbering, §1.2–1.3 / §1.4 / §2 / §4 C-1.
- **Ratings:**
  - **VERIFIED:** the code does exactly this; the quote is given.
  - **UNVERIFIED:** UI behaviour or target behaviour outside these files.
  - **WRONG:** the code does something else.

## Verdict

The workflow is accurate in substance. The core rule holds in code:
- uid 200 can only *request* a loosening;
- only kernel-reported uid 205 can commit it, checked at open, read and write;
- expiry runs on a timer pulse;
- refusals are bounded and signed.

**Two statements are wrong** and one demo command fails as written:
- **W1:** "`locd` crash while held: no outcome receipt" is WRONG for mode requests. `locd` signs `guardian|mode-expired` on restart. It is right for OBD requests.
- **W2:** pre-flight "`ttctl reset` in the console" fails as root. `tt_super` accepts reset only from uid 200.

There is also **one overclaim to fix before the video:** "can't be done from … the internet". The demo itself uses a root SSH session, from which `ttctl confirm` would succeed.

## §1.2–1.3: final product

| # | Statement | Rating | Evidence |
|---|---|---|---|
| 1 | Screen "Sharing" → `tt_httpd` writes `unfollow off` to `/dev/location-ctl` | VERIFIED | `tt_httpd.c:1292-1294` `} else if (strcmp(action, "unfollow_off") == 0) { rc = write_device_cmd(TT_CONTROL, "unfollow off\n"); may_hold = true;` |
| 2 | `locd` calls `request_loosening()`; the mode does not change; a 15 s timer→pulse is armed | VERIFIED | `locd.c:518-521` `static int mode_command(enum tt_mode next) { if (next > mode) return request_loosening(next);`; `:510` `arm_pending_timer(TT_PENDING_MS);` (`TT_PENDING_MS = 15000`, `telltale.h`); `:1856` `SIGEV_PULSE_INIT(&expiry, self_coid, TT_LOC_PRIO, pending_code, 0);` + `timer_create(CLOCK_MONOTONIC, …)` |
| 3 | Receipt `driver\|mode-request\|sharing` (seq N) | VERIFIED | `:499-500` `uint64_t seq = ledger.chain.entries; if (tt_receipt(&ledger, now, "driver", "mode-request", tt_mode_name[target]) == -1)` |
| 4 | Screen text, chip, "no countdown", the X-ray dashed path | UNVERIFIED | Web code, not in scope. `tt_httpd` returns `{"ok":true,"pending":true}` (`:1351-1352`) |
| 5 | `ttctl confirm` drops to uid 205, reads `pending mode=sharing seq=N remaining_ms=…`, writes `confirm N` | VERIFIED | `ttctl.c:70` `if (geteuid() == 0 && tt_set_identity(TT_HMI) == -1)`; `:86-88` parses ` seq=` / ` remaining_ms=`; `:109` `snprintf(command, sizeof command, "confirm %llu\n", seq);` |
| 6 | `locd` checks the kernel uid at open **and** write, then `change_mode(sharing)` | VERIFIED | open `locd.c:742` `if (uid != TT_HMI && !(metadata_only && tt_driver(uid))) {`; read `:1073` `(attr == &confirm_attr && uid != TT_HMI)`; write `:1123` `if (uid != TT_HMI \|\| ocb->uid != TT_HMI) { /* re-checked: an fd can be passed on */`; commit `:579` `int status = change_mode(held.target);` |
| 7 | Receipts `in-car\|mode-confirm\|sharing:N`, then `driver\|mode\|sharing` | VERIFIED | `:570` `sign_request_outcome("in-car", "mode-confirm", tt_mode_name[pending.target], pending.seq, now)` (data `"%s:%" PRIu64`, `:364`); `change_mode` → `record_mode_receipt` `:269` `tt_receipt(&ledger, now, "driver", "mode", tt_mode_name[next])` |
| 8 | Console prints "in-car confirm: switch to sharing (request seq=N, … ms left)" and "committed: mode=sharing" | VERIFIED | `ttctl.c:107` `printf("in-car confirm: switch to %s (request seq=%llu, %lld ms left)\n", …)`; `:116` `printf("committed: mode=%s\n", target);`. For OBD this prints "committed: mode=OBD unblock" (awkward; see N3) |
| 9 | OBD Unblock → `request_obd_unblock(271)`, device stays blocked, `{"ok":true,"pending":true}` | VERIFIED | `tt_httpd.c:1305-1308` `write_device_cmd(TT_CONTROL, "obd unblock 271\n"); may_hold = true;`; `locd.c:446` `tt_receipt(&ledger, now, "driver", "obd-unblock-request", target)`; `obd_gw` refuses `unblock` from non-root (G1-C6, reviewed at G3a r1) |
| 10 | OBD confirm: `confirm_obd()`, `locd` (root) writes `unblock 271` to `/dev/obd`; receipt `in-car\|obd-unblock-confirm\|uid-271` | VERIFIED | `:465` `sign_request_outcome("in-car", "obd-unblock-confirm", target, pending.seq, now)`; `:470-472` `snprintf(cmd, …, "unblock %u\n", …); int fd = open(TT_OBD, O_WRONLY \| O_CLOEXEC);` |
| 11 | "Device status → flagged" | UNVERIFIED | `obd_gw.c` is outside this read. `run_m2` B6 asserted it at G1 |
| 12 | Rule: "Navigation is never gated" | VERIFIED for the open gate | `:727-735` only `client == CLOUD && mode == TT_UNFOLLOW` is refused at open; NAV has its own read path (`:1029`). Not re-traced for precision |

## §1.4: failure paths

| # | Statement | Rating | Evidence |
|---|---|---|---|
| F1 | **Expiry:** the timer pulse runs `end_pending("expired")`; the stricter mode stays; `guardian\|mode-expired` (or `obd-unblock-expired`); event `mode_request expired` | VERIFIED | `:548-549` `if (pending_expired_now()) { end_pending("expired", "guardian", "mode-expired");`; OBD kind mapping `:418` `snprintf(okind, …, "obd-unblock-%s", … kind + 5 …)`; `:407` `emit_mode_request(status, …)`. Also re-checked lazily at confirm (`:559-560`) and at read (`read_confirm`) |
| F2 | **Cancel** (Screen or `ttctl cancel`): `end_pending("cancelled")`, `driver\|mode-cancel`, event `cancelled` | VERIFIED | `tt_httpd.c:1295-1297` `"cancel\n"` (409 if none held); `ttctl.c:194-195` `control_write("cancel\n")`; `locd.c:1175-1178` `if (strcmp(command, "cancel") == 0) { if (!pending.active) return ENOENT; end_pending("cancelled", "driver", "mode-cancel");` |
| F3 | **Wrong uid:** `open()` → EACCES (`:741-746`); passed fd re-checked at write (`:1123`); **one** signed `uid-200\|confirm-refused` per request + a `refusal{…"not-in-car"}` event per attempt | VERIFIED | `:742-745` (quoted above) → `log_confirm_refusal(uid)` → `:602-606` `if (pending.active && !pending.refusal_signed && ledger.writable) { … sign_request_outcome(actor, "confirm-refused", …)`; `:611` `"{\"type\":\"refusal\",\"client\":\"uid-%u\",\"reason\":\"not-in-car\""`. Test: `run_c1.sh:101` `status 3 as 200 "$CTL" confirm`, `:116-118` "expected exactly 1 signed confirm refusal". **Residual (N1):** for a held **OBD** request the refusal receipt's target is `tt_mode_name[pending.target]` (the current mode), so it reads e.g. `confirm-refused\|unfollow:N` |
| F4 | **Stale confirm** (`ttctl confirm 41` while 42 is held): ESTALE; nothing commits | VERIFIED | `:563-564` `if (seq != pending.seq) return ESTALE;`; `run_c1.sh:121` `status 2 "$CTL" confirm 999999`. Note: `ttctl` prints "in-car confirm: switch to … (request seq=41 …)" **before** the refused write (`ttctl.c:105-107`), then `confirm: Stale …`. Do not show this on camera without explaining it (N3) |
| F5 | **Second mode request:** same target → no-op keeping the seq; different target → old one cancelled, new request + seq | VERIFIED | `:489-492` `if (pending.target == target) return EOK; … end_pending("cancelled", "driver", "mode-cancel"); /* superseded */` |
| F6 | **Mode request while OBD held (or the reverse):** EBUSY | VERIFIED | `:487-488` `if (pending.active && pending.obd) return EBUSY;`; `:438-439` `if (pending.active) return EBUSY;`. The Screen side: `tt_httpd` maps it to **HTTP 500 "Control action failed"** (`tt_httpd.c:1343-1346`), so W-4 is real |
| F7 | **Tightening while held:** instant; a held *mode* request is cancelled, a held *OBD* request is untouched | VERIFIED | `:522-528` `if (pending.active && pending.obd) return change_mode(next); … end_pending("cancelled", "driver", "mode-cancel"); if (next == mode) return EOK;` |
| F8 | **`locd` crash while held:** the request is dropped (fail-closed), the mode is restored from the signed ledger, **"No outcome receipt is written"** | **WRONG (mode) / VERIFIED (OBD)** | On startup `locd` signs an outcome for an open **mode** request: `:1802` `/* C1: a request held by a guardian that died is void; sign it expired. */`, `:1811-1812` `sign_request_outcome("guardian", "mode-expired", proof.request_target, proof.request_seq, voided_ts)`, `:1827-1828` `emit_mode_request("expired", …)`. `ledger.c:223-240` tracks only `driver\|mode-request`, so an **OBD** request held at the crash gets no outcome (as HANDOFF "Known limits" says). Fail-closed and `reconcile_mode` (`:1744`) are VERIFIED. **Correction:** "the request is voided on restart: `locd` signs `guardian\|mode-expired` and emits `mode_request expired` (an OBD unblock has no outcome receipt; the device stays blocked)". W-5 then has an event to clear on |
| F9 | **SOS while held:** independent; mode and pending unchanged | VERIFIED (by construction) | The crash/SOS path does not touch `pending` (no reference in the FIFO-40 thread). `reset_demo` clears `sos_deadline`, but that is not on this path |
| F10 | **`reset_demo`:** signs `demo-reset`, then holds a request to Sharing | VERIFIED, incomplete | `:681` `tt_receipt(&ledger, now, "driver", "demo-reset", …)`; `:698-699` `end_pending("cancelled", "driver", "mode-cancel"); return mode_command(TT_SHARING);`. Add: a held request (including an OBD unblock) is **cancelled first**, with a signed `mode-cancel` / `obd-unblock-cancel` |
| F11 | Never claimed: a physical button, "only the driver", coercion, a trusted path through `tt_httpd` | Consistent with code | — |

## §2: video script and pre-flight, feasibility on QNX

| # | Step | Rating | Evidence and fix |
|---|---|---|---|
| V1 | `ttctl as 200 /data/telltale/ttctl confirm` → "Permission denied"; the X-ray shows `uid-200 · not-in-car` | **VERIFIED: the syntax exists** | `ttctl.c:14-29` `as_user`: `argc < 4 \|\| geteuid() != 0` → EACCES, else `tt_set_identity(uid); execvp(argv[3], &argv[3]);`. The inner `ttctl` has euid 200, so `confirm()` does **not** drop (`:70`), `open()` hits `locd.c:742` → `log_confirm_refusal(200)` (event + one receipt), and `perror(argv[1])` prints `confirm: Permission denied` (exit 3, `ttctl.c:208-211`). The full path is needed unless `/data/telltale` is on `PATH` (C-3) |
| V2 | Pre-flight 1: "`ttctl reset` in the console" | **WRONG as written** | `ttctl reset` sends `TT_SUP_RESET_DEMO` to `tt_super` (`ttctl.c:128-141`, comment "uid 200 only"), and `tt_super.c:529` `if (uid != TT_DRIVER) { log_super_refusal(uid, op); tt_reply(rcvid, EACCES);`. Run from the root console, it prints `reset: Permission denied` and logs an `unknown-app` refusal. **Use `ttctl as 200 /data/telltale/ttctl reset`** (as `run_ai.sh` does: `as 200 "$CTL" reset`) or the Screen's reset button. Same fix in §2.4 |
| V3 | Pre-flight 2: `ttctl mode unfollow` | VERIFIED (root allowed) | `ttctl.c:59` writes `TT_CONTROL`; `write_control` `if (!tt_driver(uid)) return EACCES;` with `common.c:39` `return uid == 0 \|\| uid == TT_DRIVER;`. With a held request and mode already Unfollow, this **cancels** the hold (`locd.c:525-528`), so step 3's 16 s wait is unnecessary (harmless) |
| V4 | Pre-flight 3: `cat /dev/location-confirm` "as uid 205" prints nothing pending | VERIFIED, with wording | Run it as `ttctl as 205 cat /dev/location-confirm` (root `cat` is refused and logs a refusal). With nothing held it prints `none` (`read_confirm`), not nothing |
| V5 | Pre-flight 4: pre-type `ttctl confirm` in the **QEMU console** | UNVERIFIED | Whether `/data/telltale` is on the console shell's `PATH`: use `/data/telltale/ttctl confirm`. The doc already marks the `/dev/console` mapping as not verified |
| V6 | t=0.5 "the console prints the request line" | UNVERIFIED (not built) | Depends on tt/r3 item 7. Until it lands, this beat must not be narrated |
| V7 | **Timing within the 15 s expiry** | **FEASIBLE, with a margin of about 8 s** | The script commits at t ≈ 6.0–6.5 s after the click (the refused beat sits inside it). The heading "about 8 s, plus 6 s for the refused confirm" contradicts the table (6.5 s in total); restate it as "about 7 s including the refused confirm". **Risks:** (a) QEMU forwarder resets on the click (G1-C5: 3/10 loads lost a request); retry the tap if the Screen does not show "requested" within 1 s; (b) three focus switches (SSH → browser `X` → QEMU console) at human speed; (c) `ttctl as 200 …` exec on TCG takes about 0.1–0.5 s *(not measured)*. The doc's fallback ("let it expire on camera") is good |
| V8 | t=6.5 "Screen flips to Sharing; receipt strip shows `in-car · mode-confirm`" | VERIFIED (QNX side) / UNVERIFIED (UI) | Receipt per §1 #7; the UI rendering is not in scope |

## Overclaims (README and video)

| # | Wording | Issue | Correction |
|---|---|---|---|
| O1 | "Turning tracking back on **can't be done from a phone or the internet**" (§1.4 "Claimed"; narration t=0.5) | **Overclaim as stated.** A **root** shell (the demo's own SSH session on port 2222) can run `ttctl confirm`, which drops to 205 and succeeds. The rule is enforced against the car's **network service** (`tt_httpd`, uid 200), not against anyone with root access | "…can't be done through the car's app or web service: the network side can only ask. It needs the in-car control." Add to never-claim: "secure against someone with root access to the car". On camera, do not run the refused beat from a root SSH session without saying it is "running as the dashboard's service, uid 200" (which the narration does) |
| O2 | "QNX checks the identity of that control **at the kernel level**" / "QNX checks who is pressing, **in the kernel**" | Imprecise. The **kernel supplies** the caller's credentials (`ConnectClientInfo`/`iofunc_client_info_ext`); the **check** is in `locd`, a user-space resource manager (`locd.c:742`, `:1123`) | "QNX's kernel vouches for who is asking; the guardian process refuses anyone but the in-car control" |
| O3 | "the car keeps a signed receipt of **who** allowed it" | Acceptable. The receipt actor is `in-car` (uid 205), not a person | Keep; never say "which driver" |
| O4 | §1.4 F8 "an auditor reads [no outcome] as never granted" | Based on the wrong premise (F8) for mode requests | Reword per F8 |

## C-1: queued console notice (tt/r3 item 7), real-time-safety constraints

The constraints in the doc are right: open once, while root and before the ability drop (`locd.c:1875` `procmgr_ability(…)`); `O_NONBLOCK`; drop on EAGAIN; never from the FIFO-40 thread; `slog2f` as the record.

**Missing:**
1. **"After the reply" has no mechanism.** `locd`'s write handlers reply by returning to the resmgr layer, so "write after the reply" needs either an explicit `MsgReply` + `_RESMGR_NOREPLY`, or (simpler, and already used in `locd`) a **self-pulse** to the dispatch loop that performs the console write. Otherwise, specify "one non-blocking `write()` before returning is acceptable", because with `O_NONBLOCK` it is bounded anyway.
2. **Expiry runs at priority 25.** The expiry line is emitted from the timer pulse handler (`SIGEV_PULSE_INIT(&expiry, …, TT_LOC_PRIO, …)`, `:1856`). It must use the same non-blocking path, and never stdio.
3. **No stdio.** Use a preformatted, bounded buffer (≤ 160 B, one `write()`). Never `fprintf` to the console fd: stdio locks are shared with `stderr` (→ `super.log`).
4. **Rate limit.** uid 200 can create and supersede requests repeatedly (Discreet ↔ Sharing taps), one console line each. Coalesce to at most 1 line per second (as the refusal coalescing does), or print only on `held` and the final outcome.
5. **Privacy.** The line must never include coordinates or the fix. The proposed wording complies; state it as a rule.
6. **slog2 registration.** `slog2_register()` must also run before the ability drop. Check its return, and run if slog2 is unavailable (no `slogger2` in the image *(not verified)*).
7. **Video interleaving.** `ttctl confirm` prints its own two lines in the same console as `locd`'s "confirmed" line. Their order can interleave. Either drop `locd`'s confirmed line when the confirm came from that console, or rehearse it on target C.
8. **`O_NONBLOCK` semantics** on the qemu-virt console driver (`devc-*`) are *not verified*. Test that a flooded console returns EAGAIN rather than blocking.

## Other notes (code, not claims)

- **N1 · MINOR:** the `confirm-refused` receipt for a held **OBD** request is labelled with the current mode (`locd.c:605` `tt_mode_name[pending.target]`; `.target = mode` at `:450`). Use `uid-<n>` as the target when `pending.obd`.
- **N2 · INFO:** `run_c1.sh` covers uid 200/220/root refusals, the bounded receipt, ESTALE, commit, expiry and cancel (sections 1–6). It does not cover the `locd`-restart void (F8). `run_c1` section 7 ("proof stable across … SIGKILL restarts") is adjacent; add an explicit assertion of `guardian|mode-expired` after `slay locd` with a held request.
- **N3 · XS (ttctl UX):** on ESTALE, `ttctl` prints "switch to … seq=41" before failing. For OBD it prints "committed: mode=OBD unblock". Print after a successful write, and use "committed: OBD unblock".

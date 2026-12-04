# Study notes: Principal QNX Specialist (`tt-qnx-principal-claude`)

- **Date:** Dec 5, 2026.
- **Branch:** `tt/httpd`. Code references are to this branch at `24bc3b7`+ (the C1 work).
- **Method:** official QNX SDP 8.0 pages only.
  - A research subagent fetched 26 pages.
  - I re-fetched and checked the four facts C1 depends on (timer_create registration, `_RESMGR_NOREPLY`, ClockCycles on SMP, ConnectClientInfo). Those are marked **(verified by me)**.
  - Everything else comes from the subagent's fetch transcripts and is marked as such where it matters.
- **Unconfirmed items** are labelled; nothing here is from memory.

## 1. Resource managers and delayed replies (`_RESMGR_NOREPLY`)

**Docs:**
- [Performing the reply in the server](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.resmgr/topic/read_write_RETURNandREPLY.html) (verified by me)
- [MsgReply()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgreply.html)
- [Unblocking clients](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.resmgr/topic/read_write_unblocking.html)
- [resmgr_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_attach.html)

**Key facts:**
- `_RESMGR_NOREPLY` tells the library not to reply. You use it either because you have already replied yourself, or because you will reply later: "Save at least the ctp->rcvid … Just remember to do the MsgReply*() at some time to unblock the client."
- Outside the handler, use `MsgReply()`/`MsgReplyv()`, never `resmgr_msgreply()`.
- Any thread may reply, once per receive. `MsgReply` fails with `ESRCH` if the client is gone, is no longer REPLY-blocked, or its connection was detached.
- A blocking resmgr "needs to maintain a list of blocked clients". Otherwise a client can stay blocked forever after its fd is detached.
- `resmgr_attach` needs `PROCMGR_AID_PATHSPACE`. The handle must start with an `iofunc_attr_t`.

**How this applies to our code:**
- `locd.c:read_reply()` replies itself, then returns `_RESMGR_NOREPLY`. This is the documented "already replied" case. It advances `ocb->base.offset` only when the reply succeeded.
- `locd.c:read_location()` (the SOS branch) stores `rcvid` in `sos_waiters[]` (max 8) and returns `_RESMGR_NOREPLY`. The FIFO-40 thread replies later in `wake_sos_waiters()` with `MsgReply`/`MsgError`. This is the documented "reply later" case, with the blocked-client list the docs require.
- **C1** deliberately does *not* hold confirm writes blocked. `write_confirm()` replies at once, and the pending state lives in `locd`, not in a parked rcvid. Reasons:
  - a blocked `ttctl` would need its own unblock path;
  - the hold must survive the HMI process exiting.

**Risk:**
- `wake_sos_waiters()` writes `w->ocb->base.offset` from the crash thread while the dispatch thread may be using the same OCB. This is protected only because the waiter slot is held under `sos_lock`. `close_ocb_device()` removes the waiter under that lock before the OCB is freed, so it is correct as written.
- Any future direct OCB access outside `sos_lock` would race.

## 2. Unblock and disconnect

**Docs:**
- [ChannelCreate()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/channelcreate.html)
- [_msg_info](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/_msg_info.html)
- [iofunc_unblock_default()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_unblock_default.html)
- [Handling client unblocking](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.resmgr/topic/signals_HANDLING_UNBLOCKING.html)
- [name_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/n/name_attach.html)

**Key facts:**
- With `_NTO_CHF_UNBLOCK`, a REPLY-blocked client cannot leave until the server replies. The kernel sends `_PULSE_CODE_UNBLOCK` with value = rcvid. The resmgr library sets this flag and turns the pulse into `_IO_UNBLOCK`.
- The documented race guard is: `if (MsgInfo(rcvid,&info)==-1 || !(info.flags & _NTO_MI_UNBLOCK_REQ)) return _RESMGR_NOREPLY;`. You unblock by replying to the *original* call, for example `MsgError(rcvid, EINTR)`.
- `_NTO_CHF_DISCONNECT` delivers `_PULSE_CODE_DISCONNECT` once all of a client's connections are detached.
- `name_attach()` channels get `_NTO_CHF_COID_DISCONNECT | _NTO_CHF_UNBLOCK | _NTO_CHF_DISCONNECT`.
- On close, walk the blocked list and `MsgError` each match.
- Not confirmed in the docs read: `close_ocb` behaviour for a client killed while REPLY-blocked.

**How this applies to our code:**
- `locd.c:unblock_device()` calls `iofunc_unblock_default()` first, then matches the waiter, checks `_NTO_MI_UNBLOCK_REQ` and calls `MsgError(EINTR)`. This is exactly the documented pattern.
- `close_ocb_device()` calls `MsgError(ECANCELED)` on any leftover waiter for the OCB.
- `ipc.c:tt_disconnect()` does `ConnectDetach(scoid)` on `_PULSE_CODE_DISCONNECT` for the fixed-priority crash channel.
- `run_core3.sh` §4 exercises 10 kill-while-blocked cycles against 8 slots (CORE3_RESULTS.md).

**Risk:** none new. C1 adds no blocked clients.

## 3. Credentials (kernel-verified uid)

**Docs:**
- [ConnectClientInfo()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/connectclientinfo.html) (verified by me)
- [ConnectClientInfoExt()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/connectclientinfoext.html)
- [iofunc_client_info_ext()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_client_info_ext.html)

**Key facts:**
- `cred` is "the user and group ID credentials of the sending process". The kernel looks it up by `scoid`, so it is not taken from the client's message.
- `iofunc_client_info_ext()` calls `ConnectClientInfoExt()`.
- The group flag is **`_NTO_CLIENTINFO_GETGROUPS`** (not `IOFUNC_…`).
- `O_REALIDS` swaps real and effective IDs.
- With `ngroups = 0`, only the count of groups is reported.
- **Not confirmed:**
  - the `_cred_info` field list (that page was not fetched);
  - a sentence literally saying "kernel-verified". It is implied by the scoid lookup.

**How this applies to our code:**
- `ipc.c:tt_client_uid()` uses `ConnectClientInfo(scoid,&ci,0)` and returns `ci.cred.euid`.
- **C1** re-checks the uid on every connect *and* every I/O message:
  - `locd.c:open_device()` allows only uid 205 to open `/dev/location-confirm` for read or write.
  - `write_confirm()` checks the sender's uid again *and* `ocb->uid`, so an fd passed to another process cannot confirm.
  - `read_device()` re-checks too.
- `ttctl.c:confirm()` run as root drops to uid 205 with `setgid`/`setuid` (`common.c:tt_set_identity`) *before* opening. So the kernel reports 205, not 0, and root itself is refused (tested: `run_c1.sh` §2).

**Risk:**
- Authorization is on `euid`. A setuid binary owned by uid 205 would let anyone confirm.
- The target image has none, but `deploy.sh` must never install one. This belongs in the threat model.

## 4. Priority inheritance in message passing

**Docs:**
- [Priority inheritance and messages](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Priority_inheritance_messages.html)
- [ChannelCreate()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/channelcreate.html)

**Key facts:**
- "The threads that receive messages within the server inherit the priorities of the sending threads and pulses." The boost happens before the receive.
- The priority does **not** revert when the server replies.
- `_NTO_CHF_FIXED_PRIORITY` suppresses inheritance.
- If the server lacks `PROCMGR_AID_PRIORITY`, a privileged sender priority is clamped to the highest unprivileged priority.
- Not confirmed from a fetched page: mutex `PTHREAD_PRIO_INHERIT` semantics.

**How this applies to our code:**
- The `locd` dispatch channel keeps inheritance, so an SOS read is served at 35 and a cloud read at 10 (see `run()`). The crash channel is fixed at 40 (`ipc.c:tt_fixed_channel`).
- **C1:** the expiry timer pulse is created with `SIGEV_PULSE_INIT(..., TT_LOC_PRIO=25, ...)`, so expiry runs at the guardian's base priority whatever the last sender was.
- The `ttctl confirm` write runs at the console shell's priority. That is acceptable: confirming is not time-critical.

**Risk (real-time, D0-F05/C5):**
- `tt_super`'s FIFO-30 thread now does a blocking write to `/dev/location-ctl` for `reset_demo` (my C2 change), which includes a ledger `fsync`. `locd` runs that write at 30 because of inheritance, which is above its own base of 25. This is bounded (two receipts) but is network-triggered work above the guardian.
- It must move to the T-CORE-4 non-fixed web channel (C5). I recorded this in `HANDOFF.md` §C1.

## 5. procmgr_ability, abilities and timer events

**Docs:**
- [procmgr_ability()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_ability.html)
- [Abilities reference](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.security.system/topic/manual/abilities_reference.html)
- [timer_create()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/t/timer_create.html) (verified by me)
- [MsgRegisterEvent()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgregisterevent.html)

**Key facts:**
- `PROCMGR_ADN_ROOT` changes the abilities a process has while its euid is 0. `AOP_DENY` disallows an ability and `AOP_LOCK` freezes it.
- `PROCMGR_AID_EOL` combined with flags applies them "to all the unlocked abilities that you didn't specify". This is the deny-the-rest idiom. Use one tuple per ability; do not OR them.
- **There is no `PROCMGR_AID_TIMER` in 8.0.** About timer_create: "The event doesn't need to be registered". `PROCMGR_AID_CONNECTION` is needed only for a pulse to a process owned by *another user*.
- `MsgRegisterEvent` (secure events) is for server→client `MsgDeliverEvent`.

**How this applies to our code:**
- `locd.c:run()` creates the C1 timer (`timer_create(CLOCK_MONOTONIC, SIGEV_PULSE→self_coid)`) before `procmgr_ability(0, PROCMGR_ADN_ROOT|PROCMGR_AOP_DENY|PROCMGR_AOP_LOCK|PROCMGR_AID_EOL)`.
- Per the docs this ordering is not required, because the pulse goes to our own process. It is still the safe choice, and arming the timer with `timer_settime` later needs no ability.
- Verified on target B: expiry fired 15 004 ms after the held event in both full runs (`C1_RESULTS.md` §5).

**Risk:**
- `locd` is still euid 0 after dropping abilities. File access to `/data/telltale` relies on DAC as root.
- A full uid drop would be stronger, but the key file is root:0600.

## 6. ClockCycles, SMP and QEMU

**Docs:** [ClockCycles()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clockcycles.html) (verified by me).

**Key facts:**
- "QNX OS requires that the hardware underlying ClockCycles() be synchronized across all processors on a multicore system." So you "don't have to call ThreadCtl(_NTO_TCTL_RUNMASK, …)".
- Use `SYSPAGE_ENTRY(qtime)->cycles_per_sec` for the rate.
- On AArch64 it reads `CNTVCT_EL0`, with the frequency taken from hardware.
- There is no note about emulators.

**How this applies to our code:**
- `locd.c:crash_loop()` pins to CPU 0 with the comment "per QNX 8.0 SMP ClockCycles() guidance". **That comment misstates the docs.** The pin is harmless, but the stated reason is wrong. Fix the wording, or justify the pin as cache/jitter isolation.
- Under QEMU TCG the virtual counter is emulated. `latency_us` and `e2e_latency_us` must stay labelled "emulated (QEMU, A/B only)", as `CORE3_RESULTS.md` does.

## 7. Dispatch helpers

**Docs:**
- [pulse_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/pulse_attach.html)
- [message_connect()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/message_connect.html)
- [iofunc_open()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_open.html)
- [iofunc_write_verify()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_write_verify.html)
- [Handling the _IO_WRITE message](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.resmgr/topic/read_write_HANDLING_WRITE_MSG.html)

**Key facts:**
- `MSG_FLAG_ALLOC_PULSE` allocates a unique code. The handler must return 0.
- `MSG_FLAG_SIDE_CHANNEL` gives a coid above any fd.
- `iofunc_open()` does the POSIX access check, and calls `iofunc_client_info_ext()` itself if no info is passed.
- `iofunc_write_verify()` returns `EBADF` without write access and `EBADMSG` for short messages.
- For write data, the docs "recommend that you reread it into your own buffer".

**How this applies to our code:**
- `locd.c:get_command()` (C1 refactor) reads with `resmgr_msgget()` into a bounded buffer and rejects NULs and oversize input.
- The pending-timer pulse and the SOS pulse each get an allocated code on the `self_coid` side channel.

## 8. Our system, the audits and the competition

**Read:**
- `main:docs/architecture/` (SYSTEM, INTERFACES, RISKS, ADR-0004/0007/0008/0011/0013, D0-ASSESSMENT, CAPTAIN-DECISIONS-D0)
- `main:docs/audits/`
- `main:docs/compliance/rules-snapshot-2026-12-04.txt`, COMPLIANCE.md and official-resources.md
- `main:docs/research/qnx-hackathon-winners.md`

A briefing subagent digested these. I checked the D0/C1 items myself against the files.

**Judging** (rules L185–L195): four criteria, **equally weighted**:
1. Technological Implementation
2. Design
3. Potential Impact
4. Innovation & AI Creativity

Ties go to the first criterion (L213). The bonus "Best Use of QNX-specific Technologies" (L203) names message passing, resource managers, real-time and security policies.

**Must-dos that affect code:**
- The project must work as shown in the video (L91).
- Show it really runs on QNX 8.0 (L109).
- Name the files, functions and output (L137).
- MIT licence; no third-party trademarks; synthetic data only.
- QEMU timings labelled "emulated".
- No "cryptographic proof" wording (G0-06).

**C1 contract points:**
- D6 adds `pending`, `mode_request{mode,status,seq,ts_ms}` and `cancel_request`. Confirmation happens on the console only.
- INTERFACES warns that `tt_httpd` reads line 1 of `/dev/location-ctl` with a fixed `sscanf`. **So C1 adds the `pending` line at the end and leaves line 1 unchanged.**
- D0-F02(c) names the event `mode-request-expired`, while D6 says `status:"expired"`. I implemented D6 and flagged the mismatch.

## Top 5 technical risks or opportunities I see in our system

1. **Risk: the C1 guarantee is invisible until `tt_httpd` surfaces it (G1 condition 1 + D6).**
   - `tt_httpd.c:handle_post_control()` writes `unfollow off\n`. `locd` now returns success but holds the change, so `/api/state` keeps reporting `mode=unfollow`, with no `pending` and no `{"pending":true}`.
   - The dashboard will look broken in the video's key beat unless the primary implementer:
     - parses the `pending …` line;
     - maps `cancel_request` to a `cancel` write;
     - forwards `mode_request` events.
   - The interface is specified in `HANDOFF.md` §C1.
2. **Opportunity: "even the dashboard can't re-enable tracking" is now OS-enforced and demonstrable.**
   - `run_c1.sh` §2 shows uids 0, 200 and 220 refused with EACCES by `locd`. Only uid 205 commits.
   - Expiry is a kernel timer pulse, not polling. Every outcome is a signed ledger entry.
   - This is our strongest bonus-prize story (resmgr + kernel credentials + pulses + signed audit). It should get its own beat in the video and its own row in the README.
3. **Risk: network-triggered work above the guardian's priority (D0-F05/C5).**
   - `tt_super`'s FIFO-30 thread serves uid-200 actions. C2 adds a blocking `locd` write with `fsync` on that thread.
   - Combined with B-5 (`call_super` blocking up to 7 s), an attacker spamming `reset_demo` can occupy priority 30.
   - C5's split (restart-only FIFO-30 thread; web actions on an inheriting channel) should land before the "SOS under attack" measurement.
4. **Risk: other loosenings still bypass any confirm.**
   - `tt_super.c` `TT_SUP_RESET_DEMO` also runs `set_obd_blocked(false)`, which unblocks a flagged OBD dongle.
   - Through `/api/control` `obd_unblock` and the C4 direct write, uid 200 can unblock without the in-car confirm.
   - By the same logic as C1, that is a security loosening. The `locd` pending mechanism is reusable here (an `obd_gw` request plus a uid-205 confirm). This needs a Captain decision.
5. **Risk: proof semantics.**
   - `verified=` is `ledger.writable` (`locd.c:read_control`), not an actual chain verification (D0-F10/ADR-0013 dissent).
   - C1 fixed the F03 part: a signed loosening closes the unfollow window, both in memory and in `tt_ledger_scan`. Refusal windows now survive SIGKILL (R-11 closed for `locd`).
   - But a judge reading `verified=1` will assume it was verified. Either compute it (cache a `tt_verify` every ≤5 s off the dispatch thread) or rename it `writable`.
   - Also fix the misleading ClockCycles runmask comment (§6).

# ADR-0008: Supervisor = fork/exec `tt_super`, which also brokers privileged actions

- **Status:** Accepted (T-CORE-1 scope 3; Part B "control channel in `tt_super`").
- **Decision:**
  - One thread at FIFO 30 does `fork/execv`, `waitpid(WNOHANG)` after SIGCHLD interrupts `MsgReceive`, and backoff from 100 ms to 3.2 s.
  - Readiness for `locd` arrives over a pipe.
  - The same thread serves `telltale_super`, a fixed-priority channel at 30: status, crash, kill, OBD, ledger verify, tamper copy, reset.
- **Alternatives:**
  - QNX `procmgr_event_notify(PROCMGR_EVENT_PROCESS_DEATH)` delivering a **pulse** on the same channel ([doc](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_event_notify.html), verified to exist in 8.0);
  - `posix_spawn` with QNX extensions;
  - a separate broker process.
- **Consequences:**
  1. Web-triggered work runs at FIFO 30 above `locd`/`gnss_sim`/`obd_gw`, because the channel is fixed-priority. `GET /api/ledger/verify` needs no auth and does an O(n) HMAC pass at 30 (`tt_super.c:385-415`).
  2. While handling `TT_SUP_CRASH`, the supervisor sits in `MsgSend` to `crashd` for up to 6.5 s (`tt_super.c:511-521`). If a child dies in that window, its restart is delayed by that long.
  3. A root process does work on behalf of a network-facing uid, which widens the privileged surface.
- **Deputy: DISSENT (partial).**
  - Keep `tt_super` as the restart authority, and make restart the **only** thing its FIFO-30 thread does.
  - Death arrives as a pulse (`procmgr_event_notify`) on that channel.
  - Move the privileged actions to a second thread **on a non-fixed-priority channel**, so priority inheritance runs a uid-200 OTHER-10 request at 10.
  - Alternatively, eliminate actions that don't need root: `obd_block` can go straight to `/dev/obd` (ADR-0012).
  - Ledger verify needs the root-only HMAC key, so it should become a `locd` operation exposed through `/dev/location-ctl`. `locd` already holds the key and the chain head, so verifying is cheap: compare the cached head, then do a full pass only on demand, run at the requester's priority. The tamper demo can stay in `tt_super`, but on the non-fixed channel.
  - **Cost:** about 0.5 day.

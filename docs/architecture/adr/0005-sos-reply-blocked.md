# ADR-0005: SOS delivery by reply-blocking (G0-02, T-CORE-3)

- **Status:** Accepted. T-CORE-3 APPROVED at `2b59fca`.
- **Decision:**
  - The sos client issues a blocking `read()` on `/dev/location`.
  - `locd` parks the rcvid (`_RESMGR_NOREPLY`, up to 8 slots).
  - The FIFO-40 crash thread `MsgReply`s the coordinates immediately after the atomic release.
  - Unblock (`iofunc_unblock_default` + `_NTO_MI_UNBLOCK_REQ`) and `close_ocb` release parked rcvids.
  - The client computes `e2e_latency_us` from crashd's `ClockCycles` stamp and reports it via `_IO_MSG`.
- **Alternatives:** 1 Hz polling (M1; rejected by G0-02); a pulse to the sos client followed by a read (two hops).
- **Consequences:**
  - The e2e median is about 510 µs, emulated (`CORE3_RESULTS.md`).
  - The receipt for SOS is written asynchronously, through a side-channel pulse to the dispatch thread.
  - **Data race:** `last_crash` (a 3-field struct) is written by the crash thread outside `sos_lock` (`locd.c:870`). It is read by the dispatch thread under `sos_lock` in `read_location` and with no lock in `receive_fix` (`locd.c:840`). This can produce a torn read on SMP (D0-F12, minor).
- **Deputy: concur.** This is now the best "QNX semantics as the safety mechanism" story in the project. The video should show it.

  T-CORE-3-r1 F3 is **wrong**: the stamp *is* taken in `crashd` (`crashd.c:17-19` → `locd.c:854` `start = pulse->value.sival_ptr` → `format_sos_reply`). Do not change the wording to "locd pulse-receipt timestamp".

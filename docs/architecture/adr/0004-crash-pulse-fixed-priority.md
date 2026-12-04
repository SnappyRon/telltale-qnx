# ADR-0004: Crash release via a fixed-priority pulse channel (FIFO 40) and ClockCycles

- **Status:** Accepted.
- **Decision:**
  - `crashd` (uid 260, FIFO 40) sends `MsgSendPulsePtr(code 42, prio 40, sival = ClockCycles())` to `telltale_locd`.
  - That channel is `_NTO_CHF_FIXED_PRIORITY`, so the receiving thread stays at 40.
  - `locd` validates the sender uid via `ConnectClientInfo(pulse->scoid)`.
  - Both ends are pinned to CPU 0 for SMP-safe `ClockCycles` deltas (F5.2).
- **Alternatives:** a signal (not prioritized, not identity-bearing); MsgSend (blocks the sensor).
- **Consequences:** pulse → in-memory release is 30–49 µs warm (emulated; T-CORE-2-A-r1, T-CORE-3-r1 §5).
- **Deputy: concur.** Doc reference: [ChannelCreate()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/channelcreate.html). `_NTO_CHF_FIXED_PRIORITY` "suppress[es] priority inheritance when receiving messages".

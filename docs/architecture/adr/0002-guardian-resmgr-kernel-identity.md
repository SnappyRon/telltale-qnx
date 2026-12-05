# ADR-0002: Location guardian as a resource manager with kernel-verified identity

- **Status:** Accepted (spike Dec 3, M1).
- **Context:** the claim is "the OS enforces it, not a promise". Identity must not be client-supplied.
- **Decision:**
  - `locd` owns `/dev/location`, `/dev/location-ctl` and `/dev/location-ledger`.
  - `ConnectClientInfo()` is checked on **every** open, read, write and msg, not only at open. This defeats fd passing (T-CORE-1-r1 `fd_escalate`).
  - Policy is per uid.
  - `procmgr_ability` deny+lock runs after attach.
- **Alternatives:**
  - `/dev/location` with Unix permissions only: coarse, with no per-client precision.
  - A daemon with sockets and `SO_PEERCRED`: Linux-equivalent, so no QNX story.
- **Consequences:**
  - This is the strongest QNX-native element, and the auditor scored it so.
  - The single dispatch thread serializes receipt `fsync`s with reads (G0-08).
- **Deputy: concur.** Consider a 2-thread pool (`thread_pool_create`) only if the load test (D0-M4) shows SOS-unrelated jitter that matters. SOS no longer depends on the dispatch thread (ADR-0005).

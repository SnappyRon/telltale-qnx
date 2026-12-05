# ADR-0006: Signed hash-chained ledger (HMAC-SHA256), receipt leases, D1 kinds

- **Status:** Accepted (M1 + R5 + D1).
- **Decision:**
  - The line format is `seq|ts_ms|client|precision|data|mac`. `mac = HMAC(key, body | previous_mac)`.
  - The key is device-generated (root 0600).
  - A 30 s receipt lease is written and fsynced *before* the first disclosure it covers.
  - D1 adds `driver|mode|<mode>` and coalesced `guardian|refused|<client>:<n>` (30 s windows).
  - `ledger.count` detects truncation.
- **Alternatives:**
  - Ed25519 signatures: verifiable by third parties, but too costly in C this late (G0-06).
  - One receipt per read: fsync per second.
- **Consequences:**
  - The chain is tamper-evident only against anyone without the key; root can re-sign (G0-06).
  - The per-refusal timestamps in the signed record are lost (T-CORE-3-r1).
  - Pending refusal counts live in memory and are **lost** if `locd` dies before the window flushes. The live proof count and the post-restart rescan can then disagree (minor).
- **Deputy, concur with note:**
  - The "verified" bit exposed to the proof card is not a verification (see ADR-0013).
  - Any writer of `state` other than `locd` breaks the D1 invariant "mode changes are signed" (D0-F03).

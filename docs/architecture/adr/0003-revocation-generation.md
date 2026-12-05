# ADR-0003: Revocation by generation counter; discreet does not revoke

- **Status:** Accepted (M1; F3 fix in Part A).
- **Decision:**
  - Each OCB records `generation` at open.
  - `unfollow` bumps the global generation, so already-open cloud handles fail with `EACCES` forever.
  - `sharing → discreet` downgrades to city precision without revoking.
- **Alternatives:** close client connections from the server (`ConnectDetach` of the scoid): more brutal, and it gives the client a confusing error.
- **Consequences:** this is the demo's clearest "OS enforces" moment (A2).
- **Deputy: concur.**

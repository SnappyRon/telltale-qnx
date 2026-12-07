# ADR-0016: Runtime `procmgr_ability` instead of a compiled security policy

- **Status:** Accepted (HANDOFF §7).
- **Decision:** least privilege through uids plus `procmgr_ability` deny+lock at runtime, so the stock `mkqnximage` guest needs no rebuild.
- **Consequences:**
  - This works and is visible.
  - However, the bonus criterion explicitly names "security policies" (rules line 203), and past winners rarely went deep on QNX APIs.
- **Deputy, concur with note:** keep it for the core. If schedule allows after G2, a minimal `secpol` for the five Telltale types would be the single most "QNX-only" addition available. Not verified: the `mkqnximage` support for secpol and the effort. Spike it for at most 2 h before committing. It is **not** in the top 5.

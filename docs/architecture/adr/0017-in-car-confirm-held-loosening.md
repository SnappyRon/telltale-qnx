# ADR-0017: Privacy loosening is held in `locd` until an in-car uid confirms (C1, C2, D6)

- **Status:** Accepted (`CAPTAIN-DECISIONS-D0.md` C1/C2/D6). Implemented at `938706d` (`7b36b93`, `afc5480`, `bdac185`). Independently re-run by the Auditor (`run_c1.sh` PASS 1–9). **Supersedes ADR-0011's browser-hold decision.**
- **Context:** the product claim follows CA SB 1394: only a driver in the car can re-enable tracking. A browser hold is a promise, not enforcement.
- **Decision:**
  - Any loosening write (`unfollow_off`, unfollow → discreet, `reset_demo` → sharing) produces a signed `driver|mode-request` receipt and a `mode_request{held}` event, and arms a 15 s `timer_create` → pulse.
  - The mode commits only on `confirm <seq>`, written to `/dev/location-confirm` by kernel-verified **uid 205**. The uid is checked at open and again at every write, which is fd-passing safe.
  - Outcomes are signed: `in-car|mode-confirm`, `guardian|mode-expired`, `driver|mode-cancel`, and `uid-N|confirm-refused` (one per request).
  - Tightening stays immediate.
  - `reset_demo` signs `demo-reset`, then follows the same held path.
  - On restart, the pending request is dropped (fail-closed), and `reconcile_mode()` makes the last signed mode win over the state file.
- **Alternatives:**
  - the browser hold (rejected; ADR-0011 dissent);
  - a token from the console (weaker, because the token can travel);
  - `secpol`-typed confirm (stronger, but more effort than we can afford).
- **Consequences:**
  - The strongest "OS enforces it" beat in the demo.
  - In this demo, "uid 205" is reached through `ttctl` from a root console. Wording must say "root is trusted; the console stands in for the steering-wheel button" (G1-06).
  - `obd_unblock` is a loosening outside this rule (G1-06 / G1-C6).
- **Deputy: concur.** Record a decision for `obd_unblock`: either the same pattern in `obd_gw`, or an explicit exception with its reason.

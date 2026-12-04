# Core handoff: Codex → Agy (Dec 4, 2026, ~21:52 AEDT)

**Why:** the Operator paused Codex. All work below was written by `tt-core-impl-codex` (GPT-6.2) in about 20 minutes. The Captain preserved it, verified it, and committed it on `tt/core`.

## What exists (all under `telltale/qnx/`, ~2,250 lines)

| File | Purpose |
|---|---|
| `include/telltale.h`, `ipc.h`, `ledger.h` | Shared types, IPC message formats, ledger API |
| `src/locd.c` (638) | Location guardian: `/dev/location`, `/dev/location-ctl`, `/dev/location-ledger`; per-uid policy; generation revocation; persisted mode (fail-closed); crash pulse; counters |
| `src/ledger.c` | Hash-chained HMAC ledger, persisted to `/data/telltale/ledger.log`, verified at start |
| `src/tt_super.c` (345) | Supervisor: spawn table (uids, priorities), restart with backoff, key generation, `guardian_restart` events |
| `src/gnss_sim.c` | Route replay → `locd` |
| `src/clients.c` | `tt_client` roles: nav, cloud, insurer, sos (cloud has a non-compliant mode) |
| `src/crashd.c` | Crash pulse sender (uid 260, FIFO 40) |
| `src/ttctl.c` | Control CLI (mode, crash, state) |
| `src/events.c`, `common.c`, `ipc.c` | `events.jsonl` appender and helpers |
| `Makefile` | qcc, `-Wall -Wextra -Werror`, gnu17. **Builds clean** (Captain rebuilt from clean) |
| `deploy.sh` | Deploy to `/data/telltale` |
| `test/run_m1.sh` (210) | On-target acceptance script |

**Deployed and running** on QEMU (`tt_super` supervising `locd`, `gnss_sim`, `crashd`, 4× `tt_client`).

## Acceptance status (run by the Captain; output in `test/M1_RESULTS.md`)

| Criterion | Status |
|---|---|
| A1 per-uid precision | ✅ PASS |
| A2 revoke a held handle; non-compliant cloud 0/50 | ✅ PASS |
| A3 only uid 200 or root controls mode and reads the ledger | ✅ PASS |
| A4 crash pulse releases SOS; `latency_us` event (734 µs, emulated) | ✅ PASS |
| A5 `slay locd` → restart, mode restored ("unfollow"), SOS still released; downtime 143 ms | ✅ PASS |
| A6 ledger persisted, prefix matches byte for byte, one-byte tamper detected | ✅ PASS |
| A7 zero warnings / every QNX call checked / no secrets | 🟡 **Build is clean**; the error-checking audit is not done. **Possible issue:** `pidin` shows `locd` threads at **10f** and **40f**, while its log says `dispatch_base=25 FIFO`. Investigate whether the dispatch thread priority matches ARCHITECTURE §3 (FIFO 25) |
| A8 `M1_RESULTS.md` + `HANDOFF.md` | 🟡 `M1_RESULTS.md` written by the Captain; **you write `HANDOFF.md`** |

## Remaining work for the new implementer
1. **A7 audit:**
   - every QNX/POSIX call is error-checked;
   - no unbounded buffers;
   - signed time maths;
   - the `locd` priority discrepancy above (fix or document with a reason);
   - no secrets committed (the key is generated on target into `/data/telltale/key`, mode 0600 — good).
2. **Ledger growth:** ~1 receipt per second per leaving client (462 entries in a few minutes). Decide whether to log only on change or per session, or add rotation and verification limits. Document the choice; keep the contract semantics.
3. Write `telltale/qnx/HANDOFF.md`: how to build, deploy and test; A1–A8 with evidence; known gaps.
4. Make small, clear commits on `tt/core`.
5. Reply "M1 ready for review" so the Captain can hand off to `tt-core-rev-agy`.

**Reviewer feedback so far:** none. The reviewer (`tt-core-rev-agy`) has only written its plan in `telltale/reviews/T-CORE-1-plan.md`; read it, since it lists the adversarial cases it will test.

# T-CORE-1: QNX core, milestone 1 (guardian, sim, clients, crash pulse, supervisor)

**Department:** Core · **Branch:** `tt/core` · **Worktree:** `../QNX-hackathon-worktrees/core`
**Read first:**
- `telltale/ARCHITECTURE.md`
- `playground/telltale/locd.c`
- `playground/telltale/RESULTS.md`
- `playground/actiondir/actiond.c`
- `qnx_core/src/supervisor.c`
- `CLAUDE.md` (build and run)

## Scope
1. `telltale/qnx/src/locd.c`: production version of the spike.
   - Policy and identity exactly as in ARCHITECTURE §3.
   - Ledger persisted (append-only) to `/data/telltale/ledger.log`, and reloaded and re-verified at start.
   - Mode persisted to `/data/telltale/state`, read **before** `resmgr_attach` (fail-closed).
   - Crash release through a pulse on its own channel (registered with `name_attach("telltale_locd")`), with latency measured via `ClockCycles()`.
   - The HMAC key is read from `/data/telltale/key` (generated at first boot by `tt_super`), never compiled in.
2. `gnss_sim.c` (route replay → `locd` via MsgSend; trip markers), `clients.c` (one binary, role from argv: nav/cloud/insurer/sos; cloud `--noncompliant`), `crashd.c`.
3. `tt_super.c`:
   - spawn table with uids and priorities (§3);
   - restart on death with backoff;
   - logs restart downtime;
   - writes `/data/telltale/events.jsonl` (one JSON per line, the event types of §4) so `tt_httpd` can stream it later.
   All processes append their events to that file through a tiny shared helper (`events.c`, `O_APPEND`, one write per line).
4. `Makefile` (qcc, `-Wall -Wextra -Werror`, std=gnu17) and `deploy.sh` (scp to `/data/telltale`, stop → staged copy → mv → start, as `tools/qemu/deploy-core.sh` does).
5. `telltale/qnx/test/run_m1.sh`: an on-target acceptance script (pattern: `playground/telltale/run_tests.sh`).

## Acceptance criteria (the reviewer verifies each on QEMU)
- [ ] A1: per-uid precision is correct (nav exact, cloud exact/city/none by mode, insurer speed only, sos none until crash, unknown uid refused)
- [ ] A2: unfollow revokes an already-open cloud handle; non-compliant cloud gets 0/50
- [ ] A3: only uid 200 or root can change mode or read the ledger
- [ ] A4: crash pulse releases SOS; the `crash` event includes `latency_us` (QEMU, labelled emulated)
- [ ] A5: `slay locd` → `tt_super` restarts it; mode is restored before the first client is served; a `guardian_restart` event is logged; SOS works after the restart
- [ ] A6: ledger survives restart, verifies intact, and detects a one-byte edit
- [ ] A7: builds with zero warnings; no secrets or binaries committed; every QNX call is error-checked
- [ ] A8: `run_m1.sh` output is pasted into `telltale/qnx/test/M1_RESULTS.md` (real output, not edited)

**Out of scope (later cards):** `tt_httpd`, `obd_gw`, `ble_sim`.

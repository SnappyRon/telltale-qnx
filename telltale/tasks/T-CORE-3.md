# T-CORE-3: provable "off" and measured SOS wake-up (from audit G0-01, G0-02)

**Owner:** `tt-core-backup-impl-agy` (account 4).
**Branch:** `tt/httpd`. First run `git merge tt/core` so you build on Part A + Part B (`f5f18bf`); commit the T-CORE-3 work after that merge.
**Target:** QNX target B only (lock rules in `HANDOFF-backup-team.md`).
**Judging criteria served:** Innovation, Technological implementation, Bonus (QNX-specific tech), Potential impact.
**Read first:**
- `docs/audits/AUDIT-G0-baseline.md` (G0-01, G0-02 and the minors about the tamper demo and unbounded refusals)
- `docs/audits/G0-actions.md`
- `telltale/ARCHITECTURE.md` §3, §4, §6
- `telltale/qnx/src/locd.c`, `ledger.c`, `clients.c`, `crashd.c`
- `telltale/reviews/T-CORE-2-A-r1.md`

## Ownership for this card (to avoid conflicts with the primary)
- **Yours:**
  - `locd.c`, `ledger.c`, `include/ledger.h`, `ttctl.c`;
  - the SOS path in `clients.c` (role `sos` only);
  - `crashd.c`;
  - tests `test/run_core3.sh`, `test/CORE3_RESULTS.md`.
- **Not yours:**
  - `tt_httpd.c` and `tt_super.c` (the primary is changing them for G0-04, A-m1 and Part E);
  - `ipc.*`, `events.c`: if you truly need a change there, write it in `QUESTIONS.md` and ask the Captain.

## Captain contract decisions (binding; additive only)
- **D1 Ledger lines keep the format** `seq|ts_ms|client|precision|data|mac`. New kinds of entry:
  - **mode change:** `client=driver`, `precision=mode`, `data=<new mode>`;
  - **refusal summary:** `client=guardian`, `precision=refused`, `data=<client>:<count>`. Coalesce per client per 30 s window, so refusals can't grow the ledger without bound.
  - `/api/ledger` consumers already accept unknown precision values.
- **D2 Proof summary.** `cat /dev/location-ctl` gains one line:
  `proof since_seq=<seq of the last unfollow entry> refused=<n> cloud_disclosures=<n> verified=<0|1>`
  `tt_httpd` will surface it in G2 integration.
- **D3 SOS end-to-end.** The `crash` event gains the optional field `e2e_latency_us`, and §4 consumers ignore unknown fields:
  - it is the time from crashd's pulse timestamp to the moment the **sos client holds coordinates**;
  - it is emitted by the sos client through the existing `tt_event()`;
  - keep `latency_us` (pulse → in-memory release) as it is.

## Scope
1. **G0-01, provable off.**
   - Sign mode changes and coalesced refusal summaries into the ledger (D1).
   - Add the proof line (D2).
   - `ttctl verify` checks `ledger.count`. This also covers **A-m2**: fix the `ledger->fd` leak on `ledger.count` errors (`ledger.c:114-126`, `ttctl.c:64-82`).
   - The tamper demo must change **data** (e.g. a coordinate), not the MAC, so the story is "someone edited a location" (audit minor).
2. **G0-02, SOS wakes instantly.**
   - The sos client must not poll. It blocks in `locd` until release: a read on `/dev/location` that `locd` leaves **unreplied** (it stores the `rcvid`) until the crash release, then answers with `MsgReply` from the FIFO-40 crash thread.
   - The blocked sos client must survive `locd` restarts. Handle unblock and `_PULSE_CODE_DISCONNECT` correctly, with no leaked rcvids.
   - On wake-up, the sos client computes `e2e_latency_us` from the pulse's `ClockCycles` timestamp, carried in the reply, and emits it (D3).
   - Run at least 20 trials on target B. Report min/median/max of both `latency_us` and `e2e_latency_us`, **labelled emulated (QEMU, A/B only)**.
   - Cite the official QNX 8.0 doc pages: `MsgReply`, `resmgr` blocking reads with `_RESMGR_NOREPLY`, unblock handling.
3. **Tests:** `test/run_core3.sh`:
   - proof line correctness after unfollow plus noncompliant cloud retries;
   - the ledger verifies;
   - a data-edit tamper is detected;
   - the refusal coalescing bound holds (spam 1,000 refusals → at most a few ledger lines);
   - SOS blocked → released;
   - `slay locd` while sos is blocked → no hang, and SOS still works after the restart;
   - M1 and M2 regressions still pass.
   - Paste real output into `test/CORE3_RESULTS.md`.

## Acceptance criteria
- [ ] E1: mode changes and coalesced refusals are signed into the ledger; verify passes; a data-edit tamper is detected
- [ ] E2: the proof line is correct after an unfollow session with noncompliant cloud retries
- [ ] E3: the sos client blocks (no polling); the release wakes it; `e2e_latency_us` is emitted; 20-trial statistics recorded, labelled emulated
- [ ] E4: no hang or leak across a `locd` restart while sos is blocked; the unblock/disconnect paths are correct
- [ ] E5: `-Werror` clean; every QNX call error-checked; M1 + M2 regressions pass; doc citations present; no ownership violations

# R4 results: referee tightening (AUDIT-R3-r2 R3r2-01/02/04/05)

- **Author:** `tt-qnx-principal-claude`. Every PASS quotes a line from a raw log under `telltale/qnx/test/logs/r4/`. Anything that was not run is marked NOT RUN.
- **Code under test:** branch `tt/r4` at **`b124989`** (from main `2dac49c`). Later commits add only HANDOFF.md, this file and logs, unless a later section says otherwise.
- **Target:** **B only** (ssh 2223, http 9091). Every ssh and deploy call went through a guard wrapper. It sourced `tools/qemu/target-b.env` by absolute main-repo path and refused unless `QNX_SSH_PORT=2223`, `QNX_TELEMETRY_PORT=9091` and the lock owner is `tt-qnx-principal-claude`.
  - A and C were not touched. The lock was released at 2026-12-07T17:06:15Z (moved to `~/qnx-targets/lock-archive/`).
- **Clean ledger:** before the final deploy, the runtime state was moved, not deleted, to `/data/telltale/archive-pre-r4-final-1796662546` (`logs/r4/03-archive.log`).
- **Codex-1's adversarial review:** had not arrived when this run was made. See "Codex-1 findings" at the end.

## Build, deploy, suites (final run, `b124989`, one deployment, in this order)

| Step | Result | Log line |
|---|---|---|
| Clean build (`tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx'`, `-Wall -Wextra -Werror`) | exit 0, **0 diagnostics**, 15 binaries | `02-build.log:1` `### build of b124989 (uncommitted changes: 0)`; `:43` `### exit=0` |
| Deploy; deployed = built (`cksum`) | equal for 8 binaries | `04-deploy.log:22-23` `3018756907 71064 locd`, `2686697624 93584 tt_detect` (the same in the build block) |
| `run_ai.sh` | **0**, A1–A12 PASS | `10-run_ai.log:284` `PASS A12`; `:286` `### exit=0 (28 s)` |
| `run_r3fix.sh` | **0** | `11-run_r3fix.log:66` `### exit=0 (35 s)` |
| `run_g1_actions.sh` | **0** | `12-run_g1_actions.log:28` `### exit=0 (8 s)` |
| `run_c1.sh` | **0** | `13-run_c1.log:319` `### exit=0 (168 s)` |
| `run_c5.sh` | **0** | `14-run_c5.log:67` `### exit=0 (250 s)`; medians (emulated, QEMU TCG): idle 66.5, http_flood 48.5, crash_in_flight 69.5, verify_in_flight 70.0 ms |
| `run_m2.sh` | **0** | `15-run_m2.log:39` `### exit=0 (17 s)` |
| `run_proof.sh` | **0** | `16-run_proof.log:18` `replayed proof after the restart: {…"cloud_disclosures":0,…}`; `:23` `PASS PROOF-REPLAY …` |
| `button_pty.exp` (2223/9091) | **0**, 13/13 | `50-button_pty.log:284` `### exit=0` |
| contract live (9091, POST allowed) | **0**, 23/23 | `60-contract-live.log:112` `Total: 23 passed, 0 failed` |
| contract mock | **0**, 22/22 | `61-contract-mock.log:111` `Total: 22 passed, 0 failed` |

**Preliminary runs (kept in `logs/r4/prelim-dev1…dev5/`).** Each failed on my own new controls, in order:
- **dev1, dev2:** `(receipts [#a] to [#b])` after an hour value was rejected by the R3 unit carry, then by the V2 post slot. Fix: `(` ends both. The grammar governs what follows a value.
- **dev3:** the F2 control used `over`, which has not been in the vocabulary since R3-01. Fix: the pattern no longer allows `over`; the control uses `across`.
- **dev4:** `run_ai` passed.
- **dev5:** passed after G6 was added. G6 came from my own probe, `The cloud received {F1.count}; these were blocked.`, which was accepted before it.

## R3r2-01: the referee is now a positive grammar

**Design.** The full text is in the `detect.c` block above `referee()` and in HANDOFF.md, R4.
- The insight is split into clauses at `.` `;` `:`. **Every clause that has a word must be a value clause (G6)**, and every value clause must match exactly one fixed pattern taken from the fact it cites:
  - **F1:** `[Between {start_h} and {end_h},] the cloud … received/reads/read/collected/requested/got COUNT1 [on {F1.nights}] [between {start_h} and {end_h}] [(receipt …)|(receipts a to b)]`, or the same subject + a verb + `… location` + those modifiers;
  - **F2:** `{F2.tag}|an unknown tag ({F2.tag}) was seen on {F2.trips} [across|on {F2.days}]`;
  - **F3:** `{F3.device}|an unknown device [({F3.uid})] made|sent {F3.requests}`.
- **Insight-wide rules:**
  - **G1:** no negation or hedging word anywhere;
  - **G2:** one F1 quantity (count / count_live / count_synthetic);
  - **G3:** no time or trip word anywhere once a value is present;
  - **G4:** no F2/F3 value in a sentence that says "cloud";
  - **G5:** windows start→end, receipt ranges low→high.

**Captain's five minimum items:**
1. Negation and hedging are rejected anywhere: G1, and also G6 / the grammar.
2. No words between a value and its unit: units are rendered by the placeholder (V1), and the grammar allows nothing between a value and the next slot.
3. One F1 count per insight (G2); F2/F3 never in a sentence with "cloud" (G4).
4. Windows and ranges run start→end and match the fact: G5, and the grammar requires `{F1.window_start_h}` in the first slot and `{F1.window_end_h}` in the second.
5. Time and rate words are checked across the whole insight (G3).

**Every AUDIT-R3-r2 §2 accepted sentence is now `expect_reject` in A12.** Quoted from `logs/r4/10-run_ai.log`; each line is `HTTP 422 {"accepted":false,"reasons":[…`. The first relevant reason is shown.

| Audit §2 sentence (with placeholders) | Rule | Line |
|---|---|---|
| `The cloud has not received {F1.count} on {F1.nights}.` | G1 | `:246` `"negation or hedging word 'not' is not allowed (G1)"` |
| `The cloud service did not see …` / `No cloud service received …` | G1 | `:247` `'not'`; `:248` `'no'` |
| `The car's location wasn't sent to the cloud; the car has {F1.count} …` | G1 + G6 | `:249` `'wasn't'`, `"clause 1 has no value: free prose is not allowed in an insight (G6)"` |
| `might / may / could have received …`, `It seems …`, `If the cloud received …, it is unusual.` | G1 | `:251-255` `'might'`, `'may'`, `'could'`, `'seems'`, `'if'` |
| `{F1.count} or so`, `, give or take,`, `until {F1.count}` | grammar | `:257-259` `"clause 1 does not match an allowed value pattern (subject verb value window citation)"` |
| `part of the / any of the / the last of the {F1.count}`, `location data including {F1.count}` | grammar | `:260-263` (same reason) |
| `{F1.count}, the same count on {F1.nights}` | grammar | `:264` |
| `between {F1.count_live} and {F1.count}`, `from {F1.count_synthetic} to {F1.count}`, `{…synthetic} or {F1.count}`, `{…synthetic} and {F1.count}` | G2 | `:266-269` `"only one of {F1.count}/{F1.count_live}/{F1.count_synthetic} per insight (G2)"` |
| the same count in two sentences | G2 | `:270` |
| `{F1.count}. That was the count for a night.` / `… on a given night, on {F1.nights}.` | G3 | `:273-274` `"time word 'night' in an insight with a rendered value (no rates, G3)"` |
| `{F1.count} (a night)` | G3 | `:272` |
| `{F1.count}, the same as {F3.requests}.` / `The cloud received {F3.requests} on {F1.nights}.` / `The cloud saw {F2.tag} on {F2.trips}.` | G4 | `:276-278` `"an F2/F3 value may not share a sentence with 'cloud' (G4)"` |
| `Between {end_h} and {start_h}, …` / `… between {end_h} and {start_h}.` | G5 | `:280-281` `"hour window must run {F1.window_start_h} to {F1.window_end_h} (G5)"` |
| `(receipts [#{F1.seq_to}] to [#{F1.seq_from}])` / literal `[#431] to [#330]` | G5 | `:282-283` `"receipt range must run from the lower to the higher receipt (G5)"` |
| my probe: `The cloud received {F1.count}; these were blocked.` | G6 | `:243` `"clause 2 has no value: free prose is not allowed in an insight (G6)"` |

The "accepted but harmless" sentences from the audit (`the/these 85 …`, `at midnight`, `on a route`) are now rejected too, by G6 / the grammar. That was not required.

**Controls (accepted, `HTTP 200 {"accepted":true…`):**
- `10-run_ai.log:237` `"The cloud received 84 signed receipts on 7 nights (from receipt #330)."` (the standard template)
- `:238` `"The cloud service received 84 signed receipts on 7 nights between midnight and 5 am (receipts #330 to #431)."`
- `:239` `"The cloud read the car's location on 7 nights (receipts #330 to #431)."`
- `:240` `"An unknown tag (unknown-1) was seen on 9 trips across 4 days."`
- `:241` `"unknown-dongle (uid 271) made 4 location requests."`
- `:244` three facts in three sentences
- The R3 A11 controls are still accepted: `:175-178` (F1 template, F1 hours lead, F2, F3).
- A3 / R2b / R3 controls and A6 still pass: `:69` `16 long insights accepted=16; GET /api/insights HTTP 200: ai=16 rules=3 (7905 bytes)`.
- Contract-live accepts its template: `60-contract-live.log:110` `✓ SSE insight event (posted during sampling)`.

**Changed on purpose, so it no longer counts as "kept":**
- **The R3 hyphen control** (`…late-night on {F1.nights}`) contains the time word `night` (G3) and prose. It is now a rejection test: `:179` `R3 hyphen control (prose) HTTP 422 … "clause 2 has no value: free prose is not allowed in an insight (G6)"`.
- **A6** was made of prose clauses. It is now three value clauses: `:68` `A6 input: 266 chars: Between {F1.window_start_h} and {F1.window_end_h}, the cloud service received …`.
- **What this means for T-AI-2:** a verified insight now holds only fact statements in these patterns. Any interpretation the AI adds would need a separate, unverified, labelled field. That is a product decision for the Captain.

## R3r2-02: overclaim corrected

- The `detect.c` header for V1–V4 now says they guard only the value's own slot, and that the R4 grammar and G1–G6 handle the rest.
- HANDOFF.md, R3-FIX: "They hold for any word…" is replaced. It now says what V1–V4 constrain, that AUDIT-R3-r2 found they were not enough, and points to the R4 section.

## R3r2-04: BLE days test uses the right clock

`tt_ai_probe uptime` prints CLOCK_MONOTONIC, the clock `ble_sim` uses. The "fresh boot" text is gone.
- `11-run_r3fix.log:59` `monotonic_ms=7053324 uptime_s=7053`
- `:63` `BLE max days=4; system uptime_s=7053 (CLOCK_MONOTONIC); bound 4 + ceil(uptime/24h) = 5`
- `:64` `PASS Q-DQ-ble-days`

Trips still follow the simulator cadence; capping them was optional and is NOT DONE.

## R3r2-05: rules text without "under"

- `10-run_ai.log:58`, R1 = `"Rule-based summary (synthetic demo week): The cloud service received 84 signed receipts on 7 nights between midnight and 5 am (receipts #110 to #211…"`.
- A4 now also fails if the rules text contains ` under <number>` (`:61` `PASS A4`).
- The web mock `web/mock/d7.ts` still has the old wording. It is web-owned and was not changed.

## Limits and NOT RUN

- **Codex-1 review:** not yet received. Its cases are NOT yet in A12.
- An insight that starts with `{F2.tag}` or `{F3.device}` renders lowercase (`unknown-1 was seen …`, `:240-241` and `:177`). It is accepted, and cosmetic. The prompt should use "An unknown tag ({F2.tag}) …".
- The web `npm run verify` suite: NOT RUN (no web change).
- B's state after the last suite was not re-checked.

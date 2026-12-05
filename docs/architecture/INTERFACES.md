# Telltale: cross-component interface register (D0)

- **Owner:** Deputy Captain & Principal Architect.
- **Evidence base:** `tt/httpd` @ `2b59fca`, `tt/web` @ `4b81a11`.
- **Status meanings:**
  - **OK**: producer and consumer agree with the written contract;
  - **MISMATCH**: they disagree, or one disagrees with the contract;
  - **UNDOC**: it works, but the contract that governs it exists only in code or scattered task-card rulings.

The contract today is spread across six places:
- `ARCHITECTURE.md` §3–4;
- rulings R1–R6 (`T-CORE-2.md`);
- decisions D1–D5 (`T-CORE-3.md`, `T-WEB-2/3.md`);
- `DEVICES.md`;
- `HANDOFF-backup-team.md`;
- the mock, which `T-CORE-2.md` names "the behavioural reference".

None of them is machine-checkable. That is the root cause of the two Dec 5 seam failures.

## 0. G1 status update (Dec 5 evening, pinned to `tt/httpd` @ `938706d`)

The D0 tables below are kept as the baseline. This section supersedes their **Status** column. T-AI-1 rows read the WIP commit `bfc42c7`, and are marked WIP.

| Row | D0 status | G1 status | Evidence at `938706d` |
|---|---|---|---|
| Q1 `/dev/location` SOS reply format | UNDOC | **Superseded** by Q19 for SOS | SOS now waits on the crash channel. The reply text format stays code-only (`format_sos_reply`) |
| Q2 `/dev/location-ctl` read | UNDOC | **UNDOC (grown)** | New lines `proof_meta since_ts_ms=…` and `pending mode= since_ts_ms= seq=`, all parsed by `sscanf` in `tt_httpd.c:676-715`. No grammar exists in `telltale/contract/` |
| Q3 `/dev/location-ctl` write | UNDOC | UNDOC | Adds the reset and cancel commands (C2, D6) |
| Q9 `telltale_super` | UNDOC | UNDOC (smaller) | The OBD ops are gone (C4). The verify, crash and reset ops remain, at fixed priority 30 (G1-02) |
| Q10 `telltale_obd` | MISMATCH | **RETIRED (fixed)** | `obd_gw` no longer `name_attach`es it; `tt_super` has no OBD code |
| Q11 `/dev/obd` read | MISMATCH | **FIXED** | `append_ndjson_file_array(TT_OBD)`; `run_m2.sh` B2 (recorded) |
| Q12 `/dev/obd` write | OK, unused | **OK, used** | `tt_httpd` `write_device_cmd("block 271")`; errors map to 500 |
| Q13 `/dev/ble` read | MISMATCH | **FIXED** | `append_ndjson_file_array(TT_BLE_DEV)` |
| Q14 `state` file | MISMATCH | **FIXED** | `tt_super` never writes `TT_MODE_FILE`. `reset_demo` goes to `locd` (signed `demo-reset`, then held). `reconcile_mode()` makes the signed ledger win over the file |
| Q15 `obd_blocked` | UNDOC (2 writers) | **FIXED** (single writer `obd_gw`) | `tt_super.c` has no `TT_OBD_BLOCK_FILE` reference |
| Q17 `events.jsonl` | UNDOC | **MISMATCH (reliability)** | G1-04: non-root producers (`ble_sim` uid 280; also `tt_detect` uid 290 in the WIP) cannot reopen the 0640 root:200 file after a rotation, so their events are lost |
| **Q19 (new)** crash channel `TT_MSG_SOS_WAIT` | — | OK | `sos_msg.h` (`struct tt_sos_wait`), uid 240 only, `_PULSE_CODE_UNBLOCK` handled (`locd.c:1325-1404`) |
| **Q20 (new)** `/dev/location-confirm` | — | OK, UNDOC in contract | uid 205 only, re-checked per write. Grammar `confirm <seq>`, per `run_c1.sh` and HANDOFF |
| **Q21 (new)** `super.state` file | — | **UNDOC** | `tt_super.c:399-411` writes it; `tt_httpd.c:634-658` parses it with `sscanf`. Add a grammar (G1D-01) |
| **Q22 (new, WIP)** `/dev/detect`, `/dev/detect-insights`, `/dev/detect-verify` | — | WIP | `detect.c` (`bfc42c7`). The verdict is read back on the same OCB |
| **Q23 (new, WIP)** `/dev/location` replay tick `TT_REPLAY_SUB_TICK` | — | **OBJECT** (D-AI-01) | It is accepted from uid 220, the cloud app: an adversary-supplied timestamp goes into signed rows, and those disclosures produce no live event or counter |
| H2 `state.obd/ble` | MISMATCH | **FIXED** | F6 |
| H3 `state.source` | MISMATCH | **FIXED** | `{"source":"qnx",…` (`tt_httpd.c:738`) |
| H4 `state.proof` incl. `since_ts_ms` | MISMATCH | **FIXED** | from the `proof_meta` line |
| H5 `proof.verified` meaning | MISMATCH | **OPEN** (G1-05) | still `ledger.writable` |
| H6 policy re-derived in `tt_httpd` | UNDOC | **OPEN** (G1D-02) | `tt_httpd.c:717` |
| H7 mock ledger behaviour | MISMATCH | **FIXED in mock on `tt/web`** (T-WEB-4: lease model) | not merged at `938706d` |
| H8 `entries` semantics | OK/inconsistent | unchanged | — |
| H9 control gating | MISMATCH | **FIXED for POST; OPEN for GET** (G1-01) | `check_g0_04` `tt_httpd.c:1480-1521` |
| H10 JSON body parsing | MISMATCH | **FIXED** | the key may appear at any position (`tt_httpd.c:1247`) |
| H12 error propagation | MISMATCH | **FIXED** | C4 |
| H13 `/api/history` | not grounded | **OPEN at `938706d`** (literal); WIP moves it to the ledger, but via D-AI-01 | `tt_httpd.c:949` |
| H14 in-car confirmation | MISMATCH | **FIXED** (C1, D6) | `{"ok":true,"pending":true}`; commits only from uid 205 |
| **H15 (new)** `state.pending`, `cancel_request` | — | OK | D6; `state.schema.json` |
| **H16 (new, WIP)** `/api/facts`, `/api/insights` (GET, POST) | — | WIP | D7 schemas. Fields used by templates but missing from the schema: `window_end_h`, `evidence`, a facts epoch |
| S1 SSE `id` | MISMATCH | **OPEN** | `next_event_id = 1` per process (`tt_httpd.c:127`) |
| S2 navigation disclosures | MISMATCH | **FIXED in mock** (T-WEB-4); the design uses `flows` counters for navigation | `tt/web` `mock/server.ts:293` |
| S4 two `crash` events | UNDOC | UNDOC | Still two per crash: `on_crash_note_pulse` plus the e2e report |
| S5 `mode_restored` | MISMATCH (mock) | **FIXED in mock** (`tt/web` `mock/server.ts:505`). The `938706d` contract run still shows the old failure | — |
| **S10 (new)** `mode_request` | — | OK | D6 schema |
| **S11 (new, WIP)** `fact`, `insight` events | — | WIP | D7 schemas; at risk from G1-04 |

**Contract tests at G1:** the HTTP-level schemas, the mock validation (17/17) and the live read-only checks (9/9) exist; the schemas caught S5 (good). **Still missing** from D0 §5:
- the producer-side `run_contract.sh` on QNX (the `/dev` NDJSON lines, the `/dev/location-ctl` and `super.state` grammars, the `name_attach` presence probe);
- golden QNX fixtures replayed by the mock.

`telltale/contract/README.md` is a dated results dump rather than the contract index (G1D-04).

## 1. QNX-internal interfaces (path / channel / message / pulse)

| ID | Interface | Kind | Producer → Consumer | Source of truth | Status | Note |
|---|---|---|---|---|---|---|
| Q1 | `/dev/location` read | resmgr read | `locd` → `tt_client` (nav/cloud/insurer/sos) | `ARCHITECTURE.md` §3; reply format only in code (`locd.c:548-560`, `format_sos_reply` `:438`) | UNDOC | The SOS reply carries the extra fields `"<cycles> <latency_us>"`. Not written down anywhere except `clients.c:parse_sos_reply` |
| Q2 | `/dev/location-ctl` read | resmgr read | `locd` → `tt_httpd`, `run_*.sh` | Code only (`locd.c:369-391`) + D2 (proof line) | UNDOC | `tt_httpd` parses it with a fixed `sscanf` (`tt_httpd.c:534`). Any field added to line 1 silently breaks `/api/state`. `verified=` means `ledger.writable` (boot-time verify), not a verification at read time |
| Q3 | `/dev/location-ctl` write | resmgr write | `tt_httpd`, `ttctl` → `locd` | Code (`locd.c:612-655`: `unfollow on\|discreet\|off`) | UNDOC | |
| Q4 | `/dev/location-ledger` read | resmgr read | `locd` → `tt_httpd`, `ttctl` | `ARCHITECTURE.md` §4 ledger line + D1 | OK | Snapshot at open (`ledger_end`) |
| Q5 | `/dev/location` `_IO_MSG` (`TT_SOS_MGRID`, sub 1) | resmgr private msg | `sos` → `locd` | `include/sos_msg.h` | OK | Bypasses the event-file permission (0640 root:200) by asking `locd` to write the event. A good pattern, worth generalizing (see D0-F08) |
| Q6 | `telltale_gnss` `TT_MSG_FIX` | MsgSend | `gnss_sim` → `locd` | `telltale.h:96-103` | OK | uid 250 checked |
| Q7 | `telltale_locd` pulse 42 + `TT_MSG_CRASH_ACK` | pulse + MsgSend | `crashd` → `locd` crash thread | `telltale.h`, `crashd.c` | OK | Pulse value = crashd's `ClockCycles()` |
| Q8 | `telltale_crashd` `TT_MSG_CRASH` | MsgSend | `tt_super` → `crashd` | `telltale.h` | OK | 6.5 s timeout blocks the supervisor |
| Q9 | `telltale_super` `tt_sup_req/rep` | MsgSend | `tt_httpd` → `tt_super` | `telltale.h:59-89` | UNDOC | `TT_SUP_BLE_EVENT` is a dead op (no sender: `ble_sim` writes events directly through a dup'd fd) |
| Q10 | `telltale_obd` `TT_MSG_OBD_CTL` | MsgSend | `tt_super` → `obd_gw` | `DEVICES.md` §1 | **MISMATCH (semantic)** | The reply status is discarded (`tt_super.c:425`), so the API says ok when the block failed. This is the remainder of the CD-r1 MAJOR. It duplicates Q12 |
| Q11 | `/dev/obd` read | resmgr read (NDJSON) | `obd_gw` → `tt_httpd` | `DEVICES.md` §1 + `HANDOFF-backup-team.md` | **MISMATCH** | `tt_httpd.c:601` expects `key=value` (CD-r2 F6) |
| Q12 | `/dev/obd` write `block 271`/`unblock 271` | resmgr write | uid 200/root → `obd_gw` | `DEVICES.md` | OK, unused | The natural driver path, but nobody uses it |
| Q13 | `/dev/ble` read | resmgr read (NDJSON) | `ble_sim` → `tt_httpd` | `DEVICES.md` §2, R4 | **MISMATCH** | `tt_httpd.c:622` expects `key=value` (F6) |
| Q14 | `/data/telltale/state` | file | `locd` (+ `tt_super` `reset_demo`) → `locd` at restart | `T-CORE-1` | **MISMATCH (invariant)** | Two writers. `tt_super`'s write bypasses the signed-receipt rule D1 (D0-F03) |
| Q15 | `/data/telltale/obd_blocked` | file | `tt_super` **and** `obd_gw` → `obd_gw` | `DEVICES.md` | UNDOC | Two writers to one file |
| Q16 | Readiness pipe `struct tt_ready` | pipe | `locd` → `tt_super` | `telltale.h:110` | OK | |
| Q17 | `events.jsonl` line schema | file, O_APPEND, multi-writer | `locd`, `tt_super`, `obd_gw`, `ble_sim` → `tt_httpd` | §4 SSE table (data only) | UNDOC | It carries an extra `type` key that §4 does not show. Producers emit values outside the §4 enums (`client:"unknown"`, `"uid-300"`, `"obd-uid-272"`). No producer identity is recorded |
| Q18 | `ledger.log` line | file | `locd` → `ttctl`, `tt_super`, `tt_httpd` (via Q4) | §4 + D1 | OK | |

## 2. HTTP API (`tt_httpd` ↔ dashboard, mock ↔ dashboard)

| ID | Endpoint / field | Contract | `tt_httpd` @ `2b59fca` | Mock @ `4b81a11` | Status |
|---|---|---|---|---|---|
| H1 | `GET /api/state` core fields | §4 | present | present | OK |
| H2 | `state.obd[]`, `state.ble[]` | §4, R4 | **always `[]`** (F6) | populated | **MISMATCH** |
| H3 | `state.source` | D4 | absent | `"mock"` | **MISMATCH** (UI shows no badge. Acceptable, but D4 says QNX returns `"qnx"`) |
| H4 | `state.proof` | D5 (`since_seq, since_ts_ms, refused, cloud_disclosures, verified`) | absent | present | **MISMATCH**. `since_ts_ms` has **no QNX source**: the D2 proof line has no timestamp, so `tt_httpd` would have to look it up in the ledger |
| H5 | `proof.verified` meaning | D5 says "signed log verified" | D2 = `ledger.writable` (verified at `locd` boot) | Live chain verification | **MISMATCH (semantic)** |
| H6 | `state.flows[].precision` | §4 | **Re-derived in `tt_httpd`** from the mode string (`tt_httpd.c:554`) | Computed | UNDOC. Policy is duplicated outside `locd` |
| H7 | `GET /api/ledger` | §4 (+D1 kinds) | last 200 rows | Grows to 256 rows, **one row per disclosure** | **MISMATCH (behaviour)**. QNX uses 30-s leases (G0-07). Screenshots will look denser than QNX |
| H8 | `GET /api/ledger/verify` | §4 | via `tt_super` at FIFO 30 | JS chain check | OK (shape). `entries` means the valid prefix length when bad, but the total line count in tamper. Inconsistent |
| H9 | `POST /api/control` gating | G0-04 (CT + `X-Telltale-Driver` + Origin/Host) | **none** | enforced | **MISMATCH (B-1 BLOCKER)** |
| H10 | `POST /api/control` body parsing | §4 | `"action"` must be the only key (`tt_httpd.c:882`) | any JSON | **MISMATCH (B-6)** |
| H11 | `tamper_demo` response | R1 | `{"ok":true,"verify":{…}}` | same | OK |
| H12 | Control error propagation | §4 `{"ok":false,"error"}` | 500 + error, **except** `obd_*`, which can never fail (Q10) | | **MISMATCH** |
| H13 | `GET /api/history` | R6 (`synthetic:true`, overnight pattern) | Hard-coded 47 checks, generated in `tt_httpd` | Hard-coded | OK by the letter. **Not grounded** (D0-F09) |
| H14 | `unfollow_off` in-car confirmation | G0-04 / T-WEB-2 | none on QNX | browser 2-s hold | **MISMATCH with the product claim** (D0-F02) |

## 3. SSE (`/api/events`)

| ID | Item | Contract | QNX producer reality | Mock | Status |
|---|---|---|---|---|---|
| S1 | `id:` | R3: monotonic **line number in `events.jsonl`** | A counter of *valid typed lines* since `tt_httpd` start, preloaded from `.1` + current. It resets and shifts after a rotation + `tt_httpd` restart | counter | **MISMATCH**. With the web's `seenIds` dedupe (`sse.ts`), a shifted id range can make the browser silently drop new events |
| S2 | `disclosure` | `{seq, client, precision, ts_ms}` | Never emitted for `navigation` (nav isn't receipted). `seq` is shared under a lease (Q2 ruling) | **Emits navigation** disclosures with a unique seq | **MISMATCH**. The X-ray "navigation" line pulses on the mock and stays dark on QNX |
| S3 | `refusal.client` | §4 enum of 4 | also `unknown`, `uid-N`, `obd-uid-N` | the 4 only | UNDOC (the web filters them, so no breakage) |
| S4 | `crash` | `{latency_us, ts_ms}` + D3 optional `e2e_latency_us` | **Two events per crash**: the first without e2e (`locd.c:888`), the second with both (`msg_device`, `locd.c:809`) | one event | UNDOC (the web merges correctly) |
| S5 | `guardian_restart.mode_restored` | R2: string | string | **boolean `true`** (`web/QUESTIONS.md` 1b) | **MISMATCH (mock)** |
| S6 | `ble` | `{tag, trips_seen, status}` | from `ble_sim` | | OK |
| S7 | `obd` | `{device, pid, status}` | one per dongle request (every 10 s) | | OK |
| S8 | `ledger_verify` | `{ok, entries, bad_entry}` | from `tt_super` | | OK (see H8) |
| S9 | Delivery latency | none stated | ≤100 ms poll + file I/O | immediate | UNDOC. Matters for any "pulse → pixel" claim |

## 4. Mock vs QNX divergences (the "behavioural reference" problem)

The mock was approved as the behavioural reference (`T-CORE-2.md` "Read first"). It is the reference for **shapes**, but it is wrong about **behaviour** in at least these places:
- S2: navigation disclosures;
- H7: one ledger row per disclosure;
- S4: a single crash event;
- S5: `mode_restored` as a boolean;
- H5: `verified` semantics;
- H10: lenient JSON;
- H13: the same fabricated week.

Recording the video from the mock is already banned (G0-03). The same logic applies to **designing** against it, which the Design department is doing now.

## 5. Contract-test strategy (would have caught both Dec 5 mismatches)

**Principle:** one machine-readable contract. Producer and consumer each test against it **in their own CI step**, and a seam test runs both halves together before review.

1. **`telltale/contract/` (new, owned by the Deputy; changes need Captain approval):**
   - `api.schema.json`: JSON Schema (draft 2020-12) for every §4 response, every SSE `data`, and the D1–D5/R1–R6 additions. Use `additionalProperties: true` (additive evolution), plus explicit enums.
   - `devices.schema.json`: one schema per NDJSON line of `/dev/obd`, `/dev/ble` and `events.jsonl`, and a grammar (regex) for each line of `/dev/location-ctl`.
   - `channels.md`: a table of every `name_attach` name, the message struct, the allowed sender uid, and the reply semantics (Q6–Q10). C cannot be schema-checked, so the test is a **name-attach presence probe** (below).
   - `fixtures/qnx/*.json`: **golden recordings captured from QNX** by a script (`curl` every endpoint, 60 s of SSE). The mock must replay *these*, not hand-written data.
2. **Producer tests:**
   - On QNX, `test/run_contract.sh`:
     - `cat /dev/obd`, `/dev/ble`, `/dev/location-ctl`, `tail events.jsonl`, written to files;
     - copy them to the Mac;
     - validate with `ajv` (an MIT dependency, dev-only);
     - `ls /dev/name/local/` must contain `telltale_{gnss,locd,crashd,super,obd}`. This alone catches the `obd_block` failure: the name is not attached.
   - In Node: `npm run contract:mock` validates every mock response and event against the schemas.
3. **Consumer tests:** `tt_httpd` is fed the **schema's example NDJSON**. A tiny harness on target: start `tt_httpd` against fixture files, `curl /api/state`, and assert that `obd`/`ble` are non-empty. This catches F6.
4. **Seam test (G2 gate):** `VERIFY_URL=http://localhost:9090 npm run verify` **plus** `npm run contract:live` (schema-validate the live responses and 60 s of live SSE), plus behavioural assertions:
   - after `obd_block`, `/api/state.obd[dongle].status == "blocked"` **and** the dongle's next read is refused;
   - after `unfollow_on`, `proof` is present and `cloud_disclosures == 0`.
5. **Rule:** no contract ruling is "binding" until it is merged into `telltale/contract/` with a fixture. Task cards reference the schema, not prose.
6. **Cost:** about 0.5 day for the schemas and the mock check (Web), and about 0.5 day for `run_contract.sh` plus fixture capture (Core). It pays for itself the first time it blocks a merge.

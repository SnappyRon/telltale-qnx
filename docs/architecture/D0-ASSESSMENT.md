# D0: Deputy's baseline system assessment (before G1)

- **Author:** `tt-deputy-architect-claude`
- **Date:** Dec 5, 2026, ~07:45 AEDT
- **Scope:**
  - `main` @ `88a06dc`;
  - `tt/core` @ `f5f18bf`;
  - `tt/httpd` @ `2b59fca` (latest core);
  - `tt/web` @ `4b81a11`;
  - reviews on `tt/review` @ `ccb9f37`;
  - `AUDIT-G0-baseline.md`.
- **Companion documents:**
  - `SYSTEM.md` (the system as built);
  - `INTERFACES.md` (the interface register and contract tests);
  - `adr/` (16 ADRs, 8 with dissent);
  - `RISKS.md` (22 risks).
- **Method:**
  - I read all core C sources on `tt/httpd`, the web contract code (`types.ts`, `sse.ts`, `api.ts`, `App.tsx` handlers, `mock/server.ts`), all task cards, the audits and the key reviews.
  - I checked two QNX 8.0 doc pages myself (`ChannelCreate`, `procmgr_event_notify`).
- **Not verified:**
  - I ran nothing on a QNX target, and did not rebuild. Build and target behaviour are taken from reviewer evidence.
  - `mkqnximage` boot-hook and `secpol` effort.
  - Whether `/data/telltale` filesystem files support `ionotify`.

## Verdict

**The core: ENDORSE.** The QNX core (`locd` + crash path + reply-blocked SOS) is genuinely QNX-native and well engineered. It is the best part of the project, and it is stronger than any verified past winner on API depth.

**The system: ENDORSE WITH CONDITIONS.** The system around it is "components connected together":
- a polled, unsigned event file;
- a supervisor that doubles as a FIFO-30 action broker;
- an HTTP bridge that re-derives policy and parses formats by eye;
- detection living in a simulator and in the browser;
- history fabricated in the HTTP server.

**The current AI plan and the "in-car confirmation" as built: OBJECT,** until D0-F02, F03 and F07 are addressed.

**The single biggest risk:** the dashboard has never run against QNX, and the interface between them is not machine-checked (R-01, R-02).

**Conditions for G1 entry (Deputy):**
1. D0-F01 items 1–4.
2. D0-F03 fixed or `reset_demo` disabled.
3. The contract schema skeleton from D0-F04 merged.

## Findings

| ID | Sev | Title | Dept |
|---|---|---|---|
| D0-F01 | **CRITICAL** | The dashboard is not live from QNX; `tt_httpd` fails its contract in 5 places | Core (+Web) |
| D0-F02 | MAJOR | "Only a driver in the car can re-enable" is enforced only in the browser | Core, Web, Captain |
| D0-F03 | MAJOR | `reset_demo` bypasses the guardian: an unsigned loosening, and corrupted proof semantics | Core |
| D0-F04 | MAJOR | No machine-checkable contract; the mock as "behavioural reference" diverges from QNX in ≥7 behaviours | Deputy, Web, Core |
| D0-F05 | MAJOR | The supervisor's FIFO-30 thread runs network-triggered work; restart can be delayed by seconds | Core |
| D0-F06 | MAJOR | `tt_httpd`'s single loop blocks for up to 7 s on IPC; every SSE stream freezes during demo actions | Core |
| D0-F07 | MAJOR | The AI detective plan is ungrounded, has no return path, and leaks privacy | AI, Core, Captain |
| D0-F08 | MAJOR (competitive) | The event bus is a polled, unsigned, identity-free file: the least QNX part of the data path | Core |
| D0-F09 | MAJOR | The "pattern" in `/api/history` is a literal in `tt_httpd`; detection is a browser threshold | Core, AI |
| D0-F10 | MINOR | Proof semantics: `verified` ≠ verification; `since_ts_ms` has no source; `refused` counts the wrong set | Core, Web |
| D0-F11 | MINOR | OBD control: two paths, two writers, a swallowed error, an unnecessary root hop | Core |
| D0-F12 | MINOR | `last_crash` is published across threads without synchronisation | Core |
| D0-F13 | MINOR | SSE ids do not follow R3 and can collide with the client's dedupe | Core, Web |
| D0-F14 | MINOR | Review finding T-CORE-3-r1 F3 is factually wrong; applying it would make the docs wrong | Captain |
| D0-F15 | MINOR | Navigation never emits `disclosure` on QNX, so the X-ray line is dead live | Core, Web, Design |
| D0-F16 | MINOR | BLE trips are independent of GNSS trips; the "car's own trip history" claim is not literally true | Core |

### D0-F01 · CRITICAL · The dashboard is not live from QNX; `tt_httpd` fails its contract in 5 places

**Evidence:**
1. `/api/state.obd`/`.ble` are always `[]`: `tt_httpd.c:601`/`:622` parse `key=value`, while `obd_gw.c:209` and `ble_sim.c:301` emit NDJSON (CD-r2 F6, reproduced on target by the reviewer).
2. No G0-04 gating: `handle_post_control` (`tt_httpd.c:951`) checks neither `Content-Type`, `X-Telltale-Driver` nor `Origin`/`Host` (B-1 BLOCKER).
3. No `source:"qnx"` (D4) and no `proof` (D5) in `handle_get_state` (`:521-649`).
4. `deploy.sh:46` does not ship `tt_httpd` (or `run_core3.sh`). A clean deploy cannot serve the UI.
5. There is no recorded run of `VERIFY_URL=http://localhost:9090 npm run verify` anywhere (B3 unmet).

**Why it matters:**
- Design is a quarter of the score, and G0 scored it 5/10 precisely because nothing is live.
- Judges compare the video to the repo. The video must be recorded from QNX (G0-03).

**Solution:**
- Fix items 1–4 in one Part B batch, against the schemas in D0-F04, not by eye.
- `tt_httpd` should embed validated NDJSON lines (bounded, a single `{…}` object, no control characters). It must not re-format them.

**Acceptance criteria:**
- (a) `npm run contract:live` reports 0 schema violations across all endpoints and 60 s of SSE.
- (b) `/api/state.obd` has 2 entries and `.ble` has 3.
- (c) `curl` without the header, with a form body, or with a foreign `Origin` → 403, logged.
- (d) `VERIFY_URL=http://localhost:9090 npm run verify` passes with 0 console errors, and the output is pasted with the git SHA.
- (e) A fresh `deploy.sh` → `curl :9090/` returns `index.html`.

### D0-F02 · MAJOR · "Only a driver in the car can re-enable" is enforced only in the browser

**Evidence:**
- `T-WEB-2.md` scope 3 accepts "the existing 2-second hold pattern" as the in-car confirmation.
- `TelltaleControl.tsx` implements it in the UI.
- `tt_httpd` writes `unfollow off` directly (`tt_httpd.c:966`).
- `locd.change_mode()` loosens on any uid-200 write (`locd.c:230-274`).

**Why it matters:**
- The pitch is "not a promise, the OS enforces it". This is the one legal requirement in the brief (SB 1394) that QNX could enforce, and today it is a promise made in JavaScript.
- A judge with `curl` and one header defeats it.

**Solution (ADR-0011):**
- `locd` holds loosenings as pending, with a signed `mode-request` receipt.
- It commits only on a write to `/dev/location-confirm` from a kernel-verified in-car uid. An `hmi_button` process (uid 205) stands for the steering-wheel button and is triggered from the QNX console in the demo.
- The UI shows "press the in-car button".

**Acceptance criteria:**
- (a) `curl` `unfollow_off` with valid headers leaves `mode=unfollow` and returns `{"ok":true,"pending":true}`.
- (b) A confirm from uid 200 or 220 → `EACCES`; a confirm from uid 205 within 15 s → `mode=sharing` plus a signed `driver|mode|sharing` receipt.
- (c) No confirm within 15 s → stays `unfollow`, with a `mode-request-expired` event.
- (d) A `run_*.sh` test covers (a)–(c).

### D0-F03 · MAJOR · `reset_demo` bypasses the guardian

**Evidence:**
- `tt_super.c:557-579`:
  - writes `state = "sharing\n"` directly;
  - SIGTERMs `locd`;
  - emits an unsigned `mode` event.
- No `driver|mode|sharing` receipt is written.
- On restart, `tt_ledger_scan()` (`ledger.c:209`, `apply_proof_line`) finds the last mode receipt `unfollow`, so `proof.has_unfollow = true`, and every later `cloud|exact` receipt counts as a "cloud disclosure since Unfollow".

**Why it matters:**
- It breaks D1 ("mode changes are signed").
- It defeats D0-F02.
- The signed log now reads like a privacy violation.
- `reset_demo` will be pressed between video takes.

**Solution:**
- `reset_demo` sends `unfollow off` through `locd` with a `demo-reset` receipt (and through the confirm path once D0-F02 lands), or it is console-only.
- `tt_super` must never write `state`. `locd` is its single writer.

**Acceptance criteria:**
- (a) `grep TT_MODE_FILE src/tt_super.c` finds no writes.
- (b) After `reset_demo`, the ledger's last mode receipt is `sharing` and `ttctl verify` passes.
- (c) After `reset_demo` + `kill_guardian`, the proof line shows no active unfollow.

### D0-F04 · MAJOR · No machine-checkable contract; the mock diverges from QNX

**Evidence:**
- The contract is split across `ARCHITECTURE.md`, R1–R6, D1–D5, `DEVICES.md` and the handoff.
- `T-CORE-2.md` names the mock "the behavioural reference".
- `INTERFACES.md` §2–4 lists 7 behavioural divergences and 9 MISMATCH rows. Both Dec 5 seam failures were producer/consumer disagreements that each side's own tests passed.

**Why it matters:** each mismatch costs a review round on the critical path, and the redesign is being built on the mock.

**Solution:** `INTERFACES.md` §5:
- `telltale/contract/*.schema.json`;
- golden QNX fixtures;
- `contract:mock`, `contract:live` and `run_contract.sh` (with the name-attach presence probe).

**Acceptance criteria:**
- (a) The schemas cover 100% of the §4 endpoints and SSE types plus the three `/dev` NDJSON formats.
- (b) Seeding the old F6 bug (key=value parsing) or the old `obd_block` name bug makes the contract suite fail. A mutation test is recorded.
- (c) The mock's `contract:mock` passes on fixtures recorded from QNX.

### D0-F05 · MAJOR · The supervisor's FIFO-30 thread runs network-triggered work

**Evidence:**
- `tt_super` uses `tt_fixed_channel()` (`ipc.c:56`, `_NTO_CHF_FIXED_PRIORITY`). Received requests therefore run at 30, not at the sender's priority ([ChannelCreate doc](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/channelcreate.html)).
- An unauthenticated `GET /api/ledger/verify` → `run_ledger_verify` → full HMAC pass at 30 (`tt_super.c:385`).
- `TT_SUP_CRASH` blocks in `MsgSend` for up to 6.5 s (`:511-521`). During that time nothing is reaped or restarted.
- The tamper demo copies and re-verifies the whole ledger at 30.

**Why it matters:**
- A QNX judge will ask why a network request runs above the guardian (25) and the GNSS feed (20).
- "Restart within 30 ms" holds only while nobody pressed a button.

**Solution (ADR-0008):**
- Restart is the sole job of the FIFO-30 thread. Process death is delivered as a pulse via `procmgr_event_notify(PROCMGR_EVENT_PROCESS_DEATH)` ([doc](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_event_notify.html)), not SIGCHLD-as-EINTR.
- Privileged actions move to a second thread on a priority-inheriting channel.
- Verify becomes a `locd` operation.

**Acceptance criteria:**
- (a) With 20 concurrent `GET /api/ledger/verify` loops running, `kill_guardian` downtime stays within 2× the idle median (n=10, emulated).
- (b) `pidin` during a verify shows the worker at the sender's priority (10), not 30.
- (c) A `crash` with `crashd` stopped does not delay a concurrent `locd` restart.

### D0-F06 · MAJOR · `tt_httpd`'s single loop blocks for up to 7 s on IPC

**Evidence:**
- `call_super` uses a 7 s `TimerTimeout` (`tt_httpd.c:476`).
- `wait_guardian_ready` loops 25 × (IPC + 15 ms sleep) (`:938`).
- Both are called from `handle_post_control` inside the `poll()` loop.
- `handle_get_state` also calls `call_super` (`:560`). This is B-5, which the Captain triaged as MINOR.

**Why it matters:**
- On camera, "kill guardian" or "crash" freezes every live panel. That is exactly the moment the video wants live motion: the restart and the SOS.
- I am raising it from MINOR because of this video impact.

**Solution:**
- One worker thread for control actions, with a completion pipe back to the `poll()` loop.
- Or reply `202` at once and let the result arrive over SSE.

**Acceptance criteria:** during `kill_guardian` and `crash`, the SSE heartbeat or event gap measured by a client is under 250 ms, and the `guardian_restart` event arrives while the POST is still pending.

### D0-F07 · MAJOR · The AI detective plan is ungrounded, has no return path, and leaks privacy

**Evidence:**
- See D0-F09 (the facts are fabricated) and D0-F16 (the BLE detection is inside the simulator).
- No interface defines how the AI's output reaches the QNX-served dashboard. W4 and U5 forbid non-same-origin runtime requests.
- The plan sends ledger/history data to a cloud API. The ledger `data` field holds coordinates (`ledger.c:250`).

**Why it matters:**
- This is a whole judging criterion (Innovation & AI).
- A privacy product that ships location history to a cloud LLM contradicts its own X-ray.

**Solution:** ADR-0015 (critique in §B below):
- detectors in C on QNX;
- counts-only facts;
- slot-filled LLM output;
- **QNX referees the AI** (insight validation in `tt_detect`);
- rules-worded fallback as the default.

**Acceptance criteria:**
- (a) Every number shown in an insight traces to a fact id and receipt seqs that `GET /api/ledger` returns.
- (b) An injected LLM response containing a literal number or an unknown fact id is refused by QNX, with a refusal event (a test exists).
- (c) The LLM request log contains no `-33.`/`151.` coordinate strings.
- (d) With no API key, the dashboard shows rule-worded insights with 0 console errors.

### D0-F08 · MAJOR (competitive) · The event bus is a polled, unsigned, identity-free file

**Evidence:**
- `events.c:26-51` (any O_APPEND writer).
- `tt_httpd.c:1580` (`poll(…, 100)`) + `poll_events_tail`.
- No producer field.
- Auditor G0-11 flagged it as Linux-equivalent.

**Why it matters:**
- The data path from QNX to the judge's eyes, and to the AI, is the least QNX-native part of the system.
- It caps any "pulse → pixel" claim.
- It gives the AI no provenance.

**Solution:** ADR-0007 (`evtd`):
- a resmgr;
- the kernel-verified producer uid is stamped on every event;
- reply-blocked readers;
- the file is kept for durability and replay.

**Acceptance criteria:**
- (a) Every SSE event carries `producer_uid`, set by `evtd` from `iofunc_client_info_ext`.
- (b) A write from an unlisted uid is refused.
- (c) `tt_httpd` has no timer-driven file polling. `grep -n "poll_events_tail"` shows only the startup preload.
- (d) Pulse → SSE-byte-sent latency is measured (n=20, emulated) and reported.

### D0-F09 · MAJOR · The "pattern" in `/api/history` is a literal; detection is a browser threshold

**Evidence:**
- `tt_httpd.c:823` (`night_counts[4] = {11,12,12,12}`).
- `web/src/historyAnalysis.ts:48` (`>= 10`).

**Why it matters:**
- The "AI discovery" storyboard beat (0:40) currently shows a hard-coded number found by a hard-coded threshold.
- It is honestly labelled synthetic (good), but it is not *system behaviour*, and the AI checker has nothing to check against.

**Solution:** ADR-0014. The synthetic week becomes an **input**: `history_sim` drives the real cloud client through `locd` in accelerated time, producing signed receipts with `ignition=0`. The detector on QNX computes the pattern.

**Acceptance criteria:**
- (a) `grep -n "night_counts" src/tt_httpd.c` finds nothing.
- (b) The overnight count shown equals the number of `cloud` receipts with parked flags in the ledger (scripted check).
- (c) It is still labelled "synthetic week (simulated)".

### D0-F10 · MINOR · Proof semantics

**Evidence:**
- `locd.c:391`: `verified = ledger.writable`.
- D5 requires `since_ts_ms`, which has no D2 source.
- `log_refusal` counts every client, including SOS-dormant and unknown uids, into `proof.refused`.

**Solution / acceptance (ADR-0013):**
- `verified` reflects a chain verification whose timestamp is ≤ 5 s old at read time.
- The D2 line gains `since_ts_ms`.
- The card's "attempts refused" equals the cloud-only count. A test checks it after 50 non-compliant attempts plus 10 unknown-uid attempts.

### D0-F11 · MINOR · OBD control: two paths, two writers, a swallowed error, a root hop

**Evidence:**
- `tt_super.c:417-429` (the file write plus a `(void)tt_send`).
- `obd_gw.c:323/330` (the second writer).
- `DEVICES.md` §1 (both paths documented).

**Solution:** ADR-0012. `tt_httpd` writes `block 271` to `/dev/obd`, and `tt_super`'s OBD code is deleted.

**Acceptance criteria:** with `obd_gw` stopped, `POST obd_block` returns `{"ok":false,…}`. The end-to-end test (block → dongle refused) passes.

### D0-F12 · MINOR · `last_crash` is published across threads without synchronisation

**Evidence:** `locd.c:870` (the crash thread writes a 24-byte struct) vs `:840` (unlocked read in `receive_fix`) and `read_location` (read under `sos_lock`, but the writer doesn't hold it).

**Solution:** write `last_crash` under `sos_lock` (it is already PI) before `wake_sos_waiters`.

**Acceptance criteria:** a code review shows every access under `sos_lock`, and the 20-trial e2e run is unchanged.

### D0-F13 · MINOR · SSE ids do not follow R3

**Evidence:** `tt_httpd.c:88` (`next_event_id = 1` per process), `record_event_line`. Combined with `sse.ts` `seenIds`, this can drop events after a `tt_httpd` restart that follows a rotation.

**Solution:** follow R3 literally (a persisted monotonic id), or take ids from `evtd`.

**Acceptance criteria:** restart `tt_httpd` after a forced rotation, and the browser still receives the next event.

### D0-F14 · MINOR (process) · Review finding T-CORE-3-r1 F3 is factually wrong

**Evidence:**
- `crashd.c:17-19` stamps `ClockCycles()` into the pulse value.
- `locd.c:854` uses it as `start`.
- `format_sos_reply` carries it to the client.

So `e2e_latency_us` *is* measured from crashd's stamp, as D3 says. The Captain routed F3 as a wording change for the backup implementer.

**Solution:** withdraw F3. Keep the `CORE3_RESULTS.md` wording.

**Acceptance criteria:** the wording is unchanged, and the card's follow-up note is amended.

### D0-F15 · MINOR · Navigation never emits `disclosure` on QNX

**Evidence:**
- `locd.c` emits a `disclosure` only for `client != NAV` (`read_location`).
- The mock emits one for navigation (`mock/server.ts:545`).

**Solution:** Captain ruling. Either emit nav `disclosure` events with `leaves_car:false` and no receipt (recommended, so the "stays in the car" line visibly lives), or the design must show it otherwise.

**Acceptance criteria:** on a live QNX run, the navigation flow animates at about 1 Hz.

### D0-F16 · MINOR · BLE trips are independent of GNSS trips

**Evidence:** `ble_sim.c` `apply_trip()` uses its own counter. `gnss_sim` trips (`gnss_sim.c`, ignition markers) are never consumed. Flagging happens inside the simulator (`ble_sim.c:178`).

**Solution:** ADR-0012 item 2. The detector correlates sightings with `locd` trip and ignition transitions.

**Acceptance criteria:** the `trips_seen` of `unknown-1` equals the number of ignition-on segments in which it was sighted.

## (a) Components connected together, or an intelligent QNX-native system?

**What already earns respect from a QNX engineer** (lead with these in the video and README):
- The resource manager as the policy enforcement point, with kernel credentials checked **per I/O**, not per open.
- Generation-based revocation of open handles.
- The fixed-priority pulse channel at 40, with `ClockCycles` pinned to one CPU.
- **Reply-blocked SOS:** the crash thread `MsgReply`s the parked reader. This is QNX Send/Receive/Reply semantics *as the safety mechanism*.
- Priority inheritance demonstrated with `pidin` (`15f` after a FIFO-15 read).
- `procmgr_ability` deny+lock after attach.
- Fail-closed restart from persisted state.

**Where it is just components connected together:**

| Seam | Today | Why a QNX engineer frowns | QNX-native alternative |
|---|---|---|---|
| Event flow | Multi-writer JSONL file, polled at 100 ms | Unsigned, no identity, polling, Linux-equivalent | `evtd` resmgr with kernel-stamped producer, reply-blocked readers (ADR-0007) |
| Supervisor | fork/exec + SIGCHLD-as-EINTR + 200 ms timer; one thread also runs web actions at fixed 30 | Priority misuse; restart can be delayed | Death pulses via `procmgr_event_notify`; restart-only thread; actions on an inheriting channel (ADR-0008) |
| HTTP bridge | Re-derives policy, parses 3 ad-hoc formats, blocks its loop on IPC | Policy outside the guardian; fragile seams | Policy published *by* `locd`; schema-validated passthrough; worker thread (ADR-0009) |
| Detection | Inside the BLE simulator; a browser threshold; a history literal in `tt_httpd` | No "edge intelligence" on QNX at all | A `tt_detect` process on QNX consuming resmgrs, emitting typed facts (ADR-0015) |
| In-car authority | A browser 2-s hold | The OS is not involved | Pending loosening in `locd` + an in-car uid confirm path (ADR-0011) |
| OBD control | A root hop with a swallowed error | Least privilege violated without need | uid 200 writes `/dev/obd` directly (ADR-0012) |

**Priorities and blocking (the actual chain):**
- SOS-critical path: `crashd` 40 → crash thread 40 → `MsgReply` → sos 35. Nothing below 35 can delay it on one CPU. The PI mutexes in that path are correct. **Good.**
- The weak spots are all *above the guardian but below the user*:
  - FIFO-30 network work in `tt_super`;
  - the blocking IPC in `tt_httpd`;
  - receipt `fsync` in `locd`'s dispatch thread, which is now off the SOS path.

**Restart semantics:**
- `locd` restarts fail-closed (mode loaded before `resmgr_attach`).
- The crash latch survives.
- Parked SOS readers get `ESRCH`/`ECANCELED` and re-park (verified by T-CORE-3-r1).
- `obd_gw` restores the block fail-closed.
- **Gaps:**
  - `reset_demo` (D0-F03);
  - in-memory refusal windows are lost on death (R-11);
  - BLE/OBD counters reset (documented honestly in `DEVICES.md`).

**What would make experienced QNX engineers respect it:**
1. **Zero polling on every safety and evidence path**, stated and demonstrated. Today the only legitimate pollers would be the simulated apps.
2. **One end-to-end number from sensor to pixel**: crashd pulse → SOS has coordinates (510 µs, emulated) → SSE byte leaves `tt_httpd`.
3. **Proof that it holds under attack:** the same SOS e2e distribution with a non-compliant cloud spamming, 20 SSE clients, and a verify flood (move D0-M4).
4. **The OS enforcing the legal claim** (D0-F02).
5. A priority table in the README that maps every thread to a reason, including what runs at the sender's priority and why.

## (b) Critique of the planned AI detective (before it is built)

The plan: QNX detectors → facts with receipt numbers → Claude explains → a checker verifies the numbers → rules fallback; the key comes from an env var. The *direction* is right (it is the Praxis pattern the research recommends). The *specifics* have six problems:

1. **The facts have no ground truth.**
   - The app-tracking pattern is a literal in `tt_httpd` (D0-F09).
   - The BLE pattern is decided inside the simulator (D0-F16).
   - A checker that confirms an LLM correctly repeated a hard-coded `47` adds nothing a judge values.
   - **Fix:** make the synthetic week an input that flows through `locd` (ADR-0014), and move the correlation into a QNX detector.
2. **"Verify every number in free text" is the wrong checker.** Free text has units, rounding, ranges and spelled-out numbers, so the checker will be either leaky or flaky.
   - **Fix:** slot-filling. The LLM returns `{fact_id, text}` with placeholders. QNX values are substituted at render time. Any digit in the LLM text means rejection. Correctness then holds by construction.
3. **There is no return path.**
   - The dashboard is served by QNX and is same-origin only (W4/U5).
   - The Mac service must deliver its output *into* QNX.
   - **Fix:** `POST /api/insights` (a token printed on the QNX console), validated on QNX by `tt_detect`. This is the opportunity: **QNX referees the AI** the same way it referees the cloud app. A rejected hallucination shows up as a refusal on the X-ray. That is the "creative, non-obvious use of QNX" the criterion names.
4. **Privacy contradiction.** Shipping ledger coordinates or history to a cloud API is a location disclosure.
   - **Fix:** counts-only facts, time buckets, cluster labels; no coordinates. Show the AI as a flow at precision `none`. Make this a talking point ("even our AI gets counts, not your location").
5. **Never let the demo depend on the network or the key.** The rules-worded path is the default and is labelled. AI-worded insights are an enhancement, recorded separately.
6. **Don't call detection "AI".** Detection is deterministic C on QNX. The AI's job is to explain and to tailor the safety-plan wording. Say exactly that (G0-05). The innovation claim rests on the referee design, not on the LLM.

**Sizing:**
- Core about 1.5 days (`tt_detect`, the facts resmgr, the validator, `history_sim`).
- AI about 1 day.
- Web about 0.5 day.

This fits Dec 8–11 only if Core's G2 work finishes by Dec 8 (R-19).

## (c) Challenges to the Captain

| # | Captain decision | My challenge | Alternative | Evidence |
|---|---|---|---|---|
| C1 | In-car confirmation = the browser's 2-s hold (T-WEB-2 scope 3; G0-actions) | It is not in-car and not enforced by QNX. It contradicts the pitch | A pending loosening in `locd` + `/dev/location-confirm` from in-car uid 205, driven from the console (ADR-0011) | `tt_httpd.c:966`, `locd.c:230`; G0-04 correction text; SB 1394 |
| C2 | `reset_demo` implemented in `tt_super` (Part B) | It writes the guardian's state directly: unsigned loosening, corrupted proof | Route it through `locd` (and the confirm path) or make it console-only | `tt_super.c:557-579`; `ledger.c` `apply_proof_line` |
| C3 | "The mock is the behavioural reference for §4" (T-CORE-2) | The mock is fiction in ≥7 behaviours. Design and review are anchored to it | Contract schemas + golden QNX fixtures are the reference; the mock replays them (ADR-0010) | `INTERFACES.md` §4 |
| C4 | "Do NOT switch `tt_super` to `/dev/obd` writes; keep the existing IPC" (CD-r1 update) | It keeps a root hop, a double writer and a swallowed error, to avoid churn | uid 200 writes `/dev/obd` directly; delete `set_obd_blocked` (ADR-0012) | `tt_super.c:417-429`, `obd_gw.c:323` |
| C5 | Privileged actions in `tt_super`'s fixed-priority channel (Part B) | Network work runs at 30, above the guardian, on the restart thread | A restart-only FIFO-30 thread with death pulses; actions on an inheriting channel; verify in `locd` (ADR-0008) | `ipc.c:56`, `tt_super.c:385,511`; ChannelCreate doc |
| C6 | The events.jsonl file bus (T-CORE-1, R3/R5) | Unsigned, no provenance, polled; it caps the QNX bonus and AI grounding | The `evtd` resmgr (ADR-0007) | `events.c`, `tt_httpd.c:1580`; G0-11 |
| C7 | R6: the synthetic week generated in `tt_httpd` | It produces a fabricated pattern that the AI checker cannot ground | `history_sim` drives `locd` → real signed receipts (ADR-0014) | `tt_httpd.c:823` |
| C8 | B-5 (blocking event loop) triaged as MINOR | It freezes the live UI at the two most filmed moments | MAJOR; a worker thread before G2 | `tt_httpd.c:476,938` |
| C9 | Running the UI redesign in parallel with, and ahead of, G2 integration | The redesign is being built on mock behaviour; Core is the bottleneck | Integration first: the design may proceed, but the frontend implementation starts only after G2 passes `contract:live` | R-01, R-19; the ORG change log shows Core quota exhaustion |
| C10 | Routing T-CORE-3-r1 F3 (the e2e anchor wording) to the backup implementer | The finding is wrong | Withdraw it | `crashd.c:17-19`, `locd.c:854` |

## (d) Top 5 architecture moves (score = impact (1–5) × confidence (0–1) ÷ effort (days))

| Rank | Move | Impact | Conf. | Effort | Score | Owner | Done when |
|---|---|---|---|---|---|---|---|
| 1 | **The OS enforces the in-car rule:** pending loosening in `locd` + in-car uid confirm; `reset_demo` through `locd` (D0-F02, F03) | 4 | 0.85 | 0.5 | **6.8** | Core | The F02/F03 acceptance criteria pass; a video beat: "even the dashboard can't re-enable tracking" |
| 2 | **SOS-under-attack proof + supervisor split:** a load harness (non-compliant cloud spam, 20 SSE clients, verify flood, HTTP flood) while doing 20 crashes; report the e2e distribution idle vs loaded. Restart-only FIFO-30 thread with death pulses (D0-F05) | 4 | 0.8 | 1.0 | **3.2** | Core | A `CORE4_RESULTS.md` table with idle/loaded min/median/max (emulated) and the F05 criteria |
| 3 | **Contract-as-code + G2 live integration:** the schemas, `contract:mock/live`, `run_contract.sh`, then fix F6, G0-04, D4, D5, deploy, B-5 against it (D0-F01, F04, F06) | 5 | 0.9 | 1.5 | **3.0** | Deputy + Core + Web | The D0-F01 criteria (a)–(e); this is the G2 gate and a prerequisite for everything visible |
| 4 | **Message-driven event hub (`evtd`)** with kernel-stamped provenance and zero polling; report pulse → SSE-byte latency (D0-F08) | 3 | 0.6 | 1.5 | **1.2** | Core | The D0-F08 criteria |
| 5 | **"QNX referees the AI":** `history_sim` → real receipts; the `tt_detect` facts resmgr; slot-filled LLM; QNX-side insight validation; rules default (D0-F07, F09, F16) | 5 | 0.6 | 3.0 | **1.0** | Core + AI + Web | The D0-F07 criteria (a)–(d) |

**Reading the ranking:**
- Move 3 scores third but is a **gate**: nothing visible ships without it. Schedule it first (Dec 5–7).
- Move 1 is the cheapest high-value change; do it in parallel by the backup implementer (it touches `locd.c`, which that owner holds).
- Move 2 goes Dec 7–8.
- Move 5 is mandatory in some form for a whole criterion. Its low score reflects its effort and risk, so start the fact schema now and implement Dec 8–11.
- Move 4 is the first to cut if Core quota runs short. Its fallback is a producer field plus documenting the trust assumption.

**Calendar fit (AEDT):**
- Dec 5–7: G2 (move 3) + move 1.
- Dec 7–8: move 2.
- Dec 8–11: move 5 (+ move 4 if capacity allows).
- Dec 11–12: the design implementation on live data.
- Dec 12–13: README + video from QNX.
- Dec 14: submit.

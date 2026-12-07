# Telltale: technical risk register (D0, Dec 5, 2026)

**Scales:**
- **L** = likelihood (1 rare … 5 near certain).
- **I** = impact on the submission (1 cosmetic … 5 loses a criterion or eligibility).
- **Score** = L×I.
- **Trigger** = the observable signal that the risk is materialising.
- **Owner** is a department.

The Deputy reviews this register at every gate (G1–G4).

| ID | Area | Risk | L | I | Score | Owner | Mitigation | Trigger |
|---|---|---|---|---|---|---|---|---|
| R-01 | Integration | The dashboard is never shown live from QNX with all panels populated before the video. Today: F6 empties OBD/BLE, no `proof`/`source`, `deploy.sh` omits `tt_httpd` | 4 | 5 | **20** | Core + Web | G2 seam gate with the contract tests (`INTERFACES.md` §5). Integration before redesign implementation (D0-C05) | Dec 8 EOD without a passing `VERIFY_URL=http://localhost:9090 npm run verify` |
| R-02 | Integration | More seam mismatches: 7 mock-vs-QNX behaviour divergences are already known (`INTERFACES.md` §4) | 5 | 3 | **15** | Deputy | Schema + golden QNX fixtures; the mock replays fixtures | Any review finding of type "producer/consumer disagree" |
| R-03 | Security / story | "Only the driver in the car can re-enable" is not enforced on QNX: a browser hold only, plus the `reset_demo` bypass | 4 | 4 | **16** | Core | ADR-0011 pending-loosening + `/dev/location-confirm` from the in-car uid | A judge or reviewer `curl`s `unfollow_off` with the header and it succeeds |
| R-04 | Security | G0-04 checks absent in `tt_httpd` (B-1 BLOCKER) when G1 is attempted | 3 | 4 | 12 | Core | Port the mock's rules exactly; a contract test with 403 cases against QNX | G1 review finds no `Origin` check |
| R-05 | Real-time | Web-triggered actions run at FIFO 30 on the supervisor thread (verify, tamper copy, 6.5 s crash send). A restart can be delayed by seconds, and `locd`/`gnss_sim` see jitter | 3 | 4 | 12 | Core | ADR-0008 split; a load test (D0-M4) | `kill_guardian` during `crash` shows downtime > 100 ms; `pidin` shows `tt_super` at 30 RUNNING during `GET /api/ledger/verify` |
| R-06 | Real-time / UX | `tt_httpd`'s single loop blocks on `call_super` (7 s) and `wait_guardian_ready`. SSE freezes during demo actions, and the UI looks hung on camera | 4 | 3 | 12 | Core | A worker thread for blocking IPC, or asynchronous replies | SSE heartbeat gap > 1 s during `kill_guardian`/`crash` |
| R-07 | AI | The AI detective has no grounded facts (fabricated history, sim-side BLE detection) and the checker has nothing to check. Judges read it as bolted on | 4 | 5 | **20** | AI + Core | ADR-0014 + ADR-0015 (QNX detectors, slot-filling, QNX referee) | The fact schema is not agreed by Dec 8; the detector cites no receipt seqs |
| R-08 | AI / privacy | The AI sends location-derived data to a cloud LLM inside a privacy product. A judge spots the contradiction | 3 | 4 | 12 | AI | Counts-only facts, no coordinates; show the AI flow on the X-ray with precision `none` | Any coordinate or address string in an LLM request log |
| R-09 | AI / ops | The API key arrives late, quota or network fails during recording, or a key gets committed | 3 | 3 | 9 | AI + Captain | The rules fallback is the default; labelled "rule-worded"; record AI-worded clips separately; gitleaks/`grep` pre-commit; key only via env var | No key by Dec 10; any `sk-ant` string in `git log -p` |
| R-10 | Reliability | Fail-open or semantic corruption after `reset_demo` (unsigned loosening; the proof rescan claims `unfollow`) | 4 | 3 | 12 | Core | Route `reset_demo` through `locd` (ADR-0011/0013) | After `reset_demo` → restart, `cat /dev/location-ctl` shows `mode=sharing` but `proof since_seq` is non-zero |
| R-11 | Reliability | Pending refusal counts are lost when `locd` dies mid-window, so the live proof count and the signed count disagree on camera | 3 | 2 | 6 | Core | Flush on SIGTERM; on restart say "≥ N"; or make the window shorter in demo mode | Proof `refused` drops after `kill_guardian` |
| R-12 | Reliability | SSE id renumbering after rotation + `tt_httpd` restart, plus the web `seenIds` dedupe, silently drops events | 2 | 3 | 6 | Core + Web | Implement R3 literally (byte offset or persisted counter), or `evtd` ids (ADR-0007) | Events missing after a `tt_httpd` restart |
| R-13 | Demo / video | Numbers on screen don't match the results files (G0-03 class). Example: the mock's 38/112 µs vs QNX 40/510 µs | 3 | 5 | **15** | Captain + Web | Record only from QNX; the video script cites the `CORE3_RESULTS.md` line per number | Any number in the storyboard without a results-file reference |
| R-14 | Demo / video | QEMU TCG timing variance makes a live demo number look odd (e.g. a 113 µs outlier, a 656 µs e2e) | 3 | 2 | 6 | Captain | Show the distribution (min/median/max, n=20), labelled emulated | — |
| R-15 | Demo | The X-ray navigation line is dead on QNX (no nav disclosure events) after the design was tuned on the mock | 4 | 2 | 8 | Web + Core | Decide: emit a `disclosure` for nav (`leaves_car:false`, no receipt), or design for it | First live run |
| R-16 | Compliance | The repo opens with the abandoned project; `telltale` builds `qnx_core/src/sha256.c`; legacy dirs ship | 5 | 3 | **15** | Captain | G0-13 actions before going public | README line 1 still says "Self-Healing" on Dec 12 |
| R-17 | Compliance | An over-claim in the video or README ("instantly", "proof", "AI detected", "blocks trackers") contradicts the code | 3 | 4 | 12 | Captain + Deputy | A claim→evidence table reviewed at G4 | Any claim without a file:function + results line |
| R-18 | Schedule | Agent quota exhaustion (already hit on accounts 1 and 4) stalls Core on the critical path (httpd fixes → G2 → AI facts) | 4 | 4 | **16** | Captain | Keep a Claude-subagent backup for Core C; serialise the critical path; no new Core features before G2 | Any Core lane idle for > 4 h |
| R-19 | Schedule | Parallel UI redesign + AI + integration overload the single Core lane | 4 | 4 | **16** | Captain | Freeze Core scope to: httpd fixes, contract, detectors, confirm path. Everything else after G2 | More than 2 open Core cards at once |
| R-20 | Integration | Three QEMU targets drift (deployed binaries and persisted `obd_blocked` state differ), so evidence isn't reproducible | 3 | 2 | 6 | Core | `deploy.sh --reset-state`; record the git SHA in every results file | A results file without a SHA |
| R-21 | Security | `GET /api/ledger` exposes the disclosed-location history to any peer that reaches :9090 (G0-04 evidence). The QEMU forward is localhost-only | 2 | 3 | 6 | Core | Document it; optional token for GETs of the ledger | — |
| R-22 | Real-time | A torn `last_crash` read across threads (`locd.c:870` vs `:840`) gives a wrong `cycles` → bad e2e or a duplicate wake | 1 | 2 | 2 | Core | Publish `last_crash` under `sos_lock`, or as a seqlock | An outlier e2e around the time of a crash and a fix arriving together |

## G1 re-rating (Dec 5 evening, `938706d`; T-AI-1 WIP at `bfc42c7`)

| ID | D0 score | G1 L×I | G1 score | Change and reason | Next trigger |
|---|---|---|---|---|---|
| R-01 Live integration | 20 | 2×5 | **10** | `tt_httpd` meets the contract. Lampline phase 1 and 2 pass live on target B (`tt/web` HANDOFF). The full `npm run verify` against the M2 tree still exited 1, a transport failure (`M2_RESULTS.md:22`) | G2 without a green live verify on target C with the merge SHA |
| R-02 Seam mismatches | 15 | 3×3 | 9 | The schemas exist and caught S5. Producer-side QNX tests and fixtures are still missing (G1D-04). New seams: `super.state`, the `/dev/detect*` paths | Any new MISMATCH row in `INTERFACES.md` §0 |
| R-03 In-car rule not enforced | 16 | 1×4 | **4** | C1 implemented and independently re-run (Auditor). Residual: `obd_unblock` without a confirm (G1-06), and "root is trusted" wording | Copy that claims "nobody but the driver" without the qualifier |
| R-04 G0-04 missing | 12 | 2×4 | 8 | POST is fixed. GET is ungated (G1-01): exact position is readable by DNS rebinding | Merge without M-1 |
| R-05 FIFO-30 network work | 12 | 3×3 | 9 | Unchanged in code (G1-02). Impact is lower because SOS moved to 40/35 and no longer depends on the supervisor | C5-lite not done by Dec 10 |
| R-06 Event loop blocks | 12 | 1×3 | 3 | Worker thread; 14–19 ms measured. Residual: the 5 s job deadline is shorter than the 6.5–7 s IPC (G1D-03) | A "failed" toast while the action succeeded |
| R-07 AI ungrounded | 20 | 3×5 | **15** | F1 is now grounded in the signed ledger and the referee is in C. But F2/F3 relay simulator counters (D-AI-02), and the synthetic week enters through the adversary's uid (D-AI-01) | A G3 review finds facts without an evidence label |
| R-08 AI privacy | 12 | 1×4 | 4 | Facts are counts-only by schema and code | Any coordinate in `/api/facts` or an LLM request |
| R-09 Key and API ops | 9 | 3×3 | 9 | Unchanged. The rules fallback now exists in `tt_detect` | No key by Dec 10 |
| R-10 `reset_demo` corruption | 12 | 1×3 | 3 | C2 implemented; the ledger is the source of truth (`reconcile_mode`) | — |
| R-12 SSE id renumbering | 6 | 2×3 | 6 | Unchanged (S1). The web adds `Last-Event-ID` reconnect (W22), which makes the collision path more likely after a `tt_httpd` restart | Missing events after a restart |
| R-13 Numbers vs results | 15 | 3×5 | **15** | The SOS-load numbers came from an uncommitted tree (G1-03) | Any quoted number without a SHA-pinned results line |
| R-16 Repo coherence | 15 | 5×3 | 15 | Unchanged: `README.md:1`; `Makefile` pulls `qnx_core/src/sha256.c` | Dec 12 |
| R-18/R-19 Schedule and Core load | 16 | 3×4 | 12 | Better: the Principal QNX Specialist carries the integration and T-AI-1. Still a single critical lane | Two Core cards open beyond Dec 9 |

**New risks**

| ID | Area | Risk | L | I | Score | Owner | Mitigation | Trigger |
|---|---|---|---|---|---|---|---|---|
| R-23 | Security / integrity | **D-AI-01:** the cloud uid can hide live disclosures and label signed history `syn@…`; the unleased receipts let it grow the ledger without bound | 4 | 4 | **16** | Core (Specialist) | Seed the history through `locd` from root or console only, demo build only | T-AI-1 review with `replay_tick` still accepting uid 220 |
| R-24 | Reliability / AI | **G1-04 extended:** `fact`, `insight` and `ble` events silently stop after the first rotation (about 45–60 min of demo traffic) | 4 | 4 | **16** | Core | Rotate in place (truncate), or re-pass fds | Long-lived target; Discovery or insight panel stops updating |
| R-25 | Process | The merge carries the unreviewed T-AI-1 WIP into `main` | 3 | 3 | 9 | Captain | Merge `938706d` plus the G1-01 fix only (M-3) | `git log main` shows `5b9d056` |
| R-26 | Process / ops | **Target misuse:** a target was used by accident during an audit, and there are 4 agents × 3 targets | 3 | 3 | 9 | Captain | The target-selection guard (ADR-0020); add a guest-side owner check in `deploy.sh` | Any deploy where `LOCK/owner` ≠ the caller |
| R-27 | Demo / judges | Judges running QEMU hit the same user-mode NAT resets; the single file reduces this but does not remove it | 3 | 3 | 9 | Core + Web | Keep-alive (ADR-0019); README note; the W22 retry | A first page load that fails |
| R-28 | AI honesty | `source=rules` can be asserted by an external submitter (D-AI-03); the referee does not check claims or tone (D-AI-06) | 3 | 3 | 9 | Core | Writers may only submit `ai`; a phrase deny-list | An LLM text labelled "Rule-based summary" |

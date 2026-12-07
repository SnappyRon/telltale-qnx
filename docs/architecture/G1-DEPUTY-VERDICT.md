# G1: Deputy's system-level verdict on merging M2 (`tt/httpd` @ `938706d`)

- **Author:** `tt-deputy-architect-claude`
- **Date:** Dec 5, 2026 (evening AEDT)
- **Pinned to:** `938706d` for M2, read with `git show 938706d:<path>`.
- **T-AI-1 critique (§B):** reads the work-in-progress commits `5b9d056`, `94cfd3c` and `bfc42c7`, now on top of `938706d` on `tt/httpd`. They are labelled **WIP**, and nothing in §A depends on them.
- **Inputs read:**
  - `CAPTAIN-DECISIONS-D0.md`; `AUDIT-G1-M2.md`; the last entries of `T-CORE-2.md`; `T-AI-1.md`; `T-WEB-4.md`;
  - the `938706d` sources (`locd.c`, `tt_super.c`, `tt_httpd.c`, `obd_gw.c`, `telltale.h`, `sos_msg.h`) and the contract schemas;
  - the `SOS_LOAD_RESULTS.md` and `M2_RESULTS.md` root causes; the verdict lines of C1-r1 and G1-integration-r1/r2;
  - `detect.c`, `replay.c` and the D7 schemas at `bfc42c7`.
- **Not verified by me:** I used no QNX target, did not rebuild, and did not touch ports 9090–9094. I rely on the Auditor's independent build and his runs on target A (made by accident) for on-target behaviour.

## Verdict: **ENDORSE WITH CONDITIONS**

M2 is a qualitative jump. It is no longer components wired together at the points that matter:
- **The OS enforces the legal claim.** Loosening is held in `locd` behind a kernel-verified uid 205, it expires through a timer pulse, and every outcome is signed.
- **SOS uses QNX Send/Receive/Reply** on a fixed-priority channel at 40, and that channel never touches the filesystem.
- **On restart, the mode is reconciled from the signed ledger**, not from the state file.
- **OBD control** goes from uid 200 straight to `/dev/obd`, with no root hop.
- The **HTTP bridge no longer blocks** its event loop.

Every D0 challenge the Captain accepted for G1 (C1, C2, C4, C8, the C3 skeleton, C10) is visible in the code. I agree with the Auditor's PASS WITH ACTIONS and his scorecard.

### Conditions for the merge into `main`

| # | Condition | Why it's at merge level | Acceptance |
|---|---|---|---|
| M-1 | **G1-01 fixed:** a Host allowlist on **every** request, including GET. Also add `nosniff` and `CORP: same-origin` | `/api/state` serves the exact position in Unfollow to any page that uses DNS rebinding. In a privacy product, that is the one hole a security-minded judge will try first | `curl -H 'Host: evil.example' :9090/api/state` → 403 and logged; a `run_m2.sh` check exists |
| M-2 | **G1-03:** `run_c1.sh`, `run_m2.sh` and `run_sos_load.sh 20` re-run **on the exact merge commit**, every suite exiting 0 (or each failure explained in writing and accepted by the Captain), with the output pasted under a `### git <sha>` header | The repo is the judges' evidence; numbers must trace to git | The results files carry the merge SHA; no "working-tree" sections remain |
| M-3 | **Merge the pinned commit, not the branch tip.** `tt/httpd` now carries the unreviewed T-AI-1 WIP (`5b9d056..bfc42c7`). Land the G1-01 fix on a branch cut from `938706d` (or cherry-pick it), and merge that | Otherwise unreviewed code (including the D-AI-01 hole in §B) reaches `main` under the G1 approval | `git log main` after the merge contains no T-AI-1 commits |

### Tracked, not merge-blocking (I agree with the Captain's routing, with one change)

- **G1-04 (rotation loses events):** keep it out of the merge conditions, but it becomes a **precondition for accepting T-AI-1 and for recording the video**.
  - The same defect also hits `tt_detect`. It starts as root, opens the events fd, then drops to uid 290, so after a rotation its `fact`/`insight` events land in `events.1.jsonl` or in an unlinked inode (`events.c:10-24` reopen fails).
  - The noncompliant cloud writes about 4 refusal events per second, so 1 MB rotates in roughly 45–60 minutes on a long-lived recording target.
- **G1-02 (C5-lite):** fine to do after T-AI-1. It must be in place before the "SOS under attack" claim is extended to "a flood of web requests can't touch the guardian".

## A. System-level assessment of M2

### A.1 What now earns a QNX engineer's respect (new since D0)

| Mechanism | Where | Why it is QNX-native, not POSIX-on-Linux |
|---|---|---|
| Held loosening + in-car confirm | `locd.c:403-555` (`request_loosening`, `confirm_pending`, `on_pending_timer`); `/dev/location-confirm` uid 205 only, re-checked on every write | The resource manager is the policy point. The authority is the kernel credential of the writer. Expiry is a `timer_create` → pulse into the same dispatch loop, so there is no extra thread and no race with a confirm |
| Signed outcomes | `sign_request_outcome` (`mode-request`, `mode-confirm`, `mode-expired`, `mode-cancel`, `confirm-refused`, `demo-reset`) | Proof covers both directions: what was done, and what was refused |
| Mode reconciled from the ledger | `reconcile_mode()` `locd.c:1560` | If the state file says something looser than the last signed mode, the signed mode wins. This turns the ledger from an audit log into the source of truth. It is subtle, and correct |
| SOS on the FIFO-40 channel | `sos_wait()`/`sos_unblock()` `locd.c:1325-1404`; `_PULSE_CODE_UNBLOCK`; file I/O moved off that thread (`on_crash_note_pulse`) | It follows the QNX 8.0 server-boost guidance quoted in `SOS_LOAD_RESULTS.md` ("at least one RECEIVE-blocked thread"). The safety path no longer shares a thread with fsync |
| Direct `/dev/obd` write from uid 200 | `tt_httpd` `write_device_cmd`; the `telltale_obd` channel is retired | Least privilege; one writer; errors propagate through `write()` |
| Non-blocking HTTP bridge | the worker thread + completion pipe (`tt_httpd.c:1159-1245`); supervisor state comes from a file snapshot, not IPC | Recorded loop stall of 14–19 ms during `kill_guardian` |

### A.2 Residual system issues (beyond the Auditor's list)

| ID | Sev | Issue | Evidence | Recommendation |
|---|---|---|---|---|
| G1D-01 | MINOR | **A new undocumented file seam:** `tt_super` publishes `super.state` (`pid= restarts= last_restart_ms= boot_ms=`), and `tt_httpd` parses it with `sscanf` (`tt_httpd.c:634-658`) | `TT_SUPER_STATE_FILE` `telltale.h:19`; `tt_super.c:399-411` | Add its line grammar to `telltale/contract/` (as for `/dev/location-ctl`); see the INTERFACES Q21 row |
| G1D-02 | MINOR | **Policy is still duplicated in `tt_httpd`:** `cloud_prec` is derived from the mode string (`tt_httpd.c:717`) | INTERFACES H6 | Have `locd` print per-client precision in `/dev/location-ctl`. Then a future policy change (e.g. discreet = none) cannot silently desynchronise the X-ray |
| G1D-03 | MINOR | **The worker timeout is shorter than the IPC timeout.** The HTTP job deadline is 5 s (`WORK_TIMEOUT_MS`), but `tt_super`'s crash path waits up to 6.5 s and `call_super` up to 7 s. The browser can be told "failed" while the action still completes | `tt_httpd.c:32`; `tt_super.c` `TT_SUP_CRASH` | Make the job deadline greater than the IPC timeout, or reply `202 {pending}` and report the outcome over SSE. This disappears with C5-lite |
| G1D-04 | MINOR | **The contract README is a stale results dump** (Dec 4 20:16Z, "1 failed"), not the contract's index. There is still **no producer-side test on QNX** (`/dev` NDJSON lines, `/dev/location-ctl` grammar, the `name_attach` presence probe from D0 §5) | `938706d:telltale/contract/README.md` | Split it: `README.md` becomes the spec index and change rule, and `RESULTS-*.md` holds the dated runs. Add `run_contract.sh` on QNX before G2 |
| G1D-05 | MINOR | **The Captain's G1-01 note says POST is also exposed to DNS rebinding.** At `938706d` it is not: `check_g0_04` first requires `allowed_loopback_host(Host)` (`tt_httpd.c:1482`), so a rebinding page (`Host: evil.example`) gets 403. Only GET lacks the check | `tt_httpd.c:1480-1521` | Correct the routing note, so the fix reuses `check_g0_04`'s host test for all methods instead of rewriting the POST path |
| G1D-06 | INFO | **The single-file dashboard treats the symptom.** `tt_httpd` answers every request with `Connection: close` (`tt_httpd.c:495`), so each fetch is a new TCP connection through QEMU's user-mode forwarding, where the resets happen (7/120 at host vs 0/120 in guest) | `M2_RESULTS.md:28-31` | See ADR-0019: add bounded HTTP/1.1 keep-alive and measure. Judges who run the repo will go through the same forwarder |

### A.3 Real-time picture after M2

- **SOS-critical chain:** `crashd` 40 → `locd` crash thread 40 (fixed, no file I/O) → `MsgReply` → sos 35. The idle e2e median is 136–140 µs (emulated; Auditor rerun and `SOS_LOAD_RESULTS.md`). This chain is now as short as QNX allows.
- **The loaded/saturated tail (57–62 ms):** attributed to TCG cross-vCPU wake-up (0.2 ms when on the same vCPU). The evidence (V1 vs V2) is good. Keep the caveat in the same sentence as the number (G1-10).
- **Still above the guardian:** `tt_super`'s fixed-30 channel doing network work (G1-02), and the 1 Hz `tt_store(TT_FIX_FILE)` on `locd`'s dispatch thread (G0-08). Neither touches SOS any more. Both are visible to a QNX judge reading the code.

## B. Architecture critique of T-AI-1 (WIP at `bfc42c7`, before it is finished)

**Overall:**
- The referee placement is right: a separate process (`tt_detect`, uid 290, abilities denied), its own resmgr, kernel-uid-gated, and not inside `tt_httpd`.
- The checker design is right too. Placeholders are substituted by QNX, any free digit means rejection, and receipt citations must fall in the verified range. Because values are substituted at verification time, there is also no race between when the facts were fetched and when they are checked.

Five problems, one of them serious:

| ID | Sev | Problem | Evidence | Recommendation |
|---|---|---|---|---|
| D-AI-01 | **MAJOR** | **The tracked app writes the history.** The replay "tick" is accepted from **uid 220, the cloud app**, which is the adversary in our own threat model. After a tick, a live read (a) returns the **live** exact fix, (b) is receipted with an attacker-chosen `syn@<time>` label, and (c) emits **no `disclosure` event and is not counted in the served or proof counters**. It also (d) bypasses the 30 s lease, so each tick costs an fsync and a ledger line | `locd.c` (bfc42c7) `replay_tick()` (`uid != TT_CLOUD` → EACCES) and the `ocb->sim_ts_ms` branch in `read_location`; `replay.c` runs as `ttctl as 220` | In sharing mode, a noncompliant cloud can make real disclosures invisible on the X-ray and mislabel them as synthetic in the signed log, and it can grow the ledger without bound. This contradicts ADR-0002 ("never client-supplied") at the exact point judges will praise. **Fix:** history seeding is a **guardian operation** (`ttctl history-seed`, accepted only from root or console uid 205, demo build only). `locd` itself signs `cloud|exact|syn@…` rows with route coordinates, not the live fix. The cloud uid gets no new capability |
| D-AI-02 | MAJOR | **Only F1 is grounded.** F2 (BLE) and F3 (OBD) relay the simulators' own in-memory counters (`scan_devices` reads `/dev/ble`, `/dev/obd`). They have no receipt and no chain, and the BLE "following" decision is still made **inside `ble_sim`** (D0-F16 not addressed). "Every fact has receipt numbers" is true for 1 of 3 | `detect.c:210-240`; `facts.schema.json` (no evidence field) | (a) Add `"evidence":"signed-receipts"\|"device-counter"` to each fact (schema + UI badge), and word F2/F3 honestly. (b) If capacity allows, move the BLE correlation into `tt_detect`, consuming raw sightings plus `locd`'s ignition trips |
| D-AI-03 | MAJOR | **The "rules" label can be forged.** The submitter declares `source=rules` or `source=ai` in the first line (`verify_insight`). An external writer (uid 200, i.e. anything reaching `POST /api/insights`) can label LLM text "Rule-based summary" | `detect.c:514-525` | Accept only `source=ai` from writers. `rules` insights are generated inside `tt_detect` and nowhere else |
| D-AI-04 | MINOR | **Wording versus lease semantics.** F1 counts **receipts**. For live (non-synthetic) cloud traffic one receipt covers up to 30 s of polls, yet the rule template says "received this car's location {F1.count} times" | `detect.c` `refresh_facts` template; ADR-0006 lease | Say "{F1.count} signed receipts", or count synthetic rows only for F1 |
| D-AI-05 | MINOR | **Wider key custody.** `tt_detect` keeps the root-only HMAC key in memory after dropping to uid 290, and parses attacker-influenced text from `/dev/detect-verify`. A parser bug would expose the key that can re-sign the whole ledger | `detect.c:693` (`tt_load_key` before `tt_set_identity`) | Ask `locd` for verification instead: add a `verify` command on `/dev/location-ctl` for uid 290 that returns the chain head plus ok/bad. `locd` already holds the key and the chain head. Or accept the risk in writing |
| D-AI-06 | MINOR | **The referee checks numbers, not claims.** It will accept "{F1.count} … proves your partner is stalking you", and it lets a placeholder of the wrong type sit in a counting sentence ("{F3.uid} nights") | `referee()` | Add a deterministic phrase deny-list (§6 honest-scope terms; "stalk", "proves", "guarantee", "all trackers") and allow identifier fields (`uid`, `seq_*`, `tag`) only in fixed positions or citations |

**Does it make QNX the trust anchor convincingly for judges?** Mostly yes, if three things are visible:
1. **A live rejection.** The demo submits one hallucinated insight (a literal number) and the X-ray shows `refusal: insight-rejected` from `tt_detect`. The "QNX refused the AI" moment is the innovation hook.
2. **Provenance on every accepted insight.** Show "verified by QNX against receipts #a–#b · chain intact" plus the `evidence` badge (D-AI-02).
3. **The AI flow on the X-ray.** It is one more data flow, at precision "counts only" (no coordinates), so even our AI is subject to the same transparency.

Optional (about 2 h): have `locd` sign each accepted insight as a receipt (`detect|insight|I3:F1`, via a uid-290-only control command). The AI's output then becomes part of the signed record, which is a strong closing image.

**Fact schema:**
- It is right on counts-only, the `F<n>` ids, and `chain_verified`.
- It is missing:
  - `evidence` (D-AI-02);
  - `window_end_h` as a declared field (the template uses `{F1.window_end_h}`, but the schema doesn't list it);
  - a facts **epoch** (the chain head MAC or entry count), so the Mac service can show which snapshot it explained.
- `facts.schema.json` has `additionalProperties:false` at the top level, while the items have `true`. That is fine, but declare every field the templates may reference, so the contract test can catch a template that names a non-existent field.

## C. Challenges to the Captain

| # | Decision | Challenge | Alternative |
|---|---|---|---|
| G1-C1 | M2 "merges to main after G1-01 + G1-03" | The branch tip now includes unreviewed T-AI-1 WIP | Merge a branch cut from `938706d` + the G1-01 fix (condition M-3) |
| G1-C2 | T-AI-1 lets uid 220 drive the synthetic week | The adversary gets a capability to hide disclosures and label history | `locd` seeds the history itself, on a console or root command, in demo builds only (D-AI-01) |
| G1-C3 | G1-04 tracked after merge | Fine for the merge, but it silently drops `fact`/`insight` events from `tt_detect`, and BLE events, on any target that has run for about an hour | Make it a precondition for T-AI-1 acceptance and for recording the video |
| G1-C4 | The routing note says POST is also open to rebinding | Not true at `938706d` (G1D-05). A rewrite risks regressing a working gate | Reuse `check_g0_04`'s host test for GET |
| G1-C5 | The single-file bundle as *the* W22 fix | It addresses request count, not connection churn, which `tt_httpd` causes with `Connection: close` | Keep single-file, and add bounded keep-alive in `tt_httpd` (about 2 h, ADR-0019), measured with the same 6×20 burst |
| G1-C6 | `obd_unblock` loosens without a confirm (G1-06, no decision recorded) | It is the same class of loosening as C1. Our own principle says it needs the in-car confirm | Route it through the same held/confirm pattern, or record the exception in an ADR with its reason (unblocking a *known-bad* device only re-exposes speed/VIN/GPS to that device) |

## D. Gate-level summary

- **Merge M2:** ENDORSE WITH CONDITIONS M-1, M-2, M-3.
- **T-AI-1:** continue. D-AI-01 must be fixed before its review. D-AI-02 and D-AI-03 must be fixed before G3.
- **The next most valuable moves:**
  1. G1-01 (30 min).
  2. G1-04 (1–2 h).
  3. D-AI-01/03 (about half a day).
  4. C5-lite, with an "HTTP flood" row (half a day).
  5. Keep-alive plus the W22 re-measurement (2 h).

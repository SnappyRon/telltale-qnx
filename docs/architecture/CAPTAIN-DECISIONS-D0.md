# Captain's decisions on the Deputy's D0 assessment (Dec 5, 2026)

- **Inputs:** `D0-ASSESSMENT.md`, `INTERFACES.md`, `RISKS.md`, `adr/` (by `QNX-DEPUTY-CAPTAIN-PRINCIPAL-ARCHITECT`).
- **System verdict:** ENDORSE WITH CONDITIONS.
- **Verification:** the Captain checked F03 (`tt_super.c:557-575`: `reset_demo` writes the mode file directly), F09 (`tt_httpd.c:823`: hard-coded `{11,12,12,12}`) and F14 (`crashd.c:17`: the e2e stamp is taken in `crashd` before `MsgSendPulsePtr`) in the code on `tt/httpd` 2b59fca. **All confirmed.**

## Decisions on the Deputy's challenges

| # | Challenge | Decision | Reason / schedule |
|---|---|---|---|
| C1 | The browser 2 s hold is not in-car confirmation; `locd` should hold any loosening as *pending* until an in-car uid (205) confirms from the QNX console | **ACCEPT** | Turns a UI gesture into a kernel-enforced rule: a stronger QNX story and true to our claim. Core, G1 condition |
| C2 | `reset_demo` must go through `locd` (signed) or be console-only | **ACCEPT** | A privacy loosening without a receipt breaks "proof it's off". G1 condition (F03) |
| C3 | The mock must not be the behavioural reference; use JSON schemas plus QNX recordings | **ACCEPT** | Schemas become the contract now (G1 condition: a skeleton); QNX recordings replayed by the mock after G2 |
| C4 | `tt_httpd` (uid 200) should write `block 271` straight to `/dev/obd`; drop the root hop through `telltale_obd` | **ACCEPT (reverses the Captain's earlier routing)** | Least privilege, one writer, no swallowed error; `obd_gw` already authorizes uid 200. The `telltale_obd` channel is retired |
| C5 | Split `tt_super`: one FIFO-30 thread only restarts (deaths as pulses via `procmgr_event_notify`); web actions on a second channel that inherits the sender's priority | **ACCEPT, phased** | Real-time correctness (network-triggered work must not run above `locd`). After the G1 conditions, in T-CORE-4 with the "SOS under attack" measurement |
| C6 | Replace `events.jsonl` polling with an `evtd` resource manager that stamps the producer uid | **ACCEPT AS STRETCH** | Valuable QNX depth, but the first item to cut if Core runs short. Not before G2 |
| C7 | The synthetic week flows through `locd` as real signed receipts, not a literal in `tt_httpd` | **ACCEPT** | Part of the AI card (the detectors need real receipts) |
| C8 | B-5 (event loop blocked up to 7 s) is MAJOR | **ACCEPT** | The live panels freeze in the crash and restart scenes, the most important part of the video |
| C9 | Integrate before building the redesigned frontend; the design continues on the canvas | **ACCEPT** | Integration is the critical path; the canvas design keeps going in parallel |
| C10 | Withdraw review finding T-CORE-3-r1 F3 | **ACCEPT** | Verified: the stamp is in `crashd`. F3 is withdrawn, and the current wording stays |

## AI detective (F07)
- **ACCEPT the Deputy's "QNX referees the AI" design:**
  - detectors in C on QNX emit **counts-only facts** with receipt numbers (no raw coordinates leave the car);
  - the LLM fills placeholders by fact id;
  - QNX refuses any insight it cannot verify;
  - when there is no key or no network, rule-worded text is the default.
- The fact schema starts now; the build runs Dec 8–11.

## G1 entry conditions (binding)
1. F01 items 1–4: `tt_httpd` emits OBD/BLE JSON, the G0-04 request checks, the `source`/`proof` fields, and `deploy.sh` ships `tt_httpd`.
2. F03 + C1 + C2: loosening needs console confirmation through `locd`, and `reset_demo` goes through `locd` with a signed receipt.
3. C4: the `/dev/obd` direct write from `tt_httpd`, with errors propagated.
4. C8/B-5: no blocking of the event loop beyond 100 ms on control actions.
5. A contract schema skeleton (`telltale/contract/*.schema.json` for `/api/state`, every SSE event and the control requests), with a test that validates the mock against it.

## D6 (Dec 5, from design round 2): pending loosening in the API (ACCEPTED, additive)
- `GET /api/state` gains the optional `"pending": {"mode":"sharing|discreet","since_ts_ms":…,"seq":…}`, present only while a loosening is held in `locd` (C1).
- New SSE event `mode_request`: `{mode, status: "held|committed|expired|cancelled", seq, ts_ms}`.
- New control action `cancel_request`.
- The confirmation itself happens only on the QNX console (uid 205), never through HTTP.
- Owner: Core (with C1). The Web department adds it to the contract schemas.

## G1 decisions (Dec 5, ~20:10): on the Deputy's G1 verdict (ENDORSE WITH CONDITIONS) and the Auditor's G1 report (PASS WITH ACTIONS)

| # | Challenge or condition | Decision |
|---|---|---|
| M-1 | G1-01: Host allowlist on every request, incl. GET | ACCEPT (fixed in `80dbe5f`, pending review) |
| M-2 | G1-03: evidence on the **exact merge commit**, every suite exiting 0 | ACCEPT. The evidence run in progress on `80dbe5f` (which includes T-AI-1 WIP) does NOT count; repeat it on the merge candidate |
| M-3 / G1-C1 | Merge `938706d` + the G1-01/G1-04 fixes only, not the unreviewed T-AI-1 WIP | ACCEPT. The specialist builds branch `tt/g1-merge` = `938706d` + the G1-01/G1-04 fix (cherry-picked or re-applied) |
| **G1-C4** | "POST was also open to rebinding" (Captain's routing note) is wrong: `check_g0_04` checks Host first (`tt_httpd.c:1482`) | **ACCEPT, the Captain was wrong** (misread: saw the Origin comparison, missed the Host check before it). Fix = reuse that Host check for GET |
| G1-C2 / D-AI-01 | The replay tick from uid 220 (the adversary) can hide disclosures, choose timestamps and grow the ledger | ACCEPT. The guardian seeds the synthetic history itself on a root/console command, demo builds only; uid 220 never gets this capability |
| G1-C3 | G1-04 (rotation) also drops `tt_detect` events; fix before accepting T-AI-1 and before the video | ACCEPT (fixed in `80dbe5f`; must be verified on target in a long run) |
| G1-C5 | Add HTTP keep-alive (QEMU forwarder churn) and re-measure | ACCEPT (cheap; the single-file bundle stays) |
| G1-C6 | `obd_unblock` loosens without confirmation | ACCEPT: route it through the same uid-205 console-confirm pattern as mode loosening |
| D-AI-02 | Only F1 is grounded in signed receipts; F2/F3 copy simulator counters | ACCEPT: add an `evidence` field per fact (`signed-receipts`, `simulator-counter`); word F2/F3 honestly |
| D-AI-03 | Submitters can self-declare `source=rules` | ACCEPT: writers may only submit `ai`; `rules` text is produced by QNX itself |
| Minors | Receipts vs "times" wording; `tt_detect` holding the HMAC key while parsing input; the referee checks numbers, not claims | ACCEPT: fix the wording; split key use from the parser if feasible; state the referee's scope honestly ("verifies every number and receipt, not interpretations") |
| Judges | A visible trust anchor: one live rejected hallucination in the X-ray, receipt provenance on each insight, a counts-only flow diagram | ACCEPT: Web + specialist, in T-AI-1/T-WEB-5 |

## D7 (Dec 5, ~20:40): AI detective contract (APPROVED, additive)
- As proposed in `tt/httpd:telltale/qnx/HANDOFF.md` §D7:
  - `GET /api/facts` (counts only; `evidence` per fact);
  - `GET /api/insights` (accepted only; `source: ai|rules`; `verified: numbers-and-receipts`);
  - `POST /api/insights` (text template only, so writers can only produce `ai`; G0-04 gate);
  - SSE `fact`, `insight`, `obd_request`;
  - `/api/history` derived from ledger receipts with a per-record `synthetic`;
  - `obd_unblock` → `{"ok":true,"pending":true}` until the uid-205 confirm.
- **Captain note:** cache the chain verification behind `/api/facts`: re-verify only when the ledger head changes, so reads stay fast on QEMU. Owner: specialist, in T-AI-1.
- Web follow-up: **T-WEB-5** (insights UI with a visible live rejection of a hallucination, receipt provenance per insight, and a counts-only flow diagram in the X-ray).

## D7 amendment (Dec 5, ~22:00): AI referee hardening (APPROVED, additive)
- As proposed in `tt/httpd:telltale/qnx/HANDOFF.md` ("G3a fixes"):
  - typed placeholders that render their own units (an LLM never writes a number or a unit);
  - number words, ordinals, percentages and the accusation/absolute words (the deny-list) rejected;
  - every insight and verdict carries `synthetic`, `evidence` (`signed-receipts` | `simulator-counter` | `mixed`) and provenance (`chain_head`, `receipts`, `stale`);
  - the `/api/history` top-level `synthetic` is computed.
- Pending: the Principal Auditor's re-verification (G3a r2) before the merge.

## G3a decisions (Dec 5, ~22:15): Deputy ENDORSE WITH CONDITIONS + Auditor round 2 PASS WITH ACTIONS
- **MERGE T-AI-1** (`8cb4ebd`) to main: approved (the merge branch `tt/ai-merge` is being prepared by the specialist).
- **Before any LLM (mock or real) connects in T-AI-2:**
  - R2-01, R2-02, R2-03;
  - **ACCEPT the Deputy's allow-list:** the referee's word check becomes an **allow-list**:
    - ASCII only;
    - lowercase words from a compiled vocabulary (~500 words);
    - placeholders and citations;
    - single-letter tokens rejected except "a";
    - unknown words fail closed.
  - This replaces the deny-list chase and closes the R2-01/R2-04 bypass classes structurally.
- **Before recording the video:** R2-06 (F1 scoped to the current demo session).
- **Approved wording for the README, video and Devpost:** "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown." **Never** "QNX verifies the AI's claims".
- **T-AI-2 design note:** the Mac explainer sets `Origin` to pass the POST gate. That's acceptable because the QNX referee is the real authority; state it in the T-AI-2 README.

## G3a round 3 and C5 decisions (Dec 6, ~00:15)
- **C5-lite MERGED** (`79683ef`): Auditor PASS WITH ACTIONS (`docs/audits/AUDIT-C5.md`). C5-01/02/03 fixed in `tt/r3` before the feature freeze.
- **tt/r2b @ 19bbb74 MERGED** (`cf69c9d`): Auditor G3a r3 PASS WITH ACTIONS. The merged tree (C5 + allow-list) builds with 0 diagnostics. Target evidence on the merged code comes from the `tt/r3` run (main + fixes).
- **ACCEPT R3-01 and R3-02 as blocking for any LLM (mock or real) connecting to `POST /api/insights`.**
  - Quantifier words go from the vocabulary.
  - "a/an/per" are rejected after a value.
  - Fixed punctuation set.
  - Honesty words (real, synthetic, simulated, demo, live, actually) are removed, so wording can never contradict the `synthetic` field.
- **ACCEPT R3-03** (no gendered pronouns; drop accusatory framings) and **R3-06** (`run_ai` reads expected counts from `/api/facts`).
- **R3-05 is binding on Web:** insight and reason text render as text only, never as HTML.
- The Captain's rejection of Kilo G3a-r3 F1 was confirmed by the Auditor.
- **Owner of R3 + C5 actions:** `tt-ai-explainer-kilo` (branch `tt/r3`), while the Principal Specialist is out of usage. The Auditor reviews.

## D8 (Dec 6, ~01:40): in-car confirm framing (Operator APPROVED Option A)
- **Trigger:** the Operator asked why the "Driver view" says "requested" when the driver taps.
- **Deputy assessment:** `docs/architecture/DEPUTY-CONFIRM-UX.md`.
- **Rule (unchanged):** anything arriving over the network can only *ask* to re-enable tracking; only an in-car control (uid 205, the QNX console in the demo) can grant it. Only the two loosenings are held (back towards Sharing, and `obd_unblock`). Tightening and blocking are instant; navigation is never gated.
- **Web changes (about 1 h):**
  - toggle "Driver | QNX X-ray" → "Screen | QNX X-ray", with the footer note "the driver's display or phone (simulated in a browser)";
  - pending sub-line: "Turning tracking back on needs the in-car button, so it can't be done through the car's app or web service.";
  - pending body: "Press the in-car confirm button…", with the small line "Demo: the QNX console stands in for the in-car button."
- **Video:** a 6–8 s split screen: tap → requested → `ttctl confirm` → flips.
- **Never claim:**
  - a trusted path through `tt_httpd`;
  - "physical button", "only the driver" or "protects against coercion";
  - different treatment for `obd_unblock`;
  - a countdown or nag on the pending UI.
- **B-lite (native `tt_hmi`):** not scheduled.

## D9 (Dec 6, ~02:00): native in-car button `tt_button` (Operator APPROVED)
- Approved the Deputy's B-lite: a native QNX program (uid 205) on the console that asks "Turn tracking back on? [y/N]" and confirms through the same `/dev/location-confirm` path as `ttctl confirm`.
- It changes nothing about the trust model: the Screen still only requests. Its purpose is to make the demo's in-car step clear and honest.
- Task card `telltale/tasks/T-CORE-5.md`. Owner: Principal QNX Specialist, after G2. Must land before the feature freeze (Dec 11).

## D10 (Dec 6, ~02:15): Gemini as the explainer's LLM provider (Operator APPROVED)
- **Inputs:** Deputy (architecture: claim unchanged) and Principal Auditor (compliance: OK WITH CONDITIONS).
- **Build:** a provider switch `EXPLAINER_PROVIDER=gemini|claude`, with Gemini as the default. Gemini REST via Node's built-in `fetch`, no new dependencies. The Claude path is kept.
- **Conditions (binding):**
  - the key goes only in a request header, never in the URL, never logged, never committed (grep proof as I2, for `GEMINI_API_KEY` too);
  - the explainer may fetch only `/api/facts` (an allowlist in code; never `/api/history` or `/api/state`);
  - ASCII-normalise output before posting; low temperature; grammar plus one accepted example in the prompt; JSON output;
  - 429 or a network error → idle (the rules fallback covers it); call only when facts change; cache per snapshot;
  - never retry by forcing a label; at most one retry with the referee's reasons fed back.
- **Disclosure:** README + Devpost name "Google Gemini API" in plain text only, plus the note "only counts are sent; free-tier prompts may be used by the provider". No logos or AI Studio page in the UI or video; the UI keeps "Explained by AI". Update COMPLIANCE.md B5 + the scorecard, and every "Claude" mention in T-AI-2 docs, to the provider actually used.
- **Operator:** creates the AI Studio key on a project **without billing**, reads Google's Gemini API terms once, and loads the key via the clipboard command (never in chat).
- **Unchanged:** the claim "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."

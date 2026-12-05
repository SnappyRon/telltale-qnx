# ADR-0015: AI detective architecture (PROPOSED by the Deputy, before build)

- **Status:** Proposed. For Captain decision before AI work starts (G3).
- **Context:**
  - Planned design: QNX detectors emit facts with ledger receipt seqs; the Claude API explains them; a checker verifies every number; a rules fallback; the key arrives from an env var.
  - The judging criterion is "Innovation & AI Creativity: a creative, non-obvious use of QNX".
- **Problems with the plan as stated** (see D0-ASSESSMENT §B):
  1. The facts have no grounded source (ADR-0014; BLE detection inside the sim, ADR-0012).
  2. No return path for the AI's output to the QNX-served dashboard is defined. A browser call to the Mac service breaks same-origin (W4/U5). A new write endpoint on `tt_httpd` is a new attack surface.
  3. "Check every number in free text" is fragile: units, rounding, words-as-numbers ("forty-seven").
  4. **A privacy product would send the driver's location history to a cloud LLM.** It becomes the very disclosure the X-ray exists to expose.
- **Decision proposed:**
  1. **Detectors in C on QNX** (`tt_detect`, uid 285, OTHER).
     - Inputs: `/dev/location-ledger`, `/dev/ble` raw sightings, `/dev/obd`, and trips from `locd`.
     - Output: `/dev/telltale/facts` (resmgr, NDJSON), as typed facts, e.g.
       `{id:"F3", kind:"parked_access", client:"cloud", count:47, nights:4, window:"00:20-03:10", receipts:[112,113,…]}`.
  2. **Data minimization by construction.** Facts carry counts, time buckets and labels only. **No coordinates.** The X-ray shows "AI explainer" as a flow with precision `none`.
  3. **Slot-filling, not free text.**
     - The LLM receives the facts and returns JSON `{fact_id, text}`. Numbers appear only as placeholders such as `{F3.count}`.
     - The renderer substitutes values from QNX facts.
     - Any literal digit in the LLM text means rejection.
     - Hallucinated numbers are then impossible by construction, and the checker shrinks to a schema check plus a fact-id check.
  4. **QNX referees the AI.** The Mac service `POST`s the candidate explanation to `tt_httpd` `/api/insights` (bearer token printed on the QNX console at boot). `tt_detect` validates it (fact ids exist, no digits, length bounds, an allow-list of safety-plan phrases) and either publishes or refuses it, with a refusal event. The guardian treats the AI like any other untrusted client. **This is the non-obvious QNX use the criterion asks for.**
  5. **The rules fallback is the default path** and produces the same JSON. The UI labels each insight "AI-worded" or "rule-worded". The demo must not depend on the network.
- **Alternatives:**
  - The LLM reads `/api/*` and writes free text (the current plan): weakest grounding.
  - A local LLM on QNX (the Praxis pattern): no Python and no llama.cpp port on the image, so too risky in 8 days.
- **Consequences:**
  - Core about 1.5 days (detector + facts resmgr + insight validator).
  - AI about 1 day (prompt, schema, client, fallback).
  - Web about 0.5 day.

## G1 update (Dec 5 evening)
- **Status: Accepted** (`CAPTAIN-DECISIONS-D0.md`). Implementation in progress (T-AI-1, WIP `94cfd3c`/`bfc42c7`): `tt_detect` uid 290, `/dev/detect*`, slot-filling referee in C, rules fallback inside `tt_detect`.
- **Deputy findings on the WIP:** D-AI-01..06 in `G1-DEPUTY-VERDICT.md` §B.
  - The tracked app writes the history (MAJOR).
  - Only F1 is grounded (MAJOR).
  - The `source=rules` label can be forged (MAJOR).
  - The receipts-vs-"times" wording.
  - Wider HMAC key custody.
  - No claim or tone check.

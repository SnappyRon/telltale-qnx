# T-AI-2: the explainer service (an LLM explains QNX facts; QNX referees). Provider: Gemini by default (D10), Claude optional

**Owner:** `tt-contract-impl-kilo` (Kilo, Nemotron Ultra). **Branch:** new `tt/ai` from `tt/httpd` (it contains T-AI-1). **Code:** `telltale/ai/` (TypeScript, Node; no new dependencies unless MIT/BSD/Apache).
**Reviewer:** a different model (Agy/Gemini or Kilo VL), then gate G3.
**Depends on:** T-AI-1 (APPROVED, `tt/review` `bfea564`) and D7 (`docs/architecture/CAPTAIN-DECISIONS-D0.md`).

## What it does
1. Polls `GET /api/facts` from the QNX server (default `http://localhost:9091`; configurable).
2. For new facts, builds a prompt containing **only the facts** (counts, ids, evidence, receipt ranges; never coordinates; the QNX side guarantees this, but the service must also refuse to send any string that looks like a coordinate).
3. Calls the **Claude API** (model: use the latest Claude model ID from the official docs; key from env `ANTHROPIC_API_KEY`, **never logged, printed or committed**). The model must answer in the **template language** that T-AI-1's referee accepts: refer to numbers by fact placeholders, with no free digits. Read the exact template grammar in `tt/httpd:telltale/qnx/HANDOFF.md` (D7) and the referee code.
4. Posts the template to `POST /api/insights` (with Origin, `Content-Type: application/json`, `X-Telltale-Driver: 1`). It shows accepted insights; on `422` it logs the referee's reasons and **never retries by forcing a different label**.
5. **No key, or no network:** do nothing. QNX's rule-based insights already cover this case; log "AI explainer idle (no key)".
6. **Mock LLM mode** (`AI_MOCK=1`) for tests, which returns:
   - a valid template;
   - a template with a wrong number;
   - one with an unknown fact id;
   - one with coordinates.

   The test proves QNX accepts the first and rejects the other three.

## Acceptance criteria
- [ ] I1: with `AI_MOCK=1` against live QNX (target B, safe lock + guard), 1 accepted and 3 rejected, with the referee reasons logged; the output is in `telltale/ai/RESULTS.md`
- [ ] I2: the key is never written anywhere (grep proof); the service refuses to start a real call without `ANTHROPIC_API_KEY`; the README section explains setup
- [ ] I3: the prompt contains facts only; there is a unit test that fails if any coordinate-like string would be sent
- [ ] I4: a real Claude run is **deferred until the Operator provides the key**. Then it gets one recorded run with real output (the Captain runs it)
- [ ] I5: TypeScript strict and the build passes; no new heavy dependencies; MIT-compatible licences listed in `THIRD_PARTY_NOTICES.md`

# T-AI-2 · QNX-refereed AI explainer

**Owner** tt-backup-codex-2. **Branch** `tt/ai`. **Code** TypeScript in `telltale/ai/`.

Depends on T-AI-1, D7 and the D10 decision in [CAPTAIN-DECISIONS-D0.md](../../docs/architecture/CAPTAIN-DECISIONS-D0.md). Live testing waits for R3 and the Captain's approval.

1. Poll only `GET /api/facts` (default QNX origin `http://localhost:9091`). Validate the fact IDs and typed fields before projecting counts and fixed placeholder labels. Free text, coordinates, device identifiers and actual receipt IDs stay out of the provider prompt.
2. Call the Google Gemini API by default using built-in fetch. Keep the optional `EXPLAINER_PROVIDER=claude` path. Send the Gemini key only in the `x-goog-api-key` header. All requests refuse redirects. Load the Gemini key from `GEMINI_API_KEY` or fall back to `~/.config/telltale/gemini.env` (override with `GEMINI_ENV_FILE`).
3. Ask for low-temperature JSON containing a template. Include the grammar and one accepted example. Normalize supported punctuation and spaces to ASCII before validating and posting.
4. Send `POST /api/insights` with the matching Origin, JSON content type and driver header. Log only classified referee reasons and allow one retry with those reasons after a valid 422. End an attempt on provider failure. Leave the rules fallback in place on rate limits or network failure.
5. Cache validated fact snapshots. Require a changed snapshot before another generation.
6. `AI_MOCK=1` is offline and credential-free. It checks a valid template, a wrong number, an unknown fact ID and coordinates. Use the separate `--referee-fixtures` mode for the same cases against live QNX when authorized.

## Acceptance

- [ ] **I1** On target B, after R3 and with the target guard and lock, run the four fixtures and record one QNX acceptance and three QNX rejections with reasons in `telltale/ai/RESULTS.md`. Offline evidence belongs in `D10_RESULTS.md`.
- [x] **I2** Credentials stay out of URLs, logs, exceptions and Git. Unit tests use an injected fake key. Startup is idle without the selected provider's key. Setup is in the explainer README.
- [x] **I3** Outbound prompt tests exercise untrusted fact strings and coordinate-like input.
- [ ] **I4** The Captain performs one recorded real provider call using `npm start -- --once` after clearing the gate.
- [x] **I5** Strict TypeScript and unit tests pass. The explainer uses built-in fetch and the documented development dependencies.

Use the plain-text Google Gemini API disclosure from [COMPLIANCE.md](../../docs/compliance/COMPLIANCE.md) in Devpost. The dashboard uses “Explained by AI.”

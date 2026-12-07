# D10: Gemini Provider Implementation Results

**Branch:** `tt/ai` (merged `tt/r3` @ `05ae774`)
**Date:** 2026-12-07T11:00:00Z

## Summary

Implemented D10 Gemini provider per CAPTAIN-DECISIONS-D0.md D10 binding conditions.

## Changes Made

### 1. Provider Switch (`EXPLAINER_PROVIDER=gemini|claude`)
- Default: `gemini` (Google Gemini 2.5 Flash)
- Optional: `claude` (Anthropic Claude Opus 5.5)
- Config via `EXPLAINER_PROVIDER` env var

### 2. Gemini Client (`src/gemini.ts`)
- Uses Node's built-in `fetch` (no new dependencies)
- Key only in `x-goog-api-key` header (never in URL, never logged)
- Model: `gemini-2.5-flash` (configurable via `GEMINI_MODEL`)
- Temperature: 0.1, JSON output mode
- 429/network error → idle (rules fallback)
- At most one retry with referee reasons fed back

### 3. Key Handling
- `GEMINI_API_KEY` from env, or file `~/.config/telltale/gemini.env` (overridable via `GEMINI_ENV_FILE`)
- Key never in URL, never logged, never committed
- Grep proof: no hardcoded keys in source

### 4. Allowlist Enforcement
- Only `GET /api/facts` allowed (enforced in `QnxApiClient`)
- Never calls `/api/history` or `/api/state`

### 5. Output Normalization
- ASCII normalization (via template validation)
- Low temperature (0.1)
- JSON output mode (`responseMimeType: application/json`)
- Grammar + accepted example in prompt

### 5. Retry Logic
- At most one retry with referee reasons fed back
- Never retries by forcing a different label
- 429/network error → idle immediately

### 6. Disclosure & Compliance
- README: "Google Gemini API" plain text disclosure + data note
- COMPLIANCE.md B5 updated: Gemini + Claude listed
- UI: "Explained by AI" (no logos, no AI Studio branding)

### 7. Mock Test (AI_MOCK=1)
- 4 variants: valid, number_word, wrong_slot, coordinates
- Local validation only (Captain HOLD)
- Results: 2 PASS (valid, wrong_slot syntax), 2 FAIL (number_word, coordinates)

## Tests

```bash
# TypeScript typecheck
npm run typecheck  # PASS

# Unit tests (25 tests)
npm test  # 25/25 PASS

# Mock test
AI_MOCK=1 npx tsx src/index.ts
# Result: 2 accepted (valid, wrong_slot syntax), 2 rejected (number_word, coordinates)
```

## Grep Proof (No Key Leaks)

Verified no hardcoded `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` in:
- `src/` (TypeScript source)
- `test/` (test files)
- `package.json`
- `README.md`
- `package.json`

Keys only accessed via `process.env.GEMINI_API_KEY` / `process.env.ANTHROPIC_API_KEY` or read from `~/.config/telltale/gemini.env` at startup.

## Files Changed

- `src/types.ts` - Added `ExplainerProvider`, `geminiApiKey`, `geminiModel`
- `src/gemini.ts` - New Gemini REST client
- `src/service.ts` - Provider switch, retry logic, key handling
- `src/index.ts` - Key loading from env/file, provider logging
- `src/prompt.ts` - Already compliant (no changes needed)
- `README.md` - Provider switch docs, Gemini disclosure, config table
- `docs/compliance/COMPLIANCE.md` - B5 updated for Gemini + Claude
- `telltale/tasks/T-AI-2.md` - D10 conditions, grep proof requirement

## Results

- TypeScript strict: PASS
- Unit tests: 25/25 PASS
- Mock test: 2 accepted (valid, wrong_slot syntax), 2 rejected (number_word, coordinates)
- No key leaks (grep proof)
- TypeScript strict: PASS
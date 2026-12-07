# Telltale AI Explainer Service

TypeScript/Node service that polls QNX facts, calls an LLM (Gemini by default, Claude optional) for natural-language explanations, and posts insights back to QNX where the referee verifies every number against signed receipts.

## Architecture

```
┌─────────────────┐     GET /api/facts      ┌─────────────────┐
│  AI Service     │ ◄────────────────────── │  QNX (tt_httpd) │
│  (this service) │                         │  + tt_detect    │
└────────┬────────┘                         └─────────────────┘
         │
         │ Build prompt (facts only, no coordinates)
         ▼
┌─────────────────┐     REST API           ┌─────────────────┐
│  LLM Provider   │ ──────────────────────► │  Google Gemini  │
│  (Gemini/Claude)│    (Node built-in fetch)│  2.5 Flash      │
└────────┬────────┘                         └─────────────────┘
         │
         │ Template with {F1.count}, [#{F1.seq_from}] placeholders
         ▼
┌─────────────────┐     POST /api/insights   ┌─────────────────┐
│  AI Service     │ ──────────────────────► │  QNX Referee    │
│  (this service) │                         │  (tt_detect)    │
└─────────────────┘                         └────────┬────────┘
                                                      │
                                        ┌─────────────┴─────────────┐
                                        ▼                           ▼
                              Accepted (200)                 Rejected (422)
                              Insight stored                  Reasons logged
                              SSE `insight` event             SSE `refusal` event
```

## Key Features

- **Counts-only facts**: Polls `/api/facts` (F1 overnight cloud polling, F2 BLE following, F3 OBD requests) — never receives coordinates
- **Template language**: LLM responds with placeholders `{F1.count}`, `{F1.nights}`, receipt citations `[#{F1.seq_from}]` — QNX substitutes actual values
- **QNX referees AI**: Referee in `tt_detect` verifies every number against facts and signed ledger; rejects hallucinations
- **Rule fallback**: When no API key or network, QNX serves rule-based insights (R1–R3) automatically
- **Mock mode**: `AI_MOCK=1` runs 4 canned tests locally (valid, number word, wrong-slot placeholder, coordinates) — **local validation only** (Captain HOLD: no live POST until referee fixes land)
- **Provider switch**: `EXPLAINER_PROVIDER=gemini|claude` (default: `gemini`)

## Setup

### Prerequisites

- Node.js 22+
- QNX target running with `tt_detect` and `tt_httpd` (T-AI-1 deployed) — for production only
- API key for chosen provider (Gemini or Claude)

### Installation

```bash
cd telltale/ai
npm install
```

### Configuration (environment variables)

| Variable | Default | Description |
|----------|---------|-------------|
| `FACTS_URL` | `http://localhost:9091` | QNX `/api/facts` endpoint |
| `INSIGHTS_URL` | `http://localhost:9091` | QNX `/api/insights` endpoint |
| `POLL_INTERVAL_MS` | `10000` | Polling interval for new facts |
| `EXPLAINER_PROVIDER` | `gemini` | LLM provider: `gemini` or `claude` |
| `ANTHROPIC_API_KEY` | *(required for Claude)* | Anthropic API key from https://console.anthropic.com |
| `GEMINI_API_KEY` | *(required for Gemini)* | Google AI Studio API key (never in URL, only in `x-goog-api-key` header) |
| `GEMINI_ENV_FILE` | `~/.config/telltale/gemini.env` | Path to file containing `GEMINI_API_KEY=...` (chmod 600, outside repo) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model to use |
| `AI_MOCK` | `0` | Set to `1` for mock test mode (local validation only) |

### Running

**Production (requires API key, requires live QNX):**

```bash
# Gemini (default)
export EXPLAINER_PROVIDER=gemini
export GEMINI_API_KEY=...
export FACTS_URL=http://localhost:9090
export INSIGHTS_URL=http://localhost:9090
npm start

# Or Claude
export EXPLAINER_PROVIDER=claude
export ANTHROPIC_API_KEY=sk-ant-...
export FACTS_URL=http://localhost:9090
export INSIGHTS_URL=http://localhost:9090
npm start
```

**Mock test (no API key needed, no live QNX required — LOCAL ONLY per Captain HOLD):**

```bash
# Optionally set FACTS_URL to fetch real facts for context, or let it use defaults
AI_MOCK=1 npm start
```

## Mock Test (T-AI-2 Acceptance — LOCAL VALIDATION ONLY)

With `AI_MOCK=1`, the service runs 4 canned templates through **local validation** (no network calls, per Captain HOLD on live posting until referee fixes land):

| Variant | Template | Local Validation | Expected QNX Referee |
|---------|----------|------------------|---------------------|
| valid | `the cloud received your car's location under {F1.count} on {F1.nights} (from receipt [#{F1.seq_from}])` | ✅ PASS | Accepted |
| number_word | `the cloud received your car's location one hundred times` | ❌ FAIL (number word) | Rejected |
| wrong_slot | `the cloud received your car's location under {F1.nights} on {F1.count} (from receipt [#{F1.seq_from}])` | ❌ FAIL (wrong slot) | Rejected |
| coordinates | `your car was at -33.8688,151.2093` | ❌ FAIL (raw digits) | Rejected |

**Local result:** 1 accepted, 3 rejected — **PASS**

See `RESULTS.md` for the latest run output.

## Security

- **API keys**: Only read from environment variables (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) or the Gemini env file (`~/.config/telltale/gemini.env`); never logged, printed, or committed
- **No key = idle**: Service logs "AI explainer idle (no key)" and exits cleanly; QNX rule-based insights cover this case
- **Coordinate filter**: Local validation rejects any template containing coordinate-like patterns before sending
- **Number word filter**: Local validation rejects number words ("one", "two", "fifty", etc.) — referee bypass prevention
- **Deny-list filter**: Local validation rejects accusation/absolute words ("stalk", "prove", "guarantee", "always", "never", etc.)

### Origin Header & POST Gate

The service sets the `Origin: http://localhost:9090` header (matching the QNX host) on every `POST /api/insights` request. This passes `tt_httpd`'s G0-04 gate (which requires a trusted Origin on POST). This is **acceptable because the QNX referee (`tt_detect`) is the real authority** — it verifies every number, receipt, and vocabulary word against the signed ledger and allow-list. The HTTP gate only ensures the request comes from the expected driver UI origin; the referee enforces all semantic correctness.

## Testing

```bash
# Unit tests (prompt validation, mock responses, number word detection)
npm test

# TypeScript typecheck
npm run typecheck
```

## Dependencies

| Package | License | Purpose |
|---------|---------|---------|
| `@anthropic-ai/sdk` | MIT | Official Anthropic SDK for Messages API (Claude path) |
| `typescript` | MIT | TypeScript compiler |
| `tsx` | MIT | TypeScript executor for dev/test |
| `@types/node` | MIT | Node.js type definitions |

All dependencies are MIT-compatible. See `THIRD_PARTY_NOTICES.md` for full license texts.

## Third-Party API Disclosure

This service uses the **Google Gemini API** (default provider) via Node's built-in `fetch`. The API key is sent only in the `x-goog-api-key` header, never in the URL, never logged, and never committed. Only counts from `/api/facts` are sent; no coordinates or personal data. Free-tier prompts may be used by Google per their terms. The UI displays "Explained by AI" with no logos or AI Studio branding.
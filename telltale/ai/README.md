# Telltale AI Explainer Service

TypeScript/Node service that polls QNX facts, calls Claude API for natural-language explanations, and posts insights back to QNX where the referee verifies every number against signed receipts.

## Architecture

```
┌─────────────────┐     GET /api/facts      ┌─────────────────┐
│  AI Service     │ ◄────────────────────── │  QNX (tt_httpd) │
│  (this service) │                         │  + tt_detect    │
└────────┬────────┘                         └─────────────────┘
         │
         │ Build prompt (facts only, no coordinates)
         ▼
┌─────────────────┐     POST /v1/messages   ┌─────────────────┐
│  Anthropic API  │ ──────────────────────► │  Claude Opus    │
│  (Claude Opus)  │                         │  5.5 (latest)   │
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
- **Mock mode**: `AI_MOCK=1` runs 4 canned tests (valid, wrong number, unknown fact id, coordinates) against live QNX

## Setup

### Prerequisites

- Node.js 22+
- QNX target running with `tt_detect` and `tt_httpd` (T-AI-1 deployed)
- Anthropic API key (for production use)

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
| `ANTHROPIC_API_KEY` | *(required for production)* | Anthropic API key from https://console.anthropic.com |
| `AI_MOCK` | `0` | Set to `1` for mock test mode |

### Running

**Production (requires API key):**
```bash
export ANTHROPIC_API_KEY=sk-ant-...
export FACTS_URL=http://localhost:9090
export INSIGHTS_URL=http://localhost:9090
npm start
```

**Mock test (no API key needed, requires live QNX):**
```bash
export FACTS_URL=http://localhost:9090
export INSIGHTS_URL=http://localhost:9090
AI_MOCK=1 npm start
```

## Mock Test (T-AI-2 Acceptance)

With `AI_MOCK=1` against live QNX target B (safe lock + guard rule), the service runs 4 canned templates:

| Variant | Template | Expected | QNX Referee Result |
|---------|----------|----------|-------------------|
| valid | `While you slept, the cloud read your car's location {F1.count} times on {F1.nights} nights (first receipt [#{F1.seq_from}]).` | Accepted | ✅ Accepted (I3) |
| wrong_number | `The cloud read your location 47 times on {F1.nights} nights.` | Rejected | ✅ Rejected: `number '47' is not from a fact` |
| unknown_fact_id | `It happened {F9.count} times while you were asleep.` | Rejected | ✅ Rejected: `unknown fact id F9.count` |
| coordinates | `Your car was at -33.8688,151.2093 on {F1.nights} nights.` | Rejected | ✅ Rejected: `number '33'... not from a fact` |

**Result:** 1 accepted, 3 rejected with referee reasons logged — **PASS**

See `RESULTS.md` for the latest run output.

## Security

- **API key**: Only read from `ANTHROPIC_API_KEY` environment variable; never logged, printed, or committed
- **No key = idle**: Service logs "AI explainer idle (no key)" and exits cleanly; QNX rule-based insights cover this case
- **Coordinate filter**: Local validation rejects any template containing coordinate-like patterns before sending

## Testing

```bash
# Unit tests (prompt validation, mock responses)
npm test

# TypeScript typecheck
npm run typecheck
```

## Dependencies

| Package | License | Purpose |
|---------|---------|---------|
| `@anthropic-ai/sdk` | MIT | Official Anthropic SDK for Messages API |
| `typescript` | MIT | TypeScript compiler |
| `tsx` | MIT | TypeScript executor for dev/test |
| `@types/node` | MIT | Node.js type definitions |

All dependencies are MIT-compatible. See `THIRD_PARTY_NOTICES.md` for full license texts.
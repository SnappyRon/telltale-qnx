# Telltale AI explainer

This optional Mac-side service polls QNX for facts and sends typed counts to an LLM. It submits a placeholder template back to QNX, where the referee substitutes numbers and checks vocabulary. The dashboard reads accepted insights from QNX. QNX supplies rule-based explanations when the provider is unavailable.

## Setup

You need Node.js 24. In `telltale/ai`, run `npm ci` and then `npm run build`. The default provider is the Google Gemini API; the optional Claude provider uses Anthropic's Messages API. A provider key is needed only for a real run, not for the tests or the offline mock.

| Setting | Default | Purpose |
|---|---|---|
| `FACTS_URL` | `http://localhost:9091` | QNX origin for `GET /api/facts`. |
| `INSIGHTS_URL` | Same as `FACTS_URL` | QNX origin for `POST /api/insights`. |
| `POLL_INTERVAL_MS` | `10000` | Time between polls in milliseconds. |
| `EXPLAINER_PROVIDER` | `gemini` | Select `gemini` or `claude`. |
| `GEMINI_API_KEY` | Read from the key file if unset | Your Gemini API key. |
| `GEMINI_ENV_FILE` | `~/.config/telltale/gemini.env` | Optional override for the dotenv file containing the `GEMINI_API_KEY` assignment. Keep the file outside Git and readable only by its owner. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model identifier. |
| `ANTHROPIC_API_KEY` | Unset | Credential for the optional provider. |
| `AI_MOCK` | `0` | Set to `1` for the offline fixture run. |

To run against a QNX target, keep the key outside the repo (in the environment or the key file above) and point both origins at the target's forwarded loopback address, for example `http://localhost:9091` when the dashboard is forwarded to port 9091. Then:

- `npm start -- --once` polls once, makes at most one provider request, and exits;
- `npm start` keeps polling.

`tt_httpd` accepts only requests whose `Host` is `localhost:<port>` or `127.0.0.1:<port>` from its allowlist. `telltale/qnx/deploy.sh` writes the forwarded host and port to `/data/telltale/http_hosts`, which the server reads at startup. For POST, the client sends `Origin: http://<allowlisted-host>:<port>`, `Content-Type: application/json` and `X-Telltale-Driver: 1`. The client uses only the two fixed routes and refuses redirects.

Missing keys, rate limits and transport failures leave the rules fallback available. The service records attempted snapshots in a cache of the 256 most recently observed distinct snapshots. Only a QNX HTTP 422 with recognized feedback can trigger a second generation. The service translates known reasons to fixed instructions before logging or sending feedback.

## Verification

Without QNX or a key:

```bash
npm run typecheck
npm test
AI_MOCK=1 npm start
```

Mock mode skips credential loading and makes no HTTP requests. It checks four canned templates locally and should end with `Offline validation: 1 accepted / 3 rejected` (wrong number, unknown fact ID and coordinates are rejected). [RESULTS-D10r3.md](RESULTS-D10r3.md) is an earlier review of these host checks.

Against a running QNX target whose detector reports fact F1 (`GET /api/facts`), `npm start -- --referee-fixtures` with `FACTS_URL` and `INSIGHTS_URL` set as above sends the same four templates to the QNX referee instead of checking them locally. It calls only QNX, makes no provider request, and exits successfully only when the valid template is accepted and the three invalid ones are rejected. QNX referee verdicts on the shell fixtures of `telltale/qnx/test/run_ai.sh`, from the target C freeze run, are in the [public evidence](../../docs/evidence/PUBLIC-EVIDENCE.md#referee-acceptance-and-rejection). In a separate live check on target C, `gemini-3.5-flash-lite` returned HTTP 200 and the QNX referee accepted the insight ([evidence](../../docs/evidence/PUBLIC-EVIDENCE.md#live-gemini-call-and-qnx-readback)).

## Third-party API disclosure

Telltale's optional AI explainer uses the Google Gemini API. Only counts with fixed fact and placeholder labels are sent. Free-tier prompts may be used by the provider. QNX supplies every number, and the AI's wording must pass a fixed vocabulary check on QNX before it is shown. The dashboard labels the feature “Explained by AI.”

The Gemini key goes in the `x-goog-api-key` header. Both provider clients discard remote error content and use fixed errors and logs. The provider payload excludes coordinates, timestamps, tag names, device names, UIDs and actual receipt IDs. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for tool dependency licenses.

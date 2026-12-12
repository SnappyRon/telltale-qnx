# Telltale AI explainer

This optional Mac-side service polls QNX for facts and sends typed counts to an LLM. It submits a placeholder template back to QNX, where the referee substitutes numbers and checks vocabulary. The dashboard reads accepted insights from QNX. QNX supplies rule-based explanations when the provider is unavailable.

## Setup

Use Node.js 22+ and run `npm ci` and `npm run build` in `telltale/ai`. The default provider is the Google Gemini API. The optional Claude provider uses Anthropic's Messages API.

| Setting | Default | Purpose |
|---|---|---|
| `FACTS_URL` | `http://localhost:9091` | QNX origin for `GET /api/facts`. |
| `INSIGHTS_URL` | Same as `FACTS_URL` | QNX origin for `POST /api/insights`. |
| `POLL_INTERVAL_MS` | `10000` | Times between polls in milliseconds. |
| `EXPLAINER_PROVIDER` | `gemini` | Select `gemini` or `claude`. |
| `GEMINI_API_KEY` | Read from the key file if unset | Gemini credential, supplied by the Operator. |
| `GEMINI_ENV_FILE` | `~/.config/telltale/gemini.env` | Optional override for the dotenv file containing the `GEMINI_API_KEY` assignment. Keep the file outside Git and readable only by its owner. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model identifier. |
| `ANTHROPIC_API_KEY` | Unset | Credential for the optional provider. |
| `AI_MOCK` | `0` | Set to `1` for the offline fixture run. |

For the Captain's authorized real run, provision the key outside the repo and run `npm start -- --once` against the approved target. This polls once, makes at most one provider request, and exits. Use `npm start` for continuous polling. Set both origins to the approved loopback HTTP address, for example `http://localhost:9091` when the forwarded port is 9091. Every request needs a `Host` value of `localhost:<port>` or `127.0.0.1:<port>` on `tt_httpd`'s allowlist. Deployment writes the forwarded host and port entries to `/data/telltale/http_hosts`, which the server reads at startup. For POST, the client sends `Origin` as `http://<allowlisted-host>:<port>`, alongside `Content-Type: application/json` and `X-Telltale-Driver: 1`. The client uses only the two fixed routes and refuses redirects.

Missing keys, rate limits and transport failures leave the rules fallback available. The service records attempted snapshots in a cache of the 256 most recently observed distinct snapshots. Only a QNX HTTP 422 with recognized feedback can trigger a second generation. The service translates known reasons to fixed instructions before logging or sending feedback.

## Verification

Run `npm test`, `npm run typecheck` and `AI_MOCK=1 npm start`. Mock mode skips credential loading and all HTTP requests. It checks four canned templates locally and expects one accepted and three rejected (wrong number, unknown fact ID and coordinates). See [RESULTS-D10r3.md](RESULTS-D10r3.md) for the R4-aligned checks.

After R4 merges and the Captain clears the target-B gate, seed a signed F1 fact and run `npm start -- --referee-fixtures` with the approved QNX origins and the target guard and lock in place. This mode calls only QNX, submits the same four fixtures directly to the referee, and exits successfully only when the expected case is accepted and the three invalid cases are rejected. Capture its output and QNX's corresponding verdicts in [RESULTS.md](RESULTS.md) for I1. In a separate live check on target C, the Captain confirmed that `gemini-3.5-flash-lite` returned HTTP 200 and the QNX referee accepted the insight.

## Third-party API disclosure

Telltale's optional AI explainer uses the Google Gemini API. Only counts with fixed fact and placeholder labels are sent. Free-tier prompts may be used by the provider. QNX supplies every number, and the AI's wording must pass a fixed vocabulary check on QNX before it is shown. The dashboard labels the feature “Explained by AI.”

The Gemini key goes in the `x-goog-api-key` header. Both provider clients discard remote error content and use fixed errors and logs. The provider payload excludes coordinates, timestamps, tag names, device names, UIDs and actual receipt IDs. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for tool dependency licenses.

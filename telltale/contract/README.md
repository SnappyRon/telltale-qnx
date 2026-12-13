# Telltale HTTP and SSE contract

These JSON Schemas describe the browser-facing API that `tt_httpd` serves on QNX and that the local mock (`telltale/web/mock/server.ts`) imitates. The prose version of the API is section 4 of [`telltale/ARCHITECTURE.md`](../ARCHITECTURE.md).

## HTTP responses and requests

| Schema | Covers |
| --- | --- |
| `state.schema.json` | `GET /api/state`: mode, data source, flows, guardian, OBD, BLE, proof and pending-request fields |
| `ledger.schema.json` | `GET /api/ledger`: signed receipt entries |
| `ledger-verify.schema.json` | `GET /api/ledger/verify`: chain check result (`ok`, `entries`, `bad_entry`) |
| `history.schema.json` | `GET /api/history`: the synthetic access-history records |
| `facts.schema.json` | `GET /api/facts`: structured facts from the pattern detector |
| `insights.schema.json` | `GET /api/insights`: accepted insights |
| `insight-request.schema.json` | `POST /api/insights` request body |
| `insight-response.schema.json` | `POST /api/insights` response: 200 accepted or 422 rejected |
| `control-request.schema.json` | `POST /api/control` request body (`action`) |
| `control-response.schema.json` | `POST /api/control` response |

## Server-sent events (`GET /api/events`)

| Schema | Event |
| --- | --- |
| `mode.schema.json` | `mode`: the privacy mode changed |
| `mode_request.schema.json` | `mode_request`: a privacy-loosening request was held, committed, expired or cancelled |
| `disclosure.schema.json` | `disclosure`: a client received data at a stated precision (`exact`, `city`, `speed`, `none`) |
| `refusal.schema.json` | `refusal`: a client was refused |
| `crash.schema.json` | `crash`: a crash signal and the SOS latency fields |
| `guardian_restart.schema.json` | `guardian_restart`: the guardian was restarted (new PID, downtime, restored mode) |
| `ledger_verify.schema.json` | `ledger_verify`: a chain check result |
| `obd.schema.json` | `obd`: an OBD-II port query |
| `obd_request.schema.json` | `obd_request`: an OBD unblock held for in-car confirmation |
| `ble.schema.json` | `ble`: a Bluetooth tag sighting |
| `fact.schema.json` | `fact`: a new structured fact |
| `insight.schema.json` | `insight`: a new accepted insight |

## Running the check

From `telltale/web` (Node.js 24):

```bash
npm ci
npm run contract
```

This starts the mock on port 9195, calls every endpoint, samples the event stream, validates each response against these schemas, and prints a pass/fail summary. It exits non-zero on any failure. It does not write any files unless you set `CONTRACT_WRITE=1`, which also saves the summary to `telltale/contract/RESULTS.md`.

`CONTRACT_URL=http://127.0.0.1:<port>` validates a running QNX target instead of the mock (loopback addresses only; read-only unless `CONTRACT_ALLOW_POST=1`).

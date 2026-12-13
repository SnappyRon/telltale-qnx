# Telltale: architecture and interface contract (v1, Dec 4, 2026)

**Owner:** the Captain. Departments build against this contract, so changing it needs Captain approval.

**Tagline:** "The warning light your car never had: see who's tracking your car, cut them off, and get proof it's really off, while your SOS keeps working."

- **Product brief:** `docs/strategy/telltale-brief.md`
- **Proven spike:** `archive/playground/telltale/` (see RESULTS.md) and `archive/playground/actiondir/` (revocation, identity)

## 1. Runtime picture

```
 QNX 8.0 (QEMU aarch64)                                        Mac
 ┌───────────────────────────────────────────────────────────┐
 │ gnss_sim ─► locd  (/dev/location, -ctl, -ledger)           │
 │              ▲  QNX-reported uid per client             │
 │   nav(210) cloud(220) insurer(230) sos(240)   clients      │
 │ obd_gw   (/dev/obd)  ◄── obd_sim devices (dongle, scanner)  │
 │ ble_sim  (/dev/ble)  : BLE sightings per trip              │
 │ tt_super : spawns + restarts everything (fail-closed)      │
 │ tt_httpd (uid 200 = driver UI) :9090 ──HTTP/SSE──────────────► browser dashboard
 └───────────────────────────────────────────────────────────┘    (static files served by tt_httpd)
                                                                   ai/ service (Mac) reads /api/*
```

## 2. Repository layout (all new code under `telltale/`)

| Path | Language | Department |
|---|---|---|
| `telltale/qnx/` | C17, qcc aarch64le | **Core** |
| `telltale/qnx/Makefile` | builds into `telltale/qnx/build/` (ignored) | Core |
| `telltale/qnx/deploy.sh` | copies `build/*` and `../web/dist/` to `/data/telltale` on QNX | Core |
| `telltale/web/` | TypeScript + Vite, vanilla TS or Preact, no UI framework bloat | **Web** |
| `telltale/web/mock/` | Node mock server implementing §4 exactly (for UI development without QNX) | Web |
| `telltale/ai/` | TypeScript (Node) | **AI** (starts later) |

Rules that apply everywhere:
- No QNX binaries, images or secrets committed.
- No brand logos or car brand marks.
- MIT license.
- Comments explain *why*.

## 3. QNX processes (Core department)

| Process | Uid | Priority | Responsibility |
|---|---|---|---|
| `tt_super` | root | FIFO 30 | Spawns all processes and restarts them on death (reuse `archive/legacy-cockpit/src/supervisor.c` ideas). After restarting `locd`, the policy is **fail-closed**: `locd` reloads the persisted mode from `/data/telltale/state` before serving anyone, and SOS works immediately |
| `locd` | root (drops abilities after attach) | FIFO 25 | Location guardian (from the spike). Per-uid precision policy, generation revocation, signed hash-chained ledger persisted to `/data/telltale/ledger.log`. **Crash release arrives as a pulse** from `crashd` on a FIFO-40 channel; measure the pulse-to-SOS-release latency with `ClockCycles()` |
| `gnss_sim` | 250 | FIFO 20 | Replays a fixed route (Sydney loop) at 1 Hz into `locd` through MsgSend. Trips: ignition on/off markers in the route data |
| `nav`, `cloud`, `insurer`, `sos` | 210, 220, 230, 240 | nav/cloud/insurer OTHER; sos FIFO 35 | Poll `/dev/location` at 1 Hz. `cloud` has a `--noncompliant` mode that keeps retrying after being cut off. `sos` acts on release |
| `crashd` | 260 | FIFO 40 | Simulated airbag/crash sensor: on command it sends a pulse to `locd` |
| `obd_gw` | root → drops | FIFO 22 | `/dev/obd` resource manager. Clients ask for PIDs (`speed`, `gps`, `vin`). Known devices: `scanner` (uid 270, mechanic tool). Unknown requester (uid 271, the `dongle`) is **logged and flagged**, and blocked only after the driver confirms (`/api/control obd_block`) |
| `obd_sim` | 270/271 | OTHER | Simulated devices: the mechanic scanner (occasional) and the tracker dongle (gps every 10 s) |
| `ble_sim` | 280 | OTHER | `/dev/ble`: synthetic BLE sightings per trip. Driver phone and driver key fob (known), plus an unknown tag that appears on most trips with rotating addresses but a stable payload signature |
| `tt_httpd` | 200 (driver) | OTHER | Minimal HTTP/1.1 + SSE server on :9090. Serves `/data/telltale/web/` static files and the §4 API. It is the only bridge to the browser |

All identity decisions use kernel-supplied credentials (`iofunc_client_info_ext` / `ConnectClientInfo`), never client-supplied names.

## 4. HTTP API contract (tt_httpd :9090). JSON, UTF-8.

`GET /api/state`
```json
{ "mode": "sharing|discreet|unfollow", "sos_released": false, "uptime_s": 123,
  "position": {"lat": -33.8688, "lon": 151.2093, "kmh": 52, "trip": 7},
  "flows": [ {"client":"navigation|cloud|insurer|sos","precision":"exact|city|speed|none","served":12,"refused":0,"leaves_car":true} ],
  "guardian": {"pid": 123, "restarts": 0, "last_restart_ms": null},
  "obd": [ {"device":"scanner|unknown-dongle","uid":271,"requests":42,"last_pid":"gps","status":"known|flagged|blocked"} ],
  "ble": [ {"tag":"unknown-1","trips_seen":9,"days":4,"known":false,"status":"flagged"} ] }
```

`GET /api/events` (Server-Sent Events). Each event is `event: <type>` + `data: <json>`:

| Type | Data |
|---|---|
| `disclosure` | `{seq, client, precision, ts_ms}` |
| `refusal` | `{client, reason: "unfollow|revoked|dormant|unknown-app", ts_ms}` |
| `mode` | `{mode}` |
| `crash` | `{latency_us, ts_ms}` (pulse → SOS release, measured on QNX) |
| `guardian_restart` | `{pid, downtime_ms, mode_restored}` |
| `obd` | `{device, pid, status}` |
| `ble` | `{tag, trips_seen, status}` |
| `ledger_verify` | `{ok, entries, bad_entry}` |

`GET /api/ledger`: `{"entries":[{"seq":0,"ts_ms":1,"client":"cloud","precision":"exact","data":"-33.86,151.21","mac":"hex"}]}`

`GET /api/ledger/verify`: `{"ok":true,"entries":5,"bad_entry":null}`

`POST /api/control` with body `{"action":"<a>"}`, where `<a>` is one of:
- `unfollow_on`, `unfollow_discreet`, `unfollow_off`
- `crash`
- `kill_guardian` (demo: SIGKILL `locd`; `tt_super` restarts it)
- `cloud_noncompliant_on`
- `obd_block`, `obd_unblock`
- `tamper_demo` (edits a COPY of the ledger and verifies it, returning a `ledger_verify` result; never touches the real ledger)
- `reset_demo`

The response is `{"ok":true}` or `{"ok":false,"error":"..."}`.

`GET /api/history?hours=168`: synthetic week of access records for the AI detector: `{"records":[{"ts_ms":..,"client":"cloud","lat":..,"lon":..,"parked":true}]}`

## 5. Quality bar
- `-Wall -Wextra -Werror` clean with qcc.
- Every QNX API call is error-checked.
- No unbounded buffers.
- Every claim in the README maps to a file and function.
- QEMU timings are labelled "emulated, A/B only".

## 6. Honest-scope rules (all departments, including UI text)
- Never say "first ever", "blocks all trackers", or "impossible on Linux".
- BLE/OBD/GNSS are simulated; say so in the UI footer.
- Credit the prior art: OEM privacy modes, Ford US10531341B1, FCA US12696094, DULT/AirGuard.
- No decoy locations.
- No dramatized victims; restrained tone.

# Interface Contract Questions & Chosen Interpretations (`T-WEB-1`)

Per project instructions, `telltale/ARCHITECTURE.md` was not modified. Below are minor edge cases identified while implementing `telltale/web/` and the compatible interpretations adopted so integration with `tt_httpd` on QNX 8.0 works out of the box.

## 1. `POST /api/control` (`tamper_demo`) HTTP response vs SSE `ledger_verify`
- **Context:** §4 states `tamper_demo` *"edits a COPY of the ledger and verifies it, returning a `ledger_verify` result; never touches the real ledger"*, while §4 also states control responses are `{"ok":true}` or `{"ok":false,"error":"..."}`.
- **Chosen interpretation:**
  - The mock server emits an SSE `ledger_verify` event (`{"ok":false,"entries":N,"bad_entry":K}`) **and** returns `{"ok":true,"verify":{"ok":false,"entries":N,"bad_entry":K}}` so HTTP control consumers always see `ok: true` while also receiving the verification result.
  - The web client accepts **all** variants without treating `ok: false` on a `ledger_verify`-shaped payload as a transport error:
    1. `{"ok":true,"verify":{...}}`;
    2. Direct `ledger_verify` JSON body (`{"ok":boolean,"entries":number,"bad_entry":number|null}`); or
    3. `{"ok":true}` paired with an asynchronous SSE `ledger_verify` event.

## 1b. `guardian_restart.mode_restored` type (`boolean` vs mode string)
- **Context:** §4 lists `guardian_restart` as `{pid, downtime_ms, mode_restored}` without specifying whether `mode_restored` is a boolean (`true`) or the restored mode string (`"unfollow"`).
- **Chosen interpretation:**
  - `mock/server.ts` emits `mode_restored: true` (boolean), and the web client (`src/types.ts`, `src/App.tsx`, `SosGuardianPanel.tsx`) accepts `boolean | PrivacyMode` so either QNX `tt_httpd` representation renders cleanly.

## 2. Crash `latency_us` availability across browser reloads
- **Context:** `GET /api/state` includes `"sos_released": boolean` and `"position"`, whereas `"latency_us"` is delivered on the SSE `crash` event (`{latency_us, ts_ms}`).
- **Chosen interpretation:**
  - `GET /api/state` adheres strictly to §4 with no extra required fields.
  - The SSE client tracks `Last-Event-ID`, and `mock/server.ts` replays buffered events when `Last-Event-ID` is supplied on reconnect.
  - If the UI loads when `sos_released` is already `true` and no `crash` event was observed in the current browser session, the SOS panel immediately displays live coordinates and renders latency as `"recorded at release (emulated)"` until a `crash` event supplies `latency_us`.

## 3. Known vs unknown items in `GET /api/state` `ble` array
- **Context:** §3 notes `ble_sim` simulates known driver items (driver phone, key fob) alongside an unknown tag across trips; §4 shows a flagged unknown entry (`{"tag":"unknown-1","trips_seen":9,"days":4,"known":false,"status":"flagged"}`).
- **Chosen interpretation:**
  - `ble` entries may have `known: true` (`status: "known"`) or `known: false` (`status: "monitoring" | "flagged"`).
  - The Detections panel highlights unknown/flagged tags with trip/day counts and a restrained safety-plan note, while displaying known driver devices quietly for context.

## 4. App-tracking discovery before `telltale/ai/` integration
- **Context:** `T-WEB-1` includes *"AI discovery"* in the storyboard scenario, while §2 notes `telltale/ai/` starts later and §4 defines `GET /api/history?hours=168`.
- **Chosen interpretation:**
  - Nothing is hard-coded in the UI. `mock/server.ts` serves a 168-hour access log on `GET /api/history?hours=168`, and the dashboard computes overnight parked `cloud` polling counts and cluster frequency directly from those records alongside `/api/state` + SSE `ble` and `obd` detections.

## 5. `cloud_noncompliant_on` reset semantics
- **Context:** §4 defines `cloud_noncompliant_on` and `reset_demo` (no separate `cloud_noncompliant_off` action).
- **Chosen interpretation:**
  - Follow the §4 action list verbatim; `cloud_noncompliant_on` starts rapid retry attempts from `cloud`, and `reset_demo` restores baseline `sharing` state.

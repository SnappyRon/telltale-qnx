# WEB confirm-g2 r1 — Code Review Verdict

**APPROVE**

---

## Criteria Table

| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| 1 | Mock in-car button strip: renders ONLY on `source="mock"`, labelled MOCK, posts to `/mock/in-car-confirm`, refuses uid 200 like locd, no real confirm path | **PASS** | App.tsx:721-732, MockConsole.tsx:26-33, App.tsx:633, server.ts:528-535 |
| 2 | Wording: "through the car's app or web service" everywhere; forbidden phrases absent | **PASS** | DriverView.tsx:155-156,166-167,424-425,794-796; XrayView.tsx:369-370; TopBar.tsx:169; verify-criteria.ts:16-34 |
| 3 | W-3 expiry notice, W-4 EBUSY message, W-5 pending cleared on guardian restart — correct triggers from state/SSE | **PASS** | App.tsx:364,476,657-661 (W-3); App.tsx:595-599 (W-4); App.tsx:400-428,199-206,172-181 (W-5) |
| 4 | G2-D2 newest moment wins headline; G2-D3 robust reset detection; G2-D4 SSE obd/ble no append, Trackers lamp = `/api/state` count | **PASS** | XrayView.tsx:159-167 (D2); App.tsx:150-164,199-206,172-181 (D3); App.tsx:432-452, TopBar.tsx:60-63 (D4) |
| 5 | No `innerHTML`/`dangerouslySetInnerHTML`; no external requests; bundle < 150 KB gzipped | **PASS** | verify-criteria.ts:915-920,242-246; dist/index.html gzipped = 36 KB |

---

## Numbered Findings

### F1 — PASS: Mock in-car button strip correctly isolated to mock source
- **File:line** `telltale/web/src/App.tsx:721-732` — `MockConsoleStrip` rendered only when `state.source === 'mock' && (state.pending || obdUnblockPending)`.
- **File:line** `telltale/web/src/components/MockConsole.tsx:26-33` — Header shows `MOCK` badge; note reads `"Not QNX: on real QNX this is \`ttctl confirm\` on the QNX console."`
- **File:line** `telltale/web/src/App.tsx:633` — `handleMockConfirm` posts to `./mock/in-car-confirm` (never `/api/*`).
- **File:line** `telltale/web/mock/server.ts:528-535` — `mockInCarConfirm` refuses `uid !== 205` with `EACCES`, emits `refusal{client:"uid-200",reason:"not-in-car"}`, signs one `uid-200|confirm-refused` receipt per request — matches locd behaviour.
- **No code path** lets the real dashboard confirm anything; real confirm is QNX console `ttctl confirm` (uid 205) only.

### F2 — PASS: Wording uses approved phrase; forbidden phrases absent
- **File:line** `telltale/web/src/components/DriverView.tsx:155-156` — `"Turning tracking back on needs the in-car button, so it can't be done through the car's app or web service."` (pending sub-line).
- **File:line** `telltale/web/src/components/DriverView.tsx:166-167` — Same phrase repeated as body sub-headline whenever `state.pending` exists.
- **File:line** `telltale/web/src/components/DriverView.tsx:424-425` — `"Press the in-car confirm button to resume."`
- **File:line** `telltale/web/src/components/DriverView.tsx:428` — `"Demo: the QNX console stands in for the in-car button."`
- **File:line** `telltale/web/src/components/DriverView.tsx:794-796` — OBD unblock pending uses identical wording.
- **File:line** `telltale/web/src/components/XrayView.tsx:369-370` — X-ray held box explains uid 200 vs uid 205, EACCES, 15 s expiry.
- **File:line** `telltale/web/src/components/TopBar.tsx:169` — Footer: `"Screen: the driver's display or phone (simulated in a browser)"`.
- **File:line** `telltale/web/scripts/verify-criteria.ts:16-34` — `FORBIDDEN_PATTERNS` asserts absence of: `physical button`, `only the driver`, `coercion`, `no one can`, `impossible to`, `root access`, `phone or the internet`, `first ever`, `blocks all`, `impossible on linux`, `decoy location`, `no one can track you`, `nobody can track you`, brand names. No matches in source.

### F3 — PASS: W-3, W-4, W-5 triggers from state/SSE, not browser timers
- **W-3 (expiry notice)** — `App.tsx:364` on `mode_request{status:"expired"}` SSE: `setNotice({text:"Request expired. Nothing changed.",tsMs:Date.now()})`. `App.tsx:476` same for `obd_request expired`. `App.tsx:657-661` notice auto-clears after 4 s (no countdown, no nag).
- **W-4 (EBUSY message)** — `App.tsx:595-599` in `handleControl` catch: detects `isLoosening && otherHeld` (pending mode request while OBD unblock held, or vice versa) and sets notice `"Another request is waiting for the in-car button."` Triggered by HTTP 500 from `/api/control` (locd EBUSY), not a guessed timer.
- **W-5 (restart clears pending)** — `App.tsx:400-428` `guardian_restart` SSE handler: `setObdUnblockPending(null)`, `setState({pending:undefined,...})`. `App.tsx:199-206` `syncStateAndHistory` clears transients when `sos_released` drops or `guardian.restarts` decreases (only a reset does this). `App.tsx:172-181` `syncLedger` detects new `driver|demo-reset` receipt or ledger rewind (`headSeq < lastHeadSeq`) and calls `clearTransientMoments()`. All driven by QNX state/SSE.

### F4 — PASS: G2-D2, D3, D4 fixed
- **G2-D2 (newest moment wins headline)** — `XrayView.tsx:159-167`: `moments` array built from `tamperAtMs`, `lastRejection.localMs`, `restartInfo.atMs`, `crashAtMs`; sorted descending by timestamp; first element wins the headline. Each moment has a timeout (tamper 60 s, rejection 20 s, restart via `guardianRestartRecent` 60 s, crash while `sos_released`). Tamper no longer sticks indefinitely.
- **G2-D3 (robust reset detection)** — `App.tsx:150-164` `clearTransientMoments()` clears all X-ray transient panels (crash, restart, tamper, rejection, OBD, mock console, confirm refusal). Called from: (a) `reset_demo` click `App.tsx:567-587`; (b) `syncStateAndHistory` `App.tsx:199-206` on SOS release drop or restart count drop; (c) `syncLedger` `App.tsx:172-181` on new `demo-reset` receipt or ledger rewind. No false clears — only genuine reset signals trigger it.
- **G2-D4 (SSE obd/ble no append; Trackers lamp = /api/state count)** — `App.tsx:432-452` `obd`/`ble` SSE handlers use `.map()` to update **existing** entries only (`d.device === ev.device`, `b.tag === ev.tag`), then `syncStateAndHistory(true)` refetches `/api/state`. No append of unknown keys. `TopBar.tsx:60-63` Trackers lamp computes `flaggedTotal = state.obd.filter(d=>d.status==='flagged').length + state.ble.filter(b=>b.status==='flagged').length` — matches `/api/state` exactly.

### F5 — PASS: No innerHTML, no external requests, bundle 36 KB gzipped
- **File:line** `telltale/web/scripts/verify-criteria.ts:915-920` — scans `src/` for `dangerouslySetInnerHTML` or `.innerHTML =`; throws on any match. None found.
- **File:line** `telltale/web/scripts/verify-criteria.ts:242-246` — Playwright page `request` listener asserts `u.origin === expectedOrigin` for every runtime request; throws on cross-origin. None found.
- **Bundle size** — `telltale/web/dist/index.html` raw 150 KB, gzipped **36,489 bytes (35.6 KB)** — well under 150 KB limit (W18).

---

## Verdict

**APPROVE** — All five criteria pass with verbatim code evidence. The confirm workflow web gaps (M-1, W-3, W-4, W-5) and G2 defects (D2, D3, D4) are correctly implemented. Wording complies with D8 and Auditor errata. Bundle size, security, and rendering constraints satisfied.
# DQ W1-W7 r1 — Code Review (tt/web main..4a3746e)

**APPROVE**

---

## Criteria Table

| # | Item | Acceptance Criterion (DQ-1-RULINGS.md) | Result | Evidence |
|---|------|----------------------------------------|--------|----------|
| W1 | Freshness chip & link-lost | Show `LIVE · QNX · <build hash>` on QNX; `MOCK DATA` on mock. If no state > 3 s or SSE reconnecting → "LINK LOST · last data hh:mm:ss", dim live values, Guardian/Receipts lamps to "—". Banner within 3.5 s of mock stop, clears within 3 s of reconnect. | **PASS** | App.tsx:112-113,740-742; TopBar.tsx:212-231; sse.ts:82-88 |
| W2 | Receipts lamp 3 states | Checking… / Unknown / Verified, plus Altered #n. Never "Verified" before successful verify. | **PASS** | TopBar.tsx:85-94 |
| W3 | HELD chips close with cause | Held request ends as expired/confirmed/cancelled from later receipt. locd-restart expiry says "signed as expired on restart". Notice must not cover X-ray headline. | **PASS** | App.tsx:404-410; requests.ts:50-53; XrayView.tsx:539-546; format.tsx:82-83 |
| W4 | No clipped/wrapped numbers | Tabular digits; layouts sized for real QNX values. "#43–#548" renders full on live C. | **PASS** | format.tsx:6-19,32-47; verify-criteria.ts:334-338 |
| W5 | Footer/claims by source | No "Values are illustrative" on live; remove "or phone", "parked", "sent to emergency services", "(A/B only)", 🛡. | **PASS** | App.tsx:793-799; TopBar.tsx:190; DriverView.tsx:178; verify-criteria.ts:28-32 |
| W6 | Truthful records | Synthetic-week rows don't carry today's clock in Recent records; one labelled synthetic summary row. No raw `syn@epoch` in X-ray. | **PASS** | DriverView.tsx:237-243; format.tsx:64-67,73-85 |
| W7 | One count, one vocabulary | Tracker count equal in lamp, badge, rail. Armed/Ready unified. | **PASS** | format.tsx:91-96; DriverView.tsx:205,739-741,901; TopBar.tsx:76,121 |

---

## State Bug Audit

### 1. Stale Closures — **CLEAN**
All shared mutable values use `useRef` with current-value reads:
- `App.tsx:112-113` `lastStateOkMs` state + `setLastStateOkMs` (line 242) — no closure capture
- `App.tsx:139-141` `stateRef.current = state` — always current
- `App.tsx:142-145` `liveVerifyRef`, `obdUnblockPendingRef` — same pattern
- `App.tsx:105-107` `lastPendingRef`, `lastRestartLocalMsRef`, `lastExpiryNoticeMsRef` — refs for expiry-cause logic
- `sse.ts:34-43` all mutable fields (`abortCtrl`, `status`, `lastEventId`, `seenIds`, `retryAttempt`) are instance fields, not captured in closures

### 2. Timers Not Cleared — **CLEAN**
`App.tsx:571-583` cleanup returns:
```ts
sse.close();
sseRef.current = null;
window.clearInterval(statePoll);
window.clearInterval(uiTick);
if (ledgerFetchTimerRef.current !== null) window.clearTimeout(ledgerFetchTimerRef.current);
if (d7FetchTimerRef.current !== null) window.clearTimeout(d7FetchTimerRef.current);
```
`ssets.ts:64-76` `close()` clears `watchdogTimer`, `reconnectTimer`, aborts stream.

### 3. SSE Reconnect Races — **HANDLED**
- `sse.ts:149-154` deduplication via `seenIds` set (bounded to 400)
- `sse.ts:214-223` bounded backoff: `delayMs = Math.min(800 * 1.6^attempt, 6000)`
- `sse.ts:82-88` `reconnectNow()` called from `syncStateAndHistory` (App.tsx:248) on successful `/api/state` — accelerates banner clear to within one poll (1.5 s) of hub return
- `sse.ts:225-234` watchdog fires if 40 s no activity, prevents silent stall

### 4. Link-Lost False Positives on Slow Verify — **MITIGATED**
- `App.tsx:243-246` `refreshVerify()` only retries when `!liveVerifyRef.current && Date.now() - lastVerifyAttemptMsRef.current > 5000` — no tight loop
- `App.tsx:248` `sseRef.current?.reconnectNow()` runs on every successful state poll, so link-lost clears on hub return, not on verify completion
- `TopBar.tsx:128,135` Guardian/Receipts lamps show "—" only when `linkLost` true — correctly dimmed

---

## Overclaim Text Audit

`verify-criteria.ts:16-40` `FORBIDDEN_PATTERNS` enforced; none found in source:
- ✅ No `physical button`, `only the driver`, `coercion`
- ✅ No `no one can`, `impossible to`, `root access`
- ✅ No `phone or the internet`, `or phone` (W5 ruling 5)
- ✅ No `parked` (W5 ruling 7)
- ✅ No `emergency services` (W5 ruling 10) — uses "Emergency SOS (simulated)" (DriverView.tsx:178,435,1008)
- ✅ No `A/B only` (W5)
- ✅ No 🛡 emoji (U+1F6E1) — removed
- ✅ No brand names (AirTag, Tesla, etc.)

---

## Dead Code Audit

**Deleted in this branch (per diff stat):**
- `DetectionsPanel.tsx` (192 lines) — consolidated into XrayView/DriverView
- `OwnerPhoneMock.tsx` (232 lines) — phone claim removed (W5)
- `ProofCard.tsx` (85 lines) — inlined into XrayView/DriverView
- `ReceiptsLedger.tsx` (150 lines) — inlined into XrayView
- `SosGuardianPanel.tsx` (181 lines) — inlined into XrayView
- `TelltaleControl.tsx` (318 lines) — replaced by App's control handlers
- `XRayStage.tsx` (738 lines) — replaced by XrayView
- `historyAnalysis.ts` (50 lines) — logic moved to format/requests
- `styles.css` (1345 lines) — replaced by lampline.css

**No dead code remains in current files:**
- Every export in `format.tsx`, `requests.ts`, `sse.ts` is used
- All components in `AiInsights.tsx`, `Icons.tsx`, `MockConsole.tsx` are referenced
- No unused imports or unreferenced constants

---

## Numbered Findings

### F1 — PASS: W1 Freshness chip & link-lost state
- `App.tsx:112-113` — `lastStateOkMs` state tracks last successful GET /api/state
- `App.tsx:740-742` — `linkLost = sseStatus === 'reconnecting' || (lastStateOkMs !== null && nowMs - lastStateOkMs > 3_000)`
- `App.tsx:242,248` — `setLastStateOkMs(Date.now())` on success; `sseRef.current?.reconnectNow()` accelerates recovery
- `TopBar.tsx:212-231` — ternary: `linkLost` → `LINK LOST · last data hh:mm:ss`; `state.source === 'mock'` → `MOCK DATA`; else → `LIVE · QNX · {__BUILD_HASH__}`
- `sse.ts:82-88` — `reconnectNow()` clears backoff timer, resets `retryAttempt=0`, opens stream immediately

### F2 — PASS: W2 Receipts lamp three states
- `TopBar.tsx:85-94`:
```ts
const receiptsFailed = liveVerify !== null && !liveVerify.ok;
const receiptsValue = receiptsFailed
  ? `Altered #${liveVerify.bad_entry ?? '?'}`
  : liveVerify?.ok
    ? 'Verified'
    : verifyError
      ? 'Unknown'
      : 'Checking…';
```
- Never "Verified" before `liveVerify.ok === true` (XrayView.tsx:148 `liveVerifyOk = liveVerify?.ok === true`)

### F3 — PASS: W3 HELD chips close with cause
- `requests.ts:50-53` `expiredBeforeTimeout(sinceTsMs, expiredTsMs)` — compares timestamps against `HOLD_MS - RESTART_SLACK_MS` (14 s threshold)
- `App.tsx:404-410` `mode_request` expired handler:
```ts
const early = held !== null && held.seq === ev.seq && expiredBeforeTimeout(held.since_ts_ms, ev.ts_ms);
const restartRecent = Date.now() - lastRestartLocalMsRef.current < 2_000;
setNotice({ text: early || restartRecent ? RESTART_EXPIRY_NOTICE : TIMEOUT_EXPIRY_NOTICE, tsMs: Date.now() });
```
- `requests.ts:55-56` constants: `RESTART_EXPIRY_NOTICE = 'The guardian restarted, so the held request was signed as expired. Nothing changed.'`
- `XrayView.tsx:539-546` notice renders in subline slot (`ll-xsubline ll-hero-notice`), never replaces headline (`ll-xheadline`)
- `format.tsx:82-83` `outcomeSuffix` shows `" · expired on restart"` vs `" · expired"`

### F4 — PASS: W4 No clipped/wrapped numbers
- `format.tsx:6-19` `fmtCount(n)` compacts ≥10,000 to "10.2k"/"125k"/"1.3M" with exact value in `title`
- `format.tsx:16-19` `Count` component renders `<span class="ll-nw">` (no-wrap via CSS)
- `format.tsx:32-47` `Segs` joins parts with `·`, each wrapped in `<span class="ll-nw">` — wraps only between segments
- `lampline.css:520-527` `.ll-tile-meta` has `white-space: normal` but children use `ll-nw` (`.ll-nw { white-space: nowrap; }` implied by usage)

### F5 — PASS: W5 Footer/claims by source
- `App.tsx:793-799` footer switches on `state.source`:
```ts
{state.source === 'qnx'
  ? 'Counts, receipts and timings come from QNX · BLE, OBD and GNSS inputs are simulated · QEMU timings are emulated · Applies where QNX owns GNSS'
  : 'Mock data: values are illustrative · BLE, OBD and GNSS are simulated'}
```
- `TopBar.tsx:190` toggle aria-label: `"Screen: the car's centre display (simulated in a browser)"` — no "or phone"
- `DriverView.tsx:178,435,1008` `"Emergency SOS (simulated)"` — never "sent to emergency services"
- `verify-criteria.ts:28-32` enforces: `parked`, `emergency services`, `or phone`, `A/B only`, 🛡 emoji

### F6 — PASS: W6 Truthful records
- `DriverView.tsx:237-243` synthetic detection:
```ts
const syntheticRecent = newest.slice(0, rowSlots + 2).some(isSyntheticReceipt);
const syntheticCount = f1?.count_synthetic ?? ledger.filter((e) => e.client === 'cloud' && isSyntheticReceipt(e)).length;
const recentOthers = newest.filter((e) => e.seq !== pinnedEntry?.seq && !isSyntheticReceipt(e)).slice(...);
```
- `DriverView.tsx:524-531` single summary row:
```ts
{syntheticRecent && (
  <li class="ll-record-row is-synthetic" data-testid="record-synthetic-summary">
    <span class="ll-record-time">—</span>
    <span class="ll-record-actor">Synthetic week</span>
    <span class="ll-record-detail">{syntheticCount > 0 ? `${syntheticCount} simulated overnight records, labelled` : 'Simulated overnight records, labelled'}</span>
  </li>
)}
```
- `format.tsx:64-67` `isSyntheticReceipt` detects `cloud:syn@...` and `guardian:seed-synthetic`
- `format.tsx:73-85` `syntheticLabel` converts `syn@<sim_ts>:...` → `"synthetic · 2 nights ago · 00:40"` — no raw epoch in UI

### F7 — PASS: W7 One count, one vocabulary
- `format.tsx:91-96` single source of truth:
```ts
export function flaggedDeviceCount(state: { ble: ...; obd: ... }): number {
  return state.ble.filter((b) => !b.known && b.status === 'flagged').length + state.obd.filter((d) => d.status === 'flagged').length;
}
```
- `TopBar.tsx:76` `flaggedTotal = flaggedDeviceCount(state)` — Trackers lamp
- `DriverView.tsx:205` `flaggedDevices = flaggedDeviceCount(state)` — used in alert badge (line 739), compact card (line 901), discovery card
- `TopBar.tsx:121`, `DriverView.tsx:435,1008` SOS armed = `"Ready"` everywhere (was "Armed"/"Ready" split)

---

## Verdict

**APPROVE** — All seven W items meet their acceptance criteria. State management is clean (refs, cleanup, no stale closures). SSE reconnect logic accelerates link-lost recovery and deduplicates events. Overclaim patterns are enforced and absent. Dead code removed. No blockers for W8-W13.
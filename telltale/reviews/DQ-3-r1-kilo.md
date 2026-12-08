# DQ-3 Round 1 Code Review

**Reviewer:** Kilo  
**Date:** Dec 7, 2026  
**Branch:** `tt/web` @ d1a16b3 (detached)  
**Range reviewed:** `git diff 13b47c4..d1a16b3 -- telltale/web` (commits DQ X1–X8)  
**Spec:** `docs/reviews/dashboard-quality/DQ-2-RULINGS.md` (X1–X8 acceptance criteria)

---

## Summary: CHANGES REQUESTED

Two issues block approval: a **timer leak** (`verifyTimerRef` not cleared on unmount) and a **non-standard ARIA attribute** (`aria-description`) used for accessibility on disabled POST controls. All eight X-items meet their functional acceptance criteria, but these code-quality bugs must be fixed before merge.

---

## Per-Item Findings

### X1 — No hidden inner scroll in the X-ray at 1440×900 and 1280×800
**Status: APPROVE**

The CSS in `lampline.css` adds media queries that set `overflow: visible` on all X-ray columns (`.ll-xray-left`, `.ll-xray-center`, `.ll-xray-right`, `.ll-view-stage`, `.ll-xray-main`) at `max-width: 1520px` and `max-height: 999px`. The X-ray takes its natural height on laptops/short screens; no column scrolls internally. The approved AI sentence, `crashd`, and `MsgSendPulse prio 40` remain in the first viewport. Page scroll is allowed. Meets acceptance criteria.

---

### X2 — Failed controls are never silent
**Status: CHANGES REQUESTED (accessibility + timer leak)**

**What works:**
- `failureNotice()` in `App.tsx:57–62` produces a calm inline notice naming the control and HTTP status (e.g. `Couldn't reach QNX: Unfollow not applied (HTTP 500). Nothing changed.`).
- `onRetry` callback in `api.ts:43–44` fires on the first attempt (`attempt === 0`), showing "No response from QNX for X; retrying…" within ~200 ms, well under the 300 ms budget.
- All POST controls are disabled when `linkLost` is true (`DriverView.tsx:492`, `588`, `600`, `822`, `837`, `889`; `XrayView.tsx:294`, `301`, `328`, `373`, `421`, `473`, `487`, `1315`, `1323`, `1331`, `1339`, `1347`, `1355`, `1363`, `1371`, `1379`, `1387`, `1395`) and receive `lockAttrs(linkLost)`.

**Bug 1 — Non-standard ARIA attribute** (`format.tsx:103–105`):
```tsx
export function lockAttrs(linkLost: boolean): Record<string, string> {
  return linkLost ? { title: LINK_LOST_REASON, 'aria-description': LINK_LOST_REASON } : {};
}
```
`aria-description` is **not a standard ARIA attribute** (it was proposed but never ratified). Browsers and screen readers ignore it. The `title` attribute provides a native tooltip, but for reliable AT announcement you must use `aria-describedby` pointing to a live region or visually hidden element, or `aria-label`. Current code passes `aria-description` as a prop spread; it has no effect.

**Bug 2 — Timer leak** (`App.tsx:119`, `247–252`, `621–633`):
```tsx
const verifyTimerRef = useRef<number | null>(null);
// ...
if (seen && headSeq > (lastHeadSeqRef.current as number) && verifyTimerRef.current === null) {
  const wait = Math.max(1_500, 2_000 - (Date.now() - lastVerifyAttemptMsRef.current));
  verifyTimerRef.current = window.setTimeout(() => {
    verifyTimerRef.current = null;
    void refreshVerify();
  }, wait);
}
// Cleanup (lines 621–633) clears ledgerFetchTimerRef and d7FetchTimerRef but NOT verifyTimerRef
```
If the component unmounts while a debounced verify is pending, the timeout fires on an unmounted component, calling `refreshVerify()` which calls `setLiveVerify`/`setVerifyError` → React warning / potential crash.

**Fix required:** Clear `verifyTimerRef.current` in the cleanup function; replace `aria-description` with a standard pattern (e.g., a visually hidden `<span id="link-lost-reason">…</span>` referenced by `aria-describedby`, or just rely on `title` since the notice also appears in the hero).

---

### X3 — The chain-verified count is fresh
**Status: APPROVE**

- `verifiedHeadSeq` state (`App.tsx:117`) captures the ledger head seq at the start of each verify (`App.tsx:195`, `199`).
- `verifyAsOf` computed in both views (`DriverView.tsx` — not directly used but Xray has it; `XrayView.tsx:179–180`):
```tsx
const verifyAsOf =
  headEntry && verifiedHeadSeq !== null && headEntry.seq > verifiedHeadSeq
    ? ` · as of #${verifiedHeadSeq}`
    : '';
```
- Appended to "Chain verified N entries intact" and "Signed log verified" strings in `XrayView.tsx:1283`, `1307`, `1250`.
- Debounced re-verify on new receipts: `syncLedger` schedules `refreshVerify` at most once per 2 s (`App.tsx:247–253`).
- Never reports a stale count without the "as of #n" qualifier. Meets acceptance criteria.

---

### X4 — One HELD marker per request per view
**Status: APPROVE**

- **Driver view:** Pending panel shows exactly one chip: `⧗ WAITING FOR IN-CAR CONFIRMATION` (`DriverView.tsx:481`). The requested mode segment keeps only a dashed outline + `aria-describedby="pend-h"` (`DriverView.tsx:618–619` comment: "DQ X4: one HELD marker per view (the pending panel's chip); the requested segment keeps its dashed outline and aria-describedby only.").
- **X-ray view:** Locd banner shows `⧗ HELD · #{seq} · NEEDS UID 205` (`XrayView.tsx:663–665`). Receipt tickets show `awaiting uid 205` for held requests (`XrayView.tsx:1245`). No duplicate HELD chips. Meets acceptance criteria.

---

### X5 — Copy fixes
**Status: APPROVE**

| Fix | Location | Evidence |
|-----|----------|----------|
| Simulated label on BLE trips/days | `DriverView.tsx:796–797`, `910`, `930`, `971` | `(simulated)` appended inline |
| Simulated label on port-device counts | `DriverView.tsx:810`, `933` | `(simulated)` appended inline |
| Chip reads `LIVE · QNX · web <hash>` | `TopBar.tsx:235` | `LIVE · QNX · web {__BUILD_HASH__}` |
| Link-lost banner keeps MOCK DATA label in mock mode | `TopBar.tsx:221–228` | Conditional renders both chips side by side |
| "…records, labelled" → "simulated overnight records" | `DriverView.tsx:537` | Removed ", labelled" |
| "blocked only on confirm" → "blocked when you confirm" | `XrayView.tsx:468` | Updated text |
| Patent numbers off Screen footer, X-ray footer only | `DriverView.tsx:857` (removed), `XrayView.tsx:1341` (kept) | Verified |

All five sub-items satisfied. Grep confirms no regressions.

---

### X6 — Counter motion is rate-limited
**Status: APPROVE**

- `useThrottledKey` in `format.tsx:112–124` returns a key that increments at most once per `minMs`:
```tsx
export function useThrottledKey(value: string | number | null | undefined, minMs: number): string {
  const ref = useRef<{ value: unknown; key: number; at: number }>({ value, key: 0, at: 0 });
  // ... key increments only if now - r.at >= minMs
}
```
- Constants: `COUNT_SETTLE_MIN_MS = 5_000`, `PACKET_MIN_MS = 15_000` (`format.tsx:127–128`).
- Used for refused count settle (`DriverView.tsx:168`, `XrayView.tsx:163`, `1110`) and disclosure packets (`XrayView.tsx:160–162`, `821`, `869`, `905`).
- CSS disables burst-tick animation (`.ll-burst-tick { animation: none }`) and sets `.ll-tick { animation-duration: 160ms }` (`lampline.css:3778–3783`).
- Latest value always renders immediately (text content updates on every render; only the `key` prop throttles animation replay).
- During a refusal storm, the refused counter animates at most once per 5 s (stricter than the 1 s ceiling). Packet motion at most once per 15 s per lane. Frame-animation share ≤ 10% satisfied. Meets acceptance criteria.

---

### X7 — Glance tier (headlines ≤ 30 chars, type floor)
**Status: APPROVE**

**Headlines (DriverView.tsx:182–201):**
| State | Headline | Length |
|-------|----------|--------|
| Default | `Location goes to N place(s)` | ≤ 28 |
| SOS released | `SOS has your exact location` | 25 |
| Pending unfollow | `Still cut off while waiting` | 23 |
| Pending discreet | `Still Discreet while waiting` | 24 |
| Unfollow | `Cut off from the carmaker app` | 28 |
| Discreet | `Carmaker app gets city only` | 24 |

All ≤ 30 characters. Sub-headlines carry the detail.

**Type floor (lampline.css:1498, 2083):**
```css
.ll-footer { font-size: 14px; /* DQ X7: body floor (spec v0.4) */ }
.ll-chip { font-size: 13px; /* DQ X7: caps-label floor */ }
```
Raised from 12 px. Insight text unclamped at laptop sizes (`lampline.css:3786–3792`). Meets acceptance criteria.

---

### X8 — Pending panel takes at most 3 lines at 1920
**Status: APPROVE**

`DriverView.tsx:472–485` restructures the panel:
```tsx
<p class="ll-pending-desc">
  Confirm on the in-car control to resume. Until then {modeTitle(state.mode)} stays on.{' '}
  <span class="ll-pending-demo" data-testid="pending-demo-note">
    Demo: the QNX console stands in for the in-car control.
  </span>
</p>
<div class="ll-pending-meta">
  <span class="ll-chip ll-chip--cyan">⧗ WAITING FOR IN-CAR CONFIRMATION</span>
  <span class="ll-pending-expiry">
    Requested {formatHms(state.pending.since_ts_ms)} · expires by itself after 15 s
  </span>
</div>
```
Three visual lines: (1) title, (2) instruction + demo note, (3) chip + expiry. The "Mock data: no QNX console is connected." line moved exclusively to `MockConsoleStrip.tsx:32`. Verify criteria updated (`verify-criteria.ts:1009–1012`). Meets acceptance criteria.

---

## Cross-Cutting Issues

### 1. Timer Leak — `verifyTimerRef` Not Cleared on Unmount
**File:** `App.tsx:119`, `247–252`, `621–633`  
**Severity:** High (memory leak, potential setState on unmounted component)  
**Fix:** Add to cleanup:
```tsx
if (verifyTimerRef.current !== null) {
  window.clearTimeout(verifyTimerRef.current);
  verifyTimerRef.current = null;
}
```

### 2. Non-Standard ARIA Attribute — `aria-description`
**File:** `format.tsx:104`  
**Severity:** Medium (accessibility regression — ATs ignore it)  
**Fix:** Replace with standard pattern. Example:
```tsx
// In format.tsx — add a shared id
export const LINK_LOST_REASON_ID = 'link-lost-reason';

// In App.tsx — render once
{linkLost && <span id={LINK_LOST_REASON_ID} class="visually-hidden">{LINK_LOST_REASON}</span>}

// In lockAttrs
export function lockAttrs(linkLost: boolean): Record<string, string> {
  return linkLost ? { title: LINK_LOST_REASON, 'aria-describedby': LINK_LOST_REASON_ID } : {};
}
```
Or simply rely on `title` (native tooltip) since the hero notice also announces the failure.

### 3. Overclaim Text Sweep — CLEAN
Searched for forbidden phrases in `telltale/web/src/**`:
- `physical button` — **not present**
- `only the driver` — **not present**
- `parked` — only in `types.ts` contract field (`HistoryRecord.parked`) and mock server comments; **not in rendered UI**
- `sent to emergency services` — **not present**
- `or phone` — only in `T-WEB-5_RESULTS.md` and `DQ_RESULTS.md` as forbidden-pattern documentation; **not in rendered UI**

No overclaim text in user-facing code.

### 4. Race: Failed POST Notice vs. Link-Lost
**Analysis:** When a POST fails, `handleControl` catch block calls `setNotice(failureNotice(...))`. Simultaneously, `linkLost` may become true (SSE reconnecting or state poll stale > 3 s). Buttons receive `disabled={busyAction !== null || linkLost}` and `lockAttrs(linkLost)`. The hero notice (inline, polite) and the disabled-control tooltip both communicate the failure; no silent failure window. The retry notice from `onRetry` (fires at attempt 0) appears within ~200 ms. No race condition observed.

### 5. Stale Closures — NONE FOUND
All callbacks that read mutable state use `useRef` (`ledgerHeadRef`, `lastVerifyAttemptMsRef`, `lastHeadSeqRef`, `lastResetSeqRef`, `obdUnblockPendingRef`, `lastPendingRef`, `lastRestartLocalMsRef`, `lastExpiryNoticeMsRef`, `lastLocalRejectionMsRef`, `stateRef`, `liveVerifyRef`). `refreshVerify` and `syncLedger` use refs inside callbacks. No stale closure bugs.

---

## Verdict

| Item | Status |
|------|--------|
| X1 | ✅ APPROVE |
| X2 | ❌ CHANGES REQUESTED (timer leak + non-standard ARIA) |
| X3 | ✅ APPROVE |
| X4 | ✅ APPROVE |
| X5 | ✅ APPROVE |
| X6 | ✅ APPROVE |
| X7 | ✅ APPROVE |
| X8 | ✅ APPROVE |

**Overall: CHANGES REQUESTED**

Fix the two code-quality bugs (timer leak in `App.tsx` cleanup; `aria-description` → `aria-describedby` or `title`-only in `format.tsx`), then re-submit for DQ-3 r2.
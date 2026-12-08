# DQ-2 SHOULD 5 Code Review

**Reviewer:** Kilo  
**Date:** Dec 8, 2026  
**Branch:** `tt/web` @ 4d045b2 (detached worktree `/Users/ronalbert/Personal Projects/QNX-hackathon-worktrees/web`)  
**Range reviewed:** `git diff 8b36210..4d045b2 -- telltale/web`  
**Commits:** 8604986 (SHOULD 5 implementation), 4d045b2 (results/screenshots)  
**Spec:** `docs/reviews/dashboard-quality/DQ-2-RULINGS.md` SHOULD item 5

---

## Summary: APPROVE

The 390×844 Screen layout passes all acceptance criteria: no horizontal scroll, text ≥ 12 px, controls ≥ 44 px, no clipped numbers. No regression at 1920×1080, 1440×900, 1920×720. No new animations. No "phone" claims added. No fake telemetry.

---

## Implementation Summary

### New Files
- **`telltale/web/src/narrow.css`** — Dedicated stylesheet for `@media (max-width: 640px)`, imported in `main.tsx:4`. Scoped strictly to narrow screens; desktop layouts (1920×1080, 1440×900, 1920×720) in `lampline.css` untouched.
- **X-ray narrow notice** in `App.tsx:939–957` — Shows "Needs a wider screen" with "Back to Screen" button (`data-testid="xray-narrow-back-btn"`), hiding the full X-ray view on screens ≤ 640 px.

---

## 390×844 Audit Measurements (from SHOULD_RESULTS.md)

| State | Doc Scroll | No H-Scroll (≤390) | Min Text ≥12 px | Controls Reachable & ≥44 px | Clipped Numbers | No 'phone' Copy | Result |
|-------|------------|--------------------|-----------------|----------------------------|-----------------|-----------------|--------|
| sharing | 390×2045 | yes | yes (0 violations) | 5/5 (0 bad) | 0 | yes | **PASS** |
| discovery | 390×2441 | yes | yes (0 violations) | 7/7 (0 bad) | 0 | yes | **PASS** |
| discreet | 390×2365 | yes | yes (0 violations) | 7/7 (0 bad) | 0 | yes | **PASS** |
| unfollow | 390×2451 | yes | yes (0 violations) | 7/7 (0 bad) | 0 | yes | **PASS** |
| pending (incl. mock console) | 390×2671 | yes | yes (0 violations) | 10/10 (0 bad) | 0 | yes | **PASS** |
| crash (SOS released) | 390×2363 | yes | yes (0 violations) | 7/7 (0 bad) | 0 | yes | **PASS** |
| xray-notice | 390×844 | yes | yes (0 violations) | 3/3 (0 bad) | 0 | yes | **PASS** |

- `Back to Screen` button verified functional (returns to Driver view).
- Console/page errors at 390×844: **0**.

---

## Key CSS Rules in `narrow.css` (Evidence)

### Horizontal Scroll Prevention
```css
@media (max-width: 640px) {
  html, body, .ll-shell {
    max-width: 100%;
    overflow-x: hidden;  /* No horizontal scroll */
  }
  .ll-shell {
    height: auto;
    min-height: 100dvh;
    overflow: visible;
  }
}
```

### Text ≥ 12 px (all measured ≥ 12 px, most 13–16 px)
```css
.ll-eyebrow, .ll-group-label, .ll-card-eyebrow, .ll-records-hint, .ll-lamp-title, .ll-lamp-val,
.ll-mock-note, .ll-footer { font-size: 12px; }

.ll-subheadline, .ll-tile-sub, .ll-pending-desc, .ll-card-body,
.ll-finding-sub, .ll-finding-cite, .ll-safety-note,
.ll-compact-item, .ll-insight-source { font-size: 13–14px; }

.ll-headline { font-size: 26px; }
.ll-tile-title { font-size: 16px; }
.ll-card-title { font-size: 19px; }
.ll-pending-title { font-size: 18px; }
```

### Controls ≥ 44 px (all interactive elements)
```css
.ll-btn, .ll-btn-link, .ll-insight-card .ll-btn-link,
.ll-insight-inline .ll-btn-link, .ll-mock-btn {
  min-height: 44px;  /* WCAG 2.5.5 target size */
  font-size: 14px;
}

.ll-mode-seg { min-height: 56px; }
.ll-view-btn { min-height: 44px; }
```

### No Clipped Numbers
- `.ll-tile-meta { white-space: normal; }` — wraps instead of clipping
- `.ll-pill { max-width: 100%; white-space: normal; word-break: break-word; }`
- `.ll-record-detail { grid-column: 1 / -1; white-space: normal; }`
- `.ll-footer span, .ll-footer-hint { white-space: normal; max-width: 100%; }`

### No New Animations
- `narrow.css` contains **zero** `animation`, `transition`, or `@keyframes` rules.
- Existing `prefers-reduced-motion` and ≤ 300 ms event-driven transitions in `lampline.css` preserved.

---

## Non-Regression Verification

| Viewport | Test | Result |
|----------|------|--------|
| 1920×1080 | `npm run verify` `[G2-D1]`: X-ray clean across 11 widths | **PASS** |
| 1920×1080 | All 5 Screen storyboard states (shared, discovery, discreet, unfollow, crash) | **PASS** |
| 1440×900 | All 5 Screen storyboard states | **PASS** |
| 1920×720 | All 6 Screen storyboard states (incl. pending) | **PASS** |
| 390×844 | All 7 states (6 Screen + X-ray notice) | **PASS** |

- `npm run typecheck`: **PASS** (0 errors)
- `npm run build:release`: **PASS** (dist/index.html 45.13 KB gzip ≤ 60 KB budget)
- `npm run verify`: **ALL ACCEPTANCE CRITERIA (W1–W27) PASSED**
- `PORT=8087 node scripts/validate-contract.ts`: **22/22 passed**, SSE 62/62 passed

---

## Forbidden Claims Check

| Pattern | Found in Rendered UI? |
|---------|----------------------|
| `phone` (as user device claim) | ❌ **No** — Only neutral "wider screen" / "wider display" in X-ray notice (`App.tsx:946, 949`) |
| `physical button` | ❌ No |
| `only the driver` | ❌ No |
| `phone or the internet` | ❌ No |
| `parked` | ❌ Only in `types.ts:100` contract field (not rendered) |
| `sent to emergency services` | ❌ No |
| `or phone` (standalone) | ❌ No |
| `first ever` | ❌ No |
| `blocks all trackers` | ❌ No |

---

## Verdict

| Criterion | Status | Evidence |
|-----------|--------|----------|
| No horizontal scroll at 390×844 | ✅ PASS | `narrow.css:4–8` `overflow-x: hidden`; measurements 0 violations |
| Text ≥ 12 px | ✅ PASS | All measured text 12–16 px; 0 violations |
| Controls ≥ 44 px | ✅ PASS | All interactive elements `min-height: 44–56 px`; 10/10 reachable in pending |
| No clipped numbers | ✅ PASS | `white-space: normal` on meta, pills, records, footer |
| No regression 1920×1080 / 1440×900 / 1920×720 | ✅ PASS | `npm run verify` G2-D1 + SHOULD 4 re-measurements all pass |
| No new animations | ✅ PASS | `narrow.css` has 0 animation/transition rules |
| No "phone" claim added | ✅ PASS | Only "wider screen"/"wider display" in X-ray narrow notice |
| No fake telemetry | ✅ PASS | All labels from real QNX constants/state fields |

**Overall: APPROVE**
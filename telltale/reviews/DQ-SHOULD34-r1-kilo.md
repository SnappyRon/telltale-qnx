# DQ-2 SHOULD 3 & 4 Code Review

**Reviewer:** Kilo  
**Date:** Dec 8, 2026  
**Branch:** `tt/web` @ 8b36210 (detached worktree `/Users/ronalbert/Personal Projects/QNX-hackathon-worktrees/web`)  
**Range reviewed:** `git diff 9233e6b..8b36210 -- telltale/web`  
**Commits:** b6b9682 (SHOULD 3-4 implementation), 8b36210 (results/screenshots)  
**Spec:** `docs/reviews/dashboard-quality/DQ-2-RULINGS.md` SHOULD items 3 & 4

---

## Summary: APPROVE

Both SHOULD items meet acceptance criteria. New X-ray labels are verified against real QNX source code. 1920×720 Screen fit passes all 6 storyboard states with no regression at 1920×1080 or 1440×900. No new animations, no fake telemetry, no overclaim text in rendered UI.

---

## SHOULD 3 — X-ray Legibility for QNX Engineers

### Changes in `telltale/web/src/components/XrayView.tsx`

| UI Label | Location | QNX Source Verification |
|----------|----------|------------------------|
| `tt_super FIFO 30` | Line 629: `<span class="ll-mono-strong">tt_super FIFO 30</span>` | `telltale/qnx/include/telltale.h:49` — `#define TT_SUP_PRIO 30` |
| `death pulse → respawn` / `death pulse → respawned` | Lines 635–636: ternary shows `death pulse → respawned` when `guardianRestartRecent`, else `death pulse → respawn` | `telltale/qnx/src/tt_super.c:708–722` — `arm_death_pulses()` registers `SIGEV_PULSE_INIT(&ev, coid, TT_SUP_PRIO, TT_PULSE_DEATH, 0)` at FIFO 30; `reap_children()` (lines 362–393) detects death via pulse, `defer()` schedules restart, `spawn_child()` (lines 261–309) respawns the process |
| `in-car control · uid 205 → /dev/location-confirm → locd` | Lines 646–647: `<span class="ll-mono-sm">in-car control · uid 205</span>` / `<span class="ll-mono-cyan">→ /dev/location-confirm → locd</span>` | `telltale.h:44` — `#define TT_HMI 205` with comment "the in-car console / steering-wheel button. Only this kernel-verified uid can commit a privacy loosening that locd holds as pending."<br>`telltale.h:29` — `#define TT_CONFIRM "/dev/location-confirm"`<br>`telltale.h:50` — `#define TT_LOC_PRIO 25` (locd priority) |
| `OBD PID vin` / `OBD PID gps` | Line 341 (compact strip): `` `OBD PID ${unknownDongle?.last_pid ?? 'vin'}` ``<br>Line 485 (left rail): `` `OBD PID ${dev.last_pid}` `` | Replaces ambiguous `pid vin` / `pid gps`. The field `last_pid` in state is the OBD-II parameter ID (VIN or GPS), not a QNX process ID. This disambiguates UI terminology. |

### Non-Regression Verification
- `npm run verify` re-ran `[G2-D1]`: X-ray clean across all 11 widths (1280, 1366, 1440, 1521, 1536, 1600, 1680, 1728, 1800, 1880, 1920 px) — **PASS**
- Automated probe at 1920×1080 and 1440×900 (Unfollow+Crash, Pending) confirms:
  - `.ll-xray-center` and `.ll-xray-right` no column scroll (`scrollHeight` = `clientHeight`)
  - `tt_super FIFO 30` label present
  - In-car connector label present
  - No `pid gps` / `pid vin` old text (`oldPid=false`)

---

## SHOULD 4 — 1920×720 Screen Fit

### Changes in `telltale/web/src/lampline.css`
New media query block (lines 4051–4456) scoped **strictly** to:
```css
@media (max-height: 760px) and (min-width: 1200px) {
  .ll-shell[data-view="driver"] { ... }
}
```
This ensures 1920×1080 and 1440×900 layouts are **untouched**.

### Measurements (every storyboard state, mock on PORT=8087)

| State | Doc Scroll | Left Bottom | Right Bottom | Footer Top..Bot | Column Clip | Result |
|-------|------------|-------------|--------------|-----------------|-------------|--------|
| sharing | 1920×720 | 652 | 259 | 695..720 | false/false | **PASS** |
| discovery | 1920×720 | 652 | 494 | 695..720 | false/false | **PASS** |
| discreet | 1920×720 | 652 | 441 | 695..720 | false/false | **PASS** |
| unfollow | 1920×720 | 667 | 509 | 695..720 | false/false | **PASS** |
| pending (incl. mock console) | 1920×720 | 649 | 637 | 695..720 | false/false | **PASS** |
| crash (SOS released) | 1920×720 | 667 | 520 | 695..720 | false/false | **PASS** |

### Non-Regression at 1920×1080 & 1440×900
All 5 states × 2 viewports = **10/10 PASS** (no column clip, no page scroll beyond footer).

---

## Cross-Cutting Checks

### No New Animation or Idle Motion
- **Animation inventory** in `lampline.css` unchanged: only pre-existing one-shot event-driven transitions (≤ 300 ms): stage enter, packet move, burst in, reject in, notice in, count settle, lamp ignite.
- SHOULD 3-4 diff adds **zero** `@keyframes`, `animation`, or `transition` rules.
- `prefers-reduced-motion` rules preserved.

### No Fake Telemetry
- All labels derived from real QNX constants (`TT_SUP_PRIO`, `TT_HMI`, `TT_CONFIRM`, `TT_LOC_PRIO`) and real state fields (`last_pid` = OBD-II parameter ID).
- No simulated values presented as live QNX data.

### Forbidden Claims Sweep (rendered UI)
Searched `telltale/web/src/**` for forbidden patterns:
| Pattern | Found in Rendered UI? |
|---------|----------------------|
| `physical button` | ❌ No |
| `only the driver` | ❌ No |
| `phone or the internet` | ❌ No |
| `parked` | ❌ Only in `types.ts:100` contract field (`HistoryRecord.parked`) — not rendered |
| `sent to emergency services` | ❌ No |
| `or phone` (standalone) | ❌ No |
| `first ever` | ❌ No |
| `blocks all trackers` | ❌ No |

---

## Verdict

| Item | Status | Evidence |
|------|--------|----------|
| SHOULD 3: X-ray QNX labels | ✅ APPROVE | Labels match `telltale.h` constants and `tt_super.c` death-pulse/respawn logic; automated probes pass at 1920×1080 & 1440×900 |
| SHOULD 4: 1920×720 Screen fit | ✅ APPROVE | All 6 storyboard states fit; 1920×1080 & 1440×900 non-regression verified |
| No new animation/idle motion | ✅ APPROVE | CSS diff adds zero animation rules |
| No fake telemetry | ✅ APPROVE | All labels trace to QNX source |
| No overclaim text | ✅ APPROVE | Forbidden patterns absent from rendered UI |

**Overall: APPROVE**
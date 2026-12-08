# DQ-2 SHOULD 3 & 4 Results (`tt/web`)

Implements items 3 and 4 from `docs/reviews/dashboard-quality/DQ-2-RULINGS.md` on top of `main` (`63c77c6`).

## SHOULD 3 — X-ray Legibility for QNX Engineers

Every label in `telltale/web/src/components/XrayView.tsx` was verified against `telltale/qnx/include/telltale.h` and `telltale/qnx/src/tt_super.c`:

| UI Label | Verified QNX Code Reference |
| --- | --- |
| `tt_super FIFO 30 · death pulse → respawn` (`.ll-super-chip`, `data-testid="xray-super-chip"`) | `telltale/qnx/include/telltale.h:49` (`#define TT_SUP_PRIO 30`), `telltale/qnx/src/tt_super.c:756,782` (`SCHED_FIFO`, `TT_SUP_PRIO`, `SIGEV_PULSE_INIT` death pulse → respawn) |
| `in-car control · uid 205 → /dev/location-confirm → locd` (`.ll-hmi-branch`, `data-testid="xray-incar-connector"`) | `telltale/qnx/include/telltale.h:44` (`#define TT_HMI 205`), `telltale/qnx/src/tt_super.c:40` (`/dev/location-confirm`), `telltale/qnx/include/telltale.h:50` (`#define TT_LOC_PRIO 25`) |
| `OBD PID vin` / `OBD PID gps` (left rail `/dev/obd` list and compact laptop strip) | Replaces ambiguous `pid vin` / `pid gps` so OBD-II parameter IDs are distinct from QNX process IDs (`pid 4102`) |

### Automated X-ray Verification (mock on `PORT=8087`)

| Viewport | State | Doc Scroll | `.ll-xray-center` | `.ll-xray-right` | `tt_super FIFO 30` | In-car connector | `OBD PID` (no old `pid gps/vin`) | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `1920×1080` | Unfollow + Crash | `1920×1080` | `789/789` | `789/789` | yes | yes | yes (`oldPid=false`) | PASS |
| `1440×900` | Unfollow + Crash | `1440×900` | `558/558` | `558/558` | yes | yes | yes (`oldPid=false`) | PASS |
| `1920×1080` | Pending (held in `locd`) | `1920×1080` | `789/789` | `789/789` | yes | yes (active cyan) | yes (`oldPid=false`) | PASS |
| `1440×900` | Pending (held in `locd`) | `1440×900` | `558/558` | `558/558` | yes | yes (active cyan) | yes (`oldPid=false`) | PASS |

`npm run verify` also re-verified `[G2-D1]`: X-ray clean across all 11 widths (`1280`, `1366`, `1440`, `1521`, `1536`, `1600`, `1680`, `1728`, `1800`, `1880`, `1920` px).

## SHOULD 4 — `1920×720` Screen Fit

Added a dedicated `@media (max-height: 760px) and (min-width: 1200px)` block in `telltale/web/src/lampline.css` scoped strictly to `.ll-shell[data-view="driver"]`, so `1920×1080` and `1440×900` layouts are unaffected.

### `1920×720` Screen Measurements (every storyboard state, mock on `PORT=8087`)

| State | Doc Scroll | Left Bottom | Right Bottom | Footer Top..Bot | Column Clip | Result |
| --- | --- | --- | --- | --- | --- | --- |
| `sharing` | `1920×720` | `652` | `259` | `695..720` | `false/false` | PASS |
| `discovery` | `1920×720` | `652` | `494` | `695..720` | `false/false` | PASS |
| `discreet` | `1920×720` | `652` | `441` | `695..720` | `false/false` | PASS |
| `unfollow` | `1920×720` | `667` | `509` | `695..720` | `false/false` | PASS |
| `pending` (incl. mock car console) | `1920×720` | `649` | `637` | `695..720` | `false/false` | PASS |
| `crash` (SOS released) | `1920×720` | `667` | `520` | `695..720` | `false/false` | PASS |

### `1920×1080` & `1440×900` Non-Regression Measurements

| Viewport | `sharing` | `discovery` | `discreet` | `unfollow` | `crash` |
| --- | --- | --- | --- | --- | --- |
| `1920×1080` | `1920×1080` PASS | `1920×1080` PASS | `1920×1080` PASS | `1920×1080` PASS | `1920×1080` PASS |
| `1440×900` | `1440×900` PASS | `1440×900` PASS | `1440×900` PASS | `1440×900` PASS | `1440×900` PASS |

*(Note: in mock mode during `pending`, the mock-only `.ll-mock-console` strip adds ~54 px at `1920×1080` and `1440×900`, unchanged from `main`; on live QNX `source="qnx"`, `.ll-mock-console` is never rendered.)*

## Binding Rules & Verification Suite

- **Motion:** No new animations or idle motion added; existing one-shot `<= 300 ms` event-driven transitions and `prefers-reduced-motion` rules preserved.
- **Bundle size (`npm run build:release` with `TT_RELEASE=1`):**
  - `dist/index.html`: **181.36 kB raw / 44.03 kB gzip** (`<= 60 KB` gzip budget PASS).
  - Total `dist/` (incl. 5 self-hosted OFL fonts): `277.55 KB raw / 138.54 KB gzip` (`JS+CSS+HTML gzipped: 47.20 KB`).
- **`npm run typecheck`:** PASS (0 errors).
- **`npm run build:release`:** PASS (clean committed tree, `dist/index.html` 44.03 KB gzip).
- **`npm run verify`:** `=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===` (0 console errors, 0 page errors, 0 external requests, 31 storyboard screenshots verified).
- **`PORT=8087 node scripts/validate-contract.ts`:** `Total: 22 passed, 0 failed` (SSE `/api/events`: `62 passed, 0 failed`), followed by `git checkout -- telltale/contract/README.md`.

## Screenshots Captured

- `telltale/web/screenshots/should-1920x720-sharing.png`
- `telltale/web/screenshots/should-1920x720-discovery.png`
- `telltale/web/screenshots/should-1920x720-discreet.png`
- `telltale/web/screenshots/should-1920x720-unfollow.png`
- `telltale/web/screenshots/should-1920x720-pending.png`
- `telltale/web/screenshots/should-1920x720-crash.png`
- `telltale/web/screenshots/should-xray-unfollow-1920.png`
- `telltale/web/screenshots/should-xray-pending-1920.png`
- `telltale/web/screenshots/should-xray-unfollow-1440.png`

---

## SHOULD 5 — 390 px Screen Layout (`390×844`)

Implemented in a dedicated stylesheet `telltale/web/src/narrow.css` (imported from `telltale/web/src/main.tsx`, scoped strictly to `@media (max-width: 640px)`) plus a narrow-screen X-ray notice in `telltale/web/src/App.tsx` (`data-testid="xray-narrow-notice"`). Files under Kilo review from SHOULD 3–4 (`XrayView.tsx` and `lampline.css`) were left untouched.

### `390×844` Audit Measurements (every storyboard state, mock on `PORT=8087`)

| State | Doc Scroll (`W×H`) | No H-Scroll (`<= 390`) | Min Text `>= 12 px` | Controls Reachable & `>= 44 px` | Clipped Numbers | No `'phone'` Copy | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `sharing` | `390×2045` | yes | yes (0 violations) | `5/5` (`0` bad) | `0` | yes | PASS |
| `discovery` | `390×2441` | yes | yes (0 violations) | `7/7` (`0` bad) | `0` | yes | PASS |
| `discreet` | `390×2365` | yes | yes (0 violations) | `7/7` (`0` bad) | `0` | yes | PASS |
| `unfollow` | `390×2451` | yes | yes (0 violations) | `7/7` (`0` bad) | `0` | yes | PASS |
| `pending` (incl. mock car console) | `390×2671` | yes | yes (0 violations) | `10/10` (`0` bad) | `0` | yes | PASS |
| `crash` (SOS released) | `390×2363` | yes | yes (0 violations) | `7/7` (`0` bad) | `0` | yes | PASS |
| `xray-notice` (wider-screen notice + Back to Screen) | `390×844` | yes | yes (0 violations) | `3/3` (`0` bad) | `0` | yes | PASS |

- `Back to Screen` button (`data-testid="xray-narrow-back-btn"`): verified returning to Screen view (`PASS`).
- Console / page errors at `390×844`: `0`.

### Binding Rules & Verification Suite (SHOULD 5)

- **Motion:** No new animations or idle motion added; existing `prefers-reduced-motion` and `<= 300 ms` event-driven transitions preserved.
- **Bundle size (`npm run build:release` with `TT_RELEASE=1`):**
  - `dist/index.html`: **187.36 kB raw / 45.13 kB gzip** (`<= 60 KB` gzip budget PASS).
  - Total `dist/`: `283.41 KB raw / 139.62 KB gzip` (`JS+CSS+HTML gzipped: 48.28 KB`).
- **`npm run typecheck`:** PASS (0 errors).
- **`npm run build:release`:** PASS (clean committed tree).
- **`npm run verify`:** `=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===` (0 console errors, 0 page errors, 0 external requests, X-ray clean across all 11 widths, 31 storyboard screenshots verified).
- **`PORT=8087 node scripts/validate-contract.ts`:** `Total: 22 passed, 0 failed` (SSE `/api/events`: `62 passed, 0 failed`), followed by `git checkout -- telltale/contract/README.md`.

### SHOULD 5 Screenshots Captured

- `telltale/web/screenshots/should-390-sharing.png` & `should-390-sharing-full.png`
- `telltale/web/screenshots/should-390-discovery.png` & `should-390-discovery-full.png`
- `telltale/web/screenshots/should-390-discreet.png` & `should-390-discreet-full.png`
- `telltale/web/screenshots/should-390-unfollow.png` & `should-390-unfollow-full.png`
- `telltale/web/screenshots/should-390-pending.png` & `should-390-pending-full.png`
- `telltale/web/screenshots/should-390-crash.png` & `should-390-crash-full.png`
- `telltale/web/screenshots/should-390-xray.png` & `should-390-xray-full.png`

# T-WEB-1: dashboard v1 against the mock API

**Department:** Web · **Branch:** `tt/web` · **Worktree:** `../QNX-hackathon-worktrees/web`
**Read first:**
- `telltale/ARCHITECTURE.md`, especially §4 (API) and §6 (honest scope)
- `docs/strategy/telltale-brief.md` (story and video storyboard)

## Scope
1. `telltale/web/mock/server.ts`: a Node mock implementing every §4 endpoint and SSE event type, driven by a scripted scenario. The scenario walks the video storyboard: sharing → AI discovery → unfollow → non-compliant refusals → crash → guardian restart → ledger tamper. Use `npm run mock` with port 9090.
2. Dashboard (Vite + TypeScript; Preact allowed). It builds to static `dist/` that `tt_httpd` will serve, so use **relative URLs only**, no CDN at runtime, and no external map tiles.
   - **X-ray:** a stylized SVG car in the centre, with glowing animated flow lines to "Owner app / carmaker cloud", "Insurer", "Navigation (stays in car)" and "SOS". Each line's colour and thickness reflect precision and activity; it pulses on each `disclosure`, flashes red on each `refusal`, and goes dark when cut.
   - **Owner-app phone mock:** shows what the owner app sees (exact → city → "nothing new"), so the effect of Unfollow is visible.
   - **Telltale control:** hold-to-activate (2 s) Unfollow, plus a discreet toggle.
   - **Detections panel:** BLE tag and OBD device cards with trip counts; discreet wording plus a safety-plan hint.
   - **Receipts:** a ledger table with a "verify" button and a tamper demo showing the exact bad entry in red.
   - **SOS panel:** live coordinates after a crash, with `latency_us` labelled "emulated".
   - **Footer:** "BLE, OBD and GNSS are simulated · QEMU timings are emulated".
3. Design: a calm, trustworthy automotive HMI look (dark cabin theme, one accent colour, legible at video resolution 1920×1080). No brand marks. Accessible contrast. Original art only.

## Acceptance criteria
- [ ] W1: `npm ci && npm run build` succeeds; `dist/` works when served from any static server with the mock at the same origin
- [ ] W2: every §4 event type visibly changes the UI; nothing is hard-coded that should come from the API
- [ ] W3: the full storyboard scenario plays end to end from the mock with no console errors
- [ ] W4: the bundle is under 500 KB gzipped with no runtime network requests except same-origin `/api/*`
- [ ] W5: screenshots of each storyboard step are saved in `telltale/web/screenshots/` (Playwright or a manual browser capture)
- [ ] W6: honest-scope wording rules (§6) are respected in all UI text

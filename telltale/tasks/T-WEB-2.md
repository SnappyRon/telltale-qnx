# T-WEB-2: honest numbers + secure control requests (audit G0-03, web side of G0-04)

**Owner:** `tt-web-backup-impl-agy` (account 5). **Branch:** `tt/web` (worktree `QNX-hackathon-worktrees/web`). **Reviewer:** Kilo (later).
**Read first:**
- `docs/audits/AUDIT-G0-baseline.md` (G0-03, G0-04)
- `docs/audits/G0-actions.md`
- `telltale/ARCHITECTURE.md` §4, §6
- `telltale/tasks/T-CORE-2.md` (R1–R6, G0-04 entry)
- `telltale/web/HANDOFF.md`
- `telltale/reviews/T-WEB-1-r1.md`

## Captain contract decision (binding, additive)
- **D4.** `GET /api/state` gains the optional field `"source": "mock" | "qnx"`.
  - The mock returns `"mock"`; `tt_httpd` will return `"qnx"`.
  - The UI must handle a missing value as unknown and show no badge.

## Scope
1. **No constant may be presented as measured.**
   - In `mock/server.ts`, the crash `latency_us = 38` and the fixed guardian downtime must be clearly mock values: fix the comments, and use `"source":"mock"`.
   - When `source == "mock"`, the UI shows a visible but tasteful **"MOCK DATA"** badge in the top bar.
   - When the source is `qnx`, every timing value keeps its "(emulated)" label.
2. **Synthetic week.** `/api/history` returns `"synthetic": true` (R6), and the Detections panel labels it "synthetic week (simulated)".
3. **G0-04 web side.**
   - The dashboard's `POST /api/control` sends `Content-Type: application/json` and the header `X-Telltale-Driver: 1`.
   - The mock **enforces** the same rules as the real server will: 403 without them, or with a foreign `Origin`.
   - `unfollow_off` (re-enable sharing) asks for an in-car confirmation in the UI (the existing 2-second hold pattern is fine) before it sends.
4. Regenerate the screenshots (`npm run screenshots`). They will now show the MOCK badge, which is honest. Update `HANDOFF.md`.

## Acceptance criteria
- [ ] W7: `grep` finds no hard-coded latency or downtime described as measured; the MOCK badge is visible against the mock
- [ ] W8: the synthetic week is labelled in the API and the UI
- [ ] W9: control POSTs carry the JSON content type + `X-Telltale-Driver`; the mock rejects form-encoded, header-less and foreign-Origin requests with 403 (show `curl` evidence)
- [ ] W10: `npm ci && npm run build && npm run verify` pass with 0 console errors; bundle < 500 KB gz; no new dependencies unless MIT/BSD/Apache (update `THIRD_PARTY_NOTICES.md`)
- [ ] W11: no trademarks, no PII; honest-scope wording intact

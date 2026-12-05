# T-WEB-4: build the approved Lampline design (D.4)

**Owner:** `tt-web-impl-agy` (Agy account 1, Gemini). **Branch:** `tt/web` (worktree `QNX-hackathon-worktrees/web`). Before starting, `git merge main`.
**Reviewers:** `tt-web-rev-kilo` (code; text-level checks, never opens images) and `tt-uiux-rev-kilo` (visual; one half-size image per step). The Captain gives final visual approval from screenshots.
**Approval basis:** `docs/ops/DESIGN.md` decision log ("APPROVED WITH CONDITIONS", Dec 5).

**Design source of truth:**
- `telltale/design/DESIGN-SPEC.md` v0.3 (tokens, components, grids, motion, the U1 binding table, the per-finding resolutions);
- the renders in `telltale/design/screens/r3/` (19 boards);
- the artboard HTML in `/private/tmp/claude-501/-Users-ronalbert-Personal-Projects-QNX-hackathon/aa81768f-528a-4b28-9f09-53f572fc7fd3/scratchpad/telltale-canvas/project/*.dc.html` (read-only reference; the markup is static, so rebuild it as Preact components; don't copy `{{holes}}`).

**Data source of truth:** `telltale/contract/*.schema.json` + ARCHITECTURE §4 + decisions R1–R6, D3–D6 (`docs/architecture/CAPTAIN-DECISIONS-D0.md`). The live QNX server runs on target B at **http://localhost:9091** (`source:"qnx"`).

## Phase 1 (do first, commit, report)
1. **Shell:**
   - header geometry identical across views (88 px, 36 px padding);
   - telltale lamp row bound to state;
   - the **Driver | QNX X-ray** segmented toggle (keyboard `X`, `aria-pressed`), keeping the same moment across the switch;
   - MOCK DATA badge only when `source=="mock"` (D4).
2. **Driver view, all states:**
   - sharing, discovery, discreet, unfollow + proof card, pending (D6: `state.pending`, `mode_request` events, `cancel_request`; no countdown), crash/SOS;
   - in-car vs outside tiles;
   - recent records in plain words;
   - tracker alerts with the safety note and Review/Block;
   - **no** uids, pids, FIFO numbers, `/dev` paths or hashes.
3. **Conditions:**
   - **M1:** tracker status derived only from `ble.status`/`known`;
   - **M2:** no hollow band in the tiles;
   - **M3:** self-host the five OFL woff2 files, with no runtime Google Fonts request (offline QNX).
4. **Mock fixes** (they keep the mock truthful):
   - no `disclosure` events for navigation (INTERFACES S2);
   - `guardian_restart.mode_restored` is a mode string (R2);
   - D6 support;
   - receipts on the lease model (one per off-car recipient per 30 s, plus mode, mode-request and refusal-summary lines).

## Phase 2
5. **QNX X-ray view, all states:**
   - schematic with the gate verdicts (nav from `flows` counters, off-car flows from events);
   - accurate QNX callouts only (DESIGN-SPEC v0.3 list);
   - receipt chain;
   - live mode/OBD controls;
   - grouped demo fault controls;
   - laptop layouts at 1440 and 1280.
6. Motion: transform/opacity only, `prefers-reduced-motion` respected, packets once per event (no infinite loops).

## Acceptance criteria
- [ ] W16: `npm run contract` passes against the mock **and** against live QNX (`http://localhost:9091`), with 0 schema violations
- [ ] W17: `npm run verify` is extended for both views and the D6 pending flow; existing checks are only extended, never weakened; 0 console errors
- [ ] W18: JS+CSS < 150 KB gzipped (fonts excluded), no external network requests at runtime
- [ ] W19: screenshots of every state at 1920×1080 (plus 1440 and 1280 for Unfollow in both views) in `telltale/web/screenshots/`, matching the r3 renders in hierarchy and content (deviations listed in HANDOFF)
- [ ] W20: WCAG AA contrast, keyboard operation (`X` toggle, Unfollow controls, cancel), visible focus, never color alone
- [ ] W21: no trademarks or PII; honest-scope wording; synthetic data only

**Rules:** PORT=9095 for the mock (never 9090–9094). Commit after each step. Real output in HANDOFF.md. Never fabricate results. Quota is limited (shared account 1), so work at medium effort, avoid re-reading large files, and commit early.

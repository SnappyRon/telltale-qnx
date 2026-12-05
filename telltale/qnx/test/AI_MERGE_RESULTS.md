# tt/ai-merge: main + T-AI-1 (8cb4ebd), evidence on `72ec2ef`

- **Branch:** `tt/ai-merge` = `main` (`6bd937e`) + merge of `8cb4ebd` (T-AI-1 with the G3a fixes and the D7 amendment) + two follow-ups found by the live verify (below).
- **Builds:**
  - QNX: `make -C telltale/qnx clean all`, 29 commands, **0 diagnostics** (on `bd88980`; later commits change web and test files only);
  - web: `tsc --noEmit` clean and `npm run build` OK.
- **Target:** QNX target B, guarded (`target-b.env` by its absolute main-repo path, port 2223 asserted, SAFE lock held).

## Conflict resolution (union, nothing dropped)

| File | Resolution |
|---|---|
| `tt_httpd.c` (G1-01) | Keep T-AI-1's **fixed** Host allowlist. It refuses every Host that main's loopback check refused, plus loopback names on unlisted ports |
| `run_g1_actions.sh` | T-AI-1's checks (fixed list, `localhost:1`) + main's `127.0.0.2` check |
| `deploy.sh` | Test-list union (`run_ai.sh` added) |
| `validate-contract.ts` | main's T-WEB-4 structure (`CONTRACT_URL`, opt-in `CONTRACT_ALLOW_POST`) + the D7 checks: `/api/facts` and `/api/insights` GETs on every live run; the insight POSTs (accepted and rejected) only with `CONTRACT_ALLOW_POST=1` |

## Follow-ups found by the live run

1. **`verify-criteria.ts` W8 is now D7-aware (extended, not weakened).** The top-level history `synthetic` must be a boolean equal to "all records synthetic"; the mock must still say `true`.
2. **Web: `App.tsx` labels the history synthetic when ANY record is** (`historyHasSynthetic`, `types.ts`).
   - Before: the label keyed on the computed top-level flag, so live target B showed synthetic records **unlabelled**.
   - **For Web (T-WEB-5) review.**

## Results on `72ec2ef`

| Suite | Exit | Result |
|---|---|---|
| `deploy.sh` | exit=0 | |
| `run_ai.sh` (incl. the G3a adversarial cases) | exit=0 | A1–A6 PASS |
| `run_g1_actions.sh` | exit=0 | PASS |
| `run_c1.sh` (C1 → CORE3 → M1 → M2 devices) | exit=0 | PASS |
| `run_m2.sh` | exit=0 | PASS |
| `npm run contract` (mock) | exit=0 | Total: 17 passed, 0 failed |
| `npm run contract` (live B, `CONTRACT_ALLOW_POST=1`) | exit=0 | Total: 21 passed, 0 failed, incl. facts, insights and both insight POSTs |
| `npm run verify` (mock) | exit=0 | PASS |
| `npm run verify` (live B), first run | **exit=1** | Every functional check passed up to W3/W10, which saw **one console error, `net::ERR_CONNECTION_RESET`**. That is the documented QEMU user-mode forwarder reset (`M2_RESULTS.md` N2, G1-C5), not an application error. The check was kept strict |
| `npm run verify` (live B), re-run, same commit | **exit=0** | PASS |

## Open, for Web (T-WEB-5): an unrefereed number on screen (AUDIT G3a-08)

- The X-ray Detections panel showed "**504** overnight parked checks (7 nights)". That count is computed **in the browser** from `/api/history`, which includes every seeding's rows, while QNX's refereed F1 is **84** signed receipts.
- The audit already requires that every on-screen detection number comes from `/api/facts` or `/api/insights`.
- **Fix that before the video.**

```text
### suite=run_ai branch tt/ai-merge git 72ec2ef clean; target B (ssh 2223); 2026-12-05T11:13:09Z
PASS A1
PASS A2
PASS A3
PASS A4
PASS A5
PASS A6
T-AI-1 acceptance suite complete.
### exit=0

### suite=run_g1_actions branch tt/ai-merge git 72ec2ef clean; target B (ssh 2223); 2026-12-05T11:13:16Z
G1 actions checks complete.
### exit=0

### suite=run_c1 branch tt/ai-merge git 72ec2ef clean; target B (ssh 2223); 2026-12-05T11:13:20Z
10 blocked SOS unblock+disconnect cycles completed cleanly (SOS_WAITERS_MAX=8).
PASS A1
PASS A2
PASS A3
PASS A4
PASS A5
PASS A6
PASS A6 growth policy
M1 target checks complete.
M2 Parts C+D device checks complete.
T-CORE-3 acceptance suite complete.
C1 acceptance suite complete.
### exit=0

### suite=run_m2 branch tt/ai-merge git 72ec2ef clean; target B (ssh 2223); 2026-12-05T11:16:04Z
M2 + G1 target checks complete.
### exit=0

### suite=contract-mock branch tt/ai-merge git 72ec2ef clean; target B (ssh 2223); 2026-12-05T11:16:50Z
Total: 17 passed, 0 failed
### exit=0

### suite=contract-live branch tt/ai-merge git 72ec2ef clean; target B (ssh 2223); 2026-12-05T11:16:40Z
Total: 21 passed, 0 failed
### exit=0

### suite=verify-mock branch tt/ai-merge git 72ec2ef clean; target B (ssh 2223); 2026-12-05T11:16:19Z
[W8] /api/history returned synthetic=true
[W8] Detections panel synthetic label verified: "21 cloud checks · synthetic week (simulated)"
### exit=0

### suite=verify-live branch tt/ai-merge git 72ec2ef clean; target B (ssh 2223); 2026-12-05T11:16:29Z
[W8] /api/history returned synthetic=false
[W8] Detections panel synthetic label verified: "504 overnight parked checks (7 nights) · synthetic week (simulated)"
Failed to load resource: net::ERR_CONNECTION_RESET
### exit=1

### suite=verify-live (re-run) git 72ec2ef clean; 2026-12-05T11:17:27Z
[W8] /api/history returned synthetic=false
[W8] Detections panel synthetic label verified: "504 overnight parked checks (7 nights) · synthetic week (simulated)"
### exit=0

```

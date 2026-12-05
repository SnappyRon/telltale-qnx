# T-WEB-5 results: "QNX referees the AI", made visible

- **Implementer:** `tt-uiux-design-claude` (the design department's backup builder, per `docs/ops/DESIGN.md`)
- **Branch:** `tt/web` in `QNX-hackathon-worktrees/web`. `main` was merged at `1f40eee`, then at `8b23f4b` (cf69c9d line: C5 + the allow-list referee).
- **Contract:** D7 + the D7 amendment (`docs/architecture/CAPTAIN-DECISIONS-D0.md`), `telltale/contract/*.schema.json`, G3a-10, R3-05.
- **Rule:** all output below is real and unedited (trimmed only where marked).

## What was built

| Item | Where |
|---|---|
| **Driver insight card**: plain words; source label "Explained by AI · checked by your car" or "Rule-based summary"; "synthetic demo week" when `synthetic`; "Show evidence" opens the receipt range and evidence type | `src/components/AiInsights.tsx` `DriverInsightCard`, `src/insights.ts` `pickDriverInsight` |
| Overnight-polling (F1) insight shown inline in the discovery alert, replacing the browser-worded F1 row | `src/components/DriverView.tsx` |
| Insights whose text contains an engineering identifier (e.g. rules R3 "uid 271") never reach the Driver view | `insights.ts` `DRIVER_FORBIDDEN_ENGINEERING` |
| **X-ray trust flow**: `tt_detect facts (counts only) → AI wording → QNX referee → shown / rejected`, with the approved line "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown." | `AiInsights.tsx` `XrayRefereeBand` |
| **Live rejection**: the posted text struck through, every referee reason, verdict time, "never shown". Rejections from other writers (SSE `refusal {client:"ai", reason:"insight-rejected", count}`) show their count | `XrayRefereeBand`, `App.tsx` |
| **Provenance on every accepted insight**: id, fact ids, receipt range, chain head, synthetic, stale | `XrayRefereeBand` (`provenanceText`) |
| **Facts panel** (stage 1, counts only) replaces the browser-computed history panel (`historyAnalysis` counts retired, G3a-10) | `AiInsights.tsx` `XrayFactsPanel` |
| **"Try a bad AI answer"**: an X-ray demo control in the INJECT group. It POSTs `BAD_AI_ANSWER_TEMPLATE` to `/api/insights` (mock and QNX alike) | `XrayView.tsx`, `types.ts`, `App.tsx` `handleBadAiAnswer` |
| **OBD unblock pending (G1-C6)**: `{ok, pending}` + SSE `obd_request`. X-ray: "HELD IN LOCD · needs the uid 205 confirm". Driver: "Unblock requested · confirm on the car console" | `App.tsx`, `XrayView.tsx`, `DriverView.tsx` |
| **Data rules**: every count comes from `GET /api/facts`; insight text comes only from `GET /api/insights`; SSE `fact`/`insight` only trigger a refetch (G3a-10); insight and reason strings are plain Preact text children, with no `innerHTML` anywhere (R3-05) | `App.tsx` `syncD7`, `api.ts` |
| **Mock D7**: `GET /api/facts`, `GET /api/insights`, `POST /api/insights` (G0-04 gate, 200/422), SSE `fact`/`insight`/`obd_request`, coalesced AI refusals, a seeded synthetic week of real signed receipts (so provenance points at real `/api/ledger` rows), and the R1–R3 rules | `mock/d7.ts`, `mock/server.ts` |
| **Mock referee**: a port of `detect.c`'s allow-list referee. It reads `qnx/src/vocab.h` at startup, so it cannot drift from QNX. Same placeholders and units, reason strings and labels | `mock/d7.ts` `referee` |
| **Fixes found on the way** (pre-existing): the laptop X-ray wrapped a 5th receipt ticket onto a 2nd row; "Chain verified · N entries" went stale after the ledger grew (it now re-verifies when F1 moves) | `lampline.css`, `App.tsx` |
| `contract/refusal.schema.json`: adds `insight-rejected` + `count` (emitted by `detect.c` per D7; the schema had not been updated) | additive |

## Commits

`f9ad29b` (mock D7) → `8a6cbec` (UI WIP) → `82cbb7a` (merge main) → `352b533` (allow-list mock + layout) → `6428e31` (tests, contract, screenshots) → this file.

## Mock results (no QNX target): exit codes and output

### `npx tsc --noEmit && npm run build` → exit 0
```text
dist/index.html  142.52 kB │ gzip: 34.54 kB
✓ built in 129ms
```
JS+CSS+HTML is **34.01 KB gzipped** in one file (limit 150 KB), measured by verify W18.

### `npm run contract` (in-process mock; PORT=9195 is unused because it binds an ephemeral port) → exit 0
```text
=== CONTRACT VALIDATION SUMMARY ===
  ✓ GET /api/state
  ✓ GET /api/ledger
  ✓ GET /api/ledger/verify
  ✓ GET /api/history
  ✓ GET /api/facts
  ✓ GET /api/insights
  ✓ POST /api/insights (accepted)
  ✓ POST /api/insights (rejected)
  ✓ POST /api/control (unfollow_on)
  ✓ POST /api/control (unfollow_off)
  ✓ POST /api/control (cancel_request)
  ✓ POST /api/control (unfollow_discreet)
  ✓ POST /api/control (cancel_request)
  ✓ POST /api/control (crash)
  ✓ POST /api/control (kill_guardian)
  ✓ POST /api/control (cloud_noncompliant_on)
  ✓ POST /api/control (obd_block)
  ✓ POST /api/control (obd_unblock)
  ✓ POST /api/control (tamper_demo)
  ✓ POST /api/control (reset_demo)
  ✓ SSE /api/events

Total: 21 passed, 0 failed
```

### `npm run verify` (in-process mock) → exit 0
The `[telltale-mock] 403` lines from W9 are omitted.
```text
=== Verifying T-WEB-4/T-WEB-5 Acceptance Criteria (W1–W27) [in-process mock] ===
[W4/W10/W18] dist/ total raw: 230.87 KB, total gzipped: 125.35 KB (limit 500 KB), JS+CSS+HTML gzipped: 34.01 KB (W18 limit: 150 KB)
[M3/W22] 5 self-hosted OFL woff2 fonts + single-file inlined dist/index.html verified.
[W7] Zero "measured" claims found in mock/ or src/.
[W12] Proof card and API "proof" absent in sharing mode.
[W8] /api/history returned synthetic=true
[M1/M2] Driver view state, non-hollow tiles, and zero engineering identifiers verified.
[W7] Topbar badge verified: "MOCK DATA"
[F-04/W17/W20] Shared 88px TopBar geometry identical across X toggle (Δx=0, Δh=0).
[W8] Detections panel synthetic label verified: "signed ledger · synthetic week (simulated)"
[W2/W3] Final Unfollow lamp: "UNFOLLOWOn"
[W2/W7/W13] SOS guardian latency label: "38 µs (mock)"
[D3/W13] SOS e2e latency label: "112 µs (mock)"
[W2/W7] Guardian downtime label: "14 ms (mock)"
[W2/W3] Ledger verify badge: "⚗ Copy: edit caught at #2✓ Live chain: 59 entries intact"
[F-12/W12] Copy-test caught while live Receipts lamp stayed Verified.
[W12] Proof card intact verified ✓ (DOM(refused=8, cloud=0) vs API before={"since_seq":57,"since_ts_ms":1796477046858,"refused":9,"cloud_disclosures":0,"verified":true} after={"since_seq":57,"since_ts_ms":1796477046858,"refused":9,"cloud_disclosures":0,"verified":true}; page state polls so far=1)
[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin, spoofed Host).
[D6/W17] Driver pending loosening (unfollow_off -> held -> cancel_request -> cleared) verified.
[D4] Missing "source" in /api/state handled as unknown with no badge.
[W13] source="qnx" "(emulated)" label + missing e2e_latency_us handled gracefully.
[W23] Driver insight I1 (ai) "Explained by AI · checked by your car" + synthetic demo week; evidence #5-#51; 0 engineering identifiers.
[W25] 4/4 accepted insights shown in the X-ray, each with fact ids, receipt range and chain head.
[W24] Rejected live: "Your car was checked 52 times overnight, on four nights." struck through with 3 referee reasons (number '52' is not from a fact (use a placeholder) | word 'times' is not in the allowed vocabulary | word 'four' is not in the allowed vocabulary).
[R3-05] "<b>x</b>" insight text shown literally in X-ray and Driver; 0 elements injected; no innerHTML in src/.
[W26] OBD unblock held: {ok,pending}; device stays blocked; X-ray "held in locd" + Driver "Unblock requested · confirm on the car console".
[W4/W18] Runtime requests strictly same-origin /api/* + self-hosted fonts (72 requests, 0 external)
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
[W6/W10/W11/W21] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.
[W5/W19] All 31 screenshots verified.
[W27] Bundle (W18 < 150 KB gz, single file), no external requests (W4) and 0 console errors (W3) re-checked with the D7 UI; contract: npm run contract.
=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===
```

### How the verify suite was extended (nothing was removed or relaxed)
- **New checks:** W23, W24, W25, W26, W27 and R3-05 (above), plus 5 new screenshots in the W5/W19 list.
- **One precise exemption in W3.** Chromium logs every 4xx response as a console error. The referee's **contractual 422** for the deliberate bad answer (URL ending `/api/insights`, text "status of 422") is counted instead of failing W3, and W24 then **asserts** that the 422 happened. Every other console error still fails W3.
- **W4 bookkeeping.** The T-WEB-5 block reloads the page, so it pauses request recording during its own document loads, exactly as the initial load already does. All runtime `/api/*` requests are still checked (72 requests, 0 external).

### Layout (scroll height probe, `document.documentElement.scrollHeight`)

| | main (before) | T-WEB-5 |
|---|---|---|
| Driver 1920, all states | 1080 | 1080 |
| X-ray 1920, all states incl. rejection and OBD held | 1080 | **1080** |
| Driver Discovery 1440 / 1280 | 900 / 843 | 900 / 832 |
| X-ray 1440 (insights / rejection shown) | 1127 | 988 / 1085 |
| X-ray 1280 (insights / rejection shown) | 1163 | 1056 / 1153 |

- **1920:** both views fit in every state.
- **Laptop X-ray:** it already overflowed on `main` and is now shorter than before, but it **still overflows** (see open issues). At laptop widths the band shows only the rejection; the accepted list and flow are 1920 only.

## Screenshots (regenerated with `npm run screenshots`, 0 console errors)
- **All screenshots:** `telltale/web/screenshots/*.png` (31 files; the 26 existing ones regenerated, 5 new).
- **Copies for the design department:** `telltale/design/screens/build/`, which holds:
  - Driver-Discovery, Driver-Insight-Evidence, Driver-Unfollow, Driver-ObdUnblockHeld, Driver-Unfollow-1440, Driver-Unfollow-1280;
  - Xray-Insights, Xray-AiRejected, Xray-ObdUnblockHeld, Xray-Unfollow, Xray-Unfollow-1440, Xray-Unfollow-1280, Xray-CrashSOS.
- **Like all mock screenshots** (G0-03), these show the `MOCK DATA` badge and are not for the README or video.

## Live QNX (target B): run under the safe lock + target guard

- **Lock:** waited for `tt-ai-explainer-kilo`, then held `~/qnx-targets/qemu-aarch64le-b/LOCK` as `tt-uiux-design-claude`.
- **Target guard:** `target-b.env` sourced by its absolute main-repo path, with ports 2223/9091 asserted.
- **Code:** the QNX binaries were built from this branch (`main` merged) and deployed with `telltale/qnx/deploy.sh`.
- **Timings are emulated** (QEMU).

### Run 1 (`tools/qnx-docker.sh 'make -C telltale/qnx'`, deploy, contract, verify)
```text
### git 7150e94 0 dirty; target B ssh 2223 http 9091; 2026-12-05T13:48:35Z
qnx build exit=0
deploy exit=0
contract-live exit=0
verify-live exit=1
```

### `CONTRACT_URL=http://localhost:9091 CONTRACT_ALLOW_POST=1 node scripts/validate-contract.ts` → exit 0
```text
=== CONTRACT VALIDATION SUMMARY ===
  ✓ GET /api/state
  ✓ GET /api/ledger
  ✓ GET /api/ledger/verify
  ✓ GET /api/history
  ✓ GET /api/facts
  ✓ GET /api/insights
  ✓ POST /api/insights (accepted)
  ✓ POST /api/insights (rejected)
  ✓ POST /api/control (unfollow_on)
  ✓ POST /api/control (unfollow_off)
  ✓ POST /api/control (cancel_request)
  ✓ POST /api/control (unfollow_discreet)
  ✓ POST /api/control (cancel_request)
  ✓ POST /api/control (crash)
  ✓ POST /api/control (kill_guardian)
  ✓ POST /api/control (cloud_noncompliant_on)
  ✓ POST /api/control (obd_block)
  ✓ POST /api/control (obd_unblock)
  ✓ POST /api/control (tamper_demo)
  ✓ POST /api/control (reset_demo)
  ✓ SSE /api/events

Total: 21 passed, 0 failed
```

### `VERIFY_URL=http://localhost:9091 node scripts/verify-criteria.ts`, run 1 → exit 1
Every functional check passed, including W23–W26 and R3-05. Run 1 failed only at **W3/W10**, on two `net::ERR_CONNECTION_RESET` console errors. This is the QEMU user-mode forwarder reset (`qnx/test/M2_RESULTS.md` N2), the same class `AI_R2_RESULTS.md` records. **W3 stays strict**, so the suite was re-run once under the lock. Run 1 output (W9 403 lines omitted):
```text
=== Verifying T-WEB-4/T-WEB-5 Acceptance Criteria (W1–W27) [http://localhost:9091] ===
[W4/W10/W18] dist/ total raw: 230.87 KB, total gzipped: 125.35 KB (limit 500 KB), JS+CSS+HTML gzipped: 34.01 KB (W18 limit: 150 KB)
[M3/W22] 5 self-hosted OFL woff2 fonts + single-file inlined dist/index.html verified.
[W7] Zero "measured" claims found in mock/ or src/.
[W12] Proof card and API "proof" absent in sharing mode.
[W8] /api/history returned synthetic=false
[M1/M2] Driver view state, non-hollow tiles, and zero engineering identifiers verified.
[F-04/W17/W20] Shared 88px TopBar geometry identical across X toggle (Δx=0, Δh=0).
[W8] Detections panel synthetic label verified: "signed ledger · synthetic week (simulated)"
[W2/W3] Final Unfollow lamp: "UNFOLLOWOn"
[W2/W7/W13] SOS guardian latency label: "96 µs (emulated)"
[D3/W13] SOS e2e latency label: "303 µs (emulated)"
[W2/W7] Guardian downtime label: "57 ms (emulated)"
[W2/W3] Ledger verify badge: "⚗ Copy: edit caught at #1758✓ Live chain: 1755 entries intact"
[F-12/W12] Copy-test caught while live Receipts lamp stayed Verified.
[W12] Proof card intact verified ✓ (DOM(refused=23, cloud=0) vs API before={"since_seq":1755,"since_ts_ms":1796478550062,"refused":28,"cloud_disclosures":0,"verified":true} after={"since_seq":1755,"since_ts_ms":1796478550062,"refused":28,"cloud_disclosures":0,"verified":true}; page state polls so far=1)
[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin, spoofed Host).
[C1/D6/W12] Live in-car console confirm (ttctl uid 205) -> Sharing + Proof card hidden verified.
[D6/W17] Driver pending loosening (unfollow_off -> held -> cancel_request -> cleared) verified.
[D4] Missing "source" in /api/state handled as unknown with no badge.
[W13] source="qnx" "(emulated)" label + missing e2e_latency_us handled gracefully.
[W23] Driver insight I1 (ai) "Explained by AI · checked by your car" + synthetic demo week; evidence #101-#192; 0 engineering identifiers.
[W25] 4/4 accepted insights shown in the X-ray, each with fact ids, receipt range and chain head.
[W24] Rejected live: "Your car was checked 52 times overnight, on four nights." struck through with 3 referee reasons (number '52' is not from a fact (use a placeholder) | word 'times' is not in the allowed vocabulary | word 'four' is not in the allowed vocabulary).
[R3-05] "<b>x</b>" insight text shown literally in X-ray and Driver; 0 elements injected; no innerHTML in src/.
[W26] OBD unblock held: {ok,pending}; device stays blocked; X-ray "held in locd" + Driver "Unblock requested · confirm on the car console".
[W4/W18] Runtime requests strictly same-origin /api/* + self-hosted fonts (98 requests, 0 external)
Error: W3/W10 FAIL: Console errors recorded:
Failed to load resource: net::ERR_CONNECTION_RESET
Failed to load resource: net::ERR_CONNECTION_RESET
    at main (file:///Users/ronalbert/Personal%20Projects/QNX-hackathon-worktrees/web/telltale/web/scripts/verify-criteria.ts:921:13)
```

### Re-run under the lock → exit 0
```text
=== Verifying T-WEB-4/T-WEB-5 Acceptance Criteria (W1–W27) [http://localhost:9091] ===
[W4/W10/W18] dist/ total raw: 230.87 KB, total gzipped: 125.35 KB (limit 500 KB), JS+CSS+HTML gzipped: 34.01 KB (W18 limit: 150 KB)
[M3/W22] 5 self-hosted OFL woff2 fonts + single-file inlined dist/index.html verified.
[W7] Zero "measured" claims found in mock/ or src/.
[W12] Proof card and API "proof" absent in sharing mode.
[W8] /api/history returned synthetic=false
[M1/M2] Driver view state, non-hollow tiles, and zero engineering identifiers verified.
[F-04/W17/W20] Shared 88px TopBar geometry identical across X toggle (Δx=0, Δh=0).
[W8] Detections panel synthetic label verified: "signed ledger · synthetic week (simulated)"
[W2/W3] Final Unfollow lamp: "UNFOLLOWOn"
[W2/W7/W13] SOS guardian latency label: "110 µs (emulated)"
[D3/W13] SOS e2e latency label: "417 µs (emulated)"
[W2/W7] Guardian downtime label: "67 ms (emulated)"
[W2/W3] Ledger verify badge: "⚗ Copy: edit caught at #1784✓ Live chain: 1779 entries intact"
[F-12/W12] Copy-test caught while live Receipts lamp stayed Verified.
[W12] Proof card intact verified ✓ (DOM(refused=23, cloud=0) vs API before={"since_seq":1781,"since_ts_ms":1796478582185,"refused":28,"cloud_disclosures":0,"verified":true} after={"since_seq":1781,"since_ts_ms":1796478582185,"refused":28,"cloud_disclosures":0,"verified":true}; page state polls so far=1)
[W9] POST /api/control 403 rejections verified (form-encoded, headerless, foreign/null Origin, spoofed Host).
[C1/D6/W12] Live in-car console confirm (ttctl uid 205) -> Sharing + Proof card hidden verified.
[D6/W17] Driver pending loosening (unfollow_off -> held -> cancel_request -> cleared) verified.
[D4] Missing "source" in /api/state handled as unknown with no badge.
[W13] source="qnx" "(emulated)" label + missing e2e_latency_us handled gracefully.
[W23] Driver insight I1 (ai) "Explained by AI · checked by your car" + synthetic demo week; evidence #101-#192; 0 engineering identifiers.
[W25] 4/4 accepted insights shown in the X-ray, each with fact ids, receipt range and chain head.
[W24] Rejected live: "Your car was checked 52 times overnight, on four nights." struck through with 3 referee reasons (number '52' is not from a fact (use a placeholder) | word 'times' is not in the allowed vocabulary | word 'four' is not in the allowed vocabulary).
[R3-05] "<b>x</b>" insight text shown literally in X-ray and Driver; 0 elements injected; no innerHTML in src/.
[W26] OBD unblock held: {ok,pending}; device stays blocked; X-ray "held in locd" + Driver "Unblock requested · confirm on the car console".
[W4/W18] Runtime requests strictly same-origin /api/* + self-hosted fonts (87 requests, 0 external)
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
[W6/W10/W11/W21] Honest-scope footer, brand-free UI compliance, and THIRD_PARTY_NOTICES.md verified.
[W5/W19] All 31 screenshots verified.
[W27] Bundle (W18 < 150 KB gz, single file), no external requests (W4) and 0 console errors (W3) re-checked with the D7 UI; contract: npm run contract.
=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===
```

## Open issues

1. **Core: the SSE `insight` event lacks `evidence`.** `detect.c` `emit_insight` sends `id, source, facts, synthetic, text, ts_ms`, but `contract/insight.schema.json` requires `evidence` (D7 amendment). The live contract passed only because no `insight` event fell inside its SSE window. The mock sends `evidence`.
2. **Laptop X-ray still overflows vertically** (1440: 988–1085 px; 1280: 1056–1153 px). This is pre-existing on `main` (1127 / 1163), and T-WEB-5 reduced it. The X-ray at 1920 and the Driver view fit.
3. **The 1920 X-ray legend was traded for the referee band** (the legend was already hidden at laptop sizes). The ledger strip shows 5 tickets with the ticket header on one line.
4. **Allow-list wording.** On screen it says "fixed vocabulary check" (the approved line). It is now true on `main` (`vocab.h`, ADR-0021), and the mock reads the same `vocab.h`.
5. **OBD unblock commit path.** The mock has no console, so a held unblock expires after 15 s there. On QNX, `ttctl confirm` (uid 205) commits it. W26 checks the held state, not the commit.

## Visual review r1 fixes (`telltale/reviews/T-WEB-5-visual-r1.md`)

| Finding | Fix |
|---|---|
| **F-1** (MUST): rejection reasons truncated mid-word | The rejected column is wider (body 1.25fr / 1fr). Reasons wrap and are never ellipsized; fonts are unchanged (13 px mono, the spec minimum). At 1920 all three reasons and the struck text fit on single lines. **W24 now also fails if any reason or the struck text is clipped.** The X-ray stays 1080 px tall |
| **F-2** (SHOULD): accepted texts end in "…" | Four full referee texts (150–185 characters each) do not fit beside the flow at 1920. So each accepted row's text is now a button (`aria-expanded`) that expands to the **full** text. While a rejection card is shown, the newest AI row expands by itself, because that column already has the card's height. Expanding a row in the other states folds the pipeline row, so the page stays 1080 px tall (probed: R1, R2, R3 and I1 expanded each give `scrollHeight 1080`). Provenance (ids, receipts, head) was already shown in full |
| **F-3** (INFO): faint struck line | The struck text is now text-1 at weight 500 with a 2.5 px red strike |

### `npm run verify` (in-process mock) after the fixes → exit 0
Trimmed to the T-WEB-5 lines; every other line is unchanged from the run above.
```text
[W24] Rejected live: "Your car was checked 52 times overnight, on four nights." struck through with 3 referee reasons (number '52' is not from a fact (use a placeholder) | word 'times' is not in the allowed vocabulary | word 'four' is not in the allowed vocabulary); none truncated (F-1).
[R3-05] "<b>x</b>" insight text shown literally in X-ray and Driver; 0 elements injected; no innerHTML in src/.
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===
```
The bundle is now 34.27 KB gzipped (single file). The screenshots were regenerated with 0 console errors and copied to `telltale/design/screens/build/` in this worktree and in the main repo. This was a layout-only change, so there was no live QNX re-run.

## D8: in-car confirm framing (wording and labels only; no behaviour change)
- **Toggle:** "Screen | QNX X-ray" (with an aria label). The footer note reads "Screen: the driver's display or phone (simulated in a browser)".
- **Pending sub-line** (shown whenever a loosening is held, including while SOS is active): "Turning tracking back on needs the in-car button, so it can't be done through the car's app or web service."
- **Pending body:** "Press the in-car confirm button to resume. Until then Unfollow stays on." Plus "Demo: the QNX console stands in for the in-car button."
- **OBD unblock:** the same rule and words, adapted.
- **Loosening mode buttons:** a lock glyph and the tooltip "Needs the in-car button".
- **Signed records:** "(awaiting the in-car button)".
- **Verify extended:**
  - a new [D8] check (toggle label, footer note, sub-line, body, demo line, tooltip);
  - W26 asserts the new OBD wording;
  - FORBIDDEN_PATTERNS now includes "physical button", "only the driver" and "coercion".

`npm run verify` (mock) → exit 0:
```text
[W4/W10/W18] dist/ total raw: 232.97 KB, total gzipped: 125.89 KB (limit 500 KB), JS+CSS+HTML gzipped: 34.54 KB (W18 limit: 150 KB)
[D8] Screen toggle + footer note; pending sub-line, body and demo note; in-car tooltip verified.
[W4/W18] Runtime requests strictly same-origin /api/* + self-hosted fonts (67 requests, 0 external)
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===
```
The screenshots were regenerated (0 console errors) and copied to `telltale/design/screens/build/` here and in the main repo.

## CONFIRM-WORKFLOW Web gaps (Deputy §3–§6) + the Auditor's errata

| Gap | Done |
|---|---|
| **M-1 mock car console** | Rendered only when `source === "mock"` and a request is held, labelled **MOCK** · "In-car button (mock car console)" · "Not QNX: on real QNX this is `ttctl confirm` on the QNX console". It posts to `POST /mock/in-car-confirm`, never `/api/*`. "Press in-car confirm (uid 205)" commits (`in-car\|mode-confirm` or `in-car\|obd-unblock-confirm`). "Confirm as uid 200 (screen service)" is refused as `locd` refuses it: EACCES, one signed `uid-200\|confirm-refused` per request, and `refusal{client:"uid-200", reason:"not-in-car"}` on every attempt, shown as a red chip in the X-ray. While a request is held on the mock, the pending panel adds "Mock data: no QNX console is connected." |
| M-1 guard | The verify step and the contract (external targets) require `tt_httpd` to answer **404** for `/mock/in-car-confirm`. Verify also checks the strip never renders with `source="qnx"`. *The live 404 check was not run in this step* (layout and wording only, no target needed); it runs automatically with `VERIFY_URL` / `CONTRACT_URL` |
| **W-3 expiry** | `mode_request` / `obd_request` `expired` → a 4 s notice, "Request expired. Nothing changed." (no countdown, no nag) |
| **W-4 EBUSY** | One held request at a time. `tt_httpd` reports `locd`'s EBUSY as HTTP 500 "Control action failed" (the mock does the same). When this screen knows another request is held, it says "Another request is waiting for the in-car button." *Suggestion for Core: a 409 with `"error":"busy"` would let the UI say it from the answer itself* |
| **W-5 restart** | `guardian_restart` clears the pending panel and the held OBD unblock, then resyncs `/api/state`. Mock (per the errata): a held **mode** request is expired (`guardian\|mode-expired` + `mode_request expired`); a held **OBD unblock** is dropped with no outcome (fail-closed) |
| Contract | `refusal.schema.json` now allows `not-in-car` (emitted by `locd` `log_confirm_refusal`), an additive change |
| **Errata wording** | "…so it can't be done through the car's app or web service" replaces "from a phone or the internet" everywhere: Screen sub-line, OBD variant, verify, DESIGN-SPEC §5a. Root (e.g. SSH as root) is trusted and can confirm |
| Never-claim sweep | Verify now also fails on "no one can", "impossible to", "root access" and "phone or the internet", on top of "physical button", "only the driver" and "coercion" |

### Exemptions (narrow and asserted, like the 422)
- **W-4:** the EBUSY step expects one HTTP 500 from `/api/control`. Only during that step is that network log counted instead of failing W3, and the step asserts it happened.
- **W4:** the mock-only route `/mock/in-car-confirm` is an allowed runtime request on the mock only. It is never requested against QNX, because the strip needs `source="mock"`.

### Results (mock)
- `npm run contract` (in-process mock on 9195) → exit 0, **21 passed, 0 failed**.
- `npm run verify` → exit 0:
```text
[W4/W10/W18] dist/ total raw: 238.13 KB, total gzipped: 127.21 KB (limit 500 KB), JS+CSS+HTML gzipped: 35.86 KB (W18 limit: 150 KB)
[D8] Screen toggle + footer note; pending sub-line, body and demo note; in-car tooltip verified.
[M-1] Mock car console (MOCK, not QNX): uid 200 refused + signed + X-ray EACCES chip; uid 205 confirm -> Sharing + in-car|mode-confirm.
[W-5] Guardian restart: the held mode request ended (expired, as locd signs it); the pending panel cleared; mode restored (unfollow).
[W-4] EBUSY (one held request at a time): "Another request is waiting for the in-car button." Nothing changed.
[W-3] Expiry: "Request expired. Nothing changed." (4 s, no countdown); the pending panel cleared; still Unfollow.
[M-1] source="qnx": the mock car console is never rendered. Live 404 for /mock/* runs with VERIFY_URL.
[W4/W18] Runtime requests strictly same-origin /api/* + self-hosted fonts (153 requests, 0 external)
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===
```
- **Screenshots:** regenerated (0 console errors). Driver-Pending shows the mock car console in the free band under the mode control. Copied to `telltale/design/screens/build/` here and in the main repo.

### Process note
An earlier cleanup of mine (`pkill -f mock/server.ts`) also stopped the Operator's mock on 8080. From now on I stop only my own servers, by port (9198/9195), and never 8080.

## G2 dashboard defects (live G2 run, `telltale/qnx/test/G2_RESULTS.md`)

| # | Fix | Check |
|---|---|---|
| **G2-D1** (MAJOR) | The three-column X-ray needs about 1,780 px, so the compact X-ray layout (status strip + schematic + right rail) now applies below **1800 px** instead of 1520 px. The X-ray-only rules (referee band, 4-ticket cap) moved with it. The Screen rules stay at 1520. At 1280 the boundary tag is narrower (it crossed the rail by 18 px) | **[G2-D1]**: no center text under the right rail and no horizontal scroll at 1280, 1366, 1440, 1521, 1536, 1600, 1680, 1728, 1800, 1880 and 1920 px |
| **G2-D2** (MAJOR) | The X-ray headline picks the **newest moment**: tamper test (60 s), AI rejection (20 s), guardian restart (60 s) or crash (while SOS is released), each by browser arrival time. The tamper headline no longer outranks the others | **[G2-D2]**: tamper → bad AI → crash → kill guardian; each headline appears in turn |
| **G2-D3** (MINOR) | Moments are cleared from shared state, not only by a local Reset click: SOS released → armed, a lower restart count, a new signed `driver\|demo-reset` receipt, or a ledger that went back (the mock re-seeds) | **[G2-D3]**: a reset sent outside the browser clears the tamper, crash, restart and rejection moments |
| **G2-D4** (MINOR) | SSE `obd`/`ble` events no longer **append** entries for unknown keys (`ble_sim` rotates tag addresses, which inflated the lamp until the next poll). They update only entries `/api/state` already lists, then refetch `/api/state` | **[G2-D4]**: the Trackers lamp equals the `/api/state` flagged count (8 samples, both views) |
| **G2-D6** (NIT) | The restart steps form a 2×2 grid when the right rail is narrow (≤1799 px) | screenshots `Xray-GuardianRestart-1600/-1440.png` |

**Harness fix:** Playwright's `waitForFunction(fn, arg, options)` takes the options third. Ten of my calls passed `{timeout}` as `arg`, so they used the 30 s default. They now pass `undefined` first, so the stated timeouts apply.

### Results (mock)
- `npm run contract` (in-process mock, 9195) → exit 0, **21 passed, 0 failed**.
- `npm run verify` → exit 0. All W1–W27, D8, R3-05 and CONFIRM-WORKFLOW checks pass, plus:
```text
[G2-D4] Trackers lamp equals the /api/state flagged count (8 samples, both views).
[G2-D1] X-ray clean at 1280, 1366, 1440, 1521, 1536, 1600, 1680, 1728, 1800, 1880 and 1920 px.
[G2-D2] Newest moment wins the headline: tamper -> AI rejected -> crash -> restart ("The guardian was killed and came back wi…").
[G2-D3] Reset sent outside this browser cleared the tamper/crash/restart/rejection moments ("Location flows through /dev/location wit…").
[W3/W10] 0 console errors and 0 page errors across full scenario + controls.
=== ALL ACCEPTANCE CRITERIA (W1–W27) PASSED ===
```
- **Screenshots:** regenerated (0 console errors). Copied to `telltale/design/screens/build/` here and in the main repo, with `Xray-GuardianRestart-1600.png` and `-1440.png` added.

### Live check (target A): not run
On Dec 6, 2026, target A's lock (`~/qnx-targets/qemu-aarch64le/LOCK`) was held by `tt-qnx-principal-claude`, and QEMU (PID 28242) was serving 2222/9090. A was not free, so G2-D1/D2 have **not** been checked live. To run it once A is free: take the lock, check `QNX_SSH_PORT=2222`, deploy, then `VERIFY_URL=http://localhost:9090 node scripts/verify-criteria.ts`. That verify includes [G2-D1]/[G2-D2] and the `/mock/*` 404 check.

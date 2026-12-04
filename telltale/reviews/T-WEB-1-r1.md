# T-WEB-1 review, round 1 — Web dashboard v1 against the mock API

**Reviewer:** tt-web-rev-kilo (independent; did not edit implementer code)
**Under review:** branch `tt/web`, commit `fa0dc16` ("Web M1: compliance edits, handoff, notices, storyboard screenshots"), worktree `QNX-hackathon-worktrees/web`
**Reviewed:** Dec 4–5, 2026 · **Handoff doc:** `telltale/web/HANDOFF.md` · **Plan:** `telltale/reviews/T-WEB-1-plan.md`
**Method:** every command below was run by me against commit `fa0dc16`. I rebuilt from `npm ci`, drove the app with my own Playwright harness (`/tmp`, not committed) against my own mock instances on :9091/:9092/:9093, captured SSE at the wire level with curl, and opened screenshots from both the implementer's commit and my own runs. Port note: :9090 on this Mac is reserved by the long-running QEMU process (Core's telemetry forward, up 1d21h) — the mock's `PORT` env knob made review on adjacent ports possible with zero code changes; the UI itself uses relative URLs, so the port is irrelevant to it.

**Pre-review snapshot:** `git rev-parse HEAD` → `fa0dc165730597ee8cb0c6b8dbdb55defd8faf80`; `git status --porcelain` → clean; tracked binaries limited to the 8 required W5 screenshots.

---

## 1. Acceptance criteria W1–W6

| Criterion | Verdict | Evidence (my runs, commit fa0dc16) |
|---|---|---|
| **W1** build + any static server, same origin | **PASS** | `npm ci` clean (0 vulnerabilities); `npm run build` = `tsc --noEmit` (0 errors) + `vite build` OK (`dist/index.html` 0.56 kB, CSS 15.12 kB, JS 57.58 kB raw). `grep -nE '(src\|href)="/' dist/index.html` → no matches (relative URLs only). Only external strings in bundle are W3C XML namespaces (`http://www.w3.org/2000/svg` etc.) — not fetches. Same-origin serving verified **twice**: (a) mock serves `dist/` itself — `/`→200 text/html, `/api/state`→200 application/json, `/nope`→404; (b) my throwaway static+proxy server on :9443 serving `dist/` with `/api` proxied — same results. `npm run mock` defaults to the contract port 9090. |
| **W2** every §4 event changes UI; nothing hard-coded | **PASS** | All 8 SSE types delivered to the page and visibly acted on (my harness logged `window.__sseLog` + DOM assertions): `disclosure` (served counters 132→135 at 1 Hz; owner-app coords update), `refusal` (`EACCES · BLOCKED` gate flash; `Refused 21/46`), `mode` (`MODE: SHARING` → `DISCREET (CITY)` → `UNFOLLOW (CUT OFF)`, phone exact → city → "Nothing new · Feed paused"), `crash` (SOS panel live coords + "38 µs (emulated)"), `guardian_restart` (PID 4102→4189, Restarts 1, "14 ms (emulated)", "Fail-closed (unfollow kept)"), `obd` (dongle card, reqs increment), `ble` (tag card, trips count), `ledger_verify` ("TAMPER DETECTED · ENTRY #2", red `HMAC MISMATCH (COPY)` row). Hold-to-activate verified as real UI interaction: pointer hold 2.3 s → UNFOLLOW; keyboard Space hold → UNFOLLOW; 0.5 s hold correctly rejected. Hard-coding sweep: no API-owned data literals in `src/` — single hit `src/App.tsx:549` is a neutral pre-API fallback (`served: 0`), not scenario data. The "47 overnight cloud checks" panel is computed from `GET /api/history?hours=168` (see `src/historyAnalysis.ts`), not constant. |
| **W3** full storyboard, no console errors | **PASS** | My full autoplay scenario run (1920×1080 Chromium, reset→t0→tamper): **0 console errors, 0 warnings, 0 page errors**; all 8 steps photographed; the implementer's `npm run verify` reproduces independently (spins its own in-process mock): "0 console errors and 0 page errors … ALL ACCEPTANCE CRITERIA (W1–W6) PASSED". SSE reconnect: killed the listener (`kill -9`, confirmed `afterKill` badge dropped), restarted a fresh mock on the same port — badge returned to `SSE LIVE`, UI adopted the new server's state without reload, uptime advancing. Post-tamper `GET /api/ledger/verify` → `{"ok":true,"entries":256,"bad_entry":null}` — the demo never corrupted the real chain. |
| **W4** < 500 KB gzipped; only same-origin `/api/*` | **PASS** | My measurement, every dist file gzipped: index.html 364 B + CSS 3,743 B + JS 19,344 B + favicon 292 B = **23,743 bytes total gzipped** (4.7 % of a strict 500,000-byte limit). Runtime network capture: scenario run 140 requests (132 `/api/*`, 8 static, **0 external**); matrix run 95 requests (87 `/api/*`, 8 static, **0 external**). No fonts, no map tiles, no CDN — the phone "map" is original inline SVG. |
| **W5** screenshots per storyboard step | **PASS** | `telltale/web/screenshots/` has 8 PNGs, all 1920×1080, 370–430 KB: `01-sharing` … `08-ledger-tamper`. I opened them and matched each to its step. Authenticity cross-check: values reproduce in my independent runs — "47 overnight cloud checks while parked", BLE tag "9 trips over 4 days", "38 µs (emulated)", tamper "ENTRY #2", guardian PID change with 14 ms downtime, city payload format `-33.9,151.2` in ledger row #11. No state visible that the mock cannot produce. |
| **W6** honest-scope wording | **PASS** | Footer on every screen: "BLE, OBD and GNSS are simulated · QEMU timings are emulated (A/B only) · Applies to architectures where QNX owns GNSS" (verified in DOM + every screenshot). `latency_us` and downtime always labelled "(emulated)". Banned-phrase sweep (`first ever\|blocks all\|stops all\|impossible\|untrackable\|100% safe…\|guarantee`, case-insensitive over src/mock/public/index.html): **no hits**. No decoy-location wording. Restrained tone; detections panel carries the safety-plan note ("…consider reviewing a safety plan with a trusted support service before altering hardware"). Prior-art credit: "Prior art: automaker privacy modes · US10531341B1 · US12696094 · IETF DULT" — plain text, patent numbers + standards name only, matching the Captain's Dec 4 ruling exactly. BLE wording is "Bluetooth tracker tag". |

---

## 2. Contract conformance (ARCHITECTURE §4)

| Check | Result |
|---|---|
| `GET /api/state` schema (jq validator in plan §2.1) | **PASS** — enums, types, nullability all conform. Semantics: all 4 clients in `flows`; `leaves_car` false only for navigation; OBD uids 270/271; BLE known + flagged entries. After `unfollow_on`: cloud → `none`, navigation stays `exact`, insurer `speed`. |
| `GET /api/events` wire format | **PASS** — `Content-Type: text/event-stream; charset=utf-8`, `no-cache`, heartbeat comments. 42 s capture of one full scenario: 163 events, all 8 types present (disclosure 100, refusal 47, mode 2, obd 10, ble 1, crash 1, guardian_restart 1, ledger_verify 2). **Zero malformed blocks, zero schema/enum violations**; `seq` strictly monotonic; refusal reasons ⊆ {unfollow, revoked, dormant}. |
| `GET /api/ledger` / `/api/ledger/verify` | **PASS** — 256 entries, fields per §4; verify `{"ok":true,"entries":256,"bad_entry":null}`. Ledger omits navigation (in-car, nothing left the car) — semantically correct. |
| `POST /api/control` — all 10 actions | **PASS** — every action returns `{"ok":true}` with the expected side effect (see W2 matrix). Error paths: unknown action → 400 `{"ok":false,"error":"Unknown control action: nope"}`; malformed JSON → 400; missing `action` → 400; GET on `/api/control` → 404; unknown API path → 404. Consistent and graceful. |
| `GET /api/history?hours=168` | **PASS** — 65 records, all fields per §4; works with and without the param. |

**Documented interpretations** (`telltale/web/QUESTIONS.md`) — all reasonable, none block:
1. `tamper_demo` returns `{"ok":true,"verify":{...}}` and emits SSE `ledger_verify` — compatible superset of §4.
2. `guardian_restart.mode_restored` sent as `boolean` (client accepts both) — §4 is ambiguous; needs a one-line ruling before `tt_httpd` implements (Finding 2).
3. Initial-load `sos_released=true` without a live `crash` event renders "recorded at release (emulated)" — honest fallback.

---

## 3. Video-readiness (1080p)

| Check | Result |
|---|---|
| Legibility at 1920×1080 | **PASS** — fonts sampled 12–16 px+ for labels, 16 px+ for readouts; screenshots crisp at 100 %. |
| Contrast (WCAG AA) | **PASS** — composite-corrected measurements: mode pill 18.3:1, footer 16.1:1, `Verify Chain` 14.5:1, `Tamper Demo` 13.4:1; body samples 11–18:1. (My first sampler reported 2.01:1 for accent buttons — an alpha-compositing artifact of rgba(56,189,248,0.16); corrected by proper blending.) |
| Animation smoothness | **PASS** — requestAnimationFrame probes: 60 fps idle, 61 fps during the non-compliant storm, 61 fps at tamper. CSS animations are transform/opacity-based. |
| Reduced motion | **PASS** — `reducedMotion: 'reduce'` context renders the full UI, 0 console errors. |
| Idle behaviour | **PASS** — no strobing; pulses are event-driven; calm cabin aesthetic. |
| No external requests | **PASS** — 0 external across both captures. |
| Layout | **PASS** — no overflow at 1920×1080 (`scrollWidth == innerWidth`); 1280×720 degrades to a clean single column (`scrollWidth == 1280`). |
| Brand marks | **PASS** — original SVG art (car, phone, lamp); no logos anywhere; screenshots clean. |

---

## 4. Compliance table (REVIEW_CHECKLIST §6 — mandatory)

| Row | Requirement | Verdict | Evidence |
|---|---|---|---|
| B3 | Functions as depicted | **PASS** | Every on-camera capability is mock-driven (W2 matrix + W5 authenticity cross-check); no UI state exists only in screenshots. |
| B5 | Third-party SDKs/APIs per their terms | **PASS** | All installed deps audited: MIT ×15, Apache-2.0 ×2, BSD-3-Clause ×1, ISC ×1 — zero GPL/unknown. Installed versions match `THIRD_PARTY_NOTICES.md` exactly (preact 10.29.8, vite 6.4.6, typescript 5.9.3, playwright-core 1.65.2). All data synthetic. |
| B6 | Original work, no IP violation | **PASS** | Original SVG art; no vendored/minified files in `src/`; everything from declared npm deps. AI-assisted implementation is disclosed at repo level (❓E1, Operator-owned). |
| B7 | Open-source licenses + notices | **PASS** | `THIRD_PARTY_NOTICES.md` lists runtime dep (preact, with full MIT text) + dev/build deps + transitives; Preact MIT notice embedded. |
| B8 | No malicious code | **PASS** | No `eval`/`new Function`/`document.write`; no outbound connections (network capture); tamper demo mutates an in-memory copy only (verify stayed `ok:true`); the "non-compliant cloud" is a 260 ms timer inside the mock, labelled as simulation. |
| C8 | No third-party trademarks in UI/assets/screenshots | **PASS** | Grep over src/mock/public/scripts/dist: the only hit is `scripts/verify-criteria.ts:19` — the implementer's own **ban-list regex** enforcing this rule (not shipped in `dist/`, not UI text). Per the Captain's Dec 4 ruling: credits use generic wording + patent numbers + "IETF DULT"; zero brand/product names in UI, assets or screenshots. |
| C11 | No PII; synthetic data only | **PASS** | No email-like strings in src/mock; coordinates are the synthetic Sydney CBD loop (`-33.85…, 151.21…`); no addresses or names in UI or screenshots. |
| B1, C3 | Genuinely builds/runs on QNX 8.0 | **N/A (Core scope)** | Cross-referenced to the Core reviewer. This review's contribution: `dist/` builds clean, relative URLs, speaks only same-origin `/api/*` — servable by `tt_httpd` unchanged. |
| A1–A5, B4, C1–C7, C9–C13, D, E1–E3 | Operator/Captain-owned rows | **N/A** | Owners: Operator (eligibility, E1), Captain (repo public/license About, video/YouTube/music, Devpost submission, timing). Web-side input for C7: full scenario completes in ~29 s — ample margin under the 3-minute rule. |

**No compliance row is FAIL → the compliance override does not force CHANGES REQUESTED.**

---

## 5. Findings

No BLOCKER, no MAJOR.

1. **MINOR — one synthetic fallback flow row.** `src/App.tsx:549`: if `/api/state` ever omits the `cloud` flow, the UI synthesises a default cloud row (`precision: 'none'`, `served: 0`) instead of rendering only API-announced flows. Scenario: a future `tt_httpd` that temporarily omits a client would still show a (correctly zeroed) cloud card, which could read as "there is a cloud client" without an API source. Suggested fix: render only `state.flows` entries and show an "awaiting state" placeholder when a client is missing. Cosmetic today (mock always sends 4 flows); tighten before tt_httpd integration.
2. **MINOR — two §4 ambiguities need a one-line Captain ruling before Core implements** (documented in `telltale/web/QUESTIONS.md`): (a) `tamper_demo` HTTP envelope `{"ok":true,"verify":{…}}` vs plain `{"ok":true}`; (b) `guardian_restart.mode_restored` boolean vs mode string. The web client accepts both shapes, so either ruling works; ARCHITECTURE §4 should state one to keep `tt_httpd` and any future client aligned.
3. **MINOR — dev-port collision on the shared Mac.** `npm run mock` defaults to :9090 (correct per contract), which is occupied by the QEMU host-forward whenever Core's QEMU runs, so `npm run mock` fails with EADDRINUSE in this worktree environment. `PORT=9091 npm run mock` is the workaround (used throughout this review; the UI is port-agnostic). Suggested fix: one line in HANDOFF.md noting the collision and the `PORT` knob.
4. **NOTE (no action) —** the trademark ban-list regex in `scripts/verify-criteria.ts:19` contains brand names, but only as a compliance *guard* (it asserts their absence); it is dev-only code, not bundled, and not a C8 violation.
5. **NOTE (no action) —** the 8 PNGs in `telltale/web/screenshots/` are the only binary-like tracked files; they are the required W5 deliverable (evidence assets), not the "QNX binaries/images" the no-binaries rule targets. Legitimate to keep.

---

## 6. Verdict

**APPROVE.**

W1–W6 all PASS with independently reproduced evidence; the §4 contract is implemented exactly (163-event wire capture, zero schema violations); honest-scope and competition-compliance wording follow the Dec 4 ruling; the bundle is 23.7 KB gzipped with zero external requests; the storyboard runs end-to-end with zero console errors and recovers from a server kill. The three MINOR findings are integration-hygiene items for the tt_httpd milestone, none of which block T-WEB-1.

*Reviewed with: node 24.12.0, npm 11.6.2, Playwright/Chromium (cache), jq 1.7.1. Review artifacts (harness, captures, screenshots, 60 s scenario WebM) held in /tmp review scratch, not committed.*

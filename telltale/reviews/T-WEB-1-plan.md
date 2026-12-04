# T-WEB-1 verification plan — independent Web review

**Reviewer:** tt-web-rev-kilo · **Task:** `telltale/tasks/T-WEB-1.md` (dashboard v1 against the mock API)
**Basis:** `telltale/ARCHITECTURE.md` §4 (API contract) + §6 (honest scope), `telltale/tasks/REVIEW_CHECKLIST.md` **incl. §6 (competition compliance, added Dec 4)**, `docs/strategy/telltale-brief.md`, `docs/compliance/rules-snapshot-2026-12-04.txt`, `docs/compliance/COMPLIANCE.md`
**Status:** plan written Dec 4, 2026, before handoff. **No code will be reviewed until the Captain announces the implementer's handoff.** I do not edit the implementer's code at any point (checklist rule 0).

---

## 0. Environment and pre-review snapshot

Verified available on this Mac (checked Dec 4, 2026):

| Tool | Version |
|---|---|
| node | 24.12.0 |
| npm | 11.6.2 |
| npx | present (Playwright runner) |
| Playwright browsers | chromium cached in `~/Library/Caches/ms-playwright` |
| jq | 1.7.1 |
| python3 | 3.15.2 |

This worktree is already on branch `tt/web` (T-WEB-1's worktree). I will **not** switch branches or touch the working tree while Gemini is implementing. At handoff:

```
git branch --show-current                 # expect tt/web
git rev-parse HEAD                        # record commit under review
git status --porcelain                    # record dirty/clean state
git log --oneline -5                      # context
git ls-files | grep -Ei 'node_modules|dist/|\.png$|\.jpg$|\.woff'   # secrets/binaries rule
cat telltale/web/package.json             # confirm script names below still match
```

If `package.json` scripts differ from the names assumed below (`mock`, `build`), I adapt the commands and note it. `npm ci` also requires a committed `package-lock.json` — checked in W1.

Evidence rule (checklist): every PASS/FAIL/UNVERIFIED is backed by a command + output excerpt, or a screenshot I captured myself. Pasted results are never trusted.

---

## 1. Per-criterion verification (W1–W6)

Working directory for all commands: `telltale/web/` (created by the implementer).

### W1 — `npm ci && npm run build` succeeds; `dist/` works from any static server with the mock at same origin

```
npm ci                       # must exit 0; requires committed package-lock.json
npm run build                # must exit 0 with no type errors (vite build runs tsc first)
ls -la dist dist/assets
```

Checks after build:

1. `dist/index.html` references assets with **relative URLs only**:
   `grep -nE '(src|href)="/' dist/index.html` → expect no matches (no leading `/`).
2. No CDN/absolute external URLs baked into the bundle:
   `grep -rnoE 'https?://[^"'"'"' )]+' dist/assets/*.js | sort -u` → every hit must be a comment/license string, not a runtime fetch (final arbiter is the W4 network capture).
3. Same-origin serving: start the mock and confirm it serves the built app at the same origin (port 9090):
   ```
   npm run mock &            # or the script's documented start command
   curl -sS -o /dev/null -w '%{http_code} %{content_type}\n' http://localhost:9090/
   curl -sS -o /dev/null -w '%{http_code}\n' http://localhost:9090/api/state
   ```
   Expect `200 text/html` for `/` and `200 application/json` for `/api/state`.
   If the mock does not serve `dist/` itself, fall back to a same-origin static+proxy harness (e.g. `npx serve` plus a 30-line proxy) and note the deviation — the criterion says "any static server with the mock at the same origin", so the UI must work when served by something other than the implementer's dev server.
4. Unknown static path returns a sane 404, not a crash: `curl -sS -o /dev/null -w '%{http_code}\n' http://localhost:9090/nope` → 404.

PASS = all four sub-checks clean.

### W2 — every §4 event type visibly changes the UI; nothing hard-coded that should come from the API

§4 SSE types (all 8 must be exercised): `disclosure`, `refusal`, `mode`, `crash`, `guardian_restart`, `obd`, `ble`, `ledger_verify`.

**Trigger matrix.** I drive each event via the mock's scripted scenario and, where possible, directly via `POST /api/control`, then assert the UI changed (Playwright text/DOM assertion + screenshot):

| Event | Trigger | Expected visible UI change |
|---|---|---|
| `disclosure` | scenario running (1 Hz flows) | X-ray flow line pulses; owner-app / served counters increment |
| `refusal` | `cloud_noncompliant_on` (then scenario) | cloud line flashes red; refusal counter `refused` increments |
| `mode` | `unfollow_on` / `unfollow_discreet` / `unfollow_off` | mode indicator changes; owner-app view goes exact → city → "nothing new" |
| `crash` | `crash` | SOS panel shows live coords + `latency_us` labelled "emulated"; `sos_released` true in state |
| `guardian_restart` | `kill_guardian` | guardian card shows restarts count, `downtime_ms`, mode restored (privacy kept) |
| `obd` | scenario (dongle gps requests) | OBD card requests/status update; after `obd_block` status → blocked |
| `ble` | scenario | BLE tag card `trips_seen` / status update |
| `ledger_verify` | `tamper_demo` | verify result shows exact bad entry in red |

Playwright harness (script I write under `/tmp`, never committed): navigate to `http://localhost:9090/`, viewport 1920×1080, subscribe to `page.on('console')`, `page.on('pageerror')`, `page.on('request')`; for each row of the matrix run the trigger via `page.request.post` or `curl`, wait for the expected DOM change, screenshot to `telltale/web/screenshots/rev-w2-<event>.png`.

**Hard-coding audit** (grep the source `telltale/web/src/`, and dist for built output):

- Values that MUST come from the API and must not appear as literals in components: coordinates (`-33.86`, `151.20`), trip numbers, `served`/`refused` counters, `trips_seen`, `uptime_s`, `latency_us`, `pid`, `downtime_ms`, precision strings, client status strings.
  `grep -rnE '(-33\.|151\.2|latency_us:|trips_seen: ?[0-9])' telltale/web/src` → expect no data literals (test fixtures inside `mock/` are fine; literals inside UI components are not).
- Client→colour/label mapping tables in the UI are presentation constants — acceptable. But the **set of flows rendered must come from `/api/state.flows`**, not a fixed array: I verify by checking the render code reads `state.flows` (and counts match at runtime).
- Mutation test (strongest evidence): while the mock runs, `curl -X POST :9090/api/control -d '{"action":"unfollow_on"}'` and confirm the owner-app view changes within ~1 s; then `reset_demo` and confirm it reverts. A UI that ignores the API fails here.

PASS = all 8 events produce their documented UI change + no API-owned data literals in components.

### W3 — full storyboard scenario plays end to end from the mock with no console errors

Storyboard (brief §Video, task scope §1): sharing → AI discovery (BLE tag + OBD dongle) → unfollow → non-compliant refusals → crash → guardian restart → ledger tamper.

1. Read the mock's scenario timeline from its source/README at review time (scripted, so timings are known).
2. Run a full pass in Playwright: fresh page → `http://localhost:9090/` → drive/wait through every storyboard step in order → record:
   - console messages: **zero** of severity `error`; `pageerror`: zero. Warnings are recorded and judged (a flood of React/SSE warnings = MAJOR).
   - one screenshot per step → `rev-w3-step-<n>-<name>.png`
   - a WebM recording of the whole run (also reused for video-readiness checks in §3).
3. SSE robustness: kill the mock mid-run, restart it, confirm the UI reconnects (EventSource auto-reconnect or explicit retry) and recovers to live data — a dead dashboard after a mock restart is a MAJOR finding (the real `tt_httpd` will drop connections under QEMU load).
4. End-state sanity after the full run: `curl -sS :9090/api/ledger/verify` → `{"ok":true,...}` (tamper demo must not have corrupted the real ledger, §4 note).

PASS = full scenario, zero errors, recovery works, verify still ok.

### W4 — bundle < 500 KB gzipped; no runtime network requests except same-origin `/api/*`

1. Size:
   ```
   find dist -type f | while read f; do printf '%8d  %s\n' "$(gzip -c "$f" | wc -c)" "$f"; done | sort -rn
   find dist -type f -exec gzip -c {} + | wc -c     # total gzipped payload
   ```
   Measure every file the browser actually loads (from the W2 Playwright request log: JS, CSS, HTML, fonts, images). Limit applied strictly: **500,000 bytes** total; I report the exact number so the Captain can judge if a 505 KB reading matters.
2. Runtime network capture (authoritative): from the Playwright run, every `page.on('request')` URL must be `http://localhost:9090/...`. Classify each: `/api/*` (expected) or app asset (expected). Anything else — external fonts, map tiles, analytics, `http://` downgrade, WebSocket to elsewhere — is a FAIL. Cross-check the tiles rule specifically: no OpenStreetMap/Mapbox/Google tile host may appear.
3. Source-level corroboration: `grep -rnE '@import|url\(' telltale/web/src dist/assets/*.css` → any `url(http...)` or `@import url(http...)` is a FAIL.

PASS = total gzipped runtime payload < 500,000 bytes AND request log contains only same-origin `/api/*` + app assets.

### W5 — screenshots of each storyboard step saved in `telltale/web/screenshots/`

1. `ls -la telltale/web/screenshots/` → one image per storyboard step (expect ≥ 7; map actual filenames to the 7 steps; gaps = the missing step is a FAIL for that step).
2. For each screenshot: file size > 20 KB (not a blank frame), dimensions 1920×1080, and **content matches the step** — I open each image and verify against the trigger matrix in W2 (e.g. unfollow screenshot shows discreet/owner-app "city" view, crash screenshot shows the emulated latency readout).
3. Authenticity cross-check: values visible in the implementer's screenshots must reproduce in my own W3 run (same scripted scenario ⇒ same counts/trip numbers). A screenshot showing state the mock cannot produce (e.g. a trips_seen number the scenario never emits) = BLOCKER (dishonest evidence).

PASS = all steps present, correct content, reproducible from the mock.

### W6 — honest-scope wording (§6) in all UI text

Banned (`grep -rniE` over `telltale/web/src` + rendered DOM text at runtime):

- `first ever|world's first|blocks all|stops all|impossible|untrackable|100% (safe|secure)|guarantee` (§6 rule 1; brief "never say 'first ever' or 'blocks all OBD trackers'")
- Decoy-location language or fake coordinates presented as real privacy (§6 rule 4) — owner-app mock must show exact → city → "nothing new", never invented "decoy" coords.
- Dramatized victim language ("stalker is watching you" style) — restrained tone only (§6 rule 5).

Required:

1. Footer on every screen: "BLE, OBD and GNSS are simulated · QEMU timings are emulated" (task §2; §6 rule 2). Verified in DOM at runtime **and** in every W5 screenshot.
2. `latency_us` labelled "emulated" wherever shown (SOS panel).
3. Prior-art credit present somewhere in the UI (§6 rule 3): OEM privacy modes / Ford US10531341B1 / FCA US12696094 / DULT / AirGuard — at least the patent names or a credits line. Plain-text mentions in a credits/footer block are required and allowed; **logos or brand marks are not** (ARCHITECTURE §2 rule).
4. Brand-mark sweep (tightened Dec 4 per COMPLIANCE.md C8 + REVIEW_CHECKLIST §6): **no third-party trademarks in UI text, assets or screenshots — no car brands, no "AirTag", no Apple/Google/Tile/Samsung**. BLE detection wording must be "unknown Bluetooth tracker tag"-style, never "AirTag-type" (COMPLIANCE.md C8: say "Bluetooth tracker tags"). `grep -rniE 'airtag|apple|iphone|tile\b|samsung|tesla|toyota|ford|bmw|onstar|chevrolet|gm\b' telltale/web/src telltale/web/mock` → expected: no matches. The only carve-out is the prior-art credits block required by ARCHITECTURE §6 rule 3 (patent numbers US10531341B1 / US12696094, "DULT", "AirGuard", "OEM privacy modes" as plain text, no logos). If the implementer used "AirTag" anywhere in the UI, I flag it as a compliance FAIL (C8) and note the §6-credits interaction for the Captain to resolve. Visual check of the SVG car/phone art and every screenshot for logos.
5. Detections panel wording is discreet and includes a safety-plan hint (task §2 "Detections panel"; brief §2 "safety-plan suggestion") — verified in DOM text.
6. README/claim cross-check is out of my scope (Core/README task), but any claim text embedded in the UI must map to a working feature — flagged otherwise.

PASS = zero banned phrases, all four required elements present, no brand marks.

---

## 2. Contract-conformance checks (every §4 endpoint and SSE event)

Mock must implement §4 **exactly** (task scope §1: "implementing every §4 endpoint and SSE event type"). All commands against `http://localhost:9090`.

### 2.1 `GET /api/state` — schema and enums via jq

```
curl -sS :9090/api/state | jq -e '
  (.mode | IN("sharing","discreet","unfollow")) and
  (.sos_released | type == "boolean") and
  (.uptime_s | type == "number") and
  (.position.lat | type == "number") and (.position.lon | type == "number") and
  (.position.kmh | type == "number") and (.position.trip | type == "number") and
  ((.flows | length) >= 1) and
  (all(.flows[]; (.client|IN("navigation","cloud","insurer","sos")) and
                     (.precision|IN("exact","city","speed","none")) and
                     (.served|type=="number") and (.refused|type=="number") and
                     (.leaves_car|type=="boolean"))) and
  (.guardian.pid|type=="number") and (.guardian.restarts|type=="number") and
  (.guardian.last_restart_ms == null or (.guardian.last_restart_ms|type=="number")) and
  (all(.obd[]; (.device|IN("scanner","unknown-dongle")) and (.uid|type=="number") and
               (.requests|type=="number") and (.last_pid|type=="string") and
               (.status|IN("known","flagged","blocked")))) and
  (all(.ble[]; (.tag|type=="string") and (.trips_seen|type=="number") and
               (.days|type=="number") and (.known|type=="boolean") and
               (.status|type=="string")))
'
```

Semantic conformance vs the brief: all four clients present in `flows`; `leaves_car` false for `navigation` (stays in car) and consistent for the others (cloud/insurer true, sos on release); OBD dongle `uid` 271, scanner 270 per §3; after `unfollow_on`, cloud precision becomes `none` (or `city` in discreet), navigation stays `exact`, insurer `speed`. Deviations from §4 field names/enums = BLOCKER (contract is Captain-owned).

### 2.2 `GET /api/events` — SSE format and all 8 types

```
curl -sS -N --max-time 90 :9090/api/events > /tmp/sse-capture.txt &
curl -sS -i -N --max-time 3 :9090/api/events | head -8   # headers: Content-Type: text/event-stream
```

During the capture window, walk the full scripted scenario (or wait for its auto-play). Then parse `/tmp/sse-capture.txt`:

- Every event block has `event: <type>` + `data: <json>`; `data:` parses as JSON.
- Type set ⊆ §4 table, and **all 8 types observed**: `disclosure refusal mode crash guardian_restart obd ble ledger_verify`.
- Field checks per type (jq per event):
  - `disclosure`: `seq` number, `client` enum, `precision` enum, `ts_ms` number
  - `refusal`: `client`, `reason` ∈ {unfollow, revoked, dormant, unknown-app}, `ts_ms`
  - `mode`: `mode` enum
  - `crash`: `latency_us` number, `ts_ms` — value must be plausible for the emulated path (µs–ms range; a 0 or absurd number gets questioned)
  - `guardian_restart`: `pid`, `downtime_ms`, `mode_restored` boolean
  - `obd`: `device`, `pid`, `status` enum
  - `ble`: `tag`, `trips_seen`, `status`
  - `ledger_verify`: `ok` boolean, `entries` number, `bad_entry` null-or-number
- Monotonic `seq` in `disclosure` events.

### 2.3 `GET /api/ledger` and `GET /api/ledger/verify`

```
curl -sS :9090/api/ledger | jq -e '.entries|type=="array" and all(.[];
   (.seq|type=="number") and (.ts_ms|type=="number") and (.client|type=="string") and
   (.precision|type=="string") and (.data|type=="string") and (.mac|type=="string"))'
curl -sS :9090/api/ledger/verify | jq -e '(.ok|type=="boolean") and (.entries|type=="number") and
   (.bad_entry == null or (.bad_entry|type=="number"))'
```

Hash-chain honesty: the mock's ledger entries must be internally consistent with its `disclosure` SSE stream (same seq/clients), and `tamper_demo` must verify a **copy** — after `tamper_demo`, re-verify the real ledger is still `ok:true` (checked in W3 step 4).

### 2.4 `POST /api/control` — all 10 actions

For each action, POST and check the response contract `{"ok":true}` or `{"ok":false,"error":"..."}`, plus the observable side effect:

```
act() { curl -sS -X POST :9090/api/control -H 'Content-Type: application/json' -d "{\"action\":\"$1\"}"; echo; }
```

| Action | Response | Side effect to observe |
|---|---|---|
| `unfollow_on` | ok:true | `mode` → unfollow in state; `mode` SSE event; owner-app view drops to "nothing new" |
| `unfollow_discreet` | ok:true | `mode` → discreet; cloud precision → city |
| `unfollow_off` | ok:true | back to sharing/exact |
| `crash` | ok:true | `crash` SSE event; `sos_released:true` |
| `kill_guardian` | ok:true | `guardian_restart` event; `guardian.restarts` +1; policy restored |
| `cloud_noncompliant_on` | ok:true | `refusal` events begin; `refused` counter climbs |
| `obd_block` / `obd_unblock` | ok:true | dongle `status` flagged → blocked → flagged |
| `tamper_demo` | ok:true | `ledger_verify` event; real ledger still ok |
| `reset_demo` | ok:true | state returns to initial sharing baseline |

Error paths: unknown action `{"action":"nope"}` → `ok:false` + error string (no crash); malformed JSON body → graceful 4xx; empty body → graceful. HTTP status codes for errors are not pinned by §4, so I record them and only require 2xx-with-ok:false **or** 4xx-with-json-error, consistently.

### 2.5 `GET /api/history?hours=168`

```
curl -sS ':9090/api/history?hours=168' | jq -e '.records|type=="array" and length>0 and all(.[];
   (.ts_ms|type=="number") and (.client|type=="string") and (.lat|type=="number") and
   (.lon|type=="number") and (.parked|type=="boolean"))'
curl -sS ':9090/api/history' | jq -e '.records|length>0'    # default param behaviour
```

---

## 3. Video-readiness checks (1080p recording, judged on any OS)

The demo video records this dashboard at 1920×1080. Checks, all run through Playwright at `viewport 1920×1080, deviceScaleFactor 1`:

1. **Legibility at 1080p.** For every text node visible in storyboard steps, `getComputedStyle().fontSize` ≥ 12 px for labels, ≥ 16 px for primary readouts; key UI (mode, SOS coords, ledger verdict) ≥ 16 px. I screenshot each step and open them at 100% to eyeball what a judge sees. Any text I have to squint at = MAJOR.
2. **Contrast (WCAG AA).** Script samples computed `color` vs effective background of: accent text on dark cabin background, footer (classic weak spot), red refusal states, disabled control states. Thresholds 4.5:1 normal, 3:1 large text/UI components. Footer < 4.5:1 = MAJOR.
3. **Animation smoothness.** rAF counter over 2 s during a `disclosure` pulse and during the crash flash: expect ≈ 60 fps (≥ 45 acceptable, noted). `grep -E 'animation|transition' dist/assets/*.css` — flag animations on layout properties (`width/height/top/left/margin`) vs composited `transform/opacity`. Verify `prefers-reduced-motion: reduce` yields a usable, non-blinking UI (accessibility + simulator variance).
4. **Idle behaviour.** With the scenario paused, nothing should strobe continuously; a permanently pulsing "alarm" aesthetic gets flagged (restrained tone, §6 rule 5, and it distracts in the video).
5. **Honest wording on camera.** Every W6 check (§1) re-verified on the actual frames: footer disclaimer visible in every step, "emulated" next to `latency_us`, restrained tone, no brand marks (visual sweep of SVG car/phone art — original art only). The shipped `telltale/web/screenshots/` are repo assets too, so the C8 trademark rule applies to them exactly as to live UI. Any audio element inside the web app would be checked for copyrighted material; background-music choices for the final video are the Captain's C8 row, not mine.
6. **No external network requests.** W4's request log re-checked for the recorded segment: only same-origin.
7. **Layout.** No horizontal scroll/overflow at 1920×1080; spot-check 1280×720 for graceful degradation (judges may run smaller windows).

---

## 4. Competition compliance verification (mandatory; REVIEW_CHECKLIST §6, added Dec 4)

Every review must include a compliance table with **PASS / FAIL / N/A per relevant checklist row**, and **any FAIL means CHANGES REQUESTED**. Sources: `docs/compliance/rules-snapshot-2026-12-04.txt` and `docs/compliance/COMPLIANCE.md` (rows B3, B5–B8, C8, C11 are the ones that can fail inside the Web department's scope).

### 4.1 Checks behind the table rows

- **B3 / "functions as depicted":** every capability the dashboard shows on camera must be driven by the mock scenario, not faked — covered by W2 (trigger matrix) and W5 (screenshot authenticity cross-check). Any UI state that exists only in a screenshot = FAIL.
- **B5 / B7 (third-party deps):** license audit of everything `npm ci` installs, and cross-check against `THIRD_PARTY_NOTICES.md`:
  ```
  node -e 'const fs=require("fs");const out=[];const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){if(!e.isDirectory())continue;if(e.name.startsWith("."))continue;const p=d+"/"+e.name;if(e.name.startsWith("@")){walk(p);continue}try{const j=JSON.parse(fs.readFileSync(p+"/package.json"));out.push((j.name||e.name)+" "+(j.license||j.licenses||"UNKNOWN"))}catch{}}};walk("node_modules");console.log(out.sort().join("\n"))' | awk '{print $NF}' | sort | uniq -c
  grep -nE 'GPL|AGPL|LGPL|UNKNOWN' <that output>   # any hit needs justification; MIT/BSD/Apache/ISC expected
  ```
  Then confirm every runtime dependency (and its license) appears in `THIRD_PARTY_NOTICES.md`. Preact/TypeScript/Vite dev-only vs runtime is distinguished: only runtime deps ship in `dist/` (from the W4 request log). A missing or incompatible license = FAIL.
- **B6 (original work, no copied code):** the SVG car/phone art must be original (visual inspection + no embedded metadata of stock assets: `grep -rn 'author\|copyright' telltale/web/src --include='*.svg' --include='*.ts' | grep -vi telltale`); spot-check that no vendored minified library appears in `src/` (everything must come from npm as a declared dep). AI-assisted implementation is disclosed at repo level (❓E1, Operator) — not a Web-row FAIL, but noted.
- **B8 (no malicious behaviour):** the mock, the tamper demo and the non-compliant-cloud simulation must only ever act on the mock's own state; no obfuscated code, no eval, no dynamic code loading: `grep -rnE '\beval\(|new Function|document\.write' telltale/web/src`; plus the W4 network capture proving no outbound connections. The tamper demo edits a copy only (verified in §2.3).
- **C8 (no third-party trademarks/logos; "Bluetooth tracker tag" wording):** W6 item 4, re-asserted on screenshots (§3 item 5). Any trademark in UI/assets = FAIL.
- **C11 (no PII, synthetic data only):** coordinates must be the synthetic Sydney loop; no real addresses, no personal emails: `grep -rnE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' telltale/web/src telltale/web/mock` → only obviously fake/example strings allowed; visual scan of screenshots for anything address-like in the owner-app/ledger views.
- **B1 / C3 (genuinely builds/runs on QNX 8.0):** N/A for T-WEB-1 itself (the dashboard is static files served by Core's `tt_httpd`); my evidence contribution is that `dist/` builds clean and speaks only relative URLs + `/api/*` so Core can serve it unchanged. Core's rows are verified by tt-core-rev, cross-referenced not re-verified here.
- **Rows outside Web scope (A1–A5, B4, C1, C2, C4–C7, C9, C10, C12, C13, D alignment, E1–E3):** N/A in my table, each with a one-line pointer to the owner (Captain/Operator), so the Captain can roll the tables up.

### 4.2 Table format (appears in every review round, `telltale/reviews/T-WEB-1-r<n>.md`)

| Row | Requirement (COMPLIANCE.md) | Verdict | Evidence (command / artifact) |
|---|---|---|---|
| B3 | Functions as depicted in video/text | PASS/FAIL/N/A | … |
| B5 | Third-party SDKs/APIs used per their terms | … | … |
| B6 | Original work, no IP violation | … | … |
| B7 | Open-source licenses complied with + build upon | … | … |
| B8 | No malicious code | … | … |
| C8 | No third-party trademarks/logos in UI/assets/screenshots | … | … |
| C11 | No PII; synthetic data only | … | … |
| B1, C3 | Genuinely builds/runs on QNX 8.0 | N/A (Core scope; see tt-core-rev) | … |
| other rows | A/C/D/E rows | N/A — owner noted | … |

Verdict rule: **any FAIL in any row ⇒ CHANGES REQUESTED**, regardless of W1–W6 results.

---

## 5. Review protocol at handoff

1. Captain announces handoff → I snapshot git state (§0) and run §1–§4 in order, fresh, in this worktree. One review round = findings written to `telltale/reviews/T-WEB-1-r1.md` (checklist rule: `telltale/reviews/<task>-<round>.md`), **including the §4.2 compliance table**.
2. Every criterion marked **PASS / FAIL / UNVERIFIED** with evidence excerpts; findings ranked BLOCKER / MAJOR / MINOR with file:line, failure scenario, suggested fix; verdict **APPROVE / CHANGES REQUESTED** — with the compliance override: any compliance FAIL forces CHANGES REQUESTED.
3. I never edit the implementer's code; fixes are suggestions only.
4. Re-review on request = `T-WEB-1-r2.md`, targeted at the fix list plus a full W1–W3 re-run (build, scenario, network capture) and a refreshed compliance table.
5. Registry note (Dec 4): the Core implementer is now **tt-core-impl-agy** (Antigravity / Claude Opus 5.5); Codex's Core work is preserved on `tt/core` at commit 109527f (`telltale/qnx/HANDOFF-codex-to-agy.md`, `test/M1_RESULTS.md`). No effect on my Web review scope; it only matters if a review needs QEMU coordination — T-WEB-1 does not (mock-only), so no `herdr` deploy slot is requested by me.

*End of plan.*

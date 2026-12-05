# AUDIT G3a: the AI detective's QNX core, T-AI-1 "QNX referees the AI" (`tt/httpd` @ `1fd302c`)

- **Auditor:** `tt-principal-auditor-claude` (charter `docs/ops/AUDITOR.md`)
- **Date:** Dec 5, 2026 (night)
- **Scope:** `tt/httpd` at `1fd302c` (`git diff 6845fe5 1fd302c -- telltale/qnx telltale/contract`): `detect.c` (new), the `tt_httpd.c` AI endpoints and `/api/history`, the `locd.c` seeder, `ttctl seed-week`, `tt_super` spawn, the `ble_sim`/`obd_gw` read access for uid 290, the D7 schemas, `run_ai.sh`, `AI_RESULTS.md`, `HANDOFF.md` §D7.
  - Out of scope: T-AI-2 (explainer) and T-WEB-5 (insight UI), which are gate G3b. The worktree's newer C5 work is ignored. `3872f41..1fd302c` changes only `AI_RESULTS.md`, so the binaries in that file are the binaries at `1fd302c`.
- **Inputs read:** `T-AI-1.md` (principles 1–5, A1–A5); `CAPTAIN-DECISIONS-D0.md` (the AI detective section, the G1 decisions, D-AI-01..03, D7); `G1-DEPUTY-VERDICT.md` §B; `AUDIT-G0-baseline.md` (G0-05); `AUDIT-G1-M2.md`; `AI_RESULTS.md`; `HANDOFF.md`; `tt/review:telltale/reviews/T-AI-1-r1.md`; `COMPLIANCE.md`; `clarification-reply.md`; `telltale/web/src/historyAnalysis.ts` on `main` (design context only).

## My own evidence (independent)

- **Build.** I built a scratch export of `1fd302c` (`git archive`, outside the repo) with `tools/qnx-docker.sh 'make -C telltale/qnx clean all'`: exit 0, 29 `qcc` commands, **0 diagnostics** (`-Wall -Wextra -Werror -DTT_DEMO_BUILD`).
- **Target C only, guarded.** I sourced `tools/qemu/target-c.env` by its absolute main-repo path and asserted `QNX_SSH_PORT=2224`. I held `~/qnx-targets/qemu-aarch64le-c/LOCK` (owner `tt-principal-auditor`). The guest replied as `qnx-cockpit-c`. I did not touch targets A or B, or ports 2222, 2223, 9090 or 9091.
- **What ran:**
  1. `deploy.sh` (exit 0).
  2. `run_ai.sh`: **exit 1** at A1. See G3a-11. The guest was ready, but the seeder returned `EAGAIN` straight after the deploy.
  3. My probe script (in-guest `curl` against `tt_httpd` with valid G0-04 headers), 10:33Z. Its output is quoted in the findings.
- **State I left on target C:**
  - its ledger now holds **two** synthetic seedings (F1 = 168; this is G3a-04's evidence);
  - I restarted `tt_detect` (`slay`; `tt_super` restarted it), which cleared the in-memory insight ring I had flooded.
  - Reviewers should redeploy before trusting C.
- **Timings are emulated** (QEMU TCG).

## Verdict: **PASS WITH ACTIONS**

**The architecture is right, and it genuinely runs on QNX:**
- A separate detector process (`tt_detect`, uid 290, every ability denied) produces counts-only facts.
- QNX substitutes every number into the AI's template.
- Receipt citations are checked against the HMAC-verified chain prefix.
- Writers can only submit `source=ai`.
- The synthetic week is now real signed receipts, which the guardian writes on a root-only command.
- The D-AI-01, D-AI-02 and D-AI-03 fixes are real: I verified them in the code and, for D-AI-01, on target.

**But the headline claim is not yet true.** "QNX verifies every number" can be beaten on target by the most natural hallucinations an LLM produces:
- **numbers written as words**, accepted with `verified:"numbers-and-receipts"`;
- **a verified number in the wrong slot** ("1977 times on 271 nights");
- an F1 count that **inflates with each re-seeding** (504 in `AI_RESULTS.md` is six seedings of the same week);
- insights built on the synthetic week that **carry no synthetic label**.

None of these can mislead a user today, because no LLM and no UI are connected. So T-AI-1 may merge, with three conditions:

1. **G3a-01, -02, -03 and -04 are fixed and on target before T-AI-2 connects any LLM** (mock or real) to `POST /api/insights`, and before any README or video wording says "every number verified".
2. `AI_RESULTS.md` is regenerated on a clean ledger with one seeding.
3. G3b re-runs my probes (below) as automated `run_ai.sh` cases.

## Scorecard (1–10; deltas vs G1)

| Criterion | G1 | G3a | Δ | Justification |
|---|---|---|---|---|
| **Innovation & AI creativity** | 5 | **6** | +1 | **Real now:** QNX as the referee (facts → template → kernel-gated verifier → 200/422 with reasons → `refusal: insight-rejected` event), and a rules fallback that goes through the same referee. This is a genuinely unusual "AI subject to the OS" design, and it answers G0-05 architecturally. **Not yet 7–8:** there is still no LLM in the loop and no UI, so a judge sees nothing. On target, the referee accepts spelled-out and mis-slotted numbers (G3a-01/02), which is exactly the demo a sceptical judge would try. **Projected 8** at G3b if the fixes land and T-WEB-5 shows a live, natural hallucination being refused with provenance |
| **Technological implementation** | 8 | **8** | 0 | **Plus:** a new resmgr with three paths, a kernel uid check on every open, read and write, a forked key-holding verifier, a chain-verification cache keyed on size + mtime + ctime (58 ms → 15 ms, emulated), bounded parsing in `parse_insight_text`, keep-alive (G1-C5), the OBD unblock held for confirm (G1-C6), and a warning-free build. **Minus:** F1 double counting (G3a-04); an insights buffer overflow that becomes an empty list with HTTP 200 (G3a-05); `/api/history` now reads the whole ledger on the `poll()` thread (G3a-08); `run_ai.sh` fails on a fresh deploy (G3a-11) |
| **Best Use of QNX-specific tech (bonus)** | 8 | **8** | 0 | **Native:** `resmgr_attach` ×3; `ConnectClientInfo` on every I/O; `procmgr_ability(... DENY\|LOCK)` in both processes; the detector at priority 10 SCHED_OTHER, borrowing client priority through message passing (it never touches locd's channels). **POSIX-ish:** `fork()` + pipes for the verifier, and the JSONL event bus. A QNX-native way to raise it: have `locd` sign each accepted insight as a receipt (the Deputy's optional idea), so the AI's output enters the signed record |
| Design / Potential impact | 6 / 8 | not re-scored | — | Out of G3a scope (no UI change) |

## Status of the G1 decisions on T-AI-1

| Decision | Status at `1fd302c` | Evidence |
|---|---|---|
| D-AI-01: the guardian seeds the history; uid 220 never can | **FIXED** | `locd.c:1190-1205`: `seed week` needs uid 0 (`EACCES` otherwise) and `ENOTSUP` without `TT_DEMO_BUILD`. **On target C:** "seed refused for uid 200 and uid 220". Note: the Makefile defines `TT_DEMO_BUILD` for every build, so "demo builds only" means all builds (G3a-13) |
| D-AI-02: `evidence` on every fact | **FIXED** for facts, **missing** for insights | `/api/facts` on C: F1 `signed-receipts`, F2/F3 `simulator-counter`. Insights don't carry it (G3a-03) |
| D-AI-03: writers may only submit `ai` | **FIXED** in the field, **spoofable** in the text | `detect.c:599-607`. But `"Rule-based summary: ..."` is accepted as AI text (G3a-06) |
| Minor: key separate from the parser | **PARTLY** | A forked verifier holds the key, and the parent wipes it (`detect.c:788-820`). Both processes are uid 290 (G3a-09) |
| Minor: state the referee's scope | **DONE** | `"verified":"numbers-and-receipts"` (`detect.c:589-591`). It overstates while G3a-01/02 stay open |
| Minor: "receipts" wording | **DONE** | The R1 template says "signed receipts" (`detect.c:556`) |
| G1-C3: rotation and `tt_detect` events | **Not verified** in a long run | The code relies on the in-place rotation from `80dbe5f` |
| D7 note: cache the chain verification | **DONE** | `detect.c:88-118`; timing in `AI_RESULTS.md`. `HANDOFF.md` "Known limits" still says "waits for a full chain verification on each read" (stale, G3a-11) |

## Findings

**G3a-01 · MAJOR · Numbers written as words pass the referee with the "verified" label**
- **File:** `telltale/qnx/src/detect.c:495-507`. Only ASCII digits are rejected (`isdigit`); every other character is copied through.
- **Evidence (target C, 10:33Z):**
  ```
  number words    HTTP 200 {"accepted":true,"insight":{"id":"I1","source":"ai","facts":"F1","text":"The cloud read your location 84 times; that is forty-seven times every night.","verified":"numbers-and-receipts",...}}
  number words 2  HTTP 200 {... "text":"A dozen trackers and over a hundred apps saw you on 7 nights.","verified":"numbers-and-receipts" ...}
  ```
  This breaks principle 2 ("every number must match a fact") and A3. LLMs write numbers as words all the time.
- **Correction:** in `referee()`, reject (case-insensitive, at word boundaries) these tokens, each with the reason `"number word '<w>' is not from a fact (use a placeholder)"`:
  - cardinals `zero`…`nineteen`, `twenty`…`ninety`, `hundred(s)`, `thousand(s)`, `million(s)`, `billion(s)`;
  - `dozen(s)`, `score`, `once`, `twice`, `thrice`, `half`, `quarter`, `couple`, `percent`, `%`;
  - ordinals `first`…`twelfth`, `twentieth`.

  Add `run_ai.sh` cases for "forty-seven" and "a dozen".
- **Owner:** QNX specialist.

**G3a-02 · MAJOR · Any fact value can sit in any slot, so verified numbers make false statements**
- **File:** `detect.c:318-345` (`fact_value` returns ids, seqs and counts alike) and `:430-450`.
- **Evidence (target C):**
  ```
  seq as count  HTTP 200 {... "facts":"F1,F3","text":"The cloud read your location 1977 times on 271 nights.","verified":"numbers-and-receipts" ...}
  ```
  1977 is a receipt seq, and 271 is a device uid.
- **Correction (QNX renders the unit, too):** count placeholders render with their unit, so a wrong unit becomes impossible:
  - `{F1.count}` → "84 signed receipts", `{F1.nights}` → "7 nights", `{F2.trips}` → "3 trips", `{F2.days}` → "1 day(s)", `{F3.requests}` → "1 location request(s)";
  - identifiers (`F1.seq_from`, `F1.seq_to`, `F3.uid`) are allowed only inside `[#{...}]`, or render as "receipt #N" / "uid N";
  - reject a bare unit word ("times", "nights", "trips", "days", "requests") that follows a rendered value.

  Update the D7 placeholder table in `HANDOFF.md` and the T-AI-2 prompt to match.
- **Owner:** QNX specialist (T-AI-2 owner informed).

**G3a-03 · MAJOR (honesty) · Insights built on the synthetic week are not labelled synthetic**
- **File:** `detect.c:555-558` (the R1 template), `:583-592` (`insight_json`); `contract/insight*.schema.json` (no `synthetic`/`evidence`).
- **Evidence:**
  - The facts say `"synthetic":true`.
  - R1 on C reads: "Rule-based summary: this car's location went to the cloud service under 84 signed receipts on 7 different nights ...", with no "synthetic".
  - The accepted AI insight in `AI_RESULTS.md` reads: "While you slept, the cloud read your car's location 504 times on 7 nights".

  A dashboard showing these insights would present simulated data as fact, which is against principle 5, `COMPLIANCE.md` B5 and the honest-scope rule.
- **Correction:**
  - In `insight_json` and the verdict, add `"synthetic":true|false` (true if any cited fact is synthetic) and `"evidence":"signed-receipts"|"simulator-counter"|"mixed"` (from the cited facts).
  - Change R1 to "...(synthetic demo week) ...".
  - Make both fields additive-required in `insight.schema.json`, `insights.schema.json` and `insight-response.schema.json` (a D7 amendment for the Captain).
  - T-WEB-5 must badge both.
- **Owner:** specialist, then Web.

**G3a-04 · MAJOR (correctness of facts) · F1 grows with every re-seeding of the same week**
- **File:** `detect.c:210-226` (counts every `cloud` row in 00:00–05:00, with no dedup); `locd.c:622-660` (the "1 per hour" limit is a `static` in locd's memory, so it resets on every locd restart or deploy).
- **Evidence:**
  - `AI_RESULTS.md` A2: `count=504 nights=7`. One seeding yields 84 overnight receipts (Kilo's clean target C shows 84), so 504 = **six seedings of the same week** (the ledger shows 525 → 630 synthetic rows).
  - My run: `F1 before: count=84 nights=7` → (restart locd, seed) → `F1 after second seeding: count=168 nights=7`, and R1 said "168 signed receipts".
  - The "independent awk recount" applies the same rule, so it cannot catch this.
  - F1 also merges any live cloud receipts in 00:00–05:00 into a fact flagged `synthetic:true`.
- **Correction:**
  1. Make seeding idempotent: `locd` refuses `seed week` (`EEXIST`) if the ledger already holds a `guardian|seed-synthetic` receipt after the last signed `demo-reset`. It finds this from the ledger on startup, not from a static.
  2. F1 counts distinct `syn@<ts>` values, and counts live and synthetic receipts separately (`count_synthetic`, `count_live`), or sets `synthetic` only when every counted row is synthetic.
  3. In `run_ai.sh`, assert F1 = the expected number for one seeding (12 per night, minus future slots).
  4. Regenerate `AI_RESULTS.md` on a fresh ledger.
- **Owner:** specialist.

**G3a-05 · MINOR · The insights buffer can overflow, and the overflow becomes an empty list with HTTP 200**
- **File:** `detect.c:43` (`OUT_CAP = 16384`) and `:704-718` (`EOVERFLOW`); `tt_httpd.c:1122-1160` (`ndjson_array` treats a read error as end of data).
- **Evidence (target C):** 16 accepted, quote-heavy insights (escaped to about 1.2 KB each) gave:
  ```
  200 ×16
  {"insights":[]} HTTP 200
  ```
  The rules insights vanished too, so one origin-gated client can blank the panel.
- **Correction:**
  - Raise `OUT_CAP` to 32768. Worst case is 16 × (2 × 600 + 160) plus the rules, about 23 KB.
  - In `ndjson_array`, return `NULL` on `read() == -1`, so the client sees a 500 ("Detector unavailable").
  - Optionally cap the escaped text at 600 bytes.
- **Owner:** specialist.

**G3a-06 · MINOR · The referee accepts accusations and a "Rule-based summary" prefix inside AI text**
- **File:** `detect.c:416-514`.
- **Evidence (target C):**
  ```
  accusation               HTTP 200 {... "text":"84 signed receipts prove your partner is stalking you." ...}
  rules prefix in ai text  HTTP 200 {... "source":"ai", "text":"Rule-based summary: the cloud read your location 84 times." ...}
  ```
  The scope is documented ("not interpretations"), but the second case visually defeats D-AI-03, and the first breaks the honest-scope rule (ARCHITECTURE §6).
- **Correction:** add a small deterministic deny-list to `referee()`: `rule-based`, `stalk`, `prove`/`proves`/`proof`, `guarantee`, `illegal`, `police`, `all trackers`, `always`, `never`. The reason should say "interpretation not allowed". The UI renders the source badge from `source`, never from the text.
- **Owner:** specialist (deny-list), Web (badge).

**G3a-07 · MINOR · An accepted insight freezes its numbers and has no provenance**
- **File:** `detect.c:625-637`.
- **Evidence:** I1 "…84…" stays in `/api/insights` with `verified` after F1 changes to 168 (G3a-04 run). An insight records `facts:"F1"`, but not the chain head or receipt range it was checked against.
- **Correction:**
  - Add `"chain_head":<entries>` and `"receipts":"#a-#b"` (the F1 range when F1 is cited) to each insight.
  - Drop AI insights whose cited facts changed, or mark them `stale:true`.

  This is also the "receipt provenance on each insight" judge item from the G1 decisions.
- **Owner:** specialist.

**G3a-08 · MINOR · Unrefereed numbers and unverified coordinates still reach the dashboard through `/api/history`**
- **File:** `tt_httpd.c:948-1060`; `telltale/web/src/historyAnalysis.ts:26,48` (on `main`).
- **Evidence:**
  - `tt_httpd` (no key) parses ledger lines **without HMAC verification**.
  - It keeps the top-level `"synthetic":true` even when live rows are included (`:1052`).
  - It now reads the **whole ledger on the `poll()` thread** (`:2250`); M2 read only the 32 most recent rows.
  - The browser computes its own "overnight" count (00:00–05:59, flagged at ≥ 10) over a 168 h window. QNX's F1 is 00:00–05:00 over all time, so the dashboard can show a second, different, unrefereed number next to F1.
- **Correction:**
  - (Web, T-WEB-5) Take every detection number on screen from `/api/facts` or `/api/insights` only; history is for the map.
  - (Specialist) Move `/api/history` onto the worker, or read only the tail of the ledger. Compute the top-level `synthetic` from the records (D7 amendment). State in the README that history rows are display-only and verification is `/api/verify`.
- **Owner:** Web + specialist.

**G3a-09 · MINOR · The key-holding verifier and the parser share uid 290**
- **File:** `detect.c:805` and `:862`.
- **Evidence:** both call `tt_set_identity(TT_DETECT)`. If a same-uid process can read the verifier's memory (for example through `/proc/<pid>/as`), a parser compromise still reaches the key. **Not verified** whether QNX 8.0 allows this with every ability denied.
- **Correction:** give the verifier its own uid (for example 291, read access to the key only before the drop), or use the Deputy's option: a `verify` command on `/dev/location-ctl`, answered by `locd`, which already holds the key. Cite the `/proc` access rule from the 8.0 docs in `HANDOFF`.
- **Owner:** specialist.

**G3a-10 · MINOR · The SSE `insight` and `fact` events are unauthenticated, and SSE text is truncated**
- **File:** `detect.c:523-529` (text escaped into 300 bytes); `tt_httpd.c` `valid_sse_type` relays any `insight` line in `events.jsonl`.
- **Evidence:** every producer holding the events fd (`locd`, `obd_gw`, `ble_sim` uid 280, `crashd`, `tt_detect`) can append a line typed `insight`, and SSE text is cut at about 300 characters while `GET` returns up to 600.
- **Correction (T-WEB-5):** treat SSE `insight` and `fact` only as "refetch" triggers, and render text only from `GET /api/insights`, which comes from `tt_detect`'s kernel-gated resmgr.
- **Owner:** Web.

**G3a-11 · MINOR (evidence) · `run_ai.sh` fails on a fresh deploy; the docs are stale**
- **File:** `test/run_ai.sh:49-52`; `locd.c` `seed_synthetic_week` (`EAGAIN` when there is no valid fix yet); `HANDOFF.md` "Known limits".
- **Evidence (target C, straight after `deploy.sh`):**
  ```
  seed-week: Resource temporarily unavailable
  FAIL: seed-week failed
  ```
  The script tolerates only "busy". `AI_RESULTS.md` A2 also reports 504 (G3a-04) without comment.
- **Correction:**
  - Retry `seed-week` on `EAGAIN` for up to 30 s (wait for a fix).
  - Add the probes from G3a-01, -02, -04, -05 and -06 as cases.
  - Fix the stale "Known limits" line.
  - Regenerate `AI_RESULTS.md`.
- **Owner:** specialist.

**G3a-12 · MINOR · Rejections are logged without a bound**
- **File:** `detect.c:516-521` and `:622`.
- **Evidence:** every rejected POST writes a `detect.log` line (no rotation) and a refusal event. Only G0-04 (local Origin) limits this.
- **Correction:** coalesce rejections, as `locd` does for refusals: at most 1 event per second, with a count.
- **Owner:** specialist.

**G3a-13 · INFO · Process and claims notes**
- **(a)** `TT_DEMO_BUILD` is defined in the default `Makefile`, so every build has the seeder. Say so in the README (fine for a hackathon).
- **(b)** The independent review `T-AI-1-r1.md` cites code that does not exist at the reviewed commit: `detect.c:1443-1480` "parse_json_string()" (the file has 892 lines). It files key separation under D-AI-03, and none of its attacks tried number words or type confusion. Treat it as weak evidence. The Captain may ask reviewers to paste `git show <sha>:<file> | sed -n` excerpts with their line references.
- **(c)** Real-time behaviour, verified:
  - Both `tt_detect` processes run at **10, SCHED_OTHER** (`pidin` on C); `locd` threads run at 10f/40f.
  - `tt_detect` reads the ledger through the filesystem, and `/dev/ble` and `/dev/obd` through message passing (priority inheritance), and never uses `locd`'s channels.
  - Seeding runs about 106 `fsync`s on `locd`'s main dispatch thread. It took under 1 s on C, and 19 of 20 concurrent `/dev/location-ctl` reads finished within the same second, 1 within a second (1-s resolution).
  - **SOS latency during seeding: not verified.** SOS runs on the separate FIFO-40 thread.

## The judge's view

**Strongest moments, once the fixes land:**
- A model writes "the cloud read your location 47 times", and QNX answers `422 number '47' is not from a fact`. The X-ray lights up `refusal: insight-rejected` from uid 290.
- The same insight rewritten with placeholders is accepted, with "verified against receipts #1876–#1977, chain intact".
- Facts are counts only, so even the AI's data flow appears on the X-ray at precision "counts".
- The rules fallback works with no key and no network.

This is a rare and memorable answer to "AI creativity". The AI is constrained by the operating system, and it fits an anti-stalking product.

**Weakest moments, as of today:**
- A judge (or the LLM itself) writes "forty-seven times" or "1977 times on 271 nights", and it shows as **verified**.
- The panel says "84 signed receipts on 7 nights" without saying it is synthetic, and the number changes to 168 after a redeploy.
- The browser's own overnight counter disagrees with F1.
- Any one of these, seen in the video, turns the innovation hook into a credibility problem.

## Top 5 actions (impact ÷ effort)

| # | Action | Impact | Effort | Owner |
|---|---|---|---|---|
| 1 | G3a-01 + G3a-02: a number-word deny-list and placeholders that render their own units; ids only in citations; `run_ai` cases | Restores the headline claim | ~2 h | Specialist |
| 2 | G3a-03: `synthetic` + `evidence` on every insight, an honest R1 wording, a schema amendment | Honesty end to end (rules §6, B5) | ~1 h | Specialist → Web |
| 3 | G3a-04 + G3a-11: idempotent seeding, F1 deduped and split live/synthetic, an EAGAIN retry, `AI_RESULTS.md` regenerated on a clean ledger | Correct facts, believable evidence | ~1.5 h | Specialist |
| 4 | T-WEB-5: a **live refusal of a natural hallucination** (a literal number and a spelled-out number), provenance per insight (G3a-07), counts only from `/api/facts` (retire `historyAnalysis` counts), SSE as a refetch trigger only (G3a-10) | Turns the architecture into the demo's wow moment (Innovation & AI → about 8) | ~0.5 day | Web (+ specialist for G3a-07) |
| 5 | G3a-05 + G3a-06: `OUT_CAP` and error propagation; a label-spoof and accusation deny-list | Robustness, no "Rule-based" impersonation | ~1 h | Specialist |

Optional, high wow (about 2 h): `locd` signs each accepted insight (`detect|insight|I3:F1@head`) through a uid-290-only control command, so the AI's words become part of the signed record.

## Notes for T-AI-2 (explainer) and T-WEB-5 (UI), from this gate

- **The explainer reads `GET /api/facts` and nothing else.** Enforce it with an allowlist in code: never `/api/history`, `/api/state` or `/api/ledger`, because history carries lat/lon. Send facts only to the Claude API, and log the exact prompt payload in the test evidence to prove "no coordinates leave the car".
- **Prompt the model to use placeholders only.** Forbid digits, number words and interpretations (stalking, proof), and stop it writing "Rule-based". **Expect 422s.** On a 422, show the reasons; never retry by pasting in numbers. Fall back to the rules text and label it so.
- **Mock LLM:** include one deliberate hallucination in the mock set, so the live-refusal path is exercised without a key. Label the mock as mock in the UI ("Demo explainer (offline)").
- **The UI renders the badges from fields** (`source`, `synthetic`, `evidence`, `verified`), never from the text. Show "QNX checked: numbers and receipts, not interpretations", and receipt provenance on each insight.
- **No unrefereed numbers next to insights:** retire the browser overnight counter, or label it "display only".
- **Disclosure:** the README and Devpost text state that Claude (via the API) writes the explanations, QNX verifies them, and AI-assisted development is disclosed (`clarification-reply.md`). Never commit the key.

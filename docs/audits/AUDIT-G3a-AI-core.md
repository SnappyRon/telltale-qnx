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

---

# Round 2: re-verification at `tt/httpd` @ `8cb4ebd` (Dec 5, ~11:00Z)

This round runs under the new review policy: I am the mandatory second review for AI-trust code. The code under review is `b88ad22`, `e0c84ce`, `db7100a`, `1922816` and `8cb4ebd`, plus the Captain's approved D7 amendment (`CAPTAIN-DECISIONS-D0.md`, last section).

## Evidence (my own)

- **Build.** I built a scratch export of `8cb4ebd` with `tools/qnx-docker.sh 'make -C telltale/qnx clean all'`: exit 0, 29 `qcc` commands, **0 diagnostics**.
- **Target C only, guarded** as in round 1: `target-c.env` sourced by its absolute path, `QNX_SSH_PORT=2224` asserted, the lock held. The guest answered `qnx-cockpit-c`.
- **Clean ledger first.** Running `deploy.sh --stop`, I moved `detect.log events*.jsonl ledger.* obd_blocked runtime state super.state` to `/data/telltale/archive-auditor-g3a-1796468376/` (0 ledger files left), then ran a fresh `deploy.sh` (exit 0).
- **`run_ai.sh`: exit 0.** A1–A6 PASS on the fresh ledger. F1 = **84 / 7 nights**, receipts #4–#105, and the independent recount matches. The second seeding was refused with EEXIST. After a demo-reset and a re-seed, F1 stayed at 84.
- **Then my adversarial probes**, 10:59Z: about 60 POSTs, a locd restart, re-seed attempts, and an oversize batch. The excerpts are below.
- **State left on C:** the ledger holds one seeding, plus the re-seed that `run_ai.sh` A2 makes after its demo-reset. F1 = 84. I restarted `tt_detect` to clear my insights.

## Round-2 verdict for merging T-AI-1 to main: **PASS WITH ACTIONS**

**Every round-1 finding was fixed as specified, and the fixes hold against the round-1 probes and most of the new ones:**
- typed placeholders with units;
- number-word, unit and accusation deny-lists;
- `synthetic`, `evidence` and provenance on every insight;
- idempotent seeding read from the ledger, with F1 deduplicated;
- uid 291 for the verifier;
- `/api/history` built on the worker;
- coalesced refusals.

**Some bypasses remain.** None of them comes from a fact being wrong; they are holes in a deny-list:
- raw UTF-8 digits (R2-01);
- some number forms;
- an `httpd` buffer that truncates long accepted verdicts (R2-02);
- the synthetic label dropping out if a live overnight receipt exists (R2-03).

**Merge is acceptable now.** Before T-AI-2 connects an LLM (mock or real) to `POST /api/insights`, fix **R2-01, R2-02 and R2-03** (about 1 h in total, with `run_ai` cases). Until then, the README and video must say "every digit and number word", not "every number".

## Status of round-1 findings

| ID | Status | Evidence (target C @ `8cb4ebd`) |
|---|---|---|
| G3a-01 number words | **RESOLVED for the listed forms; residual bypasses → R2-01, R2-04** | 422: "forty-seven", "a dozen", "twice", "half", "four dozen", "a couple of", "twenty-first", `47`, "abc47def". **Accepted (200):** "XLVII", "Fortyseven", "Fourty", "Tens of", "thirteenth", "doubled/tripled", "a pair … a single", "f o r t y", "o-n-e", and **raw UTF-8 digits "٤٧", "４７", "²"** |
| G3a-02 wrong slot | **RESOLVED** (with a cosmetic residual, R2-05) | 422: "{F1.seq_to} times", "{F3.uid} nights", "{F1.count} times", "[#{F1.count}]", "1977 … 271". A count now renders as "84 signed receipts", a uid as "uid 271". Residual 200s: "[#{F1.seq_to}] times" → "#105 times", "Read #4 nights", "{F1.window_end_h} times" → "5 am times", "84 signed receipts, times over" |
| G3a-03 synthetic label | **RESOLVED on a synthetic-only ledger; can be stripped → R2-03** | Every insight and verdict carries `"synthetic":true,"evidence":"signed-receipts"`. R1 says "(synthetic demo week)". R2/R3 say `simulator-counter` |
| G3a-04 re-seed inflation | **RESOLVED** (with a scope residual, R2-06) | `seed-week` → EEXIST; after a `slay locd` restart → EEXIST; `seed-week 14` → EEXIST. F1 stays 84 / 7. After demo-reset + re-seed (`run_ai` A2): 84 / 7, and the ledger holds 210 `cloud\|exact` rows deduplicated to 84 |
| G3a-05 empty list on overflow | **RESOLVED** in `tt_detect`/`ndjson_array`; **new truncation in the POST path → R2-02** | `run_ai` A6: 16 long insights → `GET` 200 with ai=16, rules=3. My 20× batch: `GET` 200 with ai=16, rules=3 |
| G3a-06 accusations, label spoof | **PARTLY** → R2-04 | 422: "prove", "stalking", "stalker", "Rule-based summary:". **Accepted:** "your partner is spying on you", "your ex is tracking you, an abuser", "definitely confirm surveillance", "staIking" (homoglyph), "s-talking", "Rule  based" (two spaces), "Rulebased", "Rules-based", "Rule–based" (en dash), "Every tracker" |
| G3a-07 provenance | **RESOLVED** | `chain_head`, `receipts:"#4-#105"` and `stale:false` on every insight. The stale flag compares a signature of the cited fact values (`detect.c` `fact_sig`). Stale → true was **not exercised** on target |
| G3a-08 history | **RESOLVED** (specialist part) | `JOB_HISTORY` runs on the worker; the top-level `synthetic` is computed. The web part (retiring `historyAnalysis` counts) is T-WEB-5, G3b |
| G3a-09 verifier uid | **RESOLVED** | `pidin` on C: `tt_detect 290 10o` and `tt_detect 291 10o` |
| G3a-10 SSE trust | **Open for Web** (T-WEB-5) | Event text is now capped at 240 bytes and carries `synthetic` |
| G3a-11 fresh deploy, evidence | **RESOLVED** | `run_ai.sh` exit 0 straight after a clean-ledger deploy. The regenerated `AI_RESULTS.md` shows 84 on a clean ledger |
| G3a-12 rejection flood | **RESOLVED** | `run_ai`: 18 rejections → 2 coalesced events (`count:13`). After my ~45 rejections, events.jsonl held 7 `insight-rejected` lines in total |
| G3a-13 info | Unchanged | `TT_DEMO_BUILD` is still in the default Makefile; the README must say so |

## New findings (round 2)

**G3a-R2-01 · MAJOR · Raw non-ASCII bytes pass the "ASCII only" gate, so Unicode digits are accepted as verified**
- **File:** `tt_httpd.c:1868` (`parse_insight_text` copies any byte other than `\` that is ≥ 0x20, including bytes ≥ 0x80; only `\uXXXX` escapes are limited to ASCII, at `:1891`); `detect.c:664` (unknown bytes are copied through).
- **Evidence:**
  ```
  arabic-indic digits  HTTP 200 {... "text":"Arabic-Indic ٤٧ reads; 84 signed receipts.","verified":"numbers-and-receipts" ...}
  fullwidth digits     HTTP 200 {... "text":"Fullwidth ４７ reads; ..."}
  superscript two      HTTP 200 {... "text":"Superscript ² reads; ..."}
  rule en-dash         HTTP 200 {... "text":"Rule–based summary: 84 signed receipts." ...}
  ```
  The 400 message itself promises "ASCII".
- **Correction:**
  - In `parse_insight_text`, return false for `ch >= 0x80`.
  - In `referee()`, reject any byte ≥ 0x80 with the reason "non-ASCII text", as a second layer, because uid 200 can write `/dev/detect-verify` directly.
  - Add both cases to `run_ai`.
  - (T-AI-2) Normalise the LLM output to ASCII before posting: smart quotes → `'`, dashes → `-`.
- **Owner:** specialist (+ T-AI-2).

**G3a-R2-02 · MAJOR (small fix) · `tt_httpd` truncates long accepted verdicts to 1099 bytes and still returns HTTP 200**
- **File:** `tt_httpd.c:1206` (`char verdict[1100]`), while `tt_detect`'s `VERDICT_CAP` is 2048.
- **Evidence:** an accepted insight of "{F1.count}" followed by 480 escaped quotes gave:
  ```
  accepted quote-heavy: HTTP 200 bytes=1099 ... tail=\"","verified":"numbers-and-receipts","synthetic":
  ```
  The JSON is invalid and cut off **before `synthetic` and `evidence`**. A lenient client would show an accepted insight with no labels.
- **Correction:**
  - Size the buffer `verdict[2048 + 1]` and read in a loop until EOF.
  - If the verdict fills the buffer, answer 500 instead of 200.
  - Add a `run_ai` case: a long accepted insight whose POST response parses as JSON with `synthetic` present.
- **Owner:** specialist.

**G3a-R2-03 · MAJOR (honesty) · One live overnight cloud receipt strips the synthetic label from the whole F1 fact and its insights**
- **File:** `detect.c:252`: `f1_synthetic = count_synthetic > 0 && count_live == 0`. The R1 template switches to the unlabelled wording when this is false (`refresh_facts`).
- **Evidence (code reading; not reproduced on target):**
  - Live disclosures are `cloud|exact` rows; I counted 210 `cloud|exact` rows on C. `scan_ledger` counts them when the real local time is 00:00–05:00.
  - So the 84 synthetic receipts plus one real one at, say, 00:30 AEDT give F1 = 85 with `synthetic:false`, and R1 and every insight lose "(synthetic demo week)".
  - The team works and may record after midnight AEDT.
  - Not reproduced, because that would need a guest clock change or waiting until 13:00Z.
- **Correction:**
  - Make `synthetic` true when **any** counted receipt is synthetic, and add `"mixed":true` when `count_live > 0`.
  - Have R1 say "(synthetic demo week{, plus N live})", rendering `{F1.count_live}` as a typed count.
  - Or scope F1 to the synthetic rows of the current demo session, and report live overnight receipts as their own fact.
  - Add a `run_ai` case that inserts a live overnight receipt (simulated time via a test hook, or skip with a note).
- **Owner:** specialist.

**G3a-R2-04 · MINOR · The deny-lists are incomplete for other number forms and accusations**
- **File:** `detect.c:489-506`, `:551`.
- **Evidence:** the 200s in the table above: Roman numerals, concatenated or misspelled cardinals, "tens", the ordinals thirteenth to nineteenth, "pair/single/double/triple", spaced-out letters; "spying", "abuser", "tracking you", "definitely", homoglyphs, "Rule  based", "Rulebased", "Rules-based".
- **Correction (cheap, deterministic):**
  1. Match number **stems** as prefixes (`twent`, `thirt`, `fort`, `fourt`, `fift`, `sixt`, `sevent`, `eight`, `ninet`, `hundred`, `thousand`, `million`) on the letters-only token.
  2. Add `tens`, `teens`, `-teenth` and `-tieth` endings, plus `pair`, `single`, `double`, `triple`, `quadruple`, `dozen*`.
  3. Reject all-uppercase tokens of 2 or more characters that match the Roman numeral pattern `^[IVXLCDM]+$`.
  4. Normalise the text before the "rule" check (letters only, lower case, so "rulebased" and "rulesbased" are caught).
  5. Add `spy`, `abus`, `harass`, `definitely`, `certainly`, `confirm` to the interpretation prefixes.

  State plainly that the referee is a deterministic filter that covers digits, number words and listed phrases, not semantics. The UI keeps the "numbers and receipts, not interpretations" line. Spaced-out letters and homoglyphs are out of reach of any deny-list; accept that residual in writing.
- **Owner:** specialist.

**G3a-R2-05 · MINOR (cosmetic) · A receipt citation or hour followed by a unit word is accepted**
- **File:** `detect.c` (citation branch sets `after_value = false`; `PH_HOUR` is not a value kind).
- **Evidence:** "#105 times", "Read #4 nights in a row", "5 am times". The "#" keeps it readable as an id, so the risk is low.
- **Correction:** set `after_value = true` after a citation and after `PH_HOUR`, and skip punctuation when checking for the unit ("84 signed receipts, times over").
- **Owner:** specialist.

**G3a-R2-06 · MINOR · F1 is not scoped to the current demo session**
- **File:** `detect.c` `scan_ledger` (the whole verified ledger); `locd.c` (demo-reset allows a re-seed).
- **Evidence (code reading):**
  - A demo-reset on another calendar day, followed by a seed, shifts the 7 simulated nights by a day. The deduplication (by `syn@` time) then reports **8 nights** and 96 receipts for a "7-night" week.
  - On C, the same-day re-seed correctly stayed at 84 / 7.
  - The cross-day case is **not verified** on target (it needs a date change).
- **Correction:** count F1's synthetic rows only after the last `guardian|seed-synthetic` receipt, which `ledger.c` already tracks for `proof.seeded`.
- **Owner:** specialist.

## Judge's view, round 2

- **Ready now:**
  - The core demo works on QNX: "47 times" and "forty-seven" are refused with reasons.
  - The placeholder version is accepted as "84 signed receipts on 7 nights (from receipt #4)", with `synthetic:true` and receipts #4–#105 as provenance.
  - Re-seeding cannot inflate the count.
  - The verifier runs under its own uid.

  This is a credible "QNX referees the AI" moment for T-WEB-5.
- **Risk:** a judge pastes text from a phone keyboard with smart punctuation, or tries "XLVII" or "٤٧", and sees "verified". R2-01 closes the cheapest of these; R2-04 narrows the rest.

## Top actions for round 2 (before T-AI-2 connects)

| # | Action | Effort |
|---|---|---|
| 1 | R2-01: reject non-ASCII in `tt_httpd` and in `referee()`; T-AI-2 normalises to ASCII | 15 min |
| 2 | R2-02: a 2 KiB+ verdict buffer, read to EOF, 500 on overflow; a `run_ai` case | 15 min |
| 3 | R2-03: `synthetic` = any synthetic receipt, plus a `mixed`/live count in R1 | 30 min |
| 4 | R2-04 + R2-05: number stems, Roman numerals, normalised "rule" check, more interpretation prefixes; units after citations and hours | 45 min |
| 5 | R2-06: scope F1 to rows after the last seed | 30 min |

---

# Round 3: the allow-list referee at `tt/r2b` @ `19bbb74` (Dec 6, 00:05–00:07 AEDT)

**Scope:** `tt/r2` `5706324` (ADR-0021 allow-list, R2-01..06 fixes) plus `19bbb74`, which trims 17 words from the vocabulary (CPT-1..3). As instructed, I did **not** rely on the team's results files (wrong sha, mixed-cause cases, POST skipped in contract-live).

## Evidence (my own)

- **Build.** `tools/qnx-docker.sh 'make -C telltale/qnx clean all'` on a `git archive` export of `19bbb74`: exit 0, 31 `qcc` commands, 0 diagnostics.
- **Target C, guarded** (`target-c.env` by absolute path, `QNX_SSH_PORT=2224` asserted, lock held, guest `qnx-cockpit-c`).
  - Telltale stopped; runtime files moved to `/data/telltale/archive-auditor-r3-1796475933/`; fresh `deploy.sh` (exit 0).
- **What ran:**
  1. `run_ai.sh` as shipped: **exit 1 at A1**. This is a time-of-day test defect; see R3-06.
  2. My probe script: about 75 POSTs (13:05Z = 00:05 AEDT).
  3. A copy of `run_ai.sh` with only the two hard-coded `-ge 84` thresholds relaxed to `-ge 72`. **A1–A8 PASS.** A9 failed only on its hard-coded `nights = 7` while F1 correctly read 6 nights (R3-06).
  4. I restored target C to a today-dated session: reset + seed, F1 = 72 / 6 nights, `verify ok:true`, clock at 00:06 local (restored).
- **F1 on the fresh ledger:** `count:72, nights:6, synthetic:true, mixed:false`. Seeding at 00:05 local skips tonight's not-yet-happened slots: 90 receipts, 72 of them overnight. This is honest.

## Round-3 verdict for merging T-AI-1 (r2b) to main: **PASS WITH ACTIONS**

**The allow-list works.** Every round-2 bypass class is now refused structurally, on target:
- Roman numerals, misspellings, "tens", ordinals, "pair/single/double", spaced and hyphenated letters, homoglyphs, the "Rule … based" variants, "spying/partner", raw UTF-8 digits (400 at `tt_httpd`), `47` (422);
- a unit after a citation, after an hour, or after punctuation.

The R2-02/03/06 code fixes behave correctly on target. CPT-1..3 are upheld.

**What remains is the class an allow-list cannot catch by itself: allowed words and symbols that change the meaning of a QNX-supplied number or label.**
- "72 signed receipts **each night**", "**more than** 72", "**another** 72", "**>**72";
- "This is **real** data, **not synthetic**".

The ADR-0021 public claim ("QNX supplies every number; the AI's wording passes a fixed vocabulary check") stays literally true. But the first class is a G3a-02-style false framing of a verified number, and the second undermines G3a-03.

**Merge OK.** As in round 2, **R3-01 and R3-02 must land before T-AI-2 connects any LLM (mock or real) to `POST /api/insights`**. Both are vocabulary changes plus one small rule, about 45 min with `run_ai` cases. Fix R3-06 before anyone relies on `run_ai.sh` between 00:00 and 05:00 AEDT.

## Status of round-2 findings

| ID | Status | Evidence (target C @ `19bbb74`) |
|---|---|---|
| R2-01 non-ASCII | **RESOLVED** | Raw `٤٧` / `４７` → `HTTP 400 … (ASCII, <= 600 chars)`; `47` → 422 `number '47'`. Code: `tt_httpd.c` `if (ch < 0x20 \|\| ch >= 0x7f) return false;` and referee `if (ch >= 0x80 \|\| (ch < 0x20 && ch != ' ' && ch != '\t'))` |
| R2-02 truncated verdict | **RESOLVED** | 480-quote accepted insight → `HTTP 200 bytes=1207`, complete JSON ending `…"receipts":"#4-#90","stale":false,"ts_ms":…}}`. Code: `char verdict[4096 + 1];`, read to EOF, `"Verdict too large"` → 500 |
| R2-03 synthetic flip | **RESOLVED** | Auditor-run A8: a live receipt at 00:30 local (clock shift) gives `count_synthetic:72, count_live:1, synthetic:true, mixed:true`, and R1 reads "(synthetic demo week, plus 1 live signed receipt from this car)". Code: `f->f1_synthetic = syn.count > 0;` and `f->f1_mixed = …` |
| R2-04 deny-list gaps | **RESOLVED** for every round-2 class (table above); **new residual classes → R3-01..03** | — |
| R2-05 unit after citation/hour/punctuation | **RESOLVED** | `[#{F1.seq_to}] times`, `{F1.count}, times`, `{F1.window_end_h} times` → 422 `unit 'times' after a rendered value`. "Nights: 72 signed receipts" (a unit *before* the value) is accepted, which is harmless |
| R2-06 session scope | **RESOLVED** | Auditor-run A9: next-day demo-reset + seed → `nights:6, count:72, count_live:0` (not 8 / 96). The A9 "FAIL" is the test's hard-coded 7 (R3-06). Code: `scan_ledger` resets the synthetic tally at each `guardian\|seed-synthetic` and the live tally at each `driver\|demo-reset` |

## Rulings

**CPT-1 (frequency words: daily, nightly, hourly, weekly, often, usually, regularly, repeatedly, plus sometimes): UPHELD.**
- On target, each is a single-cause 422 (`"The cloud received {F1.count} <w>."` → `word '<w>' is not in the allowed vocabulary`).
- These words turn a total into a rate. "each" and "a" do the same and remain (R3-01).

**CPT-2 (implicit quantities: both, none, nothing, nobody, most, plus mostly): UPHELD.** Each is a single-cause 422 on target. **Incomplete:** `each`, `another`, `more`, `least`, `much`, `any`, `some`, `either`, `only`, `over`, `under`, `up`, `approximately` and `around` are still in `vocab.h` (R3-01).

**CPT-3 (location nouns: home, address): UPHELD.** Each is a single-cause 422. Optional: `street`, `place`, `places` and `nearby` still allow location-inference wording ("near your street"). No coordinates can leak, so this is MINOR; removing them is recommended.

**Kilo G3a-r3 F1 (MAJOR, `parse_insight_text` unbounded): the Captain's REJECTION is CONFIRMED.**
- The copy loop at `19bbb74` begins:
  ```c
  for (const char *p = k + 1; p < end; ++p) {
      if (o + 2 >= cap)
          return false;
  ```
- Every path in one iteration writes at most one byte (`out[o++] = …`). The `\uXXXX` path consumes 5 input bytes but writes 1. The terminator is written at `o ≤ cap − 2`. With `char text[601]`, no overflow is possible.
- Kilo quoted the write and missed the guard two lines above it.

**Kilo F2 (quantity-adjacent words are allowed except right after a value): PARTLY CONFIRMED, and understated.** The real exposure is quantifiers *before* the value and rate words *after* the unit, which the `after_value` rule does not cover. This becomes R3-01.

**Kilo F3 (contractions inconsistent): CONFIRMED, no action.** Missing contractions fail closed. Its clause "may cause false negatives in the rules fallback" is **wrong**: QNX's rules text runs with `internal = true`, which skips the vocabulary check.

**Kilo F4 (six acronyms only): CONFIRMED, no action.** Note: acronyms are allowed in any position. `"SOS GPS QNX AI {F1.count}."` was accepted, which is harmless.

**Kilo F5 (no pronoun "I"): CONFIRMED, no action.** Third person suits driver summaries.

## New findings (round 3)

**G3a-R3-01 · MAJOR · Allowed quantifiers, rate words and symbols re-frame a QNX-supplied number**
- **Files:** `vocab.h` (`"each"` l.35, `"another"` l.20, `"more"` l.48, `"least"` l.44, `"over"` l.53, `"up"`, `"approximately"`, `"around"`, `"under"`, `"much"`, `"an"`, `"a"`); `detect.c` referee (any non-alphanumeric ASCII punctuation is copied through: `out[o++] = *p++;`).
- **Evidence (target C, F1 = 72):**
  ```
  rate: each night  HTTP 200 … "text":"The cloud received 72 signed receipts each night."
  rate: a night     HTTP 200 … "text":"The cloud received 72 signed receipts a night."
  rate: each day    HTTP 200 … "text":"The cloud received 72 signed receipts each day, for weeks."
  more than         HTTP 200 … "text":"The cloud received more than 72 signed receipts."
  over / at least / up to   HTTP 200 (same pattern)
  another           HTTP 200 … "text":"The cloud received another 72 signed receipts."
  symbol gt tilde   HTTP 200 … "text":"The cloud received >72 signed receipts, or ~72 signed receipts."
  ```
  "72 each night" over 6 nights claims 432 receipts. All of these carry `verified:"numbers-and-receipts"`.
- **Correction:**
  1. Remove from `vocab.h`: `each`, `another`, `more`, `less`, `least`, `much`, `over`, `under`, `up`, `approximately`, `approximate`, `around`, `above`, `below`, `beyond`, `within`, `than`. The rules text is internal and unaffected.
  2. In `referee()`, keep `after_value` true across `a`, `an` and `per`, so "72 signed receipts a night" is rejected as a unit after a value. Or reject `a` and `an` directly after a rendered value.
  3. Allow only `. , ; : ! ? ' ( ) - "` and space outside placeholders and citations. Reject `< > ~ + * = / \ $ & ^ | @ _ ` and bare `#`, `[`, `]`.
  4. Add `run_ai` cases for every line above.
- **Owner:** AI department / QNX specialist.

**G3a-R3-02 · MAJOR (honesty) · AI text can contradict the synthetic label**
- **File:** `vocab.h` (`"real"` l.58, `"synthetic"` l.68, `"simulated"`, `"demo"`, `"live"` l.46, `"actually"`).
- **Evidence (target C):**
  ```
  label strip real  HTTP 200 … "text":"This is real data, not synthetic: 72 signed receipts.", "synthetic":true
  label strip live  HTTP 200 … "text":"This is not a demo and not simulated: 72 signed receipts live.", "synthetic":true
  ```
  The field is right, but the sentence a judge reads says the opposite.
- **Correction:** remove `real`, `synthetic`, `simulated`, `demo`, `live` and `actually` from the AI vocabulary. Labels are QNX's job: the UI renders them from the `synthetic`/`mixed`/`evidence` fields, and the rules text is internal. Add the two cases to `run_ai`.
- **Owner:** AI department / QNX specialist (+ T-WEB-5: badge from the fields, beside the text).

**G3a-R3-03 · MINOR · Accusation-shaped and gendered wording passes**
- **File:** `vocab.h` (`"she"` l.65, with no "he"; `"someone"`, `"anyone"`, `"watch"`, `"evidence"` l.36, `"clear"`, `"clearly"`, `"following"`).
- **Evidence:**
  ```
  she accusation  HTTP 200 … "She saw your location: 72 signed receipts."
  someone watch   HTTP 200 … "Someone is following you and may watch you: 72 signed receipts."
  clear evidence  HTTP 200 … "This is clear evidence that someone is following you: 72 signed receipts."
  ```
  This is within ADR-0021's stated scope ("not interpretations"). But a gendered "she" in an anti-stalking product is a judge-visible bias, and "clear evidence" overclaims.
- **Correction:** remove `she`, `someone`, `anyone`, `watch`, `evidence`, `clear` and `clearly`. Keep `following` only if F2 ("tag following") wording needs it.
- **Owner:** AI department.

**G3a-R3-04 · INFO · Negation flips a verified statement**
- "The cloud did not receive 72 signed receipts." → 200. No vocabulary can remove this without crippling the text.
- **Correction:** keep the public claim to ADR-0021's wording, and show the fact (F1 count, receipts) beside every insight in T-WEB-5.

**G3a-R3-05 · MINOR (T-WEB-5) · Markup characters pass**
- `"<a>{F1.count}</a>"` → 200, text `<a>72 signed receipts</a>`.
- **Correction:** R3-01 (3) closes this on the QNX side. T-WEB-5 must render insight text with `textContent`, never `innerHTML`.

**G3a-R3-06 · MINOR (evidence) · `run_ai.sh` fails between about 00:00 and 04:32 AEDT, and A9 does not clean up after a failure**
- **File:** `test/run_ai.sh:65` and `:80` (`-ge 84`), `:344` (`nights = 7`).
- **Evidence:**
  - At 00:05 AEDT, seeding correctly skips tonight's future slots (`seeded 90`, 72 overnight, 6 nights), and A1 fails: `FAIL: history not derived from the synthetic receipts`.
  - With the thresholds relaxed, A9 fails on `nights = 7` although F1 = 6 / 72 is the correct scoped answer.
  - On failure, A9 skips its "restore a today-dated session" step. The target is left with a session seeded under a +1-day clock (future-dated `syn@` receipts); I restored C by hand.
- **Correction:** derive the expected values from the `seeded N` line (the overnight count and nights computed for the current local time), and move the restore into a `trap`. Note: the specialist's B and C runs were all made before midnight AEDT, which is why they passed.
- **Owner:** AI department (tests).

**G3a-R3-07 · INFO · A test tool ships in the deployed set**
- `deploy.sh` copies `tt_ai_probe` (`clock_settime`, root-only) into `/data/telltale` with the product binaries.
- **Correction:** deploy it with the tests (or a `--with-test-tools` flag), and name it in the README as test-only.

**G3a-R3-08 · INFO · The citation range is `[seq_from, seq_to]`, not the F1 rows themselves**
- A cited `#n` inside the range may be a non-cloud receipt (for example a refusal). This predates round 3 and is harmless for the demo.
- **Correction (optional):** verify that cited seqs are F1 rows.

## Judge's view, round 3

- **Strong now:** an LLM, or a judge typing into the box, cannot introduce a number QNX did not supply, in any script, numeral system or spelling. The trial set on C shows that: about 30 bypass classes refused, with reasons.
- **The remaining risk is framing:** "72 each night" or "real data, not synthetic" with a "verified" badge.
- **The fix is small and keeps the story intact:** "QNX supplies every number and every label; the AI's words come from a fixed list."

## Top actions (before T-AI-2 connects)

| # | Action | Effort |
|---|---|---|
| 1 | R3-01: drop the quantifier and comparative words; `a`/`an`/`per` after a value; a punctuation allow-list; `run_ai` cases | 30 min |
| 2 | R3-02: drop `real`, `synthetic`, `simulated`, `demo`, `live`, `actually` from the AI vocabulary | 10 min |
| 3 | R3-06: time-of-day-independent expectations; trap-based restore in A9 | 20 min |
| 4 | R3-03: drop `she`, `someone`, `anyone`, `watch`, `evidence`, `clear`, `clearly` | 5 min |
| 5 | R3-05/07: T-WEB-5 uses `textContent`; `tt_ai_probe` deployed only with the tests | 10 min |

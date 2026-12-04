# Captain's plan: QNX Global Hackathon 2026

Status: **PROPOSAL, NOT APPROVED** (Operator, Dec 3: "we still need to further confirm before we roll it"). Counter-strategy review in progress: `docs/research/qnx-counter-strategy-and-alternative-innovation.md` · Written Dec 3, 2026, 02:30 AEDT · Captain: Claude (this session)

Deadline: **Dec 15, 2026, 2:00 PM ET = Dec 16, 6:00 AM AEDT** (the Mac's timezone). About 12.5 days left.

Evidence tags: **[Doc]** stated by organizers, project pages, official records or our code · **[Analysis]** Captain's interpretation · **[Unverified]** still to confirm.

---

## 1. Competitive research assessment

Full details in `docs/research/qnx-hackathon-winners.md`. Re-checked today:

- **[Doc]** Every past QNX event was a 24–36 h in-person student hackathon with free Raspberry Pi kits. This Global Hackathon is the first open, online, 6-week edition with a public 4-criterion rubric. **There are no past winners of this exact competition.**
- **[Doc]** Judges' recorded praise: completeness, polish, end-to-end feel, documentation, resilience through setbacks, commercialization thinking. *No* recorded praise for raw complexity.
- **[Doc]** 8 of 9 verified winners used physical hardware; 2026 winners often ran AI on QNX itself (TFLite, llama.cpp).
- **[Analysis] Winning formula = a specific human problem + a finished, demonstrable system + a clear reason it needs QNX + polish.** Complexity and deep QNX APIs were *not* typical of winners, so in this competition they're a differentiator, not the price of entry. This competition also adds explicit **Design** and **Innovation & AI** criteria that student events didn't publish.
- **[Doc]** Past cockpit/fault-tolerance entries (India eHack) had console/LED/OLED UIs, no forged-data defence, and no measured recovery times with a method.
- **[Doc]** The current gallery isn't public (checked Dec 3), so real competitors are unknown.

## 2. Official hackathon assessment

From the official rules (qnx.devpost.com/rules, pasted in full by the Operator on Dec 2):

| Item | Rule [Doc] | Implication |
|---|---|---|
| Deadline | Dec 15, 2026, 2:00 PM ET | Internal deadline: submit **Dec 14 AEDT evening**, keeping a full day of buffer |
| Project | Runs on or targets QNX 8.0, including QEMU | QEMU is fully allowed |
| New work | Created Nov 2 – Dec 15, 2026 | ✅ Repo created Dec 2 |
| Repo | Public, OSS license detected in the About section, *proves it builds/runs on QNX* | ✅ MIT detected; make public before submitting |
| Instructions | QNX version, target, toolchain | Partly done |
| Evidence of QNX use | Name the files/functions/output | ✅ `qnx_core/README.md` table |
| Video | < 3 min, public YouTube, shows it running on the target, no copyrighted music or third-party marks | Must show QNX console + measurements |
| Category | One: we pick **Automotive & Mobility** | |
| Judging | Stage 1 pass/fail (fits theme, uses QNX), then **4 equal criteria**: Technological implementation, Design, Potential impact, Innovation & AI creativity. "May utilize… automated AI-driven analysis" | The README and description must be machine-readable and explicit |
| Prizes | Max **one** overall prize (Grand $10k or a category prize $4k / runner-up $2k / honorable mention $1k) + **one** bonus ($3.5k: Best use of QNX-specific technologies *or* Best tutorial) + Community Choice | |
| IP / help | Work must be the Entrant's own ideas and creativity; third-party technical assistance is allowed if the Entrant owns the result | **[Analysis]** AI-assisted coding isn't explicitly addressed. Risk is low because the ideas and direction are the Operator's, but we'll disclose AI assistance in the README to be safe |
| Hardware | May be asked to provide physical access if not widely available | QEMU avoids this entirely |

**Award targets:**
- **Primary:** Best of Automotive & Mobility ($4k).
- **Secondary:** Best use of QNX-specific technologies ($3.5k bonus), Grand Prize (stretch), Community Choice (video-driven).
- **Tutorial bonus:** we can still publish the "QNX 8.0 on Apple Silicon" tutorial, but a project can win only one bonus, and the QNX-tech bonus fits us better.

## 3. Existing project assessment (verified in code, not taken from the report)

| Capability | State | Evidence |
|---|---|---|
| QNX C core: supervisor, hub, 3 sensors, rogue ECU | ✅ Working | commits `16b2780`, `be17e26`; runs on QNX 8.0 QEMU |
| Resource manager `/dev/vehicle` + `message_attach` private messages | ✅ | `qnx_core/src/hub.c` `main()`, `io_read()`, `on_message()` |
| Kernel-verified sender pid, HMAC-SHA256, replay check | ✅ | `hub.c` `handle_report()` |
| Priority inheritance | ✅ Observed | `pidin` showed hub thread at the sender's priority |
| Watchdog + respawn | ✅ After the SMP bug fix | 0 false kills / 90 s |
| **Recovery measurements** | ⚠️ **Not yet rigorous** | See below |
| SwiftUI dashboard | ❌ **Not started** (`mac_cockpit/` is empty) | |
| AI co-pilot | ❌ **Not started** (`ai_copilot/` is empty) | |
| Python on QNX target | ❌ **Absent** (verified: `which python3` empty) | Anything on QNX must be C/C++ |
| Physical hardware | ❌ None | QEMU (TCG) on an Apple M5 |

**What the "2 ms respawn / 7–10 ms recovery" numbers really are:**
- `detect_us` is when the supervisor's `waitpid()` returns. The time from the crash itself to the kernel waking the supervisor is **not measured**.
- "Respawn" = `posix_spawn` returning. "Recovery" = the hub receiving the **first valid signed report** from the new pid, minus `detect_us`. That's *time to valid data*, not full functional recovery (e.g. it ignores the dashboard catching up).
- **Sample size: about 3–6 manual trials. No percentiles, no load testing, no repeatability evidence.**
- Environment: QNX 8.0 in **QEMU TCG** (software-emulated Cortex-A57, 2 vCPU) on an Apple M5. Not comparable to real hardware.
- **Verdict:** a promising indication, not yet a publishable result. Fixed by task **T-PERF-01**.

## 4. Innovation opportunities (verified gaps)

1. **[Doc]** Blank-cluster software failures are a **real, recurring recall problem** under FMVSS 101 (controls and displays):
   - Nissan Kicks, 51,598 vehicles, 2026 (NHTSA 26V331)
   - Kia EV9, 2024 (24V757)
   - Ram 2500/3500 12" cluster, 2025 (25V826)
   - Kia Soul/Telluride, 2023 (23V298)
   - Ford/Lincoln, 2019 → re-recalled 2026 (19V076 → 26V372)

   No past QNX entry framed itself around this.
2. **[Doc]** **CAN injection theft** (2023, Toyota RAV4, documented by Canis Automotive Labs): forged ECU messages are accepted because in-vehicle networks trust any sender. Industry experts call for "zero-trust" approaches. No past QNX entry defended against forged sensor data.
3. **[Analysis]** Measured, repeatable recovery numbers (none published by past entries).
4. **[Analysis]** A professional operator-facing UI tied to real system state (past cockpit entries had none).

## 5. Competitive concepts (scored)

Scores 1–5. "Rubric" = the four official, equally weighted criteria (Tech / Design / Impact / Innovation & AI). "Feasibility" is internal.

| # | Concept | Tech | Design | Impact | Innov+AI | **Rubric /20** | Feasibility /5 | Reuses current work |
|---|---|---|---|---|---|---|---|---|
| A | Keep as-is: "self-healing cockpit" (generic) | 4 | 3 | 2 | 3 | 12 | 5 | 100% |
| **B** | **"Never-Blank Cluster": a fail-operational, zero-trust instrument cluster on QNX, framed on documented blank-cluster recalls + CAN-injection spoofing** | 5 | 4 | 5 | 4 | **18** | 4 | ~80% |
| C | Zero-trust sensor gateway only (security-first) | 4 | 3 | 4 | 3 | 14 | 4 | ~70% |
| D | EV battery thermal-runaway early warning on QNX edge AI | 3 | 4 | 4 | 4 | 15 | 2 (simulated chemistry lacks credibility) | ~40% |
| E | "QNX Resilience Lab": chaos-testing host tool (Developer Tooling category) | 4 | 3 | 3 | 3 | 13 | 4 | ~60%, but loses the cockpit story |

## 6. Recommended strategy: Concept B, "Never-Blank Cluster"

**One-line pitch:** *Cars keep getting recalled because a software fault blanks the instrument cluster. This QNX 8.0 cluster core isolates every function, rejects forged sensor data, and heals itself in milliseconds, and it **proves** it with live, measured fault injection.*

**Why B:**
- It's the existing project, **repositioned onto an evidence-backed problem**. Nothing is thrown away.
- It's a problem QNX's own judges know intimately (cluster safety is QNX's core automotive market).
- It turns our strongest assets (isolation, recovery, anti-spoofing) into *the* story.

**Honesty rule (written into the README and video):** this is a proof of concept on emulated hardware with simulated sensors. **We never claim it would have prevented any specific recall**, and never call it certified or production-ready.

**New capabilities, chosen for rubric value:**

| # | Capability | Why | Priority |
|---|---|---|---|
| N1 | **Benchmark harness** (N ≥ 100 faults per scenario, median/p95/max, idle vs CPU-load, crash-instant timestamp via shared memory) | Turns claims into evidence. Tech + Impact | **Must** |
| N2 | **Web cluster (TypeScript), served by the QNX hub itself** (HTTP + SSE in C on QNX), driven only by live telemetry, with a "system health" view. *Changed Dec 3 from SwiftUI: judges on any OS can run it, past winners used web, and QNX serving its own HMI strengthens the QNX story* | Design criterion; the visual gap in past entries | **Must** |
| N3 | **QNX-side fallback "safety display"** (text cluster on the QNX console: speed + telltales) that keeps running even if the rich UI or the hub dies | Mirrors the real industry split between a safe cluster and a rich UI; the "never blank" money shot | **High** |
| N4 | **Edge anomaly detector in C on QNX** (plausibility and rate-of-change checks; thermal-drift trend), deterministic and measured | The Innovation & AI rubric expects AI/intelligence; deterministic first | **High** |
| N5 | **AI co-pilot on the Mac** (LLM explains incidents, **grounded in and validated against** QNX telemetry; never controls anything; app works without it) | Innovation & AI; matches the 2026 winner pattern (Praxis-style validation) | **High** |
| N6 | `secpol` policy restricting which processes may talk to the hub | Strong for the QNX-tech bonus | **Nice** |
| N7 | `tracelogger` kernel trace screenshot of sensor → hub messaging | QNX-tech bonus evidence | **Nice** |
| — | Physical Raspberry Pi port | Removes the "no hardware" gap, but adds integration risk. **Operator decision** (cost) | **Defer unless the Operator has a Pi** |

## 7. Technical architecture

```
QNX 8.0 (QEMU aarch64le)                                         macOS
┌──────────────────────────────────────────────────────┐   ┌───────────────────────────────┐
│ cockpit_supervisor  FIFO 50  spawn/waitpid/respawn    │   │ Browser: web cluster (TS)     │
│ vehicle_hub (/dev/vehicle resmgr)                     │   │  - gauges, telltales          │
│   receiver: HMAC + kernel pid + replay check          │   │  - system health / faults     │
│   watchdog thread FIFO 45: deadline misses, kills     │TCP│  - fault-injection controls   │
│   anomaly detector (N4, C) FIFO 40                    │9090│  - measured recovery timeline │
│   http/SSE thread FIFO 8 (serves UI + live stream) ───────▶  AI co-pilot (N5, grounded)   │
│ sensors ×3 FIFO 30/25/20 (timer pulses, signed)       │   │ Python service (optional)     │
│ safety_display (N3) FIFO 35: reads /dev/vehicle, text │   └───────────────────────────────┘
│ rogue_ecu (attack simulation)                         │
│ bench tools (N1): fault injector + timestamp shm      │
└──────────────────────────────────────────────────────┘
```

- **Dashboard delivery (decided Dec 3):** the hub serves the static web UI and an SSE live stream over HTTP from QNX; fault commands arrive by HTTP POST. The raw TCP 9090 JSON-lines stream stays for tools and the AI service.
- **Telemetry protocol:** JSON lines (existing). Add a `protocol_version` field and per-frame HMAC so the Mac can verify integrity too (cheap; reuses `sha256.c`).
- **AI boundary:** the LLM only sees verified telemetry and the black-box log; its output is labelled "explanation", is checked against numeric facts, and is never sent back to QNX.

## 8. Wow-factor strategy (all real, all measured)

1. **"Pull the plug" moment:** crash the speed sensor live. The cluster needle never freezes, and the UI shows *"recovered in 7.3 ms"* from the hub's own measurement.
2. **"Kill the screen" moment (N3):** quit the Mac app. The QNX console safety display keeps showing speed and telltales. "The rich UI can fail; the safety display can't."
3. **"Car thief" moment:** a rogue ECU injects "250 km/h". All packets are blocked, with the kernel-verified pid shown on screen, tied to the documented CAN-injection theft.
4. **Benchmark card:** N=100 recovery distribution (median/p95/max) under idle and under load, shown in the README and video.

## 9. Design direction (for the Figma department)

- **Identity:** "precision instrument". Automotive cluster crossed with avionics PFD; calm, dark, high-contrast. No neon glow and no fake gauges: every number on screen comes from QNX.
- **Two modes:** *Drive* (cluster: speed, RPM, gear, battery, tires, telltales) and *System* (processes with priorities, message flow, fault timeline, recovery-time histogram).
- **State colors:** OK / stale / recovering / tampered / safety-fallback, with icon + text, never color alone (accessibility).
- **Motion:** needles eased at 60 fps; fault states animate in ≤ 150 ms; no gratuitous animation.
- **Deliverable:** an editable Figma file with a design system (tokens, components, states) **before** SwiftUI implementation goes beyond its skeleton.

## 10. Engineering organization (proposed; needs Operator approval to launch)

Constraints: each agent spends the Operator's own subscriptions and usage. Two writers never touch the same files. Each department works in its **own git worktree/branch**, and the Captain merges.

| Department (merged where sensible) | Implementer | Reviewer | Backup |
|---|---|---|---|
| QNX Core + Resilience + Security (C) | `QNX-CORE-IMPLEMENTER-CODEX` (Codex CLI, Herdr pane) | `QNX-CORE-REVIEWER-CLAUDE` (Claude Code subagent) | `QNX-CORE-BACKUP-OPENCODE` |
| Performance + QA | `QNX-PERF-IMPLEMENTER-CLAUDE` (Claude Code, Herdr pane) | `QNX-QA-REVIEWER-CODEX` | `QNX-PERF-BACKUP-KILO` |
| Web Cockpit (TypeScript) + QNX HTTP/SSE endpoint | `QNX-WEB-IMPLEMENTER-CLAUDE` (Claude Code, Herdr pane) | `QNX-WEB-REVIEWER-CODEX` | `QNX-WEB-BACKUP-QWEN` |
| UI/UX + Figma | `QNX-FIGMA-IMPLEMENTER-CLAUDE` (Claude + Figma connector) | `QNX-FIGMA-REVIEWER-CLAUDE` (separate subagent, fresh context) | — |
| AI / Edge intelligence | `QNX-AI-IMPLEMENTER-CODEX` (later phase) | `QNX-AI-REVIEWER-CLAUDE` | — |
| Research + Demo/Submission | Captain + `QNX-RESEARCH-IMPLEMENTER-CLAUDE` subagent | Operator (final say on story) | — |
| Watchdog | `QNX-WATCHDOG-CLAUDE` (Herdr pane; reads `STATUS.md`, `herdr agent list`, git branches, test logs) | reports to Captain | — |

**Not yet verified:**
- **[Unverified]** whether each CLI is logged in, and which model each runs. The Captain will smoke-test each before its first assignment.
- **[Unverified]** whether the Figma connector is authenticated to the Operator's Figma account.
- The Watchdog **cannot** see usage quotas. It reports only what it can observe.

## 11. Roadmap (AEDT)

| Dates | Milestone | Departments |
|---|---|---|
| Dec 3 | Approve plan; smoke-test agents; T-RES-01, T-FIGMA-01, T-PERF-01 start | Research, Figma, Perf |
| Dec 3–5 | Figma design system + Drive/System screens; QNX HTTP/SSE endpoint + web skeleton on live telemetry (T-WEB-01) | Figma, Web, Core |
| Dec 4–6 | Benchmark results (N≥100); N3 safety display; protocol v1 + frame HMAC | Perf, Core |
| Dec 6–8 | Web UI built from Figma; N4 anomaly detector | Web, Core |
| Dec 8–9 | N5 grounded AI co-pilot; end-to-end QA of all fault scenarios | AI, QA |
| **Dec 10, 23:59** | **Feature freeze.** Bug fixes only after this | all |
| Dec 11–12 | README rewrite, architecture diagram, benchmark report, AI-use disclosure, tutorial | Demo |
| Dec 12–13 | Video script, recording (+ backup take), YouTube upload | Demo + Operator |
| **Dec 14** | **Repo public, Devpost submitted** | Operator |
| Dec 15 | Buffer only | |

## 12. Award alignment matrix

| Feature / deliverable | Tech impl. | Design | Impact | Innovation & AI | QNX-tech bonus |
|---|---|---|---|---|---|
| Resmgr `/dev/vehicle`, message passing, pulses, priority inheritance | ● | | | ● | ● |
| Supervisor + watchdog + respawn | ● | | ● | | ● |
| Benchmark harness, N≥100, percentiles (N1) | ● | | ● | | ● |
| Kernel-pid + HMAC + replay defence | ● | | ● | ● | ● |
| Web cluster served by QNX + system view (N2) | | ● | ● | | |
| QNX safety fallback display (N3) | ● | ● | ● | ● | ● |
| Edge anomaly detector in C (N4) | ● | | ● | ● | ● |
| Grounded AI co-pilot (N5) | | ● | ● | ● | |
| Recall + CAN-injection problem story (cited) | | | ● | | |
| Video: live faults + measured recovery | | ● | ● | ● | ● |
| README "where QNX is used" + disclosures | ● | | | | ● |

## 13. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Scope creep (too many features) | High | Feature freeze Dec 10; Must/High/Nice tiers; Watchdog flags low-value work |
| Agents collide on files | Medium | One worktree per department; Captain merges; file ownership written in the brief |
| "No hardware" weighs against us | Medium | Video proves real QNX; README explains QEMU reproducibility; optional Pi (Operator) |
| QEMU timing noise | Medium | Report the environment honestly; percentiles; never compare to hardware |
| AI hallucination in co-pilot | Medium | Grounding + numeric validation + "explanation only" label + works without AI |
| Figma connector unauthenticated | Low–Med | Check first; fallback: design spec in markdown + SwiftUI previews |
| AI-assistance eligibility | Low | Operator owns ideas and direction; disclose AI tooling in README |
| Video quality / time | Medium | Script by Dec 12; record twice; keep fallback footage |

## 14. First agent assignments (ready to send after approval)

### T-PERF-01: Rigorous recovery benchmark
| Field | Content |
|---|---|
| Expert role | Senior QNX real-time performance engineer (10+ yrs QNX Neutrino, latency measurement, statistical benchmarking of embedded systems). Persona sets the standard only; it's not a claim of real credentials. |
| Objective | Replace anecdotal recovery numbers with a reproducible benchmark: ≥100 trials per scenario, median/p95/p99/max |
| Product context | The "7 ms recovery" claim is the centre of our demo and README |
| Competitive purpose | No past comparable entry published measured recovery; this is our evidence edge (Tech, Impact, QNX bonus) |
| Technical context | `qnx_core/src/{hub,supervisor,sensor,common}.c`, `cockpit.h`; deploy via `tools/qemu/deploy-core.sh`; build in the licensed container (`tools/qnx-docker.sh`); QNX in QEMU |
| Research | QNX 8.0 docs: `ClockCycles`, `SYSPAGE_ENTRY(qtime)`, `shm_open`/`mmap`, `waitpid`, `posix_spawn`, scheduling; `tracelogger` docs (optional) |
| Implementation | (1) Shared-memory slot where a sensor stamps `cockpit_now_us()` immediately before an injected fault, so **crash→detect** latency is measurable. (2) `bench_recovery` C tool on QNX: injects N faults per scenario (SIGSEGV crash, hang→watchdog, hub crash), collects crash→detect, detect→respawn, detect→first-valid-data, data-gap; writes CSV. (3) A CPU-load scenario (a low-priority hog per core). (4) A Mac-side script producing summary stats + a markdown table. |
| Quality | No change to production behaviour when benchmarking is off; no `-Wall -Wextra` warnings; same toolchain flags |
| Constraints | QEMU only; don't touch the SwiftUI dir; work in branch `perf/benchmark` |
| Acceptance | ≥100 trials × 4 scenarios × 2 load conditions complete without false watchdog kills; CSV + summary committed to `docs/benchmarks/`; methodology section lists environment, N, clock source and limitations |
| Verification | Raw CSV, the command to reproduce, the reviewer re-runs 1 scenario and gets a median within ±30% |
| Reviewer | `QNX-CORE-REVIEWER-CLAUDE` |

### T-FIGMA-01: Design system + two key screens
| Field | Content |
|---|---|
| Expert role | Senior automotive HMI and product designer (digital clusters, avionics-inspired instrumentation, native macOS apps, accessibility); persona as standard only |
| Objective | Editable Figma file: tokens, components (gauge, telltale, process row, fault card, recovery histogram, AI card), states (OK, stale, recovering, tampered, fallback), Drive + System screens at 1440×900 |
| Product context | "Never-Blank Cluster"; every element must map to a real field in the telemetry JSON (`qnx_core/src/hub.c` `render_json()`) |
| Competitive purpose | The Design criterion; past cockpit entries had no real UI |
| Research | Production EV/ICE clusters; avionics PFD principles; WCAG contrast; Apple HIG for macOS |
| Quality | No fictional data fields; no neon or excess glow; colour + icon + text for every state; readable at a glance |
| Constraints | Original visuals only: no car brand marks, no copied cluster designs |
| Acceptance | Figma link; all states shown; a token table exported to `docs/design/tokens.md`; reviewer approval |
| Reviewer | `QNX-FIGMA-REVIEWER-CLAUDE` (fresh context, not the implementer) |

### T-RES-01: Problem-evidence pack
| Field | Content |
|---|---|
| Expert role | Automotive safety and regulatory research analyst (NHTSA recall data, FMVSS, automotive cybersecurity) |
| Objective | A cited fact sheet: each blank-cluster recall (campaign no., maker, model years, vehicle count, cause, remedy, FMVSS cited) from NHTSA primary documents; the CAN-injection case from the original technical write-up |
| Acceptance | Every number links to a primary source (static.nhtsa.gov PDF or the author's write-up); no number without a source; `docs/research/problem-evidence.md` |
| Reviewer | Captain |

### T-WEB-01: QNX-served web cockpit skeleton (replaces T-MAC-01, Dec 3)
Will be issued with the full brief once the design tokens exist: a minimal HTTP/1.1 + SSE server thread in `vehicle_hub` (C, low priority, static files from `/data/cockpit/www`), a TypeScript front end with auto-reconnect (the hub can restart), a typed model matching `render_json()`, fault buttons via POST, and parser tests.

---

## Captain's scorecard (honest, today)

| Area | /10 | Main gap → owner |
|---|---|---|
| Problem significance and validation | 5 → target 9 | Recall + CAN-injection evidence pack → Research |
| Originality | 6 | Repositioning + N3 fallback display → Core |
| QNX utilization | 8 | secpol/tracelogger (nice) → Core |
| Architecture | 7 | Protocol v1, frame HMAC → Core |
| Innovation depth | 6 | N4 + N5 → AI/Core |
| Functional completeness | 4 | No UI yet → Web |
| Performance evidence | 3 | N1 benchmark → Perf |
| Security and resilience | 7 | Measured; secpol → Core |
| UI/UX | 1 | Figma + web UI → Design/Web |
| Demo wow factor | 4 | Four moments in §8 → Demo |
| Reliability and testing | 5 | Automated fault QA → QA |
| Storytelling | 3 | Script after evidence pack → Demo |
| Rubric alignment | 6 | Matrix §12 → Captain |
| Submission readiness | 3 | README, video, public repo → Demo |

These are internal quality scores, not predictions of judges' scores.

## Decisions needed from the Operator

1. **Approve Concept B** ("Never-Blank Cluster"), the repositioning of the current project.
2. **Approve the agent organization** in §10. Each agent uses your own subscriptions; I'll smoke-test logins first.
3. **Hardware:** do you own a Raspberry Pi 4/5? No purchase without your approval.
4. **Figma:** OK to create the design in your Figma account through the connector?

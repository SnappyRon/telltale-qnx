# Counter-strategy and alternative innovation: QNX Global Hackathon 2026

Dec 3, 2026. Captain: Claude. Requested by the Operator after reviewing `docs/strategy/captain-plan.md`.

The original research (`docs/research/qnx-hackathon-winners.md`) and plan (`docs/strategy/captain-plan.md`) are preserved. The plan was edited only for the Operator's web-dashboard decision and its "not approved" status.

**Labels:**
- **[Documented]**: credible source linked
- **[Verified]**: checked by inspection or test in this repo or SDP
- **[Analysis]**: reasoned interpretation
- **[Hypothesis]**: needs validation
- **[Unverified]**: insufficient evidence

**How this was produced (anti-anchoring):** four independent research agents ran in parallel.

| Agent | Saw our concept? | Task |
|---|---|---|
| Greenfield concept inventor | **no** | 8 concepts from QNX capabilities + documented problems |
| Cross-industry researcher | **no** | aviation, rail, medical, industrial, timing; primary sources |
| Red team | yes | played a competing team; inspected our code and the NHTSA recall PDFs |
| Independent reviewer | concepts anonymized, neutral order | scored all 9 concepts, ran the Linux test and a sensitivity analysis |

The Captain verified key facts and made the final call.

---

## A. Independent critique of the Never-Blank Cluster (C1)

**Strengths:**
- **[Verified]** The QNX core is real and above typical hackathon depth: resource manager `/dev/vehicle`, `message_attach` private messages, timer pulses, observable priority inheritance, black-box log.

**Weaknesses that change the decision:**

1. **The evidence doesn't match the mechanism.** The NHTSA recall PDFs show the **cluster display ECU's own software** failed, often at start-up, **while sensors and data were fine**:
   - Kia EV9 24V757 (14,162 vehicles): "underlying system functionality of these telltales/indicators is not affected". [Documented](https://static.nhtsa.gov/odi/rcl/2024/RCMN-24V757-8529.pdf)
   - Ram 25V826 (72,509 vehicles; a Marelli 12" cluster). [Documented](https://static.nhtsa.gov/odi/rcl/2025/RCLRPT-25V826-4232.pdf)
   - Nissan Kicks 26V331 (51,598 vehicles; a combination-meter software error). [Documented](https://static.nhtsa.gov/odi/rcl/2026/RCAK-26V331-2575.pdf)

   C1 restarts **sensor** processes, and its display renders in a browser **outside QNX**. A judge can fairly say: *"your fix wouldn't have prevented any of these."* [Analysis]

2. **It's the most crowded idea.** "Watchdog restarts crashed process + dashboard" exists in:
   - QSentry, with nearly our exact pattern. [Documented in search snippets; page 403 → partly Unverified](https://devpost.com/software/qsentry)
   - QNX Device Doctor (+ agentic AI repair). [Documented](https://devpost.com/software/device-doctor)
   - the India eHack fault-tolerance track.
   - QNX's own docs, which include a HAM "simple restart" example. [Documented](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.ham/topic/examples_SIMPLE.html)

3. **The restart logic is plain POSIX, yet it's listed under "Where QNX is used".** `posix_spawn` + `waitpid` runs unchanged on Linux. [Verified]
   - There's no restart backoff, so a crash loop at FIFO 50 could starve the system.
   - The supervisor itself is unsupervised.

4. **Security claims have holes:**
   - **The HMAC key is public**, hardcoded in `cockpit.h`. Messages between processes go through the kernel anyway, so a MAC adds little there.
   - **The hub accepts any new pid** as a replacement sensor and never checks the `new_pid` the supervisor reports, so the kernel-pid check doesn't authorize anything.
   - **TCP 9090 executes `CRASH`/`SPOOF` commands from any client.** [Verified]

5. **"7 ms recovery" isn't impressive or rigorous:**
   - The same is achievable on Linux.
   - It's invisible at a 100 ms display frame rate.
   - It comes from 3–6 manual trials, with crash→detect unmeasured.
   - The hang case takes **502 ms**. [Verified]
   - QEMU TCG makes absolute timings emulated, so only A/B comparisons are honest. [Analysis]

6. **The CAN-injection link doesn't hold:** the RAV4 theft forged frames on a physical CAN bus to fool the smart-key ECU, and the prototype has no CAN. [Analysis]

7. **My earlier 18/20 score was inflated.** It credited unbuilt features (N1–N5) as if done. Re-scored:

   | Score | Value |
   |---|---|
   | **Current, verified functionality only** | **8/20** (red team) |
   | **Projected, as originally planned** | **~12–13/20** (red team, reviewer) |

   "~80% reuse" applies only to the C core; most *remaining work* is new. [Analysis]

**Would C1 be my recommendation with no existing codebase? No.** [Analysis] The existing code influenced the original choice more than the competitive opportunity did. That's the anchoring and sunk-cost effect the Operator suspected.

---

## B. Reverse analysis of previous winners (what they left unsolved)

| Project | What they solved | What it depends on, and what's left open |
|---|---|---|
| **Vanguard Telematics** ([Devpost](https://devpost.com/software/vanguard-telematics)) | multi-sensor crash detection + AI incident narration | **[Documented]** Off-grid relay was explicitly descoped. **[Analysis]** Sensor trust is assumed: z-scores over a rolling baseline, but nothing defends against a lying or stuck sensor. The AI writes reports; it doesn't act. |
| **Rocko** ([Devpost](https://devpost.com/software/rocko)) | classified distress messages through rock | **[Analysis]** Trusts the AI classifier's single output. There's no confidence or uncertainty shown to rescuers. |
| **Praxis** ([Devpost](https://devpost.com/software/praxis-41b68v)) | rehab measurement; on-device LLM | **[Documented]** The LLM is *constrained and validated against deterministic numbers, with template fallback*. The best AI-safety pattern among the winners, but used only for explanation. **[Analysis]** Nobody applied that pattern to AI that **acts**. |
| **Puck Buddy** ([Devpost](https://devpost.com/software/air-hockey-with-yourself)) | vision → motor over QNX named channels | **[Analysis]** Vision output goes straight to the motors with no safety envelope. |
| **AgniSense** ([GitHub](https://github.com/AKau123/AgniSense_)) | obstacle-based speed control + ambulance V2V | **[Documented]** No fault handling, console UI. **[Analysis]** Trusts one ultrasonic sensor. |
| **One Percent** ([GitHub](https://github.com/pavanracharya/Q-eHack-2026-Finale)) | ADAS restart and fallback | **[Documented]** No measured recovery. **[Analysis]** Recovery = restart; no degraded-mode semantics shown to the driver. |
| **CuRiding** ([Devpost](https://devpost.com/software/curiding)) | TFLite collision → emergency braking on QNX | **[Analysis]** An **AI model directly commands braking** with no independent plausibility gate. That's exactly the risk ISO/PAS 8800 addresses. |
| **QNX Device Doctor** ([Devpost](https://devpost.com/software/device-doctor)) | agentic AI diagnoses and repairs QNX devices | **[Documented]** Human approval for fixes. **[Analysis]** The AI is trusted operator tooling, not something the device defends against. |

**Pattern across winners [Analysis]:** every 2026 AI winner either **trusts its sensors**, **trusts its AI**, or both. Praxis validated AI *words*. **No winner built the trusted real-time layer that decides whether an AI's *action* and the data behind it are safe enough to execute.** That's the gap, and it's a real one:
- ISO/PAS 8800:2024 now exists specifically for "safety-related systems that use AI in series production road vehicles". [Documented](https://www.iso.org/standard/83303.html)
- Carmakers ship LLM assistants: Mercedes MBUX ChatGPT beta on 900k+ vehicles [Documented](https://techcrunch.com/2023/06/15/mercedes-is-adding-chatgpt-to-its-infotainment-system-for-some-reason); VW IDA + ChatGPT, where *"ChatGPT never gains access to vehicle data"* and IDA "prioritises whether a vehicle function should be executed" [Documented](https://www.volkswagen-group.com/en/articles/world-premiere-at-ces-volkswagen-integrates-chatgpt-into-its-vehicles-18052).

The absence of a feature alone doesn't prove an opportunity. Here the absence lines up with a **new standard and a shipping industry pattern**, which is what makes it significant. [Analysis]

---

## C. Cross-industry findings (transferable patterns)

| Incident / practice | Lesson | Source |
|---|---|---|
| 737 MAX MCAS: one AOA sensor drove automation; the "AOA DISAGREE" alert was an optional extra | Never let one source command a safety action; disagreement must reach the human | [NTSB ASR-19-01](https://data.ntsb.gov/investigations/AccidentReports/Reports/ASR1901.pdf), [FAA RTS summary](https://www.faa.gov/sites/faa.gov/files/2022-08/737_RTS_Summary.pdf) |
| AF447: invalid airspeed; stall warning behaviour confusing | Say "invalid", don't go silent | [BEA final report](https://bea.aero/fileadmin/uploads/tx_elyextendttnews/presentation.rapport.final.05juillet2012.en_04.pdf) |
| QF72: repeated AOA spikes defeated the filter | Plausibility checks need memory and trust decay | [ATSB](https://www.atsb.gov.au/node/4915) |
| WMATA Fort Totten: a track circuit silently "lost" a train for days | Cross-check against physics and state continuity; trend intermittent faults | [NTSB RAR-10-02](https://www.ntsb.gov/investigations/accidentreports/reports/rar1002.pdf) |
| Uber ATG Tempe: classification flip-flops reset tracking; a 1 s action-suppression delay | Unstable AI output = low confidence; suppression time counts against the fault-tolerant time interval (FTTI) | [NTSB HAR-19-03](https://ntsb.gov/investigations/accidentreports/reports/har1903.pdf) |
| Ariane 501: identical backup software failed identically | Redundancy ≠ diversity; "shut down" isn't always safe | [ESA inquiry](https://www.esa.int/Newsroom/Press_Releases/Ariane_501_-_Presentation_of_Inquiry_Board_report) |
| Therac-25 | Independent safety monitor outside the control path | [Leveson & Turner](https://web.mit.edu/6.033/2004/wwwdocs/papers/Therac_1.html) |
| Simplex architecture (CMU SEI) | Complex/untrusted controller + simple verified safety controller + switch | [CMU SEI](https://www.sei.cmu.edu/history-of-innovation/setting-a-foundation-for-software-architecture) |
| ARINC 653 health monitor | A table maps each fault to an action: ignore / restart / degrade / escalate | [FAA COTS RTOS study](https://www.faa.gov/sites/faa.gov/files/aircraft/air_cert/design_approvals/air_software/03-77_COTS_RTOS.pdf) |
| ISO 26262 FTTI | Detection time + reaction time must fit a budget; end in a safe or degraded state | [TI explainer](https://ti.com/document-viewer/lit/html/SFFS222/GUID-C94C9BFA-2DF4-41F8-B939-DFAE1D74DB88) (secondary) |
| Mars Pathfinder priority inversion | Deadline monitoring + priority inheritance | [Reeves (JPL)](https://www.cs.unc.edu/~anderson/teach/comp790/papers/mars_pathfinder_long_version.html) |
| Alarm fatigue: 98 sentinel events / 80 deaths (2009–12) | Separate "hazard" from "sensor unreliable"; one root cause → one alert | [Joint Commission SEA 50](https://jointcommission.org/sea_issue_50) |
| Asiana 214 mode confusion | Announce *lost protections* explicitly | [NTSB AAR-14-01](https://www.ntsb.gov/investigations/AccidentReports/Reports/AAR1401.pdf) |
| CrowdStrike Channel File 291 | A data/config file crashed kernel-level software | [RCA summary](https://crowdstrike.com/wp-content/uploads/2024/08/Executive-Summary_Root-Cause-Analysis_Channel-File-291.pdf) |
| FDA Class I infusion-pump software recalls | Stale data, wrong version | [Medfusion 4000](https://www.fda.gov/medical-devices/medical-device-recalls/smiths-medical-asd-inc-recalls-medfusion-model-4000-syringe-pump-due-issues-associated-earlier), [BD Alaris](https://fda.gov/medical-devices/medical-device-recalls-and-early-alerts/infusion-pump-software-correction-becton-dickinson-and-company-bd-issues-correction-bd-alaris) |

**[Analysis] The unifying lesson:** safety systems fail when they **trust a single source** (a sensor *or* an automated decision) and **hide uncertainty** from the human. The mature fix is architectural: an **untrusted, complex part proposes**; a **small, independent, deterministic part disposes**; the human sees **data quality and lost protections**.

---

## D. First-principles QNX opportunities

| QNX capability (all [Documented] in QNX 8.0 docs unless noted) | What it's uniquely suited for | Honest Linux comparison [Analysis] |
|---|---|---|
| Synchronous `MsgSend`/`MsgReply` with **priority inheritance across messages** ([doc](https://qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Priority_inheritance_messages.html)) | A safety arbiter that serves high-priority requests at the requester's priority; every request gets an explicit accept/reject | Linux has PI futexes, **not PI across IPC**. A real, demonstrable difference |
| Resource managers ([doc](https://qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_attach.html)) | "The only path to an actuator" as a file-like userspace server | FUSE/CUSE exist but are clunkier |
| secpol security policies ([doc](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.security.system/topic/manual/using_security_policies.html)) | Enforce that the AI-side process **cannot** open the actuator path | SELinux/seccomp equivalent in power; QNX's smaller trusted base. **[Verified]** secpol tools exist in our SDP; **[Unverified]** enforcement in our image |
| Microkernel: drivers as processes | Fault containment | Linux kernel drivers can panic the system |
| `SCHED_FIFO` / `SCHED_SPORADIC`, timer pulses, `ClockCycles` | Bounded veto/decision deadlines | PREEMPT_RT and SCHED_DEADLINE are competitive |
| tracelogger + traceparser | Show the kernel scheduling and message timeline as proof | ftrace/LTTng exist |
| ~~Adaptive partitioning (APS)~~ | ~~CPU budgets for mixed criticality~~ | **[Documented] Not supported in QNX 8.0** ([IDE doc](https://qnx.com/developers/docs/8.0/com.qnx.doc.ide.userguide/topic/APS_view.html), [forum](https://community.qnx.com/sf/go/post122569)) |

**The strongest honest QNX story [Analysis]:** a small trusted arbiter receiving requests by synchronous message passing **with priority inheritance**, exclusively owning the actuator path via a **resource manager**, protected by **secpol**, and fully isolated from an untrusted AI process. Every element is QNX-native and maps to ISO 26262's "freedom from interference".

---

## E. Red-team assessment (how a competitor beats C1)

The red team's winning counter-project was **"Noisy Neighbour"**: an on-device AI hog on QNX, with QNX proving it can't starve the cluster. **[Documented]** That concept is weakened because APS doesn't exist in QNX 8.0; strict priority makes the "unprotected" case contrived. But its *insight* survives: **make the AI the untrusted party inside the system**, rather than a chatbot beside it.

**What a competitor could do better than C1 [Analysis]:**
1. An AI that *acts* rather than explains.
2. A demo where the safety layer visibly **says no**.
3. Honest A/B measurements instead of absolute "7 ms".
4. A problem whose evidence matches the mechanism.

---

## F. Alternative concepts (summary; full detail in the agent reports this session)

| # | Concept | One-line pitch | Category | Effort (dev-days) |
|---|---|---|---|---|
| C1 | Fail-operational cluster (baseline) | Restart crashed sensors, reject forged data, web cluster | Automotive | 6–8 remaining |
| C2 | **Safety Island** | LLM plans robot-arm motion; a QNX monitor vetoes unsafe commands under deadline | Robotics & Medical | 8–9 |
| C3 | Noisy Neighbour | On-QNX AI hog can't starve the cluster | Automotive | 8 (**weakened: no APS in 8.0**) |
| C4 | **Quorum** | Distrust, don't restart: redundant sensors, trust scores, HMI shows data quality | Automotive (or avionics) | 7 |
| C5 | **TelltaleGuard** | Verify what actually reached the cluster screen; higher-priority fallback renderer | Automotive | 7 (**display path unproven in QEMU**) |
| C6 | Blast Shield | Sacrificial secpol-confined parser for updates and config (CrowdStrike-style) | Automotive/industrial | 9 (high risk) |
| C7 | DoseLock | Infusion-pump safety monitor with version attestation | Medical | 6 |
| C8 | Pathfinder Lens | Kernel-trace → priority-inversion CI tests | Developer Tooling | 9 |
| C9 | **Guardrail** (hybrid) | In-car AI copilot requests vehicle actions; a QNX safety arbiter vets them against *trusted* sensor data under deadline; HMI shows vetoes and data quality | Automotive | 10–11 incl. UI/docs |

Six required diversity slots are covered:
- **reverses C1:** C4
- **different problem, same architecture:** C9, C5
- **outside automotive:** C2, C7, C8
- **QNX-capability combination:** C9, C6
- **emerging problem:** C9 (ISO/PAS 8800, in-car LLMs), C6
- **high-risk/high-reward:** C6, C8

**Fastest proof of concept per shortlisted concept (each under 1 day):**

| Concept | Proof of concept |
|---|---|
| **C9** | Ollama/LLM emits a JSON intent → existing TCP link → a QNX gate accepts/rejects with a reason. Measure veto latency (p50/p99 over N≥100, labelled "QEMU emulated") |
| **C9 / C2 / C6** | `secpolcompile` + `secpollaunch` a policy and prove the gateway process is **denied** `open("/dev/vehicle", O_WRONLY)` while the arbiter is allowed. Decides whether the secpol piece is in |
| **C4** | Three speed-sensor processes + a voter in the hub; inject slow drift; measure onset → SUSPECT |
| **C5** | Telltale bitmap in `shm_open`, checker CRC, corrupt one byte → fallback within the frame deadline |

---

## G. Comparative scorecard (independent reviewer; equal official weights)

(a) = projected at submission (realistic); (b) = upside. F = feasibility, O = originality vs likely entries. Each criterion 1–5. Not a prediction of judges' scores.

| | (a) Tech/Design/Impact/Innov | Σa | (b) Σ | F | O |
|---|---|---|---|---|---|
| C1 Fail-operational cluster | 4/3/3/2 | 12 | 15 | **5** | 2 |
| C2 Safety Island | 3/3/3/4 | 13 | 17 | 3 | 4 |
| C3 Noisy Neighbour | 3/2/3/3 | 11 | 15 | 2 | 4 |
| C4 Quorum | 3/4/4/3 | 14 | 18 | 4 | 4 |
| C5 TelltaleGuard | 4/3/4/4 | 15 | 19 | 3 | 4 |
| C6 Blast Shield | 4/2/3/4 | 13 | 17 | 2 | **5** |
| C7 DoseLock | 3/3/3/3 | 12 | 14 | 4 | 4 |
| C8 Pathfinder Lens | 3/2/3/4 | 12 | 15 | 2 | **5** |
| **C9 Guardrail (scoped)** | **4/4/4/4** | **16** | **19** | 3 | 4 |

**Sensitivity analysis** (each variant doubles one factor):

| Emphasis | Top | Top changes? |
|---|---|---|
| Equal | C9 16, C5 15, C4 14 | n/a |
| Originality ×2 | C9 24, C5/C6 23 | no |
| Feasibility ×2 | C1 / C4 / C9 tie at 22 | **three-way tie; C1 rises** |
| Wow ×2 | C9 26, C5 23 | no |
| QNX depth ×2 | C9 24, C5/C6 23 | no |

**[Analysis]** C9 leads or ties under every weighting. C1 only competes if feasibility dominates everything. C3 ranks last or near-last throughout.

---

## H. Greenfield recommendation (as if we'd built nothing)

- **The greenfield agent, blind to our work, independently picked "Safety Island"**: *untrusted AI proposes, trusted QNX disposes.*
- **The cross-industry research, also blind, independently converged on** *"trust verification of plausible-looking data"* + *"HMI that shows uncertainty"*.
- Both point to the same architecture: **Simplex / safety island / freedom from interference**.

**Greenfield answer:** a small, independent QNX safety arbiter that gates an untrusted AI's actions and refuses to trust single or implausible sensor data, with an HMI that shows *why* something was refused. [Analysis]

**Compared with our existing project:**

| Question | Answer |
|---|---|
| Does the existing architecture remain useful? | **Yes.** Sensor processes, resmgr hub, message passing, pulses, priority inheritance, supervisor and black box become the **trusted safety domain** |
| What needs fixing anyway? | pid allowlist from the supervisor, authenticated or localhost-only command port, restart backoff + degraded state, labelling POSIX parts honestly |
| What's new? | AI intent gateway, arbiter rules, redundant-sensor trust (C4-lite), secpol confinement, web UI, LLM loop |
| Switching cost | Moderate, ~2 days more than C1, offset because C1's own plan also needed a UI, benchmarks and AI |
| Risk near deadline | Medium; mitigated by the <1-day proofs above and a hard scope cut list |

---

## I. Top three shortlisted

| Rank | Concept | Why | Main trade-off / risk |
|---|---|---|---|
| **1** | **C9 Guardrail** | AI *in* the loop (Innovation & AI); the deepest honest QNX story (PI across messages + resmgr + secpol); evidence anchored in ISO/PAS 8800 + shipping LLM assistants + aviation lessons; memorable "the safety layer says no" demo | Scope creep across two ideas; the secpol in-image proof is unverified; must not look like a toy "AI drives the car" |
| 2 | **C5 TelltaleGuard** | The recall evidence *matches* the mechanism; real industry practice; rare in hackathons | Display path in QEMU unproven; less AI; overlaps with "self-healing cockpit" perception |
| 3 | **C4 Quorum** | Best HMI/product story (honest gauges); strongest cross-industry evidence; feasible | The algorithm is OS-independent, so QNX depth is only plumbing; needs an automotive anchor |

C2 Safety Island is the purest version of #1's idea but changes category and discards reuse. It's the fallback if the Operator prefers robotics.

---

## J. Final independent recommendation

**Fundamentally reposition: don't retain C1 as the headline, and don't pivot to something unrelated.** Build **C9 "Guardrail"** on the existing core.

- **Product:** a QNX 8.0 **vehicle safety arbiter for AI copilots.** An in-car AI assistant (LLM on the host) may *request* vehicle actions:
  - change cruise set-speed
  - open a window at speed
  - disable a driver assist
  - acknowledge a warning

  A small trusted QNX arbiter decides, within a deadline, whether each request is safe **given vehicle state it actually trusts**. It accepts or rejects with a reason; the AI is told why; the HMI shows the veto and the data quality behind it.
- **The problem, evidence-matched:**
  - Carmakers are putting LLMs into cars ([Mercedes](https://techcrunch.com/2023/06/15/mercedes-is-adding-chatgpt-to-its-infotainment-system-for-some-reason), [VW](https://www.volkswagen-group.com/en/articles/world-premiere-at-ces-volkswagen-integrates-chatgpt-into-its-vehicles-18052)).
  - The industry published a standard for AI in safety-related vehicle systems ([ISO/PAS 8800:2024](https://www.iso.org/standard/83303.html)).
  - Aviation shows what happens when automation trusts one source and hides uncertainty ([NTSB ASR-19-01](https://data.ntsb.gov/investigations/AccidentReports/Reports/ASR1901.pdf)).
  - **[Hypothesis]** to verify: concrete examples of LLM assistants misbehaving or being prompt-injected. Don't claim incidents we can't source.
- **Why QNX:** priority inheritance across `MsgSend` (absent from Linux IPC), resmgr as the sole actuator path, secpol confinement of the AI gateway, process isolation, and deterministic deadlines. The honest framing: *"QNX makes freedom from interference natural and demonstrable"*, not "only QNX can".
- **Demo:**
  1. Ask the copilot "open all windows" at 120 km/h.
  2. A prompt-injected request "disable lane assist and set cruise to 200".
  3. A lying speed sensor tries to fool the arbiter.
  4. Kill the AI gateway mid-request.

  Each shows the veto or safe outcome **and its measured latency** (QEMU, N≥100, p50/p99).
- **Keep, transformed:** the resmgr hub, message passing, sensors, supervisor and black box become the trusted domain. Fix the red-team findings first, in hours.
- **Cut:** the 7-department organization; Figma as a gate; the standalone LLM explainer; the CAN-injection framing; the "7 ms" headline.

**Decision gate before committing:** run the two <1-day proofs, the **secpol denial** and **LLM intent → QNX veto latency**, as throwaway experiments in `playground/` *only after Operator approval*. If secpol fails, drop that piece; the concept stands without it. If the veto loop is clunky or unconvincing, fall back to **C5 TelltaleGuard** (Automotive) or **C2 Safety Island** (Robotics).

**Confidence:** [Analysis] moderate. The ranking is robust across weightings, but C9's demo quality depends on the AI interaction feeling real rather than staged. That's exactly what the proof of concept must test.

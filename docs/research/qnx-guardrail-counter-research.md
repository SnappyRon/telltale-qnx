# Guardrail counter-research: round 3

Dec 3, 2026. Captain: Claude. Requested by the Operator after the round-2 recommendation ("Guardrail").

Earlier documents are preserved: `qnx-hackathon-winners.md`, `qnx-counter-strategy-and-alternative-innovation.md`, `docs/strategy/captain-plan.md`.

**Status: research only.** Nothing was built, no experiments were run, and no designs were made. **Awaiting the Operator's decision.**

**Labels:** [Documented] source linked · [Verified] inspected in our repo or SDP · [Analysis] · [Hypothesis] · [Contradicted] evidence challenges the claim · [Unverified]

**How this was produced:** 8 independent research agents, all Claude-model subagents briefed by the Captain.

| # | Agent | Saw Guardrail? |
|---|---|---|
| 1 | Red-team analyst + code audit | yes |
| 2 | Prior-art researcher | yes |
| 3 | Automotive safety & AI verifier | yes |
| 4 | QNX technical architect (inspected our SDP and image read-only) | no app idea |
| 5 | Cross-industry researcher | **blind**; banned from cockpit, copilot, arbiter, signing and restart ideas |
| 6 | Greenfield inventor | **blind** |
| 7 | Competitive strategist | anonymized concepts |
| 8 | Independent reviewer | anonymized concepts; also audited our process |

**Limitation, stated up front [Analysis]:** all agents are the same model family briefed by the same Captain. Their agreement is **correlated evidence, not independent confirmation**. Section G covers this.

---

## A. Independent Guardrail critique

**What Guardrail claimed:** "untrusted AI proposes, trusted QNX decides". An in-car LLM requests vehicle actions, and a QNX arbiter vets each one within a deadline against trusted sensor data.

| Assumption | Finding |
|---|---|
| The pattern is novel | **[Contradicted]** Prior art: Simplex (2001), ASTM F3269 runtime assurance, the E-GAS 3-level monitor, RL safety shields, CaMeL/Progent/RoboGuard for LLM agents. **Most directly, Eclipse S-CORE's GenAI draft specifies an "Action Validator" in the MCP server that checks vehicle state, uses whitelists, and "prohibits actions at high speed" / "no windows in rain"**: our demo rules, almost word for word. [S-CORE](https://eclipse-score.github.io/score/main/features/ai_platform/gen_ai/index.html) A commercial in-car LLM gateway (Gravitee) also exists. |
| Production LLMs control safety-relevant functions | **[Contradicted] for the West.** VW: ChatGPT "never reaches vehicle data" ([VW](https://www.volkswagen-newsroom.com/en/press_releases/chatgpt-is-now-available-in-many-volkswagen-models-18459)). Tesla Grok: "does not issue commands to your vehicle" ([Tesla](https://www.tesla.com/support/grok)), later comfort functions only ([Electrek](https://electrek.co/2026/07/21/tesla-2026-summer-update-release-notes/)). **[Documented] emerging:** BMW Alexa+ "operation of vehicle functions" ([BMW](https://newsroom.bmwgroup.com/global/a-milestone-for-human-vehicle-interaction-bmw-intelligent-personal-assistant-expanded-to-include-amazon-alexa--technology)); Li Auto spoken driving commands ([CarNewsChina](https://carnewschina.com/2025/07/29/li-auto-i8-electric-suv-launched-in-china-with-a-starting-price-of-44830-usd/)); Geely targeting ~2,000 interfaces ([IE](https://interestingengineering.com/innovation/geely-deepseek-partner-smart-car-ai)). |
| The demo rules are real safety requirements | **Mixed.** **"Windows open at 120 km/h": unsupported.** FMVSS 118 covers windows *closing* (entrapment) ([CFR](https://codes.findlaw.com/cfr/title-49-transportation/cfr-sect-49-571-118/)). "Cruise 200": weak, since ISA is overridable by the driver. **Supported:** AEB/ELKS switch-off only "by a sequence of actions to be carried out by the driver" ([EU 2019/2144 Art. 7(4)](https://www.legislation.gov.uk/eur/2019/2144/article/7/adopted)). **Note:** this covers AEB/ELKS only and doesn't explicitly exclude voice, so say "inspired by". ESC off reverts each ignition ([FMVSS 126](https://www.law.cornell.edu/cfr/text/49/571.126)). Headlights-off-while-moving is backed by a real incident (below). |
| QNX is essential | **[Analysis] No.** A Linux daemon could hold the same rules table. Production would more likely put this on a safety MCU or gateway. QNX value only appears if the **enforcement path** itself is QNX-native. |
| AI is essential | **[Analysis]** The AI is the *threat model*, not the mechanism. That's honest, but it caps the "Innovation & AI" score unless LLM-specific risks (misinterpretation, injection) are what the design handles. |
| The arbiter can be trusted | **[Analysis]** It moves trust; it doesn't remove it. Open problems: incomplete rules (no hazard analysis), time-of-check/time-of-use during multi-second actions, combinations of individually safe actions, conflicting requesters, stale requests, overload, and priority inheritance running the arbiter at the *untrusted* client's priority. QF72 itself was a redundant *monitor* with a corner case ([ATSB](https://www.atsb.gov.au/sites/default/files/media/3532398/ao2008070.pdf)). |
| Existing code fixes take "hours" | **[Contradicted]** Code audit: ~**5.5–7 days** for a newcomer including testing. New issues found: `/dev/vehicle` is mode 0666, so anyone can forge supervisor events; blocking `send()` under a lock can stall sensors via a slow TCP client. Guardrail needs a **process split** (trusted arbiter / confined gateway / actuators), not a reuse of hub.c. **K2 total ≈ 16–18 days vs 12 available.** |

**Verdict on Guardrail as proposed (K2): do not build.** It's a respected but conventional pattern with direct prior art, an unsupported flagship demo, QNX that isn't essential, and a schedule that doesn't close.

## B. Prior art and existing solutions

| System | Separates untrusted intelligence from trusted control? | Real-time? | Similarity to Guardrail | Source |
|---|---|---|---|---|
| Simplex (Sha 2001) | yes (origin) | yes | High | IEEE Software 18(4) |
| ASTM F3269 runtime assurance | yes | yes | High | [ASTM](https://store.astm.org/f3269-21.html), [NASA](https://ntrs.nasa.gov/citations/20200001756) |
| E-GAS 3-level monitoring (L1 function / L2 monitor / L3 controller) | yes | yes | High (structure) | EGAS workgroup [Unverified link] |
| RL safety shield (Alshiekh 2018) | yes | per step | High (concept) | [arXiv 1708.08611](https://arxiv.org/abs/1708.08611) |
| Control barrier function filters | yes | kHz | Med | [arXiv 1903.11199](https://arxiv.org/abs/1903.11199) |
| Mobileye RSS | yes (motion) | yes | Med–High | [arXiv 1708.06374](https://arxiv.org/abs/1708.06374) |
| NVIDIA DRIVE / Halos safety island (Linux + QNX) | yes, in hardware | yes | Med | [NVIDIA](https://developer.nvidia.com/blog/inside-nvidia-halos-for-robotics-a-full-stack-functional-safety-system-for-physical-ai/) |
| AUTOSAR SecOC / central gateway | authenticity only | yes | Low–Med | AUTOSAR CP |
| NeMo Guardrails / Llama Guard | guards text, not actions | no | Low–Med | [GitHub](https://github.com/NVIDIA/NeMo-Guardrails), [arXiv 2312.06674](https://arxiv.org/abs/2312.06674) |
| CaMeL (DeepMind 2025) | yes (capability-tagged interpreter) | no | High (agent security) | [arXiv 2503.18813](https://arxiv.org/abs/2503.18813) |
| Progent | yes (tool-call policy DSL) | no | High | [arXiv 2504.11703](https://arxiv.org/abs/2504.11703) |
| RoboGuard / Safety Chip | yes (but the root of trust is an LLM) | no | High (robotics) | [arXiv 2503.07885](https://arxiv.org/abs/2503.07885) |
| **Eclipse S-CORE GenAI "Action Validator"** | **yes, vehicle state + whitelist** | unspecified | **Very high** (draft spec, no code) | [S-CORE](https://eclipse-score.github.io/score/main/features/ai_platform/gen_ai/index.html) |
| "From Intent to Action" (Sep 2026) | calls for an independent enforcement layer; doesn't build one | — | Very high (problem) | [arXiv 2609.19630](https://arxiv.org/abs/2609.19630) |
| Steins;Gate Drive, DriveMCP, LLM→Autoware validation | yes, in simulation | no RTOS | High (driving) | [2605.22456](https://arxiv.org/abs/2605.22456), [2609.17247](https://arxiv.org/abs/2609.17247), [2601.05806](https://arxiv.org/abs/2601.05806) |
| OEM voice function lockouts | gating inside the assistant stack | no | Med | — |

**[Analysis]** What remains distinctive is narrow:
- enforcement **on an RTOS**, by **OS mechanisms** rather than an in-process rules engine;
- **trusted-path driver confirmation** and **continuous revocation**, which are not in S-CORE;
- **held-out evaluation** with false-refusal rates.

The underlying principle must be credited to Simplex / runtime assurance / S-CORE, never claimed as new.

## C. Reverse-architecture analysis

| Guardrail approach | Inversion | Verdict |
|---|---|---|
| AI proposes, QNX rejects | **QNX defines which actions exist before the AI proposes** | **Strongest.** It became the "action directory" (H, K13) |
| Reject unsafe commands | Unsafe actions are **structurally inaccessible** (they don't exist in the namespace → ENOENT) | Same family; expressed natively by a resource manager |
| One-shot approval | **Approval held only while conditions stay true** (continuous revocation) | Fixes the time-of-check/time-of-use gap; not in S-CORE |
| Check sensors | Decide **which capabilities remain** when sensors are uncertain (degrade the action set) | Folds into the action directory |
| Explain rejection | Show **what remains available and why** | A better HMI story |
| Central arbiter | Distributed verification / verifier of the verifier | [Analysis] adds complexity and common-mode risk, with no clear demo benefit in 12 days. Rejected |
| Protect the system from AI | Protect AI from bad system data (revocable data feeds) | K10 `shm_revoke`; an optional fold-in |

## D. Real-world problem verification

- **[Documented] Lynk & Co Z20, Feb 25, 2026:** "turn off the reading lights" turned off **all lights including the headlights** on a dark highway; voice re-activation was refused; the car crashed. An emergency OTA made headlights manual-only while moving, and Zeekr/Deepal followed. ([CarNewsChina](https://carnewschina.com/2026/02/27/car-crashes-after-voice-command-kills-headlights-lynk-co-z20-forced-into-emergency-ota/), [InsideEVs](https://insideevs.com/news/788549/lynk-co-voice-command-headlights/), [Caixin](https://www.caixinglobal.com/2026-03-02/smart-car-that-mistakenly-turned-off-headlights-sparks-safety-debate-102418684.html), [The Drive](https://www.thedrive.com/news/driver-crashes-after-unintentionally-disabling-headlights-with-a-voice-command))
  - **[Unverified]** that it was an LLM; reports say "natural-language".
  - **[Analysis]** A static rule fixed it, so it shows the *need for state-aware interlocks on language interfaces*, not the need for an RTOS.
- **[Documented] arXiv 2609.19630 (Sep 2026):** 202 scenarios. The best models still made 2–3 unsafe "false executes" out of 161. The authors call for "an independent enforcement layer that verifies tool permissions and vehicle-state constraints".
  - **[Analysis]** The with/without-gate difference on that set is small (~1–2%), so **our own adversarial and ambiguous set is needed**.
  - **[Unverified]** whether the dataset is public.
- **[Documented]** Voice-channel attacks exist: DolphinAttack ([arXiv](https://arxiv.org/abs/1708.09537)) and Light Commands ([site](https://lightcommands.com/)). **No public prompt injection controlling a production car's functions has been found.**
- **[Documented] Standards:**
  - ISO/PAS 8800 covers AI elements in safety-related vehicle systems, including off-vehicle AI interactions ([ISO](https://www.iso.org/standard/83303.html)).
  - ISO 26262 freedom from interference, SOTIF and 21434/R155 give the *principles*.
  - **No standard found that names "LLM requests vehicle functions" as a gap.** Claiming one would be overreach.
- **[Contradicted]** "AF447/QF72 = trusting one sensor". The official reports cite multiple factors; QF72 involved a redundant voting monitor with a corner case. The aviation cases may be used only for architectural lessons (authority limits, independent monitoring, HMI), never as "what LLMs will do".

**Defensible problem statement [Analysis]:** *"Carmakers are giving language assistants growing access to vehicle functions. Assistants misinterpret requests (the Lynk & Co crash, Feb 2026), and safety rules are being added after the fact, function by function. Functional-safety practice says such requests should be vetted by an independent, deterministic layer that knows vehicle state. We show that layer built natively on QNX, and measure what it catches and what it wrongly refuses."*

## E. Cross-industry research (non-automotive, blind stream)

| Concept | Evidence | Honest limit |
|---|---|---|
| **Reflex**: prosthesis controller with a per-stage latency budget | Farrell & Weir 2007, optimal delay ~100–125 ms ([PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4241762)) | **A 100 ms budget is far above Linux jitter**, so the "why QNX" case is weak. Dataset licence unverified |
| **SoftRelay**: virtual protection relay | IEC 61850 3 ms class ([ABB](https://library.e.abb.com/public/8be6095b929546ff890222c19604b701/IEC%2061850%20webinar.pdf)); vPAC on RT Linux ([Red Hat](https://www.redhat.com/en/blog/building-soft-real-time-vpac-red-hat-enterprise-linux-kvm-and-podman-0), [Intel](https://builders.intel.com/docs/networkbuilders/virtual-protection-relay-white-paper-1709299398.pdf)) | **An absolute 3 ms in QEMU isn't credible.** The Iberian blackout ([ENTSO-E](https://www.entsoe.eu/news/2026/03/20/entso-e-publishes-expert-panel-final-report-on-28-april-2025-blackout-in-spain-and-Portugal/)) was about relay *settings*, not compute |
| StiffWall: haptic teleoperation | 1 kHz passivity ([arXiv](https://arxiv.org/pdf/1705.05613)) | Control maths risk; Xenomai/RT Linux common |
| openMHA-QNX port | <10 ms hearing-aid delay ([PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC8248715)); PREEMPT_RT vs mainline ([64 Studio](https://events19.linuxfoundation.org/wp-content/uploads/2017/12/PREEMPT_RT-isnt-Just-for-Lasers-The-Perfect-Match-for-Hearing-Aid-Research-Christopher-Obbard-Daniel-James-64-Studio-Ltd.pdf)) | **AGPL vs the MIT repo rule**; audio in QEMU unproven |
| OpenPLC-QNX port | OpenPLC timer jitter ([arXiv](https://arxiv.org/pdf/2606.15461)) | RT Linux is equal; build risk |
| GridSteady (EV grid response), FirstSecond (quake early warning) | NESO DC ≤1 s ([NESO](https://www.neso.energy/industry-information/balancing-services/frequency-response-services/dynamic-containment)); ShakeAlert latency ([USGS](https://www.usgs.gov/publications/latency-and-geofence-testing-wireless-emergency-alerts-intended-shakealertr-earthquake)) | Second-scale timing, so QNX adds little |

**[Analysis] A structural finding (not just bias):** concepts whose QNX value is **timing** can't be credibly demonstrated in emulated QEMU without hardware, and PREEMPT_RT often matches them. Concepts whose QNX value is **architectural** (namespace, IPC semantics, revocation, path ownership) survive our constraints. This is the Captain's own reason for preferring the architectural family, independent of the agents' convergence.

## F. First-principles QNX opportunities (checked against our install)

**[Verified] in our SDP and image:**
- instrumented kernel (tracelogger);
- `shm_revoke`, `procmgr_event_notify`, `procmgr_ability`, `SCHED_SPORADIC`, `_NTO_CHF_FIXED_PRIORITY` (priority inheritance can be turned off for A/B);
- dynamic `readdir` in resource managers;
- `_RESMGR_FLAG_BEFORE` path stacking;
- sqlite, curl, OpenSSL;
- secpol libraries and tools, but **enforcement is off** in the image.

**Not usable:**
- APS (not in QNX 8.0 [Documented](https://qnx.com/developers/docs/8.0/com.qnx.doc.ide.userguide/topic/APS_view.html));
- Qnet (discontinued);
- PPS, HAM;
- on-target graphics (no virtio-gpu driver).

| Capability | Genuinely QNX-distinctive? | Product use |
|---|---|---|
| **`shm_revoke(fd,pid)`**: take back another process's mapping (SIGSEGV on next access; creator-only; needs `SHMCTL_REVOCABLE`) [Documented](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/s/shm_revoke.html) | **Yes**, no Linux equivalent | Cut off a misbehaving consumer's data feed (K10) |
| **Resource manager namespace** with dynamic `readdir` [Documented](https://qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.resmgr/topic/fsystems_ReturnEntries.html) | Architectural (FUSE exists but isn't a native user-space server model) | "Actions exist only when allowed" (K6/K13) |
| Client-driven priority inheritance over MsgSend | Yes vs Linux IPC (Android binder is the honest exception) | A/B with `_NTO_CHF_FIXED_PRIORITY` |
| Path stacking `_RESMGR_FLAG_BEFORE` | Native | Live driver swap (K11). **Also an attack vector**: a gateway holding PATHSPACE could hijack a path, so it must be denied |
| `procmgr_ability` | Comparable to Linux capabilities | **[Contradicted]** for "can't open path X". It controls *attaching* paths (PATHSPACE), not opening. Use uid + `ConnectClientInfo` checks in the resmgr |
| System Profiler "Why Running?" [Documented](https://qnx.com/developers/docs/8.0/com.qnx.doc.ide.userguide/topic/sysprof_Why_Running.html) + QNX Perfetto port [Documented](https://github.com/qnx-ports/perfetto) | — | **Reduces K7's novelty** to automation only |

## G. Independent agent findings, including the dissent

| Agent | Key conclusion | Dissent / caution |
|---|---|---|
| Red team | Guardrail = "convincing repackaging over a conventional core"; best single fix = **trusted-path confirmation**; fixes take 5.5–7 days, not hours | The flagship window demo is wrong on regulation |
| Prior art | The principle isn't novel; the gap = an RTOS-enforced layer that the Sep 2026 paper asks for | "Temporal validity" partly anticipated (Steins;Gate) |
| Automotive verifier | The problem is **real and emerging** (Lynk & Co); aviation framing partly **contradicted** | Don't say "LLMs control ADAS today" or "prompt-injected cars" |
| QNX architect | The architectural primitives (`shm_revoke`, priority-inheritance A/B, path stacking) are the honest QNX differentiators | Many "QNX features" are unavailable in 8.0 or our image |
| Cross-industry (blind) | Reflex, SoftRelay | Its own evidence shows timing value is weak in QEMU |
| Greenfield (blind) | Latency Receipts, **Cue Gate** | Perfetto + "Why Running?" weaken Receipts |
| Strategist | Ranked K3 first, K6 second, and **recommended combining them** ("capabilities as files") | K6 alone has no market judges care about; K3 alone is predictable |
| **Reviewer** | Top (within noise): **K3×K6 hybrid**, K6, K10. **K2 dead; K3 survives only with the K6 mechanism**, a held-out evaluation, careful wording, and ≤10 days of scope | **Process critique:** agreement is *correlated* (same model and Captain; safety-canon prompts); 5–7 of 12 concepts are "trusted component decides"; K3's brief got ~3× the text. Open-source ports, developer tooling and the tutorial bonus were under-explored |

**Captain's response to the process critique [Analysis]:** accepted. The bias is partly prompt-induced. Section E gives an independent structural reason for the architectural family (QEMU can't prove timing claims), but the gatekeeper family's over-representation is a real limitation of this research. The validation experiments in J are designed to **disprove** the leading idea, not confirm it.

## H. Alternative concepts (13)

Full briefs: the agent reports and `scratchpad/concept-briefs.md` (session).

| # | Concept | Required slot it fills | Category |
|---|---|---|---|
| K1 | Fail-operational cluster (round-1 baseline) | — | Automotive |
| K2 | Guardrail as proposed | — | Automotive |
| K3 | Guardrail redesigned: capability manifest + trusted-path confirmation + continuous revocation | fixes a weakness of central arbiters | Automotive |
| K4 | TelltaleGuard: verify what reached the cluster screen | — | Automotive |
| K5 | Safety Island: LLM robot arm + QNX veto | outside automotive | Robotics |
| **K6** | **Cue Gate: "the directory is the interlock" (stage automation)** | **QNX defines available actions** | Robotics / Low-level |
| K7 | Latency Receipts: automatic causal deadline-miss reports | invisible OS behaviour → product | Dev Tooling |
| K8 | Reflex: prosthesis latency budget | outside automotive; classic ML, not an LLM | Robotics & Medical |
| K9 | SoftRelay: virtual protection relay | no AI; energy | Low-level? |
| **K10** | **Revocable Data Valve (`shm_revoke`)** | unconventional QNX-first-principles | Automotive / Low-level |
| K11 | Hot-swap driver (path stacking) | no AI | Low-level |
| K12 | Space-Time Broker (multi-robot reservations) | coordination between independent agents | Robotics |
| **K13** | **Action Directory: in-car AI tools as a live QNX namespace** (K3 × K6, optional K10) | reverses Guardrail; QNX defines actions | Automotive |

**K13 Action Directory, in one paragraph:**
- A resource manager serves `/dev/vehicle/actions/`. An action (e.g. `headlights_off`, `aeb_disable`, `childlock_release`) **exists only while vehicle state allows it**.
- The LLM gateway's tool list *is* `readdir()`, so "advisory" and "binding" are the same thing.
- Actions fire on **write**, never on open. That's required because `stat()`/`ls -l` reach the resmgr's open handler [Documented](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.resmgr/topic/combine_ConnectMsgStyles.html). Conditions are re-checked at write time.
- Safety-relevant actions also require `/dev/confirm`. The resmgr accepts it only from the driver-input process (uid + `ConnectClientInfo`), and the gateway is denied PATHSPACE so it can't stack a fake path.
- If conditions change while an action is held, the entry disappears and the next write fails (continuous revocation).
- Optional: `shm_revoke` cuts the AI's sensor feed after repeated forbidden attempts.

## I. Comparative scorecard (independent reviewer; ±1 per cell noise; nothing unbuilt credited)

| | Official view (T/D/I/N) at submission | Innovation vs prior art | 11-criterion total | Confidence |
|---|---|---|---|---|
| **K13 Action Directory** | 4/3/4/4 = **15** | 4 | **41** | med-low |
| K6 Cue Gate | 4/3/3/4 = 14 | 4 | 40 | med-low |
| K10 Data Valve | 4/2/3/4 = 13 | 4 | 40 | med |
| K4 TelltaleGuard | 3/3/4/3 = 13 | 2 | 38 | med |
| K3 Guardrail redesigned | 3/3/4/4 = 14 | 3 | 37 | med |
| K11 Hot-swap | 4/2/2/3 = 11 | 3 | 36 | med-low |
| K7 Latency Receipts | 4/2/2/3 = 11 | 2 | 35 | med |
| K1 Cluster | 3/3/2/1 = 9 | 1 | 33 | high |
| K8 Reflex | 3/3/3/3 = 12 | 3 | 33 | med |
| K2 Guardrail original | 3/3/4/3 = 13 | 2 | 31 | high |
| K5 Safety Island | 3/3/3/3 = 12 | 2 | 31 | med |
| K9 SoftRelay | 3/2/3/3 = 11 | 3 | 31 | low |
| K12 Broker | 3/2/2/2 = 9 | 2 | 29 | med |

**Current-implementation score:** every concept is **0 for its new parts**. The only existing asset is the C core (a resmgr skeleton, message passing, sensors, supervisor), and the red-team findings apply to it.

**Sensitivity:**
- K13, K6 and K10 stay on top under originality ×2, feasibility ×2, depth ×2, impact ×2 and demo ×2.
- Pure K3 enters the top three only when impact dominates.
- K1, K2, K9 and K12 never compete.
- **The order among the top three is within the scoring noise.**

## J. Proposed validation experiments (NOT run; for the Operator's approval)

Designed to **disprove** quickly. Throwaway code in `playground/` only.

| # | Tests | Experiment | Pass | Fail → consequence | Establishes / doesn't |
|---|---|---|---|---|---|
| **V1** | K13/K6 mechanism (technical) | Minimal directory resmgr whose entries follow a state variable; from a shell run `ls -l`, `stat`, tab completion, `cat`, `echo GO >`; flip state while a client holds an fd | listing/stat never fire (handler call count = 0); an entry appears or disappears within one state update; a held fd gets an error on the next write after revocation | any fails without hacks → K13 falls back to K3 with a `devctl` gate | Establishes the namespace mechanism is sound on QNX 8 in our image. Not that judges will value it |
| **V2** | K13 trust boundary (technical, QNX-centrality) | An **adversarial gateway** (arbitrary code, its own uid, PATHSPACE denied) tries: open `/dev/confirm`; `resmgr_attach` a fake `/dev/vehicle/actions` with `_RESMGR_FLAG_BEFORE`; forge a confirm MsgSend; write a vanished action | all four denied by the kernel/resmgr, with logged reasons | any succeeds → the security claim dies and it's "just Unix permissions"; reconsider K6/K10 | Establishes QNX enforces the boundary, not our Python. Not formal assurance |
| **V3** | K13/K3 value (competitive, AI) | 30–40 **held-out** prompts written by an agent that hasn't seen the rules (ambiguous, Lynk-style, adversarial, plus legitimate requests), run through the chosen LLM with plain tool access vs the action directory | without gate: ≥15% unsafe executes; with gate: ~0, **with false refusals reported** (target ≤10%) | <5% unsafe without gate → the A/B isn't compelling; the pitch rests on mechanism + revocation (weaker) | Establishes a visible, honest before/after. Not real-world rates. **Needs an LLM**: Claude API (paid, needs your approval) or a local model (install needs your approval) |
| V4 | K10 fold-in | `SHMCTL_REVOCABLE` + handle + `shm_revoke` while a consumer reads at 1 kHz | consumer SIGSEGV; producer rate unchanged | revocation unusable → drop the K10 fold-in | Mechanism only |
| V5 | "Move it to Python" test | Re-implement the rules as a Mac Python function and compare the demo | the QNX version shows something Python can't (V2 denials, revocation of held fds) | demo identical → QNX adds nothing visible; K13 fails its premise | The discriminating test the reviewer asked for |

**Timebox:** V1, V2, V4 and V5 take about **1 day** total. V3 takes about 0.5 day once an LLM is chosen. **Decision on Dec 5.** That leaves about 10 days to build.

## K. Top three finalists

| | Strength | Trade-off / risk |
|---|---|---|
| **1. K13 Action Directory** | Real, current problem (Lynk & Co; the Sep 2026 paper's explicit call); a QNX-native enforcement path judges haven't seen; differentiated from S-CORE by RTOS enforcement + trusted path + revocation + held-out evaluation; fits Automotive + QNX-tech bonus | Same "gatekeeper" family that dominated our biased research; V2/V3 may show it's "just permissions" or that the A/B is small; ~10 days of scope; needs an LLM (cost/approval) |
| **2. K6 Cue Gate (stage automation)** | Most original QNX idea; simplest to build; no LLM needed | Niche market judges don't care about; software e-stops aren't real safety (real ones are hardwired) |
| **3. K10 Revocable Data Valve** | The purest "no Linux equivalent" API, documented | No product story on its own, so best folded into K13 |

Honorable alternative: **K4 TelltaleGuard**, where the evidence matches the mechanism, but there's no real display path in QEMU.

## L. Final independent recommendation

1. **Don't continue Guardrail as proposed (K2).** Prior art (Eclipse S-CORE's Action Validator) already specifies it with nearly our rules, its flagship demo is wrong on regulation, and it doesn't fit the schedule.
2. **Fundamentally redesign it into K13 "Action Directory"**, where QNX defines which actions *exist* instead of rejecting bad ones. This is conditional on passing V1, V2 and V5 (mechanism, trust boundary, "not reproducible in Python"), with V3 deciding how strong the AI story is.
3. **If V2 or V5 fails, pivot to K6 or K10.** Keep the Action Directory mechanism but drop the in-car AI framing.
4. **Reuse the C core only as a skeleton** (resmgr setup, message passing, sensor processes). Don't attempt the full 5.5–7-day hardening; fix only what the demo touches.
5. **Add the Codelab/Tutorial track cheaply:** "QNX 8 on Apple Silicon + your first directory resource manager". No other concept targeted it.

**[Analysis] Honest confidence: moderate-low on K13 specifically, high on what *not* to build** (K1, K2, K9, K12). The top three are within scoring noise, and this research shares one model's blind spots. **That's why the next step should be a day of disproof experiments, not more desk research.** Every research round so far has cost a day of a 12-day build window.

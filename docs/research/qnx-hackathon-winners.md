# QNX hackathons: previous winners and what they tell us

Researched Dec 3, 2026. Every claim is tagged:

- **[Doc]**: stated on an official QNX page or the project's own Devpost/GitHub page
- **[Analysis]**: my own interpretation

Team member names are left out on purpose. They're on the linked pages.

---

## 1. What exists

| Event | Type | Date | QNX role | Source |
|---|---|---|---|---|
| **QNX Global Hackathon** (this one) | Official, online, open to all | Nov–Dec 2026 | Organizer | [qnx.devpost.com](https://qnx.devpost.com/) |
| Hack the 6ix | University (Toronto) | 2025 | Sponsor, "Best Use of QNX" prize | [QNX recap](https://qnx.software/en/blog/2026/hack-the-6ix-2025) |
| cuHacking 6 | University (Carleton) | 2025 | Sponsor, hardware + software challenges | [QNX recap](https://qnx.software/en/blog/2026/qnx-at-cuhacking-6) |
| uOttaHack 8, cuHacking 7, Hack the 6ix, YHack, Berkeley AI Hackathon, Hackberry Pi (CMU) | University | H1 2026 | Sponsor tracks | [QNX catalog, 117 projects](https://qnx.software/en/blog/2026/qnx-hackathon-projects-2026h1) |
| **QNX India eHack** | Official QNX student hackathon, themed tracks | 2026 | Organizer | same catalog |

**[Doc]** The H1 2026 catalog lists 7 hackathons, about 3,700 hackers and 117 projects: 7 winners, 12 runners-up, 98 honourable mentions.

**[Doc]** **This Global Hackathon appears to be the first of its kind.** It is open to everyone, runs for 6 weeks, uses four weighted criteria and has $50k in prizes ([press release](https://qnx.software/en/press-release/2026/qnx-launches-global-developer-hackathon)). The gallery isn't public yet (checked Dec 3), so current competitors can't be seen. No previous winners exist for this exact format.

**[Analysis]** The past events were 24–36 hour, in-person, student hackathons with free Raspberry Pi kits. That's a different setting from ours, so treat their patterns as signals, not rules.

---

## 2. Verified winners

| Project | Event / award [Doc] | What it does [Doc] | Hardware [Doc] | QNX usage depth [Doc → Analysis] |
|---|---|---|---|---|
| [Vanguard Telematics](https://devpost.com/software/vanguard-telematics) | Berkeley AI 2026: **Best Use of QNX** + Fetch.ai prize | Crash detection and incident narration for volunteer fire trucks. Multi-sensor z-score anomaly trigger → AI agents write the incident report. 3D React dashboard of the truck. | Raspberry Pi 5 + STM32 Nucleo sensor rig, camera, proximity | QNX runs the sensor and event-detection side for "low-latency and deterministic" detection. **Shallow:** no QNX APIs named. Strong problem framing with real statistics (82% of US fire departments are volunteer). |
| [Rocko](https://devpost.com/software/rocko) | cuHacking 7: **QNX Challenge winner** | Cave-rescue beacon. Speech → AI classifies the emergency → 2-byte message sent *through rock* as an 8 Hz magnetic signal → quantum magnetometer receiver. | Pi 5, hand-wound copper coil, TMR magnetometer | AI (Whisper + TFLite CNN) **running on QNX**. **Shallow** on QNX APIs; very original physics. |
| [Praxis](https://devpost.com/software/praxis-41b68v) | Hack the 6ix (2026): **winner** | Stroke/Parkinson's rehab tracing assessment: camera + IMU measure deviation and tremor; therapist dashboard; fine-tuned LLM explains progress. | Pi 5, Camera Module 3, MPU6050 | QNX 8.0 runs the measurement on-device, plus a **local LLM on QNX** (Qwen 0.5B via llama.cpp) whose output is validated against deterministic numbers. **Medium.** |
| [Puck Buddy](https://devpost.com/software/air-hockey-with-yourself) | uOttaHack 8: **QNX hardware winner** | Robotic air-hockey opponent: OpenCV tracks the puck, motors move a paddle. | Pi 5, camera, 3D-printed parts, DC motors | **Multi-process with QNX named channels** (vision process ↔ motor process), QNX camera/sensor API. **Medium-deep.** |
| [Omni-Assist](https://devpost.com/software/omni-assist) | YHack 2026: listed as a winner in QNX's catalog | Voice-controlled self-driving chair for hospitals, under $200. | LiDAR, Arduino Mega, mecanum wheels | ⚠️ Its Devpost page **never mentions QNX**; prizes shown are "Hardware" and "Best Use of Viam". |
| [Beats by Air](https://devpost.com/software/beats-by-air) | Hack the 6ix 2025: **Best Use of QNX** | Air drums: IMUs on sticks → drum hits. | 2× MPU6050 on one I²C bus | C, **SCHED_FIFO threads (prio 90/89)**, I²C, `clock_nanosleep`, under 2.5 ms sampling. **Medium:** real-time done properly. |
| [QNX Fighter](https://devpost.com/software/qnx-fighter) | cuHacking 6: **Best use of QNX – Hardware** | Street-Fighter-style game on a mini LCD with arcade buttons. | Pi, LCD, GPIO buttons | QNX **Screen** API for rendering, after failing with raylib, Wayland, Pygame and ncurses. **Medium.** |
| [QNXtainer](https://devpost.com/software/qnxtainer) | cuHacking 6: **Best use of QNX – Software** | "Docker for QNX": create, run and monitor isolated containers from an Electron/React dashboard. | none (software only) | POSIX-only process isolation + resource monitoring. **Shallow-medium**; strong end-to-end product. |
| [AgniSense](https://github.com/AKau123/AgniSense_) | QNX India eHack: **winner**, track "SDV & Cockpit Safety" | Vehicle obstacle detection + ambulance V2V alerts over Bluetooth. | Pi 4, ultrasonic, hall sensor, motors | **QNX-specific:** `ChannelCreate`, `MsgSendPulse`/`MsgReceive`, `ThreadCtl`, 7 SCHED_FIFO threads. **No fault recovery**, console-only UI. |
| [One Percent](https://github.com/pavanracharya/Q-eHack-2026-Finale) | QNX India eHack: **runner-up**, fault-tolerance track | ADAS fault recovery: isolated services, heartbeat supervisor, restarts, CPU pinning. | Pi 4, ultrasonic, IMU | `MsgSend`/`MsgReceive`/`MsgReply`, FIFO 52–63, System Profiler. Fault injection (kill, CPU flood). **No recovery-time numbers.** |

**Also relevant (honourable mentions / People's Choice) [Doc]:**
- [CuRiding](https://devpost.com/software/curiding) (cuHacking 7, *People's Choice*): e-bike emergency braking with TFLite + OpenCV compiled for QNX.
- Several India eHack cockpit and fault-tolerance entries (Dynamo, Elevators, Kernal Spikers): mixed-criticality cores, a QNX HAM watchdog, `waitpid` restart. One self-reports 200–300 ms recovery with no method.

---

## 3. What judges actually said [Doc]

From QNX's own recaps (paraphrased):
- **Hack the 6ix 2025, on Beats by Air:** the team handled complex samples and build environments with little help, attended the QNX workshop, then used QNX real-time features well.
- **cuHacking 6, on QNX Fighter:** praised technical aptitude and **resilience in pivoting** through several failed approaches.
- **cuHacking 6, on Plantr (runner-up):** got a sensor with no sample code working, and showed **completeness, including a commercialization strategy**.
- **cuHacking 6, on QNXtainer:** technical aptitude, an **end-to-end feel**, and **architecture documentation**.
- **cuHacking 6, on RPM (runner-up):** **completeness and polish**.

**[Doc]** No published scoring rubric exists for the student events. **This** hackathon's rubric is public: Technological implementation, Design, Potential impact, and Innovation & AI creativity, equally weighted.

---

## 4. Patterns: what really repeats

| Pattern | Holds up? | Evidence |
|---|---|---|
| Real hardware on a physical QNX board | **Strong** [Doc] | 8 of 9 verified winners used a Pi + sensors. **[Doc]** At Hack the 6ix, 5 of 6 winning hardware projects used QNX. |
| A real, human problem with a specific user | **Strong** [Doc] | Volunteer firefighters, trapped cavers, stroke patients, hospital patients, youth e-bike riders. |
| Working end-to-end demo + polish | **Strong** [Doc] | Judges' comments repeatedly say "completeness", "polish", "end-to-end". |
| AI integration (2026) | **Strong in 2026** [Doc] | Vanguard, Rocko, Praxis, CuRiding all used AI, often **running on QNX itself** (TFLite, llama.cpp). |
| Deep QNX-specific APIs | **Weak** [Analysis] | Most winners used threads + SCHED_FIFO, or simply "ran on QNX". Only Puck Buddy (named channels), AgniSense (pulses) and QNX Fighter (Screen) went further. **Depth is rare, so it's a differentiator, not the norm.** |
| Measured real-time numbers | **Rare** [Analysis] | Beats by Air (under 2.5 ms sampling) is the only winner quoting a timing figure. No fault-tolerance entry measured recovery time with a method. |
| Polished UI | **Mixed** [Doc] | Vanguard (3D dashboard), Praxis (React), QNXtainer (Electron) had real UIs. **Every cockpit and fault-tolerance entry was console/LED/OLED only.** |
| Complexity vs simplicity | **Both win** [Analysis] | Beats by Air is simple but executed precisely; Praxis and Vanguard are complex full stacks. The common factor is **finished and clearly explained**, not size. |
| Safety-critical automotive | **Present, not dominant** [Doc] | AgniSense (winner), CuRiding (People's Choice) and many honourable mentions, but winners also include games, music and medical. |

**[Analysis] Gemini's "past winner patterns" checked against evidence:**
- The project names (AgniSense, Vanguard Telematics, One Percent, QNX Device Doctor) **are real**.
- The claim that winners "demonstrated microkernel crash isolation" **is mostly not true**. Only the fault-tolerance track entries did, and AgniSense (the cockpit winner) had none.
- "Live fault injection in the demo" appears in One Percent and a few honourable mentions, **not** in most winners.

---

## 5. What this means for our project [Analysis]

**Where we're ahead of every comparable past entry:**
1. **Measured recovery times** (2 ms respawn, 7–10 ms to valid data, hub in 8.7 ms), with a black-box log. Nobody else measured.
2. **Deeper QNX use:** resource manager (`/dev/vehicle`) + `message_attach`, kernel-verified sender pid for anti-spoofing, priority inheritance, timer pulses. Strong for the "Best use of QNX-specific technologies" bonus.
3. **A real UI.** Past cockpit entries had none. The SwiftUI cluster is a genuine gap we fill.
4. **Security angle** (HMAC + kernel pid + replay check), which no cockpit entry had.

**Where we're weaker, and how to answer it:**
1. **No physical hardware.** Rules allow QEMU, but past winners were nearly all hardware. *Options:* (a) a Raspberry Pi 4/5 if you have one or can get one, since QNX supports it officially; (b) without one, make the video prove "real QNX" (console, `pidin`, measured µs) and say in the README why QEMU (anyone can reproduce it for free).
2. **The AI is planned on the Mac.** 2026 winners ran AI **on QNX**. *Option:* put the anomaly detection (e.g. the battery thermal-drift trend) in C on QNX as deterministic "edge intelligence", keep the LLM wording on the Mac, and validate the LLM against the QNX numbers the way Praxis did. That's a strong answer to "Innovation & AI creativity".
3. **Problem framing.** Winners opened with real statistics and a named user. We need a sourced, specific case. Candidates to research: instrument-cluster blackout recalls (NHTSA recall database), and automotive CAN-spoofing attacks. **Don't invent numbers.**
4. **The idea isn't unique.** The India eHack had whole tracks for SDV cockpit and fault tolerance. Differentiate on **measurements + UI + security + polish**, not on the idea.

**[Analysis] Biggest risk:** spending remaining time on more QNX features instead of the **cockpit app, the video and the problem story**. Those three map to three of the four judging criteria (Design, Potential impact, Innovation), and that's where past winners shone.

---

## 6. Sources

- Official: [QNX H1 2026 hackathon catalog](https://qnx.software/en/blog/2026/qnx-hackathon-projects-2026h1) · [Hack the 6ix 2025 recap](https://qnx.software/en/blog/2026/hack-the-6ix-2025) · [cuHacking 6 recap](https://qnx.software/en/blog/2026/qnx-at-cuhacking-6) · [Global Hackathon press release](https://qnx.software/en/press-release/2026/qnx-launches-global-developer-hackathon) · [Official rules](https://qnx.devpost.com/rules)
- Project pages: as linked in section 2.
- Not verified: the [Saveetha Engineering College page](https://saveetha.ac.in/etn/%E2%9C%A8-qnx-hackathon-2026-innovation-meets-impact-at-sec/) on the India hackathon results (college names only); the remaining runner-up and honourable-mention Devpost pages; source code beyond READMEs.

---

## 7. How winners hooked the judges (added Dec 3, 2026)

Taglines and openings were copied from the Devpost pages ([Doc]); the rest is [Analysis].

| Project | Tagline / opening hook [Doc] | Hook type | Wow moment |
|---|---|---|---|
| Vanguard Telematics | "Fire truck crash? Radio too slow. Rescuers in danger! ... Save the savers fast!" Opens with "82% of U.S. fire departments are all- or mostly-volunteer" | Statistic + people at risk | The truck senses its own crash and reports it |
| Rocko | Inspired by the Nutty Putty caving disaster | Real tragedy | Message sent through solid rock |
| Praxis | Stroke, Parkinson's and MS patients | Patients | Two identical drawings told apart by how the hand moved |
| Puck Buddy | "the AI air hockey opponent that never tires" | Physical demo | A robot plays back at you |
| Beats by Air | "No drum kit? No problem." | Physical demo + humour | Drumming in the air |
| QNX Fighter | "Street Fighter, but on QNX." | Nostalgia + visual | A playable arcade game |
| QNXtainer | "container creation, process isolation..." | Technical claim | None (still won Best Software) |
| CuRiding (People's Choice) | A young scooter rider struck by a truck in Barrhaven | Local tragedy | An e-bike that brakes itself |

[Analysis]
- **The formula:** a real person or tragedy, plus one visible moment a judge remembers after 50 demos, plus a tagline a non-engineer understands.
- **Close prior entry:** moco (cuHacking 7): "Deterministic safety layer between AI and robot motors." It got an **honourable mention only**. The concept alone doesn't win; the hook and demo must carry it.
- **Crowded themes:** the India eHack had whole tracks of "SDV & Cockpit Safety" and "Fault Tolerance & Recovery" entries.
- The 2026 Global gallery is still private (3,395 participants as of Dec 3).

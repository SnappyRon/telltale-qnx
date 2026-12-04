# Round 4: hook-first ideation (Dec 3, 2026)

**Status:** proposals only. Nothing is approved. Three independent agents (pitch coach, QNX engineer, judge) worked without seeing earlier ideas, and both rejected ideas were banned. Each concept is described below; all have sources (in the agents' reports) except where marked [Unverified].

**Shortlist (Captain's pick of 15 concepts):**

| Concept | Category | Real story | On-screen moment | QNX-specific? | Captain's catch |
|---|---|---|---|---|---|
| **Skipped Beat** | Robotics & Medical | Mars Pathfinder 1997: one flag left off (priority inheritance) caused resets. Heart-pump stakes: HVAD restart failures (mechanical, not software) | You **hear** a heartbeat. Background work starts. "Old" mode stutters, flatlines and alarms; QNX mode stays steady. Same program, one flag | **Strong.** Priority inheritance through message passing (`_NTO_CHF_FIXED_PRIORITY`). Plain Linux sockets don't do this (Android Binder does) | Must pin to one CPU or the problem hides. Never imply software killed HVAD patients |
| **Eight Seconds** | Automotive & Mobility (rail) | 2011 Tohoku quake: seismometers stopped all 19 bullet trains in service before the shaking hit | A real seismogram replays, a shock-wave ring spreads on a map, every train brakes under a live countdown, and a CPU hog doesn't move the deadline | **Weak-medium.** Detection maths is OS-agnostic; the value is guaranteed timing under load, and QEMU timing isn't credible | One test train derailed: say "passenger trains". Seismic data licence check needed |
| **WITNESS** | Automotive / Low-level | Aug 2025: $243M Tesla Autopilot verdict; crash data was "unlinked" and Tesla said it couldn't find it | Crash, then the "manufacturer" types `rm` on the black box: **Operation not permitted**. Edit one byte and the chain turns red. AI writes the family a cited crash account | **Medium-strong.** The resource manager *is* the policy | "Even as root" is false: root can kill the resmgr. Needs an honest threat model. Mechanically close to Action Directory |
| **Catch the Egg / Steady Hand** | Robotics & Medical | Real amputee muscle-signal data (Ninapro DB3); prosthesis delay beyond ~100–125 ms degrades use | A virtual bionic hand must catch a falling egg under CPU load. Naive scheduling: splat. QNX scheduling: catch | **Weak.** Real-time Linux (PREEMPT_RT) could do most of it | Dataset licence; classifier accuracy on camera |

**Also proposed (lower scores):** Therac-25 replay (proposed by 2 agents; feels like a lecture), Toyota "Task X" chaos/trace tool (2 agents; low emotion), hearing-aid crackle, 737 MAX sensor voting, Cheney pacemaker (HeartLock), OpenAPS insulin port, surgical robot, traffic-light preemption.

**Correlation warning:** agreement between agents (Therac, prosthetic hand, Toyota) may reflect shared model bias, not independent validation.

## Naming (Dec 4, 2026)

- **Action Directory is renamed SafeVoice.** Tagline: "A safety system that stops a car's AI assistant from doing anything dangerous, even if it gets hacked."
- **Skipped Beat will be renamed** (it echoes the past winner "Beats by Air"). The new name is being researched. Tagline: "A heart pump controller that never skips a beat, even when its computer is overloaded."
- **Tagline rule, learned from past winners:** plain words saying what it is, what it does, and why that's good. No teasers, no backstory; the story goes in the video's opening.

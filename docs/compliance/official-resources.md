# Official QNX hackathon resources: how we use them

**Source:** https://qnx.devpost.com/resources (captured Dec 4, 2026). These are the **authoritative technical references** after the rules. Agents must prefer them over blogs or memory.

| Resource | URL | Who uses it, and for what |
|---|---|---|
| Build Session recording "Developing on QNX 8.0 with VS Code" | https://www.youtube.com/watch?v=wED19xeEhUg | Compliance research (any AI-tools Q&A); the Operator (optional viewing) |
| QNX Everywhere (free SDP 8.0, Developer Desktop, Hypervisor) | https://qnx.software/en/developers/get-started/qnx-everywhere | Already installed (`~/qnx800`). README setup section links here so judges can reproduce |
| QNX SDP 8.0 Quick Start Guide | https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.quickstart/topic/about.html | README build instructions follow its terminology |
| QNX Everywhere docs (QEMU target images) | https://www.qnx.com/developers/docs/qnxeverywhere/index.html | Core: QEMU target setup (mkqnximage); README "run on QEMU" |
| **Full QNX 8.0 documentation** | https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.nav/topic/bookset.html | **Core implementer and reviewer: the source of truth for every API** (resmgr/iofunc, message passing, pulses, `procmgr_ability`, `spawn`, `ClockCycles`, scheduling) |
| QNX Toolkit for VS Code | https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxtoolkit.user_guide/topic/quickstart_guide.html | Optional for the Operator, to browse, build and debug in VS Code. The README can mention it as an alternative workflow |
| Driver Development Kit guide | https://www.qnx.com/developers/docs/qnxeverywhere/com.qnx.doc.ddk/topic/about.html | Not our category; read-only reference if `obd_gw` is framed as a driver-style resmgr |
| Linux Porting Guide | https://www.qnx.com/developers/docs/qnxeverywhere/com.qnx.doc.qpg/topic/about.html | Core M2: if we port a small HTTP library instead of writing `tt_httpd` |
| Free QNX training | https://learning.qnx.com/ | Operator: understanding the design for Q&A and prize verification |
| Developer Diaries playlist | https://youtube.com/playlist?list=PLQuQylUrA9Ac | Inspiration/background |
| **QNX Codelabs** | https://qnx.github.io/codelabs/ | **Model format if we enter the Best Codelab/Tutorial bonus** (e.g. "QNX 8.0 on Apple Silicon + your first resource manager") |
| **QNX sample projects (GitLab)**: camera, **AI services**, data transfer | https://gitlab.com/qnx/projects | Check the AI-services samples for the AI detective; study idiomatic patterns |
| **QNX sample apps (GitLab)** | https://gitlab.com/qnx/sample-apps | Core: idiomatic resmgr/IPC examples to compare our code against |
| QNX on GitHub | https://github.com/qnx | Reference |
| **Open-source ports dashboard** | https://oss.qnx.com/ | **Core M2: check for an already-ported, license-compatible HTTP server** before writing `tt_httpd`. Watch licenses: MIT/BSD/Apache only. GPL is incompatible with our MIT repo unless we isolate it, so avoid it |
| qnx-ports on GitHub | https://github.com/qnx-ports | Same as above |
| QNX Developer Blog | https://qnx.software/en/blog?type=qnx+everywhere | Background |
| **QNX Discord: the main support channel** | https://discord.gg/Jj4EkkrFTT | **The Operator can ask the AI-tools question here too** (faster than email; screenshot the answer as evidence). Also for technical blockers |

**Rule for agents:** cite the official doc page you relied on in commit messages or the HANDOFF for every non-trivial QNX API decision.

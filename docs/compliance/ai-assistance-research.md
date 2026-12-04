# AI-assisted development: policy research

Research for compliance item ❓E1 in `COMPLIANCE.md` (rules don't mention AI coding tools; §11 requires a written clarification request). Draft email: `clarification-email-draft.md`.

## Update Dec 4, 2026: Build Session recording found — QNX actively teaches AI-assisted development on QNX

**Lead.** Devpost Build Session "Developing on QNX 8.0 with VS Code", Nov 10, 2026, 11:00 ET ([Luma](https://luma.com/bruqddom)). The Luma page mentions no AI tools; its agenda is QEMU/Pi target setup, QNX Toolkit for VS Code, codelabs and training. Presenter per the page: John Hanam, QNX Developer Relations; host: Darlyze Calixte (Devpost).

**Finding: a public recording exists, and both the demo and the Q&A discuss AI coding tools extensively.**

- Recording: **"QNX 8.0 on Raspberry Pi 5: Free License, VS Code, Hand Tracking Demo"** — <https://www.youtube.com/watch?v=wED19xeEhUg> — Devpost YouTube channel, published Nov 10, 2026, ~51 min, 681 views as of Dec 4, 2026. Reached via the official hackathon Resources tab (the resources page itself is login-walled; it returned HTTP 403 unauthenticated). Not linked from the visible last three [Devpost updates](https://qnx.devpost.com/updates) (checked Dec 4).

### Where AI coding tools are mentioned (video description + chapters + auto-captions)

1. **Official video description** frames the Q&A: John Hanam "answers questions on getting started, **MCP and coding agents**, and what judges look for." The description FAQ states: *"Is there an official MCP server for QNX? Not as of this session (Nov 2026). QNX does publish a **skills pack that teaches coding agents** the differences between Linux and QNX, and a **codelab for running Claude Code in the QNX environment**."*
2. **Chapter "Codelabs and agent skills" (06:50).** Transcript (~07:22): "if you're poking around with using a coding agent, something like Claude Code or Codex or Gemini to write code for QNX, definitely take a look at this one. This includes a skills pack written by my colleague Elliot … that makes it aware of the differences between a Linux system and a QNX system." → [QNX Codelabs](https://qnx.github.io/codelabs/)
3. **Blog pointers (~10:35):** a post by "Elliot" on porting to QNX *using a coding agent*, and one by "Andy" on QNX's AI-related packages ([QNX developer blog](https://qnx.software/en/blog?type=qnx+everywhere); specific post URLs not yet fetched).
4. **Demo (~33:27):** "if you have any coding agents that you run in VS Code you can also [tell] them the IP address of your Raspberry Pi or your QEMU environment … with the skills repo … they'll be able to connect right into the environment, edit this code, build it on the Raspberry Pi."
5. **Q&A (~38:34):** audience asks whether projects can call external AI APIs from QNX, "what about coding agents?", and "is there an official MCP server for QNX development?" Hanam: **no MCP server** (as of Nov 2026); external AI APIs are fine — codelab for **Claude Code running in the QNX environment** (Node-based, "we're able to just unpack it and run"), plus a codelab doing REST calls to the **Gemini API** (multimodal, sending images/video).
6. **Judging angle (~44:03):** "the intersection of AI … and this high-performance deterministic environment is interesting"; suggests mixed-criticality (QNX hypervisor running Linux/Android next to the safety-critical side) as a way to combine them.
7. **Advice (~49:22):** "If you're interested in AI, then look at ways that you can take information from an edge device and process it … while also doing LLMs or something on the side."

**No recorded date on a Devpost-side "AI tools banned/discouraged" statement — nothing of the sort appears anywhere in the session.** On the contrary, the sponsor's own developer-relations team demonstrates and endorses AI-assisted workflows (coding agents editing and building on a QNX target) for this hackathon.

### Reading for E1 (analysis)

- The session is evidence that AI-assisted development is **normal and expected** for this hackathon, consistent with the rules' "Innovation & AI Creativity" judging criterion. This strengthens the fallback position in `clarification-email-draft.md` (disclose AI assistance in the README).
- Still no written rules text: the clarification email to Devpost support remains the primary action; keep the Dec 11 fallback date.
- No official QNX MCP server exists (Nov 2026) — relevant if we cite agent integration in our write-up: QNX's sanctioned path is the **agent skills pack** + codelabs, not an MCP server.

### Escalation route

The **QNX Discord** (<https://discord.gg/Jj4EkkrFTT>) is called "the best place to get help… ask technical questions, share ideas, and talk with the QNX team" in the official update of ~Nov 16 (<https://qnx.devpost.com/updates/47444-get-help-find-a-team-and-use-the-resources>). Discord content is login-walled and unreadable from here; it is an escalation route for a direct public answer from QNX staff on AI tooling, not a source I can cite from.

### Sources / method

- <https://luma.com/bruqddom> — event page (fetched Dec 4, 2026): agenda, speaker, links; **no AI mention**.
- <https://www.youtube.com/watch?v=wED19xeEhUg> — recording; description, chapters, metadata parsed from the watch page, full auto-caption transcript fetched (yt-dlp) and keyword-scanned.
- <https://qnx.devpost.com/updates> — last three updates checked; no recording link visible.
- <https://qnx.devpost.com/resources> — HTTP 403 unauthenticated (login-walled).
- <https://qnx.software/en/blog>, <https://qnx.software/en/press-release/2026/qnx-launches-global-developer-hackathon> — no session recap found on the blog index (JS-rendered list, 6 items) as of Dec 4; press release (Nov 2) predates the session.

**Caveat:** transcript quotes come from YouTube auto-generated captions (ASR); names like "Claude Code", "Elliot", "QNX" render phonetically ("Cloud Code", "Qnix"), so wording is approximate even where meaning is clear. Verified directly from the description: the MCP/coding-agents Q&A framing and the FAQ sentence about the skills pack and the Claude Code codelab.

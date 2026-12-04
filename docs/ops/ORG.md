# Telltale engineering organization (Herdr, workspace w6)

The Captain is Claude Opus 5.5 in pane w6:p1. It owns strategy, architecture and the contract, delegation, independent evaluation and final approval.

## Platform evaluation (checked Dec 4, 2026 on this Mac)

| Platform | CLI | Model(s) observed | Strengths | Capacity notes |
|---|---|---|---|---|
| **Codex** | `codex` 0.172 | GPT-6.2-sol, high reasoning (ChatGPT login) | Strongest at systems C, careful edits, runs builds/tests | Not used by other workspaces right now, so the most headroom |
| **Antigravity** | `agy` 1.5.20 | Gemini 4 Neon/Carbon, Gemini 3.8 Flash; Claude Sonnet/Opus also selectable | Fast front-end/UI and broad web knowledge | Heavily used by the NearBites and Althold workspaces (7+ panes), so its quota is shared |
| **OpenCode** | `opencode` | DeepSeek V4.1 Flash Free | Good independent reviewer: a different model family | Free tier; slower on very long contexts |
| **Kilo** | `kilo` 7.8.40 | GLM-5.3-Flash via Nvidia (free) | Cheap, steady; good reviewer, backup and watchdog | Free |
| **Qwen Code** | `qwen` | Qwen | Backup implementer/reviewer | Not yet verified this session |
| **Claude subagents** | internal | Opus 5.5 | Deep QNX/security analysis, final QA | Captain's budget; used only for critical work |

## Departments and assignments

| Department | Implementer | Reviewer (different model) | Backups (designated, launched on demand) |
|---|---|---|---|
| **Core (QNX C)** | `tt-core-impl-codex` (GPT-6.2) | `tt-core-rev-agy` (Gemini 4) | impl: `qwen`; review: Claude subagent for the security pass |
| **Web (dashboard)** | `tt-web-impl-agy` (Gemini 4) | `tt-web-rev-opencode` (DeepSeek) | impl: `codex` (after Core M1); review: `kilo` |
| **AI detective** | Starts after the Operator chooses the model (Claude API or local) | — | — |
| **Watchdog** | `tt-watchdog-kilo` (GLM): reads `herdr agent list` and panes, writes `docs/ops/WATCHDOG.md` | Captain checks it | — |

**Rules:**
- Implementers work only in their own worktree and branch.
- Reviewers never edit the implementer's code; they write `telltale/reviews/*.md`.
- **QEMU is a single shared target.** Only one deploy or test may run at a time, and only Core touches it. Web uses the mock server.
- Merges to `main` happen only after a reviewer APPROVE plus the Captain's check.

# Watchdog Status Report

**Timestamp:** 2026-12-04T11:13:06Z

## Registry

| Agent | Platform / Model | Role | Backup |
|---|---|---|---|
| tt-watchdog-kilo (w6:p2) | Kilo | Watchdog (self) | none (self) |
| tt-compliance-research-kilo (w6:p3) | Kilo / GLM-5.3-Flash | Compliance research | not specified |
| tt-core-impl-agy (w7:p1) | Antigravity / Claude Opus 5.5 (registry); live shows Gemini 4 Carbon (Medium) after credit exhaustion | Core implementer (replaces Codex) | tt-core-impl-codex (Codex / GPT-6.2-Sol) — PAUSED by Operator, must not be assigned work |
| tt-core-rev-agy (w7:p2) | Antigravity / Gemini 4 Carbon (High) | Core reviewer | not specified |
| tt-web-impl-agy (w8:p1) | Antigravity / Gemini 4 Carbon (High) | Web implementer | not specified |
| tt-web-rev-kilo (w8:p2) | Kilo / GLM-5.3-Flash | Web reviewer | not specified |

**Codex compliance:** `tt-core-impl-codex` no longer exists in `herdr agent list`; no Codex activity observed in any tt- pane. No violation.

## Agent Status

| Agent | Platform / Model | Status | Current Task | Blockers | Usage Notes |
|---|---|---|---|---|---|
| tt-compliance-research-kilo (w6:p3) | Kilo / GLM-5.3-Flash | working | Investigation findings in: located Devpost recording "QNX 8.0 on Raspberry Pi 5..." (Nov 10, 2026); "AI coding tools are mentioned — repeatedly, by QNX's own presenter (John Hanam...)" | None visible (no dialog) | 55.7K (6%) context |
| tt-core-impl-agy (w7:p1) | Agy / Claude Opus 5.5 → Gemini 4 Carbon (Medium) | working | Exploring code/docs; ran 12 commands (2 failed); edited run_m1.sh & QUESTIONS.md; "The acceptance run is still going"; now "All tested reference documentation URLs successfully returned positive va..." | **Quota:** "⚠ Your AI credits balance is too low to continue." (Error ID cfc18875-...-109/111/113); switched `/model` to Gemini 4 Carbon (Medium) to continue | Agy credit exhaustion — see Captain action |
| tt-core-rev-agy (w7:p2) | Agy / Gemini 4 Carbon (High) | done | Updated implementation_plan.md with official QNX 8.0 doc citations per API; "Standing by for /plan approval to write telltale/reviews/T-CORE-1-plan.md" | **Approval:** awaiting `/plan` approval before writing plan file | Plan artifact ready; holding off QEMU/code review until handoff |
| tt-web-impl-agy (w8:p1) | Agy / Gemini 4 Carbon (High) | working | 5/6 steps; "Refresh screenshots, verify, and handoff"; applied compliance (THIRD_PARTY_NOTICES.md, brand-free wording, Sydney CBD coords) | None visible (verify commands failed but iterating) | No credit error visible |
| tt-web-rev-kilo (w8:p2) | Kilo / GLM-5.3-Flash | idle | T-WEB-1-plan.md written & verified; flagged conflict: brief "AirTag-type" vs C8 trademark ban; "Still holding for your handoff announcement before reviewing any code." | **Decision:** Captain must adjudicate "AirTag-type" wording vs C8 ban | 66.9K (7%) context |

## New Commits

`tt/core` (4 ahead of main):
```
92d19cc run_m1: test receipt leases and dispatch priority inheritance; add QUESTIONS
7faf5ca A7 audit fixes: immediate first guardian restart, EINTR retries, benign EBADF
ee96e35 locd: signed receipt leases bound ledger growth; document client-driven dispatch priority
109527f Core M1: location guardian, supervisor, simulators and acceptance script
```

`tt/web` (3 ahead of main):
```
4b39f6e feat(web): implement 1080p HMI dashboard, SVG X-ray, and SSE client
c4954b4 feat(web): add §4 HTTP/SSE mock server and scripted storyboard
bf3e3ff feat(web): scaffold Vite + TypeScript setup and §4 API types
```

## Recommended Captain Actions

- **tt-core-impl-agy — quota blocker:** "⚠ Your AI credits balance is too low to continue." Agent self-switched to Gemini 4 Carbon (Medium). Confirm this is acceptable or top up Agy credits; registry lists Opus 5.5 but live model is now Gemini 4 Carbon (Medium).
- **tt-core-rev-agy — approval needed:** awaiting `/plan` approval to write `telltale/reviews/T-CORE-1-plan.md`.
- **tt-web-rev-kilo — decision needed:** adjudicate brief "AirTag-type" phrasing vs C8 trademark ban (reviewer treats "AirTag" in UI as C8 FAIL).
- tt-compliance-research-kilo and tt-web-impl-agy: no action; both progressing.
- No Codex activity detected — registry change clean.
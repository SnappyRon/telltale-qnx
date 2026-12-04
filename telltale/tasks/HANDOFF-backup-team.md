# Handoff: Core backup team (Dec 5, 2026)

**Why this team exists:**
- The primary Agy account hit its Claude-model weekly limit, and its Gemini 5-hour window is low.
- The backup team runs on a **separate, authorized Agy account**, which the Captain verifies with `/usage` before any work is assigned.
- The Captain assigns all work. Nothing here overrides `telltale/ARCHITECTURE.md` or `telltale/tasks/T-CORE-2.md`.

## Checkpoint (state at handoff)

| Item | State |
|---|---|
| `main` | M1 merged: core `b55ca08`, web `6c95a57`. T-CORE-2 card: `2c32864` |
| `tt/core` (primary implementer `tt-core-impl-agy`, Gemini, primary account) | `483206c`: **Part A done** (F1–F5 fixes). Now working on **Parts C+D** (`obd_gw`, `obd_sim`, `ble_sim`), then Part E |
| Review plan for M2 | `telltale/reviews/T-CORE-2-plan.md` (on `tt/core`, `cbdaa53`, by `tt-core-rev-agy`) |
| M1 review findings | `telltale/reviews/T-CORE-1-r1.md` (F1–F5) |
| Open rulings | R1–R6 in `telltale/tasks/T-CORE-2.md` (binding) |

## Ownership (to prevent conflicting changes)

| Agent | Owns | Worktree / branch | QNX target |
|---|---|---|---|
| `tt-core-impl-agy` (primary) | Parts **A** (done), **C**, **D**, **E** | `QNX-hackathon-worktrees/core`, `tt/core` | **A**: ssh 2222, http 9090 |
| `tt-core-backup-impl-agy` (**new**) | **Part B only**: `tt_httpd.c`, the `tt_super` control channel (`name_attach("telltale_super")`), and their tests | `QNX-hackathon-worktrees/httpd`, `tt/httpd` (from `483206c`) | **B**: ssh 2223, http 9091 (`source tools/qemu/target-b.env`) |
| `tt-core-indep-rev-agy` (**new**) | Independent review: first **Part A** (`483206c`), then each part as it lands | `QNX-hackathon-worktrees/review`, `tt/review` (writes only `telltale/reviews/`) | **B**, only when the lock is free |

**Conflict rules:**
- Never edit files outside your ownership.
- Shared files (`Makefile`, `deploy.sh`, `tt_super.c`, `include/*.h`) get **additive, minimal** edits only:
  - add new targets, functions or entries; do not reformat or reorder existing code;
  - mark each edit with a short comment `/* T-CORE-2 Part B */`.
- The Captain merges `tt/httpd` into `tt/core` after review, and resolves any conflict.

**QNX target B lock:** before deploy or test, run `mkdir ~/qnx-targets/qemu-aarch64le-b/LOCK`. If that fails, someone else holds the lock, so wait. Write your agent name to `LOCK/owner`. Release it with `rm -rf ~/qnx-targets/qemu-aarch64le-b/LOCK`. **Never touch target A** (ssh 2222): the primary implementer owns it.

## References (read before working)
- **Contract:** `telltale/ARCHITECTURE.md`. **Task:** `telltale/tasks/T-CORE-2.md` (Part B; rulings R1–R6; criteria B2–B5, B7, B8).
- **API behaviour reference:** `telltale/web/mock/server.ts` and `telltale/web/HANDOFF.md` (the dashboard is already approved against this mock).
- **Official QNX 8.0 docs** (source of truth for every API; cite the page in the HANDOFF): https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.nav/topic/bookset.html. Also see `docs/compliance/official-resources.md` (oss.qnx.com ports, sample apps).
- **Competition rules:** `docs/compliance/COMPLIANCE.md` and `telltale/tasks/REVIEW_CHECKLIST.md` §6.
  - MIT license, original work.
  - No GPL.
  - No secrets or binaries committed.
  - No third-party trademarks in UI or output strings.
  - Synthetic data only.
  - Don't claim features that don't work.
- **Build:** `tools/qnx-docker.sh 'make -C telltale/qnx'`. Never compile QNX code on macOS directly.

## Quality bar (all agents)
- `-Wall -Wextra -Werror` clean.
- Every QNX call is error-checked.
- Bounded buffers.
- Comments explain *why*.
- Results files contain real output only.
- Commit after each sub-step.
- AI-assisted development is disclosed by the project, so do not add generated-by banners to files.

## Reviewer independence
- The reviewer never edits implementation code and never reviews code it wrote.
- An implementer never approves its own work.
- Verdicts go in `telltale/reviews/T-CORE-2-<part>-r<n>.md` with APPROVE or CHANGES REQUESTED, a criteria table with the reviewer's own evidence, the §6 compliance table, and numbered findings (file:line, severity).

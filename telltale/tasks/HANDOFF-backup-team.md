# Handoff: Core backup team (Dec 5, 2026)

**Why this team exists:**
- The primary Agy account hit its Claude-model weekly limit, and its Gemini 5-hour window is low.
- The backup team runs on a **separate, authorized Agy account**, which the Captain verifies with `/usage` before any work is assigned.
- The Captain assigns all work. Nothing here overrides `telltale/ARCHITECTURE.md` or `telltale/tasks/T-CORE-2.md`.

## Checkpoint (state at handoff)

| Item | State |
|---|---|
| `main` | M1 merged: core `b55ca08`, web `6c95a57`. T-CORE-2 card: `2c32864` |
| `tt/core` (primary implementer `tt-core-impl-agy`, Gemini, primary account) | `483206c`: **Part A done** (F1–F5 fixes). Now working on **Part B** (`tt_httpd`, `tt_super` control channel; uncommitted edits in `ipc.h`, `ipc.c`, `telltale.h`, `ledger.*`, `events.c`, `clients.c`), then Part E |
| Review plan for M2 | `telltale/reviews/T-CORE-2-plan.md` (on `tt/core`, `cbdaa53`, by `tt-core-rev-agy`) |
| M1 review findings | `telltale/reviews/T-CORE-1-r1.md` (F1–F5) |
| Open rulings | R1–R6 in `telltale/tasks/T-CORE-2.md` (binding) |

## Ownership (to prevent conflicting changes)

| Agent | Owns | Worktree / branch | QNX target |
|---|---|---|---|
| `tt-core-impl-agy` (primary) | Parts **A** (done), **B**, **E** | `QNX-hackathon-worktrees/core`, `tt/core` | **A**: ssh 2222, http 9090 |
| `tt-core-backup-impl-agy` (**new**) | **Parts C + D only**: new files `obd_gw.c`, `obd_sim.c`, `ble_sim.c` (+ a small header `include/devices.h` if needed), their spawn-table entries in `tt_super.c`, Makefile targets, and their tests in `test/run_m2_devices.sh` | `QNX-hackathon-worktrees/httpd`, `tt/httpd` (from `483206c`; the branch name is historical) | **B**: ssh 2223, http 9091 (`source tools/qemu/target-b.env`) |
| `tt-core-indep-rev-agy` (**new**) | Independent review: first **Part A** (`483206c`, written by Gemini 4 Carbon), then Parts B/E from the primary as they land. **Not** Parts C/D: those are written on the same model as this reviewer, so `tt-core-rev-agy` (Carbon) or Kilo reviews them | `QNX-hackathon-worktrees/review`, `tt/review` (writes only `telltale/reviews/`) | **B**, only when the lock is free |

**Conflict rules:**
- Never edit files outside your ownership.
- Shared files (`Makefile`, `deploy.sh`, `tt_super.c`, `include/*.h`) get **additive, minimal** edits only:
  - add new targets, functions or entries; do not reformat or reorder existing code;
  - mark each edit with a short comment `/* T-CORE-2 Part C/D */`.
  - **Do not touch** `ipc.h`, `ipc.c`, `events.c`, `ledger.*`, `clients.c` or `locd.c` (the primary is editing them). To emit events, call the existing `tt_event()` API unchanged.
  - `tt_httpd` (primary) will read `obd`/`ble` state. Expose it as **text from your resource managers**, e.g. `cat /dev/obd` → one JSON object per device; `cat /dev/ble` → one JSON object per tag, matching the §4 `/api/state` `obd`/`ble` shapes (rulings R4). Control commands come in as writes to `/dev/obd` (`block 271` / `unblock 271`), accepted only from kernel-verified uid 200 or root. Document this interface at the top of `obd_gw.c` and in `telltale/qnx/DEVICES.md`.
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

## Update (Dec 5, ~05:25): QNX target C for reviewers
- **Target C** (`source tools/qemu/target-c.env`; ssh 2224, http 9092, 512 MB, console in Herdr w9:p7) is reserved for **reviewers**. Lock: `mkdir ~/qnx-targets/qemu-aarch64le-c/LOCK` plus an owner file.
- **Target B** is now reserved for **backup implementers**. Target A stays with the primary.
- A reviewer that is already mid-run on B finishes there and releases the lock.

## Safe lock pattern (mandatory, Dec 5)
Install the cleanup trap **only after** you own the lock. Otherwise a failed `mkdir` would delete someone else's lock.
```sh
L="${TT_REAL_HOME:-$HOME}/qnx-targets/qemu-aarch64le-b/LOCK"   # -c for target C
until mkdir "$L" 2>/dev/null; do echo "waiting for $(cat "$L/owner" 2>/dev/null)"; sleep 30; done
echo "<agent-name>" > "$L/owner"; trap 'rm -rf "$L"' EXIT
# deploy / test ...
```

## Target selection guard (mandatory, Dec 5, after an incident)
- An agent sourced `tools/qemu/target-c.env` from a scratch checkout that **didn't contain that file**. The `source` failed silently, the scripts fell back to the default **target A**, and it deployed there by mistake.
- **Rule:**
  - always source env files by their **absolute main-repo path** (`/Users/ronalbert/Personal Projects/QNX-hackathon/tools/qemu/target-<x>.env`);
  - run with `set -e`;
  - **assert the port before any deploy or test:**
    ```sh
    source "/Users/ronalbert/Personal Projects/QNX-hackathon/tools/qemu/target-c.env" || exit 1
    [ "$QNX_SSH_PORT" = 2224 ] || { echo "wrong target ($QNX_SSH_PORT)"; exit 1; }
    ```

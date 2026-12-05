# ADR-0020: Target-lock discipline for shared QNX QEMU targets

- **Status:** Accepted.
  - The safe lock pattern (`HANDOFF-backup-team.md`, Dec 5).
  - The **target-selection guard** added after the Auditor's accidental use of target A (`0f7238b`; `AUDIT-G1-M2.md` "Auditor incident").
- **Context:**
  - Three targets: A (primary, 2222/9090), B (backup implementers, 2223/9091), C (reviewers, 2224/9092).
  - Several agents run on different accounts.
  - `tools/qemu/config.sh` falls back to target A when an env file fails to source. One silent `source` failure from a scratch checkout deployed `938706d` over A's build.
- **Decision:**
  - Lock with `mkdir …/LOCK` plus an owner file. Install the cleanup trap only after owning the lock.
  - Source env files by their **absolute main-repo path**, under `set -e`, and **assert the port** before any deploy or test.
  - Results files name their target and git SHA.
- **Alternatives:** a single shared target with a queue (too slow); per-agent targets (not enough RAM).
- **Consequences:** works if followed. It relies on discipline, because nothing on the guest side enforces ownership.
- **Deputy, concur with note:** make the guard mechanical, not just written down.
  1. `config.sh` should **fail**, not fall back, when no target is selected explicitly (`QNX_TARGET` unset → exit 1).
  2. `deploy.sh` writes `/data/telltale/OWNER` (agent + SHA) and refuses to overwrite a different owner unless `--force`.
  3. Every `run_*.sh` prints `uname -n`, the port and the SHA in its first line.

  About 1 h; this removes risk R-26.

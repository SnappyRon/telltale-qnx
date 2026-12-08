# Telltale pre-public repository scan

**Recommendation: Hold the visibility change until the public history is sanitized.** The local scan found a personal email in every reachable commit’s metadata, an entrant’s real name in a compliance checklist, and a local account name in 93 historical paths. All three occur in history reachable from cached `origin/main`. No credentials or restricted QNX artifacts were identified in the scanned Git data.

## Scope and verification

- Local Git snapshot with 23 local heads, one cached remote branch plus its symbolic alias, one stash ref, and no tags. Git reports a full clone. The detached linked-worktree commit was already reachable from the scanned refs.
- Ran a patch-history scan over `git log --all` with full history and merge-parent diffs, using Gitleaks 8.30.1 with inline suppressions disabled and decode depth two. Gitleaks reported 396 patch commits and zero candidates. An independent scan covered all 398 reachable commit trees and commit messages, including entries with no emitted patch, and inspected raw author and committer metadata.
- Enumerated 3,718 objects with `git rev-list --all --objects` and read the 1,620 distinct tracked blobs via `git cat-file`. The tree scan preserved 1,692 blob/path pairs, including deleted files and renamed copies. It inspected filename patterns, binary signatures, file sizes, provider token patterns, key markers, entropy, email addresses, known-name variants, and home paths.
- Git content included 1,321 text blobs, 294 PNG blobs and five font blobs. The credential scan included raw binary bytes. The local OCR engine returned an error for every PNG, including on a CPU-only retry, so text visible only in images was unverified. Manually inspect the screenshots and other media selected for publication.
- This is a snapshot of locally available refs and objects. Uncommitted files, reflog-only or dangling objects, and remote-only artifacts are outside its scope. The standalone Gemini key file was never opened. No network, remote updates, or target access were used.

## Findings and cleanup

Commits identify an early matching revision. Values are limited to four-character prefixes.

| Finding | Commit | Location | Prefix | Recommended cleanup |
| --- | --- | --- | --- | --- |
| Personal author and committer email in all 398 reachable commits, including all 321 reachable from cached `origin/main` | `131e6af4b56a` through the scanned tips | Git author and committer metadata | `ronc` | Publish a sanitized snapshot with a public-safe author address, or rewrite both author and committer email throughout all candidate public refs. Set the public-safe address for future commits. A mailmap changes presentation while preserving the stored email. |
| Repeated author and committer display handle across those commits | `131e6af4b56a` through the scanned tips | Git author and committer metadata | `Snap` | Keep if it is the intended public attribution. Select the desired public attribution during any rewrite or snapshot. |
| Entrant’s real name outside the LICENSE copyright line | `901dcdfbd5b6` | `docs/compliance/SUBMISSION-CHECKLIST.md` | `Ron ` | Keep the checklist private or replace its named entry with a role. Remove historical copies from the public refs and preserve the root LICENSE copyright line. |
| Hackathon support email in the compliance summary | `47386f61b98f` | `docs/compliance/COMPLIANCE.md` | `supp` | The support mailbox is an organizational contact. Leave if useful, or link to the public support page. |
| Hackathon support email in correspondence draft | `5dec599872e3` | `docs/compliance/clarification-email-draft.md` | `supp` | Keep the draft private and publish a short compliance summary. |
| Hackathon support email in reply notes | `3ab78b22c90f` | `docs/compliance/clarification-reply.md` | `supp` | Keep the correspondence notes private and publish a short compliance summary. |
| Upstream licensing contact on an AI development ref | `72c291197f9d` | `telltale/ai/THIRD_PARTY_NOTICES.md` | `admi` | Leave the upstream notice intact wherever its dependency is distributed. |
| AI co-author noreply address in 281 commit messages | `131e6af4b56a` through the scanned tips | Git co-author trailers | `nore` | Leave as attribution where those commits are retained. |
| Tracked QEMU target B environment config | `2c16afd57e2b` | `tools/qemu/target-b.env` | — | Leave as an intentional public config with an explicit ignore exception. Historical values configure a local target directory, hostname, ports and MAC. |
| Tracked QEMU target C environment config | `4d0e6fd695cf` | `tools/qemu/target-c.env` | — | Leave with an explicit ignore exception. Its settings cover the same target configuration and a memory override. |

**Shared cleanup for the home-path findings below.** Replace absolute usernames in shareable instructions and reports with a variable such as `$HOME` or a repo-relative path. Keep raw build logs and PTY transcripts private, and publish scrubbed excerpts where they serve as evidence. Apply the replacements in every public-history revision or omit the affected material from a fresh public snapshot. The same account prefix appears in 56 paths in local `main` history and 27 paths in cached `origin/main` history.

**Prevent recurrence.** The committed `.gitignore` has an exact `.env` pattern. A local check confirmed it misses `.env.local`, `gemini.env`, `credentials.env`, a sample `.qcow2`, `sdk/license.dat` and `private.pem`. Add ignore rules for private env variants, key files, local license and SDK directories, disk or boot images, and raw target/test logs. Keep explicit exceptions for the two checked-in QEMU target configs and any reviewed public templates. Re-run the full-ref scan against the exact candidate public refs.

## Checks with no actionable match

| Check | Result |
| --- | --- |
| Google/Gemini, OpenAI, Anthropic, GitHub and other recognizable API tokens | No candidates from the provider patterns or Gitleaks. |
| Generic high-entropy credentials | 138 distinct lockfile integrity values, 13 URL/file-path fragments and ten source expressions or a test fixture. No candidate classified as a live key. This is pattern-based detection. |
| Private keys | No private-key markers or matching key-container paths. |
| QNX license, SDP and toolchain binaries | No matching artifact by path or content signature. QNX tool references and build setup source appear in the repo. |
| QNX target images and compiled AArch64 artifacts | No matching image or binary paths, executable/ELF or library/archive signatures. |
| Files over 5 MB | Zero. The largest blob is 523,809 bytes, object `f054d101643c`, at `telltale/web/screenshots/07-guardian-restart.png`. |

## Branches and publication

The locally cached remote advertises one branch, `origin/main` at `63c77c6`, which is also the target of `origin/HEAD`. Local `main` at `2115a07` is 24 commits ahead. A visibility change exposes the branches and history already on the server. The cache cannot establish what additional branches, pull request refs, forks, release assets, or other server-side copies exist now. Confirm the server inventory before changing visibility.

Pushing local `main` explicitly would update the remote `main` branch with all commits reachable from local `main`. Pushing all local heads would publish the 23 branch names below and their reachable history. Neither operation includes the stash ref or the remote-tracking alias. Keep the development heads private and publish only the sanitized release branch.

| Local branch | Tip | Tip reachable from local `main` |
| --- | --- | --- |
| `main` | `2115a07` | Yes |
| `tt-core-wip-0805` | `336170a` | No |
| `tt-core-wip-stash` | `cc32406` | No |
| `tt/ai` | `04d0625` | No |
| `tt/ai-merge` | `58bd02e` | Yes |
| `tt/button` | `eb88126` | Yes |
| `tt/button-fix` | `4005c3c` | Yes |
| `tt/c5` | `f224a21` | Yes |
| `tt/core` | `37bb02c` | Yes |
| `tt/core-obd-draft` | `5f4a0aa` | No |
| `tt/docs-readme` | `dc2b0ed` | No |
| `tt/docs-video` | `cc83c39` | No |
| `tt/freeze` | `c3fcd49` | No |
| `tt/g1-merge` | `c014ab1` | Yes |
| `tt/g2` | `d6d0112` | Yes |
| `tt/httpd` | `8cb4ebd` | Yes |
| `tt/r2` | `5706324` | Yes |
| `tt/r2b` | `19bbb74` | Yes |
| `tt/r3` | `59358a4` | Yes |
| `tt/r3-merged` | `05ae774` | Yes |
| `tt/r4` | `1fd5f35` | Yes |
| `tt/review` | `bfea564` | No |
| `tt/web` | `4d045b2` | No |

If preserving Git history is unnecessary, use a fresh public repository with a curated snapshot and a public-safe initial identity. If history must be preserved, coordinate a rewrite while the repository is private, then verify every remote ref that could retain an old revision before enabling public visibility. Keep this audit with the private project records.

## Historical home-path locations

“Any”, “Main” and “Origin” are early matching commit IDs in the respective histories. The tip columns mark current files that still matched. Apply the shared home-path cleanup to every row.

| Path | Username prefix | Any ref | Local main history | Cached origin/main history | Local main tip | Cached origin/main tip |
| --- | --- | --- | --- | --- | --- | --- |
| `docs/reviews/dashboard-quality/agy-dq3-visual.md` | `rona` | `e009ebf753dc` | `e009ebf753dc` | `e009ebf753dc` | Yes | Yes |
| `telltale/qnx/logs/freeze/SUMMARY.txt` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/archive.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/b/20261208T103348Z-abb60ae/SUMMARY.txt` | `rona` | `c3fcd49860b2` | — | — | — | — |
| `telltale/qnx/logs/freeze/b/20261208T103348Z-abb60ae/identity.log` | `rona` | `c3fcd49860b2` | — | — | — | — |
| `telltale/qnx/logs/freeze/build.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/button_pty.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/button_pty.transcript.txt` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/console.out` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/contract_live.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/deploy.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/SUMMARY.txt` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/archive.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/build.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/button_pty.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/button_pty.transcript.txt` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/console.out` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/contract_live.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/deploy.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/r4_probe_codex.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/refusals.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/run_ai.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/run_c1.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/run_c5.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/run_g1_actions.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/run_m2.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/run_proof.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/prelim-8b6c790/run_r3fix.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/r4_probe_codex.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/refusals.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/run_ai.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/run_c1.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/run_c5.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/run_g1_actions.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/run_m2.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/run_proof.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/freeze/run_r3fix.log` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/logs/r4-audit/02-build.log` | `rona` | `d20092fdd66d` | `d20092fdd66d` | — | Yes | — |
| `telltale/qnx/logs/r4-audit/50-button_pty.log` | `rona` | `d20092fdd66d` | `d20092fdd66d` | — | Yes | — |
| `telltale/qnx/logs/r4-audit/50-button_pty.transcript.txt` | `rona` | `d20092fdd66d` | `d20092fdd66d` | — | Yes | — |
| `telltale/qnx/logs/r4-audit/61-contract-mock.log` | `rona` | `d20092fdd66d` | `d20092fdd66d` | — | Yes | — |
| `telltale/qnx/logs/r4fix-audit/02-build.log` | `rona` | `1fd5f35a562d` | `1fd5f35a562d` | — | Yes | — |
| `telltale/qnx/logs/r4fix-audit/40-final-state.log` | `rona` | `1fd5f35a562d` | `1fd5f35a562d` | — | Yes | — |
| `telltale/qnx/logs/r4fix-audit/50-button_pty.log` | `rona` | `1fd5f35a562d` | `1fd5f35a562d` | — | Yes | — |
| `telltale/qnx/logs/r4fix-audit/50-button_pty.transcript.txt` | `rona` | `1fd5f35a562d` | `1fd5f35a562d` | — | Yes | — |
| `telltale/qnx/logs/r4fix-audit/61-contract-mock.log` | `rona` | `1fd5f35a562d` | `1fd5f35a562d` | — | Yes | — |
| `telltale/qnx/test/BUTTON_PTY_TRANSCRIPT.txt` | `rona` | `eb8812646302` | `eb8812646302` | `eb8812646302` | Yes | Yes |
| `telltale/qnx/test/BUTTON_TB_PTY_TRANSCRIPT.txt` | `rona` | `4005c3c849cf` | `4005c3c849cf` | `4005c3c849cf` | Yes | Yes |
| `telltale/qnx/test/CORE3_RESULTS.md` | `rona` | `2b59fca9fcb5` | `2b59fca9fcb5` | `2b59fca9fcb5` | Yes | Yes |
| `telltale/qnx/test/FREEZE_RUNNER.md` | `rona` | `405e6a3d23b3` | — | — | — | — |
| `telltale/qnx/test/M2_DEVICES_RESULTS.md` | `rona` | `86036d4c9c93` | `86036d4c9c93` | `86036d4c9c93` | Yes | Yes |
| `telltale/qnx/test/M2_RESULTS.md` | `rona` | `bea08806482a` | `bea08806482a` | `bea08806482a` | Yes | Yes |
| `telltale/qnx/test/logs/r3/02-build.log` | `rona` | `ab040f870c7f` | `ab040f870c7f` | `ab040f870c7f` | Yes | Yes |
| `telltale/qnx/test/logs/r3/50-button_pty.log` | `rona` | `ab040f870c7f` | `ab040f870c7f` | `ab040f870c7f` | Yes | Yes |
| `telltale/qnx/test/logs/r3/50-button_pty.transcript.txt` | `rona` | `ab040f870c7f` | `ab040f870c7f` | `ab040f870c7f` | Yes | Yes |
| `telltale/qnx/test/logs/r3/61-contract-mock.log` | `rona` | `ab040f870c7f` | `ab040f870c7f` | `ab040f870c7f` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-af1a932/02-build.log` | `rona` | `59358a47e310` | `59358a47e310` | `59358a47e310` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-af1a932/50-button_pty.log` | `rona` | `59358a47e310` | `59358a47e310` | `59358a47e310` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-af1a932/50-button_pty.transcript.txt` | `rona` | `59358a47e310` | `59358a47e310` | `59358a47e310` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-af1a932/61-contract-mock.log` | `rona` | `59358a47e310` | `59358a47e310` | `59358a47e310` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-d209e58-order1/02-build.log` | `rona` | `59358a47e310` | `59358a47e310` | `59358a47e310` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-d209e58-order1/50-button_pty.log` | `rona` | `59358a47e310` | `59358a47e310` | `59358a47e310` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-d209e58-order1/50-button_pty.transcript.txt` | `rona` | `59358a47e310` | `59358a47e310` | `59358a47e310` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-d209e58-order1/61-contract-mock.log` | `rona` | `59358a47e310` | `59358a47e310` | `59358a47e310` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-d499d40/00-archive.log` | `rona` | `ab040f870c7f` | `ab040f870c7f` | `ab040f870c7f` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-d499d40/02-build.log` | `rona` | `ab040f870c7f` | `ab040f870c7f` | `ab040f870c7f` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-d499d40/02b-build-fc04aea-failed.log` | `rona` | `ab040f870c7f` | `ab040f870c7f` | `ab040f870c7f` | Yes | Yes |
| `telltale/qnx/test/logs/r3/prelim-d499d40/30-contract-mock.log` | `rona` | `ab040f870c7f` | `ab040f870c7f` | `ab040f870c7f` | Yes | Yes |
| `telltale/qnx/test/logs/r4/02-build.log` | `rona` | `028f727cd084` | `028f727cd084` | — | Yes | — |
| `telltale/qnx/test/logs/r4/50-button_pty.log` | `rona` | `028f727cd084` | `028f727cd084` | — | Yes | — |
| `telltale/qnx/test/logs/r4/50-button_pty.transcript.txt` | `rona` | `028f727cd084` | `028f727cd084` | — | Yes | — |
| `telltale/qnx/test/logs/r4/61-contract-mock.log` | `rona` | `028f727cd084` | `028f727cd084` | — | Yes | — |
| `telltale/qnx/test/logs/r4/codex-repro-b124989/02-build-b124989.log` | `rona` | `f0f1369af436` | `f0f1369af436` | — | Yes | — |
| `telltale/qnx/test/logs/r4/prelim-b124989/02-build.log` | `rona` | `f0f1369af436` | `f0f1369af436` | — | Yes | — |
| `telltale/qnx/test/logs/r4/prelim-b124989/50-button_pty.log` | `rona` | `f0f1369af436` | `f0f1369af436` | — | Yes | — |
| `telltale/qnx/test/logs/r4/prelim-b124989/50-button_pty.transcript.txt` | `rona` | `f0f1369af436` | `f0f1369af436` | — | Yes | — |
| `telltale/qnx/test/logs/r4/prelim-b124989/61-contract-mock.log` | `rona` | `f0f1369af436` | `f0f1369af436` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/02-build.log` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/50-button_pty.log` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/50-button_pty.transcript.txt` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/61-contract-mock.log` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/dev1/02-build.log` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/dev2/02-build.log` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/prelim-bf11b61/02-build.log` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/prelim-bf11b61/50-button_pty.log` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/prelim-bf11b61/50-button_pty.transcript.txt` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/qnx/test/logs/r4fix/prelim-bf11b61/61-contract-mock.log` | `rona` | `13c92c410d48` | `13c92c410d48` | — | Yes | — |
| `telltale/reviews/DQ-3b-r1-kilo.md` | `rona` | `63c77c6c247f` | `63c77c6c247f` | `63c77c6c247f` | Yes | Yes |
| `telltale/reviews/DQ-SHOULD34-r1-kilo.md` | `rona` | `745bef785dc3` | `745bef785dc3` | — | Yes | — |
| `telltale/tasks/HANDOFF-backup-team.md` | `rona` | `0f7238b29b00` | `0f7238b29b00` | `0f7238b29b00` | Yes | Yes |
| `telltale/tasks/REVIEW_CHECKLIST.md` | `rona` | `bdd1ab427979` | `bdd1ab427979` | `bdd1ab427979` | Yes | Yes |
| `telltale/web/HANDOFF.md` | `rona` | `7773aa174354` | `7773aa174354` | `7773aa174354` | — | — |
| `telltale/web/T-WEB-5_RESULTS.md` | `rona` | `4b4ac7299c98` | `4b4ac7299c98` | `4b4ac7299c98` | Yes | Yes |

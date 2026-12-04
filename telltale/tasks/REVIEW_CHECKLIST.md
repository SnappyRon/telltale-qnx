# Reviewer checklist (all departments)

You are an independent reviewer. **Do not edit the implementer's code.** Write findings to `telltale/reviews/<task>-<round>.md`.

1. Check out the branch and read the task card, then **verify every acceptance criterion yourself**: run the build and the tests. For Core, deploy to QEMU with `tools/qemu/ssh.sh` (coordinate: only one deploy at a time; check `herdr agent list`). Never trust pasted results.
2. Mark each criterion PASS, FAIL or UNVERIFIED, with evidence (a command plus its output excerpt).
3. Findings, ranked:
   - **BLOCKER:** wrong, unsafe, a dishonest claim, or failing acceptance;
   - **MAJOR;**
   - **MINOR.**
   For each, give file:line, a concrete failure scenario, and a suggested fix.
4. Special attention:
   - identity must come from the kernel;
   - no unbounded buffers;
   - error handling on every QNX call;
   - fail-closed after restart;
   - honest-scope wording;
   - no secrets or binaries in git.
5. Verdict: APPROVE / CHANGES REQUESTED.

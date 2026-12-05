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

## 6. Competition compliance (mandatory; added Dec 4)
Authoritative rules:
- `/Users/ronalbert/Personal Projects/QNX-hackathon/docs/compliance/rules-snapshot-2026-12-04.txt` (official rules; the live copy is at https://qnx.devpost.com/rules)
- `/Users/ronalbert/Personal Projects/QNX-hackathon/docs/compliance/COMPLIANCE.md` (checklist)

**Verify for the code under review:**
- It genuinely builds and runs on QNX 8.0 (B1, C3).
- Any third-party code or dependency has a compatible license and is listed (B5, B7).
- Original work with no copied code (B6).
- No third-party trademarks or logos in UI text, assets or screenshots: no car brands, no "AirTag"/Apple; use "Bluetooth tracker tag" (C8).
- No PII or real addresses; synthetic data only (C11).
- No malicious behaviour (B8).
- Every claim in docs and UI is supported by real evidence (B3).

Report each row as PASS, FAIL or N/A. **Any FAIL means CHANGES REQUESTED.**

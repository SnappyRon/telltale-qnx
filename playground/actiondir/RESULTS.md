# Feasibility spike results: "Action Directory" (Dec 3, 2026)

Throwaway code (`playground/actiondir/`), run on QNX 8.0 in QEMU (TCG emulation, Apple M5). Not production code; the project direction is not yet approved.

Reproduce: build with `tools/qnx-docker.sh`, copy `build/*` and `run_tests.sh` to `/data/playground/actiondir`, then run `sh run_tests.sh` on QNX.

## V1: the vanishing-actions folder works ✅

| Check | Result |
|---|---|
| Parked, daytime: `ls /dev/vehicle/actions` | all 4 actions listed |
| Browsing (`ls -l`, `stat`, `cat`, `find`) must not fire | 5 opens per action, **0 fires** (fire only on write) |
| `echo 1 > window_open` | fired |
| Driving at night (speed 100, dark) | `headlights_off` and `unlock_doors` **disappear** from the listing |
| Write to a vanished action | `No such file or directory` |
| File opened while allowed → conditions turn unsafe → turn safe again → write | **rejected** (stale handle). The old approval stays dead even after it's safe again (generation counter) |

## V2: compromised AI gateway (uid 300) ✅ every real attack blocked

| Attack | Result |
|---|---|
| 1. Open the driver-confirm channel | denied (Permission denied) |
| 2. `../` path trick to reach confirm | denied |
| 3. Change vehicle state | denied |
| 4. Hijack `/dev/vehicle/actions` by registering a fake one in front (`_RESMGR_FLAG_BEFORE`) | denied (Operation not permitted) |
| 5. `procmgr_ability` "grant myself PATHSPACE" | **call returned success**, but… |
| 5b. …hijack attempt immediately after step 5 | **still denied**, so step 5 granted nothing effective. Why the call returns 0 is **[Unverified]**; treat it as a misleading return value, not a hole |
| 6. `setuid(0)` | denied |
| 7. Fire `aeb_disable` without driver confirmation | denied |
| 8–9. Fire vanished actions | denied (ENOENT) |
| Real driver button (uid 200) confirms → gateway fires `aeb_disable` | allowed once; a second attempt is refused (**single-use**) |

The same results hold with a hardened launcher that denies and locks PATHSPACE/ABLE_CREATE for non-root first.

**Caveat:** this assumes the AI gateway does **not** run as root. A root gateway could do anything, so a real design must launch it unprivileged (and ideally use secpol, which is off in our image).

## V4: `shm_revoke` works as documented ✅

- The "plugin" child read shared memory 502 times, then the creator called `shm_revoke()`.
- The child got **SIGSEGV** on its next access. The creator's own mapping kept working.
- Timing (QEMU-emulated, n=1, **not a benchmark**): `shm_revoke()` returned in ~1.1 ms; the child ended ~12.7 ms after.

## V5: "could plain Python on the Mac do the same?" Partial pass ⚠️

What the QNX version shows that a Python rules function **cannot**:
- **Enforced by the OS, not by the AI's cooperation.** A Python gate only works if the AI voluntarily calls it. Here the AI process physically **cannot** open the confirm channel, change state, hijack the path or reuse a revoked handle. The kernel and the resource manager refuse.
- **Identity comes from the kernel.** The confirm channel checks the caller's uid as supplied by the kernel; the client can't fake it.
- **Revocation of things already handed out:** stale file handles (V1) and `shm_revoke` of memory mappings (V4, which has no Linux equivalent).
- **The tool list is the namespace.** Any program (`ls`, a shell, the AI gateway) sees the same live set of allowed actions.

Honest limits:
- File permissions + peer credentials + FUSE could approximate V1/V2 on Linux. Only `shm_revoke`, and the native user-space resource manager model, are genuinely QNX-distinctive.
- Judges may still say "that's Unix permissions". The pitch must lean on revocation + namespace + kernel-attested identity together.

## Not done
- **V3** (a real LLM with vs without the Action Directory): needs the Operator's choice of the Claude API (paid) or a local model (install).
- No timing benchmarks (n ≥ 100). secpol not enabled.

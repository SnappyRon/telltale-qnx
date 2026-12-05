# ADR-0001: Telltale on QNX 8.0 (QEMU), web dashboard served by QNX

- **Status:** Accepted. Telltale approved Dec 4; web dashboard decided Dec 3 (`CLAUDE.md`).
- **Context:** the four equal judging criteria plus a QNX-tech bonus. No hardware is available. Judges may only watch the video and read the repo (rules §6, line 149).
- **Decision:**
  - The car privacy guardian (Telltale) runs in C on QNX 8.0 aarch64le under QEMU.
  - The dashboard is TypeScript, served by QNX over HTTP/SSE.
  - The AI runs on the Mac.
- **Alternatives:** the self-healing cockpit (`qnx_core/`, abandoned); SwiftUI on the Mac (dropped, because judges on any OS must be able to run it); a Raspberry Pi (no hardware).
- **Consequences:**
  - Every timing is labelled emulated.
  - The repo still opens with the abandoned project (`README.md:1`) and builds `qnx_core/src/sha256.c` (G0-13).
- **Deputy, concur with note:** the platform choice is right. Two notes:
  1. The rules list "startup and boot customization" and "security policies" as QNX capabilities for the bonus (rules snapshot line 203). Booting Telltale from the image (a `mkqnximage` build-file hook, so `tt_super` starts at boot) is cheap evidence of "startup customization". Not verified: the exact `mkqnximage` mechanism.
  2. The legacy tree must be removed or archived before the repo goes public.

# QNX Self-Healing Digital Cockpit

A digital car instrument cluster whose safety core runs on **QNX 8.0**. Isolated sensor processes, a real-time watchdog that restarts crashed components in microseconds, signed telemetry, and a macOS cockpit with an AI co-pilot.

Status: work in progress for the QNX Global Hackathon 2026 (Automotive & Mobility).

**Working now:** the QNX safety core ([qnx_core/](qnx_core/README.md)): isolated sensor processes, a supervisor that restarts a crashed sensor in under 10 ms, a hub resource manager at `/dev/vehicle`, signed telemetry that blocks forged packets, and a live JSON stream on TCP 9090. Next: the SwiftUI cockpit and the AI co-pilot.

- QNX version: 8.0 (SDP 8.0, QNX Everywhere)
- Target: QEMU aarch64le on Apple Silicon
- Toolchain: qcc / gcc from SDP 8.0, run in Docker

See `SETUP.md` for environment setup.

## Telltale AI disclosure

Telltale's optional [AI explainer](telltale/ai/README.md) uses the Google Gemini API. Only counts with fixed fact and placeholder labels are sent. Free-tier prompts may be used by the provider. QNX supplies every number, and the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

## Acknowledgements

- The QEMU launch flags and the `sshd-auth` image fix in `tools/qemu/` are based on
  [evaaliya/qnx-macos-qemu](https://github.com/evaaliya/qnx-macos-qemu) (Apache-2.0).
- QNX SDP 8.0 is used under the free QNX Everywhere non-commercial license. No QNX
  binaries are included in this repository; build them with your own license.

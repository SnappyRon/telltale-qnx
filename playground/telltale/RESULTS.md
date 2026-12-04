# Telltale core spike: results (Dec 4, 2026)

Throwaway code (`playground/telltale/`), run on QNX 8.0 in QEMU. Not production code.

Reproduce:
1. Build `locd`, `client` and `ledgerverify` with `tools/qnx-docker.sh` (link `qnx_core/src/sha256.c`).
2. Copy the binaries and `run_tests.sh` to `/data/playground/telltale`.
3. Run `sh run_tests.sh` on QNX. It uses `runas` from the actiondir spike.

| # | Check | Result |
|---|---|---|
| 1 | Each app gets only what it needs, based on its **kernel-reported uid** | ✅ navigation: exact; cloud: exact; insurer: **speed only**; SOS: **refused** (dormant); unknown app: **refused** |
| 2 | The driver turns on the cut-off while the cloud app holds an open handle | ✅ the same handle is **refused** on its next read |
| 2b | Non-compliant cloud app retries 50 times | ✅ **0/50** got a location |
| 2c | Navigation (stays in the car) after the cut-off | ✅ still exact |
| 3 | The cloud app or an unknown app tries to switch tracking back on, or to read the receipts | ✅ all refused (only the driver uid 200 or root) |
| 4 | Crash | ✅ SOS refused before the crash, then gets the exact location; cloud still refused |
| 5 | Discreet mode | ✅ owner app sees city-level only (`-33.9,151.2`) |
| 6 | Receipt ledger | ✅ 5 entries (cloud, insurer, SOS, cloud-city), chain intact. **Editing entry 0 is detected** ("TAMPERING DETECTED at entry 0") |

The first tamper test passed by mistake: my sed edited a line with no match. The script was fixed and re-run; detection works.

## Not done yet
- Sweep (BLE tags across trips, OBD-port watcher): next, on simulated data.
- Crash as a SCHED_FIFO pulse with measured latency; supervisor restart with fail-closed privacy.
- **Root and keys:** root can still bypass, and the HMAC key is a hard-coded demo key. A real design runs clients unprivileged, keeps the key out of the source, and enforces with secpol.
- **Simulated hardware:** the GNSS is simulated. The honest scope is "cars where the main computer owns the GPS".

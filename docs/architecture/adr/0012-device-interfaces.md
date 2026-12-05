# ADR-0012: Device interfaces; OBD block via the `telltale_obd` channel through `tt_super`

- **Status:** Accepted.
  - NDJSON from `/dev/obd` and `/dev/ble` (`HANDOFF-backup-team.md`).
  - "Do NOT switch `tt_super` to `/dev/obd` writes; keep the existing IPC" (`T-CORE-2.md` CD-r1 update).
- **Consequences:**
  - There are two control paths into `obd_gw`: `write "block 271"` on `/dev/obd`, and `TT_MSG_OBD_CTL`.
  - There are two writers of `obd_blocked`: `tt_super.c:420` and `obd_gw.c:323`.
  - Failure is swallowed (`tt_super.c:425`).
  - A driver action takes a root hop it does not need.
  - The detection logic for BLE lives **inside the simulator** (`ble_sim.c:178`), with its own trip counter unrelated to GNSS trips.
- **Deputy: DISSENT.**
  1. `tt_httpd` (uid 200) should write `block 271` directly to `/dev/obd`. That path exists, is kernel-uid-gated, and propagates errors through `write()`'s errno for free. Delete `set_obd_blocked`'s file write, so `obd_gw` is the single writer. The ruling optimized for "no churn on the day of the merge", but it leaves a privilege hop and a double writer in the design permanently.
  2. Split simulation from detection. `ble_sim` should publish raw sightings (rotating address, payload signature, trip id). A detector (ADR-0015) should correlate them against **`locd`'s ignition-based trips** from `gnss_sim`, so "uses the car's own trip history" (brief) becomes literally true, and the sim is replaceable by a real radio.

## G1 update
Item 1 is **accepted and implemented** (C4): `tt_httpd` writes `/dev/obd` directly, the `telltale_obd` channel is retired, and `obd_gw` is the single writer of `obd_blocked`. Item 2 (BLE detection inside `ble_sim`) is **still open**. It now matters for T-AI-1 F2 (D-AI-02).

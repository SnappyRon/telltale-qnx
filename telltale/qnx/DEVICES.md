# Telltale Device Resource Managers (`/dev/obd`, `/dev/ble`)

**Scope:** `T-CORE-2` Parts C and D (`obd_gw.c`, `obd_sim.c`, `ble_sim.c`, `devices.h`).
**Contract:** `telltale/ARCHITECTURE.md` §3–§4, §6; rulings R4.
**Note:** All OBD-II PIDs, VINs, GNSS coordinates, and BLE sightings are **synthetic** simulations.

---

## 1. `/dev/obd` Interface (`obd_gw`, root -> drops abilities, `SCHED_FIFO 22`)

`/dev/obd` is a QNX Neutrino resource manager (`0666` attribute mode) whose authorization is enforced strictly by **kernel-verified effective UID** via `iofunc_client_info_ext()` on every `open()`, `read()`, and `write()`.

### Driver / `tt_httpd` (`uid 0` or `uid 200`)

- **Read (`cat /dev/obd`):** returns one JSON object per line (NDJSON), matching `ARCHITECTURE.md` §4 `/api/state` `obd` objects:
  ```json
  {"device":"scanner","uid":270,"requests":2,"last_pid":"vin","status":"known"}
  {"device":"unknown-dongle","uid":271,"requests":6,"last_pid":"gps","status":"flagged"}
  ```
  - `status` is `"known"` for `uid 270`, `"flagged"` for unblocked `uid 271`, or `"blocked"` for blocked `uid 271`.
- **Write (`block 271` / `unblock 271`):**
  - Writing `"block 271"` (optional trailing `\n`) sets `uid 271` to `"blocked"`, persists `"1\n"` to `/data/telltale/obd_blocked` (restored fail-closed across `obd_gw` restarts), and appends an `obd` event to `/data/telltale/events.jsonl`.
  - Writing `"unblock 271"` persists `"0\n"` to `/data/telltale/obd_blocked`, restores `uid 271` to `"flagged"`, and appends an `obd` event.
  - Any other command returns `EINVAL`. Any control write from a non-driver UID returns `EACCES`.
- **Single control path (`C4`):** `tt_httpd` (`uid 200`) writes `"block 271\n"` / `"unblock 271\n"` directly to `/dev/obd`; the earlier `telltale_obd` IPC channel is retired so `obd_gw` is the sole writer to `/data/telltale/obd_blocked` and any write failure propagates directly to the caller.
- **Scope note:** OBD request counters (`requests`, `last_pid`) are in-memory and reset if `obd_gw` restarts; only the `block 271`/`unblock 271` policy persists across restarts.

### Simulated OBD Clients (`obd_sim`: `scanner` uid `270`, `dongle` uid `271`)

- **Write:** client writes a PID name (`"gps"`, `"speed"`, or `"vin"`) to select the PID on its open control block (`OCB`).
- **Read:**
  - `uid 270` (`scanner`, `status: "known"`): returns synthetic PID data (`vin TELLTALE-SYNTH-001\n`, `speed 48km/h\n`, `gps -33.868820,151.209290\n`) and emits an `obd` event.
  - `uid 271` (`unknown-dongle`):
    - When **flagged** (default): request is logged, flagged, served synthetic data, and emits `{"type":"obd","device":"unknown-dongle","pid":"<pid>","status":"flagged"}`.
    - When **blocked** (after driver writes `block 271`): read is **refused with `EACCES`**, logged to `stderr`, and emits `{"type":"obd","device":"unknown-dongle","pid":"<pid>","status":"blocked"}`.
- **Any other UID:** refused with `EACCES` on `open()`, `read()`, and `write()`. Metadata-only `stat()` (`_IO_CONNECT_COMBINE` without read/write flags) is permitted without generating false refusal events.
- **Priority inheritance:** `obd_gw` uses `dispatch_create()` (no `_NTO_CHF_FIXED_PRIORITY`), so its base priority is `SCHED_FIFO 22` (`TT_OBD_PRIO`) and QNX message-driven priority inheritance adapts the dispatch thread to each sender (`10f` after serving `OTHER 10` clients).

---

## 2. `/dev/ble` Interface (`ble_sim`, `uid 280`, `SCHED_OTHER 10`)

`/dev/ble` is a read-only (`0444`) QNX Neutrino resource manager exposing synthetic per-trip Bluetooth Low Energy sightings.

### Driver / `tt_httpd` (`uid 0` or `uid 200`)

- **Read (`cat /dev/ble`):** returns one JSON object per line (NDJSON), matching `ARCHITECTURE.md` §4 and ruling **R4**:
  ```json
  {"tag":"driver-phone","trips_seen":9,"days":4,"known":true,"status":"known"}
  {"tag":"key-fob","trips_seen":9,"days":4,"known":true,"status":"known"}
  {"tag":"unknown-1","trips_seen":7,"days":4,"known":false,"status":"flagged"}
  ```
- **Non-driver UIDs:** refused with `EACCES` on `open()` and `read()`. Writes are rejected (`0444`).

### Correlation & Events

- `driver-phone` and `key-fob` use fixed synthetic addresses and remain quiet (`status: "known"`, no alert `ble` events emitted).
- `unknown-1` represents an unknown **Bluetooth tracker tag** that rotates its synthetic random address on every trip (`C0:7A:01:00:00:XX`) while retaining a stable payload signature (`BT_TRACKER_TAG_SIG_A1`) across most trips.
- Once correlated on `>= 3` trips, `unknown-1` transitions from `"monitoring"` to `"flagged"` and emits:
  `{"type":"ble","tag":"unknown-1","trips_seen":<n>,"status":"monitoring|flagged"}` to `/data/telltale/events.jsonl`.
- **Scope note:** BLE sighting and correlation state (`trips_seen`, `days`, `unknown-1` status) is in-memory simulation state and resets when `ble_sim` restarts.

---

## 3. QNX 8.0 API Citations

All APIs verified against QNX SDP 8.0 headers (`~/qnx800/target/qnx/usr/include`) and the official QNX SDP 8.0 documentation (`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.nav/topic/bookset.html`):

| File & Function | QNX 8.0 API | Official QNX 8.0 Doc Reference |
|---|---|---|
| `src/obd_gw.c` `main()`, `src/ble_sim.c` `main()` | `dispatch_create()`, `dispatch_context_alloc()`, `dispatch_block()`, `dispatch_handler()` | [dispatch_create()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/d/dispatch_create.html), [dispatch_block()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/d/dispatch_block.html), [dispatch_handler()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/d/dispatch_handler.html) |
| `src/obd_gw.c` `main()`, `src/ble_sim.c` `main()` | `resmgr_attach()`, `iofunc_func_init()`, `iofunc_attr_init()` | [resmgr_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_attach.html), [iofunc_func_init()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_func_init.html), [iofunc_attr_init()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_attr_init.html) |
| `src/obd_gw.c` `open_obd()`, `src/ble_sim.c` `open_ble()` | `iofunc_open()`, `iofunc_ocb_attach()` | [iofunc_open()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_open.html), [iofunc_ocb_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_ocb_attach.html) |
| `src/obd_gw.c` `client_uid_ext()`, `src/ble_sim.c` `client_uid_ext()` | `iofunc_client_info_ext()`, `iofunc_client_info_ext_free()` | [iofunc_client_info_ext()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_client_info_ext.html), [iofunc_client_info_ext_free()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_client_info_ext_free.html) |
| `src/obd_gw.c` `main()`, `receive_obd_ctl()` | `name_attach()`, `message_attach()`, `ConnectClientInfoExt()`, `ClientInfoExtFree()` | [name_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/n/name_attach.html), [message_attach()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/message_attach.html), [ConnectClientInfoExt()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/connectclientinfoext.html) |
| `src/obd_gw.c` `read_obd()`, `write_obd()`, `reply_bytes()`; `src/ble_sim.c` `read_ble()`, `reply_bytes()` | `iofunc_read_verify()`, `iofunc_write_verify()`, `resmgr_msgget()`, `MsgReply()` | [iofunc_read_verify()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_read_verify.html), [iofunc_write_verify()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_write_verify.html), [resmgr_msgget()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_msgget.html), [MsgReply()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgreply.html) |
| `src/obd_gw.c` `main()`, `src/ble_sim.c` `main()`, `src/tt_super.c` `exec_child()` | `procmgr_ability()` (`PROCMGR_AID_PATHSPACE`, `PROCMGR_AOP_DENY`, `PROCMGR_AOP_LOCK`, `PROCMGR_AID_EOL`) | [procmgr_ability()](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_ability.html) |

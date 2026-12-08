# QNX 8.0 API Table — Grep Verification Evidence

This file provides the exact `grep`-matched source lines from `telltale/qnx/src/` and `telltale/qnx/include/` backing every row of [README-QNX-APIS.md](README-QNX-APIS.md). Entries are indexed by **file** and **function name** (not line numbers).

---

## 1. Resource Managers & `/dev/*` Virtual Devices

### Attached `/dev/*` Paths

- `telltale/qnx/include/telltale.h` (`<file-scope>`):
  ```c
  #define TT_LOCATION "/dev/location"
  #define TT_CONTROL "/dev/location-ctl"
  #define TT_LEDGER "/dev/location-ledger"
  #define TT_CONFIRM "/dev/location-confirm" /* C1: in-car confirm, uid 205 only */
  #define TT_OBD "/dev/obd"
  #define TT_BLE_DEV "/dev/ble"
  ```
- `telltale/qnx/include/devices.h` (`<file-scope>`):
  ```c
  #define TT_OBD_DEV TT_OBD
  ```
- `telltale/qnx/src/locd.c` (`attach_devices()`):
  ```c
  {TT_LOCATION, &location_attr, 0444},
  {TT_CONTROL, &control_attr, 0666},
  {TT_LEDGER, &ledger_attr, 0444},
  {TT_CONFIRM, &confirm_attr, 0666} /* C1: access decided by kernel-verified uid */
  if (resmgr_attach(dispatch, &res, devices[i].path, _FTYPE_ANY, 0,
  ```
- `telltale/qnx/src/obd_gw.c` (`main()`):
  ```c
  iofunc_attr_init(&obd_attr, S_IFREG | 0666, NULL, NULL);
  if (resmgr_attach(dispatch, &res, TT_OBD_DEV, _FTYPE_ANY, 0,
  ```
- `telltale/qnx/src/ble_sim.c` (`main()`):
  ```c
  iofunc_attr_init(&ble_attr, S_IFREG | 0444, NULL, NULL);
  if (resmgr_attach(dispatch, &res, TT_BLE_DEV, _FTYPE_ANY, 0,
  ```
- `telltale/qnx/src/detect.c` (`main()`):
  ```c
  {"/dev/detect", &facts_attr, 0444},
  {"/dev/detect-insights", &insights_attr, 0444},
  {"/dev/detect-verify", &verify_attr, 0666},
  if (resmgr_attach(dpp, &rattr, paths[i].path, _FTYPE_ANY, 0, &connect, &io, paths[i].attr) == -1) {
  ```

### Resource Manager & Dispatch Framework Calls

- `dispatch_create()`:
  - `telltale/qnx/src/locd.c` (`run()`): `dispatch_t *dispatch = dispatch_create();`
  - `telltale/qnx/src/obd_gw.c` (`main()`): `dispatch_t *dispatch = dispatch_create();`
  - `telltale/qnx/src/ble_sim.c` (`main()`): `dispatch_t *dispatch = dispatch_create();`
  - `telltale/qnx/src/detect.c` (`main()`): `dispatch_t *dpp = dispatch_create();`
- `dispatch_create_channel()`:
  - `telltale/qnx/src/ipc.c` (`tt_fixed_channel()`): `dispatch_t *dispatch = dispatch_create_channel(chid, 0);`
- `dispatch_context_alloc()` / `dispatch_block()` / `dispatch_handler()`:
  - `telltale/qnx/src/locd.c` (`run()`):
    ```c
    dispatch_context_t *context = dispatch_context_alloc(dispatch);
    dispatch_context_t *next = dispatch_block(context);
    if (dispatch_handler(context) == -1 && errno != ESRCH)
    ```
  - `telltale/qnx/src/obd_gw.c` (`main()`):
    ```c
    dispatch_context_t *context = dispatch_context_alloc(dispatch);
    dispatch_context_t *next = dispatch_block(context);
    if (dispatch_handler(context) == -1 && errno != ESRCH)
    ```
  - `telltale/qnx/src/ble_sim.c` (`main()`):
    ```c
    dispatch_context_t *context = dispatch_context_alloc(dispatch);
    dispatch_context_t *next = dispatch_block(context);
    if (dispatch_handler(context) == -1 && errno != ESRCH)
    ```
  - `telltale/qnx/src/detect.c` (`main()`):
    ```c
    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    dispatch_context_t *next = dispatch_block(ctp);
    (void)dispatch_handler(ctp);
    ```
- `resmgr_msgget()`:
  - `telltale/qnx/src/locd.c` (`get_command()`): `ssize_t n = resmgr_msgget(ctp, command, (size_t)want, sizeof msg->i);`
  - `telltale/qnx/src/locd.c` (`msg_device()`): `ssize_t n = resmgr_msgget(ctp, &payload, sizeof payload, 0);`
  - `telltale/qnx/src/obd_gw.c` (`write_obd()`): `ssize_t n = resmgr_msgget(ctp, command, (size_t)want, sizeof msg->i);`
  - `telltale/qnx/src/detect.c` (`write_detect()`): `ssize_t n = resmgr_msgget(ctp, buf, nbytes, sizeof msg->i);`
- `_RESMGR_NOREPLY`:
  - `telltale/qnx/src/locd.c` (`read_reply()`, `read_location()`, `unblock_device()`): `return _RESMGR_NOREPLY;`
  - `telltale/qnx/src/obd_gw.c` (`reply_bytes()`): `return _RESMGR_NOREPLY;`
  - `telltale/qnx/src/ble_sim.c` (`reply_bytes()`): `return _RESMGR_NOREPLY;`
  - `telltale/qnx/src/detect.c` (`read_detect()`): `return _RESMGR_NOREPLY;`
- `iofunc_func_init()` / `iofunc_attr_init()`:
  - `telltale/qnx/src/locd.c` (`attach_devices()`):
    ```c
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect, _RESMGR_IO_NFUNCS, &io);
    iofunc_attr_init(devices[i].attr, S_IFREG | devices[i].mode, NULL, NULL);
    ```
  - `telltale/qnx/src/obd_gw.c` (`main()`):
    ```c
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect, _RESMGR_IO_NFUNCS, &io);
    iofunc_attr_init(&obd_attr, S_IFREG | 0666, NULL, NULL);
    ```
  - `telltale/qnx/src/ble_sim.c` (`main()`):
    ```c
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect, _RESMGR_IO_NFUNCS, &io);
    iofunc_attr_init(&ble_attr, S_IFREG | 0444, NULL, NULL);
    ```
  - `telltale/qnx/src/detect.c` (`main()`):
    ```c
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect, _RESMGR_IO_NFUNCS, &io);
    iofunc_attr_init(paths[i].attr, S_IFREG | paths[i].mode, NULL, NULL);
    ```
- `iofunc_open()` / `iofunc_ocb_attach()`:
  - `telltale/qnx/src/locd.c` (`open_device()`):
    ```c
    status = iofunc_open(ctp, msg, attr, NULL, NULL);
    status = iofunc_ocb_attach(ctp, msg, (iofunc_ocb_t *)ocb, attr, NULL);
    ```
  - `telltale/qnx/src/obd_gw.c` (`open_obd()`):
    ```c
    status = iofunc_open(ctp, msg, attr, NULL, info);
    status = iofunc_ocb_attach(ctp, msg, (iofunc_ocb_t *)ocb, attr, NULL);
    ```
  - `telltale/qnx/src/ble_sim.c` (`open_ble()`):
    ```c
    status = iofunc_open(ctp, msg, attr, NULL, info);
    status = iofunc_ocb_attach(ctp, msg, (iofunc_ocb_t *)ocb, attr, NULL);
    ```
- `iofunc_open_default()`:
  - `telltale/qnx/src/detect.c` (`open_detect()`): `return iofunc_open_default(ctp, msg, handle, extra);`
- `iofunc_read_verify()` / `_IO_READ_GET_NBYTES()`:
  - `telltale/qnx/src/locd.c` (`read_device()`):
    ```c
    status = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    uint64_t requested = _IO_READ_GET_NBYTES(msg);
    ```
  - `telltale/qnx/src/obd_gw.c` (`read_obd()`):
    ```c
    status = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    uint64_t requested = _IO_READ_GET_NBYTES(msg);
    ```
  - `telltale/qnx/src/ble_sim.c` (`read_ble()`):
    ```c
    status = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    uint64_t requested = _IO_READ_GET_NBYTES(msg);
    ```
  - `telltale/qnx/src/detect.c` (`read_detect()`):
    ```c
    if ((status = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL)) != EOK)
    size_t want = _IO_READ_GET_NBYTES(msg);
    ```
- `iofunc_write_verify()` / `_IO_WRITE_GET_NBYTES()` / `_IO_SET_WRITE_NBYTES()`:
  - `telltale/qnx/src/locd.c` (`get_command()`): `_IO_WRITE_GET_NBYTES` and `resmgr_msgget`:
    ```c
    uint64_t want = _IO_WRITE_GET_NBYTES(msg);
    ssize_t n = resmgr_msgget(ctp, command, (size_t)want, sizeof msg->i);
    ```
  - `telltale/qnx/src/locd.c` (`write_confirm()`): `iofunc_write_verify`, `get_command` and `_IO_SET_WRITE_NBYTES`:
    ```c
    status = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    _IO_SET_WRITE_NBYTES(ctp, n);
    ```
  - `telltale/qnx/src/locd.c` (`write_control()`): `iofunc_write_verify`, `get_command` and `_IO_SET_WRITE_NBYTES`:
    ```c
    status = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    _IO_SET_WRITE_NBYTES(ctp, n);
    ```
  - `telltale/qnx/src/obd_gw.c` (`write_obd()`):
    ```c
    status = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    uint64_t want = _IO_WRITE_GET_NBYTES(msg);
    _IO_SET_WRITE_NBYTES(ctp, n);
    ```
  - `telltale/qnx/src/detect.c` (`write_detect()`):
    ```c
    if ((status = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL)) != EOK)
    size_t nbytes = _IO_WRITE_GET_NBYTES(msg);
    _IO_SET_WRITE_NBYTES(ctp, n);
    ```
- `iofunc_unblock_default()` / `iofunc_close_ocb_default()`:
  - `telltale/qnx/src/locd.c` (`unblock_device()`, `close_ocb_device()`):
    ```c
    int status = iofunc_unblock_default(ctp, msg, (iofunc_ocb_t *)ocb);
    return iofunc_close_ocb_default(ctp, reserved, (iofunc_ocb_t *)ocb);
    ```
- `_IO_MSG` / `_IOMGR_PRIVATE_BASE` (`io.msg`):
  - `telltale/qnx/include/sos_msg.h` (`<file-scope>`): `TT_SOS_MGRID = _IOMGR_PRIVATE_BASE + 0x54,`
  - `telltale/qnx/src/clients.c` (`report_sos_e2e()`): `.type = _IO_MSG,`
  - `telltale/qnx/src/locd.c` (`attach_devices()`): `io.msg = msg_device;`
  - `telltale/qnx/src/locd.c` (`msg_device()`): `if (msg->i.mgrid != TT_SOS_MGRID || msg->i.subtype != TT_SOS_SUB_E2E)`

---

## 2. Native Message Passing, Channels, Names & Pulses

- `ChannelCreate()`:
  - `telltale/qnx/src/ipc.c` (`tt_fixed_channel()`): `int chid = ChannelCreate(_NTO_CHF_FIXED_PRIORITY | _NTO_CHF_DISCONNECT | _NTO_CHF_UNBLOCK);`
  - `telltale/qnx/src/tt_super.c` (`main()`): `int sup_chid = ChannelCreate(0);`
- `ConnectAttach()`:
  - `telltale/qnx/src/tt_super.c` (`main()`): `int sup_coid = sup_chid == -1 ? -1 : ConnectAttach(0, 0, sup_chid, _NTO_SIDE_CHANNEL, 0);`
- `ConnectDetach()`:
  - `telltale/qnx/src/ipc.c` (`tt_disconnect()`): `if (pulse->code == _PULSE_CODE_DISCONNECT && ConnectDetach(pulse->scoid) == -1)`
- `name_attach()`:
  - `telltale/qnx/src/ipc.c` (`tt_fixed_channel()`): `return name_attach(dispatch, name, 0);`
  - `telltale/qnx/src/locd.c` (`run()`): `name_attach(dispatch, TT_GNSS_NAME, 0) == NULL) {`
  - `telltale/qnx/src/locd.c` (`run()`): `name_attach_t *crash = tt_fixed_channel(TT_PULSE_NAME);`
  - `telltale/qnx/src/crashd.c` (`main()`): `name_attach_t *channel = tt_fixed_channel(TT_CRASH_NAME);`
  - `telltale/qnx/src/tt_super.c` (`main()`): `name_attach_t *web = name_attach(NULL, TT_SUPER_NAME, 0);`
- `name_open()` / `name_close()`:
  - Only `clients.c:run_sos` and `ipc.c:tt_ipc_close` call `name_close` directly.
  - `telltale/qnx/src/ipc.c` (`tt_ipc_close()`): `if (name_close(coid) == -1)`
  - `telltale/qnx/src/clients.c` (`run_sos()`): `coid = name_open(TT_PULSE_NAME, 0);` and `(void)name_close(coid);`
  - `telltale/qnx/src/crashd.c` (`send_crash()`): `int coid = name_open(TT_PULSE_NAME, 0);`
  - `telltale/qnx/src/gnss_sim.c` (`main()`): `coid = name_open(TT_GNSS_NAME, 0);`
  - `telltale/qnx/src/tt_httpd.c` (`call_super_worker()`): `int coid = name_open(TT_SUPER_NAME, 0);`
  - `telltale/qnx/src/tt_super.c` (`handle_super_msg()`): `int coid = name_open(TT_CRASH_NAME, 0);`
  - `telltale/qnx/src/ttctl.c` (`request_crash()`, `reset_demo()`): `int coid = name_open(TT_CRASH_NAME, 0);` and `int coid = name_open(TT_SUPER_NAME, 0);`
  - `telltale/qnx/src/c5_probe.c` (`start_web_client()`): `int coid = name_open(TT_SUPER_NAME, 0);`
  - `telltale/qnx/src/m2_probe.c` (`probe_b5_ipc()`): `int coid = name_open(TT_SUPER_NAME, 0);`
- `message_attach()` / `message_connect()`:
  - `telltale/qnx/src/locd.c` (`run()`):
    ```c
    self_coid = message_connect(dispatch, MSG_FLAG_SIDE_CHANNEL);
    if (message_attach(dispatch, &options, TT_MSG_FIX, TT_MSG_FIX, receive_fix, NULL) == -1 ||
    ```
- `pulse_attach()`:
  - `telltale/qnx/src/locd.c` (`run()`):
    ```c
    sos_pulse_code = pulse_attach(dispatch, MSG_FLAG_ALLOC_PULSE, 0, on_sos_released_pulse, NULL);
    crash_note_code = pulse_attach(dispatch, MSG_FLAG_ALLOC_PULSE, 0, on_crash_note_pulse, NULL);
    int pending_code = pulse_attach(dispatch, MSG_FLAG_ALLOC_PULSE, 0, on_pending_timer, NULL);
    ```
- `MsgSend()`:
  - `telltale/qnx/src/ipc.c` (`tt_send_recv()`): `return MsgSend(coid, message, size, reply, reply_size) == -1 ? -1 : 0;`
  - `telltale/qnx/src/clients.c` (`report_sos_e2e()`): `MsgSend(fd, &msg, sizeof msg, NULL, 0) == -1) {`
  - `telltale/qnx/src/clients.c` (`run_sos()`): `long n = MsgSend(coid, &req, sizeof req, text, sizeof text - 1);`
- `MsgReceive()`:
  - `telltale/qnx/src/crashd.c` (`main()`): `rcvid_t rcvid = MsgReceive(channel->chid, &input, sizeof input, &info);`
  - `telltale/qnx/src/locd.c` (`crash_loop()`): `rcvid_t rcvid = MsgReceive(channel->chid, &input, sizeof input, &info);`
  - `telltale/qnx/src/tt_super.c` (`web_loop()`): `rcvid_t rcvid = MsgReceive(web->chid, &input, sizeof input, &info);`
- `MsgReceivePulse()`:
  - `telltale/qnx/src/tt_super.c` (`main()`): `if (MsgReceivePulse(sup_chid, &pulse, sizeof pulse, NULL) == -1) {`
- `MsgReply()` / `MsgError()`:
  - `telltale/qnx/src/ipc.c` (`tt_reply()`): `int result = status == EOK ? MsgReply(rcvid, EOK, NULL, 0) : MsgError(rcvid, status);`
  - `telltale/qnx/src/locd.c` (`read_reply()`): `if (MsgReply(ctp->rcvid, (long)n, data, n) == -1) {`
  - `telltale/qnx/src/locd.c` (`wake_sos_waiters()`): `if (MsgError(w->rcvid, EMSGSIZE) == -1 && errno != ESRCH)` and `} else if (MsgReply(w->rcvid, (long)tn, text, (size_t)tn) == -1) {`
  - `telltale/qnx/src/locd.c` (`unblock_device()`): `if (MsgError(matched, EINTR) == -1 && errno != ESRCH)`
  - `telltale/qnx/src/locd.c` (`close_ocb_device()`): `if (MsgError(rcvid, ECANCELED) == -1 && errno != ESRCH)`
  - `telltale/qnx/src/locd.c` (`sos_wait()`): `if (MsgReply(rcvid, (long)tn, text, (size_t)tn) == -1) {`
  - `telltale/qnx/src/locd.c` (`sos_unblock()`): `if (found && MsgError(rcvid, EINTR) == -1 && errno != ESRCH)`
  - `telltale/qnx/src/obd_gw.c` (`reply_bytes()`): `if (MsgReply(ctp->rcvid, (long)n, data, n) == -1) {`
  - `telltale/qnx/src/ble_sim.c` (`reply_bytes()`): `if (MsgReply(ctp->rcvid, (long)n, data, n) == -1) {`
  - `telltale/qnx/src/detect.c` (`read_detect()`): `if (MsgReply(ctp->rcvid, (long)nb, src + off, nb) == -1) {`
  - `telltale/qnx/src/tt_super.c` (`handle_super_msg()`): `if (MsgReply(rcvid, EOK, &rep, sizeof rep) == -1 && errno != ESRCH)`
- `MsgInfo()`:
  - `telltale/qnx/src/locd.c` (`unblock_device()`):
    ```c
    if (MsgInfo(matched, &info) != -1 && (info.flags & _NTO_MI_UNBLOCK_REQ) != 0) {
    if (MsgInfo(ctp->rcvid, &info) == -1 || (info.flags & _NTO_MI_UNBLOCK_REQ) == 0)
    ```
- `MsgSendPulse()` / `MsgSendPulsePtr()`:
  - `telltale/qnx/src/locd.c` (`wake_sos_waiters()`): `MsgSendPulse(self_coid, TT_LOC_PRIO, sos_pulse_code, (int)woken) == -1)`
  - `telltale/qnx/src/locd.c` (`release_sos()`): `MsgSendPulse(self_coid, TT_LOC_PRIO, crash_note_code, 0) == -1)`
  - `telltale/qnx/src/locd.c` (`sos_wait()`): `MsgSendPulse(self_coid, TT_LOC_PRIO, sos_pulse_code, 1) == -1)`
  - `telltale/qnx/src/crashd.c` (`send_crash()`): `int status = MsgSendPulsePtr(coid, TT_CRASH_PRIO, TT_PULSE_CRASH,`
- `MsgRegisterEvent()` / `SIGEV_PULSE_INIT()` / `SIGEV_MAKE_UPDATEABLE()`:
  - `telltale/qnx/src/tt_super.c` (`arm_death_pulses()`):
    ```c
    SIGEV_PULSE_INIT(&ev, coid, TT_SUP_PRIO, TT_PULSE_DEATH, 0);
    SIGEV_MAKE_UPDATEABLE(&ev);
    if (MsgRegisterEvent(&ev, SYSMGR_COID) == -1) {
    ```
  - `telltale/qnx/src/locd.c` (`run()`): `SIGEV_PULSE_INIT(&expiry, self_coid, TT_LOC_PRIO, pending_code, 0);`
- `TimerTimeout()`:
  - `telltale/qnx/src/ipc.c` (`tt_send_recv()`): `if (TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_SEND | _NTO_TIMEOUT_REPLY,`
  - `telltale/qnx/src/clients.c` (`report_sos_e2e()`): `if (TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_SEND | _NTO_TIMEOUT_REPLY,`
  - `telltale/qnx/src/tt_super.c` (`main()`): `if (TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_RECEIVE, NULL, &wait_ns, NULL) == -1) {`

---

## 3. Kernel-Verified Caller Identity & Least-Privilege Abilities

- `ConnectClientInfo()`:
  - `telltale/qnx/src/ipc.c` (`tt_client_uid()`): `if (ConnectClientInfo(scoid, &client, 0) == -1)`
  - `telltale/qnx/src/detect.c` (`client_uid()`): `if (ConnectClientInfo(ctp->info.scoid, &info, 0) == -1)`
- `ConnectClientInfoExt()` / `ClientInfoExtFree()`:
  - `telltale/qnx/src/ipc.c` (`tt_client_uid_ext()`):
    ```c
    if (ConnectClientInfoExt(scoid, &info, 0) == -1)
    if (ClientInfoExtFree(&info) == -1)
    ```
- `iofunc_client_info_ext()` / `iofunc_client_info_ext_free()`:
  - `obd_gw.c` and `ble_sim.c`: `client_uid_ext()` calls `iofunc_client_info_ext()`; `open_obd()` and `open_ble()` call `client_uid_ext()` and then `iofunc_client_info_ext_free()`.
  - `telltale/qnx/src/obd_gw.c` (`client_uid_ext()`, `open_obd()`):
    ```c
    int status = iofunc_client_info_ext(ctp, ioflag, &info, 0);
    int status = client_uid_ext(ctp, msg->connect.ioflag, &info, &uid);
    int free_status = iofunc_client_info_ext_free(&info);
    ```
  - `telltale/qnx/src/ble_sim.c` (`client_uid_ext()`, `open_ble()`):
    ```c
    int status = iofunc_client_info_ext(ctp, ioflag, &info, 0);
    int status = client_uid_ext(ctp, msg->connect.ioflag, &info, &uid);
    int free_status = iofunc_client_info_ext_free(&info);
    ```
- `procmgr_ability()`:
  - `telltale/qnx/src/tt_super.c` (`exec_child()`):
    ```c
    int status = procmgr_ability(0, grant | PROCMGR_AID_PATHSPACE,
                                 grant | PROCMGR_AID_CONNECTION, PROCMGR_AID_EOL);
    int status = procmgr_ability(0, grant | PROCMGR_AID_PATHSPACE, PROCMGR_AID_EOL);
    ```
  - `telltale/qnx/src/locd.c` (`run()`):
    ```c
    status = procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_AOP_DENY |
                             PROCMGR_AOP_LOCK | PROCMGR_AID_EOL);
    ```
  - `telltale/qnx/src/crashd.c` (`main()`):
    ```c
    int status = procmgr_ability(0, PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY |
                                 PROCMGR_AOP_LOCK | PROCMGR_AID_PATHSPACE,
                                 PROCMGR_AID_EOL);
    ```
  - `telltale/qnx/src/obd_gw.c` (`main()`):
    ```c
    int status = procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_AOP_DENY |
                                 PROCMGR_AOP_LOCK | PROCMGR_AID_EOL);
    ```
  - `telltale/qnx/src/ble_sim.c` (`main()`):
    ```c
    status = procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_AOP_DENY |
                             PROCMGR_AOP_LOCK | PROCMGR_AID_EOL);
    status = procmgr_ability(0, PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY |
                             PROCMGR_AOP_LOCK | PROCMGR_AID_PATHSPACE,
                             PROCMGR_AID_EOL);
    ```
  - `telltale/qnx/src/detect.c` (`main()`, verifier child and parent parser):
    ```c
    procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY |
                    PROCMGR_AOP_LOCK | PROCMGR_AID_EOL) != EOK)
    int status = procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY |
                                 PROCMGR_AOP_LOCK | PROCMGR_AID_EOL);
    ```
- `setgroups()` (non-POSIX Unix extension), `setgid()` and `setuid()` (POSIX):
  - `telltale/qnx/src/common.c` (`tt_set_identity()`): `if (setgroups(0, NULL) == -1 || setgid((gid_t)uid) == -1 || setuid(uid) == -1)`
  - `telltale/qnx/src/tt_button.c` (`main()`): `if (setuid(0) == 0) { /* must be irreversible */`

---

## 4. Process Supervision & Crash Recovery

- `procmgr_event_notify()`:
  - `telltale/qnx/src/tt_super.c` (`arm_death_pulses()`): `if (procmgr_event_notify(PROCMGR_EVENT_PROCESS_DEATH, &ev) == -1) {`
- `slogf()`:
  - `telltale/qnx/src/locd.c` (`slog_outcome()`): `slogf(_SLOG_INFO, 0, "[Telltale] Request #%" PRIu64 " (%s) confirmed by the in-car control (uid %d)",`
  - `telltale/qnx/src/locd.c` (`request_obd_unblock()`): `slogf(_SLOG_INFO, 0, "[Telltale] Unblock port device (uid %u)? Request #%" PRIu64 ". Confirm from the in-car control: ttctl confirm (expires in 15 s)",`
  - `telltale/qnx/src/locd.c` (`request_loosening()`): `slogf(_SLOG_INFO, 0, "[Telltale] Turn tracking back on (%s)? Request #%" PRIu64 ". Confirm from the in-car control: ttctl confirm (expires in 15 s)",`
- `fork()` / `execv()` / `waitpid()` (Plain POSIX):
  - `telltale/qnx/src/tt_super.c` (`spawn_child()`): `pid_t pid = fork();`
  - `telltale/qnx/src/tt_super.c` (`exec_child()`): `execv(path, args);`
  - `telltale/qnx/src/tt_super.c` (`reap_children()`): `pid_t pid = waitpid(-1, &status, WNOHANG);`
  - `telltale/qnx/src/detect.c` (`main()`): `pid_t child = fork();`
- `kill()` (Plain POSIX):
  - `telltale/qnx/src/tt_super.c` (`handle_super_msg()`): `kill(children[0].pid, SIGKILL)`
  - `telltale/qnx/src/tt_super.c` (`stop_children()`): `kill(children[i].pid, SIGTERM)`
- `fork()` / `pipe()` / `close()` (Plain POSIX):
  - `telltale/qnx/src/detect.c` (`main()`):
    ```c
    if (pipe(to_child) == -1 || pipe(to_parent) == -1) {
    pid_t child = fork();
    (void)close(to_child[1]);
    (void)close(to_parent[0]);
    ```

---

## 5. High-Resolution Timing, CPU Pinning & Kernel Timers

- `ClockCycles()` / `SYSPAGE_ENTRY(qtime)->cycles_per_sec`:
  - `telltale/qnx/src/crashd.c` (`send_crash()`): `struct tt_crash_ack ack = {.type = TT_MSG_CRASH_ACK, .cycles = ClockCycles()};`
  - `telltale/qnx/src/locd.c` (`run()`): `cycles_per_sec = SYSPAGE_ENTRY(qtime)->cycles_per_sec;`
  - `telltale/qnx/src/locd.c` (`release_sos()`): `uint64_t end = ClockCycles();`
  - `telltale/qnx/src/clients.c` (`run_sos()`): `uint64_t cycles_per_sec = SYSPAGE_ENTRY(qtime)->cycles_per_sec;` and `uint64_t end_cycles = ClockCycles();`
- `ThreadCtl()` (`_NTO_TCTL_RUNMASK`):
  - `telltale/qnx/src/crashd.c` (`main()`): `if (ThreadCtl(_NTO_TCTL_RUNMASK, (void *)(uintptr_t)0x01) == -1) {`
  - `telltale/qnx/src/locd.c` (`crash_loop()`): `if (ThreadCtl(_NTO_TCTL_RUNMASK, (void *)(uintptr_t)0x01) == -1) {`
- `timer_create()` / `timer_settime()` (Plain POSIX + QNX `SIGEV_PULSE_INIT`):
  - `telltale/qnx/src/locd.c` (`run()`): `if (timer_create(CLOCK_MONOTONIC, &expiry, &pending_timer) == -1) {`
  - `telltale/qnx/src/locd.c` (`arm_pending_timer()`): `if (timer_settime(pending_timer, 0, &spec, NULL) == -1)`
- `clock_gettime()` (Plain POSIX):
  - `telltale/qnx/src/common.c` (`tt_ms()`): `if (clock_gettime(clock, &ts) == -1)`
  - `telltale/qnx/src/tt_button.c` (`ms_since()`, `wait_answer_tty()`, `wait_answer()`): `if (clock_gettime(CLOCK_MONOTONIC, &now) == -1)` / `if (clock_gettime(CLOCK_MONOTONIC, &start) == -1)`
  - `telltale/qnx/src/ai_probe.c` (`main()`): `if (clock_gettime(CLOCK_REALTIME, &ts) == -1) {`

---

## 6. Real-Time Scheduling & Priority-Inheritance Synchronization

- Priority definitions (`telltale/qnx/include/telltale.h`):
  ```c
  enum {
      TT_SUP_PRIO = 30, TT_LOC_PRIO = 25, TT_OBD_PRIO = 22, TT_GNSS_PRIO = 20,
      TT_SOS_PRIO = 35, TT_CRASH_PRIO = 40, TT_OTHER_PRIO = 10
  };
  ```
- `sched_setscheduler()` (`SCHED_FIFO`, `SCHED_OTHER`):
  - `telltale/qnx/src/tt_super.c` (`set_priority()`): `return sched_setscheduler(0, priority > 0 ? SCHED_FIFO : SCHED_OTHER, &params);`
- `pthread_attr_setinheritsched()` / `pthread_attr_setschedpolicy()` / `pthread_attr_setschedparam()`:
  - `telltale/qnx/src/locd.c` (`start_pulse_thread()`):
    ```c
    status = pthread_attr_setinheritsched(&attr, PTHREAD_EXPLICIT_SCHED);
    status = pthread_attr_setschedpolicy(&attr, SCHED_FIFO);
    status = pthread_attr_setschedparam(&attr, &priority);
    ```
  - `telltale/qnx/src/tt_super.c` (`start_web_thread()`):
    ```c
    status = pthread_attr_setinheritsched(&attr, PTHREAD_EXPLICIT_SCHED);
    status = pthread_attr_setschedpolicy(&attr, SCHED_OTHER);
    status = pthread_attr_setschedparam(&attr, &low);
    ```
- `pthread_getschedparam()`:
  - `telltale/qnx/src/locd.c` (`run()`): `status = pthread_getschedparam(pthread_self(), &policy, &priority);`
  - `telltale/qnx/src/obd_gw.c` (`main()`): `status = pthread_getschedparam(pthread_self(), &policy, &priority);`
- `pthread_mutexattr_setprotocol()` (`PTHREAD_PRIO_INHERIT`):
  - `telltale/qnx/src/locd.c` (`init_pi_mutex()`): `status = pthread_mutexattr_setprotocol(&mattr, PTHREAD_PRIO_INHERIT);`
  - `telltale/qnx/src/tt_super.c` (`main()`): `pthread_mutexattr_setprotocol(&mattr, PTHREAD_PRIO_INHERIT) != EOK ||`

---

## 7. Reconciliation Against Draft (`docs/drafts/README-qnx-api-table.md`)

Changes made after `grep`-verifying every row against `telltale/qnx/src/` and `telltale/qnx/include/`:

1. **Corrected hallucinated or generic function names**:
   - `tt_check_uid()` / `tt_check_uid_ext()` → `tt_client_uid()` / `tt_client_uid_ext()` in `telltale/qnx/src/ipc.c`.
   - `http_send_to_super()` → `call_super_worker()` in `telltale/qnx/src/tt_httpd.c`.
   - Generic `read_handler()` / `write_handler()` / `open_handler()` / `death_thread()` / `web_thread()` / `crash_thread()` / `pulse_thread()` / `sos_client()` → actual function names (`open_device`, `read_device`, `read_location`, `read_reply`, `write_control`, `write_confirm`, `open_obd`, `read_obd`, `write_obd`, `open_ble`, `read_ble`, `open_detect`, `read_detect`, `write_detect`, `web_loop`, `start_web_thread`, `crash_loop`, `start_pulse_thread`, `arm_death_pulses`, `run_sos`, `report_sos_e2e`).
2. **Removed nonexistent or misattributed calls**:
   - Removed `dispatch_create` attribution to `tt_httpd.c` (`tt_httpd.c` uses `poll()`/`socket()` plus `name_open()`/`tt_send_recv()`, not `dispatch_*`).
   - Removed bogus line reference `tt_super.c:1909` (and removed all line numbers from the table).
   - Removed `qnx_core/src/common.c` (`cockpit_sign`, `cockpit_verify`) and `qnx_core/src/rogue_ecu.c` — those are reference files outside `telltale/qnx/`, and HMAC-SHA256 in `telltale/qnx/src/ledger.c` is plain C, not a QNX API.
3. **Corrected technical inaccuracies**:
   - Fixed `_NTO_CHF_FIXED_PRIORITY` description: it **disables** message-driven priority inheritance (pinning the crash thread at FIFO-40), whereas `dispatch_create()` keeps priority inheritance enabled.
   - Fixed priority numbers to match `telltale/qnx/include/telltale.h`: `TT_CRASH_PRIO=40`, `TT_SOS_PRIO=35`, `TT_SUP_PRIO=30`, `TT_LOC_PRIO=25`, `TT_OBD_PRIO=22`, `TT_GNSS_PRIO=20`, `TT_OTHER_PRIO=10`.
   - Fixed device path macros (`TT_LOCATION`, `TT_CONTROL`, `TT_LEDGER`, `TT_CONFIRM`, `TT_OBD_DEV`, `TT_BLE_DEV`).
   - Clarified classification: the rows include selected POSIX calls, and `setgroups()` is a non-POSIX Unix extension.
4. **Added missed QNX APIs and files**:
   - Added `telltale/qnx/src/detect.c` (`/dev/detect`, `/dev/detect-insights`, `/dev/detect-verify`, `ConnectClientInfo`, `iofunc_open_default`, `resmgr_*`, `dispatch_*`, `MsgReply`, `_RESMGR_NOREPLY`, `procmgr_ability` in both forked verifier child and parent parser).
   - Added `/dev/location-ctl` (`TT_CONTROL`), `_IO_MSG` / `_IOMGR_PRIVATE_BASE` (`sos_msg.h`, `clients.c:report_sos_e2e`, `locd.c:attach_devices`, `locd.c:msg_device`), `TimerTimeout`, `ThreadCtl(_NTO_TCTL_RUNMASK)`, `ConnectDetach`, `MsgInfo`, `MsgRegisterEvent`, `SIGEV_MAKE_UPDATEABLE`, `SYSPAGE_ENTRY(qtime)->cycles_per_sec`, `pulse_attach`, `message_attach`, `message_connect`, `iofunc_unblock_default`, `iofunc_close_ocb_default`, `iofunc_client_info_ext`, `iofunc_client_info_ext_free`, `ClientInfoExtFree`, `resmgr_msgget`, and `c5_probe.c:start_web_client()` / `m2_probe.c:probe_b5_ipc()` / `tt_button.c` / `ai_probe.c` entries.
5. **Verified absence of unused APIs**:
   - Confirmed via `grep` that `slog2_register()`, `devctl()`, and `pthread_setschedparam()` do not appear anywhere in `telltale/qnx/src/` or `telltale/qnx/include/` (`slogf()` is used in `locd.c` and is included in the QNX API tables).

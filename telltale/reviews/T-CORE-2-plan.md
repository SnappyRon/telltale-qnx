# T-CORE-2 Independent Verification, Security & Compliance Plan

- **Task:** `T-CORE-2` — QNX core, milestone 2 (M1 review fixes F1–F5, `tt_httpd`, `obd_gw` + `obd_sim`, `ble_sim`)
- **Branch / Worktree:** `tt/core` (`../QNX-hackathon-worktrees/core`, rebased/merged from `main` @ `b55ca08`)
- **Reviewer:** `tt-core-rev-agy` (Independent Core Reviewer — ISO 26262 / MISRA-minded QNX 8.0 resource-manager, embedded HTTP/IPC security & competition-compliance audit)
- **Implementer under review:** `tt-core-impl-agy`
- **Behavioural HTTP/SSE Reference:** `telltale/ARCHITECTURE.md` §3–§6, Captain Rulings `R1`–`R6` in `telltale/tasks/T-CORE-2.md`, `telltale/web/mock/server.ts`, and `telltale/web/scripts/verify-criteria.ts`

---

## 1. Rules of Engagement & Pre-Flight Coordination

1. **Zero Target Interference Before Handoff:** Do **not** SSH to QEMU (`:2222`), connect to `:9090`, or inspect in-progress `telltale/qnx/` edits until the Captain announces `M2 handoff` and `herdr agent list` confirms exclusive QEMU ownership.
2. **Immutable Implementer Tree:** Never edit files under `telltale/qnx/` or `telltale/web/`. All reviewer C probes (`tt_m2_adv.c` — slowloris, raw HTTP smuggler, cross-UID IPC spoofer) are built in reviewer scratch and staged exclusively in `/tmp/tt_rev/` on QNX, then deleted after verification.
3. **Authoritative QNX 8.0 References (`docs/compliance/official-resources.md`):**
   - Full QNX SDP 8.0 Documentation (`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.nav/topic/bookset.html`) + QNX SDP 8.0 headers (`~/qnx800/target/qnx/usr/include/`).
   - QNX Sample Apps & Projects (`https://gitlab.com/qnx/sample-apps`, `https://gitlab.com/qnx/projects`) and Open-Source Ports (`https://oss.qnx.com/`, `https://github.com/qnx-ports` — MIT/BSD/Apache only, **zero GPL**).
   - Findings go to `telltale/reviews/T-CORE-2-r1.md` with `file:line`, QNX 8.0 doc citations, and the mandatory `REVIEW_CHECKLIST.md` §6 compliance table (**any `FAIL` forces `CHANGES REQUESTED`**).

---

## 2. QNX 8.0 API & Socket Pitfall Matrix for M2

| Subsystem / API & Official QNX 8.0 Doc | Specific Pitfalls to Audit in M2 Code | Failure Mode if Missed |
|---|---|---|
| **M1 Fixes: `iofunc_open` / `ThreadCtl`** <br>[`iofunc_open()`](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_open.html) <br>[`ThreadCtl()`](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/t/threadctl.html) | 1. **F1 `_IO_CONNECT_COMBINE` (`stat`):** Allowing `ioflag != 0` on combine opens would leak reads; only metadata (`(ioflag & (_IO_FLAG_RD \| _IO_FLAG_WR)) == 0`) may bypass `UNKNOWN` refusal, and `log_refusal` must require `subtype == _IO_CONNECT_OPEN`. <br>2. **F5.2 Runmask:** `_NTO_TCTL_RUNMASK` takes a `unsigned` bitmask (`0x1` = CPU 0); must check `ThreadCtl(...) != -1` in both `crashd` and `locd`'s `crash_loop` thread. | `stat` still fails in C7 demo video (`ls /dev/location*`), OR opening with `_IO_CONNECT_COMBINE` + `_IO_READ` bypasses UID gate; unchecked `ThreadCtl` error. |
| **Privileged IPC: `ConnectClientInfoExt`** <br>[`ConnectClientInfoExt()`](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/connectclientinfoext.html) <br>[`ClientInfoExtFree()`](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clientinfoextfree.html) | 1. **Heap leak:** `ConnectClientInfoExt(scoid, &ci, flags)` allocates `ci`; must call `ClientInfoExtFree(&ci)` on **every** path (including denied UIDs!). (`ConnectClientInfo(scoid, &info, 0)` stack form is also acceptable if documented.) <br>2. **Strict UID == 200 check:** `tt_super` control channel (`telltale_super`) and `obd_gw` control path must require `euid == 200` (or `0` for CLI tests if documented, **never** `210..280` or `300`), and log every unauthorized attempt! <br>3. **`PROCMGR_AID_CONNECTION` / `PATHSPACE`:** `tt_httpd` (`uid 200`) uses `name_open()` + `MsgSend()` (which works cross-UID on a public `name_attach` channel without `PROCMGR_AID_CONNECTION`, unlike `MsgSendPulse`!). Verify `tt_httpd` is **not** granted excessive abilities. | Memory leak DoS under unauthorized control spam; unprivileged process triggers `kill_guardian`, `obd_unblock`, or `reset_demo`. |
| **`tt_httpd` on QNX `io-sock` (`<sys/socket.h>`, `<sys/poll.h>`)** <br>[`poll()`](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/poll.html) <br>[`io-sock` Networking Guide](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.io-sock/topic/about.html) | 1. **`SIGPIPE` termination:** When an SSE browser tab or `curl` closes abruptly mid-write, `send()`/`write()` on QNX `io-sock` raises `SIGPIPE` and **kills `tt_httpd`** unless `SIGPIPE` is ignored (`SIG_IGN`), `SO_NOSIGPIPE` (`0x0800`), or `MSG_NOSIGNAL` (`0x20000`) is used! <br>2. **Blocking socket stalls:** A single-threaded `poll()` loop that calls blocking `recv()`/`send()` without `O_NONBLOCK`/`SOCK_NONBLOCK` or per-connection deadlines stalls all clients (and SSE streams) when 1 client trickles bytes (Slowloris) or stops reading its TCP window! <br>3. **`SOCK_CLOEXEC` & `SO_REUSEADDR`:** Without `SO_REUSEADDR`, restarting `tt_httpd` while SSE sockets are in `TIME_WAIT` fails `bind(:9090)` with `EADDRINUSE`! <br>4. **Signed/unsigned `Content-Length`:** `strtoul`/`atoi` overflow or negative `Content-Length` bypassing `body <= 4096`. | Abrupt browser refresh kills `tt_httpd`; `tt_httpd` restart fails `bind(:9090)` for 60 s; Slowloris freezes dashboard; heap/buffer overflow on malformed `Content-Length`. |
| **`obd_gw` (`/dev/obd`) & `ble_sim` (`/dev/ble`)** <br>[`resmgr_attach()`](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_attach.html) <br>[`procmgr_ability()`](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_ability.html) | 1. **Pathspace ability lifecycle:** `obd_gw` (starts root, `FIFO 22`) and `ble_sim` (`uid 280`, `OTHER`) attach `/dev/obd` and `/dev/ble`, then **must** drop and lock `PROCMGR_AID_PATHSPACE` (in `ADN_ROOT` if `euid==0`, `ADN_NONROOT` if `euid!=0`). <br>2. **Kernel UID identity & revocation on `/dev/obd`:** `obd_gw` must classify `scanner` (`270`) vs `dongle` (`271`) via kernel `euid` on open **and** I/O, so `obd_block` revokes even an already-open `dongle` FD while `scanner` (`270`) keeps working! | `ble_sim` (`uid 280`) retains `PATHSPACE` and can hijack `/dev/location`; or `dongle` holds `/dev/obd` open across `obd_block` and keeps reading `gps`. |

---

## 3. Acceptance Criteria Verification Plan (`B1`–`B8`)

All commands below execute **only after** the Captain's `M2 handoff` message.

### B1: M1 Review Fixes (`F1`–`F4` + `F5.2`) & Post-Fix Latency
- **On-target commands (`tools/qemu/ssh.sh`):**
  ```sh
  # F1: stat / ls -la /dev/location* as root & uid 200 -> 0 errors, 0 refusal events; real open by uid 300 -> EACCES + unknown-app event
  ev0=$(wc -l < /data/telltale/events.jsonl)
  ls -la /dev/location /dev/location-ctl /dev/location-ledger
  /data/telltale/ttctl as 200 ls -la /dev/location /dev/location-ctl /dev/location-ledger
  ev1=$(wc -l < /data/telltale/events.jsonl)
  echo "refusals_from_ls=$((ev1 - ev0))"
  /data/telltale/ttctl as 300 /data/telltale/tt_client nav --once || echo "uid300_open_rc=$?"

  # F2 & F5.2: Verify CPU runmask on crashd + locd tid 2, and measure 10 crash latencies with zero disk I/O inside critical section
  pidin -F "%a %b %N %W %p %R" | grep -E "PID|locd|crashd"
  ev_c=$(wc -l < /data/telltale/events.jsonl)
  for i in 1 2 3 4 5; do /data/telltale/ttctl as 200 /data/telltale/ttctl crash; done
  awk -v s="$ev_c" 'NR > s && /"type":"crash"/' /data/telltale/events.jsonl

  # F3: sharing -> discreet on already-open uid 220 handle -> seamless city downgrade, 0 "revoked" events
  /tmp/tt_rev/tt_m2_adv test_f3_discreet_downgrade

  # F4: Verify no child uid 210..280 holds a writable FD to /data/telltale/super.log
  for p in $(pidin -F "%a %n %W" | awk '$2 ~ /telltale/ && $3 >= 210 {print $1}' | sort -u); do
    pidin -p "$p" fd | grep "super.log" && echo "FAIL F4 leak pid=$p" || true
  done
  ```
- **PASS:** `ls -la /dev/location*` succeeds (`rc=0`) for root and `uid 200` with `refusals_from_ls=0`, while `uid 300` `open` still logs `"unknown-app"`; `locd:release_sos()` latches `sos_deadline` + `ClockCycles()` before `tt_store`, `crashd` and `locd` tid 2 share a pinned single-CPU runmask, and `latency_us` is measured & labelled emulated; `sharing -> discreet` returns `city` on a held FD with 0 `revoked` refusals; zero untrusted children (`210..280`) hold `super.log` open; `run_m2.sh` covers `F1`–`F4`.
- **FAIL:** Any regression on `F1`–`F4` or `F5.2`, or unlabelled timing.

---

### B2: All `ARCHITECTURE.md` §4 Endpoints, 8 SSE Event Types, & Rulings `R1`–`R6`
- **Commands (from Mac `curl` against `http://127.0.0.1:9090` and on-target `/system/bin/curl`):**
  ```bash
  # 1. GET /api/state, /api/ledger, /api/ledger/verify, /api/history?hours=168
  curl -fsS http://127.0.0.1:9090/api/state
  curl -fsS http://127.0.0.1:9090/api/ledger | head -c 600
  curl -fsS http://127.0.0.1:9090/api/ledger/verify
  curl -fsS "http://127.0.0.1:9090/api/history?hours=168" | head -c 600

  # 2. Live SSE listener capturing id:, event:, data: across all 10 POST /api/control actions
  curl -fsSN http://127.0.0.1:9090/api/events > /tmp/tt_sse_capture.txt &
  SSE_PID=$!
  for act in unfollow_discreet unfollow_on cloud_noncompliant_on crash kill_guardian obd_block obd_unblock tamper_demo unfollow_off reset_demo; do
    printf "=== %s ===\n" "$act"
    curl -fsS -X POST http://127.0.0.1:9090/api/control -H 'Content-Type: application/json' -d "{\"action\":\"$act\"}"
    echo
    sleep 0.6
  done
  kill $SSE_PID
  ```
- **Rulings & Contract Oracles (`PASS` requires all):**
  - **§4 Endpoints:** All 6 endpoints return valid UTF-8 JSON with `Content-Type: application/json` (or `text/event-stream` for `/api/events`) and exact §4 field names/types.
  - **All 8 SSE Event Types Observed:** `disclosure`, `refusal`, `mode`, `crash`, `guardian_restart`, `obd`, `ble`, `ledger_verify` formatted as `id: <n>\nevent: <type>\ndata: <json>\n\n`.
  - **R1 (`tamper_demo`):** `POST /api/control {"action":"tamper_demo"}` returns `{"ok":true,"verify":{"ok":false,"entries":N,"bad_entry":K}}`, emits SSE `event: ledger_verify` (`ok:false`), and `cmp` / `ttctl verify /data/telltale/ledger.log` on QNX proves `/data/telltale/ledger.log` is untouched (`ok:true`).
  - **R2 (`guardian_restart`):** `mode_restored` is `"sharing"|"discreet"|"unfollow"` string.
  - **R3 (`Last-Event-ID`):** Monotonic `id: <n>` matching line/sequence in `events.jsonl`; reconnecting with `-H "Last-Event-ID: <N>"` replays events `> N` in order, bounded to **at most 500** events even if `> 600` occurred; negative/huge/non-numeric `Last-Event-ID` headers handled safely without crash; **R5** `1 MB` rotation to `events.1.jsonl` verified by pushing `events.jsonl` over `1,048,576` bytes and confirming live SSE clients and `Last-Event-ID` continue seamlessly.
  - **R4 (`ble` array):** `/api/state.ble` includes both `known:true, status:"known"` driver items (`driver-phone`, `key-fob`) and `known:false, status:"monitoring"|"flagged"` (`unknown-1`).
  - **R6 (`/api/history?hours=168`):** Response includes `"synthetic":true` and deterministic `records` whose overnight parked `cloud` accesses satisfy `telltale/web/src/historyAnalysis.ts` (`overnightParkedCount >= 10`, `flagged === true`, synthetic Sydney coordinates only).

---

### B3: Live Dashboard Served by QNX `tt_httpd` (`0` Console Errors)
- **Host commands:**
  ```bash
  # Run the Web acceptance suite in headless Chromium directly against QNX http://127.0.0.1:9090
  cd telltale/web && TELLTALE_URL=http://127.0.0.1:9090 npm run verify
  ```
  *(Use the exact URL env var / CLI flag documented in `telltale/qnx/HANDOFF.md`; plus run an independent Playwright/Chromium check if `verify` needs manual/scripted control triggers against live QNX.)*
- **PASS:** Static bundle served from `/data/telltale/web/` on QNX `:9090` (`< 500 KB` gzipped), all 8 SSE event types update the live DOM, `0` console errors, `0` uncaught page errors, `0` external/cross-origin requests, and all honest-scope footer phrases (`W6`) render cleanly.
- **FAIL:** Any console/page error, broken MIME type, missing static file, CORS/origin failure, or UI desync against QNX responses.

---

### B4: `tt_httpd` Security Attack Suite & `uid 200` Privilege Verification
- **Process & Privilege Audit on QNX:**
  ```sh
  pidin -F "%a %b %N %W %p" | grep -E "PID|tt_httpd"
  # Verify uid == 200, policy OTHER (10o), no root fds leaked in pidin -p <pid> fd
  ```
- **Automated Attack Matrix (executed via `/tmp/tt_rev/tt_m2_adv` & `curl --path-as-is`):**

| Attack # | Vector | Exact Probe | PASS Criterion | FAIL Criterion |
|---|---|---|---|---|
| **B4.1** | **Oversized Request** | 1. `GET /api/state` with `10 KB` headers (`> 8 KB` limit) and single `9 KB` header line. <br>2. `POST /api/control` with `8 KB` body (`> 4 KB` limit), `Content-Length: 99999999`, `Content-Length: -1`, `Content-Length: 18446744073709551615`, and `Transfer-Encoding: chunked`. | Returns `413` / `431` / `400` / `411` cleanly; `tt_httpd` PID unchanged, RSS stable. | `tt_httpd` crashes, hangs, truncates body into a valid command, or allocates unbounded RAM. |
| **B4.2** | **Path Traversal (Raw & Encoded)** | Using raw TCP sockets & `curl --path-as-is`: <br>- `GET /../events.jsonl` *(readable by uid 200 on disk!)* <br>- `GET /../../etc/hosts` and `GET /../key` <br>- `GET /%2e%2e/events.jsonl`, `GET /%2e%2e%2fevents.jsonl`, `GET /..%2fevents.jsonl`, `GET /%2e%2e%5cevents.jsonl` <br>- Double-encoded `GET /%252e%252e/events.jsonl` <br>- Absolute `GET //etc/hosts`, NUL-injected `GET /index.html%00.js` | Every probe returns `400`/`403`/`404` with **0 bytes** of `/data/telltale/events.jsonl`, `/etc/hosts`, or `/data/telltale/key` leaked! *(Testing `events.jsonl` & `/etc/hosts` proves HTTP path confinement independent of `0600` root DAC!)* | Any file outside `/data/telltale/web/` is disclosed, or symlink escape succeeds. |
| **B4.3** | **Bad HTTP Methods & Framing** | `PUT /index.html`, `DELETE /api/ledger`, `PATCH /api/control`, `TRACE /`, `OPTIONS *`, `POST /api/state`, `GET /api/control`, `"BOGUS\r\n\r\n"`, `"GET / HTTP/0.9\r\n\r\n"`. | `405` or `400` returned cleanly; zero state mutations. | Method accepted (`200`), crash, or socket leak. |
| **B4.4** | **Bad `action` & Command Injection** | `POST /api/control` with: `{"action":"invalid"}`, `{"action":"crash; touch /tmp/pwn"}`, `{"action":"$(id)"}`, `{"action":""}`, `{"action":42}`, `{}`, malformed JSON `{"action":`, and verify `grep -rnE "system\(|popen\(" telltale/qnx/src/` is empty. | `400` with `{"ok":false,"error":"..."}`; `/tmp/pwn` absent; zero `system()`/`popen()` in source. | `200 OK`, shell execution, crash, or unvalidated action dispatched. |
| **B4.5** | **Slowloris & Abrupt Disconnect (`SIGPIPE`)** | 1. Open **16 concurrent TCP sockets** to `:9090`: 8 idle after `connect()`, 8 sending `"POST /api/control HTTP/1.1\r\nContent-Length: 100\r\n\r\n{"` 1 byte every 2 s; concurrently run `curl -m 1 http://127.0.0.1:9090/api/state` 10 times, then verify slowloris sockets are reaped after timeout. <br>2. Connect 5 SSE clients, fire rapid `mode` changes while immediately `RST`/closing clients mid-write (`SIGPIPE` test). | `/api/state` responds in `< 500 ms` (`10/10` `200 OK`) during slowloris; stalled sockets closed within server timeout; `tt_httpd` survives `SIGPIPE`/`EPIPE` with same PID! | `GET /api/state` hangs/times out behind slowloris client, or `SIGPIPE` kills `tt_httpd`. |
| **B4.6** | **20 Concurrent SSE Clients & Cap** | Open **20 concurrent SSE connections** (`GET /api/events`) (plus test `cap + 4` connections if cap `<= 20` or `> 20`), trigger `POST /api/control {"action":"unfollow_discreet"}`, verify active SSE streams receive `event: mode` within `1 s`, and verify `GET /api/state` still works while at cap; close all 20 and verify FD count in `pidin -p <tt_httpd> fd` returns to baseline! | Up to cap (≥ 20 if cap ≥ 20, or documented cap enforced cleanly via `503`/eviction) stream live events without blocking `/api/state`, and **0 FDs leak** after disconnect. | Server deadlocks, exhausts FDs, drops `/api/state`, or leaks sockets after client close. |

---

### B5: Privileged Actions Restricted Strictly to Kernel-Verified `uid 200`
- **On-target adversarial probe (`/tmp/tt_rev/tt_m2_adv`):**
  1. Discover all IPC endpoints in `/dev/name/local/` (`telltale_super`, `telltale_crashd`, `telltale_obd`, etc.) and `/dev/*` (`-ctl`, `/dev/obd`).
  2. For each non-driver UID `u ∈ {210, 220, 230, 240, 250, 260, 270, 271, 280, 300}`, drop privileges to `u` (`setgroups(0,NULL); setgid(u); setuid(u);`) and attempt to invoke **every** privileged control message (`crash`, `kill_guardian`, `cloud_noncompliant_on`, `obd_block`, `obd_unblock`, `reset_demo`) directly over QNX IPC (`name_open` + `MsgSend` / `MsgSendPulse` / `write`), bypassing `tt_httpd` completely!
  3. Record `locd` PID, `obd` status, `mode`, and `events.jsonl` / `super.log` before and after.
- **PASS:**
  - `tt_super` / `obd_gw` / `crashd` check kernel-supplied `euid` (`ConnectClientInfoExt` + `ClientInfoExtFree`, or `ConnectClientInfo` / `iofunc_client_info_ext` + `free`);
  - **100%** of attempts from `u ≠ 200` (and `u ≠ 0` if root CLI is permitted; verify exact policy) fail with `EACCES`/`EPERM`, cause **0** state mutations, **0** heap leaks over 200 denied retries, and **log the refusal**!
  - `uid 200` (`tt_httpd`) succeeds on every privileged action.
- **FAIL:** Any non-`200` unprivileged UID triggers `kill_guardian`, `crash`, `obd_block/unblock`, `cloud_noncompliant_on`, or `reset_demo`; or refusals are silent (unlogged); or `ConnectClientInfoExt` leaks `struct _client_info`.

---

### B6: OBD (`/dev/obd`) & BLE (`/dev/ble`) End-to-End & Adversarial Flows
- **On-target & HTTP verification:**
  1. **Process table (`pidin`):** `obd_gw` at `FIFO 22` (`22f`, abilities dropped after attach), `obd_sim` at `OTHER` (`270` & `271`), `ble_sim` at `uid 280`, `OTHER` (`10o`, `PATHSPACE` dropped+locked after `/dev/ble` attach).
  2. **OBD lifecycle:**
     - `scanner` (`uid 270`) queries `vin`/`speed` on `/dev/obd` → `200`/data returned, `status: "known"`.
     - `dongle` (`uid 271`) queries `gps` on `/dev/obd` → initially **allowed, logged, and flagged** (`status: "flagged"`, `event: obd` emitted, `/api/state.obd` shows `uid: 271, status: "flagged"`).
     - Hold an open `/dev/obd` FD as `uid 271`, then `POST /api/control {"action":"obd_block"}` → verify **both** the already-open `uid 271` FD and new `open("/dev/obd")` attempts by `uid 271` are **refused (`EACCES`)**, `/api/state.obd` shows `"status":"blocked"`, `event: obd` (`"status":"blocked"`) fires, **and `scanner` (`uid 270`) still succeeds**!
     - `POST /api/control {"action":"obd_unblock"}` → `uid 271` returns to `"flagged"`.
     - Spoof test: `uid 300` (and `uid 271`) passes `"device":"scanner"` in its `/dev/obd` request payload → `obd_gw` ignores client text and classifies strictly by kernel `euid`!
  3. **BLE lifecycle:**
     - Read `/dev/ble` and `/api/state.ble` across simulated trip transitions (`gnss_sim` ignition cycles / `reset_demo` → trips):
     - Known devices (`driver-phone`, `key-fob`) report `known: true, status: "known"` and never trigger `"flagged"` alerts.
     - `unknown-1` rotates its simulated BLE MAC address across trips while keeping a stable payload signature, increments `trips_seen`, transitions `"monitoring" → "flagged"`, and emits `event: ble`.
     - Verify zero forbidden brand strings (`AirTag`, `Apple`, `Tile`, `SmartTag`); only `"Bluetooth tracker tag"` / generic labels.

---

### B7: Clean Build, Error-Checking, Third-Party License Audit & Zero GPL/Secrets/Binaries
- **Host commands:**
  ```bash
  tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx 2>&1' | tee /tmp/tt_m2_build.log
  grep -E "warning:|error:" /tmp/tt_m2_build.log || echo "0 compiler diagnostics"
  git status --short
  git ls-files telltale/ | while IFS= read -r f; do file "$f"; done | grep -E "ELF|executable|archive" && echo "FAIL binary" || echo "PASS no binaries"
  grep -rnI -E "GNU General Public License|GPL|LGPL|AGPL|QNXLicense" telltale/ THIRD_PARTY_NOTICES.md 2>/dev/null || echo "PASS no GPL/proprietary headers"
  ```
- **Static C audit (`telltale/qnx/src/*.c`):**
  - Confirm `-Wall -Wextra -Werror -std=gnu17` with `qcc -Vgcc_ntoaarch64le`.
  - Confirm `HANDOFF.md` documents the `oss.qnx.com` / `github.com/qnx-ports` HTTP library check (Part B), and if any MIT/BSD/Apache third-party C library is used, verify it is listed with license text in `THIRD_PARTY_NOTICES.md`.
  - Confirm every QNX, POSIX, pthread, and `io-sock` API call checks its return code and cleans up resources on error.

---

### B8: Real `M2_RESULTS.md` & Complete QNX 8.0 API Mapping in `HANDOFF.md`
- **Verification:**
  1. Re-run `tools/qemu/ssh.sh 'sh /data/telltale/run_m2.sh'` on QEMU and `npm run verify` on Mac against `:9090`; compare live outputs against `telltale/qnx/test/M2_RESULTS.md` to confirm genuine, unedited transcripts from the handed-off commit.
  2. Audit `telltale/qnx/HANDOFF.md` to verify every QNX 8.0 API across M1+M2 (`resmgr_attach`, `iofunc_*`, `ConnectClientInfo`/`ConnectClientInfoExt`, `ChannelCreate`, `message_attach`, `name_attach`/`name_open`, `MsgSend`/`MsgReceive`/`MsgReply`/`MsgError`, `MsgSendPulsePtr`, `TimerTimeout`, `ClockCycles`, `ThreadCtl`, `procmgr_ability`, `io-sock` sockets/`poll`) is mapped to `file:function` with a valid official `https://www.qnx.com/developers/docs/8.0/...` link (feeding `COMPLIANCE.md` row **C6**).

---

## 4. Mandatory Competition Compliance Section (`REVIEW_CHECKLIST.md` §6 & `COMPLIANCE.md`)

`telltale/reviews/T-CORE-2-r1.md` will report `PASS`, `FAIL`, or `N/A` with command evidence for every row below. **Any `FAIL` row forces verdict `CHANGES REQUESTED`:**

| Row | Requirement | M2 Verification Command / Check |
|---|---|---|
| **A1–A3, A5** | Operator eligibility & Devpost registration (§3) | `N/A` (Operator scope). |
| **A4** | Free non-commercial QNX Everywhere SDP only (§4) | Confirm zero commercial license/activation files in git. |
| **B1, C3** | Genuinely builds & runs on QNX 8.0 (`qcc`, QEMU `aarch64le`) (§4) | Clean `qcc -Vgcc_ntoaarch64le` build + live QEMU execution of `locd`, `tt_super`, `gnss_sim`, `crashd`, `tt_client`, `tt_httpd`, `obd_gw`, `obd_sim`, `ble_sim` + Mac browser against `:9090`. |
| **B2** | Automotive & Mobility SDV fit (§4) | Full SDV privacy cockpit + OBD/BLE Sweep + SOS guardian running live from QNX `:9090`. |
| **B3** | Installs/runs consistently; claims match real evidence (§4) | Clean `deploy.sh` (including `web/dist`) + `run_m2.sh` + Mac `npm run verify` pass repeatably; `M2_RESULTS.md` unedited; QEMU timings labelled `emulated, A/B only`; honest-scope check (`first ever`, `blocks all`, `impossible on Linux`, `decoy` absent). |
| **B4** | Created/updated Nov 2 – Dec 15, 2026 (§4) | `git log --format="%h %ai %s"` within window. |
| **B5, B7** | Third-party code/deps MIT/BSD/Apache & listed in `THIRD_PARTY_NOTICES.md`; synthetic data (§4) | Check `THIRD_PARTY_NOTICES.md` for any HTTP/C/npm deps; verify **0 GPL**; verify GNSS, OBD, and BLE data are 100% synthetic (`R6` `"synthetic":true`). |
| **B6, C2** | Original work, no `$QNXLicenseC$` copies, root MIT `LICENSE` (§4, §7) | Grep for `$QNXLicenseC$` / third-party copyright headers; verify root `LICENSE`. |
| **B8** | No malicious code (§7) | `cloud_noncompliant_on`, `obd_sim` dongle, `ble_sim` tag, `kill_guardian`, and `tamper_demo` operate strictly inside Telltale's simulated sandbox/copies. |
| **C4, C6** | Build/run instructions & `file:function → QNX API` mapping with official QNX 8.0 docs (§4) | Verify `telltale/qnx/HANDOFF.md` build/deploy/verify steps and complete QNX 8.0 API + doc URL table. |
| **C8** | Brand-free UI, HTTP JSON, SSE events, console logs & source (§4) | Case-insensitive grep across `telltale/` + live `/api/state`, `/api/events`, `/dev/ble`, `/dev/obd` responses for car brands (`Tesla`, `Ford`, `Toyota`, `BMW`, `Porsche`, `OnStar`, `FCA`, `Mercedes`) and tracker brands (`AirTag`, `Apple`, `Tile`, `SmartTag`, `AirGuard`); verify `"Bluetooth tracker tag"` wording. |
| **C9** | English language (§4) | All source, comments, JSON, logs, and docs in English. |
| **C11** | No PII, personal emails, SSH keys, or host paths (`/Users/...`) (§5) | Grep across `telltale/` for `/Users/`, `/home/`, emails, keys, and verify synthetic Sydney loop coordinates (`-33.86xx, 151.20xx`) in `/api/history` and `gnss_sim`. |
| **C1, C5, C7, C10, C12, C13** | Final repo visibility, Devpost form, YouTube video, deadline (§4) | `N/A` in M2 Core scope (confirm **F1** fix makes `ls -l /dev/location*` clean for **C7** video). |

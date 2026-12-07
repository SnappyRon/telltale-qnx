# Telltale: system architecture as built (D0 baseline)

- **Author:** `tt-deputy-architect-claude` (Deputy Captain & Principal Architect)
- **Date:** Dec 5, 2026, ~07:30 AEDT
- **Sources:** read directly from the code, not from plans:
  - `tt/httpd` @ `2b59fca` (contains `tt/core` @ `f5f18bf` + Parts C/D + T-CORE-3);
  - `tt/web` @ `4b81a11`;
  - `main` @ `88a06dc`;
  - reviews on `tt/review` @ `ccb9f37`.
- **Not verified by me:** anything that needs a QNX target. I used no emulator. On-target claims come from `M1_RESULTS.md`, `M2_DEVICES_RESULTS.md`, `CORE3_RESULTS.md` and the reviewers' own runs, and are marked as such.

**Status legend:**
- **BUILT**: the code exists on a branch, and a reviewer verified it on target.
- **BUILT (unmerged)**: verified, but not yet on `main`.
- **BROKEN**: the code exists and does not meet its contract.
- **PLANNED**: no code exists.

## 1. What actually exists, by branch

| Branch | Content | Status |
|---|---|---|
| `main` | M1 core (`locd`, `gnss_sim`, `crashd`, `tt_client`, `tt_super`, `ttctl`); web M1 + T-WEB-2/3 (mock-driven dashboard) | BUILT. The dashboard has **never** been served by QNX on `main` |
| `tt/core` `f5f18bf` | Part A fixes + Part B `tt_httpd` + the `tt_super` control channel | BUILT (unmerged). Part B is **not** formally handed off. The G0-04 request checks are **absent** (B-1 BLOCKER open) |
| `tt/httpd` `2b59fca` | `tt/core` merged + `obd_gw`/`obd_sim`/`ble_sim` + T-CORE-3 (signed mode/refusal receipts, proof line, reply-blocked SOS) | BUILT (unmerged). T-CORE-3 APPROVED. CD-r2 F6 MAJOR is open |
| `tt/web` `4b81a11` | `main`'s web code + a stricter Host/Origin allowlist in the mock | BUILT (mock only) |
| `telltale/ai/` | — | PLANNED (nothing on any branch) |
| UI redesign | Design canvas only (`docs/ops/DESIGN.md`) | PLANNED |

## 2. Runtime picture (as built on `tt/httpd`)

```mermaid
flowchart LR
  subgraph QNX["QNX 8.0 guest (QEMU aarch64le)"]
    direction LR
    SUP["tt_super<br/>root FIFO30<br/>fork/exec/waitpid<br/>chan telltale_super (FIXED 30)"]
    GNSS["gnss_sim<br/>uid250 FIFO20"]
    LOCD["locd<br/>root→abilities dropped<br/>dispatch FIFO25 (inherits)<br/>crash thread FIFO40"]
    CRASHD["crashd<br/>uid260 FIFO40<br/>chan telltale_crashd (FIXED)"]
    NAV["tt_client nav uid210 OTHER"]
    CLOUD["tt_client cloud uid220 OTHER"]
    INS["tt_client insurer uid230 OTHER"]
    SOS["tt_client sos uid240 FIFO35<br/>reply-blocked read"]
    OBDGW["obd_gw /dev/obd<br/>root→dropped FIFO22<br/>chan telltale_obd"]
    OBDSIM["obd_sim scanner uid270 / dongle uid271"]
    BLE["ble_sim /dev/ble<br/>uid280 OTHER<br/>(simulates AND detects)"]
    HTTPD["tt_httpd uid200 OTHER<br/>single-thread poll() loop :9090"]
    FILES[("/data/telltale<br/>state · key · ledger.log · ledger.count<br/>events.jsonl(+.1) · obd_blocked · runtime/*")]
  end
  BROWSER["Browser dashboard<br/>(static dist served by tt_httpd)"]
  AI["AI detective (Mac)<br/>PLANNED"]

  GNSS -- "MsgSend TT_MSG_FIX 1 Hz<br/>name telltale_gnss" --> LOCD
  CRASHD -- "pulse code 42 prio 40<br/>sival=ClockCycles" --> LOCD
  NAV & CLOUD & INS -- "open/read /dev/location" --> LOCD
  SOS -- "read parked: _RESMGR_NOREPLY<br/>MsgReply on release" --> LOCD
  SOS -- "_IO_MSG e2e report" --> LOCD
  OBDSIM -- "open/write pid/read /dev/obd" --> OBDGW
  HTTPD -- "read/write /dev/location-ctl<br/>read /dev/location-ledger" --> LOCD
  HTTPD -- "read /dev/obd (NDJSON)" --> OBDGW
  HTTPD -- "read /dev/ble (NDJSON)" --> BLE
  HTTPD -- "MsgSend tt_sup_req (7 s timeout)" --> SUP
  SUP -- "MsgSend TT_MSG_CRASH (6.5 s)" --> CRASHD
  SUP -- "MsgSend TT_MSG_OBD_CTL<br/>(error swallowed)" --> OBDGW
  SUP -. "fork/exec, SIGKILL, SIGTERM<br/>readiness pipe" .-> LOCD
  LOCD & SUP & OBDGW & BLE -- "O_APPEND JSON lines" --> FILES
  LOCD -- "append+fsync receipts" --> FILES
  HTTPD -- "pread tail every ≤100 ms" --> FILES
  HTTPD == "HTTP JSON + SSE" ==> BROWSER
  BROWSER -. "POST /api/control" .-> HTTPD
  AI -. "GET /api/* (planned)" .-> HTTPD
```

## 3. Component inventory and status

| Component | File(s) | QNX primitives actually used | Status | Notes |
|---|---|---|---|---|
| Location guardian | `src/locd.c` | `resmgr_attach` ×3 paths; `iofunc_*`; custom OCB; `ConnectClientInfo` on every open/read/write/msg; `message_attach`+`name_attach` (GNSS); `_NTO_CHF_FIXED_PRIORITY` crash channel at 40; `ClockCycles`; `_RESMGR_NOREPLY` parked SOS reads; `MsgReply` from the FIFO-40 thread; `iofunc_unblock_default` + custom unblock; `pulse_attach` side-channel; `procmgr_ability` deny+lock; PI mutexes | BUILT | The strongest, most QNX-native component. One dispatch thread; receipt `fsync` runs in the dispatch path (G0-08) |
| Ledger | `src/ledger.c` | none (POSIX file I/O + HMAC) | BUILT | Symmetric key on the device (G0-06). Coalesced refusals. `ledger.count` truncation check |
| Supervisor | `src/tt_super.c` | `name_attach` fixed channel, `ConnectClientInfoExt`, `TimerTimeout`, `procmgr_ability` grants | BUILT | fork/exec/waitpid + SIGCHLD-as-EINTR. **The same single thread** restarts children **and** runs web-triggered actions at FIFO 30 (ledger verify, tamper copy, a 6.5 s crash send) |
| Crash sensor | `src/crashd.c` | fixed channel, `MsgSendPulsePtr`, `ThreadCtl(RUNMASK)` | BUILT | |
| GNSS sim | `src/gnss_sim.c` | `name_open`, `MsgSend` + `TimerTimeout` | BUILT | 12-point loop; a "trip" is ~12 s; ignition flag present but unused downstream |
| Clients | `src/clients.c` | SOS: reply-blocked read, `_IO_MSG`, `ClockCycles`, `RUNMASK` | BUILT | nav/cloud/insurer poll at 1 Hz (correct for app simulators) |
| OBD gateway | `src/obd_gw.c`, `obd_sim.c` | resmgr, `iofunc_client_info_ext`, `name_attach` channel, `procmgr_ability` | BUILT | **Two** control paths (`write "block 271"` and `TT_MSG_OBD_CTL`), plus `tt_super` also writes `obd_blocked` |
| BLE sim | `src/ble_sim.c` | resmgr, `iofunc_client_info_ext` | BUILT | The simulator performs the detection (≥3 trips → flagged). Its trip counter is independent of GNSS trips |
| HTTP/SSE bridge | `src/tt_httpd.c` | `name_open`/`MsgSend` to `tt_super`; resmgr reads | **BROKEN** for the contract | F6: `/api/state.obd/.ble` are always empty. G0-04 checks missing. No `source`, no `proof`. Not in `deploy.sh` |
| Event bus | `src/events.c` + `events.jsonl` | none | BUILT | Multi-writer append file, polled by `tt_httpd`. Unsigned, with no producer identity |
| Dashboard | `telltale/web/src/*` | — | BUILT against the mock only | Never run against `tt_httpd` (no G2 evidence) |
| Mock | `telltale/web/mock/server.ts` | — | BUILT | Diverges from QNX behaviour in at least 7 ways (see `INTERFACES.md` §4) |
| AI detective | — | — | PLANNED | No interface defined for how its output reaches the dashboard |

## 4. Data flows

### 4.1 Location disclosure (the product's core path) — BUILT

```mermaid
sequenceDiagram
  participant G as gnss_sim (250, FIFO20)
  participant L as locd dispatch (inherits)
  participant C as cloud client (220, OTHER10)
  participant F as ledger.log / events.jsonl
  participant H as tt_httpd
  G->>L: MsgSend TT_MSG_FIX (uid checked = 250)
  L->>F: tt_store(runtime/last_fix) (every fix, G0-08)
  L-->>G: MsgReply EOK
  C->>L: read /dev/location (ConnectClientInfo → 220)
  alt mode=unfollow or generation stale
    L->>F: guardian|refused receipt (window open/flush) + refusal event
    L-->>C: EACCES
  else allowed
    L->>F: receipt append+fsync (if lease expired) then disclosure event
    L-->>C: MsgReply "exact|city ..."
  end
  H->>F: pread tail (≤100 ms later)
  H-->>H: SSE frame id: n (counter, not line number)
```

### 4.2 Crash → SOS (G0-02 path) — BUILT, measured (emulated)

```mermaid
sequenceDiagram
  participant B as Browser
  participant H as tt_httpd (OTHER10)
  participant S as tt_super (fixed 30)
  participant K as crashd (fixed 40)
  participant T as locd crash thread (fixed 40)
  participant O as sos client (FIFO35, parked rcvid)
  B->>H: POST /api/control {"action":"crash"}
  H->>S: MsgSend TT_SUP_CRASH (blocks H's whole loop)
  S->>K: MsgSend TT_MSG_CRASH (6.5 s timeout; S stops supervising meanwhile)
  K->>T: MsgSendPulsePtr(code 42, prio 40, sival=ClockCycles@crashd)
  T->>T: atomic_store(sos_deadline); ClockCycles → latency_us (~40 µs emulated)
  T->>O: MsgReply(parked rcvid, "exact lat,lon <cycles> <latency>")
  O->>O: ClockCycles → e2e_latency_us (~510 µs median, emulated)
  O->>T: (via dispatch) _IO_MSG e2e → second "crash" event
```

The `e2e` anchor is crashd's own `ClockCycles()` stamp (`crashd.c:17-19`, carried as the pulse value and used as `start` at `locd.c:854`). So T-CORE-3-r1 F3 ("stamp is at locd's pulse receipt") is **incorrect**. See D0-F14.

### 4.3 Control plane — PARTIALLY BUILT

| Action | Path | Privilege check | Status |
|---|---|---|---|
| `unfollow_on/discreet/off` | `tt_httpd` → `write /dev/location-ctl` → `locd.change_mode()` → signed `driver|mode` receipt | kernel uid 200 at `locd` | BUILT. No in-car confirmation on QNX; the browser's 2-second hold is the only gate |
| `crash`, `kill_guardian`, `cloud_noncompliant_on`, `tamper_demo` | `tt_httpd` → `telltale_super` channel | `ConnectClientInfoExt` uid 200 | BUILT |
| `obd_block/unblock` | `tt_httpd` → `tt_super` → writes `obd_blocked` **and** sends `telltale_obd` (error discarded, `tt_super.c:425`) | uid 200 at `tt_super`, root at `obd_gw` | BUILT, but errors are swallowed (CD-MAJOR remainder open) |
| `reset_demo` | `tt_super` writes `state="sharing"` directly, then SIGTERMs `locd` | uid 200 | **BROKEN invariant**: loosens with no signed receipt and no confirmation (D0-F03) |
| HTTP request gating (G0-04) | — | none in `tt_httpd` | **MISSING** (B-1 BLOCKER) |

### 4.4 Device state (OBD/BLE) → dashboard — BROKEN

`obd_gw`/`ble_sim` emit NDJSON (`obd_gw.c:209`, `ble_sim.c:301`). `tt_httpd` parses `key=value` (`tt_httpd.c:601`, `:622`). Every line fails `sscanf`, so the arrays are empty (CD-r2 F6, verified on target by the reviewer). The SSE `obd`/`ble` events do flow, because they come through `events.jsonl`, not `/dev/*`.

### 4.5 History / "AI discovery" — SYNTHETIC

- `/api/history` is generated inside `tt_httpd` (`tt_httpd.c:777-880`):
  - 21 daytime points;
  - **hard-coded 11+12+12+12 = 47 overnight "parked" checks** (`:823`);
  - up to 32 real recent cloud ledger rows.
- The "detection" is `overnightParked.length >= 10` in the browser (`web/src/historyAnalysis.ts:48`).
- Nothing in this path is grounded in QNX behaviour, except the 32 merged ledger rows.

### 4.6 AI detective — PLANNED (see D0-ASSESSMENT §B)

```mermaid
flowchart LR
  D["QNX detectors (C)<br/>PLANNED"] -->|"facts + receipt seqs"| H["tt_httpd /api/facts<br/>PLANNED, no contract"]
  H --> A["Mac AI service<br/>Claude API / rules fallback<br/>PLANNED"]
  A -->|"??? no defined return path"| UI["Dashboard"]
```

## 5. Component dependency map (build/run-time)

```mermaid
flowchart TB
  telltale_h["include/telltale.h<br/>(uids, prios, msg types, paths)"] --> all["every C program"]
  ipc["ipc.c"] --> locd & tt_super & crashd & gnss_sim & obd_gw & tt_httpd
  events["events.c"] --> locd & tt_super & obd_gw & ble_sim
  ledger["ledger.c + qnx_core/src/sha256.c (legacy tree!)"] --> locd & tt_super & ttctl
  locd -->|"/dev/location*"| tt_httpd & clients
  obd_gw -->|"/dev/obd"| tt_httpd & obd_sim
  ble_sim -->|"/dev/ble"| tt_httpd
  tt_super -->|"spawns all 12 children"| locd & gnss_sim & crashd & clients & tt_httpd & obd_gw & obd_sim & ble_sim
  tt_httpd -->|"/data/telltale/web"| dist["telltale/web/dist"]
  deploy["deploy.sh"] -.->|"omits tt_httpd, run_core3.sh"| tt_httpd
```

**Coupling hot spots:**
1. `tt_httpd` knows the text formats of three resource managers and re-derives policy (`cloud_prec` from the mode string, `tt_httpd.c:554`).
2. `tt_super` is both the restart authority and the privileged action broker.
3. `telltale.h` is one shared header with no message versioning. That is acceptable at this size.

## 6. Priority map (as configured)

| Prio | Thread | Why | Concern |
|---|---|---|---|
| 40 fixed | `locd` crash thread, `crashd` | crash release | ok |
| 35 | `sos` client | must preempt background work | ok |
| **30 fixed** | `tt_super` (one thread: supervision **and** web-triggered control) | restart | A network GET (`/api/ledger/verify`) makes FIFO 30 HMAC the whole ledger, preempting `locd` (25), `obd_gw` (22) and `gnss_sim` (20). See D0-F05 |
| 25 inherits | `locd` dispatch | runs at the sender's priority | receipt `fsync` inside the dispatch path |
| 22 | `obd_gw` | | |
| 20 | `gnss_sim` | | |
| 10 OTHER | apps, `tt_httpd`, `ble_sim`, `obd_sim` | untrusted / non-critical | ok |

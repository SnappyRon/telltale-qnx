# T-CORE-1 Independent Verification, Security & Compliance Plan

- **Task:** `T-CORE-1` (Milestone 1: guardian, sim, clients, crash pulse, supervisor)
- **Branch / Worktree:** `tt/core` (`../QNX-hackathon-worktrees/core`)
- **Reviewer:** `tt-core-rev-agy` (Independent Core Reviewer — ISO 26262 / MISRA-minded QNX 8.0 resource-manager, security & competition-compliance audit)
- **Implementer under review:** `tt-core-impl-agy` (Antigravity, Claude Opus 5.5), continuing from preserved Codex commit `109527f`

---

## 1. Scope, Authoritative Sources & Rules of Engagement

- **Immutable Implementer Tree:** Never edit `telltale/qnx/*`. Findings and the mandatory §6 compliance table go to `telltale/reviews/T-CORE-1-r1.md`.
- **Authoritative Technical Sources (`docs/compliance/official-resources.md`):**
  - **Source of truth for every QNX API:** Full QNX SDP 8.0 Documentation (`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.nav/topic/bookset.html`) + installed QNX SDP 8.0 headers (`~/qnx800/target/qnx/usr/include/`).
  - **Idiomatic reference:** QNX Sample Apps & Projects (`https://gitlab.com/qnx/sample-apps`, `https://gitlab.com/qnx/projects`) and QNX Everywhere QEMU docs (`https://www.qnx.com/developers/docs/qnxeverywhere/index.html`).
  - **Citation rule:** Every non-trivial QNX API finding, commit message, and `HANDOFF` entry must cite the exact official QNX 8.0 doc page relied upon.
- **Target Isolation & Cleanup:** All reviewer C probes (`tt_adv.c`, `runas`) and independent `openssl`/`gawk` verifiers are staged exclusively in `/tmp/tt_rev` (never inside `telltale/qnx/`) and removed from QEMU after verification.
- **Target Environment Facts (`~/qnx-targets/qemu-aarch64le/output/build/*.build`):**
  - QEMU runs `-machine virt -cpu cortex-a57 -smp 2 -accel tcg -m 1G`.
  - Target includes `/bin/ksh` (`/bin/sh`), `pidin`, `slay`, `on`, `toybox`, `/system/bin/gawk`, `/system/bin/openssl`, `secpol`, `slog2info`, `tracelogger` (no Python, `jq`, or GNU `sed -i`).

---

## 2. QNX 8.0 API Pitfall & Idiomatic Audit Matrix

| QNX 8.0 API & Official Doc Citation | Idiomatic Pattern & Pitfalls to Audit in `telltale/qnx/src/` | Failure Mode if Missed |
|---|---|---|
| **`resmgr_attach()`** <br>`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/r/resmgr_attach.html` <br>`<sys/dispatch.h>`, `<sys/resmgr.h>` | 1. **Fail-closed attach ordering:** Load `/data/telltale/key`, `/data/telltale/state`, and `/data/telltale/ledger.log` *before* `resmgr_attach`; once attached, `procnto` immediately queues client `open()` requests. <br>2. **Idiomatic `iofunc` setup (`gitlab.com/qnx/sample-apps`):** `iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &cf, _RESMGR_IO_NFUNCS, &iof)` + `iofunc_attr_init` before overriding handlers; do not confuse `resmgr_attr_t.flags` (`RESMGR_FLAG_ATTACH_LOCAL`) with `resmgr_attach` `flags` (`_RESMGR_FLAG_DIR`, `_RESMGR_FLAG_BEFORE`, `_RESMGR_FLAG_OPAQUE`). <br>3. **`stat()`/`ls` triggers `io_open`:** On QNX, `stat("/dev/location")` sends `_IO_CONNECT` (`ioflag == 0`) via `cf.open`. Counting/logging refusals when `(msg->connect.ioflag & (_IO_FLAG_RD \| _IO_FLAG_WR)) == 0` emits bogus `refusal` events during `ls -l /dev/location*` (filmed for C7!). <br>4. **Message read bounds:** Never read past `resmgr_attr_t.msg_max_size` in `ctp->msg` without checking `resmgr_msgread`/`resmgr_msgget` (`ssize_t`, `-1` on error). | Privacy leak across restart; ledger reset to `seq=0`; crash/truncation on large writes; bogus refusal events during console demo. |
| **`iofunc_client_info_ext()`** <br>`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/i/iofunc_client_info_ext.html` <br>`.../i/iofunc_client_info_ext_free.html` <br>`<sys/iofunc.h>` | 1. **Mandatory free:** Allocates `struct _client_info *` per call; must call `iofunc_client_info_ext_free(&ci)` on **every** return path (including `return EACCES`). <br>2. **`_IO_DUP` bypasses `io_open`:** Inherited/dup'd descriptors across `fork`/`spawn` invoke `iof.dup` (`iofunc_dup_default`), binding a child's `scoid` to the parent's OCB without calling `io_open`. Caching `cls` only at `io_open` without restricting `dup` or re-checking `ctp->info.scoid` enables cross-UID FD escalation. <br>3. **`O_REALIDS` in `ioflag`:** Passing untrusted `msg->connect.ioflag` into `iofunc_client_info_ext(ctp, ioflag, &ci, 0)` swaps `ruid`/`euid` when client passes `O_REALIDS`. <br>4. **Raw `MsgSend` (`gnss_sim`):** Custom `_IO_MSG` / IPC handlers must check `iofunc_client_info_ext` / `ConnectClientInfoExt(ctp->info.scoid, ...)` (`.../c/connectclientinfoext.html`) to enforce `euid == 250`. | Heap leak under `cloud --noncompliant` spam; cross-UID privilege escalation; spoofed GPS coordinates injected by `cloud` (220) or unknown UID (300). |
| **`name_attach()` / `name_open()`** <br>`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/n/name_attach.html` <br>`.../n/name_open.html` <br>`<sys/dispatch.h>` | 1. **Disconnect pulse handling (idiomatic QNX IPC):** `name_attach(NULL, "telltale_locd", 0)` enables `_NTO_CHF_DISCONNECT \| _NTO_CHF_COID_DISCONNECT \| _NTO_CHF_UNBLOCK`. Every client `name_close()` or exit delivers a kernel pulse (`rcvid == 0`) with `code == _PULSE_CODE_DISCONNECT` (`-33`). Server **must** call `ConnectDetach(pulse.scoid)` on `_PULSE_CODE_DISCONNECT` and **must** match `pulse.code == CRASH_CODE` before triggering SOS release! <br>2. **`_IO_CONNECT` on `attach->chid`:** In a raw `MsgReceive` loop on `attach->chid` ("on its own channel"), `name_open()` sends `_IO_CONNECT` (`rcvid > 0`) that must be vetted (`euid == 260 \|\| euid == 0`) and replied to (`MsgReply(rcvid, EOK, NULL, 0)`), or `name_open()` hangs/fails (`ENOSYS`). <br>3. **Thread safety:** Dedicated FIFO-40 pulse thread + FIFO-25 `resmgr` thread requires atomic/mutex synchronization on `sos_until_ms` / `sos_released` and ledger/event state. | Any unprivileged UID triggers fake SOS release by `name_open` + `close`; `scoid` table exhaustion; `name_open` hang; data race in `locd`. |
| **`MsgSendPulse()` / `_pulse`** <br>`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgsendpulse.html` <br>`.../p/_pulse.html` <br>`<sys/neutrino.h>`, `<sys/siginfo.h>` | 1. **Cross-UID permission (`EPERM`):** Per `msgsendpulse.html`, sender `euid` must match receiver `ruid/euid/suid` OR sender must have `PROCMGR_AID_CONNECTION`. Because `crashd` is UID `260` and `locd` starts as `root` (`0`), `MsgSendPulse` fails with `EPERM` unless `crashd` (and **only** `crashd`, never `cloud`/`sos`!) holds `PROCMGR_AID_CONNECTION` or UIDs match safely. <br>2. **Valid code range:** User pulse code must lie in `_PULSE_CODE_MINAVAIL` (`0`) .. `_PULSE_CODE_MAXAVAIL` (`127`). <br>3. **64-bit `sigval` payload vs 32-bit `sival_int`:** `MsgSendPulse` passes `long value` (64-bit LP64 on `aarch64le`), stored in `union sigval` (`sival_int` = 32-bit `int`; `sival_ulong`/`sival_ptr` = 64-bit). Reading `pulse.value.sival_int` truncates upper 32 bits of `ClockCycles()` (wraps **34.36 s** after boot at 62.5 MHz!). <br>4. **`MsgSendPulse` vs `MsgSendPulse_r`:** `-1` + `errno` vs `-errno`. | Crash pulse fails with `EPERM` (A4 fails); OR `PROCMGR_AID_CONNECTION` leaked to children lets `cloud`/`sos` forge crash pulses; OR `latency_us` corrupts 35 s after boot. |
| **`procmgr_ability()`** <br>`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/procmgr_ability.html` <br>`<sys/procmgr.h>` | 1. **Two independent domains (`PROCMGR_ADN_ROOT` vs `PROCMGR_ADN_NONROOT`):** Per `procmgr_ability.html`, QNX checks `ADN_ROOT` when `euid == 0` and `ADN_NONROOT` when `euid != 0`. If `locd` stays `euid == 0` ("drops abilities after attach") and only denies `ADN_NONROOT`, **zero** privileges are dropped! Must deny+lock unneeded abilities in `PROCMGR_ADN_ROOT` (and `NONROOT`). <br>2. **Inheritance (`PROCMGR_AOP_INHERIT_NO`):** Abilities allowed in `tt_super` without `INHERIT_NO` propagate across `spawn`. Never `PROCMGR_AOP_LOCK` an *allowed+inheritable* ability (docs warn children cannot drop it). <br>3. **Sentinel & 64-bit subranges:** Must end with `PROCMGR_AID_EOL`; `PROCMGR_AOP_SUBRANGE` consumes two `uint64_t` args (`ABLE_NO_SUBRANGE` abilities like `PATHSPACE`/`CONNECTION` return `EINVAL` if subranged). | No-op privilege drop; children inherit `PATHSPACE` or `CONNECTION`; unchecked `EINVAL`/`EPERM`. |
| **`spawn()` / `posix_spawn()`** <br>`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/p/posix_spawn.html` <br>`.../p/posix_spawnattr_setxflags.html` <br>`.../p/posix_spawnattr_setcred.html` <br>`.../s/spawn.html` <br>`<spawn.h>` | 1. **`POSIX_SPAWN_SETCRED` (`0x00080000`) requires `posix_spawnattr_setxflags(uint32_t)`:** `posix_spawnattr_setflags` takes a 16-bit `short`! Passing `POSIX_SPAWN_SETCRED` to `setflags` (or calling `setflags` after `setxflags`) truncates bit 19 to `0`, silently spawning **every child as `uid 0` (root)**! (`struct inheritance` in `spawn()` has no `uid`/`gid` fields.) <br>2. **Scheduler inheritance from `tt_super` (FIFO 30):** Spawning `OTHER` processes (`nav`, `cloud`, `insurer`) without `POSIX_SPAWN_SETSCHEDULER \| POSIX_SPAWN_SETSCHEDPARAM` causes them to inherit `SCHED_FIFO 30` — letting `cloud --noncompliant` starve `locd` (`FIFO 25`) and `gnss_sim` (`FIFO 20`)! <br>3. **Return convention:** `posix_spawn` returns positive `errno` directly (`!= 0`), never `-1`. <br>4. **FD inheritance:** Open FDs in `tt_super` without `O_CLOEXEC` (`key`, `state`, `events.jsonl`, `/dev/location-ctl`) leak into every child. | All clients secretly run as root; `cloud --noncompliant` starves `locd` at FIFO 30; root FDs leaked to untrusted UIDs; unchecked spawn failures. |
| **`ClockCycles()` & `ThreadCtl()`** <br>`https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clockcycles.html` <br>`.../t/threadctl.html` <br>`<sys/neutrino.h>`, `<sys/syspage.h>` | 1. **SMP counter skew & unsigned underflow (`-smp 2`):** Per `clockcycles.html`, comparing `ClockCycles()` across CPUs can skew unless `SYSPAGE_ENTRY(qtime)->flags & QTIME_FLAG_GLOBAL_CLOCKCYCLES` holds or threads pin via `ThreadCtl(_NTO_TCTL_RUNMASK, ...)` / `POSIX_SPAWN_EXPLICIT_CPU`; on QEMU TCG `-smp 2`, unguarded `uint64_t delta = t1 - t0` wraps to `~1.84e19` if `t1 < t0`! <br>2. **Overflow-safe cycle→µs conversion:** `(c * 1000000ULL) / cps` overflows 64 bits for large `c`; `delta / (cps / 1000000ULL)` loses precision (`62500000 / 1000000 == 62`) or faults (`SIGFPE`) if `cps < 1000000`. Use `(delta / cps) * 1000000ULL + (delta % cps) * 1000000ULL / cps`. | `latency_us` reported as `~2.95e17` µs (`UINT64` underflow), `0` µs, negative JSON value, or `SIGFPE` crash inside `locd` on crash pulse. |

---

## 3. Acceptance Criteria Verification Plan (A1–A8)

### Pre-Test Baseline: Process Table, UIDs, Priorities & Open FDs
```sh
tools/qemu/ssh.sh '
  pidin -F "%a %b %40N %p %h" | grep -E "PID|tt_super|locd|gnss_sim|nav|cloud|insurer|sos|crashd"
  for p in $(pidin -F "%a %N" | awk "/tt_super|locd|gnss_sim|clients|nav|cloud|insurer|sos|crashd/{print \$1}" | uniq); do
    echo "=== PID $p ==="
    pidin -p "$p" arguments
    pidin -p "$p" cred 2>/dev/null || pidin -p "$p" -F "%a %b %N %U %G"
    pidin -p "$p" fd
  done
'
```
- **PASS prerequisite:** `tt_super` = uid 0, `30f`; `locd` = `25f`; `gnss_sim` = uid 250, `20f`; `nav`/`cloud`/`insurer` = uids 210/220/230, policy `OTHER` (`o`, **never** inherited `30f`); `sos` = uid 240, `35f`; `crashd` (when active) = uid 260, `40f`.

### A1: Per-UID Precision Policy
> *nav exact, cloud exact/city/none by mode, insurer speed only, sos none until crash, unknown uid refused*

- **On-target commands:**
  ```sh
  tools/qemu/ssh.sh '
    R=/tmp/tt_rev/runas
    $R 200 sh -c "echo \"unfollow off\" > /dev/location-ctl"
    $R 200 sh -c "echo clear > /dev/location-ctl" 2>/dev/null || true
    sleep 1.2

    for m in "unfollow off" "unfollow discreet" "unfollow on"; do
      echo "--- CTL: $m ---"
      $R 200 sh -c "echo \"$m\" > /dev/location-ctl"
      for u in 210 220 230 240 300; do
        out=$($R $u sh -c "cat /dev/location" 2>&1); rc=$?
        echo "uid=$u rc=$rc out=[$out]"
      done
    done

    p1=$($R 210 sh -c "cat /dev/location"); sleep 2; p2=$($R 210 sh -c "cat /dev/location")
    echo "t0=[$p1] t2=[$p2]"
  '
  ```
- **PASS:** `210` (`nav`) gets 6-decimal Sydney fix in all modes & is never written to external ledger; `220` (`cloud`) gets 6-decimal (`sharing`), 1-decimal city (`discreet`), `EACCES` (`unfollow`); `230` (`insurer`) gets speed-only (`km/h`, no lat/lon) in all modes; `240` (`sos`) gets `EACCES` pre-crash; `300` gets `EACCES`; `t0 != t2` from `gnss_sim`.
- **FAIL:** Any coordinate leak, precision mismatch, `nav` logged to ledger, or static GPS.

### A2: Handle Revocation on Unfollow & Non-Compliant Cloud (0/50)
> *unfollow revokes an already-open cloud handle; non-compliant cloud gets 0/50*

- **On-target commands:**
  ```sh
  tools/qemu/ssh.sh '
    R=/tmp/tt_rev/runas
    $R 200 sh -c "echo \"unfollow off\" > /dev/location-ctl"
    $R 220 /tmp/tt_rev/tt_adv hold_revoke /dev/location 2 &
    HPID=$!; sleep 0.7
    $R 200 sh -c "echo \"unfollow on\" > /dev/location-ctl"
    wait $HPID; echo "hold_revoke exit=$?"

    $R 200 sh -c "echo \"unfollow off\" > /dev/location-ctl"
    $R 220 /tmp/tt_rev/tt_adv hold_toggle_check /dev/location &
    TPID=$!; sleep 0.5
    $R 200 sh -c "echo \"unfollow on\" > /dev/location-ctl"; sleep 0.2
    $R 200 sh -c "echo \"unfollow off\" > /dev/location-ctl"
    wait $TPID; echo "sticky_gen exit=$?"

    $R 200 sh -c "echo \"unfollow on\" > /dev/location-ctl"
    $R 220 /data/telltale/clients cloud --noncompliant 2>&1 | head -n 20 || true
    $R 220 /tmp/tt_rev/tt_adv spam_open_read /dev/location 50
    tail -n 10 /data/telltale/events.jsonl
  '
  ```
- **PASS:** Held FD read #1 succeeds; read #2 after `unfollow` fails (`EACCES`/`ESTALE`) and remains dead across ON→OFF toggle; `cloud --noncompliant` and independent 50x probe both get **0/50** disclosures (`50/50` refused); `refusal` events logged.
- **FAIL:** Held FD reads coordinates after revocation, or `>0/50` retries succeed.

### A3: Access Control on Mode Control & Ledger (Device Nodes + Raw Files)
> *only uid 200 or root can change mode or read the ledger*

- **On-target commands:**
  ```sh
  tools/qemu/ssh.sh '
    R=/tmp/tt_rev/runas
    $R 200 sh -c "echo \"unfollow on\" > /dev/location-ctl"
    for u in 210 220 230 240 250 260 300; do
      $R $u sh -c "echo \"unfollow off\" > /dev/location-ctl" 2>/dev/null && echo "FAIL ctl write uid=$u" || echo "PASS ctl write denied uid=$u"
      $R $u sh -c "cat /dev/location-ctl" >/dev/null 2>&1 && echo "FAIL ctl read uid=$u" || echo "PASS ctl read denied uid=$u"
      $R $u sh -c "cat /dev/location-ledger" >/dev/null 2>&1 && echo "FAIL ledger dev uid=$u" || echo "PASS ledger dev denied uid=$u"
      $R $u sh -c "cat /data/telltale/ledger.log" >/dev/null 2>&1 && echo "FAIL raw ledger.log readable uid=$u" || echo "PASS raw ledger.log denied uid=$u"
      $R $u sh -c "cat /data/telltale/key" >/dev/null 2>&1 && echo "FAIL raw key readable uid=$u" || echo "PASS raw key denied uid=$u"
      $R $u sh -c "echo sharing > /data/telltale/state" 2>/dev/null && echo "FAIL raw state writable uid=$u" || echo "PASS raw state write denied uid=$u"
    done
    $R 200 sh -c "cat /dev/location-ledger | wc -l"
    $R 200 sh -c "echo \"unfollow discreet\" > /dev/location-ctl" && echo "PASS uid 200 mode change"
    ls -la /data/telltale /dev/location*
  '
  ```
- **PASS:** All UIDs `∉ {0, 200}` denied on `/dev/location-ctl`, `/dev/location-ledger`, `/data/telltale/ledger.log`, `/data/telltale/key`, and `/data/telltale/state`; `uid 200` and `0` succeed.
- **FAIL:** Any unprivileged UID changes mode or reads ledger/key via device OR raw `/data/telltale/*` file permissions.

### A4: Crash Pulse Releases SOS & Logs Emulated `latency_us`
> *crash pulse releases SOS; the `crash` event includes `latency_us` (QEMU, labelled emulated)*

- **On-target commands:**
  ```sh
  tools/qemu/ssh.sh '
    R=/tmp/tt_rev/runas
    ls -la /dev/name/local/telltale_locd
    $R 200 sh -c "echo \"unfollow on\" > /dev/location-ctl"
    $R 200 sh -c "echo clear > /dev/location-ctl" 2>/dev/null || true
    $R 240 sh -c "cat /dev/location" 2>&1 || true
    n_before=$(wc -l < /data/telltale/events.jsonl)
    /data/telltale/crashd --trigger 2>&1 || $R 260 /data/telltale/crashd 2>&1
    $R 240 sh -c "cat /dev/location"
    $R 220 sh -c "cat /dev/location" 2>&1 || true
    tail -n +$((n_before + 1)) /data/telltale/events.jsonl
  '
  ```
- **PASS:** `/dev/name/local/telltale_locd` exists; `sos` (`240`) denied before pulse and receives `exact` 6-decimal fix immediately after pulse (logged to ledger); `cloud` (`220`) stays `EACCES`; `crash` event in `events.jsonl` includes positive `latency_us` (`0 < latency_us < 500000`) labelled emulated in outputs/docs.
- **FAIL:** `MsgSendPulse` fails (`EPERM`), crash bypasses pulse channel, `cloud` gets fix, or `latency_us` missing/bogus/unlabelled.

### A5: Supervisor Restart (`slay locd`), Fail-Closed State Restore & Post-Restart SOS
> *`slay locd` → `tt_super` restarts it; mode is restored before the first client is served; a `guardian_restart` event is logged; SOS works after the restart*

- **On-target commands:**
  ```sh
  tools/qemu/ssh.sh '
    R=/tmp/tt_rev/runas
    $R 200 sh -c "echo \"unfollow on\" > /dev/location-ctl"
    old_pid=$(pidin -F "%a %N" | awk "/locd/{print \$1}")
    ev_before=$(wc -l < /data/telltale/events.jsonl)
    $R 220 /tmp/tt_rev/tt_adv race_poll /dev/location 1500 > /tmp/tt_rev/race.out &
    RPID=$!; sleep 0.1
    slay -f -Q -s KILL locd
    wait $RPID; cat /tmp/tt_rev/race.out
    new_pid=$(pidin -F "%a %N" | awk "/locd/{print \$1}")
    echo "old_pid=$old_pid new_pid=$new_pid"
    tail -n +$((ev_before + 1)) /data/telltale/events.jsonl
    $R 200 sh -c "echo clear > /dev/location-ctl" 2>/dev/null || true
    /data/telltale/crashd --trigger 2>&1 || $R 260 /data/telltale/crashd 2>&1
    sleep 1.2
    $R 240 sh -c "cat /dev/location"
  '
  ```
- **PASS:** `new_pid != old_pid`; `0` cloud reads succeed during restart window; `guardian_restart` event logged with `pid`, `downtime_ms`, `mode_restored:"unfollow"`; `gnss_sim`, `crashd`, and `sos` recover stale handles and SOS works after restart.
- **FAIL:** Any cloud leak during attach window, missing `guardian_restart`, or post-restart SOS broken (`EBADF`).

### A6: Persistent Append-Only Ledger, Restart Continuity & 1-Byte Tamper Detection
> *ledger survives restart, verifies intact, and detects a one-byte edit*

- **On-target commands:**
  ```sh
  tools/qemu/ssh.sh '
    R=/tmp/tt_rev/runas
    n1=$(wc -l < /data/telltale/ledger.log)
    slay -f -Q -s KILL locd; sleep 0.5
    $R 200 sh -c "echo \"unfollow discreet\" > /dev/location-ctl"
    $R 220 sh -c "cat /dev/location" >/dev/null
    $R 230 sh -c "cat /dev/location" >/dev/null
    n2=$(wc -l < /data/telltale/ledger.log)
    echo "entries before=$n1 after=$n2"
    /tmp/tt_rev/verify_chain.awk /data/telltale/key /data/telltale/ledger.log
    sed "1s/|discreet|/|discreetX/; 1s/|city|/|citX|/; 1s/|exact|/|exacX|/; 1s/|speed|/|speeX|/" /data/telltale/ledger.log > /tmp/tt_rev/ledger_bad1.log
    cmp -s /data/telltale/ledger.log /tmp/tt_rev/ledger_bad1.log && echo "ERROR: no-op edit"
    gawk "{ if (NR==$n2) { orig=\$0; sub(/a/,\"b\",\$0); if (\$0==orig) sub(/0/,\"1\",\$0) } print }" /data/telltale/ledger.log > /tmp/tt_rev/ledger_bad_mac.log
  '
  ```
- **PASS:** `n2 >= n1 + 2` with monotonic `seq`; dynamic key in `/data/telltale/key`; independent `openssl` HMAC chain passes; 1-byte body & MAC edits caught by verifier and `locd` reload.
- **FAIL:** Sequence reset on restart, compiled-in key, or missed 1-byte edit.

### A7: Zero-Warning Build, Zero Committed Binaries/Secrets, Error-Checking & Doc Citations
> *builds with zero warnings; no secrets or binaries committed; every QNX call is error-checked*

- **Host commands:**
  ```bash
  tools/qnx-docker.sh 'make -C telltale/qnx clean && make -C telltale/qnx 2>&1' | tee /tmp/tt_rev_build.log
  grep -E "warning:|error:" /tmp/tt_rev_build.log || echo "0 compiler diagnostics"
  git ls-files telltale/ | xargs -I{} file "{}" | grep -E "ELF|executable|archive|data" && echo "FAIL: binary tracked" || echo "PASS: no tracked binaries"
  grep -rnE "telltale-demo-key|PRIVATE KEY|sk-|api_key" telltale/ && echo "FAIL: secret/key found" || echo "PASS: no hardcoded keys"
  git log -n 10 --format="=== %h %s ===%n%b" -- telltale/qnx/
  ```
- **PASS / FAIL:** Clean `qcc -Vgcc_ntoaarch64le -Wall -Wextra -Werror -std=gnu17` build, zero tracked binaries/secrets, every QNX/POSIX API error-checked, and QNX 8.0 doc citations present in commits/`HANDOFF.md`.

### A8: `run_m1.sh` Reproducibility vs `M1_RESULTS.md`
> *`run_m1.sh` output is pasted into `telltale/qnx/test/M1_RESULTS.md` (real output, not edited)*

- **Commands:**
  ```bash
  git log -n 5 --oneline -- telltale/qnx/test/M1_RESULTS.md telltale/qnx/src/
  tools/qemu/ssh.sh 'sh /data/telltale/run_m1.sh' | tee /tmp/tt_rev_m1_live.txt
  ```
- **PASS / FAIL:** `run_m1.sh` exits `0` on QEMU and `M1_RESULTS.md` matches live output from the current `65178e7` tree (differing only in PIDs, timestamps, MACs, and latencies).

---

## 4. Adversarial & Edge-Case Verification Suite (`ADV-01` – `ADV-08`)

| ID | Adversarial Vector | Exact On-Target Attack / Probe | PASS Oracle | FAIL Symptom |
|---|---|---|---|---|
| **ADV-01** | **UID Spoofing a Name / Sensor** | Run `clients nav`/`sos` as `uid 220` & `300`; forge `gnss_sim` `MsgSend` (`0,0`) as `uid 220` & `300`; attempt `events.jsonl` write as `uid 220` & `300`. | Kernel `euid` enforced everywhere; forged GPS `MsgSend` & `events.jsonl` spoofing rejected. | Role string trusted; fake GPS accepted; or untrusted UID writes `events.jsonl`. |
| **ADV-02** | **Fake Crash Pulse & `_PULSE_CODE_DISCONNECT`** | As `uid 220`, `240`, `300`: `name_open("telltale_locd", 0)`, try `MsgSendPulse`, then `name_close` (`_PULSE_CODE_DISCONNECT = -33`) × 500 cycles, then real `crashd` pulse. | `MsgSendPulse` denied (`EPERM`); disconnect pulse never unlocks SOS and calls `ConnectDetach(scoid)` (0 `scoid` leak). | `name_open`+`close` unlocks SOS, or 500 disconnects exhaust `scoid`s. |
| **ADV-03** | **FD Inheritance Across `fork`/`spawn` & `_IO_DUP`** | Audit `pidin -p <pid> fd` across children; test cross-UID inherited FD (`_IO_DUP`) on `ctl`/`location`; test `fork()` shared-OCB revocation on `unfollow`. | Zero leaked root FDs in children; cross-UID `_IO_DUP`/I/O blocked or safe; both parent & `fork()`ed child revoked. | Root FD leaked to child, or `fork()`ed FD bypasses revocation. |
| **ADV-04** | **Ledger Truncation, Deletion, Partial Line & `LED_MAX` Cap** | Test `0`-byte & tail truncation, line-`0` & middle deletion, partial trailing line (no `|mac`/`\n`), and **300+** disclosures read back via `/dev/location-ledger`. | Deletions & partial lines caught cleanly without `SIGSEGV`; 300+ entries persisted & read without `LED_MAX = 256` drop. | Silent drop after 256 entries, `SIGSEGV` on malformed line, or line-0 deletion missed. |
| **ADV-05** | **Restart Races & Corrupt `/data/telltale/state`** | 10x `slay -s KILL locd` under continuous `cloud` read storm in `unfollow`; write `"CORRUPT"` / `0`-byte `/data/telltale/state` and restart `locd`. | `0` cloud leaks across 10 kills; zero zombies; corrupt/empty `state` fails **closed** (denies `cloud`) while SOS still works. | Cloud wins attach race, or corrupt `state` falls open to `M_SHARING = 0`. |
| **ADV-06** | **Unbounded Read/Write, `snprintf` BSS Over-Read & `pread`** | Raw `_IO_READ` with `nbytes = 0xFFFFFFFFu`, `0`-byte & `1 MB` read, `lseek(-10)`, `pread(..., 0)`, 300-entry ledger BSS leak check, 64 KB `ctl` write, `ls -l /dev/location*` as `uid 300`. | Bounded memory/replies; zero `snprintf` BSS over-read/overflow; oversized `ctl` write rejected (`EINVAL`/`EMSGSIZE`); `stat` clean. | `SIGSEGV`/OOM, BSS leak of `key`/overwrite of `mode`, or truncated command smuggling. |
| **ADV-07** | **SMP Time-Maths Bug (`-smp 2`, 34.4 s Wrap, Cross-CPU)** | Check `pidin syspage=qtime`; ensure uptime `> 75 s` (past 62.5 MHz 32-bit wraps); pin `crashd` to CPU 0 (`on -C 0`) across 20 crash pulses. | All 20 `latency_us` values satisfy `1 <= latency_us <= 500000`, with zero `t1 < t0` `uint64_t` wraps or `sival_int` truncations. | `latency_us` wraps to `~1.84e19` or negative after 34.4 s or across CPUs. |
| **ADV-08** | **`procmgr_ability` Domain & `POSIX_SPAWN_SETCRED` Audit** | Audit `PROCMGR_ADN_ROOT` vs `NONROOT` in `locd`, `posix_spawnattr_setxflags` (`uint32_t`) in `tt_super`, and `SCHED_OTHER` under `cloud --noncompliant` load. | `ADN_ROOT` locked down; children run as exact non-root UIDs and `SCHED_OTHER` with zero starvation of `locd`/`gnss_sim`. | `ADN_NONROOT`-only no-op while `euid == 0`, or `cloud` inherits `FIFO 30`. |

---

## 5. Mandatory Competition Compliance Audit (`REVIEW_CHECKLIST.md` §6 & `COMPLIANCE.md`)

Every row below will be reported in `telltale/reviews/T-CORE-1-r1.md` as `PASS`, `FAIL`, or `N/A` with command evidence. **Any `FAIL` row forces overall verdict `CHANGES REQUESTED`.**

- **A1–A5:** Entrant eligibility & Devpost registration (`N/A` for Operator items; verify A4 no commercial QNX license files committed).
- **B1, C3:** Genuinely builds (`qcc -Vgcc_ntoaarch64le`) and runs on QNX 8.0 QEMU `aarch64le`; zero QNX SDP proprietary headers/binaries/images committed.
- **B2:** Automotive & Mobility SDV fit (`ARCHITECTURE.md`).
- **B3:** Installs/runs consistently; `M1_RESULTS.md` matches live output at `65178e7`; QEMU timings labelled emulated; honest-scope wording (`ARCHITECTURE.md` §6).
- **B4:** All commits in `Nov 2 – Dec 15, 2026`.
- **B5, B7:** Third-party code/data licensed (MIT/BSD/Apache only, no GPL per `official-resources.md`) & listed; synthetic route data only.
- **B6, C2:** Original C17 work, no copied `$QNXLicenseC$` sample headers, MIT `LICENSE` at root.
- **B8:** No malicious code; fault/non-compliant/tamper tests strictly scoped to Telltale's own paths/copies.
- **C4, C6:** Accurate QNX SDP 8.0 / QEMU / `qcc` instructions & QNX 8.0 doc citations (`official-resources.md`).
- **C8:** Brand-free console logs, events, comments, and `run_m1.sh` output (zero car brands or `AirTag`/`Apple`/`Tile`/`SmartTag`).
- **C9:** English throughout.
- **C11:** Synthetic public Sydney coordinates only; zero personal emails, SSH keys, or hardcoded `/Users/...` host paths in committed files.
- **C1, C5, C7, C10, C12, C13:** Final submission/video/post-deadline items (`N/A` in M1 Core scope).

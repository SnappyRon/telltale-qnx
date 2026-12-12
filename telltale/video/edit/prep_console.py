#!/usr/bin/env python3
"""Strip capture annotations ([2026-...Z] [+N s in beat-*.webm]) from console.txt
files and split log lines strictly by beat moment so future events never leak.

Usage: prep_console.py <capture_dir> <out_dir>
Writes:
  beat-1-pidin.txt   (Beat 1 0:00-0:06: pidin prompt + /data/telltale/* rows)
  beat-1-devs.txt    (Beat 1 0:06-0:10: ls -l /dev/location* ... + device nodes)
  beat-6b.txt        (Beat 6b: uid 200 refusal + Request #N slog2 prompt ONLY)
  beat-6c.txt        (Beat 6c: uid 205 ttctl confirm + confirmed slog2 line)
"""

import re
import sys
from pathlib import Path

WRAP_RE = re.compile(r"^\[20\d\d-\d\d-\d\dT[^\]]+\]\s*(?:\[\+[0-9.]+\s*s\s+in\s+[^\]]+\]\s*)?")


def strip_wrap(line: str) -> str:
    return WRAP_RE.sub("", line).rstrip()


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit("Usage: prep_console.py <capture_dir> <out_dir>")
    cap = Path(sys.argv[1])
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)

    # ---- Beat 1: prefer beat-1-sched.console.txt (uname + pidin prio + tt_client map) ----
    b1_sched = cap / "beat-1-sched.console.txt"
    b1 = cap / "beat-1.console.txt"

    ls_lines = []
    if b1.is_file():
        in_ls = False
        for raw in b1.read_text(encoding="utf-8", errors="ignore").splitlines():
            cleaned = strip_wrap(raw)
            if "ls -l /dev/location" in cleaned:
                in_ls = True
                ls_lines.append(cleaned)
                continue
            if in_ls:
                if cleaned.startswith("-") or cleaned.startswith("c"):
                    parts = cleaned.split()
                    if len(parts) >= 8:
                        ls_lines.append(f"{parts[0]} {parts[2]:>4} {parts[-1]}")
                    else:
                        ls_lines.append(cleaned)
                elif cleaned.startswith("exit="):
                    ls_lines.append(cleaned)

    if b1_sched.is_file():
        sched_raw = b1_sched.read_text(encoding="utf-8", errors="ignore").splitlines()
        uname_line = ""
        pidin_rows = []
        client_rows = []
        dispatch_line = ""
        for raw in sched_raw:
            c = strip_wrap(raw)
            if c.startswith("QNX "):
                # Compact timestamp so uname fits 1 line at 20 px
                parts = c.split()
                uname_line = f"{parts[0]} {parts[1]} {parts[2]} {parts[-2]} {parts[-1]}" if len(parts) >= 5 else c
            elif re.match(r"^\d+\s+\d+\s+(tt_super|locd|gnss_sim|crashd|tt_client|tt_httpd)\b", c):
                parts = c.split()
                pid, tid, name, prio, state = parts[0], parts[1], parts[2], parts[3], parts[4]
                # Keep one clean row per key thread (plus locd 40f and sos 35f REPLY)
                if name == "tt_super" and tid != "1":
                    continue
                if name == "tt_httpd" and tid != "1":
                    continue
                if name == "tt_client" and tid != "1":
                    continue
                if name == "tt_client" and prio == "10o" and any(r.startswith("17436695") or "tt_client   10o" in r for r in pidin_rows):
                    # Keep cloud (17436697) and skip duplicate nav/insurer 10o rows for vertical clarity
                    if pid != "17436697":
                        continue
                extra = f" {parts[5]}" if (state == "REPLY" and len(parts) >= 6) else ""
                pidin_rows.append(f"{pid} {tid} {name:<9} {prio:>3} {state}{extra}")
            elif "/data/telltale/tt_client " in c:
                client_rows.append(c.strip())
            elif "dispatch_base=" in c:
                dispatch_line = c.strip()

        panel_a = [
            "root@qnx-cockpit-c:/# uname -a",
            uname_line,
            "",
            "root@qnx-cockpit-c:/# pidin -F '%a %b %N %p %J'",
            "     pid t name      prio STATE",
            *pidin_rows,
            "",
            "root@qnx-cockpit-c:/# pidin arguments | grep tt_client",
            *client_rows,
        ]
        (out / "beat-1-pidin.txt").write_text("\n".join(panel_a) + "\n", encoding="utf-8")

        panel_b = [
            "root@qnx-cockpit-c:/# uname -a",
            uname_line,
            dispatch_line,
            "",
            *ls_lines,
        ]
        (out / "beat-1-devs.txt").write_text("\n".join([x for x in panel_b if x is not None]) + "\n", encoding="utf-8")
    elif b1.is_file():
        raw_lines = b1.read_text(encoding="utf-8", errors="ignore").splitlines()
        pidin_lines = []
        for raw in raw_lines:
            cleaned = strip_wrap(raw)
            if "ls -l /dev/location" in cleaned:
                break
            if "pidin arguments" in cleaned and "root@" in cleaned:
                pidin_lines.append(cleaned)
                pidin_lines.append("     pid Arguments")
            elif "/data/telltale/" in cleaned:
                pidin_lines.append(cleaned.strip())
        (out / "beat-1-pidin.txt").write_text("\n".join(pidin_lines) + "\n", encoding="utf-8")
        (out / "beat-1-devs.txt").write_text(
            "\n".join(pidin_lines[:7] + ["  ... (15 /data/telltale/* processes)", ""] + ls_lines) + "\n",
            encoding="utf-8",
        )

    # ---- Beat 6b & 6c: strictly separate pre-confirm vs post-confirm slog2 lines ----
    b6b = cap / "beat-6b.console.txt"
    b6c = cap / "beat-6c.console.txt"
    slog_req = None
    slog_conf = None
    b6b_out = []
    if b6b.is_file():
        for raw in b6b.read_text(encoding="utf-8", errors="ignore").splitlines():
            cleaned = strip_wrap(raw)
            if not cleaned or cleaned.startswith("# locd slog2"):
                continue
            if "[Telltale]" in cleaned:
                # Compact slog2 prefix (keep timestamp + message)
                m = re.search(r"(\d\d:\d\d:\d\d\.\d+).+(\[Telltale\].*)$", cleaned)
                msg = f"{m.group(1)} {m.group(2)}" if m else cleaned
                if "confirmed by" in cleaned.lower():
                    slog_conf = msg
                else:
                    slog_req = msg
            else:
                b6b_out.append(cleaned)
        if slog_req:
            b6b_out.extend(["", "# slog2info (locd)", slog_req])
        (out / "beat-6b.txt").write_text("\n".join(b6b_out) + "\n", encoding="utf-8")

    b6c_out = []
    if b6c.is_file():
        for raw in b6c.read_text(encoding="utf-8", errors="ignore").splitlines():
            cleaned = strip_wrap(raw)
            if cleaned:
                b6c_out.append(cleaned)
        if slog_conf:
            b6c_out.extend(["", "# slog2info (locd)", slog_conf])
        (out / "beat-6c.txt").write_text("\n".join(b6c_out) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

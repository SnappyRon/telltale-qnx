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

    # ---- Beat 1: split pidin (0:00-0:06) and ls -l (0:06-0:10) ----
    b1 = cap / "beat-1.console.txt"
    if b1.is_file():
        raw_lines = b1.read_text(encoding="utf-8", errors="ignore").splitlines()
        pidin_lines = []
        ls_lines = []
        in_ls = False
        for raw in raw_lines:
            cleaned = strip_wrap(raw)
            if "ls -l /dev/location" in cleaned:
                in_ls = True
                ls_lines.append(cleaned)
                continue
            if not in_ls:
                if "pidin arguments" in cleaned and "root@" in cleaned:
                    pidin_lines.append(cleaned)
                    pidin_lines.append("     pid Arguments")
                elif "/data/telltale/" in cleaned:
                    pidin_lines.append(cleaned.strip())
            else:
                if cleaned.startswith("-") or cleaned.startswith("c"):
                    # Keep compact permissions + path so it fits cleanly at 20 px
                    parts = cleaned.split()
                    if len(parts) >= 8:
                        ls_lines.append(f"{parts[0]} {parts[2]:>4} {parts[-1]}")
                    else:
                        ls_lines.append(cleaned)
                elif cleaned.startswith("exit="):
                    ls_lines.append(cleaned)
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

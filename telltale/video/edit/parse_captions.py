#!/usr/bin/env python3
"""Parse docs/video/VOICEOVER.md into timed <=2-line caption cues per beat.

Outputs JSON array of:
  {"beat": 1, "start": 0.0, "end": 4.2, "lines": ["Line 1", "Line 2"]}
"""

import json
import re
import sys
import textwrap
from pathlib import Path

# Beat time windows matching telltale/video/SHOTLIST.md (total 170 s = 2:50).
BEAT_WINDOWS = {
    1: (0.0, 20.0),
    2: (20.0, 40.0),
    3: (40.0, 65.0),
    4: (65.0, 90.0),
    5: (90.0, 110.0),
    6: (110.0, 124.0),
    7: (124.0, 144.0),
    8: (144.0, 162.0),
    9: (162.0, 170.0),
}

MAX_LINE_CHARS = 58
MAX_LINES = 2


def clean_markdown(text: str) -> str:
    text = re.sub(r"\*([^*]+)\*", r"\1", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    return re.sub(r"\s+", " ", text).strip()


def split_into_cues(paragraph: str) -> list[list[str]]:
    """Split narration text into chunks that each fit cleanly in <= 2 lines."""
    # Split on sentence boundaries first.
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", paragraph) if s.strip()]
    cues: list[list[str]] = []
    for sent in sentences:
        wrapped = textwrap.wrap(sent, width=MAX_LINE_CHARS, break_long_words=False)
        if len(wrapped) <= MAX_LINES:
            cues.append(wrapped)
        else:
            # Break long sentences cleanly into balanced 2-line chunks.
            for i in range(0, len(wrapped), MAX_LINES):
                chunk = wrapped[i : i + MAX_LINES]
                if chunk:
                    cues.append(chunk)
    return cues


def parse_voiceover(path: Path, scale: float = 1.0) -> list[dict]:
    raw = path.read_text(encoding="utf-8")
    beats: dict[int, list[str]] = {}
    current_beat: int | None = None

    for line in raw.splitlines():
        m = re.match(r"^###\s+Beat\s+(\d+)\b", line)
        if m:
            current_beat = int(m.group(1))
            beats.setdefault(current_beat, [])
            continue
        if current_beat is not None and line.startswith(">"):
            cleaned = clean_markdown(line.lstrip(">").strip())
            if cleaned:
                beats[current_beat].append(cleaned)

    result: list[dict] = []
    for beat_num in sorted(BEAT_WINDOWS):
        start_s, end_s = BEAT_WINDOWS[beat_num]
        start_s *= scale
        end_s *= scale
        # Leave a tiny margin inside the beat window (and stop Beat 9 captions before end card).
        if beat_num == 9:
            # Beat 9 has 4 s screen close + 4 s end card; keep caption over the 4 s close + 2 s.
            usable_end = start_s + (end_s - start_s) * 0.75
        else:
            usable_end = end_s - 0.25 * scale
        usable_start = start_s + 0.2 * scale
        if usable_end <= usable_start:
            usable_start, usable_end = start_s, end_s

        paragraphs = beats.get(beat_num, [])
        all_cues: list[list[str]] = []
        for p in paragraphs:
            all_cues.extend(split_into_cues(p))
        if not all_cues:
            continue

        weights = [max(len(" ".join(lines).split()), 2) for lines in all_cues]
        total_w = sum(weights)
        t = usable_start
        span = usable_end - usable_start
        for lines, w in zip(all_cues, weights):
            dur = span * (w / total_w)
            t_end = min(usable_end, t + dur)
            result.append(
                {
                    "beat": beat_num,
                    "start": round(t, 3),
                    "end": round(t_end, 3),
                    "lines": lines[:MAX_LINES],
                }
            )
            t = t_end

    return result


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: parse_captions.py <VOICEOVER.md> [scale]", file=sys.stderr)
        sys.exit(2)
    vo_path = Path(sys.argv[1])
    scale = float(sys.argv[2]) if len(sys.argv) >= 3 else 1.0
    cues = parse_voiceover(vo_path, scale=scale)
    print(json.dumps(cues, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

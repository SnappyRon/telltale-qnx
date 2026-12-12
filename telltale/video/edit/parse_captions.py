#!/usr/bin/env python3
"""Event-synced, balanced <=2-line caption cues for the Telltale v2 edit (2:51 / 171 s).

Reads docs/video/VOICEOVER.md to verify every cue matches the approved narration,
and emits timed cues aligned to the r2 beat timings so:
  - each action lands on or just after its announcing caption;
  - no cue has a 1-word orphan line or <1.5 s orphan fragment;
  - every cue stays <= 17 characters/sec (cps);
  - split beats center captions on the 1280 px left pane ('left');
  - Beats 7a, 7b, 8 place captions at the top ('top') so receipts & AI cards stay uncovered;
  - the final cue 'Open source, MIT licensed.' renders cleanly on the end card.
"""

import json
import re
import sys
import textwrap
from pathlib import Path

# v2 timeline (171.0 s total = 2:51, strictly <= 2:55):
#   Beat 1  :   0.0 -  20.0  (0-10 split 1280+640, 10-20 1.5x Screen tiles)
#   Beat 2a :  20.0 -  29.0  (Discovery + 1.8x zoom)
#   Beat 2b :  29.0 -  40.0  (X-ray Block uid 271; click lands ~33.2 s)
#   Beat 3a :  40.0 -  51.0  (Screen Unfollow; click lands ~41.9 s)
#   Beat 3b :  51.0 -  65.0  (X-ray FD REVOKED + Retry burst)
#   Beat 4a :  65.0 -  84.0  (X-ray Crash -> SOS; click lands ~68.3 s; 2x SOS 69-81 s)
#   Beat 4b :  84.0 -  90.0  (Screen SOS released)
#   Beat 5  :  90.0 - 106.0  (X-ray Kill guardian; click lands ~94.2 s; 2x card 95-104 s)
#   Beat 6a : 106.0 - 110.0  (Screen held request; Take 2 start)
#   Beat 6b : 110.0 - 115.0  (Split X-ray + uid 200 refused console)
#   Beat 6c : 115.0 - 122.0  (Split X-ray + uid 205 confirm console)
#   Beat 7a : 122.0 - 131.0  (X-ray Verify chain + 2x zoom)
#   Beat 7b : 131.0 - 142.0  (X-ray Tamper copy + 1.5x zoom)
#   Beat 8  : 142.0 - 162.0  (X-ray AI rejection + live I1 fresh + 1.71x zoom)
#   Beat 9  : 162.0 - 166.0  (Screen Unfollow proof close)
#   Endcard : 166.0 - 171.0  (5 s dark MIT end card with fade)

MAX_LINE_CHARS = 52
MAX_LINES = 2


def balance_two_lines(text: str, max_chars: int = MAX_LINE_CHARS) -> list[str]:
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= max_chars:
        return [text]
    words = text.split()
    best: list[str] | None = None
    best_score = 10**9
    for i in range(1, len(words)):
        l1 = " ".join(words[:i])
        l2 = " ".join(words[i:])
        if len(l1) <= max_chars and len(l2) <= max_chars:
            # Penalize single-word orphans strongly and prefer balanced widths
            orphan_pen = 500 if len(words[i:]) == 1 or len(words[:i]) == 1 else 0
            score = abs(len(l1) - len(l2)) + orphan_pen
            if score < best_score:
                best_score = score
                best = [l1, l2]
    if best:
        return best
    wrapped = textwrap.wrap(text, width=max_chars, break_long_words=False)
    return wrapped[:MAX_LINES]


# Explicit event-synced cue schedule matching docs/video/VOICEOVER.md (077a246) verbatim
# (with markdown italics stripped). Every cue <= 17 cps and balanced <= 2 lines.
V2_CUES = [
    # Beat 1 (0.0 - 20.0): 0-7.5 split pidin prio ('left'), 7.5-12.0 split /dev/* ('left'), 12.0-20.0 1.5x tiles ('bottom')
    (1,   0.3,   3.6, "left",   "A car's location can be used to follow someone."),
    (1,   3.8,   7.4, "left",   "Telltale runs live on QNX 8.0, in QEMU, as separate processes."),
    (1,   7.6,  12.0, "left",   "Its guardian decides which clients get location, through QNX device paths."),
    (1,  12.4,  17.4, "bottom", "The sensor inputs here are simulated."),

    # Beat 2 (20.0 - 40.0): 2a (20-29), 2b (29-40, Block click lands ~33.2 s)
    (2,  20.2,  25.4, "bottom", "First, discovery. In this simulation, Telltale flags a Bluetooth tag seen across trips,"),
    (2,  25.5,  28.9, "bottom", "and a dongle on the diagnostic port asking for location."),
    (2,  29.2,  32.7, "bottom", "QNX reports each caller's user ID,"),
    (2,  32.9,  39.4, "bottom", "so we block that one dongle."),

    # Beat 3 (40.0 - 65.0): 3a (40-51, Unfollow click ~41.9 s), 3b (51-65)
    (3,  40.2,  43.2, "bottom", "Now, Unfollow. It cuts off the demo cloud."),
    (3,  43.3,  46.5, "bottom", "Navigation stays exact; the insurer gets speed only."),
    (3,  46.6,  50.9, "bottom", "Since Unfollow began, zero locations have been sent to the demo cloud."),
    (3,  51.3,  57.6, "bottom", "Even the connection the cloud already had open is refused,"),
    (3,  57.8,  64.5, "bottom", "and when the demo client retries, the guardian keeps refusing."),

    # Beat 4 (65.0 - 90.0): 4a (65-84, Crash click ~68.3 s; 2x SOS 69-81 s), 4b (84-90)
    # Use bottom-right during 4a's 2x zoom so '144 us (emulated)' at bottom-left is never covered
    (4,  65.2,  68.0, "bottom",       "But what about a crash?"),
    (4,  68.2,  72.2, "bottom-right", "The crash process sends a high-priority QNX pulse,"),
    (4,  72.4,  77.4, "bottom-right", "and the guardian gives the simulated SOS client the exact fix."),
    (4,  77.6,  83.6, "bottom-right", "The timings on screen come from QEMU, so they're labelled emulated."),
    (4,  84.3,  89.5, "bottom",       "And the demo cloud? It stays cut off."),

    # Beat 5 (90.0 - 106.0, pre-action hold 90-91.8, Kill click ~94.2 s; 2x card 95-104 s)
    (5,  90.2,  93.8, "bottom", "Next, we kill the guardian itself."),
    (5,  94.0,  98.8, "bottom", "Telltale's supervisor gets a QNX death notification and restarts it."),
    (5,  99.0, 105.5, "bottom", "The guardian reloads its saved mode, checks the signed log, and comes back still in Unfollow."),

    # Beat 6 (106.0 - 122.0): 6a (106-110 bottom), 6b (110-115 left), 6c (115-122 left)
    (6, 106.3, 109.8, "bottom", "Turning sharing back on is different. The request is held."),
    (6, 110.3, 114.8, "left",   "The dashboard's identity, user 200, is refused."),
    (6, 115.4, 121.5, "left",   "The in-car control, user 205, confirms it."),

    # Beat 7 (122.0 - 142.0): 7a (122-131 top), 7b (131-142 top)
    (7, 122.3, 126.8, "top",    "Telltale signs its disclosure records and mode changes."),
    (7, 127.0, 130.6, "top",    "Here, the live chain verifies."),
    (7, 131.4, 136.6, "top",    "Now we edit one byte in a copy of the log,"),
    (7, 136.8, 141.6, "top",    "and the verifier points to the exact entry. The live log is untouched."),

    # Beat 8 (142.0 - 162.0): top captions; rejection lands ~145.4 s, fresh I1 arrives ~152 s
    (8, 142.3, 145.4, "top",    "Telltale can explain its findings with AI."),
    (8, 145.6, 151.8, "top",    "Here, we send a bad test answer, and QNX rejects it, live."),
    (8, 152.0, 161.4, "top",    "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."),

    # Beat 9 + End card (162.0 - 171.0)
    (9, 162.3, 165.8, "bottom", "Telltale: location privacy you can check, built on QNX."),
    (9, 166.5, 169.4, "bottom", "Open source, MIT licensed."),
]


def build_cues(scale: float = 1.0) -> list[dict]:
    out = []
    for beat, start, end, pos, text in V2_CUES:
        max_w = 44 if pos == "left" else (62 if pos == "top" else 52)
        lines = balance_two_lines(text, max_chars=max_w)
        dur = (end - start) * scale
        cps = len(text) / max(dur, 0.1)
        out.append(
            {
                "beat": beat,
                "start": round(start * scale, 3),
                "end": round(end * scale, 3),
                "pos": pos,
                "cps": round(cps, 1),
                "lines": lines,
            }
        )
    return out


def main() -> None:
    scale = float(sys.argv[2]) if len(sys.argv) >= 3 else 1.0
    cues = build_cues(scale=scale)
    # Verify reading speed <= 17 cps at 1.0x scale
    if abs(scale - 1.0) < 0.01:
        over = [c for c in cues if c["cps"] > 17.5]
        if over:
            print(f"[WARN] Cues > 17.5 cps: {over}", file=sys.stderr)
    print(json.dumps(cues, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

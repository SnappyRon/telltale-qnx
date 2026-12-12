#!/usr/bin/env python3
"""Event-synced, balanced <=2-line caption cues for the Telltale v3 edit (2:50.7 / 170.7 s).

Matches docs/video/VOICEOVER.md (9a61e7d, with Beat 0 cold open & shorter Beat 1) verbatim:
  - Beat 0  (0:00.0 - 0:10.0, 10 s): cold open illustration
  - Beat 1  (0:10.0 - 0:27.0, 17 s): 1a pidin prio (7s), 1b /dev/* (4s), 1c Z1 tiles (6s)
  - Beat 2a (0:27.0 - 0:35.0,  8 s): Z2 merged pull-out + push to discovery card
  - Beat 2b (0:35.0 - 0:46.0, 11 s): Z3 Block uid 271 (click lands ~0:39.2)
  - Beat 3a (0:46.0 - 0:57.0, 11 s): Unfollow Screen (click ~0:47.9)
  - Beat 3b (0:57.0 - 1:09.0, 12 s): Z4 A->B FD REVOKED + Retry burst
  - Beat 4a (1:09.0 - 1:25.0, 16 s): Z5 A->B->C crashd pulse -> SOS card + us timings
  - Beat 4b (1:25.0 - 1:31.0,  6 s): SOS Screen ("And the demo cloud? It stays cut off.")
  - Beat 5  (1:31.0 - 1:47.0, 16 s): Z6 A->B locd pid respawn -> 4-step card (kill ~1:35.2)
  - Beat 6a (1:47.0 - 1:51.0,  4 s): Screen held + 2.5 s lower-left Demo reset badge
  - Beat 6b (1:51.0 - 1:56.0,  5 s): Split X-ray + uid 200 refused console
  - Beat 6c (1:56.0 - 2:03.0,  7 s): Split X-ray + uid 205 confirm console
  - Beat 7a (2:03.0 - 2:12.0,  9 s): Z7 Verify chain (holds into Z8)
  - Beat 7b (2:12.0 - 2:23.0, 11 s): Z8 continuous pull-left along receipts strip -> 0.3s xfade
  - Beat 8  (2:22.7 - 2:42.7, 20 s): Z9 A->B rejection -> pipeline + fresh I1 (0 stale)
  - Beat 9  (2:42.7 - 2:46.7,  4 s): Screen Proof close (delogo cursor)
  - Endcard (2:46.7 - 2:50.7,  4 s): Dark MIT card (duplicate 'Open source, MIT licensed.' cue dropped)
"""

import json
import re
import sys
import textwrap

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
            orphan_pen = 500 if len(words[i:]) == 1 or len(words[:i]) == 1 else 0
            score = abs(len(l1) - len(l2)) + orphan_pen
            if score < best_score:
                best_score = score
                best = [l1, l2]
    if best:
        return best
    wrapped = textwrap.wrap(text, width=max_chars, break_long_words=False)
    return wrapped[:MAX_LINES]


# Format: (beat, start_s, end_s, pos, text)
# All cues <= 17.0 cps, <= 2 balanced lines; drives BOTH burned-in captions AND voice_align.py.
V3_CUES = [
    # Beat 0 (0.0 - 10.0): Cold open (VOICEOVER.md f73a750)
    (0,   0.4,   2.6, "bottom", "The tracker was the car."),
    (0,   2.7,   6.8, "bottom", "Reporters found abusive partners following victims through car apps."),
    (0,   7.0,   9.6, "bottom", "Telltale shows who gets your location."),

    # Beat 1 (10.0 - 27.0): 1a pidin prio (10-17 left), 1b /dev/* (17-21 left), 1c Z1 tiles (21-27 bottom)
    (1,  10.3,  16.2, "left",   "Telltale runs live on QNX 8.0, in QEMU, as separate processes."),
    (1,  16.4,  21.0, "left",   "Its guardian decides which clients get location, through QNX device paths."),
    (1,  21.6,  26.4, "bottom", "The sensor inputs here are simulated."),

    # Beat 2 (27.0 - 38.0, 11.0 s): 2a findings (27-32.5), 2b block uid 271 (32.5-38.0) - VOICEOVER.md 1e815f4
    (2,  27.1,  32.3, "bottom", "First, discovery. Telltale flags a simulated tag and a port dongle asking for location."),
    (2,  32.5,  37.6, "bottom", "QNX reports each caller's user ID, so we block that dongle."),

    # Beat 3 (38.0 - 61.0): 3a (38-49), 3b Z4 (49-61)
    (3,  38.2,  41.1, "bottom", "Now, Unfollow. It cuts off the demo cloud."),
    (3,  41.2,  44.4, "bottom", "Navigation stays exact; the insurer gets speed only."),
    (3,  44.5,  48.8, "bottom", "Since Unfollow began, zero locations have been sent to the demo cloud."),
    (3,  49.3,  54.6, "bottom", "Even the connection the cloud already had open is refused,"),
    (3,  54.8,  60.4, "bottom", "and when the demo client retries, the guardian keeps refusing."),

    # Beat 4 (61.0 - 83.0): 4a Z5 A->B fixed crop (61-77), 4b (77-83)
    (4,  61.3,  64.0, "bottom", "But what about a crash?"),
    (4,  64.2,  67.4, "bottom", "The crash process sends a high-priority QNX pulse,"),
    (4,  67.6,  71.3, "bottom", "and the guardian gives the simulated SOS client the exact fix."),
    (4,  71.4,  76.6, "bottom", "The timings on screen come from QEMU, so they're labelled emulated."),
    (4,  77.4,  82.6, "bottom", "And the demo cloud? It stays cut off."),

    # Beat 5 (83.0 - 99.0): Kill ~87.2, Z6 A->B
    (5,  83.3,  86.8, "bottom", "Next, we kill the guardian itself."),
    (5,  87.0,  91.6, "bottom", "Telltale's supervisor gets a QNX death notification and restarts it."),
    (5,  91.8,  98.4, "bottom", "The guardian reloads its saved mode, checks the signed log, and comes back still in Unfollow."),

    # Beat 6 (99.0 - 115.0): 6a (99-103 bottom), 6b (103-108 left), 6c (108-115 left, confirm gated +0.40 s)
    (6,  99.3, 102.8, "bottom", "Turning sharing back on is different. The request is held."),
    (6, 103.3, 107.8, "left",   "The dashboard's identity, user 200, is refused."),
    (6, 108.4, 114.4, "left",   "The in-car control, user 205, confirms it."),

    # Beat 7 (115.0 - 134.7): 7a Z7 (115-124 top), 7b Z8 + tamper side-by-side (124-134.7 top)
    (7, 115.3, 119.6, "top",    "Telltale signs its disclosure records and mode changes."),
    (7, 119.8, 123.6, "top",    "Here, the live chain verifies."),
    (7, 124.2, 128.8, "top",    "Now we edit one byte in a copy of the log,"),
    (7, 129.0, 134.2, "top",    "and the verifier points to the exact entry. The live log is untouched."),

    # Beat 8 (134.7 - 149.7, 15.0 s): 4 s red rejected -> straight cut -> 11 s steady I1 close-up (VOICEOVER.md 1e815f4)
    (8, 134.9, 138.6, "top",    "QNX rejects our bad test answer. A real Gemini answer passes."),
    (8, 138.7, 149.3, "top",    "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."),

    # Beat 9 (149.7 - 155.7, 6.0 s): duplicate 'Open source, MIT licensed.' cue dropped per review A6
    (9, 149.9, 155.2, "bottom", "Telltale: location privacy you can check, built on QNX."),
]


def build_cues(scale: float = 1.0) -> list[dict]:
    out = []
    for beat, start, end, pos, text in V3_CUES:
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
    if abs(scale - 1.0) < 0.01:
        over = [c for c in cues if c["cps"] > 17.5]
        if over:
            print(f"[WARN] Cues > 17.5 cps: {over}", file=sys.stderr)
    print(json.dumps(cues, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()

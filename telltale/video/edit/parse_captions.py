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

    # Beat 2 (27.0 - 46.0): 2a Z2 (27-35), 2b Z3 (35-46, Block click ~39.2)
    (2,  27.2,  31.4, "bottom", "First, discovery. Telltale flags a Bluetooth tag seen across trips,"),
    (2,  31.5,  34.9, "bottom", "and a dongle on the diagnostic port asking for location."),
    (2,  35.3,  38.8, "bottom", "QNX reports each caller's user ID,"),
    (2,  39.0,  45.2, "bottom", "so we block that one dongle."),

    # Beat 3 (46.0 - 69.0): 3a (46-57, Unfollow click ~47.9), 3b Z4 (57-69)
    (3,  46.2,  49.1, "bottom", "Now, Unfollow. It cuts off the demo cloud."),
    (3,  49.2,  52.4, "bottom", "Navigation stays exact; the insurer gets speed only."),
    (3,  52.5,  56.8, "bottom", "Since Unfollow began, zero locations have been sent to the demo cloud."),
    (3,  57.3,  62.6, "bottom", "Even the connection the cloud already had open is refused,"),
    (3,  62.8,  68.4, "bottom", "and when the demo client retries, the guardian keeps refusing."),

    # Beat 4 (69.0 - 91.0): 4a Z5 (69-85, Crash ~72.3, Z5 A 72-76, Z5 B 76-84), 4b (85-91)
    (4,  69.3,  72.0, "bottom", "But what about a crash?"),
    (4,  72.2,  75.4, "bottom", "The crash process sends a high-priority QNX pulse,"),
    (4,  75.6,  79.3, "bottom", "and the guardian gives the simulated SOS client the exact fix."),
    (4,  79.4,  84.6, "bottom", "The timings on screen come from QEMU, so they're labelled emulated."),
    (4,  85.4,  90.6, "bottom", "And the demo cloud? It stays cut off."),

    # Beat 5 (91.0 - 107.0): pre-hold 91-92.8, Kill ~95.2, Z6 A 95.2-99.8, Z6 B 99.8-105.6
    (5,  91.3,  94.8, "bottom", "Next, we kill the guardian itself."),
    (5,  95.0,  99.6, "bottom", "Telltale's supervisor gets a QNX death notification and restarts it."),
    (5,  99.8, 106.4, "bottom", "The guardian reloads its saved mode, checks the signed log, and comes back still in Unfollow."),

    # Beat 6 (107.0 - 123.0): 6a (107-111 bottom), 6b (111-116 left), 6c (116-123 left)
    (6, 107.3, 110.8, "bottom", "Turning sharing back on is different. The request is held."),
    (6, 111.3, 115.8, "left",   "The dashboard's identity, user 200, is refused."),
    (6, 116.4, 122.4, "left",   "The in-car control, user 205, confirms it."),

    # Beat 7 (123.0 - 142.7): 7a Z7 (123-132 top), 7b Z8 (132-142.7 top)
    (7, 123.3, 127.6, "top",    "Telltale signs its disclosure records and mode changes."),
    (7, 127.8, 131.6, "top",    "Here, the live chain verifies."),
    (7, 132.2, 136.8, "top",    "Now we edit one byte in a copy of the log,"),
    (7, 137.0, 142.2, "top",    "and the verifier points to the exact entry. The live log is untouched."),

    # Beat 8 (142.7 - 162.7): Z9 A (145.7-152.7) -> Z9 B (152.7-160.3), top captions
    (8, 143.0, 145.9, "top",    "Telltale can explain its findings with AI."),
    (8, 146.1, 152.4, "top",    "Here, we send a bad test answer, and QNX rejects it, live."),
    (8, 152.6, 162.0, "top",    "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."),

    # Beat 9 (162.7 - 166.7): duplicate 'Open source, MIT licensed.' cue dropped per review A6
    (9, 163.0, 166.4, "bottom", "Telltale: location privacy you can check, built on QNX."),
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

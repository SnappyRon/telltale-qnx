"""The recorded read. Positions in the MP3s are seconds from decoded sample zero."""
import hashlib
import json
import os
import re
from pathlib import Path

from build_v6 import DEST, FPS, OUT
from build_v62 import DOCS
from intro3d.survey import navigation

VO = Path.home() / 'Desktop/telltale-vo'
MANIFEST = VO / 'CLIP-MANIFEST.md'
FILES = re.findall(r'^\| (?:Opening|Beat \d) \| ([\w-]+\.mp3) \|', MANIFEST.read_text(), re.M)
assert FILES == ['01-opening.mp3','02-beat-1.mp3','03-beat-2-v2.mp3','04-beat-3-v2.mp3',
                 '05-beat-4-v2.mp3','06-beat-5-v2.mp3','07-beat-6.mp3','08-beat-7-v2.mp3',
                 '09-beat-8-v2.mp3','10-beat-9.mp3'], 'Unexpected recording manifest'
SCRIPT = DOCS / 'SCRIPT-FULL-LOCKED.md'
MASTER = os.getenv('TELLTALE_MASTER') == '1'
CHECK = OUT / ('v7/final' if MASTER else 'v74/check')
MOVIE = DEST / 'telltale-v7.4-CHECK.mp4'
# Place the complete files, including their short quiet heads and tails.
STARTS = (.28, 39.24, 56.40, 73.56, 89.56, 108.48, 122.56, 136.36, 149.00, 161.04)
LIVE, BODY, CARD, END = 39.24, 41.76, 166.92, 176.84


def frame(t):
    return round(t * FPS)


def source(i):
    return VO / FILES[i]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


# Manual phrase boundaries from the energy of the recorded takes, not a
# distribution by word count. A line break is a subtitle wrap, not a pause.
# Read all displayed words from the lock. Each string ends a cue.
PHRASES = [
    [
        (.04, 2.70, 'your way.'),
        (3.27, 4.88, 'sees it.'),
        (5.39, 7.46, 'Times reported'),
        (7.46, 9.40, 'car apps.'),
        (9.87, 11.96, 'its location.'),
        (12.42, 14.21, 'it live.'),
        (14.74, 16.82, 'cut it.'),
        (17.27, 21.00, 'on QNX,'),
        (21.36, 24.34, "driver's settings."),
        (24.82, 27.02, 'to Unfollow.'),
        (27.55, 30.18, "car's location."),
        (30.64, 32.17, 'following the car,'),
        (32.37, 34.54, 'on Thursday.'),
        (35.05, 38.59, 'exact location.'),
    ],
    [
        (.04, 1.05, 'the idea.'),
        (1.52, 3.42, 'real software.'),
        (4.00, 6.88, 'QNX 8.0,'),
        (7.09, 9.38, 'simulated sensors.'),
        (9.95, 13.59, 'Telltale first,'),
        (13.98, 16.86, 'is asking.'),
    ],
    [
        (.085, 3.35, 'tracking the car.'),
        (3.87, 6.07, 'showing up,'),
        (6.285, 9.02, 'for location.'),
        (9.615, 12.84, 'is asking,'),
        (12.97, 15.32, 'one device,'),
        (15.32, 16.845, 'keeps working.'),
    ],
    [
        (.055, 2.15, 'on Unfollow.'),
        (2.625, 5.21, "car's location."),
        (5.695, 7.975, 'exact location,'),
        (8.195, 10.25, 'speed only.'),
        (10.79, 13.01, 'zero locations,'),
        (13.26, 15.68, 'is refused.'),
    ],
    [
        (.075, 2.815, 'needs help?'),
        (3.325, 6.63, 'QNX signal,'),
        (6.94, 9.785, 'lower-priority apps.'),
        (10.315, 13.045, 'exact location,'),
        (13.375, 15.27, 'gets nothing.'),
        (15.76, 18.58, 'gets help.'),
    ],
    [
        (.045, 1.745, 'a failure:'),
        (2.175, 3.22, 'the guardian.'),
        (3.755, 6.185, 'supervisor,'),
        (6.295, 8.785, 'fifty milliseconds,'),
        (8.945, 10.02, 'in Unfollow.'),
        (10.51, 13.775, 'a failure.'),
    ],
    [
        (.08, 2.90, 'on purpose.'),
        (3.43, 6.79, 'is refused.'),
        (7.46, 9.21, 'the car,'),
        (9.41, 11.51, 'confirm it.'),
        (12.25, 13.47, 'the proof.'),
    ],
    [
        (.075, 2.695, 'it shares.'),
        (3.13, 5.36, 'that record,'),
        (5.68, 8.27, 'that changed.'),
        (8.725, 10.275, 'is untouched.'),
        (10.735, 12.33, 'be trusted.'),
    ],
    [
        (.07, 1.97, 'uses AI'),
        (1.99, 3.94, 'simple summary'),
        (4.00, 5.805, 'and when.'),
        (6.415, 9.32, 'signed record,'),
        (9.59, 11.715, 'is shown.'),
    ],
    [
        (.05, 3.52, 'tracking the car,'),
        (3.79, 5.47, 'the record.'),
        (5.88, 8.44, 'can check,'),
        (8.79, 10.13, 'on QNX.'),
        (10.55, 12.61, 'MIT licensed.'),
    ],
]

# A few breath groups need two lines in the live footage. The signed
# receipts in the illustrated guardian always get one line below the ledger.
WRAP_AFTER = {
    (1, 4): "car's location",
    (4, 5): "their privacy",
    (5, 5): "in place,",
    (6, 1): "the dashboard,",
    (8, 3): "every number",
    (9, 0): "can see",
}


def cues():
    sections = SCRIPT.read_text().split('\n## ')[1:]
    assert len(sections) == len(PHRASES) == len(STARTS) == 10
    result = []
    for i, section in enumerate(sections):
        title, script = section.strip().split('\n', 1)
        assert title.endswith('(' + source(i).name + ')')
        words = ' '.join(script.split())
        rest = words
        for j, (a, b, tail) in enumerate(PHRASES[i]):
            length = rest.index(tail) + len(tail)
            text, rest = rest[:length], rest[length:].lstrip()
            lines = [text]
            if (i, j) in WRAP_AFTER:
                point = WRAP_AFTER[i, j]
                k = text.index(point) + len(point)
                lines = [text[:k], text[k+1:]]
            assert text == ' '.join(lines) and max(map(len, lines)) < 78
            start = frame(STARTS[i]+a-.04)
            stop = frame(STARTS[i]+b+.12)
            if result:
                last = result[-1]
                if start - last['end'] <= 4:
                    last['end'] = start
                assert last['end'] - last['first'] >= 25
            result.append(dict(id=len(result)+1, beat=i, first=start, end=stop,
                               text=text, lines=lines))
        assert not rest and ' '.join(c['text'] for c in result if c['beat']==i) == words
    assert not any(c['end']>frame(LIVE) for c in result if c['beat']==0)
    assert all(c['first']>=frame(LIVE) for c in result if c['beat']>0)
    return result


# Optical time in the v7.1 illustration. The camera and pulse share a clock,
# while the photographic plates still advance at one source frame per frame.
# Keep the switch, its result, and the two returned pulses distinct.
KEYS = [
    (0, 0), (.44, .44), (4.08, 5.12), (4.96, 7.88), (5.32, 9.00),
    (5.52, 9.60), (6.36, 10.48), (6.44, 10.56), (8.68, 12.20),
    (9.68, 12.80), (10.08, 13.20), (12.64, 15.84), (17.04, 17.88),
    (17.52, 18.40), (18.08, 19.05), (19.92, 20.04), (21.44, 21.44),
    (22.04, 22.04), (24.44, 24.20), (25.08, 24.64), (25.56, 25.12),
    (26.64, 25.28), (28.92, 25.48), (30.84, 27.24),
    (36.16, 27.72), (39.20, 30.44), (LIVE, 30.48), (BODY, 33.00),
]


def prepare():
    CHECK.mkdir(parents=True, exist_ok=True)
    navigation(CHECK)
    items = cues()
    assert all(abs(t-frame(t)/FPS)<1e-6 for t in (*STARTS, LIVE, BODY, CARD, END))
    assert END<=178.5 and END-STARTS[-1]-PHRASES[-1][-1][1]>=3
    for i in range(1,10):
        gap = STARTS[i]+PHRASES[i][0][0]-STARTS[i-1]-PHRASES[i-1][-1][1]
        assert .3<=gap<=.5, (i,gap)
    (CHECK/'cues.json').write_text(json.dumps(items,indent=2))
    (CHECK/'clock.json').write_text(json.dumps(KEYS))
    return items

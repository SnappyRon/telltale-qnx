#!/usr/bin/env python3
"""Verify the delivered MP4, then export indices from the decoded timeline."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess

from build_v5 import CUES, FF, FPS, OUT, RENDERER, WORK, prepare, probe, run
from review_v4 import BEATS, select

# Nearest frame to k/4 seconds. Choose the later frame on half-frame ties.
TICKS = [(i*FPS+2)//4 for i in range(81)]
CHECKS = {
    'move-track-start':0, 'move-track-middle':22, 'move-track-end':44,
    'move-lift-start':45, 'move-lift-middle':75, 'move-lift-end':105,
    'phone-last':149, 'map-first':150, 'map-update':198, 'map-settled':228,
    'match-349':349, 'match-350':350, 'prototype':410, 'outline':470,
    'illustration-last-499':499, 'first-live-500':500,
    'beat-0':125, 'beat-9-cut-off':4025, 'endcard':4200,
}
CHECKS.update({f'beat-{i}':round(t*FPS) for i, t in enumerate(BEATS) if 1 <= i <= 9})


def hashes(movie):
    # Decode from the start. Seeking could otherwise mask an off-by-one splice.
    text = subprocess.check_output([*FF, '-xerror', '-i', movie, '-map', '0:v:0',
        '-vf', 'trim=start_frame=500', '-fps_mode', 'passthrough', '-f', 'framemd5', '-'], text=True)
    return [row for row in text.splitlines() if row and not row.startswith('#')]


def verify_movie(movie, original):
    info = probe(movie)
    print('ffprobe', info, flush=True)
    video, audio = info['streams']
    assert (video['width'], video['height'], video['r_frame_rate']) == (1920, 1080, '25/1')
    assert int(video['nb_frames']) == 4275 and audio['codec_name'] == 'aac'
    assert float(info['format']['duration']) == 171 <= 175
    frames = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries',
        'frame=pts_time,color_space,color_primaries,color_transfer,chroma_location',
        '-of', 'json', movie]))['frames']
    assert len(frames) == 4275
    for n, f in enumerate(frames):
        assert float(f['pts_time']) == n/FPS, (n, f)
        assert all(f[k] == 'bt709' for k in ('color_space', 'color_primaries', 'color_transfer'))
        assert f['chroma_location'] == 'center'
    samples = subprocess.check_output([*FF, '-xerror', '-i', movie, '-vn', '-f', 's16le', '-'])
    assert len(samples) >= 171*48000*4 and samples.count(0) == len(samples)
    old = hashes(original)
    new = hashes(movie)
    assert len(old) == len(new) == 3775
    assert old == new, next(i+500 for i, (a, b) in enumerate(zip(old, new)) if a != b)
    print('All timestamps, colour tags and stereo samples passed. '
          'All 3,775 decoded body frames and timestamps identical to v4.', flush=True)


def mask(cue, y0, y1, left=0, right=1920):
    # Reference the solid white strokes, excluding gradients and soft edges.
    src = subprocess.check_output([*FF, '-i', WORK/f'{cue}.png', '-vf',
        f'crop={right-left}:{y1-y0}:{left}:{y0},format=rgba', '-f', 'rawvideo', '-'])
    strokes = bytes(int(r > 230 and a > 225) for r, a in zip(src[0::4], src[3::4]))
    return int.from_bytes(strokes, 'little')


def verify_intro(movie):
    tags = [(x, mask('lift', 40, 90, x, x+690)) for x in (0, 1230)]
    captions = [mask(cue, 915, 1040) for _, _, cue, _ in CUES]
    assert all(m.bit_count() > 800 for _, m in tags)
    assert [bool(m) for m in captions] == [bool(line) for *_, line in CUES]
    bright = bytes(int(v > 170) for v in range(256))
    weakest = 1
    registration = {}
    with subprocess.Popen([*FF, '-xerror', '-i', movie, '-frames:v', '501', '-an',
                           '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE) as decoder:
        for n in range(501):
            data = decoder.stdout.read(1920*1080*3)
            assert len(data) == 1920*1080*3, n
            if n < 500:
                for x, m in tags:
                    bits = b''.join(data[3*(1920*y+x)+1:3*(1920*y+x+690):3] for y in range(40, 90))
                    mass = (int.from_bytes(bits.translate(bright), 'little') & m).bit_count()
                    weakest = min(weakest, mass/m.bit_count())
                    assert mass > .96*m.bit_count(), ('tag', n, x, mass)
                bottom = data[915*5760+1:1040*5760:3].translate(bright)
                bits = int.from_bytes(bottom, 'little')
                scores = [(bits & m).bit_count()/max(1, m.bit_count()) for m in captions]
                index = next(i for i, (a, b, _, _) in enumerate(CUES) if a <= n < b)
                if captions[index]:
                    assert scores[index] > .96 and scores[index] == max(scores), ('caption', n, scores)
                else:
                    assert max(scores) < .50, ('unexpected caption', n, scores)
            if n >= 350:
                # Amber selection dot in Sharing. No amber dot or active state on Unfollow.
                # The dark tick crosses the centre, so inspect the entire dot.
                for x in (728, 1534):
                    amber = 0
                    for y in range(714, 735):
                        for col in range(x-10, x+10):
                            offset = 3*(1920*y+col)
                            r, g, b = data[offset:offset+3]
                            amber += r > 165 and g > 90 and r-b > 90
                    assert (amber > 100 if x == 728 else amber == 0), ('selection', n, x, amber)
            if n in (349, 350, 499, 500):
                xs = []
                for x in range(680, 985):
                    offset = 3*(1920*576+x)
                    r, g, b = data[offset:offset+3]
                    if r > 165 and g > 95 and r > b+74:
                        xs.append(x)
                registration[n] = (min(xs), max(xs))
                assert abs(min(xs)-714) <= 2 and abs(max(xs)-955) <= 2, (n, registration)
        assert not decoder.stdout.read(1) and decoder.wait() == 0
    print(f'500 illustrated frames passed. Minimum tag coverage {weakest:.2%}. '
          f'Sharing retained. Amber rule at y576 {registration}', flush=True)


def frames(movie, dest):
    dest.mkdir(parents=True, exist_ok=True)
    sheet = WORK/'sheet.png'
    run(*FF, '-i', movie, '-vf', select(TICKS)+',scale=384:216:flags=lanczos,tile=9x9',
        '-frames:v', '1', sheet)
    run(RENDERER, 'contact', sheet, dest/'intro-contact.png', *map(str, TICKS))
    unique = sorted(set(CHECKS.values()))
    run(*FF, '-i', movie, '-vf', select(unique), '-fps_mode', 'passthrough', '-start_number', '0',
        '-frames:v', str(len(unique)), WORK/'check-%03d.png')
    for name, n in CHECKS.items():
        shutil.copyfile(WORK/f'check-{unique.index(n):03}.png', dest/f'{name}.png')
    rows = [f'{name}.png\t{n}\t{n/FPS:.2f}\t' for name, n in sorted(CHECKS.items(), key=lambda x:x[1])]
    rows.extend(f'intro-contact.png\t{n}\t{n/FPS:.2f}\t{i/4:.2f}' for i, n in enumerate(TICKS))
    (dest/'index.tsv').write_text('file\tframe\tseconds\tsample_seconds\n'+'\n'.join(rows)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', nargs='?', type=Path, default=OUT)
    directory = parser.parse_args().directory.resolve()
    prepare()
    movie = directory/'telltale-captions-v5.mp4'
    verify_movie(movie, directory/'telltale-captions-v4.mp4')
    verify_intro(movie)
    frames(movie, directory/'frames-v5')

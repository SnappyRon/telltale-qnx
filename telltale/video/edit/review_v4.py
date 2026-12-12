#!/usr/bin/env python3
"""Decode the actual delivery and make frame-addressed review material."""
import argparse
import shutil
import subprocess

from pathlib import Path

from build_v4 import FF, FPS, OUT, STARTS, WORK, cuts, frame, probe, run

# Frame indices, zero based. The midpoint is rounded towards the later frame.
MOVES = {'street': (0,99), 'link': (100,299), 'lamp': (300,324)}
BEATS = [2, 24.5, 46.7, 67, 83, 105, 119, 140, 154, 161, 168]
CHECKS = {
    'link-first': 100, 'link-mid': 150, 'link-last': 199,
    'follow-first': 200, 'follow-mid': 250, 'follow-last': 299,
    'illustration-last': 499, 'live-first': 500,
    'discovery': 978, 'zero': 1396, 'revoked': 1550, 'pulse': 1900,
    'respawn': 2490, 'request': 2780, 'refused': 2870, 'held-last': 2944,
    'sharing-first': 2945, 'verify': 3260, 'reject': 3650, 'accepted': 3730,
}


def verify(movie):
    info = probe(movie)
    print(info, flush=True)
    v, a = info['streams']
    assert (v['width'], v['height'], v['r_frame_rate'], v['color_space']) == (1920,1080,'25/1','bt709')
    assert int(v['nb_frames']) == frame(STARTS[-1])
    assert float(info['format']['duration']) == STARTS[-1] <= 172
    assert a['codec_name'] == 'aac'
    # Check every coded frame for metadata changes that reset select/tile.
    formats = subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
        'frame=color_space,color_transfer,color_primaries,chroma_location',
        '-of', 'csv=p=0', movie], text=True).splitlines()
    values = [s.rstrip(',') for s in formats if s.startswith('bt709')]
    assert len(values) == frame(STARTS[-1]) and len(set(values)) == 1, set(values)
    samples = subprocess.check_output([*FF, '-i', movie, '-vn', '-f', 's16le', '-'])
    assert samples and samples.count(0) == len(samples), 'audio is not silent'

    # Check each decoded picture, including cue transitions. Values are
    # full-range grey. A short fade is allowed at the cut to the end card.
    active = set()
    for cue in cuts():
        active.update(range(frame(cue['start']), frame(cue['end'])))
    highlight = bytes(int(i > 134) for i in range(256))
    fail = {}
    with subprocess.Popen([*FF,'-xerror','-i',movie,'-an','-pix_fmt','gray','-f','rawvideo','-'],
                          stdout=subprocess.PIPE) as decoder:
        for n in range(frame(STARTS[-1])):
            data = decoder.stdout.read(1920*1080)
            assert len(data) == 1920*1080, n
            if n < frame(20):
                tag = data[41*1920:90*1920].translate(highlight)
                if sum(tag[row*1920:row*1920+685].count(1) for row in range(49)) < 1500:
                    fail.setdefault('label', []).append(n)
            elif n < frame(164.6):
                if 1 not in data[34*1920:90*1920].translate(highlight):
                    fail.setdefault('header', []).append(n)
                if (1 in data[924*1920:1048*1920].translate(highlight)) != (n in active):
                    fail.setdefault('cue', []).append(n)
                outside = (data[:32*1920] + data[-32*1920:] +
                           b''.join(data[k-32:k+32] for k in range(1920,len(data),1920)))
                if 1 in outside.translate(highlight):
                    fail.setdefault('margin', []).append(n)
        assert not decoder.stdout.read(1)
        assert decoder.wait() == 0
    assert not fail, {k: (len(v), v[:12], v[-12:]) for k,v in fail.items()}
    print('Decoded every frame. Illustration tag, body margins, caption intervals and silence passed.')


def select(indices):
    return "select='" + '+'.join(f'eq(n,{i})' for i in indices) + "'"


def frames(movie, dest):
    dest.mkdir(exist_ok=True, parents=True)
    # A half second is 12.5 frames. Alternate 13 and 12, never accumulate drift.
    ticks = [(i*FPS+1)//2 for i in range(40)]
    run(*FF, '-i',movie,'-vf',select(ticks)+',scale=480:270,tile=5x8:padding=3:color=0x253442',
        '-frames:v','1',dest/'intro-contact.png')
    export = {f'beat-{i}' if i < 10 else 'endcard':frame(t) for i,t in enumerate(BEATS)}
    for name,(a,b) in MOVES.items():
        for phase,index in zip(('start','middle','end'),(a,(a+b+1)//2,b)):
            export[f'move-{name}-{phase}'] = index
    export.update({f'check-{key}':n for key,n in CHECKS.items()})
    unique = sorted(set(export.values()))
    run(*FF,'-i',movie,'-vf',select(unique),'-fps_mode','passthrough','-start_number','0',
        '-frames:v',str(len(unique)),WORK/'review-%03d.png')
    for name,n in export.items():
        shutil.copyfile(WORK/f'review-{unique.index(n):03d}.png', dest/f'{name}.png')
    (dest/'index.tsv').write_text('file\tframe\tseconds\n'+''.join(
        f'{name}.png\t{n}\t{n/FPS:.2f}\n' for name,n in sorted(export.items(),key=lambda x:x[1])))
    # Recreate the pre-encode checkpoint from the same rendered camera frame.
    run(*FF,'-i',OUT/'intro/street-0021.png','-i',WORK/'street-art.png',
        '-filter_complex','overlay=format=rgb','-frames:v','1',dest/'styleframe.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', nargs='?', type=Path, default=OUT)
    directory = parser.parse_args().directory.resolve()
    movie = directory/'telltale-captions-v4.mp4'
    verify(movie)
    frames(movie, directory/'frames-v4')

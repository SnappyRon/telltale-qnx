#!/usr/bin/env python3
"""Assemble the approved bridge opening and copy the v4 body at its 20 s IDR."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess

from build_v4 import ART, DISPLAY, FF, FPS, HERE, OUT, cuts, probe

WORK = OUT / 'v5'
RENDERER = WORK / 'renderer'
# Half-open intervals. The lift intentionally has no bottom caption.
CUES = [
    (0, 45, 'car', 'That’s your car.'),
    (45, 105, 'lift', ''),
    (105, 150, 'phone', 'This isn’t your phone.'),
    (150, 250, 'map', 'Your car can share its location through the carmaker’s app.'),
    (250, 350, 'report', 'Abusive partners have used that access to follow people.'),
    (350, 410, 'question', 'Drivers may never see this.'),
    (410, 450, 'show', 'Telltale shows the app.'),
    (450, 500, 'control', 'Unfollow stops that sharing.'),
]


def run(*cmd):
    subprocess.run(cmd, check=True, cwd=WORK)


def prepare():
    WORK.mkdir(parents=True, exist_ok=True)
    run('swiftc', '-module-cache-path', OUT/'modules', '-O',
        HERE/'render_graphics.swift', '-o', RENDERER)
    for _, _, cue, line in [*CUES, (0, 0, 'app', ''), (0, 0, 'outline', '')]:
        run(RENDERER, 'bridge', cue, line, WORK/f'{cue}.png')
    cues = [dict(beat=0, start=a/FPS, end=b/FPS, pos='bottom', lines=[line])
            for a, b, _, line in CUES if line]
    assert all(len(c['lines'][0].split()) / (c['end']-c['start']) <= 2.601 for c in cues)
    cues.extend(c for c in cuts() if c['beat'])
    (WORK/'cues.json').write_text(json.dumps(cues, ensure_ascii=False, indent=2))


def encode(name, start, count, inputs, graph, dest, test=False):
    """Stack one original typography plate per interval, with no overlapping fades."""
    for a, b, cue, _ in CUES:
        if b <= start or a >= start+count:
            continue
        assert start <= a < b <= start+count
        i = inputs.count('-i')
        inputs.extend(['-i', WORK/f'{cue}.png'])
        when = f"between(n,{a-start},{b-start-1})"
        if test:
            graph.append(f'[{i}:v]scale=480:270:flags=lanczos[plate]')
        else:
            graph.append(f'[{i}:v]null[plate]')
        # Keep the r2 inset in the native 4:2:0 plane throughout the composite.
        mode = 'yuv420' if name == 'cockpit' else 'rgb'
        graph.append(f"[base][plate]overlay=format={mode}:enable='{when}'[base]")
    scale = '' if name == 'cockpit' else 'scale=out_color_matrix=bt709:out_chroma_loc=center,'
    graph.append(f'[base]{scale}setsar=1,format=yuv420p,setparams=color_primaries=bt709:'
                 'color_trc=bt709:colorspace=bt709:chroma_location=center[video]')
    run(*FF, *inputs, '-filter_complex', ';'.join(graph), '-map', '[video]', '-an',
        '-frames:v', str(count), '-c:v', 'libx264', '-preset', 'medium', '-crf', '14',
        '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
        '-x264-params', 'chromaloc=1:colorprim=bt709:transfer=bt709:colormatrix=bt709',
        '-color_range', 'tv', '-video_track_timescale', '12800', dest)
    v = probe(dest)['streams'][0]
    size = (480, 270) if test else (1920, 1080)
    assert (v['width'], v['height']) == size and v['r_frame_rate'] == '25/1'
    assert int(v['nb_frames']) == count, (name, v)


def sequence(shot, test=False):
    start, count, frames = (0, 150, 150) if shot == 'lift' else (150, 200, 79)
    directory = WORK / ('test' if test else 'full')
    for f in range(frames):
        image = directory/f'{shot}-{f:04}.png'
        if not image.is_file():
            raise FileNotFoundError(image)
    inputs = ['-framerate', '25', '-start_number', '0', '-i', directory/f'{shot}-%04d.png']
    graph = [f'[0:v]trim=end_frame={frames},tpad=stop_mode=clone:stop={count-frames}[base]']
    dest = WORK / ('lift-test.mp4' if test else f'{shot}.mp4')
    encode(shot, start, count, inputs, graph, dest, test)
    return dest


def cockpit(capture):
    # v4 used r2 frames 0..99 before the cut to 100. Hold the first for
    # two extra seconds to accommodate the 14 s match without a clock jump.
    inputs = ['-framerate', '25', '-i', ART/'screen-0001.png',
              '-i', capture/'beat-1.webm',
              '-framerate', '25', '-loop', '1', '-t', '6', '-i', WORK/'outline.png']
    graph = [
        '[0:v]scale=out_color_matrix=bt709:out_chroma_loc=center,format=yuv420p,'
        'tpad=stop_mode=clone:stop=149,drawbox=320:190:1280:620:0x0B0E11:t=fill[base]',
        '[1:v]trim=end_frame=100,setpts=PTS-STARTPTS,tpad=start_mode=clone:start=50,'
        'split=3[header][cards][modes]',
    ]
    for label, ((left, top, width, height), scale, x, y) in zip(['header', 'cards', 'modes'], DISPLAY):
        assert scale == 1
        graph += [f'[{label}]crop={width}:{height}:{left}:{top}[band]',
                  f'[base][band]overlay={x}:{y}:eof_action=repeat[base]']
    graph += [
        '[2:v]format=rgba,fade=in:s=100:n=6:alpha=1,fade=out:s=132:n=7:alpha=1[outline]',
        '[base][outline]overlay[base]',
    ]
    encode('cockpit', 350, 150, inputs, graph, WORK/'cockpit.mp4')


def assemble(dest):
    v4 = dest/'telltale-captions-v4.mp4'
    body = WORK/'body.mp4'
    run(*FF, '-ss', '20', '-i', v4, '-map', '0:v:0', '-c:v', 'copy', '-an', body)
    assert int(probe(body)['streams'][0]['nb_frames']) == 3775
    manifest = WORK/'list.txt'
    manifest.write_text(''.join(f'file {n}.mp4\n' for n in ('lift', 'map', 'cockpit', 'body')))
    movie = dest/'telltale-captions-v5.mp4'
    run(*FF, '-f', 'concat', '-i', manifest, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
        '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-t', '171', '-movflags', '+faststart', movie)
    info = probe(movie)
    assert float(info['format']['duration']) == 171 <= 175
    assert int(info['streams'][0]['nb_frames']) == 4275
    print(info)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--dest', type=Path, default=OUT)
    parser.add_argument('--capture', type=Path, default=Path.home()/'Desktop/telltale-capture/r2')
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--prepare', action='store_true', help='make app texture before Blender')
    group.add_argument('--test', action='store_true', help='review the six-second quarter-size lift')
    args = parser.parse_args()
    dest = args.dest.resolve()
    prepare()
    if args.prepare:
        return
    if args.test:
        test = sequence('lift', test=True)
        review = dest/'frames-v5'
        review.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(test, review/test.name)
        # Native-rate decode of all 150 frames. Sample the fast part more often.
        select = "select='eq(n,0)+eq(n,30)+between(n,45,105)*not(mod(n,5))+eq(n,149)'"
        run(*FF, '-xerror', '-re', '-i', test, '-vf', select+',scale=480:270,tile=4x4',
            '-frames:v', '1', WORK/'quarter.png')
        print(probe(test))
        return
    sequence('lift')
    sequence('map')
    cockpit(args.capture.resolve())
    assemble(dest)


if __name__ == '__main__':
    main()

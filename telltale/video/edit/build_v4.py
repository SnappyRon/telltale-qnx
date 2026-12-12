#!/usr/bin/env python3
"""Frame-accurate v4 captions cut. All coordinates refer to the r2 recordings."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

from parse_captions import balance_two_lines, V3_CUES
from prep_console import strip_wrap

HERE = Path(__file__).resolve().parent
OUT = HERE / 'out'
WORK = OUT / 'v4'
ART = OUT / 'intro'
RENDER = WORK / 'renderer'
FF = ['ffmpeg', '-nostdin', '-y', '-loglevel', 'error']
FPS = 25
STARTS = [0, 20, 37, 48, 71, 93, 109, 125, 144, 159, 165, 171]
INTRO = {
    'street': 'The tracker was the car.',
    'link': 'Your car can keep sending its location to the carmaker’s app.',
    'follow': 'Abusive partners have used car apps to follow people.',
    'lamp': 'From the driver’s seat, you may have no idea.',
    'screen': 'Telltale on QNX lets you see and stop that sharing.',
}
GOLD, BLUE, GREEN, RED = 'FFB556', '8FCFF4', '62DFA0', 'FF8075'


def run(*cmd):
    subprocess.run(cmd, check=True, cwd=WORK)


def probe(path):
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries',
        'format=duration:stream=codec_name,nb_frames,width,height,r_frame_rate,color_space',
        '-of', 'json', path]))


def frame(t):
    return round(t*FPS)


def cuts():
    # Reuse the body wording, correct the Beat 1 pronoun, and separate the
    # two AI verdicts. Times here are relative to the actual picture edit.
    cues = []
    for i, text in enumerate(INTRO.values()):
        cues.append((0, i*4, i*4+4, text))
    for beat, a, b, _, line in V3_CUES:
        if beat in (0, 7, 8):
            continue
        delta = 10 if beat < 9 else 9.3
        if beat == 1:
            line = line.replace('Telltale runs', 'It runs')
        cues.append((beat, a+delta, b+delta, line))
    seven = [c[-1] for c in V3_CUES if c[0] == 7]
    cues.extend((7, a, b, line) for (a,b),line in zip(
        [(125.1,129.1), (129.2,132.9), (133.1,137.65), (137.8,143.8)], seven))
    cues.extend([
        (8,144.12,147.9,'QNX rejects our bad test answer.'),
        (8,148,150.72,'A real Gemini answer passes.'),
        (8,150.8,158.8,"QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."),
    ])
    # Break at phrase boundaries, keeping names and number units intact.
    breaks = [
        "Its guardian decides which clients get location,",
        "First, discovery. Telltale flags a simulated tag",
        "QNX reports each caller's user ID,",
        "and the guardian gives the simulated SOS client",
        "Telltale's supervisor gets a QNX death notification",
        "The guardian reloads its saved mode,",
        "Turning sharing back on is different.",
        "and the verifier points to the exact entry.",
        "QNX supplies every number; the AI's wording must pass",
    ]
    result = []
    for beat, a, b, text in sorted(cues):
        lines = [text] if beat == 0 else balance_two_lines(text, 56)
        for first in breaks:
            if text.startswith(first + ' '):
                lines = [first, text[len(first)+1:]]
                break
        assert ' '.join(lines) == text and len(lines) <= 2
        if text.startswith("QNX reports"):
            a = 42.52
        a, b = frame(a), frame(b)
        assert frame(STARTS[beat]) <= a < b <= frame(STARTS[beat+1])
        assert not result or result[-1]['end'] <= a/FPS
        result.append(dict(beat=beat, start=a/FPS, end=b/FPS, pos='bottom', lines=lines))
    return result


def console_text(capture):
    run(sys.executable, HERE/'prep_console.py', capture, WORK)
    # Scheduling was captured separately. Keep its actual command (including
    # the blocked-on column) and omit unrelated boot state from the ls pane.
    commands = [strip_wrap(line) for line in (capture/'beat-1-sched.console.txt').read_text().splitlines()
                if 'root@' in line and 'pidin' in line]
    assert len(commands) == 2
    pidin = WORK/'beat-1-pidin.txt'
    lines = pidin.read_text().splitlines()
    # Omit the shell prompt path and long grep expression on this row.
    lines[3] = '# ' + commands[0].split('# ')[-1].split(' | grep')[0]
    lines[4] = '     pid t name      prio STATE   Blocked'
    lines[-3] = commands[1]
    pidin.write_text('\n'.join(lines) + '\n')
    paths = WORK/'beat-1-devs.txt'
    lines = paths.read_text().splitlines()
    paths.write_text('\n'.join(line for line in lines if 'dispatch_base=' not in line) + '\n')


def label(x, y, text, hue=BLUE, size=32):
    return f'{x}|{y}|{size}|{hue}|{text}'


# (source x,y,width,height), magnification, output x,y. Only three scales.
DISPLAY = [((0,0,1280,88),1,320,200), ((0,228,1280,300),1,320,330),
           ((0,736,1280,128),1,320,660)]
SPLIT = [((0,0,1272,88),1,0,164), ((0,228,1272,300),1,0,298),
         ((0,736,1272,128),1,0,644), ((1714,16,180,56),1,546,800)]
MAP = [((380,176,1088,484),1.5,144,102), ((1140,1024,616,56),1.5,498,830)]
OVERVIEW = [((0,88,1920,780),1,0,112)]
# After the cloud is cut off, the SOS note below the right card runs lower
# than the left mode selector. End each column in its own gutter.
PRIVATE = [((0,88,1276,780),1,0,112), ((1276,88,644,718),1,1276,112)]
PIPE = ((384,642,1080,76),1.5,150,228)


class Edit:
    def __init__(self, args):
        self.args = args
        self.cues = cuts()
        (WORK/'cues.json').write_text(json.dumps(self.cues, indent=2, ensure_ascii=False))
        self.cursor = 0
        self.files = []
        self.shots = []

    def shot(self, name, beat, count, clip=None, first=0, crops=(), title='', labels=(),
             console=None, boxes=(), lead=0, take=None, fade=False):
        """Encode once. All excerpts in one shot share a single decoder and PTS."""
        start = self.cursor
        self.cursor += count
        dest = WORK / f'{name}.mp4'
        self.shots.append((name, start, self.cursor))
        self.files.append(dest)
        if self.args.only and name not in self.args.only:
            return
        print(f'{name:12} {start / FPS:7.2f}  {count:4} frames', flush=True)
        inputs, graph = [], []

        def source(path, *opts):
            i = inputs.count('-i')
            inputs.extend([*opts, '-i', str(path)])
            return f'[{i}:v]'

        def layer(src, x=0, y=0, when=None):
            enable = f":enable='{when}'" if when else ''
            graph.append(f'[base]{src}overlay={x}:{y}:eof_action=repeat{enable}[base]')

        if beat == 0:
            src = 'link' if name == 'follow' else name
            first_img = 101 if name == 'follow' else 1
            frames = 25 if name == 'lamp' else 1 if name == 'screen' else 100
            assert all((ART/f'{src}-{n:04}.png').exists()
                       for n in range(first_img, first_img+frames))
            seq = source(ART/f'{src}-%04d.png','-framerate','25','-start_number',str(first_img))
            graph.append(f'{seq}trim=end_frame={frames},scale=out_color_matrix=bt709:out_chroma_loc=center,format=yuv420p,'
                         f'tpad=stop_mode=clone:stop={count-frames}[base]')
            if name == 'screen':
                graph.append('[base]drawbox=320:190:1280:620:0x0B0E11:t=fill[base]')
        elif name == 'end':
            card = WORK/'end.png'
            run(RENDER, 'endcard', self.args.repo_url, card)
            graph.append(source(card) + 'scale=out_color_matrix=bt709:out_chroma_loc=center,format=yuv420p,'
                         'tpad=stop_mode=clone:stop=149,fade=in:d=0.5:color=0x0B0E11[base]')
        else:
            graph.append(f'color=c=0x0B0E11:s=1920x1080:r=25,trim=end_frame={count}[base]')

        if clip:
            raw = source(self.args.capture/f'beat-{clip}.webm')
            n = take if take is not None else count-lead
            assert 0 < n <= count-lead and crops
            parts = ''.join(f'[raw{k}]' for k in range(len(crops)))
            graph.append(f'{raw}trim=start_frame={first}:end_frame={first+n},setpts=PTS-STARTPTS,'
                         f'tpad=start_mode=clone:start={lead}:stop_mode=clone:stop={count-lead-n},'
                         f'split={len(crops)}{parts}')
            for k, ((u,v,w,h), scale, x,y) in enumerate(crops):
                assert scale in (1, 1.5, 2)
                assert u+w <= 1920 and v+h <= 1080 and x+w*scale <= 1920 and y+h*scale <= 920
                assert all(a%2 == 0 for a in [u,v,w,h,x,y,w*scale,h*scale])
                graph.append(f'[raw{k}]crop={w}:{h}:{u}:{v},'
                             f'scale={int(w*scale)}:{int(h*scale)}:flags=lanczos[crop{k}]')
                layer(f'[crop{k}]',x,y)
        if name == 'request':
            # First pending frame (source 39) raises the event strip by 69 px.
            graph.append("[base]drawbox=0:822:1276:76:0x0B0E11:t=fill:enable='gte(n,25)'[base]")
        if console:
            pane, gate = console
            for i, key in enumerate([pane, '6c'] if gate else [pane]):
                png = WORK/f'{key}.png'
                heading = ('QNX console · separate capture, abridged' if key == '1-pidin'
                           else 'QNX console · captured output, abridged')
                run(RENDER, 'console', WORK/f'beat-{key}.txt', heading, png)
                graph.append(source(png)+f'crop=616:744:0:0[con{i}]')
                layer(f'[con{i}]', 1272, 130, f'gte(n,{gate})' if i else None)
        for x,y,w,h,a,b in boxes:
            graph.append(f"[base]drawbox={x}:{y}:{w}:{h}:0xFFB556:t=3:"
                         f"enable='between(n,{frame(a)},{frame(b)-1})'[base]")
        plate = WORK/f'{name}-art.png'
        if beat == 0:
            run(RENDER,'intro',name,INTRO[name],plate)
            layer(source(plate))
        elif title:
            run(RENDER,'plate',title,plate,*labels)
            layer(source(plate))
        if beat > 0:
            for i,cue in enumerate(self.cues):
                a,b = frame(cue['start'])-start, frame(cue['end'])-start
                if a >= count or b <= 0:
                    continue
                png = WORK/f'caption-{i}.png'
                run(RENDER, 'caption', 'bottom', png, *cue['lines'])
                layer(source(png),when=f'between(n,{a},{b-1})')
        if fade:
            graph.append('[base]fade=out:st=5.6:d=0.4:color=0x0B0E11[base]')
        # A change of chroma siting resets ffmpeg's frame index on some
        # decoders. Keep the same colour metadata on every concatenated GOP.
        graph.append('[base]setsar=1,format=yuv420p,setparams=color_primaries=bt709:'
                     'color_trc=bt709:colorspace=bt709:chroma_location=center[video]')
        run(*FF,*inputs,'-filter_complex',';'.join(graph),'-map','[video]','-an',
            '-frames:v',str(count),'-c:v','libx264','-preset','fast','-crf','16',
            '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
            '-x264-params','chromaloc=1:colorprim=bt709:transfer=bt709:colormatrix=bt709',
            '-color_range','tv','-video_track_timescale','12800',dest)
        assert int(probe(dest)['streams'][0]['nb_frames']) == count, name

    def assemble(self):
        s = self.shot
        for name in INTRO:
            s(name,0,100,'1' if name=='screen' else None,0,DISPLAY)
        # Preserve the last illustrated frame's screen position at the handoff.
        s('live',1,60,'1',100,DISPLAY,'Telltale  /  Sharing',
          [label(960,858,'Captured dashboard',size=26)])
        s('processes',1,130,'1',160,SPLIT,'Separate processes',
          console=('1-pidin',0),boxes=[(1538,350,54,256,1,4)])
        s('paths',1,110,'1',290,SPLIT,'Location access',
          console=('1-devs',0),boxes=[(1286,462,592,114,1,3.7)])
        s('inputs',1,125,'1',400,OVERVIEW,'Simulated sensor inputs')
        assert self.cursor == frame(37)
        s('findings',2,138,'2a',63,[((1270,98,640,512),1.5,480,116)],
          'Discovery  /  Two findings',boxes=[(544,464,832,91,1.6,3.2),(544,558,832,86,3.3,5.3)])
        s('block',2,137,'2b',48,[((16,278,344,204),2,616,300)],
          'Discovery  /  Port device',[label(960,213,'Unknown device',GOLD,40)],
          boxes=[(1096,456,190,70,3.6,5.4)],lead=21)
        s('unfollow',3,275,'3a',43,PRIVATE,'Unfollow  /  Carmaker app',
          boxes=[(1290,134,598,292,6.6,9.9)])
        s('retry',3,300,'3b',44,[
            ((516,238,640,362),2,26,148), ((1492,94,404,372),1.5,1300,224)],
          'Unfollow  /  Open connection and retries',
          boxes=[(518,420,316,96,1.7,5.2),(1344,528,516,84,6.4,10.8)])
        assert self.cursor == frame(71)
        s('pulse',4,165,'4a',13,MAP,'Crash signal  /  Simulated SOS',lead=45)
        s('timings',4,235,'4a',133,[
            ((516,238,244,360),2,214,140), ((1496,102,400,336),2,920,164)],
          'Simulated SOS  /  Emulated timings',boxes=[(970,546,706,156,4.2,8.8)])
        s('cutoff',4,150,'4b',43,OVERVIEW,
          'Simulated SOS  /  Carmaker access')
        s('death',5,220,'5',43,MAP,'Guardian  /  Process restart',lead=45)
        s('restored',5,180,'5',218,[
            ((516,238,244,378),2,226,122), ((1492,440,404,424),1.5,992,178)],
          'Guardian  /  Restored mode and signed log')
        assert self.cursor == frame(109)
        # The held Screen layout moves its mode selector upwards. The lower
        # gutter must change on precisely that source frame.
        s('request',6,100,'6',30,PRIVATE,'Demo reset · same QNX 8.0 target',lead=16)
        s('gate',6,300,'6',136,[((376,90,1096,618),1,74,196)],
          'Sharing  /  In-car confirmation',console=('6b',120),
          boxes=[(1286,268,592,94,.5,3.5),(1286,320,592,58,5.2,8)])
        s('verify',7,200,'7a',25,[
            ((8,92,344,176),1.5,76,160), ((384,92,1080,84),1,700,224),
            ((968,910,920,108),2,40,568)],
          'Signed records  /  Verify the live chain',
          [label(960,489,'Recent records',BLUE,28)])
        s('copy',7,120,'7b',25,[
            ((384,92,1080,84),1.5,150,252), ((968,910,920,108),2,40,568)],
          'Signed records  /  Test a copy')
        s('compare',7,155,'7b',145,[
            ((656,910,312,108),2,170,436), ((1596,910,288,108),2,1136,436)],
          'Signed records  /  Verification results',
          [label(482,340,'Edited copy · mismatch at #141',RED,36),
           label(1424,340,'Live chain · 145 entries intact',GREEN,36)])
        assert self.cursor == frame(144)
        # The source UI clips the rejection footer under the receipts rail.
        # Select only the complete verdict text, inside the border.
        s('reject',8,100,'8',75,[PIPE, ((994,728,452,144),2,508,458)],
          'AI referee  /  Rejected test answer')
        s('gemini',8,275,'8',238,[PIPE, ((390,720,596,84),2,364,488)],
          'AI referee  /  Accepted answer',[label(960,414,'Gemini answer · accepted by QNX',GREEN,33)],
          boxes=[(354,474,1212,194,0,11)],take=158)
        s('proof',9,150,'9',43,[PRIVATE[0], ((1276,88,644,744),1,1276,112)],'Unfollow  /  Signed proof',take=100,fade=True)
        s('end',10,150)
        assert self.cursor == frame(171)
        (WORK/'shots.json').write_text(json.dumps(self.shots,indent=2))
        if self.args.only and not all(f.exists() for f in self.files):
            return
        manifest = WORK/'list.txt'
        manifest.write_text(''.join(f'file {f.name}\n' for f in self.files))
        movie = self.args.dest/'telltale-captions-v4.mp4'
        run(*FF,'-f','concat','-i',manifest,'-f','lavfi','-i','anullsrc=r=48000:cl=stereo',
            '-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-t',str(self.cursor/FPS),
            '-movflags','+faststart',movie)
        info = probe(movie)
        print(info, flush=True)
        video = info['streams'][0]
        assert float(info['format']['duration']) <= 172
        assert int(video['nb_frames']) == self.cursor
        assert (video['width'],video['height'],video['r_frame_rate']) == (1920,1080,'25/1')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--capture',type=Path,default=Path.home()/'Desktop/telltale-capture/r2')
    parser.add_argument('--dest',type=Path,default=OUT)
    parser.add_argument('--repo-url',default='')
    parser.add_argument('--only',nargs='+',help='iterate on named shots using prior segments')
    args = parser.parse_args()
    args.capture = args.capture.resolve()
    args.dest = args.dest.resolve()
    args.dest.mkdir(parents=True,exist_ok=True)
    WORK.mkdir(parents=True,exist_ok=True)
    run('swiftc','-module-cache-path',OUT/'modules','-O',HERE/'render_graphics.swift','-o',RENDER)
    console_text(args.capture)
    Edit(args).assemble()


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Assemble Cycles, native UHD opticals and the locked evidence edit on macOS."""
import argparse
import json
from pathlib import Path
import subprocess
import time

HERE = Path(__file__).resolve().parent
OUT = HERE/'out'
W = OUT/'v6'
DEST = Path.home()/'Desktop/telltale-out'
STILLS = DEST/'frames-v6'
PYTHON = '/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13'
FF = ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-filter_threads', '3', '-filter_complex_threads', '3']
SCALE = 'scale=3840:2160:flags=lanczos'
EXPORT = ['-an', '-c:v', 'libx264', '-threads', '4', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
          '-crf', '14', '-preset', 'slow', '-color_range', 'tv', '-colorspace', 'bt709',
          '-color_primaries', 'bt709', '-color_trc', 'bt709', '-video_track_timescale', '12800',
          '-x264-params', 'chromaloc=1:colorprim=bt709:transfer=bt709:colormatrix=bt709']
FPS = 25
STEM = DEST/'telltale-v6-sfx.wav'
SILENT = DEST/'telltale-v6.mp4'
PREVIEW = DEST/'telltale-v6-sfx-preview.mp4'
MACRO = W/'gate/guardian-3840.png'


def run(*cmd):
    subprocess.run(cmd, cwd=HERE, check=True)


def probe(file):
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]))


def check(file, frames):
    track = probe(file)['streams'][0]
    assert track['codec_name'] == 'h264' and track['profile'] == 'High'
    assert track['r_frame_rate'] == '25/1' and int(track['nb_frames']) == frames, track
    assert (track['width'], track['height']) == (3840, 2160)
    assert all(track[k] == 'bt709' for k in ['color_space','color_primaries','color_transfer'])
    print(file.name, frames, 'frames,', round(int(track['bit_rate'])/1e6,3), 'Mbit/s', flush=True)


def body():
    # v5 contains the losslessly copied v4 body, starting with a key frame.
    v5 = OUT/'v5/body.mp4'
    if not v5.exists():
        v5.parent.mkdir(exist_ok=True)
        run(*FF, '-ss', '20', '-i', DEST/'telltale-captions-v5.mp4', '-an', '-c:v', 'copy', v5)
    assert int(probe(v5)['streams'][0]['nb_frames']) == 3775
    run(*FF, '-i', v5, '-vf', SCALE+',setsar=1', *EXPORT, W/'body.mp4')
    check(W/'body.mp4',3775)


def compile_art():
    (W/'graphics').mkdir(exist_ok=True)
    run('swiftc','-module-cache-path',OUT/'modules','-O',HERE/'intro3d/Streams.swift','-o',W/'optics')


def gate_art():
    compile_art()
    run(W/'optics','470','515','225')
    for number,name,bg in [(225,'xray',W/'plates/road-0225.png'),(470,'gate',MACRO),
                           (515,'unfollow',MACRO)]:
        run(*FF,'-i',bg,'-i',W/f'graphics/g{number:04}.png','-filter_complex',
            f'[0:v]{SCALE}[bg];[bg][1:v]overlay=format=rgb,format=rgb24',
            '-frames:v','1',STILLS/f'style-{name}.png')


def art():
    compile_art()
    run(W/'optics','0','113-506','558-674')
    for start,end in [(0,113),(506,558)]:
        for n in range(start+1,end):
            (W/f'graphics/g{n:04}.png').write_bytes((W/f'graphics/g{start:04}.png').read_bytes())
    run(*FF,'-ss','2','-i',OUT/'v4/proof.mp4','-vf',
        'crop=1276:440:0:112,scale=2552:880:flags=lanczos:in_color_matrix=bt709,format=rgb24',
        '-frames:v','1',W/'proof-row.png')


def sound():
    run(PYTHON,HERE/'intro3d/sound.py',STEM)


def graphics(first,work=W):
    return ['-framerate','25','-start_number',str(first),'-threads','2','-i',work/'graphics/g%04d.png']


def finish(name,count,inputs,graph,grain=0,work=W):
    # Gently dither the plate alone. Composite type in RGB after any plate work.
    bg = ('scale=out_color_matrix=bt709,format=yuv444p,'
          f'noise=c0s={grain}:c0f=t+u:c0_seed=148,scale=in_color_matrix=bt709,'
          if grain else '')
    graph += [f'[bg]{bg}format=rgb24[plate]',
              '[plate][art]overlay=format=rgb:shortest=1,'
              'scale=out_color_matrix=bt709:out_chroma_loc=center,format=yuv420p,setsar=1,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:chroma_location=center[done]']
    out = work/f'{name}.mp4'
    run(*FF,*inputs,'-filter_complex',';'.join(graph),'-map','[done]',
        '-frames:v',str(count),*EXPORT,*(['-tune','grain'] if grain else []),out)
    check(out,count)


def street(work=W):
    for f in range(345):
        path = W/f'plates/road-{f:04}.png'
        if 225<f<=270 and work==W:
            path.write_bytes((W/'plates/road-0225.png').read_bytes())
        if not path.exists() or path.read_bytes()[-8:-4]!=b'IEND':
            raise ValueError(f'Missing plate {f}')
    inputs = ['-framerate','25','-threads','2','-i',W/'plates/road-%04d.png','-i',MACRO,*graphics(0,work)]
    # 25-frame optical transition eases out of the copper package and into the macro plate.
    graph = [f'[0:v]{SCALE},setsar=1,format=gbrp[road]',
             '[1:v]tpad=stop_mode=clone:stop=25,setsar=1,format=gbrp[inside]',
             '[road][inside]xfade=transition=fade:offset=12.8:duration=1[bg]',
             '[2:v]null[art]']
    finish('street',345,inputs,graph,4,work)


def gate(work=W):
    finish('gate',255,['-i',MACRO,*graphics(345,work)],
           ['[0:v]tpad=stop_mode=clone:stop=254[bg]','[1:v]null[art]'],4,work)


def match(work=W):
    # The bezel and proof row use the same cubic ease. Match the y coordinates of
    # the filmed Unfollow cards to the Sharing cards at the start of Beat 1.
    u = 'clip((n-38.5)/37.5,0,1)'
    y = f'884-508*{u}*{u}*(3-2*{u})'
    inputs = ['-f','lavfi','-i','color=c=0x080d12:s=3840x2160:r=25:d=3',
              *graphics(600,work),'-i',W/'proof-row.png']
    finish('match',75,inputs,['[0:v]format=rgb24[bg]',
           f"[1:v][2:v]overlay=x=640:y='{y}':format=rgb,format=rgba[art]"],work=work)


def mux():
    parts = ['street','gate','match','body']
    (W/'concat.txt').write_text(''.join(f"file '{part}.mp4'\n" for part in parts))
    for video,audio in [(SILENT,['-f','lavfi','-i','anullsrc=r=48000:cl=stereo:d=178']),
                        (PREVIEW,['-i',STEM,'-af','apad=whole_dur=178'])]:
        run(*FF,'-f','concat','-safe','0','-i',W/'concat.txt',*audio,
            '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','320k',
            '-ar','48000','-ac','2','-t','178','-movflags','+faststart',video)
        check(video,4450)


if __name__ == '__main__':
    actions = dict(body=body,style=gate_art,art=art,sound=sound,street=street,gate=gate,match=match,mux=mux)
    parser = argparse.ArgumentParser()
    parser.add_argument('steps',nargs='+',choices=list(actions))
    W.mkdir(parents=True,exist_ok=True)
    STILLS.mkdir(parents=True,exist_ok=True)
    for name in parser.parse_args().steps:
        start = time.monotonic()
        actions[name]()
        print(name,'elapsed',round(time.monotonic()-start,2),'s',flush=True)

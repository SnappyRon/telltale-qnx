#!/usr/bin/env python3
"""Local 1080p picture check to the ten owner-supplied narration clips."""
import argparse
import os
import shutil
import subprocess
import time

from build_v6 import EXPORT, FF, FPS, HERE, OUT, probe, run
from timeline_v72 import BODY, CHECK, END, MANIFEST, MOVIE, SCRIPT, digest, frame, prepare, source

OPTIONS = EXPORT.copy()
OPTIONS[OPTIONS.index('-preset')+1] = 'fast'
OPTIONS[OPTIONS.index('-crf')+1] = '16'
RAW = ['-f','rawvideo','-video_size','1920x1080','-framerate',str(FPS)]
AUDIO = ['-c:a','aac','-ar','48000','-ac','2','-b:a','320k']


def art():
    main = CHECK/'main.swift'
    shutil.copyfile(HERE/'intro3d/Streams.swift',main)
    swift = ['swiftc','-module-cache-path',OUT/'modules','-O']
    run(*swift,'-D','V7','-D','VECTOR_MAP',main,HERE/'intro3d/SecondDot.swift',
        HERE/'intro3d/NavigationMap.swift','-o',CHECK/'composite')
    run(*swift,HERE/'render_graphics.swift','-o',CHECK/'type')


def opening():
    # The first two body cues span the dashboard match. Use the same
    # raster on both sides so the second cue stays fixed through the cut.
    for cue in prepare():
        if cue['beat']==1 and cue['first']<frame(BODY):
            run(CHECK/'type','caption','bottom',CHECK/f"cap-{cue['id']:02}.png",*cue['lines'])
    with subprocess.Popen([CHECK/'composite'], cwd=HERE, stdout=subprocess.PIPE,
                          env=dict(os.environ,TELLTALE_RECORDED='1')) as frames:
        subprocess.run([*FF,*RAW,'-pixel_format','rgba','-i','-',
            '-vf','scale=out_color_matrix=bt709:out_chroma_loc=center,format=yuv420p,setsar=1',
            *OPTIONS,CHECK/'opening.mp4'],stdin=frames.stdout,check=True)
    assert frames.returncode==0
    assert int(probe(CHECK/'opening.mp4')['streams'][0]['nb_frames'])==frame(BODY)


def body():
    from picture_v72 import render
    render(prepare(), [*FF,*RAW,'-pixel_format','yuv420p','-i','-',
        '-vf','setsar=1',*OPTIONS,CHECK/'body.mp4'])
    assert int(probe(CHECK/'body.mp4')['streams'][0]['nb_frames'])==frame(END)-frame(BODY)


def audio():
    from mix_v72 import mix
    mix()


def mux():
    manifest = CHECK/'concat.txt'
    manifest.write_text('file opening.mp4\nfile body.mp4\n')
    run(*FF,'-f','concat','-safe','0','-i',manifest,'-i',CHECK/'mix.wav',
        '-map','0:v:0','-map','1:a:0','-c:v','copy',*AUDIO,'-movflags','+faststart',CHECK/'check.mp4')


def review():
    from review_v72 import review_cut
    review_cut(CHECK/'check.mp4')


def deliver():
    review()
    MOVIE.parent.mkdir(exist_ok=True,parents=True)
    pending = MOVIE.with_suffix('.partial')
    shutil.copyfile(CHECK/'check.mp4',pending)
    assert digest(pending)==digest(CHECK/'check.mp4')
    pending.replace(MOVIE)
    print(MOVIE)


def main():
    steps = {fn.__name__:fn for fn in (art,opening,body,audio,mux,review,deliver)}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('steps',nargs='+',choices=list(steps))
    args = parser.parse_args()
    prepare()
    inputs = {p:digest(p) for p in [MANIFEST,SCRIPT,*(source(i) for i in range(10))]}
    for step in args.steps:
        start = time.monotonic()
        steps[step]()
        print(step,round(time.monotonic()-start,2),'seconds',flush=True)
    assert all(digest(p)==v for p,v in inputs.items())


if __name__=='__main__':
    main()

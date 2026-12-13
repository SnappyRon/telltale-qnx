"""Build the two UHD masters. Keep every intermediate separate from the check cut."""
import argparse
import os
import shutil
import subprocess
import time

os.environ['TELLTALE_MASTER']='1'

from build_v6 import DEST, EXPORT, FF, HERE, OUT, SCALE, probe, run
from build_v72 import AUDIO, RAW
from timeline_v72 import BODY, CHECK, END, MANIFEST, SCRIPT, digest, frame, prepare, source

OPTIONS=EXPORT.copy()
OPTIONS[OPTIONS.index('-preset')+1]='medium'
OPTIONS[OPTIONS.index('-crf')+1]='15'
PARTS={'street':(0,365),'cockpit':(365,536),'verdict':(536,frame(BODY)),
       'body':(frame(BODY),frame(END))}
MOVIES=('telltale-v7.mp4','telltale-v7-novoice.mp4')


def art():
    main=CHECK/'main.swift'
    shutil.copyfile(HERE/'intro3d/Streams.swift',main)
    swift=['swiftc','-module-cache-path',OUT/'modules','-O']
    run(*swift,'-D','V7','-D','VECTOR_MAP','-D','MASTER',main,
        HERE/'intro3d/SecondDot.swift',HERE/'intro3d/NavigationMap.swift',
        HERE/'intro3d/CockpitArt.swift','-o',CHECK/'composite')
    run(*swift,HERE/'render_graphics.swift','-o',CHECK/'type')
    for cue in prepare():
        if cue['beat']==1 and cue['first']<frame(BODY):
            run(CHECK/'type','caption','bottom',CHECK/f"cap-{cue['id']:02}.png",*cue['lines'])


def upscale(source_file,name,first,count):
    run(*FF,'-start_number',str(first),'-i',source_file,'-frames:v',str(count),
        '-vf',SCALE,'-compression_level','1','-threads:v','3','-start_number',str(first),
        CHECK/(name+'-%04d.png'))


def plates():
    run(*FF,'-i',OUT/'v73/gate/guardian-2560.png','-vf',SCALE,'-frames:v','1',CHECK/'guardian.png')
    upscale(OUT/'v6/plates/road-%04d.png','road',96,120)


def interior():
    for key,start,end in [('cabin',365,486),('glass',477,503)]:
        for n in range(start,end):
            path=OUT/'v8'/(key+'-2560')/f'{n:04d}.png'
            assert path.stat().st_mtime >= (OUT/'v8/style/screen.png').stat().st_mtime, path
        upscale(OUT/'v8'/(key+'-2560')/'%04d.png',key,start,end-start)


def picture(name):
    first,stop=PARTS[name]
    output=CHECK/(name+'.mp4')
    if name=='body':
        from picture_v72 import render
        render(prepare(),[*FF,*RAW,'-pixel_format','yuv420p','-i','-',
                         '-vf',SCALE+',setsar=1',*OPTIONS,output])
    else:
        raw=RAW.copy()
        raw[raw.index('-video_size')+1]='3840x2160'
        env=dict(os.environ,TELLTALE_RECORDED='1',TELLTALE_FIRST=str(first),TELLTALE_STOP=str(stop))
        with subprocess.Popen([CHECK/'composite'],cwd=HERE,stdout=subprocess.PIPE,env=env) as frames:
            subprocess.run([*FF,*raw,'-pixel_format','rgba','-i','-',
                '-vf','scale=out_color_matrix=bt709:out_chroma_loc=center,format=yuv420p,setsar=1',
                *OPTIONS,output],stdin=frames.stdout,check=True)
        assert frames.returncode==0
    assert int(probe(output)['streams'][0]['nb_frames'])==stop-first


def audio():
    from mix_v72 import mix, RATE
    mix()
    run(*FF,'-i',CHECK/'effects.wav','-af',f'apad=whole_len={round(END*RATE)}',
        '-c:a','pcm_s24le',CHECK/'novoice.wav')


def mux():
    manifest=CHECK/'concat.txt'
    manifest.write_text(''.join(f'file {name}.mp4\n' for name in PARTS))
    for name,sound in zip(MOVIES,['mix.wav','novoice.wav']):
        run(*FF,'-f','concat','-safe','0','-i',manifest,'-i',CHECK/sound,
            '-map','0:v:0','-map','1:a:0','-c:v','copy',*AUDIO,'-movflags','+faststart',CHECK/name)


def review():
    from review_final import review_masters
    review_masters(*[CHECK/name for name in MOVIES])


def deliver():
    from review_final import stills, deliver_stills
    review()
    stills(CHECK/MOVIES[0])
    deliver_stills()
    DEST.mkdir(exist_ok=True,parents=True)
    for filename in MOVIES:
        target=DEST/filename
        pending=target.with_suffix('.partial')
        shutil.copyfile(CHECK/filename,pending)
        assert digest(pending)==digest(CHECK/filename)
        pending.replace(target)
        print(target,flush=True)


def main():
    steps={f.__name__:f for f in [art,plates,interior,audio,mux,review,deliver]}
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('steps',nargs='+',choices=[*steps,*PARTS])
    args=parser.parse_args()
    prepare()
    inputs={p:digest(p) for p in [MANIFEST,SCRIPT,*(source(i) for i in range(10))]}
    for step in args.steps:
        start=time.monotonic()
        if step in PARTS:
            picture(step)
        else:
            steps[step]()
        seconds=round(time.monotonic()-start,2)
        print(step,seconds,'seconds',flush=True)
        with (CHECK/'times.tsv').open('a') as log:
            print(step,seconds,sep='\t',file=log)
    assert all(digest(p)==v for p,v in inputs.items())


if __name__=='__main__':
    main()

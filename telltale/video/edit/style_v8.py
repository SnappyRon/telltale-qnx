"""Prepare and proof the five 1080p cockpit stills. No animation or movie export."""
import argparse
import json
import shutil
import subprocess

import numpy as np

from build_v6 import DEST, FF, FPS, HERE, OUT, probe, run
from timeline_v72 import CHECK, cues, digest

ART = OUT/'v8/style'
SHOTS = [(365,425,{'cockpit':380,'cluster':424}),
         (425,476,{'centre':456}),
         (476,536,{'through':486,'architecture':500})]
FRAMES = {name:n for _,_,samples in SHOTS for name,n in samples.items()}
STILLS = DEST/'frames-v8'


def prepare():
    ART.mkdir(parents=True, exist_ok=True)
    (OUT/'modules').mkdir(exist_ok=True)
    items=cues()
    assert items==json.loads((CHECK/'cues.json').read_text())
    assert all(a==b for (_,a,_),(b,_,_) in zip(SHOTS,SHOTS[1:]))
    assert sum(b-a for a,b,_ in SHOTS)==171
    for a,b,samples in SHOTS:
        assert b-a>=2*FPS and all(a<=n<b for n in samples.values())
    (ART/'samples.json').write_text(json.dumps(FRAMES))
    (ART/'cues.json').write_text(json.dumps(items,indent=2))
    shutil.copyfile(HERE/'intro3d/Streams.swift',ART/'main.swift')
    run('swiftc','-module-cache-path',OUT/'modules','-D','COCKPIT',ART/'main.swift',
        HERE/'intro3d/CockpitArt.swift','-o',ART/'art')
    run(ART/'art','textures')


def rgb(path, n=None):
    start=[] if n is None else ['-ss',str(n/FPS)]
    raw=subprocess.check_output([*FF,*start,'-i',path,'-frames:v','1',
                                 '-pix_fmt','rgb24','-f','rawvideo','-'])
    return np.frombuffer(raw,np.uint8).reshape(1080,1920,3)


def proof():
    # Compare both overlays to the same film frame. These are text pixels
    # only. The translucent backgrounds legitimately vary with the scene.
    for key,n in FRAMES.items():
        path=ART/f'{key}.png'
        info=probe(path)['streams'][0]
        assert (info['codec_name'],info['width'],info['height'])==('png',1920,1080)
        image=rgb(path)
        ref=rgb(CHECK/'check.mp4',n)
        for y0,y1,x0,x1 in [(48,89,61,535),(1003,1054,400,1520)]:
            mask=ref[y0:y1,x0:x1].min(2)>210
            value=image[y0:y1,x0:x1].min(2)[mask]
            assert mask.sum()>1200 and (value>184).mean()>.975,(key,y0,mask.sum())
        if key=='cluster':
            # Four illuminated marks and an empty fifth position.
            for i in range(5):
                x=round(960+(i-2)*136)
                r,g,b=image[638:732,x-57:x+57].astype(int).transpose(2,0,1)
                bright=((r>175)&(r-b>80)).sum()
                assert (bright>350 if i<4 else bright==0),(i,bright)
        if key in ('centre','through'):
            # The amber lamp and carmaker tile on the centre display, then
            # the same tile on the near side of the refractive transition.
            areas=[(190,260,440,690),(690,760,642,1012)] if key=='centre' else [(724,879,135,725)]
            for top,bottom,left,right in areas:
                r,g,b=image[top:bottom,left:right].astype(int).transpose(2,0,1)
                assert ((r>148)&(g>105)&(r-b>45)).sum()>420,(key,top)
        print(f'{key}  {n/FPS:.2f} s  {digest(path)[:16]}')
    assert len({digest(ART/f'{key}.png') for key in FRAMES})==len(FRAMES)


def deliver():
    run(ART/'art',*FRAMES)
    proof()
    STILLS.mkdir(parents=True,exist_ok=True)
    for key in FRAMES:
        path=ART/f'{key}.png'
        target=STILLS/path.name
        pending=target.with_suffix('.partial')
        shutil.copyfile(path,pending)
        assert digest(path)==digest(pending)
        pending.replace(target)
    print(STILLS)


if __name__=='__main__':
    steps={f.__name__:f for f in (prepare,deliver,proof)}
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('steps',nargs='+',choices=steps)
    for step in parser.parse_args().steps:
        steps[step]()

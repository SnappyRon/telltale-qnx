"""Verify the two final masters and pull the review frames from the encoded film."""
import json
import shutil
import subprocess

import numpy as np

from build_v6 import DEST, FF, FPS, OUT, probe, run
from mix_v62 import RATE, meter, read
from review_v6 import video_packets
from review_v72 import GRID, review_cut
from timeline_v72 import BODY, CHECK, END, LIVE, MASTER, SCRIPT, STARTS, digest, frame

STILLS={
    'opening-map':50,'opening-phone':192,'opening-xray':345,
    'cockpit':380,'cluster':424,'centre':456,'through':486,'architecture':506,
    'opening-guardian':605,'opening-unfollow':666,'opening-cut-off':741,
    'opening-pool':835,'opening-navigation':968,'opening-dashboard':1025,
    'beat-1':frame(45.00),'beat-2':frame(71.00),'beat-3':frame(86.00),
    'beat-4':frame(102.00),'beat-5':frame(116.60),'beat-6':frame(133.80),
    'beat-7':frame(144.28),'beat-8':frame(159.92),'beat-9':frame(163.60),
    'end-card':frame(175.00),
}


def compare_audio(secondary):
    original=read(CHECK/'effects.wav')
    sound=read(secondary)[:round(END*RATE)]
    assert len(sound)==round(END*RATE)
    assert len(original)==round(BODY*RATE)
    for a,b in ((0,26.64),(LIVE,BODY)):
        region=slice(round(a*RATE),round(b*RATE))
        score=np.corrcoef(sound[region].ravel(),original[region].ravel())[0,1]
        assert score>.985, (a,b,score)
        print('Effects correlation',a,b,round(score,6))
    # Allow the AAC filter bank one block to settle at the two edges.
    for a,b in ((26.64,LIVE),(BODY,END)):
        assert abs(sound[round(a*RATE)+1024:round(b*RATE)-1024]).max()<1e-5
    print('Decoded effects LUFS, dBTP',meter(sound),flush=True)


def compare_video(primary,secondary):
    packets=video_packets(primary)
    assert len(packets)==frame(END) and packets==video_packets(secondary)
    for movie in primary,secondary:
        info=probe(movie)
        (CHECK/(movie.stem+'.json')).write_text(json.dumps(info,indent=2))
        video,audio=info['streams']
        assert video['width']==3840 and video['height']==2160
        assert video['codec_name']=='h264' and video['pix_fmt']=='yuv420p'
        assert video['color_space']==video['color_transfer']==video['color_primaries']=='bt709'
        assert int(video['nb_frames'])==frame(END) and video['avg_frame_rate']=='25/1'
        assert audio['codec_name']=='aac' and audio['sample_rate']=='48000' and audio['channels']==2
        assert float(audio['duration'])==float(video['duration'])==float(info['format']['duration'])==END
        print(movie.name, info['format']['size'],'bytes, bit rates',video['bit_rate'],audio['bit_rate'],flush=True)


def check_cue_times():
    notes=(SCRIPT.parent/'EDIT-v7-NOTES.md').read_text()
    rows=notes.split('## Word and picture sync')[1].split('## Picture decisions')[0]
    offsets=[]
    for line in rows.splitlines():
        cells=[s.strip() for s in line.strip('|').split('|')]
        if len(cells)!=7 or cells[0] in ('Beat','---'):
            continue
        i=0 if cells[0]=='Opening' else int(cells[0])
        at,word,picture,offset=map(float,cells[2:6])
        assert abs(STARTS[i]+at-word)<.001 and abs(picture-word-offset)<.001,line
        assert abs(frame(picture)/FPS-picture)<.001,line
        offsets.append(abs(offset))
    assert len(offsets)==40 and max(offsets)<=.25
    print(len(offsets),'word anchors, largest offset',max(offsets),'s')


def cockpit_checks(movie):
    def image(n):
        data=subprocess.check_output([*FF,'-ss',str(n/FPS),'-i',movie,'-frames:v','1',
                                      '-vf',GRID,'-pix_fmt','rgb24','-f','rawvideo','-'])
        return np.frombuffer(data,np.uint8).reshape(1080,1920,3).astype(int)
    lamps=image(STILLS['cluster'])
    for i in range(5):
        x=round(960+(i-2)*136)
        r,g,b=lamps[638:732,x-57:x+57].transpose(2,0,1)
        bright=((r>175)&(r-b>80)).sum()
        assert (bright>350 if i<4 else bright==0),(i,bright)
    for key,areas in [('centre',[(190,260,440,690),(690,760,642,1012)]),
                      ('through',[(724,879,135,725)])]:
        rgb=image(STILLS[key])
        for top,bottom,left,right in areas:
            r,g,b=rgb[top:bottom,left:right].transpose(2,0,1)
            assert ((r>148)&(g>105)&(r-b>45)).sum()>420,(key,top)
    print('Verified four warning lamps, empty fifth slot, amber cloud and carmaker card.',flush=True)


def stills(movie):
    folder=CHECK/'frames-v7'
    folder.mkdir(exist_ok=True)
    # Nearest 25 fps samples, rounding half-frame ties forward. The last
    # tile at 41.52 s is still in the opening dashboard match.
    sheet=folder/'intro-contact.png'
    run(*FF,'-i',movie,'-t',str(BODY),'-vf',
        "select='eq(mod(n,25),0)+eq(mod(n,25),13)',scale=512:288:flags=lanczos,tile=6x14",
        '-frames:v','1',sheet)
    for key,n in STILLS.items():
        run(*FF,'-ss',str(n/FPS),'-i',movie,'-frames:v','1',folder/(key+'.png'))
    for name in ['intro-contact',*STILLS]:
        path=folder/(name+'.png')
        still=probe(path)['streams'][0]
        assert (still['width'],still['height'])==((3072,4032) if path==sheet else (3840,2160))
    return folder


def deliver_stills():
    target=DEST/'frames-v7'
    target.mkdir(parents=True,exist_ok=True)
    for key in ['intro-contact',*STILLS]:
        still=CHECK/'frames-v7'/(key+'.png')
        temp=target/(key+'.partial')
        shutil.copyfile(still,temp)
        assert digest(still)==digest(temp)
        temp.replace(target/still.name)


def review_masters(primary,secondary):
    assert MASTER
    check_cue_times()
    for file in ('cues.json','clock.json','route.json','frames.json','voice.wav','mix.wav','effects.wav'):
        assert digest(CHECK/file)==digest(OUT/'v74/check'/file),file
    compare_video(primary,secondary)
    compare_audio(secondary)
    cockpit_checks(primary)
    review_cut(primary)
    print('Review passed.',flush=True)

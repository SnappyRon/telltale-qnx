#!/usr/bin/env python3
"""Subtitle the existing v6.1 plates and cut without touching Blender or the captures."""
import argparse
import json
import re

from build_v4 import cuts
from build_v6 import (DEST,EXPORT,FF,FPS,HERE,OUT,PYTHON,STEM,W,check,run)

STORY = OUT/'v62'
VOICE = STORY/'voice'
SILENT = DEST/'telltale-v6.2.mp4'
SFX = DEST/'telltale-v6.2-sfx-preview.mp4'
TEMP = DEST/'telltale-v6.2-TEMPVOICE-preview.mp4'
DOCS = HERE.parents[2]/'docs/video'
BEATS = (0,27,44,55,78,100,116,132,151,166,172)
# Half-open windows in frames. Split the account-access sentence at a breath.
OPENING = [
    (8,109, "Imagine you've left an abusive partner. New phone, new address."),
    (112,183, "But your car still reports where it is,"),
    (183,266, "through the carmaker's app, to whoever has the account."),
    (269,344, "Abusers have used exactly this to follow people."),
    (350,482, "On QNX, Telltale's guardian decides who gets your location, and signs a record."),
    (486,605, "Turn on Unfollow, and the carmaker's app is cut off. Navigation keeps working."),
    (613,670, "Here's the real system."),
]


def cues():
    items = []
    def add(beat,first,end,lines):
        assert BEATS[beat]*FPS <= first < end <= BEATS[beat+1]*FPS
        assert 1 <= len(lines) <= 2 and end-first >= 30
        assert not items or first >= items[-1]['end']
        text = ' '.join(lines)
        if beat==0:
            assert len(text.split())*FPS <= 3*(end-first)
        items.append(dict(id=len(items)+1,beat=beat,first=first,end=end,lines=lines,text=text))
    for a,b,s in OPENING:
        add(0,a,b,[s])
    for cue in cuts():
        if 1 <= cue['beat'] <= 8:
            add(cue['beat'],round((cue['start']+7)*FPS),round((cue['end']+7)*FPS),cue['lines'])
    add(9,4152,4244,['Telltale: location privacy you can check, built on QNX.'])
    add(9,4244,4299,['Open source, MIT licensed.'])
    script = (DOCS/'VOICEOVER.md').read_text()
    for beat in range(1,10):
        section = script.split(f'### Beat {beat} ·')[1].split('### Beat')[0]
        expected = ' '.join(re.findall('^> (.+)$',section,re.M)).replace('*','')
        assert expected==' '.join(c['text'] for c in items if c['beat']==beat),beat
    brief = (DOCS/'INTRO-V6.2-STORY.md').read_text().split('## 1.')[1].split('## 2.')[0]
    draft = [line.split('|')[-2].strip() for line in brief.splitlines() if re.match(r'^\| \d',line)]
    assert len(draft)==6 and ' '.join(draft)==' '.join(c['text'] for c in items if not c['beat'])
    return items


def spoken(text):
    # Pronunciation only. Preserve script spelling on screen.
    return (text.replace('QNX','Q N X').replace('QEMU','Kee moo').replace('SOS','S O S')
            .replace('8.0','eight point zero').replace('MIT','M I T').replace("AI's","A I's")
            .replace('user 205','user two hundred five').replace('user 200','user two hundred')
            .replace('ID','I D'))


def say():
    synthesize(cues(),VOICE)


def synthesize(items,directory,rate=163):
    directory.mkdir(parents=True,exist_ok=True)
    for cue in items:
        dest = directory/f"{cue['id']:02}.aiff"
        run('say','-v','Samantha','-r',str(rate),'-o',dest,spoken(cue['text']))
        assert dest.stat().st_size>10000, dest
        print(dest.name, cue['text'],flush=True)


def art():
    (STORY/'graphics').mkdir(parents=True,exist_ok=True)
    (STORY/'cues.json').write_text(json.dumps(cues(),indent=2))
    run('swiftc','-module-cache-path',OUT/'modules','-O',HERE/'intro3d/Streams.swift','-o',STORY/'optics')
    run(STORY/'optics','--story','0-674')


def intro():
    from build_v6 import street,gate,match
    for render in (street,gate,match):
        render(STORY)


def body():
    # The v6.1 caption renderer already burned the exact current script for
    # Beats 1–8. Keep those packets up to the IDR at 166 seconds.
    run(*FF,'-i',W/'body.mp4','-an','-c:v','copy','-frames:v','3475',STORY/'evidence.mp4')
    check(STORY/'evidence.mp4',3475)
    run('swiftc','-module-cache-path',OUT/'modules','-O',HERE/'render_graphics.swift',
        '-o',STORY/'type')
    # The caption masks are also used to check placement and decoded text.
    for cue in cues():
        if cue['beat']:
            run(STORY/'type','caption','bottom',STORY/f"sub-{cue['id']:02}.png",*cue['lines'])
    # Rebuild just the existing lower caption band of Beat 9 to include the MIT read.
    inputs = ['-ss','139','-i',W/'body.mp4']
    graph = ['[0:v]split[image][edge]',
             '[edge]crop=64:288:0:1872,scale=3840:288:flags=neighbor[clear]',
             "[image][clear]overlay=y=1872:enable='lt(n,150)'[base]"]
    for i,cue in enumerate(cues()[-2:],1):
        inputs.extend(['-i',STORY/f"sub-{cue['id']:02}.png"])
        a,b = cue['first']-4150,cue['end']-4150
        graph.extend([f'[{i}:v]scale=3840:2160:flags=lanczos:out_color_matrix=bt709,format=yuva420p[sub]',
                      f"[base][sub]overlay=enable='between(n,{a},{b-1})'[base]"])
    graph.append('[base]setsar=1,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:chroma_location=center[video]')
    run(*FF,*inputs,'-filter_complex',';'.join(graph),'-map','[video]',*EXPORT,STORY/'closing.mp4')
    check(STORY/'closing.mp4',300)


def mix():
    run(PYTHON,HERE/'mix_v62.py')


def mux():
    parts = ['street','gate','match','evidence','closing']
    (STORY/'concat.txt').write_text(''.join(f"file '{part}.mp4'\n" for part in parts))
    # Deliberately disjoint audio inputs. Only the named TEMPVOICE file uses speech.
    for video,audio in [
        (SILENT,['-f','lavfi','-i','anullsrc=r=48000:cl=stereo:d=178']),
        (SFX,['-i',STEM,'-af','apad=whole_dur=178']),
        (TEMP,['-i',STORY/'temp-mix.wav'])]:
        run(*FF,'-f','concat','-safe','0','-i',STORY/'concat.txt',*audio,
            '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','320k',
            '-ar','48000','-ac','2','-t','178','-movflags','+faststart',video)
        check(video,4450)


if __name__=='__main__':
    actions = dict(art=art,say=say,mix=mix,intro=intro,body=body,mux=mux)
    parser = argparse.ArgumentParser()
    parser.add_argument('steps',nargs='+',choices=list(actions))
    STORY.mkdir(parents=True,exist_ok=True)
    for step in parser.parse_args().steps:
        actions[step]()

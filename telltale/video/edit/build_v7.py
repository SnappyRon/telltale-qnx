#!/usr/bin/env python3
"""Make the v7.1c story checkpoint with the original local plates and speech tools."""
import argparse
import json
import re
import shutil
import subprocess
import time

from build_v6 import DEST, EXPORT, FF, FPS, HERE, OUT, PYTHON, probe, run
from build_v62 import DOCS, synthesize

DRAFT = OUT / 'v71/animatic'
PREVIEW = DEST / 'telltale-v7.1-ANIMATIC.mp4'
DURATION = 33
# Half-open subtitle windows shared with the v6.2 speech fitter.
READ = [
    (8, 110, "That dot on your dashboard helps you find your way."),
    (110, 209, "But you may not know who else is watching it."),
    (209, 329, "The New York Times reported that abusers tracked partners through car apps."),
    (338, 400, "The car itself sends its location."),
    (406, 472, "The carmaker’s app shows it live."),
    (478, 553, "Inside the car, Telltale checks who’s asking."),
    (555, 633, "To stop sending location updates to that app,"),
    (633, 682, "the driver chooses Unfollow."),
    (693, 762, "The app’s dot stops. Navigation keeps working."),
    (763, 824, "Now you decide who sees it."),
]


def cues():
    items = []
    for first, end, text in READ:
        assert end-first >= 30 and len(text.split())*FPS <= 2.6*(end-first)
        assert not items or items[-1]['end'] <= first
        items.append(dict(id=len(items)+1, first=first, end=end, text=text, beat=0, lines=[text]))
    script = (DOCS/'INTRO-V7.md').read_text().split('## Spoken read')[1].split('## Credibility')[0]
    rows = [s.split('|')[-2].strip() for s in script.splitlines() if s.startswith('| ') and s[2].isdigit()]
    assert len(rows)==10 and rows==[c['text'] for c in items]
    recommended = (DOCS/'INTRO-V7-NARRATION.md').read_text().split('## Recommended read')[1]
    draft = [s.split('|')[3].strip() for s in recommended.splitlines() if re.match(r'^\| [1-8]',s)]
    # The owner revised the second line and the dashboard payoff.
    draft[1] = 'But you may not know who else is watching it.'
    draft[9] = 'Now you decide who sees it.'
    assert rows==draft
    return items


def voice_cues():
    # 5b and 6 are one spoken sentence, with a subtitle change at the comma.
    items = cues()
    a,b = items[6:8]
    assert a['end']==b['first'] and a['text'].endswith(',')
    sentence = dict(a,end=b['end'],text=a['text']+' '+b['text'],lines=a['lines']+b['lines'])
    return items[:6]+[sentence]+items[8:]


def say():
    rates = {1:130, 2:112, 3:172, 4:159, 5:155, 6:158, 7:165, 9:176, 10:139}
    for cue in voice_cues():
        # Give the two clauses a little space in the local review read only.
        text = cue['text'].replace('dashboard helps','dashboard [[slnc 130]] helps')
        text = text.replace('know who else','know [[slnc 337]] who else')
        synthesize([dict(cue,text=text)], DRAFT/'voice', rate=rates[cue['id']])


def audio():
    run(PYTHON, HERE/'mix_v7.py')


def compile_art():
    # Multi-file Swift builds require the file containing top-level code
    # to be named main.swift. Copy only the entry point into ignored output.
    entry = DRAFT/'main.swift'
    shutil.copyfile(HERE/'intro3d/Streams.swift', entry)
    run('swiftc','-module-cache-path',OUT/'modules','-D','V7','-O',entry,
        HERE/'intro3d/SecondDot.swift','-o',DRAFT/'composite')


def encode():
    draft = DRAFT/'preview.mp4'
    settings = EXPORT.copy()
    settings.remove('-an')
    settings[settings.index('-preset')+1] = 'fast'
    settings[settings.index('-crf')+1] = '16'
    with subprocess.Popen([DRAFT/'composite'],cwd=HERE,stdout=subprocess.PIPE) as pictures:
        subprocess.run([*FF,'-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080',
            '-framerate',str(FPS),'-i','pipe:0','-i',DRAFT/'temp-mix.wav',
            '-vf','scale=out_color_matrix=bt709:out_chroma_loc=center,format=yuv420p,setsar=1',
            *settings,'-c:a','aac','-ar','48000','-b:a','320k','-movflags','+faststart',draft],
            stdin=pictures.stdout, check=True)
    assert pictures.returncode==0
    data=probe(draft)
    v,a=data['streams']
    assert int(v['nb_frames'])==DURATION*FPS and a['codec_name']=='aac'
    assert (v['width'],v['height'],v['r_frame_rate'])==(1920,1080,'25/1')
    assert all(v[key]=='bt709' for key in ('color_space','color_transfer','color_primaries'))
    assert float(data['format']['duration'])==DURATION
    print(draft,v['nb_frames'],'frames',data['format']['duration'],'seconds')


def review():
    run(PYTHON, HERE/'review_v7.py')


def deliver():
    review()
    DEST.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(DRAFT/'preview.mp4',PREVIEW)
    assert PREVIEW.read_bytes()==(DRAFT/'preview.mp4').read_bytes()
    print(PREVIEW)


if __name__ == '__main__':
    steps = dict(say=say, audio=audio, art=compile_art, encode=encode, review=review, deliver=deliver)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('steps', nargs='+', choices=list(steps))
    DRAFT.mkdir(parents=True, exist_ok=True)
    (DRAFT/'cues.json').write_text(json.dumps(cues(), indent=2))
    for step in parser.parse_args().steps:
        before = time.monotonic()
        steps[step]()
        print(step,round(time.monotonic()-before,2),'s',flush=True)

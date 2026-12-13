"""Decode the story checkpoint and check its titles, registered cuts and audio."""
import json
import re
import subprocess

import numpy as np

from build_v6 import FF, FPS, HERE, probe, run
from build_v7 import DRAFT, DURATION, cues, voice_cues
from mix_v62 import RATE, SPF, meter, read
from review_v6 import video_packets


def check_text(items):
    swift = (HERE/'intro3d/SecondDot.swift').read_text()
    shared = (HERE/'intro3d/Streams.swift').read_text()
    # Include the shared illustration label, recipient names and live title.
    strings = re.findall(r'"([^"\n]+)"',swift+'\n'+shared)
    strings.extend(c['text'] for c in items)
    text = ' '.join(strings).lower().replace('’', "'")
    banned = ["physical button","only the driver","phone or the internet can't","coercion",
              "parked","sent to emergency services","or phone","first ever","blocks all trackers",
              "instantly","every decision","kernel-verified","safety-certified","can't be done",
              "new address","saturday","21:04"]
    assert not [s for s in banned if s in text]
    assert not re.search(r"\b(he|she|him|his|her|hers)\b",text)
    assert all(c['id'] in (1,2,10) or not re.search(r"\b(you|your)\b",c['text'],re.I)
               for c in items)
    for phrase in ["someone else's phone · carmaker app","last update · thu 18:10",
                   "cut off · retries refused","simulation · a car's trips","who's asking?", "uid 220 · carmaker cloud"]:
        assert phrase in text
    print('Narration and labels passed the v7 exclusions and documentary language checks.')


def soundtrack(movie, items):
    audit = json.loads((DRAFT/'timing.json').read_text())['lines']
    speech, bed, mix = (read(DRAFT/name) for name in ('voice-only.wav','sfx.wav','temp-mix.wav'))
    audio = read(movie)[:len(mix)]
    assert len(speech)==len(bed)==len(mix)==len(audio)==DURATION*RATE
    last = 0
    by_id = {w['id']:w for w in audit}
    for cue,window in zip(voice_cues(),audit,strict=True):
        a,b = window['start'],window['end']
        assert cue['id']==window['id'] and cue['first']*SPF<a<b<cue['end']*SPF
        assert not speech[last:a+480].any() and not speech[b-480:b].any()
        assert np.corrcoef(mix[a:b,0],audio[a:b,0])[0,1]>.97
        np.testing.assert_allclose(mix[a:b]-speech[a:b],bed[a:b]*10**(-6/20),atol=5e-7)
        last = b
    hook = by_id[2]
    rate = len(items[1]['text'].split())*RATE/(hook['end']-hook['start'])
    assert rate<=2.60
    assert by_id[7]['start']<items[7]['first']*SPF<by_id[7]['end']
    assert not speech[last:].any() and not bed[637*SPF:762*SPF].any()
    # The whole dashboard line sits over a sustained chord. Check every
    # 50 ms, including the point where the suspended note resolves.
    close = bed[762*SPF:]
    windows = close[:int(2.50*RATE)].reshape(50,-1,2)
    level = np.sqrt((windows**2).mean(axis=(1,2)))
    assert min(level[3:-4])>.005 and level[-1]<.002
    assert not close[-480:].any()
    print('1b',round(rate,3),'spoken words/s. Dashboard cue',meter(close)[0],'LUFS')
    # Exclude the AAC encoder's short boundary ringing when checking the gap.
    quiet = audio[round(27.28*RATE):round(27.72*RATE)]
    assert np.max(abs(quiet))<.0001
    gap = (by_id[9]['start']-by_id[7]['end'])/RATE
    assert .46<=gap<=.72
    print('Voice gap on the frozen phone',round(gap,3),'s')
    loud,peak = meter(audio)
    print('Decoded review mix',loud,'LUFS',peak,'dBTP')
    assert abs(loud+16)<.6 and peak<-1


def mask(image, rect):
    x,y,w,h = rect
    patch = image[y:y+h,x:x+w]
    rows,cols = np.where(patch>221)
    assert len(rows)>400,rect
    return rows+y,cols+x


def picture(movie, items):
    assert json.loads((DRAFT/'cues.json').read_text())==items
    stream,audio = probe(movie)['streams']
    assert (stream['width'],stream['height'],stream['codec_name'])==(1920,1080,'h264')
    assert all(stream[k]=='bt709' for k in ('color_space','color_transfer','color_primaries'))
    assert audio['codec_name']=='aac' and audio['sample_rate']=='48000' and audio['channels']==2
    assert float(stream['duration'])==float(audio['duration'])==DURATION
    assert [float(packet['pts_time']) for packet in video_packets(movie)]==[n/FPS for n in range(825)]

    # Uncompressed reference frames from the compositor, one per cue.
    mid = [(c['first']+c['end'])//2 for c in items]
    run(DRAFT/'composite',*map(str,mid+[0,282,794]))
    def reference(n):
        raw = subprocess.check_output([*FF,'-i',DRAFT/f'test-{n:03}.png','-pix_fmt','gray','-f','rawvideo','-'])
        return np.frombuffer(raw,np.uint8).reshape(1080,1920)
    label = mask(reference(0),(60,50,480,36))
    source = mask(reference(282),(177,120,1566,44))
    live = mask(reference(794),(422,110,1076,43))
    phone = mask(reference(282),(1310,262,460,53))
    expected = {}
    for c,n in zip(items,mid):
        gate = c['first']<681 and c['end']>447
        top,bottom = (1001,1057) if gate else (971,1039)
        # The backing must clear the entire ledger, including its border.
        safe = 995 if gate else 942
        assert safe < top-1 and bottom+1<1080
        m = mask(reference(n),(110,top,1700,bottom-top))
        expected.update({i:m for i in range(c['first'],c['end'])})

    cmd = [*FF,'-xerror','-i',movie,'-an','-vf','extractplanes=y','-f','rawvideo','-']
    covered, fade = [],[]
    with subprocess.Popen(cmd,stdout=subprocess.PIPE) as proc:
        for n in range(825):
            plane = np.frombuffer(proc.stdout.read(1920*1080),np.uint8).reshape(1080,1920)
            checks = [label if n<762 else live]
            if 232<=n<330:
                checks.append(source)
            if 262<=n<330 or 392<=n<=447:
                checks.append(phone)
            if n in expected:
                checks.append(expected[n])
            for m in checks:
                score = np.mean(plane[m]>168)
                assert score>.94,(n,score)
                covered.append(score)
            if n>=761:
                fade.append(plane[label].mean())
            if n in (329,330):  # Same white centre at the street and on the roof.
                assert plane[331:341,817:827].max()>205
        assert not proc.stdout.read(1)
    assert proc.returncode==0
    assert max(fade[13:])<38
    alpha = (np.array(fade[1:13])-fade[-1])/(fade[0]-fade[-1])
    np.testing.assert_allclose(alpha,1-(np.arange(12)+.5)/12.5,atol=.04)
    print('825 frames,',len(expected),'captioned, minimum type coverage',round(min(covered),4))
    print('Illustration fade, live title, credit and roof registration verified.')


def compare_views(movie):
    # Check actual encoded dot positions, paint on the app card and a dead-still
    # handset beside a moving route. Use RGB to distinguish amber and cyan.
    cmd = [*FF,'-xerror','-i',movie,'-an','-vf','scale=960:540:flags=area,format=rgb24',
           '-f','rawvideo','-']
    frozen = None
    scores = []
    with subprocess.Popen(cmd,stdout=subprocess.PIPE) as decoder:
        for n in range(825):
            rgb = np.frombuffer(decoder.stdout.read(960*540*3),np.uint8).reshape(540,960,3)
            if 262<=n<330:
                # White core of the live amber point on both maps.
                def position(x,y,w,h,main=False):
                    mask = rgb[y:y+h,x:x+w].min(axis=2)>217
                    row,col = np.where(mask)
                    if main:
                        # The Pool caption enters the bottom right of the search
                        # box during the push. Follow the white core diagonally.
                        keep = abs(2*(col+x+row+y)-1167)<38
                        row,col = row[keep],col[keep]
                    assert row.size>=2,n
                    return 2*np.array([x+col.mean()+.5,y+row.mean()+.5])
                a = position(353,153,72,80,main=True)
                b = position(780,231,40,39)
                error = np.linalg.norm(a*472/1250+np.array([1304,553-540*472/1250])-b)
                assert error<4,(n,error)
                scores.append(error)
            if 557<=n<681:
                r,g,b = rgb[370:395,350:485].astype(int).transpose(2,0,1)
                assert ((b>g)&(b>r+45)&(g>r+40)&(g>120)).sum()<8,n
                if n<637:
                    assert ((r>g+25)&(g>b+25)).sum()>24,n
                else:
                    assert ((g>r+45)&(g>b+25)).sum()>30,n
            if 681<=n<762:
                view = rgb[180:374,658:882].astype(float)
                if frozen is None:
                    frozen = view
                assert np.abs(view-frozen).mean()<2,n
                if n==755:
                    r,g,b = rgb[45:190,420:625].astype(int).transpose(2,0,1)
                    assert ((b>r+42)&(g>r+37)&(g>135)).sum()>290
        assert not decoder.stdout.read(1)
    assert decoder.returncode==0
    print('Largest live dot offset',round(max(scores),2),'px. App colours, frozen phone and moving route passed.')


if __name__=='__main__':
    movie = DRAFT/'preview.mp4'
    items = cues()
    check_text(items)
    soundtrack(movie,items)
    picture(movie,items)
    compare_views(movie)

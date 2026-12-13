"""Additional decoded-picture and audio tests invoked by review_v6.py --story."""
import json
import subprocess

import numpy as np

from build_v6 import PREVIEW as ORIGINAL_SFX, SILENT as ORIGINAL
from build_v62 import FF,FPS,SFX,SILENT,STEM,STORY,TEMP,cues
from mix_v62 import RATE,SPF,meter,read


def check_audio(items):
    # Compare decoded AAC with the previous unvoiced mix, including its silent tail.
    assert np.array_equal(read(SFX),read(ORIGINAL_SFX))
    fitted = read(STORY/'voice-only.wav')
    signal = read(STORY/'temp-mix.wav')
    actual = read(TEMP)[:len(signal)]
    fx = read(STEM)
    timings = json.loads((STORY/'timing.json').read_text())['lines']
    assert len(timings)==len(items)
    assert len(fitted)==len(signal)==len(actual)==178*RATE
    last = 0
    correlations = []
    for c,line in zip(items,timings):
        a,b = line['start'],line['end']
        assert line['id']==c['id'] and c['first']*SPF<a<b<c['end']*SPF
        assert not fitted[last:a].any() and not fitted[a:a+480].any() and not fitted[b-480:b].any()
        assert np.max(abs(fitted[a:b]))>.03
        if not c['beat']:
            np.testing.assert_allclose(signal[a:b]-fitted[a:b],fx[a:b]*10**(-6/20),atol=5e-7)
            assert len(c['text'].split())*RATE/(b-a) <= 3.05
        else:
            assert np.array_equal(signal[a:b],fitted[a:b])
        correlations.append(np.corrcoef(actual[a:b,0],signal[a:b,0])[0,1])
        last = b
    assert not fitted[last:].any() and not actual[172*RATE:].any()
    assert min(correlations)>.97
    for tag,x in [('voice',fitted),('decoded preview',actual)]:
        level,peak = meter(x)
        print(tag,level,'LUFS',peak,'dBTP',flush=True)
        assert abs(level+16)<.6 and peak<-1 and np.max(abs(x))<1
    print('All speech inside cue windows, ducking verified. Lowest AAC correlation',
          round(min(correlations),4),flush=True)


# Protected full-width regions in design pixels. The v4 evidence layout bounds
# all capture crops at 920, including the console, tamper and synthetic panels.
PROTECTED = [
    (0,613,0,96,'illustration and fade'),
    (147,281,118,180,'NYT source'),
    (130,285,180,952,'car labels and port callout'),
    (345,600,0,625,'guardian and mode'),
    (345,600,625,868,'verdict cards'),
    (345,600,921,995,'signed receipts'),
    (600,675,0,922,'live title, surround and recipient row'),
    (675,4300,0,920,'capture, console and annotations'),
    (4300,4450,0,1080,'end card'),
]


def caption_mask(c):
    # Measure the actual type and backing, not just the subtitle baseline.
    path = STORY/f"sub-{c['id']:02}.png"
    raw = subprocess.check_output([*FF,'-i',path,'-vf','scale=1920:1080:flags=area,format=rgba',
                                   '-f','rawvideo','-'])
    image = np.frombuffer(raw,dtype=np.uint8).reshape(1080,1920,4)
    occupied = np.flatnonzero(image[:,:,3].max(axis=1)>10)
    top,bottom = int(occupied[0]),int(occupied[-1])+1
    assert 720<=top<bottom<=1080
    for start,end,y0,y1,name in PROTECTED:
        if c['first']<end and c['end']>start:
            assert top>=y1 or bottom<=y0,(name,c['id'],top,bottom,y0,y1)
    lines = image[900:]
    strokes = (lines[:,:,1]>226)&(lines[:,:,3]>240)
    assert strokes.sum()>1000
    return np.flatnonzero(strokes)


def check_subtitles(items):
    assert items==json.loads((STORY/'cues.json').read_text())
    masks = {c['id']:caption_mask(c) for c in items}
    expected = {n:c['id'] for c in items for n in range(c['first'],c['end'])}
    cmd = [*FF,'-xerror','-i',SILENT,'-an','-vf',
        'crop=3840:360:0:1800,scale=1920:180:flags=area,format=yuv420p,extractplanes=y','-f','rawvideo','-']
    weakest = 1
    with subprocess.Popen(cmd,stdout=subprocess.PIPE) as decoder:
        for n in range(4450):
            buf = decoder.stdout.read(1920*180)
            assert len(buf)==1920*180,n
            if n in expected:
                core = np.frombuffer(buf,dtype=np.uint8)[masks[expected[n]]]
                score = np.mean(core>169)
                assert score>.95,(n,expected[n],score)
                weakest = min(weakest,score)
    assert decoder.returncode==0
    print(len(items),'subtitles;',len(expected),'captioned frames. Minimum stroke coverage',
          round(weakest,4),'and zero evidence overlaps.',flush=True)


def check_registration():
    # Check all re-encoded frames, excluding only the two changed type regions.
    # The intervening 3,475 packets are checked bit-for-bit by review_v6.
    def sample(movie,start,count):
        raw = subprocess.check_output([*FF,'-xerror','-ss',str(start/FPS),'-i',movie,'-an',
              '-frames:v',str(count),'-vf','scale=480:270:flags=area,format=yuv420p,extractplanes=y','-f','rawvideo','-'])
        return np.frombuffer(raw,dtype=np.uint8).reshape(count,270,480)
    lowest = 100
    for first,count in [(0,675),(4150,300)]:
        a,b = (sample(movie,first,count) for movie in (ORIGINAL,SILENT))
        for i in range(count):
            n = i+first
            delta = a[i].astype(float)-b[i]
            if 147<=n<281:
                delta[28:46]=0
            if n<675 or 4150<=n<4300:
                delta[242 if n<675 else 234:]=0
            value = 10*np.log10(255**2/max(1e-6,np.mean(delta**2)))
            assert value>37,(n,value)
            lowest = min(lowest,value)
    print('Minimum registered luma PSNR',round(lowest,2),'dB',flush=True)


if __name__=='__main__':
    items = cues()
    check_audio(items)
    check_subtitles(items)
    check_registration()

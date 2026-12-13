"""Read the ten MP3s once at native speed. No trimming or gap manipulation."""
import json
import subprocess

import numpy as np

from build_v6 import FF
from mix_v62 import PCM, RATE, meter, write
from mix_v7 import effects
from timeline_v72 import BODY, CHECK, END, LIVE, PHRASES, STARTS, digest, source


def dialogue(i):
    data = subprocess.check_output([*FF,'-i',source(i),'-af','highpass=f=80:p=1',
                                    '-ac','1','-ar',str(RATE),'-f','f32le','-'])
    return np.frombuffer(data,'<f4')


def pauses(mono):
    # Compare a 5 ms RMS envelope with the marked clause boundaries.
    samples = RATE // 200
    data = mono[:len(mono)//samples*samples].reshape(-1,samples)
    power = np.mean(data**2,axis=1)
    active = np.flatnonzero(power>10**(-53/10))
    edges = np.flatnonzero(np.diff(active)>20)
    return dict(first=active[0].item()/200,last=(active[-1].item()+1)/200,
                quiet=[[(a.item()+1)/200,b.item()/200] for a,b in zip(active[edges],active[edges+1])])


def limit(track, gain):
    # Oversample just the peak stage. Compensate lookahead so sample zero
    # remains aligned. Disable alimiter's automatic gain compensation.
    graph = ('aresample=192000,alimiter=attack=5:release=90:level=false:'
             'latency=true:limit=0.78,aresample=48000')
    data = subprocess.check_output([*FF,*PCM,'-i','-','-af',graph,*PCM,'-'],
                                    input=(track*gain).astype('<f4').tobytes())
    limited = np.frombuffer(data,'<f4').reshape(-1,2)
    assert len(limited)==len(track), (len(limited),len(track))
    return limited


def bed():
    track = effects(duration=BODY, roof=10.08, gate=17.52, mute=26.64, live=LIVE,
                    attacks=(.44,4.08,4.96,6.44,8.68,12.64,22.04,24.80))
    # One sidechain envelope for both channels. Bridge syllables within each
    # phrase, begin ducking before the attack, release into actual pauses.
    envelope = np.ones(len(track),np.float32)
    for i in (0,1):
        for a,b,_ in PHRASES[i]:
            first,end = round((STARTS[i]+a)*RATE),round((STARTS[i]+b)*RATE)
            j = np.arange(max(0,first-3840),min(len(track),end+9600))
            f = np.clip(np.minimum((j-first+3840)/3840,(end+9600-j)/9600),0,1)
            envelope[j] = np.minimum(envelope[j],10**(-9*f*f*(3-2*f)/20))
    write(CHECK/'effects.wav',track)
    return track*envelope[:,None]


def mix():
    audit=[]
    samples=round(END*RATE)
    dialogue_track=np.zeros((samples,2),np.float32)
    previous=0
    for i, second in enumerate(STARTS):
        mono=dialogue(i)
        envelope=pauses(mono)
        start=round(RATE*second)
        stop=start+len(mono)
        assert previous<=start and stop<=samples
        previous=stop
        stereo=mono[:,None].repeat(2,axis=1)
        loud,peak=meter(stereo)
        dialogue_track[start:stop]=stereo*10**((-16-loud)/20)
        info=dict(clip=source(i).name,sha256=digest(source(i)),start=start,end=stop,
                  envelope=envelope,input_lufs=loud,input_peak=peak)
        onset=second+envelope['first']
        last=second+envelope['last']
        if i:
            gap=onset-audit[-1]['last']
            assert .30<=gap<=.50, (i,gap)
        audit.append(dict(info,onset=onset,last=last))
        print(i, onset, last, loud, peak,flush=True)
    assert LIVE==STARTS[1] and END-audit[-1]['last']>=3
    # Match section loudness, then measure the entire stem after limiting.
    gain = 10**((-16-meter(dialogue_track)[0])/20)
    for _ in range(3):
        voice=limit(dialogue_track,gain)
        loud,tp=meter(voice)
        if abs(loud+16)<=.10:
            break
        gain*=10**((-16-loud)/20)
    assert abs(loud+16)<=.15 and tp<=-1.5, (loud,tp)
    write(CHECK/'voice.wav',voice)
    effects_track=bed()
    mix=voice.copy()
    mix[:len(effects_track)]+=effects_track
    mixed=meter(mix)
    assert abs(mixed[0]+16)<=.25 and mixed[1]<=-1.5, mixed
    print('Dialogue',loud,tp,'mix',mixed,flush=True)
    write(CHECK/'mix.wav',mix)
    (CHECK/'audio.json').write_text(json.dumps(dict(clips=audit,voice=[loud,tp],
        mix=mixed,master_gain=float(gain)),indent=2))

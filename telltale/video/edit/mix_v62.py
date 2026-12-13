"""Fit local Samantha takes and print an audited, review-only stereo mix."""
import json
import re
import subprocess

import numpy as np

from build_v62 import FF,FPS,STEM,STORY,VOICE,cues

RATE = 48000
SPF = RATE//FPS
PCM = ['-f','f32le','-ar',str(RATE),'-ac','2']


def read(path):
    data = subprocess.check_output([*FF,'-i',path,*PCM,'-'])
    return np.frombuffer(data,dtype='<f4').reshape(-1,2)


def write(path,stereo):
    subprocess.run([*FF,*PCM,'-i','-','-c:a','pcm_s24le',path],
                   input=stereo.astype('<f4').tobytes(),check=True)


def meter(stereo):
    result = subprocess.run(['ffmpeg','-hide_banner','-nostats',*PCM,'-i','-',
        '-af','ebur128=peak=true','-f','null','-'], input=stereo.astype('<f4').tobytes(),
        stderr=subprocess.PIPE,check=True).stderr.decode().split('Summary:')[-1]
    return tuple(float(re.search(name+r':\s*(-?[.0-9]+)',result).group(1))
                 for name in ('I','Peak'))


def fit(cue, directory=VOICE):
    # Silence beyond both ends protects consonants from atempo's windowing.
    source = read(directory/f"{cue['id']:02}.aiff")
    available = (cue['end']-cue['first'])*SPF
    target = available-int(.122*RATE)
    floor = .80 if not cue['beat'] else .88
    speed = max(floor,len(source)/target)
    for _ in range(5):
        padded = np.pad(source,((4800,4800),(0,0)))
        data = subprocess.check_output([*FF,*PCM,'-i','-','-af',f'atempo={speed:.7f}',*PCM,'-'],
                                       input=padded.tobytes())
        fitted = np.frombuffer(data,dtype='<f4').reshape(-1,2)
        active = np.flatnonzero(abs(fitted[:,0])>1e-5)
        # Only remove digital silence and leave 15 ms of guard at each end.
        assert active[0]>720 and active[-1]+721<len(fitted)
        take = fitted[active[0]-720:active[-1]+721]
        if len(take)<=available-2*1440:
            break
        speed *= len(take)/target
    assert len(take)<=available-2*1440 and .78<speed<1.3,(cue,speed)
    level,_ = meter(take)
    take = take*10**((-15.5-level)/20)
    headroom = available-len(take)
    delay = min(headroom//2,int(RATE*.25))
    if cue['beat']==3 and cue['text'].startswith('Even the connection'):  # Begin the first clause closer to the following retry clause.
        delay = int(.69*headroom)
    return take,delay,speed


def soft_peak(signal):
    # Preserve normal speech. Bend only the loudest transients below full scale.
    x = np.maximum(np.abs(signal)-.52,0)
    return np.where(x>0,np.sign(signal)*(.52+.21*np.tanh(x/.21)),signal)


def mix(items, story, stem, seconds):
    voice = np.zeros((seconds*RATE,2),np.float32)
    bed = read(stem)
    gain = np.ones(len(bed),np.float32)
    results = []
    for cue in items:
        take,delay,speed = fit(cue,story/'voice')
        start = cue['first']*SPF+delay
        end = start+len(take)
        assert cue['first']*SPF < start < end < cue['end']*SPF
        voice[start:end]=take
        if not cue['beat']:
            # Six additional dB of attenuation while the voice is present.
            a,b = start-int(.068*RATE),end+int(.16*RATE)
            index = np.arange(max(0,a),min(b,len(bed)))
            f = np.clip(np.minimum((index-a)/(start-a),(b-index)/(b-end)),0,1)
            gain[index] = np.minimum(gain[index],10**(-6*f*f*(3-2*f)/20))
        results.append(dict(id=cue['id'],start=start,end=end,tempo=speed))
        print(f"{cue['id']:02} {start/RATE:7.3f} {end/RATE:7.3f} s  {speed:.3f}x",flush=True)
    voice = soft_peak(voice)
    voice = soft_peak(voice * 10**((-16-meter(voice)[0])/20))
    mix = voice.copy()
    mix[:len(bed)] += gain[:,None]*bed
    speech_i,speech_peak = meter(voice)
    mix_i,mix_peak = meter(mix)
    assert abs(speech_i+16)<.6 and abs(mix_i+16)<.6 and max(speech_peak,mix_peak)<-1
    write(story/'voice-only.wav',voice)
    write(story/'temp-mix.wav',mix)
    audit = dict(speech_lufs=speech_i,speech_dbtp=speech_peak,mix_lufs=mix_i,mix_dbtp=mix_peak)
    print(audit)
    (story/'timing.json').write_text(json.dumps(dict(audit,lines=results),indent=2))


if __name__=='__main__':
    mix(cues(),STORY,STEM,178)

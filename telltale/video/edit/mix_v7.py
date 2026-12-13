"""Lay the v6 road and latch under a new set of paired location notes."""
import numpy as np

from build_v6 import STEM
from build_v7 import DRAFT, DURATION, voice_cues
from mix_v62 import RATE, meter, mix, read, write


def resolution():
    # One attack at the dashboard cut. Hold D and A while the upper voice
    # resolves from G to F sharp. Keep the location pings out of the chord.
    x = np.arange(round((DURATION-30.48)*RATE))/RATE
    def ease(a,b):
        u = np.clip((x-a)/(b-a),0,1)
        return u*u*(3-2*u)
    def tone(hz):
        phase = 2*np.pi*hz*x[:,None]+np.sin(.8*x[:,None])*np.array([-.17,.17])
        return np.sin(phase)+.14*np.sin(2*phase)+.032*np.sin(3*phase)
    change = ease(.82,1.46)[:,None]
    pad = .8*tone(146.832)+.46*tone(220)+.27*tone(293.665)
    pad += .34*((1-change)*tone(392)+change*tone(369.994))
    pad *= (ease(0,.24)*(1-ease(1.98,2.50)))[:,None]
    return pad*10**((-28-meter(pad)[0])/20)


def effects(*, duration=DURATION, roof=13.20, gate=18.40, mute=25.48, live=30.48,
            attacks=(.44,5.12,7.88,10.56,12.20,15.84,22.04,24.52)):
    time = np.arange(round(duration*RATE))/RATE
    old = read(STEM)

    def fade(in_at,out_at):
        u = np.clip((time-in_at)/(out_at-in_at),0,1)
        return (u*u*(3-2*u))[:,None]

    def region(src,dst,length):
        n = round(length*RATE)
        a,b = round(src*RATE),round(dst*RATE)
        clip = np.zeros((len(time),2))
        clip[b:b+n] = old[a:a+n]
        return clip

    # A stable low D, distant road wash, and a nearer vehicle at the reveal.
    # Place the v6 stem by the latch. Leave its pitch and decay intact.
    latch=mute-9
    near=roof-.69
    stem = region(0,0,5.4)*(1-fade(3.8,5.4))*.71
    stem += region(0,near,5.46)*(1-fade(near+3.85,near+5.46))*1.28
    stem += region(11.24,latch,10.32)*fade(latch,latch+1.5)*1.6
    harmonics = np.stack([np.sin(2*np.pi*freq*time) for freq in (146.83,146.96)],axis=1)
    pad = .0048*harmonics + .0056*np.cos(2*np.pi*73.42*time)[:,None]
    pad += .0027*fade(roof-6.78,roof-3.46)*np.cos(2*np.pi*155.56*time)[:,None]
    stem += pad*fade(0,1.2)*(1-fade(roof-.50,max(roof+2.22,gate-2.98)))
    # The two images pulse at the same instant. One attack, two positions
    # in the stereo field. The second screen has no independent delay.
    home,pool,hold,first,second,app,receipt,mode=attacks
    for at,freq,pan,level in [(home,587.33,-.28,.9), (pool,659.26,-.17,.94),
                              (hold,659.26,-.14,.63),
                              (first,659.26,-.30,.65), (first,659.26,.68,.48),
                              (second,659.26,-.30,.65), (second,659.26,.68,.48),
                              (roof,293.66,0,.72), (app,659.26,.44,.66),
                              (receipt,587.33,-.14,.55), (mode,587.33,.18,.6)]:
        x = np.maximum(0,time-at)
        note = sum(amp*np.sin(2*np.pi*freq*partial*x)*np.exp(-x/decay)
                   for partial,amp,decay in [(1,1,.36),(1.501,.39,.23),(3.018,.13,.09)])
        stem += .056*level*fade(at,at+.014)*note[:,None]*np.array([1-pan*.55,1+pan*.55])
    stem *= 1-fade(mute-.04,mute)
    stem *= 10**((-33-meter(stem)[0])/20)
    assert not stem[round(mute*RATE):].any()
    stem[round(live*RATE):] = resolution()
    print('Effects',meter(stem))
    return stem


if __name__=='__main__':
    path = DRAFT/'sfx.wav'
    write(path,effects())
    mix(voice_cues(),DRAFT,path,DURATION)

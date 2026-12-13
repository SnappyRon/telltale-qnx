"""Foley and score for the opening. Run with Blender's bundled Python and NumPy."""
import sys
from pathlib import Path
import wave

import numpy as np

SR = 48000
N = 27*SR
rng = np.random.default_rng(26153)
t = np.arange(N)/SR
pi = np.pi


def rise(start, end):
    x = np.clip((t-start)/(end-start),0,1)
    return x*x*(3-2*x)


def noise(lo, hi):
    f = np.fft.rfftfreq(N,1/SR)
    eq = (1-1/(1+(f/lo)**4))/(1+(f/hi)**4)
    sig = np.fft.irfft(np.fft.rfft(rng.standard_normal(N))*eq)
    return sig/sig.std()


def resonator(at, freq, decay, attack, slope=0):
    x = np.maximum(t-at,0)
    return rise(at,at+attack)*np.sin(2*pi*x*(freq+slope*x))*np.exp(-x/decay)


def transients():
    # Scattered drops, damped stochastic contacts with slightly pitched tails.
    a = np.zeros_like(t)
    x = np.arange(3600)/SR
    for at in rng.uniform(.09,11.7,235):
        j = int(at*SR)
        freq = rng.uniform(1170,3840)
        grain = np.sin(2*pi*x*freq*(1+4.75*x)) + 0.66*rng.normal(size=x.size)
        env = np.exp(-x/rng.uniform(.0017,.007))*(1-np.exp(-x/.0004))
        a[j:j+x.size] += grain*env*rng.uniform(.02,.28)
    return a


def stereo():
    wind = noise(68,292)
    # Slight beating in the far field, centered and mono-compatible.
    bed = .18*wind + .216*np.sin(2*pi*73.416*t+.062*np.sin(2*pi*.4*t))
    bed += .095*np.sin(2*pi*110*t+.16*np.cos(2*pi*.11*t))
    bed *= (.83+.13*np.sin(t*.68))*(1-.36*rise(19.8,20.28))
    ping = .86*resonator(5.88,587.33,.41,.019)+.36*resonator(5.884,881.66,.28,.013)
    ping += .137*resonator(5.89,1777.4,.095,.008)
    # Two shallow pitch curves meet at D3 as the gate resolves.
    drift = rise(11.42,13.93)*(1-rise(15.19,16.54))
    funnel = .147*drift*(np.sin(2*pi*(146.832*t+.613*(t-15.3)**2))+
                         np.sin(2*pi*(146.832*t-.831*(t-15.3)**2)))
    latch = 1.15*resonator(20.234,199,.039,.003,-520)+.57*resonator(20.249,103,.055,.004)
    latch += .27*noise(440,2720)*rise(20.235,20.242)*(1-rise(20.245,20.286))
    tracks = []
    for pan in [-1,1]:
        rain = (.073*noise(431,5100)+transients())*(1-rise(9.22,13.46))
        tyre = .158*noise(281,1720)*(1-rise(2.74,5.46))
        road = rain + tyre + .109*noise(79,320)
        air = noise(120,715)*(.121*drift+.037)
        air *= 1-.8*rise(20.16,20.24)
        echo = .149*resonator(5.95+pan*.014,588.21+pan*.36,.45,.037)
        tracks.append(road+bed+air+ping+echo+funnel+latch)
    return np.stack(tracks,axis=1)*(rise(0,.94)*(1-rise(23.48,26.69)))[:,None]


def write_pcm(path,signal):
    # Preserve stereo, including inter-channel level differences.
    pcm = np.rint(signal*(2**23-1)).astype('<i4')
    assert np.abs(pcm).max() < 2**23
    raw = pcm.view(np.uint8).reshape(-1,4)[:,:3].tobytes()
    with wave.open(str(path),'wb') as f:
        f.setparams((2,3,SR,0,'NONE','NONE'))
        f.writeframes(raw)


if __name__ == '__main__':
    write_pcm(Path(sys.argv[1]),stereo()*10**(-32/20))

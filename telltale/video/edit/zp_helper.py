#!/usr/bin/env python3
"""Smoothstep + log-space zoompan filter generator (VIDEO-REVIEW-v2.md §A7).

Usage:
  zp_helper.py '<json_spec>'

json_spec:
  {
    "fps": 25,
    "start": [0, 0, 1920],           # optional initial (x, y, w); default [0, 0, 1920]
    "kf": [                          # list of [t_start, dur, [x, y, w]]
      [3.5, 0.5, [500, 330, 1120]],
      [7.4, 0.6, [1000, 70, 920]]
    ]
  }
"""

import json
import sys


def zp(kf, start=(0, 0, 1920), fps=25):
    T = f"(on/{fps})"

    def seg(v0, v1, t0, d, log=False):
        if v0 == v1:
            return str(v0)
        p = f"clip(({T}-{t0})/{d},0,1)"
        e = f"({p}*{p}*(3-2*{p}))"
        if log:
            return f"({v0}*pow({v1}/{v0},{e}))"
        return f"({v0}+({v1}-{v0})*{e})"

    def build(i, log=False):
        prev = start[i]
        parts = []
        for t0, d, r in kf:
            parts.append((t0, d, prev, r[i]))
            prev = r[i]
        expr = str(prev)
        for t0, d, a, b in reversed(parts):
            expr = f"if(lt({T},{t0}),{a},if(lt({T},{t0 + d}),{seg(a, b, t0, d, log)},{expr}))"
        return expr

    W = build(2, log=True)
    return (
        f"scale=3840:2160:flags=lanczos,zoompan="
        f"z='1920/({W})':x='2*({build(0)})':y='2*({build(1)})'"
        f":d=1:s=1920x1080:fps={fps}"
    )


def main():
    spec = json.loads(sys.argv[1])
    fps = spec.get("fps", 25)
    start = tuple(spec.get("start", [0, 0, 1920]))
    kf = [(float(k[0]), float(k[1]), tuple(k[2])) for k in spec.get("kf", [])]
    print(zp(kf, start=start, fps=fps))


if __name__ == "__main__":
    main()

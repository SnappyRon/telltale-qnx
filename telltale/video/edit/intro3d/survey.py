"""Fictional street coordinates and the two drives. No renderer required."""
from math import hypot, sin
import json


def xy(u, v):
    return (u+.17*(v-540), v-.20*(u-900))


def river(x):
    return 961-.00057*(x-300)**2+19*sin(x*.012)


def navigation(folder):
    # Radius the corners before sampling by distance in the compositor.
    def road_path(nodes):
        pts=[nodes[0]]
        for a,b,c in zip(nodes,nodes[1:],nodes[2:]):
            def tangent(q):
                r=19/hypot(q[0]-b[0],q[1]-b[1])
                return [p+(s-p)*r for p,s in zip(b,q)]
            start,end=tangent(a),tangent(c)
            for j in range(17):
                u=j/16
                pts.append([(1-u)**2*s+2*(1-u)*u*p+u*u*e for s,p,e in zip(start,b,end)])
        pts.append(nodes[-1])
        return [xy(*pt) for pt in pts]
    home,pool,turn,door=(395,640),(695,450),(966,332),(858,332)
    paths=[[(120,785),(235,785),(235,640),home],
           [home,(555,640),(555,450),pool],
           [pool,(1015,450),(1015,332),turn],
           [turn,door],
           [door,(695,332),(695,160),(502,160)]]
    (folder/'route.json').write_text(json.dumps([road_path(r) for r in paths]))

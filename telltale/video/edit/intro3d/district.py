"""A fictional river district for the two views. One orthographic night plate.

The roads and navigation path share a survey grid. All geometry is generated
here, including the stepped roofs, terraces, pool, bridges and quay lights.
"""
from math import cos, sin, hypot
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from survey import navigation, river, xy
from cinema import camera, grain, light, mat, mesh, render, setup

folder = Path(__file__).resolve().parents[1] / 'out/v7/animatic'
rng = Random(7712)
tilt = .31
units = .2
pitch = cos(tilt)
batches = {}


def xyz(u, v, z):
    x, y = xy(u, v)
    return ((x-960)*units, (540-y)*units/pitch, z*units)


def solid(material, xy4, low, high):
    verts, faces = batches.setdefault(material, ([], []))
    off = len(verts)
    # The survey coordinates have +v down. Reverse their winding on the top face.
    verts.extend(xyz(a, b, z) for z in (low, high) for a,b in xy4)
    faces.extend([(off,off+1,off+2,off+3),(off+7,off+6,off+5,off+4)])
    for j in range(4):
        a,b = off+j,off+(j+1)%4
        faces.append((a,a+4,b+4,b))


def block(m,x,y,w,d,z,h):
    solid(m, [(x+i*w/2,y+j*d/2) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))], z,z+h)


def line(m,a,b,w,z,h=.18):
    dx,dy = b[0]-a[0], b[1]-a[1]
    size = hypot(dx,dy)
    x,y = -dy*w/(2*size), dx*w/(2*size)
    solid(m,[(a[0]-x,a[1]-y),(b[0]-x,b[1]-y),(b[0]+x,b[1]+y),(a[0]+x,a[1]+y)],z,z+h)


def building(x,y,w,d):
    # Warm terraces give way to taller, cooler roofs outside the story area.
    h = rng.uniform(7,30)
    if x>1100 or y<200 or x<280:
        h *= rng.choice([1,1.3,2.1,2.7])
    roof = rng.choice(roofs)
    block(side,x,y,w,d,1,h)
    block(roof,x,y,w+.6,d+.6,1+h,.9)
    block(roof,x-w*.18,y-d*.15,w*.5,d*.35,h+2,2)
    if w>16:
        block(rng.choice(roofs),x+w*.22,y+d*.21,w*.21,d*.23,h+2,1.8)
        block(metal,x,y-d/2,w,.65,h+2,.42)
    for j in range(3,int(h),6):
        start = rng.randrange(1,5)
        for i in range(start,int(w-2),5):
            if rng.random()<.29:
                block(rng.choice(windows),x-w/2+i,y+d/2,2.9,.3,j,2.75)


def quarter(x0,x1,y0,y1):
    for x in range(x0+9,x1-6,8):
        for y in range(y0+9,y1-6,8):
            if abs(y-river(x))>87:
                block(land,x,y,8.05,8.05,-.1,1.05)
    x,y=(x0+x1)/2,(y0+y1)/2
    if (x0,y0)==(555,450):
        # The local pool. Five cold lanes, a timber deck, a low bathhouse.
        block(deck,x,y,89,59,1,.7)
        block(basin,x,y,75,42,1.8,.4)
        for i in range(-2,3):
            block(side,x,y+i*7.8,70,.85,2.25,.15)
        building(x,y+37,87,12)
        return
    cols,rows=rng.choice([2,3,4]),rng.choice([2,3])
    w,d=(x1-x0-24)/cols,(y1-y0-24)/rows
    for i in range(cols):
        for j in range(rows):
            a,b=x0+12+(i+.5)*w, y0+12+(j+.5)*d
            if abs(b-river(a))<102+.48*(w+d) or rng.random()<.12:
                continue
            building(a,b,w*rng.uniform(.68,.95),d*rng.uniform(.64,.95))


def street(a,b,bridge):
    dx,dy=b[0]-a[0],b[1]-a[1]
    n=int(hypot(dx,dy)/12)
    def loc(t,s=0):
        return (a[0]+dx*t+(s if dy else 0), a[1]+dy*t+(s if dx else 0))
    for k in range(n):
        u,v=loc((k+.5)/n)
        distance=abs(v-river(u))
        if distance<82 and not bridge:
            continue
        if distance<90:
            line(land,loc(k/n),loc((k+1)/n),18,.4,1.1)
        if not k:
            continue
        if k%2==0 and k<n-1:
            lit=rng.choice([sodium,sodium,porcelain])
            for s in [-7,7]:
                a1,b1=loc(k/n,s)
                block(lit,a1,b1,1.42,1.42,1.6,1.3)
        line(stripe,loc(k/n),loc((k+.36)/n),.58,1.62)
        if rng.random()<.17:
            s=rng.choice([-3.2,3.2])
            line(rng.choice([sodium,porcelain]),loc(k/n,s),loc((k+.31)/n,s),.97,1.67)


def city():
    block(road,930,550,3050,2280,-9,9)
    for x in range(-400,2390,8):
        v,w=river(x),river(x+8)
        solid(water,[(x,v-84),(x+8,w-84),(x+8,w+84),(x,v+84)],.02,.26)
        for s in (-1,1):
            edge=84*s
            line(metal,(x,v+edge),(x+8,w+edge),3,.35,.36)
            if x%24==0:
                block(sodium,x,v+edge,1.52,1.52,1,1.5)
    xs=[-340,-155,-20,103,235,395,555,695,860,1015,1160,1310,1455,1594,1734,1890,2085,2290]
    ys=[-460,-292,-116,20,160,332,450,552,640,785,901,1035,1168,1315,1460]
    for i,j in zip(xs,xs[1:]):
        for v,w in zip(ys,ys[1:]):
            quarter(i,j,v,w)
            street((i,v),(j,v),v in (332,640))
            street((i,v),(i,w),i in (395,860,1455))
    for m,(verts,faces) in batches.items():
        mesh(m.name,verts,faces,m)


if __name__=='__main__':
    scene=setup(1600,6,.24)
    scene.cycles.max_bounces=2
    scene.cycles.sample_clamp_indirect=2
    scene.world.color=(.041,.072,.131)
    cam=camera((0,-290*sin(tilt),290*cos(tilt)),(0,0,0),65)
    cam.data.type='ORTHO'
    cam.data.ortho_scale=1920*units
    cam.data.dof.use_dof=False
    cam.data.clip_end=800
    road=mat('Rain on asphalt',(.038,.059,.082),.31,.14)
    land=mat('Sidewalks',(.081,.096,.115),.62)
    stripe=mat('Dividers',(.25,.23,.197),.47)
    metal=mat('Flashing',(.165,.193,.223),.42,.16)
    water=grain(mat('Inlet',(.007,.038,.069),.28,.36),1.27,.016,
                (.002,.009,.021),(.018,.072,.122),(1.4,4.3,.97))
    deck=mat('Timber',(.174,.105,.053),.51)
    basin=mat('Swimming lanes',(.039,.267,.413),.22,emit=.33)
    side=mat('Graphite walls',(.029,.039,.062),.47)
    roofs=[mat('Roof',t,.51,.16) for t in [(.082,.10,.144),(.11,.139,.167),
                                           (.056,.072,.103),(.161,.159,.163)]]
    windows=[mat('Apartment',c,.46,emit=e) for c,e in [
        ((1,.415,.101),1.66),((1,.67,.321),.73),((.43,.62,1),.81)]]
    sodium=mat('Sodium',(1,.429,.112),.34,emit=5.2)
    porcelain=mat('Mercury',(.396,.659,1),.31,emit=3.6)
    city()
    light((-85,126,135),(0,0,0),152000,(.42,.659,1),169,84)
    light((5,-110,91),(-72,-23,0),34900,(1,.55,.24),93,38)
    light((144,12,95),(108,0,0),65000,(.36,.62,1),68,52)
    scene.render.film_transparent=False
    folder.mkdir(parents=True,exist_ok=True)
    navigation(folder)
    render(scene,folder/'district.png')

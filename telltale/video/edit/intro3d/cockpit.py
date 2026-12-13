"""Procedural cockpit and optical section. Still and recorded camera paths."""
import json
import random
import sys
from math import cos, sin, pi, tau, sqrt, radians, exp
from pathlib import Path
from time import monotonic

import bpy
from mathutils import Vector, Euler

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cinema import OUT, aim, box, camera, grain, light, mat, mesh, obj, render, setup, sweep, tube

ROOT = OUT.parent / 'v8' / 'style'
SCREEN = json.loads((ROOT/'screen.json').read_text())
rng = random.Random(807)
V = Vector


def ellipse(at, radii, m, parent=None, n=32):
    x,y,z = radii
    sections = []
    for i in range(n//2+1):
        a = (i*2/n-.5)*pi
        sections.append([(x*cos(a)*cos(tau*j/n),y*cos(a)*sin(tau*j/n),z*sin(a)) for j in range(n)])
    ob = sweep(m.name,sections,m,parent,True)
    ob.location = at
    return ob


def rounded(w,h,r,n=12):
    pts = []
    for a,b,k in [(1,1,0),(-1,1,1),(-1,-1,2),(1,-1,3)]:
        for i in range(n+1):
            t = (k+i/n)*pi/2
            pts.append((a*(w/2-r)+r*cos(t),b*(h/2-r)+r*sin(t)))
    return pts


def panel(parent, at, w,h,r, depth, m, bevel=.0008):
    # Extruded along Y, separate plan radius and polished edge roll.
    contour=rounded(w,h,r)
    n=len(contour)
    v=[(x,d,z) for d in (-depth/2,depth/2) for x,z in contour]
    f=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    f.extend((i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n))
    return mesh(m.name,v,f,m,parent,at,min(depth*.44,bevel))


def texture(name, radiance, rough=.17, spec=.21):
    m = mat(name,(.002,.003,.005),rough)
    t=m.node_tree
    bs=t.nodes.get('Principled BSDF')
    bs.inputs['Specular IOR Level'].default_value=spec
    img=t.nodes.new('ShaderNodeTexImage')
    img.image=bpy.data.images.load(str(ROOT/(name+'.png')),check_existing=True)
    img.extension='EXTEND'
    t.links.new(img.outputs['Color'],bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value=radiance
    return m


def display(parent, at, w,h, r, m, crop=(0,0,1,1)):
    rim=rounded(w,h,r)
    ob=mesh(m.name,[(x,0,z) for x,z in rim],[tuple(range(len(rim)))],m,parent,at)
    uv=ob.data.uv_layers.new()
    l,b,right,top=crop
    for i,(x,z) in enumerate(rim):
        uv.data[i].uv=(l+(right-l)*(.5+x/w),b+(top-b)*(.5+z/h))
    return ob


def group(name, pos, parent=None, slope=0):
    ob=obj(name,at=pos,parent=parent)
    ob.rotation_euler.x=radians(slope)
    return ob


def sample(knots,n=9):
    # Interpolating curves for the padded sections and panel seams.
    knots=[V(p) for p in knots]
    ps=[knots[0],*knots,knots[-1]]
    result=[]
    for a,b,c,d in zip(ps,ps[1:],ps[2:],ps[3:]):
        for j in range(n):
            t=j/n
            result.append(b+0.5*t*((c-a)+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))))
    return result+[knots[-1]]


def seam(path, radius, m, parent=None, pitch=.0048):
    points=sample(path,10)
    # Use a single curve datablock for the row of lockstitches.
    data=bpy.data.curves.new('Topstitch','CURVE')
    data.dimensions='3D'
    data.bevel_depth=radius
    data.bevel_resolution=1
    old=points[0]
    for end in points[1:]:
        while (end-old).length>=pitch:
            d=(end-old).normalized()*pitch
            line=data.splines.new('POLY')
            line.points.add(1)
            line.points[0].co=(*old,1)
            line.points[1].co=(*(old+.72*d),1)
            old+=d
    obj('Thread',data,parent=parent,material=m)


def materials():
    global leather, stitched, bezel, satin, trim, suede, piano, alu, coke, led, ice, veneer
    leather=grain(mat('Nappa',(.024,.022,.021),.52,coat=.04),798,.00024,
                  (.009,.008,.008),(.046,.043,.042))
    suede=grain(mat('Graphite microsuede',(.03,)*3,.71),1100,.00017,
                (.011,.013,.016),(.046,.052,.059))
    stitched=mat('Stone grey thread',(.31,.272,.218),.68)
    bezel=mat('Smoked bezel',(.012,.014,.016),.19,.6,coat=.38)
    satin=grain(mat('Scotch-brushed aluminium',(.29,)*3,.29,.87),148,.000045,
                (.13,.134,.139),(.51,.50,.475),(.32,6,35))
    trim=mat('Turned bright edge',(.52,.54,.57),.16,.93)
    alu=mat('Gunmetal',(.075,.078,.083),.295,.86)
    piano=mat('Piano black',(.004,.005,.006),.14,.32,coat=.56)
    coke=mat('Moulded polymer',(.009,.011,.013),.47)
    veneer=grain(mat('Ebonised ash',(.05,.032,.018),.46,.11,coat=.19),
                 18,.00024,(.009,.006,.005),(.128,.074,.035),(1,4,88))
    led=mat('Amber filament',(1,.38,.091),.36,emit=3.6)
    ice=mat('Switch legends',(.43,.70,1),.4,emit=1.5)


def dial(parent,x,y,z,r=.019):
    for radius,depth,material in [(r+.003,0,alu),(r,.004,trim),(r-.0004,.011,satin),
                                   (r-.0008,.014,trim),(r-.002,.015,bezel),(r-.004,.0154,coke)]:
        panel(parent,(x,y-depth,z),radius*2,radius*2,radius-.00001,.003,material,.00048)
    for i in range(64):
        a=tau*i/64
        px=x+r*cos(a)
        pz=z+r*sin(a)
        tube([(px-.0017*sin(a),y-.004,pz+.0017*cos(a)),(px+.0017*sin(a),y-.013,pz-.0017*cos(a))],.00041,alu,parent,bevel=1)
    tube([(x,y-.017,z+r*.49),(x,y-.017,z+r*.68)],.00058,ice,parent)


def wheel():
    wh=group('Wheel',(0,0,1),slope=-20)
    def rim(a,b,offset=0):
        # Expanding grip under the palm, flatter across the bottom.
        ca,sa=cos(a),sin(a)
        bulge=exp(-((abs(ca)-.92)/.08)**2)*max(0,min(1,sa*7))
        r=.183+(.0188+.003*bulge+offset)*cos(b)-.0038*bulge
        return (ca*r,(.0196+offset)*sin(b),sa*r+.014*max(0,-sa)**21)
    for i in range(6):
        def angle(j):
            return [-.68,.68,1.03,pi-1.03,pi-.68,pi+.68,2*pi-.68][j]
        start,end=angle(i),angle(i+1)
        sections=[[rim(a,tau*k/48) for k in range(48)] for a in
                  [start+(end-start)*j/96 for j in range(97)]]
        sweep('Padded rim',sections,suede if i in (0,4) else leather,wh,True,True)
        tube(sections[0],.00094,bezel,wh,True)
        tube([rim(start+.011,tau*k/60) for k in range(60)],.00045,stitched,wh,True)
        for b in [3.69,3.91]:
            seam([rim(start+(end-start)*j/40,b,.00014) for j in range(41)],.00033,stitched,wh,.0046)
    # Sculpted arms under the grip and switch pods, horn pad, satin lower fork.
    for s in (-1,1):
        arm=group('Spoke',(s*.117,0,-.012),wh)
        arm.rotation_euler.y=-.115*s
        panel(arm,(0,.002,0),.136,.066,.024,.034,leather,.006)
        panel(arm,(0,-.013,0),.129,.058,.022,.011,satin,.003)
        panel(arm,(0,-.019,.003),.123,.046,.016,.005,alu,.0013)
        panel(arm,(0,-.022,.004),.110,.037,.012,.004,piano)
        display(arm,(0,-.0242,.008),.080,.024,.003,texture('right' if s>0 else 'left',1.25))
        panel(arm,(0,-.025,-.007),.033,.007,.003,.008,satin)
        for i in range(-8,9):
            tube([(i*.0017,-.029,-.009),(i*.0017,-.029,-.005)],.00028,alu,arm,bevel=1)
        stem=group('Lower fork',(s*.031,.003,-.113),wh)
        stem.rotation_euler.y=-.18*s
        panel(stem,(0,.002,0),.030,.127,.014,.023,leather,.004)
        panel(stem,(-s*.009,-.011,0),.009,.109,.004,.009,satin,.0025)
        tube([(s*.03,.08,0),(s*.103,.075,.02),(s*.175,.06,.032)],.007,coke,wh)
        stalk=group('Stalk',(s*.158,.061,.032),wh)
        stalk.rotation_euler.y=-.11*s
        for i in range(4):
            panel(stalk,((i-1.5)*.013,0,0),.0128,.026,.003,.025,coke,.003)
        panel(stalk,(0,0,0),.003,.027,.001,.026,satin)
    panel(wh,(0,.095,-.018),.125,.116,.055,.21,coke,.018)
    for w,h,y,depth,r,m in [(.18,.150,-.002,.05,.063,coke),(.17,.140,-.024,.024,.062,satin),
                            (.166,.136,-.026,.026,.060,bezel),(.161,.131,-.034,.037,.059,leather)]:
        panel(wh,(0,y,-.026),w,h,r,depth,m,.008)
    seam([(x,-.0526,z-.026) for x,z in rounded(.144,.113,.05,20)],.00036,stitched,wh,.0043)
    # Small, debossed horn symbol.
    tube([(-.008,-.0528,-.057),(-.005,-.0528,-.057),(.002,-.0528,-.053),
          (.002,-.0528,-.063),(-.005,-.0528,-.059),(-.008,-.0528,-.059)],.00049,coke,wh)
    return wh


def visor(x):
    a=abs(x)
    return (1.024+0.117/(1+(a/.237)**9)-.026*max(0,x-.27),
            .176+.070/(1+(a/.265)**8)-.124*(x-.29)**2)


def dashboard():
    # One sculpted and trimmed brow across the whole cabin, wrapping in
    # towards the doors. Four materials meet at a thin, warm indirect strip.
    xs=[-.52+1.76*i/156 for i in range(157)]
    def surface(coords,m):
        return sweep('Fascia',[[(x,y+v,z+h) for v,h in coords] for x in xs
                               for z,y in [visor(x)]],m,flip=True)
    surface([(.49,-.218),(.40,-.022),(.128,.014),(.046,.014),(.006,.007),
             (-.004,.000),(-.005,-.008),(.003,-.026),(.018,-.028),(.12,-.044)],leather)
    surface([(.09,-.021),(.019,-.026),(.009,-.03),(.009,-.033),(.019,-.035)],satin)
    for dy,dz,m,r in [(.041,.0137,stitched,.00052),(.035,.013,stitched,.00052),
                      (.013,-.037,led,.0014)]:
        knots=[(x,visor(x)[1]+dy,visor(x)[0]+dz) for x in xs]
        if m==stitched: seam(knots,r,m)
        else:
            for s in (-1,1):
                tube([k for k in knots if s*k[0]>.242],r,m)
    # Recess the dashboard under the instrument binnacle.
    panel(None,(.34,.456,.868),1.69,.40,.092,.211,suede,.032)
    panel(None,(.34,.298,.771),1.68,.29,.11,.265,leather,.048)
    for side in [-1,1]:
        xx=[x for x in xs if side*x>.22]
        def fascia(delta,h):
            return [(x,visor(x)[1]+delta,h) for x in xx]
        sweep('Wood fascia',[fascia(.018,.994),fascia(.018,.948),fascia(.012,.89)],veneer,flip=True)
        tube(fascia(.009,.893),.004,satin)
        tube(fascia(.009,.882),.0021,led)
        for k in range(7):
            tube(fascia(.006,.902+.007*k),.002,alu)
    mount=group('Instrument binnacle',(0,.249,1.036),slope=-13)
    for w,h,y,d,r,b,m in [(.446,.19,.048,.088,.047,.017,suede),(.404,.16,.015,.039,.029,.006,alu),
                          (.395,.151,.009,.031,.024,.004,trim),(.392,.149,.004,.026,.023,.004,bezel),
                          (.387,.144,-.008,.006,.022,.0015,piano)]:
        panel(mount,(0,y,0),w,h,r,d,m,b)
    display(mount,(0,-.0111,0),.36,.124,.014,texture('instruments',2.25,.21,.12))
    tube([(x,-.011,z) for x,z in rounded(.372,.136,.017)],.0005,alu,mount,True)
    # One recessed display angled toward the driver. The metal lip, glass
    # and image use concentric corners. Preserve the UI's pixel aspect.
    deck=group('Centre display',(.431,.115,.994),slope=-13)
    deck.rotation_euler.z=-.141
    w=.354
    h=w*SCREEN['clip']['height']/SCREEN['clip']['width']
    panel(deck,(0,.062,-.066),.333,.318,.036,.101,suede,.021)
    for extra,y,depth,r,m in [(.025,.010,.031,.019,suede),(.022,-.005,.012,.017,satin),
                             (.018,-.010,.008,.015,bezel),(.015,-.013,.004,.013,piano)]:
        panel(deck,(0,y,0),w+extra,h+extra,r,depth,m,.0016)
    display(deck,(0,-.0151,0),w,h,.006,texture('screen',2.55,.22,.032))
    tube([(x,-.0149,z) for x,z in rounded(w+.007,h+.007,.01)],.00032,alu,deck,True)
    # Physical vents and switches below the display, outside the active UI.
    lower=group('Console',(0,0,-.155),deck)
    panel(lower,(0,.006,0),.333,.097,.018,.035,satin,.004)
    panel(lower,(0,.002,0),.330,.094,.016,.032,piano,.004)
    for s in [-1,1]:
        vent=group('Air vent',(s*.078,-.016,.022),lower)
        panel(vent,(0,0,0),.148,.032,.011,.009,alu)
        panel(vent,(0,-.005,0),.144,.029,.010,.004,piano)
        for i in range(-1,2):
            panel(vent,(0,-.008,i*.008),.139,.0024,.001,.004,alu)
        panel(vent,(0,-.012,0),.028,.006,.002,.006,satin)
        dial(lower,s*.129,-.016,-.021,.016)
    for i in range(-3,4):
        panel(lower,(.026*i,-.016,-.021),.025,.024,.003,.01,coke)
        if i:
            tube([(.026*i-.004,-.0211,-.021),(.026*i+.004,-.0211,-.021)],.00058,ice,lower)
        else:
            tube([(-.006,-.0211,-.025),(0,-.0211,-.015),(.006,-.0211,-.025)],.00078,
                 mat('Hazard',(1,.025,.006),.25,emit=2.3),lower,True)
    # Centre tunnel, lidded storage and a recessed rotary controller.
    box((.378,-.095,.649),(.295,.59,.213),leather,.045)
    box((.378,-.053,.754),(.267,.49,.019),satin,.009)
    box((.378,-.053,.764),(.259,.46,.009),veneer,.004)
    lower=group('Tunnel',(.378,-.11,.767),slope=-90)
    dial(lower,0,0,0,.042)
    for s in [-1,1]:
        for j in range(3):
            panel(lower,(.076*s,-.003,.036*(j-1)),.045,.035,.006,.007,bezel)
    for j in range(16):
        tube([(.277,.015+j*.006,.769),(.475,.015+j*.006,.769)],.0011,alu)
    tube([(.302,.101,.772),(.449,.101,.772)],.003,satin)


def cabin():
    # A-pillars, door cards and folded header.
    for s in [-1,1]:
        x=.36+s*.783
        path=[(x,-.64,1.46),(x-.084*s,-.11,1.47),(x-.092*s,.12,1.431),
              (x-.056*s,.38,1.226),(x-.022*s,.611,.965)]
        tube(sample(path),.049,suede)
        tube(sample([(u-.008*s,v,w-.044) for u,v,w in path]),.014,bezel)
        box((x,-.10,.747),(.123,1.27,.45),leather,.042)
        knots=[(x-.059*s,-.73,.989),(x-.062*s,-.35,.936),(x-.072*s,-.030,.946),
               (x-.070*s,.175,.982),(x-.048*s,.414,1.006)]
        for r,m,dz in [(.026,leather,.015),(.006,satin,-.015),(.002,led,-.024)]:
            tube(sample([(u,v,w+dz) for u,v,w in knots]),r,m)
        box((x-.057*s,-.070,.844),(.059,.378,.098),suede,.027)
        tube(sample([(x-.052*s,-.211,.80),(x-.105*s,-.034,.825),(x-.085*s,.08,.884)]),.012,satin)
        panel(None,(x+.046*s,.195,1.067),.221,.114,.036,.058,bezel,.016)
        panel(None,(x+.046*s,.161,1.067),.202,.099,.034,.019,alu,.006)
    box((.355,-.37,1.518),(1.54,1.18,.086),suede,.040)
    tube([(.36,.216,1.416),(.36,.294,1.285)],.018,bezel)
    mirror=group('Rearview',(.366,.185,1.29),slope=3)
    mirror.rotation_euler.z=-.22
    panel(mirror,(0,0,0),.24,.073,.022,.037,coke,.009)
    panel(mirror,(0,-.021,0),.232,.066,.021,.010,alu)
    reflection=mat('Rearview glass',(.20,.28,.34),.115,.96)
    panel(mirror,(0,-.027,0),.225,.060,.018,.003,reflection)
    # Outside the windscreen, a row of facades and defocused light sources.
    wall=mat('Wet brick',(.042,.057,.075),.58)
    windows=[mat('Interior',(1,.44,.17),.32,emit=i) for i in (.015,.07,.28,.67)]
    lamp=[mat('Night bokeh',rgb,.37,emit=e) for rgb,e in [
           ((1,.38,.106),21),((1,.61,.31),13),((.36,.64,1),14),((1,.055,.012),14)]]
    for i in range(-6,7):
        x=i*1.94
        y=rng.uniform(10,12)
        box((x,y,2),(1.93,.5,6),wall)
        for j in range(2):
            box((x,y-.29,1.55+j*2.37),(1.42,.04,1.35),rng.choice(windows))
            for k in (-1,0,1):
                box((x+.68*k,y-.35,1.55+j*2.37),(.069,.09,1.42),bezel)
            box((x,y-.38,1.67+j*2.37),(1.42,.09,.057),alu)
        box((x,y-.5,2.55),(1.93,.58,.262),wall)
    for i in range(81):
        x=rng.uniform(-6,6)
        y=rng.uniform(3,9)
        r=rng.uniform(.009,.042)
        ellipse((x,y,rng.uniform(.84,2.08)),(r,)*3,rng.choice(lamp),n=12)
    for i in [-1,1]:
        box((i*1.43,3.3,1.4),(.1,.1,3.8),coke)
        box((i*1.43,3.3,1.61),(.128,.128,.486),lamp[1])
    for s in [-1,1]:
        for k in range(4):
            x=.17+s*(.50+.004*k)
            ellipse((x,6,.855+.002*k),(.072,.012,.013),lamp[3],n=16)
    box((0,6.15,.31),(1.56,.24,1.36),wall,.12)
    box((0,6.15,1.07),(1.27,.072,.37),bezel,.033)
    # A thin field of tiny highlights on the outside of the raked windshield.
    # No refraction through the whole window, only the beaded water.
    drops=mat('Rain',(.058,.069,.087),.135,.75,coat=.46)
    for i in range(1350):
        x=rng.uniform(-.39,1.08)
        z=rng.uniform(1.057,1.46)
        y=.603-(z-1.055)*.98-.092*(x-.31)**2
        r=.00032+.0019*rng.random()**4
        ob=ellipse((x,y,z),(r,r*.54,r*1.35),drops,n=8)
        ob.rotation_euler.x=.85


def lighting(scene,wide):
    scene.world.color=(.013,.019,.046)
    # Warm sodium from the side street, blue skylight and long strip
    # reflectors. The instrument artwork contributes its own light.
    light((-.96,.09,1.71),(0,0,1),16,(1,.49,.21),.26,.69)
    light((.48,.79,1.85),(.03,.04,1),22,(.36,.61,1),1.4,.45)
    light((.91,-.12,1.357),(.06,-.06,1.05),2.5,(1,.61,.34),.10,.46)
    light((.01,.173,1.08),(0,-.04,1.02),.32,(.42,.72,1),.31,.058)
    light((.32,-.36,1.42),(0,.134,.942),2.6,(.55,.71,1),.64,.16)
    light((.52,.13,.974),(.47,.09,.879),.12,(1,.34,.094),.51,.013)
    light((.27,.06,1.29),(-.05,-.506,1.32),2.6,(1,.47,.19),.38,.049)
    light((-.092,-.348,1.437),(.22,-.147,.918),1.05,(.31,.57,1),.54,.10)
    light((.106,-.239,1.418),(0,-.53,1.31),1.50,(1,.43,.16),.019,.15)
    light((.019,.137,.839),(.18,-.224,.855),.38,(1,.31,.084),.226,.028)
    if wide:
        # Flag the street and overhead keys for the wide exposure. Retain
        # only a little instrument spill and a narrow edge on the shoulder.
        for ob in scene.objects:
            if ob.type=='LIGHT':
                ob.data.energy*=.045 if ob.location.y<.08 else .14
        light((.70,.102,1.42),(.50,.10,.99),1.06,(.46,.68,1),.59,.031)
        light((-.223,.148,1.305),(.014,.192,1.063),.61,(1,.48,.21),.022,.32)
        light((.027,-.29,1.42),(.061,-.50,1.31),.074,(1,.56,.29),.017,.14)
        for m in bpy.data.materials:
            if m.name.startswith(('Night bokeh','Interior')):
                m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value*=.31



def shaped(knots,material,parent=None,axis=(0,0,1),cloth=False):
    """Cross-sections normal to the curved limb axis, with two varying radii."""
    path=sample([p[:3] for p in knots],5)
    widths=sample([p[3:] for p in knots],5)
    guide=V(axis)
    sections=[]
    for j,(o,rad) in enumerate(zip(path,widths,strict=True)):
        tangent=(path[min(j+1,len(path)-1)]-path[max(0,j-1)]).normalized()
        side=tangent.cross(guide).normalized()
        guide=side.cross(tangent).normalized()
        points=[]
        for i in range(48):
            a=tau*i/48
            f=1
            if cloth:
                t=j/(len(path)-1)
                f+=(.007+.032*sin(t*pi)**2)*cos(20*t+3*sin(a*2)+a)+.015*sin(7*a+3*t)
            points.append(o+(side*(rad[0]*cos(a))+guide*(rad[1]*sin(a)))*f)
        sections.append(points)
    if material is not None:
        sweep(material.name,sections,material,parent,True,True)
    return sections


def fuse_grip(sections,skin,wh):
    # Merge each articulated grip into continuous skin, preserving the curl
    # around the rim. All coordinates are local to the steering wheel.
    verts,faces=[],[]
    for path in sections:
        n=len(path[0])
        start=len(verts)
        verts.extend(v for ring in path for v in ring)
        faces.append(tuple(range(start,start+n)))
        faces.append(tuple(reversed(range(len(verts)-n,len(verts)))))
        for i in range(len(path)-1):
            for j in range(n):
                a=start+i*n+j
                b=start+i*n+(j+1)%n
                faces.append((a,a+n,b+n,b))
    ob=mesh('Grip',verts,faces,skin,wh)
    bpy.context.view_layer.objects.active=ob
    ob.data.remesh_voxel_size=.00082
    bpy.ops.object.voxel_remesh()
    for f in ob.data.polygons:
        f.use_smooth=True
    mod=ob.modifiers.new('Knuckles','SMOOTH')
    mod.iterations=13
    mod.factor=.74


def hands(wh,skin,nail,cuff):
    for side in (-1,1):
        def pt(x,y,z): return (x*side,y,z)
        parts=[]
        def limb(knots,axis=(0,0,1)):
            parts.append(shaped([(*pt(x,y,z),a,b) for x,y,z,a,b in knots],None,wh,axis))
        # Heel of the palm behind the rim. Each digit follows its own curve
        # around the outside, then tucks back under the inside of the grip.
        limb([(.211,-.098,-.012,.028,.022),(.205,-.069,-.003,.031,.022),
              (.199,-.049,.010,.034,.023),(.193,-.033,.031,.043,.023),
              (.188,-.024,.048,.024,.017),(.183,-.020,.056,.017,.013),
              (.178,-.017,.064,.012,.010),(.175,-.016,.068,.001,.002)],(0,1,-.75))
        for i,(z,r,l) in enumerate([(.068,.011,.99),(.048,.0113,1.04),(.028,.0105,.97),(.008,.009,.79)]):
            x=sqrt(.183**2-z*z)
            limb([(x+.021,-.041,z-.045,r*.38,r*.41),(x+.020,-.028,z-.019,r*1.55,r*1.13),
                  (x+.022,-.019,z-.005,r*1.21,r*1.02),
                  (x+.029,-.004,z+.002,r,r*.96),(x+.027,.011,z+.003,r*.91,r*.91),
                  (x+.012,.024*l,z+.003,r*.94,r*.89),(x-.005,.027*l,z,r*.84,r*.83),
                  (x-.017*l,.021*l,z-.002,r*.75,r*.79),(x-.020*l,.019*l,z-.003,.001,.001)])
        # Right thumb rests on the selector, the left wraps the inner rim.
        if side==1:
            limb([(.196,-.050,-.005,.020,.019),(.178,-.041,.008,.022,.017),
                  (.157,-.037,.013,.016,.014),(.143,-.036,.014,.014,.012),
                  (.127,-.036,.011,.012,.010),(.116,-.035,.009,.009,.008),
                  (.112,-.035,.009,.002,.002)])
            nailpos=(.124,-.0455,.012)
        else:
            limb([(.20,-.049,.002,.023,.018),(.174,-.038,.015,.020,.018),
                  (.158,-.021,.029,.015,.014),(.150,-.009,.045,.012,.011),
                  (.151,.001,.052,.010,.010),(.152,.006,.054,.003,.003)])
            nailpos=(-.148,-.016,.047)
        fuse_grip(parts,skin,wh)
        ob=ellipse(nailpos,(.0073,.00165,.0055),nail,wh)
        ob.rotation_euler.y=.14 if side==1 else .9
        ob.rotation_euler.z=.12 if side==1 else -.7
        sleeve=shaped([(*pt(.215,-.147,-.041),.039,.032),
                       (*pt(.21,-.097,-.016),.036,.028),(*pt(.208,-.081,-.009),.035,.027)],cuff,wh)
        tube(sleeve[-1],.0011,cuff,wh,True)


def short_hair(head,scalp,hair):
    # Dense swept strands, tapering at the hairline and the ends. Their
    # silhouette catches a strip of light above the driver's right ear.
    data=bpy.data.curves.new('Strands','CURVE')
    data.dimensions='3D'
    data.bevel_depth=.00043
    data.bevel_resolution=0
    def edge(a):
        return -.54+.78*sin(a)+.48*cos(a)**8 + .035*sin(12*a)+.017*cos(19*a)
    def point(a,v,rise=0):
        c=cos(v)
        return V(((.095+rise)*cos(a)*c,(-.015+(.112+rise)*sin(a)*c),.042+(.108+rise)*sin(v)))
    sections=[]
    for j in range(36):
        section=[]
        for i in range(90):
            a=i*tau/90
            v=edge(a)+(pi/2-edge(a))*j/35
            section.append(point(a,v,-.001))
        sections.append(section)
    sweep('Cropped hair',sections,scalp,head,True)
    for i in range(10500):
        a=rng.uniform(0,tau)
        u=rng.uniform(.04,1)
        v=edge(a)+(pi/2-edge(a))*u
        length=(.11+u*.28)*rng.uniform(.65,1.5)
        curl=rng.uniform(.001,.027)
        dx=rng.uniform(-.064,.072)
        strand=data.splines.new('POLY')
        strand.points.add(5)
        for j,q in enumerate(strand.points):
            f=j*.2
            h=(.006+u*.012)*sin(f*pi)+curl*f*.33
            a1=a-(cos(a)*.25+dx)*f
            v1=v-length*f
            v1=max(edge(a1)-rng.uniform(.015,.117),v1) if u<.33 else v1
            pos=point(a1,v1,h)
            pos.x+=.013*u**4*f
            q.co=(*pos,1)
            q.radius=(1-f*.94)*rng.uniform(.57,1.18)
    obj('Short hair',data,parent=head,material=hair)


def driver(wh,wide):
    skin=grain(mat('Skin',(.32,.137,.065),.45),620,.000065,
               (.190,.065,.03),(.28,.103,.05))
    p=skin.node_tree.nodes.get('Principled BSDF').inputs
    p['Subsurface Weight'].default_value=.105
    p['Subsurface Scale'].default_value=.004
    nail=mat('Nail',(.322,.121,.074),.39,coat=.05)
    ear=mat('Ear bowl',(.148,.039,.023),.62)
    hair=mat('Warm brown hair',(.041,.019,.011),.49)
    scalp=grain(mat('Hair underlayer',(.012,.007,.004),.75),452,.00063,
                (.004,.002,.001),(.027,.014,.009))
    wool=grain(mat('Midnight wool',(.021,.028,.04),.79),680,.00023,
               (.006,.010,.014),(.045,.063,.089),(1,1,4))
    wool.node_tree.nodes.get('Principled BSDF').inputs['Sheen Weight'].default_value=.23
    piping=mat('Welt',(.012,.016,.022),.51)
    cuff=grain(mat('Shirt',(.16,.17,.19),.75),1150,.00007,
               (.115,.125,.132),(.225,.241,.262))
    hands(wh,skin,nail,cuff)
    if not wide:
        return
    # The jacket, bent sleeves and collar overlap at tailored seams.
    shaped([(0,-.544,.614,.164,.127),(0,-.521,.926,.204,.124),
            (0,-.523,1.05,.228,.117),(0,-.54,1.119,.158,.098),
            (0,-.54,1.148,.072,.068)],wool,axis=(0,1,0),cloth=True)
    for s in [-1,1]:
        sleeve=shaped([(.141*s,-.538,1.068,.079,.054),(.194*s,-.505,1.042,.084,.079),
                       (.232*s,-.44,.964,.068,.062),(.256*s,-.352,.888,.061,.058),
                       (.253*s,-.300,.886,.056,.063),(.236*s,-.218,.924,.052,.049),
                       (.229*s,-.179,.980,.049,.050),(.221*s,-.146,1.004,.048,.045),
                       (.218*s,-.115,1.016,.046,.040),(.217*s,-.109,1.016,.042,.036),
                       (.216*s,-.112,1.016,.027,.025)],wool,axis=(0,-1,0),cloth=True)
        for t in (6,-15,-6):
            tube(sleeve[t],.0013,piping,closed=True)
        tube([ring[9] for ring in sleeve],.0013,piping)
        ellipse((s*.111,-.3,.637),(.101,.275,.092),wool)
    shaped([(0,-.54,1.079,.083,.076),(0,-.542,1.151,.067,.066),
            (0,-.533,1.218,.072,.073),(0,-.516,1.25,.076,.067)],skin,axis=(0,1,0))
    collar=shaped([(0,-.539,1.089,.124,.123),(0,-.544,1.132,.093,.11),
                   (0,-.543,1.169,.078,.088)],wool,axis=(0,1,0))
    # Raised seam across the yoke.
    tube(sample([(.054,-.637,1.114),(.128,-.621,1.097),(.190,-.595,1.069),
                 (.234,-.558,1.02),(.253,-.511,.952)]),.0022,piping)
    tube(collar[-1],.002,piping,closed=True)
    seam(collar[-2],.0004,stitched)
    head=group('Driver',(0,-.512,1.254),slope=-6)
    head.rotation_euler.z=-.08
    shaped([(0,.060,-.105,.014,.019),(0,.039,-.098,.046,.054),
            (0,.015,-.069,.068,.085),(0,0,-.029,.079,.1),
            (0,-.003,.008,.083,.103),(0,-.007,.055,.089,.097),
            (0,-.012,.103,.071,.078),(0,-.014,.133,.025,.036)],skin,head,axis=(0,1,0))
    short_hair(head,scalp,hair)
    # Only the rear three-quarter silhouette is in view.
    for s in [-1,1]:
        ellipse((s*.081,-.007,-.014),(.014,.017,.033),skin,head)
        ellipse((s*.093,-.005,-.013),(.0021,.012,.021),ear,head)
        tube(sample([(s*.087,-.004,-.039),(s*.095,-.019,-.015),(s*.095,-.017,.009),
                     (s*.09,.002,.014),(s*.09,.008,.003)]),.0038,skin,head)
        tube(sample([(s*.094,0,-.026),(s*.096,-.009,-.01),(s*.094,-.005,.003)]),.0024,skin,head)
        ellipse((s*.085,.021,-.012),(.004,.011,.028),scalp,head)
    ellipse((0,-.739,1.238),(.144,.066,.129),leather)



def optical(scene):
    # Continue through the carmaker tile on the centre display. The
    # conventional instrument texture never enters this optical section.
    scene.world.color=(.014,.028,.068)
    scene.cycles.transmission_bounces=8
    scene.cycles.max_bounces=9
    face=texture('screen',1.45,.31,.10)
    # Resolve the subpixel grid in the macro only, where individual
    # emitters cover a few image pixels. Focus shifts onto the diagram.
    t=face.node_tree
    shader=t.nodes.get('Principled BSDF')
    coord=t.nodes.new('ShaderNodeTexCoord')
    sep=t.nodes.new('ShaderNodeSeparateXYZ')
    t.links.new(coord.outputs['UV'],sep.inputs[0])
    def op(kind,a,b):
        node=t.nodes.new('ShaderNodeMath')
        node.operation=kind
        t.links.new(a,node.inputs[0])
        if isinstance(b,(float,int)):
            node.inputs[1].default_value=b
        else:
            t.links.new(b,node.inputs[1])
        return node.outputs[0]
    x=op('SINE',op('MULTIPLY',sep.outputs[0],1060*tau),0)
    y=op('SINE',op('MULTIPLY',sep.outputs[1],525*tau),0)
    grid=op('ADD',op('MULTIPLY',op('ADD',x,y),.35),1.41)
    t.links.new(grid,shader.inputs['Emission Strength'])
    # Use the DOM bounds from the Screen render. The cutaway isolates one
    # tile of the same texture and preserves the original pixel aspect.
    ui,tile=SCREEN['clip'],SCREEN['cloud']
    u=(tile['x']-6)/ui['width']
    v=1-(tile['y']+tile['height']+6)/ui['height']
    du=(tile['width']+12)/ui['width']
    dv=(tile['height']+12)/ui['height']
    mm=.000222
    end=-.014
    w,h=du*ui['width']*mm,dv*ui['height']*mm
    display(None,(end-w/2,0,0),w,h,.0001,face,(u,v,u+du,v+dv))
    glass=mat('Cover glass',(.83,.93,1),.043,glass=1)
    glass.node_tree.nodes.get('Principled BSDF').inputs['IOR'].default_value=1.48
    films=mat('Polariser',(.43,.62,.78),.102,glass=.96)
    # Sections of the optical wipe only. No mechanical package or real
    # position behind the dash is implied by the diagram.
    for right,y,depth,m in [(end+.0035,-.0031,.0041,glass),(end,.00045,.00074,bezel),
                             (end+.0015,.0028,.0018,films),(end+.008,.008,.0016,glass)]:
        box((right-.12,y,0),(.24,depth,.235),m,depth*.24)
    # Edge reflections catch two narrow flags outside the frame.
    light((.098,.155,.036),(-.015,.003,0),.38,(.44,.66,1),.048,.18)
    light((-.109,-.13,.042),(-.012,-.003,0),.025,(.49,.68,1),.008,.398)
    light((-.092,-.132,.091),(-.014,-.003,0),.024,(.57,.73,1),.038,.093)
    light((.124,-.096,.124),(-.013,-.001,0),.395,(1,.72,.45),.12,.02)
    # Small reflected warm highlights along the lamination.
    light((.097,.003,.018),(-.012,-.002,0),.055,(.45,.66,1),.011,.15)
    light((-.036,-.036,.135),(-.01,.002,.003),.24,(.49,.71,1),.118,.017)
    light((.082,-.068,-.067),(-.02,.009,0),.091,(1,.41,.14),.015,.076)
    under=texture('section',1.68,.47,.024)
    # Overscan the diagram for the raked top edge of the cover glass.
    display(None,(.022,.029,-.021),.422,.422*9/16,.001,under,(-.5,-.5,1.5,1.5))
    cam=camera((.086,-.129,.018),(-.003,.014,-.001),43,8)
    cam.data.dof.focus_distance=(V((.016,.029,0))-cam.location).dot(cam.rotation_euler.to_matrix()@V((0,0,-1)))
    cam.data.clip_start=.001
    cam.rotation_euler.rotate_axis('Z',radians(-9))


def view(key):
    if key=='cockpit':
        cam=camera((.323,-.858,1.347),(.135,.098,1.027),29,1.05)
        cam.data.dof.focus_distance=1.045
    elif key=='cluster':
        cam=camera((0,-.35,1.183),(0,.244,1.034),46,3.5)
    elif key=='centre':
        cam=camera((.311,-.423,1.132),(.427,.100,1.000),44.8,8)
    cam.data.clip_start=.004
    return cam


def make(key,width,samples):
    assert key in ('cockpit','cluster','centre','through')
    start=monotonic()
    scene=setup(width,samples,.12 if width<1920 else .045)
    scene.cycles.denoising_use_gpu=False
    scene.cycles.adaptive_min_samples=4 if width<1920 else 12
    scene.cycles.max_bounces=4
    scene.cycles.sample_clamp_indirect=1.8
    materials()
    if key=='through':
        optical(scene)
    else:
        wh=wheel()
        dashboard()
        cabin()
        lighting(scene,key=='cockpit')
        driver(wh,key=='cockpit')
        view(key)
    print(f'BUILD {key} seconds={monotonic()-start:.3f}',flush=True)
    render(scene,ROOT/f'{key}-{width}.png')


def ease(n,a,b):
    x=min(1,max(0,(n-a)/(b-a)))
    return x*x*(3-2*x)


def grip_motion():
    grip=next(o for o in bpy.data.objects if o.name.startswith('Grip') and o.data.vertices[0].co.x>0)
    grip.shape_key_add(name='Hold')
    shift=grip.shape_key_add(name='Lift')
    delta=V((.002,-.006,.006))
    for v in shift.data:
        v.co+=delta*(1-ease(v.co.x,.128,.179))
    nail=next(o for o in bpy.data.objects if o.name.startswith('Nail') and o.location.x>0)
    start=nail.location.copy()
    def thumb(n):
        value=1-ease(n,373,384)+.42*ease(n,389,398)
        nail.location=start+value*delta
        shift.value=value
    return thumb


def tile_transform():
    # The macro scene and the cabin use different scales. Register both
    # to the same UI tile and carry the camera across in display space.
    ui,tile=SCREEN['clip'],SCREEN['cloud']
    unit=.354/ui['width']
    rot=Euler((radians(-13),0,-.141)).to_matrix()
    offset=V(((tile['x']+tile['width']/2-ui['width']/2)*unit,-.0151,
              (ui['height']/2-tile['y']-tile['height']/2)*unit))
    actual=V((.431,.115,.994))+rot@offset
    macro=V((-.014-(tile['width']+12)*.000111,0,0))
    return actual,macro,rot,unit/.000222


def shot_camera(n):
    # Clear the driver's temple before coming left behind the wheel.
    intro=ease(n,358,383)
    push=ease(n,378,418)
    slide=ease(n,424,455)
    eye=V((.347,-.914,1.363)).lerp(V((.323,-.858,1.347)),intro)
    eye.x*=1-push*push
    eye.y+=(-.35-eye.y)*(1-(1-push)**2)
    eye.z+=(1.183-eye.z)*push
    eye=eye.lerp(V((.311,-.423,1.132)),slide)
    target=V((.135,.098,1.027)).lerp(V((0,.244,1.034)),push)
    target=target.lerp(V((.427,.100,1.000)),slide)
    mm=29+17*push-1.2*slide-8*sin(pi*slide)
    stop=1.05+2.45*push+4.5*slide
    focus=(target-eye).length
    orient=(target-eye).to_track_quat('-Z','Y')
    if n>456:
        actual,macro,rot,ratio=tile_transform()
        t=ease(n,456,486)
        eye=eye.lerp(actual+rot@((V((.086,-.129,.018))-macro)*ratio),t)
        target=target.lerp(actual+rot@((V((-.003,.014,-.001))-macro)*ratio),t)
        mm+=t*(43-mm)
        focus+=t*((actual-eye).length-focus)
        direction=target-eye
        local=(rot.transposed()@direction).to_track_quat('-Z','Y').to_euler()
        local.rotate_axis('Z',radians(-9))
        orient=direction.to_track_quat('-Z','Y').slerp(rot.to_quaternion()@local.to_quaternion(),t)
    return eye,orient,mm,stop,focus


def cabin_path(scene):
    wh=wheel()
    dashboard()
    cabin()
    lighting(scene,True)
    driver(wh,True)
    thumb=grip_motion()
    cam=view('cockpit')
    lights=[(o,o.data.energy) for o in scene.objects if o.type=='LIGHT']
    inst=bpy.data.materials['instruments'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
    def move(n):
        thumb(n)
        inst.default_value=1.55+.70*ease(n,383,391)
        for ob,energy in lights:
            ob.data.energy=energy*(1+1.15*ease(n,399,424))
        eye,orient,mm,stop,focus=shot_camera(n)
        cam.location=eye
        cam.rotation_euler=orient.to_euler()
        cam.data.lens=mm
        cam.data.dof.aperture_fstop=stop
        cam.data.dof.focus_distance=focus
    return move


def section_path(scene):
    optical(scene)
    cam=scene.camera
    actual,macro,rot,ratio=tile_transform()
    front=[(o,o.location.copy()) for o in scene.objects if o.type=='MESH' and o.name!='section']
    back=V((.022,.029,-.021))
    def move(n):
        eye,orient,mm,stop,focus=shot_camera(min(n,486))
        t=ease(n,486,503)
        for ob,pos in front:
            ob.location=pos-V((.146*ease(n,486,501),0,0))
        cam.location=(macro+rot.transposed()@(eye-actual)/ratio).lerp(back-V((0,.211*43/36,0)),t)
        start=rot.to_quaternion().inverted()@orient
        finish=V((0,1,0)).to_track_quat('-Z','Y')
        cam.rotation_euler=start.slerp(finish,t).to_euler()
        cam.data.lens=mm
        cam.data.dof.aperture_fstop=stop+t*8
        near=focus/ratio
        far=(back-cam.location).dot(cam.rotation_euler.to_matrix()@V((0,0,-1)))
        cam.data.dof.focus_distance=near+(far-near)*ease(n,476,486)
    return move


def sequence(kind,width,samples,frames):
    folder=ROOT.parent/f'{kind}-{width}'
    folder.mkdir(parents=True,exist_ok=True)
    scene=setup(width,samples,.06 if width>=2560 else .16)
    scene.cycles.denoising_use_gpu=False
    scene.cycles.max_bounces=4
    scene.cycles.sample_clamp_indirect=1.8
    materials()
    move=cabin_path(scene) if kind=='cabin' else section_path(scene)
    for n in frames:
        dest=folder/f'{n:04}.png'
        if dest.is_file():
            continue
        move(n)
        start=monotonic()
        temp=folder/f'{n:04}.part.png'
        render(scene,temp)
        temp.replace(dest)
        with (folder/'times.tsv').open('a') as log:
            print(n,round(monotonic()-start,3),sep='\t',file=log)


if __name__=='__main__':
    key,width,samples,*ranges=sys.argv[sys.argv.index('--')+1:]
    if ranges:
        frames=[]
        for span in ranges:
            ends=list(map(int,span.split('-')))
            frames.extend(range(ends[0],ends[-1]+1))
        assert key in ('cabin','glass')
        sequence(key,int(width),int(samples),frames)
    else:
        make(key,int(width),int(samples))

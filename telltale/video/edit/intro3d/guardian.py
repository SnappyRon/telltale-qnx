"""Locked macro plate inside the computer. All geometry is original."""
import random
import sys
from math import sin, cos, tau
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cinema import OUT, box, camera, grain, light, mat, mesh, obj, render, setup, tube


def processor(y):
    # A single moulded package. The nickel lip is visible only at the
    # perimeter. Keep the top plane and lead centres on the original marks.
    body = grain(mat('Epoxy mould compound', (.013,)*3, .78), 262, .00029,
                 (.005,)*3, (.026,)*3)
    body.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value = .21
    edge = mat('Satin lid edge', (.27,.266,.26), .42, .86)
    tin = mat('Tinned leads', (.45,.426,.38), .36, .85)
    box((0,y,.059),(1.627,.793,.098),body,.018)
    box((0,y,.139),(1.549,.739,.112),body,.028)
    box((0,y,.191),(1.52,.716,.021),edge,.009)
    box((0,y,.202),(1.502,.696,.034),body,.014)
    for s in (-1,1):
        for k in range(-7,8):
            box((s*.815,y+.043*k,.037),(.116,.019,.052),tin,.005)
        for k in range(-16,17):
            box((k*.044,y+s*.401,.037),(.025,.085,.052),tin,.005)

    # Flat, non-emissive ink on the actual surface, lit through the same lens.
    ink = grain(mat('Laser marking', (.31,)*3,.83), 354, .00009, (.24,)*3, (.38,)*3)
    for line,dy,size,spacing in [('QNX 8.0',.154,.101,1.14),
                                 ('TELLTALE GUARDIAN',0,.117,1.03),
                                 ('/dev/location',-.156,.098,1.08)]:
        face = bpy.data.curves.new(line, 'FONT')
        face.body,face.size,face.space_character = line,size,spacing
        face.align_x,face.align_y = 'CENTER','CENTER'
        obj(line,face,(0,y+dy,.21909),material=ink)
    # Pin-one registration dot, with no mark or branding.
    ring=[(-.668+.021*cos(i*tau/48),y+.265+.021*sin(i*tau/48),.2191)
          for i in range(48)]
    mesh('Pin one',ring,[tuple(range(48))],mat('Orientation mark',(.085,)*3,.74))
    light((-2.6,1.2,3.45),(0,y,.08),149,(1,.988,.965),3.4,2.6)
    light((2.75,2.81,1.35),(0,y,.10),69,(1,1,1),1.55,2.7)
    light((1.2,-2.3,2.6),(0,y,.10),38,(1,1,1),2.7,2.3)


def board(scene, matte=False):
    rng = random.Random(790)
    mask = grain(mat('Solder mask', (.009,.017,.028), .32, .47, coat=.14),
                 460, .00032, (.005,.011,.018), (.019,.029,.043))
    graphite = mat('Substrate', (.024,.035,.057), .31, .77)
    metal = mat('Satin titanium', (.21,.29,.38), .224, .93)
    trace = mat('Plated traces', (.042,.067,.086), .245, .83)
    copper = mat('Copper', (.71,.32,.113), .229, .945)
    ceramic = grain(mat('Ceramic', (.023,.037,.068), .303, .62, coat=.21),
                    670,.00013,(.009,.014,.023),(.031,.043,.064),(1,5,1))
    if matte:
        scene.world.color = (.032,)*3
        mask = grain(mat('Graphite PCB', (.019,.021,.02), .55, .26),
                     460, .00027, (.009,.011,.01), (.027,.029,.028))
        trace = mat('Board copper under mask', (.067,.071,.07), .41, .61)
        graphite = mat('Component', (.017,)*3, .68)
        metal = mat('Solder', (.34,.33,.316), .43, .84)
        ceramic = mat('Ceramic', (.049,.048,.045), .62)
    box((0,0,-.04),(9,8,.08),mask)
    for sign in [-1,1]:
        # PCB fan-out. Reach the same socket from a number of edge connectors.
        for n in range(58):
            a = n//6
            y = .498+(n-28.5)*.020
            x = .92+.021*min(n,57-n)+.078*(a%3)
            dy = (a-4.5)*.268
            points = [(.71,y),(x,y),(x+abs(dy),y+dy),(4.1,y+dy)]
            tube([(sign*i,j,.0001) for i,j in points],.0031,trace,bevel=1)
            if n%3 == 1:
                u = sign*(x-.069)
                tube([(u+.013*sin(i*tau/16),y+.013*cos(i*tau/16),.001)
                      for i in range(16)],.0028,metal,closed=True,bevel=1)
        for n in range(35):
            x = sign*(.019+n*.021)
            for k in (-1,1):
                y = .51+k*(.467+.021*(n%10))
                dx = n*.014+.038
                tube([(x,.51+k*.3,0),(x,y,0),(x+sign*dx,y+k*dx,0),
                      (x+sign*dx,k*3.3,0)],.0033,trace,bevel=1)
        for i in range(24):
            x = sign*rng.uniform(1.52,3.09)
            y = rng.uniform(-1.33,2)
            if i%3 == 0:
                box((x,y,.035),(.28,.225,.07),graphite,.012)
                box((x,y,.07),(.245,.188,.006),ceramic,.004)
                for side in [-1,1]:
                    for k in range(7):
                        box((x+.034*(k-3),y+side*.125,.022),(.015,.047,.041),metal,.003)
            else:
                for j in range(rng.randint(3,7)):
                    yj = y+j*.064
                    box((x,yj,.014),(.112,.036,.028),metal,.004)
                    box((x,yj,.021),(.073,.038,.035),graphite,.003)

    y = .504
    if matte:
        processor(y)
    else:
        optical(y,graphite,metal,ceramic,copper)
    cam = camera((0,-3.6,8),(0,0,0),57,1.2)
    cam.data.dof.focus_distance = (cam.location-Vector((0,y,.219))).length
    bpy.context.view_layer.update()
    for p in [(0,y,.219),(0,y-.404,.097),(0,y+.404,.097)]:
        v = world_to_camera_view(scene,cam,Vector(p))
        print('Lid, output, input:',round(1920*v.x),round(1080*(1-v.y)))


def optical(y,graphite,metal,ceramic,copper):
    # Original v6 plate.
    glass = mat('Sapphire', (.024,.096,.13), .14, .65, coat=.56)
    amber = mat('Input', (1,.439,.082), .36, emit=3)
    pale = mat('Light guide', (.267,.713,1), .28, emit=2.7)
    for w,d,z,h,b,m in [
        (1.632,.807,.034,.068,.027,graphite), (1.594,.755,.072,.018,.008,metal),
        (1.548,.721,.092,.027,.011,ceramic), (1.493,.66,.112,.014,.006,copper),
        (1.466,.637,.137,.039,.016,glass), (1.44,.612,.16,.011,.005,pale),
        (1.442,.616,.18,.031,.013,metal), (1.423,.597,.2,.038,.016,ceramic)]:
        box((0,y,z),(w,d,h),m,b)
    for s in (-1,1):
        for k in range(15):
            box((s*.815,y+.043*(k-7),.051),(.113,.017,.047),copper,.005)
        for k in range(-16,17):
            x = k*.044
            box((x,y+s*.401,.044),(.024,.081,.043),copper,.005)
        box((0,y+s*.391,.081),(.35,.048,.025),graphite,.005)
        box((0,y+s*.404,.097),(.287,.022,.012),amber if s>0 else pale,.004)
    light((-2.25,2.8,1.17),(0,.43,0),183,(1,.415,.147),.426,2.33)
    light((2.45,2.18,1.14),(.43,0,0),189,(.248,.587,1),.24,2.13)
    light((.2,-1,3.49),(0,0,.1),64,(.5,.705,1),3.14,.52)
    light((-.4,1.41,2.37),(0,0,.1),12,(.322,.526,1),1.071,.24)
    light((0,.022,.123),(0,-.37,0),.81,(.123,.705,1),.34,.026)
    light((0,1.05,.137),(0,1.31,0),1.01,(1,.352,.05),.31,.041)


if __name__ == '__main__':
    width = int(sys.argv[-1]) if '--' in sys.argv else 3840
    scene = setup(width,256,.075)
    scene.cycles.use_auto_tile = True
    scene.cycles.tile_size = 768
    scene.cycles.denoising_use_gpu = False
    matte = 'matte' in sys.argv
    board(scene,matte)
    root = OUT.parent/'v73' if matte else OUT
    render(scene,root/'gate'/f'guardian-{width}.png')

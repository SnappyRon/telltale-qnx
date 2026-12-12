"""Original miniature night street and cockpit. Run in Blender, see ../README.md."""
import argparse
import math
from math import cos, sin, pi, radians, tau
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

# The v5 bridge imports the miniature workshop without starting a v4 render.
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('shot', choices=['street', 'link', 'lamp', 'screen'])
    parser.add_argument('--still', type=int)
    parser.add_argument('--samples', type=int, default=24)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    out = Path(__file__).resolve().parents[1] / 'out' / 'intro'
    out.mkdir(exist_ok=True, parents=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 64 if __name__ != "__main__" else args.samples
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.resolution_percentage = 100
scene.render.fps = 25
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.compression = 12
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Twilight')
scene.world.color = (.027, .041, .084)
scene.frame_start = 1
if __name__ == "__main__":
    scene.frame_end = {"street": 100, "link": 200, "lamp": 25, "screen": 1}[args.shot]
rng = random.Random(406)
collection = scene.collection.objects


def paint(name, rgb, rough=.38, metal=0, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value = (*rgb, 1)
    p['Metallic'].default_value = metal
    p['Roughness'].default_value = rough
    if glow:
        p['Emission Color'].default_value = (*rgb, 1)
        p['Emission Strength'].default_value = glow
    return m


pearl = paint('Porcelain', (.69, .83, .9), .24, .32)
steel = paint('Satin steel', (.3, .43, .55), .29, .74)
ink = paint('Rubber', (.009, .012, .019), .59)
dark = paint('Fascia', (.018, .032, .06), .34, .36)
glass = paint('Indigo glass', (.011, .046, .086), .14, .55)
ice = paint('Running lights', (.52, .88, 1), glow=8)
red = paint('Rear lights', (1, .037, .009), glow=5)
amber = paint('Location amber', (1, .236, .003), glow=1.7)
# Keep the pin legible when it crosses a bright window.
pin_shader = amber.node_tree.nodes.get('Principled BSDF').inputs
pin_shader['Base Color'].default_value = (.12, .024, .001, 1)
pin_shader['Specular IOR Level'].default_value = .1
gold = paint('Anodised brass', (.85, .32, .033), .25, .54)
road = paint('Tarmac', (.014, .031, .06), .58, .07)
concrete = paint('Kerb', (.045, .073, .12), .60)
stripe = paint('Paint', (.48, .63, .76), .55)
blue = paint('Blue stone', (.048, .119, .207), .49)
pine = paint('Canopy', (.024, .125, .144), .58)
warm = paint('Lantern', (1, .55, .20), glow=4)
sky = paint('Glass light', (.19, .52, .82), glow=.87)
dim = paint('Night light', (.083, .22, .36), glow=.35)


def obj(name, data, pos, parent=None, material=None):
    ob = bpy.data.objects.new(name, data)
    collection.link(ob)
    ob.parent = parent
    ob.location = pos
    if material:
        data.materials.append(material)
    return ob


def mesh(name, verts, faces, material, at=(0, 0, 0), parent=None, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    ob = obj(name, data, at, parent, material)
    if bevel:
        b = ob.modifiers.new('Radiused edges', 'BEVEL')
        b.width, b.segments, b.harden_normals = bevel, 5, True
        ob.modifiers.new('Panels', 'WEIGHTED_NORMAL')
    return ob


def loft(name, rings, material, parent=None, bevel=0):
    n = len(rings[0])
    pts = sum(rings, [])
    faces = [list(reversed(range(n))), list(range(len(pts)-n, len(pts)))]
    for k in range(0, len(pts)-n, n):
        for j in range(n):
            a, b = k+j, k+(j+1)%n
            faces.append([a, b, b+n, a+n])
    return mesh(name, pts, faces, material, parent=parent, bevel=bevel)


def box(pos, size, material, radius=0, parent=None):
    x, y, z = (i*.5 for i in size)
    ob = loft(material.name, [[(-x,-y,h), (x,-y,h), (x,y,h), (-x,y,h)]
                              for h in (-z,z)], material, parent, radius)
    ob.location = pos
    return ob


def tube(points, width, material, parent=None, closed=False):
    data = bpy.data.curves.new('Inlay', type='CURVE')
    data.dimensions = '3D'
    data.bevel_depth, data.bevel_resolution = width, 3
    s = data.splines.new('POLY')
    s.points.add(len(points)-1)
    for p, xyz in zip(s.points, points):
        p.co = (*xyz, 1)
    s.use_cyclic_u = closed
    return obj('Inlay', data, (0, 0, 0), parent, material)


def disk(at, r, depth, material, parent=None, bevel=.006):
    ob = loft('Round', [[(r*cos(i*tau/64), r*sin(i*tau/64), h)
                          for i in range(64)] for h in (-depth/2, depth/2)],
              material, parent, bevel)
    ob.location = at
    ob.rotation_euler.x = pi/2
    return ob


def light(pos, target, power, tint, size, parent=None, kind='AREA'):
    data = bpy.data.lights.new('Practical', type=kind)
    data.energy, data.color = power, tint
    if kind == 'AREA':
        data.shape, data.size = 'DISK', size
    else:
        data.shadow_soft_size = size
        data.use_shadow = False
    ob = obj('Practical', data, pos, parent)
    ob.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    return ob


def camera(parent, target, offset, width):
    data = bpy.data.cameras.new('Lens')
    data.type, data.ortho_scale = 'ORTHO', width
    cam = obj('Camera', data, Vector(target)+Vector(offset), parent)
    cam.rotation_euler = (-Vector(offset)).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    return cam


def animate(ob, prop, samples):
    # Key every frame for constant road speed and correct wheel rotation.
    for f, v in samples:
        setattr(ob, prop, v)
        ob.keyframe_insert(data_path=prop, frame=f)


def pin(at, r, parent, material=amber):
    pivot = obj('Location', None, at, parent)
    # Tangents into the point of a hollow enamel pin, open centre.
    verts, faces = [], []
    for j in range(80):
        a = j*tau/80
        k = 1 if sin(a) >= -.5 else 1/(abs(cos(a))*math.sqrt(.75) - .5*sin(a))
        for d, h in ((k,.105), (.406,.105), (.406,-.105), (k,-.105)):
            verts.append((r*d*cos(a), r*d*sin(a), r*h))
        for i in range(4):
            n = 4*j+i
            m = 4*j+(i+1)%4
            faces.append([n, (n+4)%320, (m+4)%320, m])
    mesh('Pin', verts, faces, material, parent=pivot, bevel=r*.04)
    return pivot


def vehicle(parent, frames, speed):
    # Loft smooth rounded rectangles, narrowing the shoulders into the glass.
    def shell(rows, mat):
        rings = []
        for z, rear, front, w, c in rows:
            ring = []
            for i in range(4):
                for j in range(10):
                    a = pi/2 * (i+j/9)
                    x = front-c if i in (0,3) else rear+c
                    y = w-c if i in (0,1) else c-w
                    ring.append((x+c*cos(a), y+c*sin(a), z))
            rings.append(ring)
        body = loft('Coachwork', rings, mat, parent)
        sub = body.modifiers.new('Soft panels', 'SUBSURF')
        sub.render_levels = 2
        for poly in body.data.polygons:
            poly.use_smooth = True

    shell([(.148,-1.79,1.81,.78,.32), (.156,-1.91,1.92,.887,.36),
           (.25,-1.99,2.018,.919,.39), (.38,-1.964,1.979,.901,.39)], dark)
    shell([(.233,-1.91,1.92,.887,.36), (.28,-2.02,2.046,.94,.414),
           (.47,-2.072,2.073,.964,.444), (.765,-2.065,2.058,.979,.48),
           (.98,-2,1.948,.965,.437), (1.089,-1.88,1.58,.896,.378),
           (1.12,-1.703,1.217,.844,.33)], pearl)
    shell([(1.028,-1.9,1.49,.932,.42), (1.118,-1.914,1.369,.906,.4),
           (1.44,-1.74,.938,.843,.38), (1.676,-1.55,.595,.777,.353),
           (1.743,-1.225,.35,.718,.36)], glass)
    shell([(1.58,-1.597,.66,.784,.32), (1.621,-1.613,.662,.793,.34),
           (1.755,-1.357,.413,.766,.39), (1.795,-1.002,.164,.552,.25),
           (1.80,-.897,.075,.45,.184)], pearl)
    for side in (-1, 1):
        def line(points, w, mat):
            tube([(x,y*side,z) for x,y,z in points], w, mat, parent)

        line([(.349,.771,1.61), (.676,.839,1.41), (1.105,.895,1.07)], .032, pearl)
        line([(-1.298,.772,1.611), (-1.474,.833,1.419), (-1.61,.891,1.079)], .055, pearl)
        line([(-.4,.78,1.596), (-.36,.849,1.41), (-.305,.928,1.072)], .043, dark)
        line([(-1.551,.919,1.072), (-.305,.933,1.072), (1.11,.92,1.072)], .014, steel)
        line([(-.31,.933,1.071), (-.31,.976,.819), (-.31,.969,.542), (-.31,.948,.29)], .006, dark)
        box((.843,side*.97,1.121),(.222,.207,.139), dark,.067,parent)
        box((.84,side*1.017,1.153),(.218,.165,.087), pearl,.041,parent)
        for x in (-1.039,-.098):
            box((x,side*.96,.914),(.177,.045,.039),steel,.019,parent)
        # Two independent round headlights and two round tail lights.
        for sign, r, lamp in [(1,.163,ice), (-1,.125,red)]:
            housing = obj('Round lamp', None, (sign*1.993,side*.608,.749 if sign>0 else .863), parent)
            housing.rotation_euler = (radians(-12),0,sign*pi/2+side*sign*.295)
            for d, radius, surface in [(0,r+.033,dark), (.055,r+.017,steel), (.071,r,lamp)]:
                disk((0,-d,0),radius,.118 if d==0 else .042,surface,housing,.018)
        light((2.4,side*.62,.62), (4.7,side*.62,.015), 48, (.43,.77,1),.29,parent,'SPOT').data.spot_size = 1.28
        light((-2.22,side*.66,.59), (0,0,0), 6, (1,.023,.004),.34,parent,'POINT')
        for x in (-1.282,1.291):
            y = side*.935
            disk((x,y,.403),.463,.105,dark,parent,.033)
            spin = obj('Axle', None, (x,y,.397), parent)
            disk((0,side*.013,0),.397,.22,ink,spin,.056)
            disk((0,side*.124,0),.281,.024,steel,spin)
            disk((0,side*.14,0),.254,.018,dark,spin)
            for j in range(5):
                a = j*tau/5
                spoke = box((.16*cos(a),side*.154,.16*sin(a)),
                            (.195,.023,.073),pearl,.011,spin)
                spoke.rotation_euler.y = -a
            disk((0,side*.164,0),.098,.024,steel,spin)
            disk((0,side*.18,0),.061,.022,dark,spin)
            animate(spin, 'rotation_euler', [(f,(0,speed*(f-1)/.397,0)) for f in frames])
    light((3,-4,6), (0,0,.62), 520, (.64,.81,1), 5, parent)
    light((-1.2,3.5,2.84), (0,0,.84), 520, (1,.55,.235), 2.0, parent)
    light((-4,-2,2.3), (0,0,.89), 200, (.19,.65,1), 4, parent)


def city():
    box((5,0,-.151), (90,55,.29), road)
    for y in (-3.88, 2.14):
        box((5,y,0), (90,.082,.012), stripe)
        box((5,y+math.copysign(.73,y),.091), (90,1,.216), concrete,.033)
    for x in range(-20,36,4):
        box((x,-1.92,0), (1.8,.102,.015),stripe)
    box((4,5.82,.08), (76,6,.17),blue)
    for x in range(-18,34,4):
        box((x,4.9,.167), (3.96,4.3,.06),concrete,.014)
    # Batch window panes so the skyline has only one draw call per colour.
    panes = {m: [] for m in (dim,sky,warm,glass)}
    for row in range(2):
        for i in range(-6,9 if args.shot == "link" else 6):
            x, y = i*4.7+1.6*row, 7+row*5
            h = rng.uniform(3.2,8.6)+row*6
            box((x,y+1.6,h*.5), (4.22,3.2,h), (dark,blue,glass)[i%3],.074)
            box((x,y+1.6,h), (4.28,3.26,.138),steel,.034)
            for j in range(5):
                for k in range(int(h/.82)):
                    left, bot = x-1.874+j*.792, .34+k*.82
                    mat = rng.choices(list(panes), weights=[6,2,1,8])[0]
                    panes[mat].extend([(left+a,y-.012,bot+b)
                                       for a,b in ((0,0),(.56,0),(.56,.485),(0,.485))])
    for mat, v in panes.items():
        mesh('Apartments', v, [list(range(i,i+4)) for i in range(0,len(v),4)], mat)
    for x in range(-17,41 if args.shot == "link" else 29,6):
        box((x,3.1,1.97),(.086,.086,3.64),steel,.024)
        box((x,2.85,3.785),(.21,.855,.114),dark,.051)
        box((x,2.624,3.725),(.174,.37,.04),warm,.016)
        light((x,2.59,3.615),(0,0,0),94,(1,.49,.18),.55,None,'POINT')
        for dx in (1.55,2.61):
            box((x+dx,3.96,.52),(.117,.117,1.1),dark,.035)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.634, location=(x+dx,3.96,1.365))
            tree = bpy.context.object
            tree.scale.z = rng.uniform(1.2,1.85)
            tree.data.materials.append(pine)
        box((x+2.08,3.96,.338),(2.72,1.05,.38),dark,.075)
    light((0,0,8),(2,4,0),1.3,(.32,.53,1),1,None,'SUN')


def phone(cam, frames):
    # The inset is a second miniature, built in the camera's local XY plane.
    # One local unit subtends one output pixel. +Y points up.
    stage = obj('Data flow', None, (0,0,-4.75), cam)
    stage.scale = (cam.data.ortho_scale/1920,)*3
    phone = obj('App', None, (510,28,0), stage)
    phone.rotation_euler.y = -.1
    bezel = paint('Phone edge', (.21,.33,.48), .29, .65, .27)
    screen = paint('Screen', (.007,.021,.049), glow=.8)
    city_block = paint('District', (.037,.107,.19), glow=.58)
    street_line = paint('Grid', (.146,.309,.457), glow=.98)
    box((0,0,0), (433,724,58),bezel,28,phone)
    box((0,0,14), (427,718,48),ink,23,phone)
    box((0,0,26), (396,686,34),screen,16,phone)
    box((0,314,45), (79,9,5),steel,2,phone)
    box((0,-317,45), (116,6,5),sky,2,phone)
    box((216,80,0),(9,103,19),bezel,4,phone)
    for x in [-118, 0, 118]:
        for y in [-228, -98, 32, 162]:
            box((x,y,44), (97,111,6),city_block,2,phone)
    for x in [-59, 59]:
        tube([(x,-281,49), (x,215,49)], 3, street_line,phone)
    for y in [-163,-33,97]:
        tube([(-169,y,49), (169,y,49)], 3, street_line,phone)
    tube([(-169,-33,52), (169,-33,52)], 5, gold,phone)
    marker = pin((0,0,70), 37, phone)
    animate(marker, 'location', [(f,(-117+234*(f-1)/199,43,71)) for f in frames])
    # Match the pin's travel to the car along the road.
    trail = box((0,0,60), (1,9,8), amber,0,phone)
    animate(trail, 'location', [(f,(-118+117*(f-1)/199,-33,60)) for f in frames])
    animate(trail, 'scale', [(f,(2+234*(f-1)/199,1,1)) for f in frames])

    def arc(t):
        return (-377+656*t, 222-109*t+313*t*(1-t), 38)
    path = [arc(i/120) for i in range(121)]
    tube(path, 6, ink,stage)
    tube([(x,y,z+4) for x,y,z in path], 3, amber,stage)
    packet = pin((0,0,0), 28, stage)
    poses, scales = [], []
    for f in frames:
        u = ((f-1) % 67)/66
        x,y,z = arc(u*u*(3-2*u))
        poses.append((f,(x,y+59,z+10)))
        w = min(1, u*7, (1-u)*7)
        scales.append((f,(w,w,w)))
    animate(packet,'location',poses)
    animate(packet,'scale',scales)


def street():
    frames = range(1, scene.frame_end+1)
    rig = obj('Tracking', None, (0,0,0))
    speed = .081
    animate(rig, 'location', [(f, (speed*(f-1)+(8.10 if args.shot=="link" else 0),0,0)) for f in frames])
    city()
    vehicle(rig, frames, speed)
    if args.shot == 'street':
        cam = camera(rig, (.57,0,1.28), (6,-11,4.14), 12.45)
    else:
        cam = camera(rig, (2.973,.811,1.36), (3,-11,4.14), 12.45)
        phone(cam, frames)
    marker = pin((0,0,2.896),.39,rig)
    marker.rotation_euler = cam.rotation_euler
    tube([(.21*cos(j*tau/64),.21*sin(j*tau/64),1.82) for j in range(64)], .015, amber,rig,True)


def cockpit():
    # Dimensions in centimetres on the face of the dashboard. 1 cm = 10 px.
    camera(None,(0,0,0),(0,-180,0),192)
    face = paint('Display', (.003,.008,.016), .53)
    leather = paint('Leather', (.021,.039,.061), .59)
    silver = paint('Trim', (.36,.45,.52), .31,.69)
    moon = paint('Night sky', (.014,.061,.151),glow=.48)
    box((0,81,31), (210,7,70),moon)
    for x in range(-104,104,9):
        h = rng.uniform(12,31)
        box((x,65,h/2+22), (8.8,8,h), rng.choice((dark,ink,blue)),.6)
        for i in range(2):
            for j in range(4):
                box((x+4*i-2,60,h+19-j*4), (2,1,2),rng.choice((dim,warm,dim,sky)),.4)
    box((0,19,-10),(252,24,86),leather,8)
    box((0,10,7),(247,12,28),dark,5)
    box((0,5,-10),(228,6,36),leather,2)
    for z in [17,16.1,-24]:
        box((0,3,z),(249,3,.43),silver,.19)
    for x in [-86,86]:
        box((x,2,0),(25,4,21),steel,1.82)
        box((x,.85,0),(24,3,20),ink,1.39)
        for z in range(-8,10,3):
            box((x,-.66,z),(23,2,.6),dark,.25)
        box((x,-1.54,1),(9,1.5,1.7),steel,.69)
        disk((x,1,-19),5.45,5.2,dark,bevel=.9)
        disk((x,-1.7,-19),4.32,.91,silver,bevel=.39)
        disk((x,-2.21,-19),3.99,.69,ink,bevel=.29)
        box((x,-2.63,-15.67),(.32,.32,1.07),sky,.13)
    for j in range(2):
        tube([(-123+41*cos(a*pi/100),-34-.1*j,-24+41*sin(a*pi/100)) for a in range(-61,87)],
             4.83-j*.19, leather if j==0 else dark)
    box((0,0,4),(139,16,72),steel,6)
    box((0,-2,4),(138.3,14.2,71.3),ink,5.64)
    box((0,-7.4,4),(131,4,65.8),face,1.81)
    light((-44,-32,65),(0,0,0),105000,(.41,.68,1),57)
    light((99,-48,33),(41,0,0),69000,(1,.55,.21),55)
    light((-121,-48,20),(-70,0,0),47000,(.47,.74,1),25)
    if args.shot == 'lamp':
        lamp = paint('Lamp', (.084,.035,.006),glow=.15)
        pr = lamp.node_tree.nodes.get('Principled BSDF').inputs
        pr['Emission Color'].default_value = (1,.248,.007,1)
        for f in range(1,26):
            u = min(1,max(0,(f-5)/20))
            pr['Emission Strength'].default_value = .04+1.9*u*u*(3-2*u)
            pr['Emission Strength'].keyframe_insert(data_path='default_value',frame=f)
        pivot = obj('Telltale lamp',None,(0,-10,12))
        pivot.rotation_euler.x = pi/2
        pin((0,2,0),5.6,pivot,lamp)
        for d in [-1,1]:
            for r in [10,14]:
                tube([(d*r*cos(i*pi/100),2+r*sin(i*pi/100),0) for i in range(-22,23)],
                     .49,lamp,pivot)


if __name__ == '__main__':
    if args.shot in ('street', 'link'):
        street()
    else:
        cockpit()
    scene.render.filepath = str(out / (args.shot+'-####.png'))
    if args.still:
        scene.frame_set(args.still)
        scene.render.filepath = str(out / f'{args.shot}-{args.still:04}.png')
        bpy.ops.render.render(write_still=True)
    else:
        bpy.ops.render.render(animation=True)

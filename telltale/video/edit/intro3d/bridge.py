"""Telltale v5. The bridge, table and top-down map share one fictional crossing.

Run in Blender with -- lift or -- map. Output indices start at zero within
each shot. See ../README.md for the AppKit texture and the quarter-size pass.
"""
import argparse
from math import atan2, cos, hypot, pi, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from scene import (amber, blue, box, camera, concrete, dark, dim, disk, glass,
                   gold, ink, light, loft, mesh, obj, paint, pearl, pin,
                   pine, rng, road, scene, sky, steel, tube, vehicle, warm)

out = HERE.parent / 'out' / 'v5'


def lens(target, offset, mm=55, f=.16, focus=None):
    cam = camera(None, target, offset, 1)
    cam.data.type = 'PERSP'
    cam.data.lens = mm
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (Vector(focus or target)-cam.location).length
    cam.data.dof.aperture_fstop = f
    cam.data.dof.aperture_blades = 8
    return cam


def car(x, y, z, k):
    rig = obj("Hatch", None, (x, y, z))
    rig.scale = (k,)*3
    vehicle(rig, [], 0)
    ring = tube([(.215*cos(j*tau/64), .215*sin(j*tau/64), 1.82) for j in range(64)], .018, amber, rig, True)
    for b in rig.children:
        if b.type == 'LIGHT':
            b.data.energy *= k*k
            if b.data.type == 'AREA':
                b.data.size *= k
            else:
                b.data.shadow_soft_size *= k
    return rig, ring


def rounded_slab(x, y, z, w, d, r, h, m, bev=.01):
    def loop(t):
        return [(x+sx*(w/2-r)+r*cos(pi/2*(i+j/18)), y+sy*(d/2-r)+r*sin(pi/2*(i+j/18)), t)
            for i, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]) for j in range(19)]
    return loft('Radiused', [loop(z-h/2), loop(z+h/2)], m, bevel=bev)


def vertical_disk(at, r, h, m, b=.006):
    ob = disk(at, r, h, m, bevel=b)
    ob.rotation_euler.x = 0
    return ob


def lathe(x, y, profile, m):
    n = 96
    vs = [(x+r*cos(j*tau/n), y+r*sin(j*tau/n), z) for r, z in profile for j in range(n)]
    fs = [(i*n+j, i*n+(j+1)%n, (i+1)*n+(j+1)%n, (i+1)*n+j) for i in range(len(profile)-1) for j in range(n)]
    ob = mesh("Thrown porcelain", vs, fs, m)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def noise(m, lo, hi, sc=(1, 1, 1), scale=3, bump=.0):
    t = m.node_tree
    v = t.nodes.new('ShaderNodeTexCoord')
    n = t.nodes.new('ShaderNodeTexNoise')
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = 4
    tr = t.nodes.new('ShaderNodeVectorMath')
    tr.operation = 'MULTIPLY'
    tr.inputs[1].default_value = sc
    t.links.new(v.outputs['Object'], tr.inputs[0])
    t.links.new(tr.outputs[0], n.inputs['Vector'])
    ramp = t.nodes.new("ShaderNodeValToRGB")
    for e, c, f in zip(ramp.color_ramp.elements, [lo, hi], [.28, .72]):
        e.position = f
        e.color = (*c, 1)
    t.links.new(n.outputs[0], ramp.inputs[0])
    bs = t.nodes.get("Principled BSDF")
    t.links.new(ramp.outputs[0], bs.inputs[0])
    if bump:
        b = t.nodes.new("ShaderNodeBump")
        b.inputs["Distance"].default_value = bump
        t.links.new(n.outputs[0], b.inputs["Height"])
        t.links.new(b.outputs[0], bs.inputs["Normal"])
    return m


def texture(file, emit=0, alpha=False):
    m = paint(file, (.02, .03, .05), .52)
    tree = m.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(out/(file+'.png')))
    color = tex.outputs['Color']
    if alpha:
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.inputs[1].default_value = (.003, .01, .025, 1)
        tree.links.new(tex.outputs["Alpha"], mix.inputs[0])
        tree.links.new(color, mix.inputs[2])
        color = mix.outputs[0]
    bs = tree.nodes.get("Principled BSDF").inputs
    tree.links.new(color, bs['Base Color'])
    tree.links.new(color, bs['Emission Color'])
    bs['Emission Strength'].default_value = emit
    return m


def printed_mesh(verts, faces, uvs, m):
    ob = mesh("Print", verts, faces, m)
    layer = ob.data.uv_layers.new()
    for f in ob.data.polygons:
        for i in f.loop_indices:
            layer.data[i].uv = uvs[ob.data.loops[i].vertex_index]
    return ob


def printed_face(x, y, z, w, h, m):
    uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
    return printed_mesh([(x+w*(u-.5), y+h*(v-.5), z) for u, v in uv], [[0, 1, 2, 3]], uv, m)


def table():
    cam = lens((0, 0, .75), (5.45, -19.37, 16.05), 52, .091, (0, 0, 1.15))
    wood = noise(paint('Walnut', (.1, .1, .1), .4), (.04, .014, .009), (.175, .085, .052), (.13, 4, .3), 3, .005)
    box((0, 0, -.22), (60, 45, .44), wood)
    ceramic = paint('Celadon', (.23, .29, .31), .205)
    x, y = 6.04, 5.9
    lathe(x, y, [(0, .03), (1.33, .03), (2.17, .21), (2.23, .27), (2.2, .33),
               (2.04, .32), (1.32, .14), (.01, .13)], ceramic)
    lathe(x, y, [(.01, .14), (.84, .14), (1.06, .23), (1.22, .62), (1.31, 1.72),
               (1.32, 2.35), (1.3, 2.39), (1.25, 2.4), (1.22, 2.37),
               (1.2, .51), (.12, .4)], ceramic)
    tube([(x+1.23+.82*cos(j*pi/64-pi/2), y, 1.4+.68*sin(j*pi/64-pi/2)) for j in range(65)], .144, ceramic)
    vertical_disk((x, y, 2.03), 1.213, .036, paint('Coffee', (.024, .009, .005), .23))
    tube([(x+1.17*cos(j*tau/96), y+1.17*sin(j*tau/96), 2.053) for j in range(96)], .032, gold, None, True)
    # Machined edge, dark polished cover, hardware speaker and side keys.
    alloy = paint('Machined silver', (.4, .5, .58), .23, .72)
    rounded_slab(0, 0, .243, 12.6, 6.35, .89, .475, alloy, .079)
    rounded_slab(0, 0, .245, 12.617, 6.366, .89, .202, dark, .014)
    rounded_slab(0, 0, .462, 12.55, 6.304, .87, .106, ink, .038)
    rounded_slab(0, 0, .52, 12.39, 6.15, .799, .04, glass)
    for dx in [-3.7, -2.59]:
        box((dx, -3.205, .248), (.94, .12, .178), alloy, .055)
    box((1.69, -3.20, .25), (1.36, .085, .166), steel, .04)
    for a in [-5.02, 4.9]:
        box((a, -3.184, .25), (.048, .012, .29), ink)
    box((6.297, 0, .241), (.026, 1.04, .18), ink, .012)
    for k in range(7):
        for t in [-1, 1]:
            g = disk((6.298, t*(.82+.146*k), .254), .046, .023, ink)
            g.rotation_euler = (0, pi/2, 0)
    vertical_disk((-6.04, 1.09, .551), .104, .022, steel)
    vertical_disk((-6.04, 1.09, .57), .087, .022, ink)
    vertical_disk((-6.055, 1.089, .586), .039, .013, glass)
    water = noise(paint('River', (.02, .18, .25), .25, .31), (.004, .042, .11), (.021, .237, .37), (1, 1, 1), 2, .021)
    rounded_slab(0, 0, .535, 11.8, 5.89, .63, .026, water)
    rounded_slab(-6.045, 0, .55, .151, 1.61, .05, .017, steel)
    rounded_slab(-6.043, 0, .562, .10, 1.565, .036, .017, ink)
    # Banks and a row of buildings.
    for s in [-1, 1]:
        rounded_slab(s*4.5, 0, .624, 2.49, 5.28, .28, .185, dark, .021)
        rounded_slab(s*4.5, 0, .726, 2.43, 5.22, .28, .038, blue, .013)
        box((s*4.47, 0, .765), (2.45, 1.89, .052), road, .009)
        for j, h in enumerate([1.17, 1.8, 1.05, .57]):
            xx = s*[3.62, 4.34, 5.14, 5.24][j]
            yy = [2.03, 2.18, 2.05, 1.3][j]
            h *= 1 if s > 0 else .79
            box((xx, yy, .74+h/2), (.61, .67, h), [blue, concrete, dark, blue][j], .039)
            box((xx, yy, .74+h+.033), (.47, .53, .076), concrete, .025)
            for b in range(int((h-.03)/.187)):
                for a in [-1, 0, 1]:
                    if rng.random() < .34:
                        continue
                    mat = rng.choice([warm, dim, dim, sky])
                    box((xx+a*.155, yy-.338, .84+.187*b), (.078, .012, .09), mat, .003)
                    box((xx+.308, yy+a*.155, .84+.187*b), (.012, .078, .09), mat, .003)
        for j in range(3):
            box((s*(3.79+j*.67), -1.735, .82), (.48, 1.04, .155), concrete, .027)
            for n in [-1, 1]:
                xx, yy = s*(3.79+j*.67), -1.735+n*.247
                vertical_disk((xx, yy, 1), .038, .24, steel)
                bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.215, location=(xx, yy, 1.21))
                ob = bpy.context.object
                ob.scale = (.86, .86, 1.35)
                ob.data.materials.append(pine)
        for j in range(38):
            x, y = rng.uniform(-3.08, 3.08), s*rng.uniform(1.08, 2.59)
            box((x, y, .556), (rng.uniform(.06, .39), .016, .009), rng.choice([dim, dim, sky, blue]), .003)
    # One centred lane with two solid edges. Only the far arch rises above the deck.
    box((0, 0, .723), (6.91, 1.96, .105), steel, .015)
    box((0, 0, .778), (11.42, 1.89, .04), road, .012)

    for s in [-1, 1]:
        box((0, s*.865, .81), (11.415, .043, .018), pearl)
        box((0, s*.94, .837), (11.39, .088, .085), steel, .014)
        box((0, s*.984, .84), (6.79, .019, .028), warm)
    arch = paint("Ivory enamel", (.61, .5, .36), .275, .32, .19)
    for y in [1.01, 1.24]:
        path = [(j*.055, y, .78+1.09*(1-(j/60)**2)) for j in range(-60, 61)]
        tube(path, .063, arch)
        tube([(a, b-.056, c) for a, b, c in path], .018, warm)
        for j in range(-8, 9):
            a = j*.366
            tube([(a, y, .83), (a, y, .78+1.09*(1-(a/3.3)**2))], .012, steel)
    for sx in [-1, 1]:
        for xx in [2.92, 4.67]:
            x = sx*xx
            tube([(x, .955, .82), (x, .955, 1.55), (x, .76, 1.7), (x, .55, 1.7)], .021, steel)
            box((x, .55, 1.67), (.091, .23, .062), warm, .028)
            light((x, .53, 1.56), (0, 0, 0), 4, (1, .52, .19), .155, kind='POINT')
    rig, ring = car(0, 0, .799, .59)
    p = pin((0, 0, 3.32), .494, None)
    p.rotation_euler = cam.rotation_euler
    screen = paint('App plaque', (.003, .01, .025), .52, 0, 2.05)
    plaque = rounded_slab(0, -1.954, .606, 4.95, 1.032, .21, .073, screen, .015)
    label = printed_face(0, -1.954, .647, 4.58, .84, texture("app", 2.05, True))
    light((-5, 4, 8), (0, 0, 0), 1050, (1, .56, .32), 5)
    light((4, -3, 7), (0, 0, 0), 660, (.59, .79, 1), 6)
    light((8, 4, 6), (1, 0, .34), 1320, (.12, .55, 1), 3)
    light((-6, -6, 3), (-3, 0, .1), 335, (.6, .8, 1), 4)

    return cam, rig, ring, p, plaque, label


def span():
    cam = camera(None, (0, 0, 0), (0, -.0001, 22), 19.2)
    cam.rotation_euler = (0, 0, 0)
    scene.world.color = (.009, .021, .032)
    # Top down. Place origin at x960 y540. In this layout, 1 scene unit = 100 pixels.
    frame = paint("Satin edge", (.24, .38, .48), .25, .6)
    rounded_slab(0, 0, 0, 16.3, 7.89, 1.02, .39, frame, .075)
    rounded_slab(0, 0, .204, 16.22, 7.8, 1.01, .16, ink, .057)
    rounded_slab(0, 0, .282, 16.02, 7.66, .96, .053, glass, .02)
    box((0, 0, -.43), (37, 25, .4), dark)
    for pos in (-4.84, -3.42, 2.9):
        box((pos, -3.954, 0), (1.25, .15, .145), steel, .04)
    roadbed = paint("Minor streets", (.036, .108, .197), .48, 0, .58)
    river = paint("Channel", (.001, .035, .095), .4, 0, .22)
    tint = paint("Wharf", (.046, .327, .43), .43, 0, .53)
    rounded_slab(0, 0, .319, 15.03, 7.08, .643, .024, roadbed)
    rounded_slab(-7.741, 0, .324, .113, 1.96, .056, .013, steel)
    rounded_slab(-7.74, 0, .336, .089, 1.92, .044, .013, ink)
    vertical_disk((-7.741, 1.34, .337), .113, .025, steel)
    vertical_disk((-7.741, 1.34, .358), .091, .023, ink)
    mats = [paint("Block", c, .51, 0, .45) for c in [(.018, .054, .092), (.012, .033, .074),
                                                (.015, .043, .078), (.024, .056, .112)]]
    # A pair of fictional quays. One southern and one northern dogleg.
    path = [(-3.22, -3.54), (-3.22, -2.864), (-1.255, -1.44), (-1.255, .59), (.62, 2.10), (.62, 3.54)]

    def track(points, width, height, m):
        left = []
        right = []
        for i, (x, y) in enumerate(points):
            a = Vector(points[max(0, i-1)])
            b = Vector(points[i])
            c = Vector(points[min(len(points)-1, i+1)])
            d1 = (b-a).normalized() if i else (c-b).normalized()
            d2 = (c-b).normalized() if i != len(points)-1 else d1
            d = (d1+d2).normalized()
            n = Vector((d.y, -d.x))*(width/2)/d1.dot(d)
            left.append((x-n.x, y-n.y, height))
            right.append((x+n.x, y+n.y, height))
        mesh("Channel", left+right[::-1], [list(range(2*len(points)))], m)

    for y1, y2 in [(-3.39, -2.19), (-2.06, -.56), (-.16, 1.39), (1.52, 2.45), (2.58, 3.39)]:
        for x1, x2 in [(-7.33, -5.69), (-5.56, -4.48), (-4.35, -2.68), (-2.55, -1.02),
                       (-.89, .00), (.13, 1.72), (1.85, 3.91), (4.04, 5.42), (5.55, 7.33)]:
            if y1 == -3.39 or y2 == 3.39:
                if x1 < -7:
                    x1 += .13
                if x2 > 7:
                    x2 -= .13
            if rng.random() < .31:
                h = (y2-y1-.06)/2
                for yo in [y1+h*.5, y2-h*.5]:
                    rounded_slab((x1+x2)/2, yo, .338, x2-x1, h, .071, .012, rng.choice(mats), .004)
            else:
                rounded_slab((x1+x2)/2, (y1+y2)/2, .338, x2-x1, y2-y1, .104, .012, rng.choice(mats), .004)
    track(path, 2.23, .355, tint)
    track(path, 2.14, .36, river)
    for i in range(66):
        y = rng.uniform(-3.33, 3.33)
        for (xa, ya), (xb, yb) in zip(path, path[1:]):
            if ya <= y <= yb:
                x = xa+(xb-xa)*(y-ya)/(yb-ya)+rng.uniform(-.86, .86)
                box((x, y, .367), (rng.uniform(.057, .25), .018, .004), dim)
    rounded_slab(0, -.36, .384, 15.02, .313, .04, .018, dim)
    rounded_slab(-1.255, -.36, .398, 2.43, .38, .039, .018, steel)
    rounded_slab(-1.255, -.36, .407, 2.43, .285, .026, .015, glass)
    # Orthographic projection of the amber rule at (835, 576) in the recorded Sharing tile.
    rounded_slab(-1.25, -.36, .431, 2.42, .043, .02, .015, amber)
    marker = pin((-1.255, 1.28, .647), .82, None)
    screen = paint('App plaque', (.003, .01, .025), .52, 0, 2.05)
    rounded_slab(-1.255, -1.869, .518, 5.33, 1.098, .19, .088, screen, .024)
    printed_face(-1.255, -1.869, .564, 4.96, .87, texture("app", 2.05, True))
    light((5, 6, 9), (0, 0, 0), 620, (.51, .8, 1), 6)
    light((-9, -6, 5), (-5, 0, .2), 392, (.28, .57, 1), 4)
    return marker


def ease(u):
    u = min(1., max(0., u))
    return u*u*u*(10 + u*(-15 + 6*u))


def travel(t):
    # Integrate velocity. The car rolls at a constant speed during tracking,
    # coasts down smoothly on the lift, then advances across the locked wide.
    u = max(0., min(1., (t-2.0)/2.2))
    integral = 2.2*(.5 - u + u**4*(2.5 + u*(-3 + u)))
    return .185*(t-5.10) - .49*(max(0., 2.-t) + integral)


def lift():
    cam, rig, ring, marker, plaque, label = table()
    # The low lens sees through to a distant fictional skyline beyond the
    # table. All of it exits the frustum naturally as the crane ascends.
    night = paint("Dusk", (.012, .043, .103), glow=.72)
    box((-17, 33, 1), (100, 1, 34), night)
    for j in range(20):
        h = rng.uniform(1.7, 6.2)
        x = -37+j*1.9
        box((x, 25, h/2-1), (1.84, 1.25, h+2), rng.choice([dark, road, blue]), .04)
        for i in range(3):
            for row in range(int(h/.57)):
                if rng.random() < .53:
                    box((x+.47*(i-1), 24.36, h-.42-row*.57),
                        (.17, .05, .21), rng.choice([warm, dim, dim, sky]), .02)
    # Glass lettering fades in when the whole plaque fits in frame.
    face_materials = [surface.data.materials[0] for surface in (plaque, label)]
    for material in face_materials:
        material.surface_render_method = 'BLENDED'
        material.use_transparency_overlap = False

    # Motion vectors come only from the car and axles. Set the camera and
    # the artwork once per render, keeping both fixed through each shutter.
    axles = [ob for ob in rig.children if ob.name.startswith('Axle')]
    assert len(axles) == 4
    for f in range(-1, 152):
        x = travel(f/25)
        rig.location.x = x
        rig.keyframe_insert(data_path='location', frame=f)
        for axle in axles:
            axle.rotation_euler.y = x/(.59*.397)
            axle.keyframe_insert(data_path='rotation_euler', frame=f)

    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = .32
    end = Vector((5.45, -19.37, 16.05))
    yaw = atan2(end.x, -end.y)
    pitch = atan2(end.z, hypot(end.x, end.y))

    def pose(f):
        t = f/25
        u = ease((t-1.8)/2.4)
        x = travel(t)
        # Interpolate log distance, so the change of projected size eases
        # at both ends of the crane. The lens stays at 52 mm.
        radius = 5.97*(end.length/5.97)**u
        a = .568 + (yaw-.568)*u
        b = .116 + (pitch-.116)*u
        offset = Vector((cos(b)*sin(a), -cos(b)*cos(a), sin(b)))*radius
        target = Vector((x*(1-u), 0, 1.257-.507*u))
        cam.location = target+offset
        cam.rotation_euler = (-offset).to_track_quat('-Z', 'Y').to_euler()
        cam.data.dof.focus_distance = (cam.location-Vector((x*(1-u), 0, 1.34-.19*u))).length
        cam.data.dof.aperture_fstop = .48*(.091/.48)**u
        for material, start in zip(face_materials, (3.02, 3.14)):
            bsdf = material.node_tree.nodes.get('Principled BSDF')
            opacity = ease((t-start)/.48)
            if bsdf.inputs['Alpha'].default_value != opacity:
                bsdf.inputs['Alpha'].default_value = opacity
        reveal = ease((t-3.36)/.72)
        marker.rotation_euler = cam.rotation_euler
        marker.scale = (max(.0001, reveal),)*3
        marker.location = (x, 0, 1.91+1.41*reveal)
        ring.location.z = 1.82*(ease((t-3.22)/.42)-1)
        ring.scale.x = ring.scale.y = max(.0001, ease((t-3.22)/.42))

    return pose


def map_shot():
    marker = span()

    def pose(f):
        marker.location.x = -1.25 - .68*(1-ease((f-18)/60))

    return pose


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('shot', choices=['lift', 'map'])
    parser.add_argument('--test', action='store_true')
    parser.add_argument('--samples', type=int)
    parser.add_argument('--still', type=int)
    parser.add_argument('--start', type=int, default=0)
    parser.add_argument('--end', type=int)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    dest = out / ('test' if args.test else 'full')
    dest.mkdir(exist_ok=True, parents=True)
    scene.render.resolution_percentage = 25 if args.test else 100
    scene.eevee.taa_render_samples = args.samples or (6 if args.test else 64)
    limit = 149 if args.shot == 'lift' else 78
    last = limit
    first = args.start
    if args.end is not None:
        last = args.end
    if args.still is not None:
        first = last = args.still
    assert 0 <= first <= last <= limit
    scene.frame_start, scene.frame_end = first, last
    pose = lift() if args.shot == 'lift' else map_shot()

    def before_render(scene):
        pose(scene.frame_current)
        print('Camera', scene.frame_current, tuple(round(v, 3) for v in scene.camera.location), flush=True)

    bpy.app.handlers.render_pre.append(before_render)
    scene.frame_set(first)
    pose(first)
    scene.render.filepath = str(dest / (args.shot+'-####.png'))
    bpy.ops.render.render(animation=True)


if __name__ == '__main__':
    main()

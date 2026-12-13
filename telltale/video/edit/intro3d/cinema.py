"""Original geometry and render utilities for the Telltale Cycles plates."""
from math import cos, sin, tau
from pathlib import Path
from time import monotonic

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / 'out' / 'v6'


def setup(width, samples=256, threshold=.08):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use = device.type == 'METAL'
    gpu = [d.name for d in prefs.devices if d.use]
    if not gpu:
        raise RuntimeError('Requires a Metal device')
    print('Cycles devices:', gpu, flush=True)
    c = scene.cycles
    c.device = 'GPU'
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_min_samples = 4 if width < 2000 else 8
    c.adaptive_threshold = threshold
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_use_gpu = True
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = 5
    c.diffuse_bounces = 2
    c.glossy_bounces = 3
    c.transmission_bounces = 4
    c.transparent_max_bounces = 10
    c.volume_bounces = 0
    c.sample_clamp_indirect = 4
    c.seed = 319
    scene.world = bpy.data.worlds.new('Night')
    scene.world.color = (.021, .043, .093)
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = width, width*9//16
    scene.render.fps = 25
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.compression = 8
    scene.render.use_persistent_data = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    return scene


def render(scene, file):
    file.parent.mkdir(exist_ok=True, parents=True)
    scene.render.filepath = str(file)
    start = monotonic()
    bpy.ops.render.render(write_still=True)
    print(f'MEASURED {file.name} width={scene.render.resolution_x} '
          f'samples={scene.cycles.samples} threshold={scene.cycles.adaptive_threshold} '
          f'seconds={monotonic()-start:.3f}', flush=True)


def mat(name, color, rough=.35, metal=0, emit=0, coat=0, glass=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value = (*color, 1)
    p['Roughness'].default_value = rough
    p['Metallic'].default_value = metal
    p['Coat Weight'].default_value = coat
    p['Coat Roughness'].default_value = .105
    p['Transmission Weight'].default_value = glass
    if emit:
        p['Emission Color'].default_value = (*color, 1)
        p['Emission Strength'].default_value = emit
    return m


def grain(m, scale, depth, low, high, stretch=(1,1,1)):
    tree = m.node_tree
    bs = tree.nodes.get('Principled BSDF')
    coord = tree.nodes.new('ShaderNodeTexCoord')
    mult = tree.nodes.new('ShaderNodeVectorMath')
    mult.operation = 'MULTIPLY'
    mult.inputs[1].default_value = stretch
    tree.links.new(coord.outputs['Object'], mult.inputs[0])
    n = tree.nodes.new('ShaderNodeTexNoise')
    tree.links.new(mult.outputs[0], n.inputs[0])
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = 3
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    for element, color, x in zip(ramp.color_ramp.elements, (low,high), (.22,.77)):
        element.color = (*color,1)
        element.position = x
    tree.links.new(n.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], bs.inputs[0])
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = depth
    tree.links.new(n.outputs[0], bump.inputs['Height'])
    tree.links.new(bump.outputs[0], bs.inputs['Normal'])
    return m


def obj(name, data=None, at=(0,0,0), parent=None, material=None):
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    ob.location = at
    if material:
        data.materials.append(material)
    return ob


def mesh(name, verts, faces, m, parent=None, at=(0,0,0), bevel=0, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    ob = obj(name, data, at, parent, m)
    if smooth:
        for p in data.polygons:
            p.use_smooth = True
    if bevel:
        b = ob.modifiers.new('Edge roll', 'BEVEL')
        b.width, b.segments, b.harden_normals = bevel, 4, True
        ob.modifiers.new('Weighted', 'WEIGHTED_NORMAL')
    return ob


def box(at, dims, m, bevel=0, parent=None):
    x,y,z = (v/2 for v in dims)
    v = [(a,b,c) for c in (-z,z) for a,b in ((-x,-y),(x,-y),(x,y),(-x,y))]
    f = [(0,3,2,1),(4,5,6,7)]+[(i,(i+1)%4,4+(i+1)%4,4+i) for i in range(4)]
    return mesh(m.name, v, f, m, parent, at, bevel)


def sweep(name, sections, m, parent=None, closed=False, flip=False, smooth=True):
    n = len(sections[0])
    faces = []
    for i in range(len(sections)-1):
        for j in range(n if closed else n-1):
            a,b = i*n+j, i*n+(j+1)%n
            faces.append((a,b,b+n,a+n) if not flip else (a,a+n,b+n,b))
    return mesh(name, [p for s in sections for p in s], faces, m, parent, smooth=smooth)


def tube(points, width, m, parent=None, closed=False, bevel=2):
    data = bpy.data.curves.new('Spline', 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth, data.bevel_resolution = width, bevel
    spline = data.splines.new('POLY')
    spline.points.add(len(points)-1)
    for p,xyz in zip(spline.points, points):
        p.co = (*xyz,1)
    spline.use_cyclic_u = closed
    return obj(m.name, data, parent=parent, material=m)


def revolve(name, profile, m, parent=None, n=80):
    return sweep(name, [[(r*cos(j*tau/n),y,r*sin(j*tau/n)) for j in range(n)]
                        for r,y in profile], m, parent, True, True)


def aim(ob, at):
    ob.rotation_euler = (Vector(at)-ob.location).to_track_quat('-Z','Y').to_euler()


def light(at, target, watts, color, width, height=None, parent=None, kind='AREA'):
    data = bpy.data.lights.new('Practical',kind)
    data.energy, data.color = watts, color
    if kind == 'AREA':
        data.shape, data.size, data.size_y = 'RECTANGLE',width,height or width
    else:
        data.shadow_soft_size = width
    ob = obj('Practical',data,at,parent)
    aim(ob,target)
    return ob


def camera(at, target, mm, aperture=3.2):
    data = bpy.data.cameras.new('Prime')
    data.lens = mm
    data.dof.use_dof = True
    data.dof.aperture_blades = 9
    data.dof.aperture_fstop = aperture
    data.dof.focus_distance = (Vector(at)-Vector(target)).length
    ob = obj('Camera',data,at)
    aim(ob,target)
    bpy.context.scene.camera = ob
    return ob


def haze(at, size, density):
    m = bpy.data.materials.new('Rain mist')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.remove(t.nodes.get('Principled BSDF'))
    scatter = t.nodes.new('ShaderNodeVolumeScatter')
    scatter.inputs['Density'].default_value = density
    scatter.inputs['Anisotropy'].default_value = .26
    t.links.new(scatter.outputs[0], t.nodes.get('Material Output').inputs['Volume'])
    return box(at, size, m)

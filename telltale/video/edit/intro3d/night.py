"""Low road dolly into the transparent cutaway. Coordinates in metres."""
import argparse
import json
from math import sin, cos
from pathlib import Path
import random
import sys

from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

sys.path.insert(0,str(Path(__file__).resolve().parent))
from cinema import (OUT, aim, box, camera, grain, haze, light, mat, render,
                    setup, tube)
from coachwork import RADIUS, ROOF, DASH, PORT, TAG, build_car


def street():
    rng = random.Random(9397)
    asphalt = grain(mat('Wet aggregate',(.018,.026,.04),.292,.234,coat=.38),
                    45,.0062,(.0028,.0041,.007),(.034,.049,.063),(1,.82,1))
    # Break clear-coat highlights with irregular residual water.
    tree = asphalt.node_tree
    p = tree.nodes.get('Principled BSDF')
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.31
    tree.links.new(tree.nodes.get('Texture Coordinate').outputs['Object'],noise.inputs[0])
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    for e,v,x in zip(ramp.color_ramp.elements,(.053,.361),(.34,.62)):
        e.position,e.color=x,(v,v,v,1)
    tree.links.new(noise.outputs[0],ramp.inputs[0])
    tree.links.new(ramp.outputs[0],p.inputs['Coat Roughness'])
    box((0,0,-.036),(104,36,.072),asphalt)
    cement = mat('Footpath',(.041,.055,.067),.434)
    lane = mat('Faded white',(.32,.322,.304),.37)
    iron = mat('Enamel steel',(.035,.041,.059),.247,.51)
    frame = mat('Frames',(.115,.116,.109),.26,.28)
    siding = [mat('Wall',h,.64) for h in [(.06,.078,.089),(.144,.102,.097),(.082,.115,.128)]]
    dark = mat('Roofing',(.012,.019,.026),.47,.18)
    warm = mat('Kitchen', (1,.459,.17),.45,emit=1.98)
    pale = mat('Hall',(.358,.627,.94),.27,emit=.69)
    dim = mat('Unlit',(.011,.027,.044),.18,.26)
    soft = mat('Linen',(1,.691,.404),.36,emit=.382)
    amber = mat('Street practical',(1,.392,.092),.42,emit=22)
    blue = mat('Cool practical',(.46,.69,1),.37,emit=18)
    tree_mat = mat('Plane trees',(.011,.021,.027),.57)
    for j in range(-13,10):
        x = j*3.2
        box((x,3.72,.08),(3.18,.28,.16),cement,.014)
        box((x,5.21,.091),(3.18,2.72,.144),cement,.012)
        box((x,3.29,.001),(3.185,.047,.002),lane)
        if not j%2:
            box((x,-2.22,.001),(1.693,.087,.002),lane)
    # Recessed houses. Each light source sits behind a sill and mullions.
    for i in range(-7,6):
        x = i*6.29+.34
        y = rng.uniform(9.18,11.23)
        wall = rng.choice(siding)
        h = rng.uniform(5.95,6.52)
        box((x,y+2.9,h/2),(6.255,5.8,h),wall,.022)
        for z in (.41,3.16,h-.07,h+.13):
            box((x,y-.08,z),(6.28,.238,.14),dark,.025)
        for j in (-1,0,1):
            a = x+j*1.856
            for b in (1.892,4.56):
                box((a,y-.1,b),(1.449,.169,1.96),frame,.015)
                win = rng.choice([dim,dim,warm,soft,pale,soft,dim])
                box((a,y-.19,b),(1.301,.05,1.81),win)
                for d in (-.424,0,.424):
                    box((a+d,y-.233,b),(.047,.081,1.84),dark)
                box((a,y-.245,b+.324),(1.319,.078,.059),dark)
                box((a,y-.217,b-.958),(1.56,.36,.092),frame,.01)
                if rng.random()<.54:
                    for n in range(9):
                        box((a,y-.252,b+.875-.058*n),(1.34,.052,.038),wall)
        box((x+1.85,y-.31,1.449),(1.58,.337,2.76),dark,.019)
        box((x+1.85,y-.526,2.631),(1.82,1.31,.137),iron,.018)
        box((x+1.85,y-.64,2.55),(.47,.22,.033),warm)
        for k in range(3):
            box((x+1.85,y-1.19+k*.255,.212+k*.111),(1.58,.66,.146),cement,.012)
        for k in range(24):
            box((x-3+k*.189,6.894,.742),(.128,.085,1.13),iron,.007)
        box((x-.795,6.88,1.293),(4.61,.133,.094),iron,.012)
        trunk = x-1.67
        def branch(a,dx,dz,w,level):
            b = (a[0]+dx,a[1]+rng.uniform(-.27,.27),a[2]+dz)
            tube([a,b],w,tree_mat,bevel=0)
            if level:
                for s in (-1,1):
                    branch(b,dx*.529+s*rng.uniform(.24,.89),dz*rng.uniform(.48,.76),w*.57,level-1)
        branch((trunk,5.7,.14),rng.uniform(-.32,.32),2.15,.138,4)
    for j in range(-5,4):
        x = 8.43*j+2.42
        y = 4.373
        sodium = j%3 != 0
        b = amber if sodium else blue
        tube([(x,y,.142),(x,y,4.5),(x,y-.13,4.74),(x,y-.82,4.79)],.061,iron)
        box((x,y-.88,4.74),(.357,.71,.117),iron,.048)
        box((x,y-.88,4.666),(.321,.646,.043),b,.02)
        tint = (1,.392,.104) if sodium else (.36,.621,1)
        light((x,y-.91,4.57),(x,1,0),430,tint,.46,.64)
        light((x,y-.81,4.62),(0,0,0),26,tint,.208,kind='POINT')
    # Distant practicals art direct the bokeh and the wet road.
    for i in range(-6,3):
        x = i*5.51-.5
        for s in (-1,1):
            box((x+s*.18,6.63,1.843),(.062,.064,.123),rng.choice([amber,blue]),.02)
        light((x,6.52,1.816),(x,5,0),44,(1,.401,.134),.104,kind='POINT')
    light((1.9,-3.72,5.81),(0,0,1),672,(.54,.746,1),6,.762)
    light((-3.17,2.66,4.643),(0,0,.63),871,(1,.452,.192),3.161,1.31)
    light((-3.78,-4.279,2.153),(0,.11,.827),242,(.38,.661,1),5.68,.38)
    light((4.46,.72,2.987),(1.634,-.562,.659),317,(.428,.71,1),1.257,2.328)
    # Warm and cool edge streaks, with pools of black between them.
    for x,c in [(-5.45,(1,.383,.092)),(3.27,(.284,.604,1))]:
        light((x,3.28,1.16),(x,-.12,.04),85,c,.186,.38)
    haze((-3,6.01,3.53),(40,4.6,7),.012)


def ease(t):
    u = max(0,min(1,t))
    return u**3*(10+u*(-15+6*u))


def move(t):
    u = max(0,min(1,(t-2.68)/2.38))
    return -.71*(max(0,2.68-t)+2.38*(.5-u+u**4*(2.5-3*u+u*u)))


def prepare(scene):
    street()
    rig,wheels,materials = build_car()
    cam = camera((5,-7,1.26),(0,0,.82),52,2.2)
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = .53
    for f in range(-1,349):
        t = f/25
        x = move(t)
        rig.location.x = x
        rig.keyframe_insert(data_path='location',frame=f)
        for w in wheels:
            w.rotation_euler.y = x/RADIUS
            w.keyframe_insert(data_path='rotation_euler',frame=f)
        # Eased change of azimuth, at most 10.6 degrees/second.
        u = ease((t-3.81)/5.17)
        a = .523-.128*ease(t/4.74)-.198*u
        b = .066+.228*u
        d = 9.82+.186*ease(t/4)+3.096*u
        target = Vector((x+.12,0,.751+.019*ease(t/4)+.698*u))
        push = ease((t-10.8)/3.0)
        target = target.lerp(Vector((.817,-.501,.797)),push)
        d *= (.855/13.102)**push
        a *= 1-push
        b -= .199*push
        cam.location = target+d*Vector((cos(b)*sin(a),-cos(b)*cos(a),sin(b)))
        aim(cam,target)
        cam.data.dof.focus_distance=d-.711*(1-push)**2
        cam.data.dof.aperture_fstop=1.11+2.21*u+4.53*push
        cam.keyframe_insert(data_path='location',frame=f)
        cam.keyframe_insert(data_path='rotation_euler',frame=f)
        cam.data.dof.keyframe_insert(data_path='focus_distance',frame=f)
        cam.data.dof.keyframe_insert(data_path='aperture_fstop',frame=f)
    def set_shell(t):
        x = ease((t-4.22)/1.86)
        for socket, value in materials:
            alpha = x if value==1 else 1-(1-value)*x
            if value!=.76:
                alpha *= 1-ease((t-11.34)/1.89)
            if socket.default_value != alpha:
                socket.default_value = alpha
    return set_shell


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--width',type=int,default=2560)
    parser.add_argument('--samples',type=int,default=256)
    parser.add_argument('--threshold',type=float,default=.12)
    parser.add_argument('--frames',type=int,nargs='+',default=[33,235])
    parser.add_argument('--dir',default='plates')
    parser.add_argument('--sequence',action='store_true')
    parser.add_argument('--track',action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    scene = setup(args.width,args.samples,args.threshold)
    pose = prepare(scene)
    if args.track:
        # Emit 3D attachment points at render time, before any editorial overlays.
        table = []
        for f in range(346):
            scene.frame_set(f)
            row = {}
            for name,point in [('gnss',ROOF),('computer',(.817,-.501,.797)),('dash',DASH),
                               ('port',PORT),('tag',TAG),('sos',(.217,.05,1.364))]:
                v = world_to_camera_view(scene,scene.camera,Vector(point)+Vector((move(f/25),0,0)))
                row[name] = [1920*v.x,1080*(1-v.y)]
            table.append(row)
        (OUT/'track.json').write_text(json.dumps(table))
    frames = args.frames
    if args.sequence:
        # The camera and car are both still between the orbit and the push.
        frames = list(range(226))+list(range(271,345))
    for f in frames:
        path = OUT/args.dir/f'road-{f:04}.png'
        if args.sequence and path.exists() and path.read_bytes()[-8:-4] == b'IEND':
            continue
        scene.frame_set(f)
        pose(f/25)
        render(scene,path)

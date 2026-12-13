"""A fictional metallic touring saloon. Local axes are forward, across and up."""
from math import cos, sin, pi, tau, sqrt
from cinema import box, grain, mat, obj, revolve, sweep, tube, light

AXLE = 1.452
RADIUS = .352
ROOF = (-.43, 0, 1.505)
COMPUTER = (.83, -.252, .797)
DASH = (.705, -.046, .998)
PORT = (.625, -.545, .502)
TAG = (-1.825, -.43, .611)


def spline(rows, x):
    # Monotone cubic interpolation through measured design stations.
    if x <= rows[0][0]:
        return rows[0][1]
    if x >= rows[-1][0]:
        return rows[-1][1]
    def sec(i):
        return (rows[i+1][1]-rows[i][1])/(rows[i+1][0]-rows[i][0])
    def slope(i):
        if i in (0,len(rows)-1):
            return sec(min(i,len(rows)-2))
        a,b = sec(i-1),sec(i)
        return 2*a*b/(a+b) if a*b>0 else 0
    for j, ((a,v),(b,w)) in enumerate(zip(rows,rows[1:])):
        if a <= x <= b:
            u = (x-a)/(b-a)
            return (v+(w-v)*u*u*(3-2*u)
                    +(b-a)*(u*(1-u)**2*slope(j)-u*u*(1-u)*slope(j+1)))


def span(a,b,n):
    return [a+(b-a)*j/n for j in range(n+1)]


def waist(x):
    return spline([(-2.405,.932),(-2.25,1.017),(-1.94,1.038),(-1.46,1.028),
                   (-.55,.963),(.735,.928),(1.48,.902),(2.03,.829),
                   (2.29,.755),(2.395,.665)], x)


def width(x):
    return spline([(-2.405,.683),(-2.31,.861),(-2.058,.958),(-1.48,.981),
                   (-.2,.935),(1.45,.978),(1.96,.939),(2.207,.898),(2.332,.752),(2.395,.485)],x)


def crown(x):
    return spline([(-1.96,1.058),(-1.74,1.113),(-1.04,1.393),(-.79,1.456),
                   (-.36,1.486),(.04,1.469),(.315,1.399),
                   (.756,1.155),(1.038,.967)],x)


def opacity(material, amount):
    tree = material.node_tree
    shader = tree.nodes.get('Principled BSDF')
    clear = tree.nodes.new('ShaderNodeBsdfTransparent')
    mix = tree.nodes.new('ShaderNodeMixShader')
    tree.links.new(clear.outputs[0],mix.inputs[1])
    tree.links.new(shader.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],tree.nodes.get('Material Output').inputs['Surface'])
    mix.inputs[0].default_value = amount
    return mix.inputs[0]


def wheel(axle, side, chassis, rubber, rim, recess, chrome):
    pivot = obj('Wheel',at=(axle,side*.866,RADIUS),parent=chassis)
    wheel = obj('Hub',parent=pivot)
    wheel.rotation_euler.z = 0 if side == 1 else pi
    tyre = [(.235,-.09),(.252,-.112),(.288,-.118),(.312,-.117),(.333,-.107),
            (.345,-.094),(.352,-.075)]
    for y in (-.062,-.02,.021,.064):
        tyre.extend([(.352,y-.004),(.347,y-.003),(.347,y+.003),(.352,y+.004)])
    tyre += [(.352,.08),(.345,.098),(.331,.109),(.311,.116),(.289,.12),
             (.274,.118),(.268,.116),(.258,.117),(.25,.113),(.236,.104)]
    revolve('Radial',tyre,rubber,wheel,128)
    for r in (.269,.303,.308,.313):
        revolve('Sidewall',[(r,.116),(r+.0015,.12),(r+.003,.117)],rubber,wheel,128)
    for r in (.221,.245):
        revolve('Rolled lip',[(r-.004,.08),(r+.004,.08),(r+.004,.115),
                               (r+.002,.118),(r-.004,.114)],rim,wheel,128)
    revolve('Barrel',[(.192,-.077),(.229,-.076),(.242,.103),(.231,.102)],recess,wheel)
    revolve('Brake disc',[(.002,.041),(.183,.041),(.183,.051),(.002,.051)],rim,wheel)
    revolve('Hub face',[(.052,.043),(.059,.11),(.054,.124),(.001,.124)],recess,wheel)
    revolve('Blank centre',[(.026,.124),(.026,.127),(.001,.127)],chrome,wheel)
    for i in range(5):
        a = i*tau/5
        bolt = obj('Bolt',at=(.041*cos(a),0,.041*sin(a)),parent=wheel)
        revolve('Lug',[(.007,.119),(.007,.128),(.001,.128)],rim,bolt,8)
        for q in (-1,1):
            # Tapered and swept, machined front face over a forged dark casting.
            def spoke(y, w, m):
                v = []
                for r,h,t in [(.042,.115,.045),(.119,.108,.107),(.238,.105,.20)]:
                    b = a+q*t
                    v.append([(r*cos(b)-k*w*sin(b),h+y,r*sin(b)+k*w*cos(b))
                              for k in (-1,1)])
                ob = sweep('Spoke',v,m,wheel)
                ob.modifiers.new('Casting','SOLIDIFY').thickness=.012
                b = ob.modifiers.new('Chamfer','BEVEL')
                b.width,b.segments=.0017,3
            spoke(-.005,.016,recess)
            spoke(.003,.0105,chrome)
    return pivot


def build_car():
    rig = obj('Tourer')
    paint = grain(mat('Mineral silver',(.24,.32,.409),.235,.65,coat=1),
                  510,.000022,(.046,.074,.108),(.155,.203,.289))
    rubber = mat('Rubber',(.011,.014,.018),.54)
    satin = mat('Satin metal',(.24,.31,.38),.32,.82)
    chrome = mat('Machined alloy',(.59,.68,.74),.153,.94)
    trim = mat('Sill',(.012,.021,.032),.25,.56,coat=.34)
    seam = mat('Panel gaps',(.002,.003,.005),.45)
    glazing = mat('Smoked windows',(.066,.129,.175),.09,.12,coat=.31,glass=.705)
    seats = mat('Stitched upholstery',(.022,.034,.049),.52)
    led = mat('LED projectors',(.67,.84,1),.21,emit=15)
    tail = mat('Trailing red',(1,.029,.008),.25,emit=5)
    prism = mat('Clear lens',(.75,.85,.97),.067,.1,glass=.86)
    xray = mat('Framework',(.12,.401,.56),.28,.39,emit=.98)
    copper = mat('Copper flex',(.93,.384,.075),.24,.75,emit=.48)
    silicon = mat('PCB',(.011,.042,.065),.33,.64)
    wheels = []
    xs = sorted(set(span(-2.405,2.395,160)+[a+.403*cos(j*pi/64)
                    for a in (-AXLE,AXLE) for j in range(65)]))
    sills = []
    for x in xs:
        d = abs(abs(x)-AXLE)
        bottom = .154+.052*max(0,abs(x)-1.95)
        if d <= .403:
            bottom = .352+sqrt(max(0,.403**2-d*d))
        elif d < .425:
            bottom += (.352-bottom)*(.425-d)/.022
        w,h = width(x),waist(x)
        crease = min(.142,.71*(h-bottom))
        points = [(x,w*k,(bottom+(h-bottom-crease)*t/.768) if t<=.768 else (h-(1-t)*crease/.232)) for k,t in
                  [(.919,0),(.981,.075),(.987,.144),(.974,.332),(.993,.642),
                   (1,.768),(.999,.804),(.997,.818),(.974,.899),(.953,.962),(.894,1)]]
        sills.append(points)
    # Closed end caps underneath the continuously curved shoulder.
    for side in (-1,1):
        skin = [[(x,side*y,z) for x,y,z in line] for line in sills]
        sweep('Flank',skin,paint,rig,flip=side>0)
        tube([line[0] for line in skin],.014,trim,rig)

        for a in (-AXLE, AXLE):
            wheels.append(wheel(a,side,rig,rubber,satin,trim,chrome))
            path = [(a+.404*cos(t),side*(width(a+.404*cos(t))*.995),.352+.405*sin(t))
                    for t in span(0,pi,88)]
            tube(path,.013,trim,rig)
            tube([(x,y,z+.012) for x,y,z in path],.008,paint,rig)
        for x in (-1.008,-.149,.947):
            tube([(x+.037*sin(pi*u)-u*.062,side*width(x)*k,.192+(waist(x)-.211)*u)
                  for u,k in [(.02,.956),(.09,.986),(.17,.985),(.34,.978),
                              (.64,.993),(.77,1.002),(.84,.988),(.96,.939),(1,.909)]],.0032,seam,rig)
        box((0,side*.921,.17),(2.01,.092,.091),trim,.028,rig)
        box((0,side*.967,.182),(1.993,.01,.019),satin,.004,rig)
        for x in (-.866,.004):
            box((x,side*width(x),waist(x)-.168),(.169,.028,.035),trim,.014,rig)
            box((x,side*(width(x)+.01),waist(x)-.163),(.156,.018,.023),paint,.009,rig)
    # Hood, deck and undertray. A slim break separates the bumper from the hood.
    sweep('Bonnet and deck', [[(x,.894*width(x)*u,waist(x)+.042*(1-u**2))
           for u in span(-1,1,27)] for x in xs],paint,rig,flip=True)
    box((0,0,.202),(4.41,1.52,.15),trim,.07,rig)
    for side in (-1,1):
        x = -2.405 if side<0 else 2.395
        # Rounded fronts with overlapping, solid lower valances.
        sweep('Closing panel', [[(x+side*.009*(1-u*u),y*u,z+(.042 if i==10 else .005)*(1-u*u))
               for u in span(-1,1,32)] for i,(_,y,z) in enumerate(sills[0 if side<0 else -1])],
              paint,rig,flip=side<0)
        def profile(u, y, offset):
            return (x+side*(offset-.042*u*u-.246*u**6),u*y)
        front = [(.145,.872,-.012),(.154,.893,.028),(.178,.908,.052),
                 (.212,.907,.071),(.314,.891,.084),(.361,.893,.084),
                 (.398,.89,.074),(.414,.884,.052),(.429,.882,.022),
                 (.44,.877,.037),(.486,.854,.033),(.558,.802,.014),(.655,.711,-.008)]
        sweep('Fascia', [[(*profile(u,w,a),z+.017*u*u) for u in span(-1,1,79)]
               for z,w,a in front],paint,rig,flip=side<0)
        sweep('Lower lip',[[(*profile(u,w,a),z+.017*u*u) for u in span(-1,1,79)]
              for z,w,a in [(.127,.852,-.008),(.135,.866,.044),(.152,.883,.057),
                            (.171,.897,.056),(.181,.889,.04)]],trim,rig,flip=side<0)
        if side > 0:
            sweep('Air inlet', [[(*profile(u*.67,w,.093),z-.009*u**4) for u in span(-1,1,64)]
                  for z,w in [(.2,.963),(.222,.991),(.32,.97),(.34,.91)]],trim,rig)
            for j in range(3):
                tube([(*profile(u*.655,.954,.096),.222+j*.043-.009*u**4)
                      for u in span(-1,1,64)],.004,satin,rig)
        for s in (-1,1):
            # Corner return follows the bumper into the wheel arch.
            tube([(*profile(u,.876,.055),.416+.017*u*u) for u in span(0,s*.92,32)],
                 .003,seam,rig)
        for s in (-1,1):
            # Individual oval optical units with recessed reflectors and clear covers.
            housing = obj('Lamp',at=(x-side*(.009 if side>0 else .016),s*.604,.565 if side>0 else .772),parent=rig)
            housing.rotation_euler.z = -side*pi/2+side*s*.328
            housing.scale = (1.28 if side>0 else 1.39,.93,.74)
            revolve('Lighting well',[(.06,-.097),(.126,-.06),(.123,.026),(.09,.031)],trim,housing)
            revolve('Brightwork',[(.117,.023),(.119,.03),(.109,.034),(.104,.028)],chrome,housing)
            revolve('Reflector',[(.109,.024),(.094,.016),(.044,.004),(.005,.004)],satin,housing)
            revolve('Light',[(.092,.02),(.091,.027),(.079,.027),(.076,.018)],
                    led if side>0 else tail,housing)
            revolve('Emitter',[(.058,.017),(.044,.024),(.001,.026)],led if side>0 else tail,housing)
            revolve('Outer glass',[(.109,.034),(.084,.043),(.001,.054)],prism,housing)
            if side>0:
                cone = light((x+.074,s*.665,.57),(5.8,s*1.2,.03),58,(.58,.78,1),.07,parent=rig,kind='SPOT')
                cone.data.spot_size,cone.data.spot_blend=1.1,.82
            else:
                light((x-.12,s*.7,.76),(0,0,0),2,(1,.04,.008),.09,parent=rig,kind='POINT')
    for s in (-1,1):
        tube([(x,s*(.62-.11*(x-1)),waist(x)+.044*(1-((.62-.11*(x-1))/(width(x)*.894))**2))
              for x in span(1,2.31,38)],.0031,seam,rig)
    # Single compound glass surface draped from the cowl to the rear.
    def cabin(x,u):
        a = abs(u)
        w = .885*width(x)
        h = crown(x)
        d = max(.015,h-waist(x))
        return (x, u*w*(1-d*.32*(1-a**12)), h-.043*a*a-(d-.044)*a**15)
    gl = span(-1.96,1.038,92)
    sweep('Canopy',[[cabin(x,u) for u in span(-1,1,66)] for x in gl],glazing,rig,flip=True)
    def canopy(x,u):
        a,b,c = cabin(x,u)
        return (a,b*1.006,c+.006)
    sweep('Roof',[[canopy(x,u) for u in span(-.846,.846,30)]
                   for x in span(-.936,.295,42)],paint,rig,flip=True)
    for s in (-1,1):
        tube([canopy(x,s*.85) for x in gl],.029,paint,rig)
        tube([canopy(x,s*.993) for x in gl],.013,chrome,rig)
        tube([canopy(x,s*.88) for x in gl],.006,chrome,rig)
        for a,b,top,m in [(-1.97,-1.478,-.958,paint),(-.296,-.203,-.278,trim),
                          (.89,1.035,.30,paint)]:
            band=[]
            for u in span(0,1,20):
                lo = a+(top-a)*u
                hi = b+(top+.084-b)*u
                band.append([canopy(x,s*(1-.164*u)) for x in span(lo,hi,8)])
            sweep('Pillar',band,m,rig,flip=s>0)
        tube([(x,s*(width(x)*.967),.278+.015*(x+1)**2) for x in span(-.987,.933,48)],
             .005,satin,rig)
        box((.692,s*.876,.982),(.144,.214,.042),trim,.018,rig)
        box((.641,s*1.007,1.031),(.159,.225,.104),trim,.044,rig)
        box((.64,s*1.01,1.068),(.161,.226,.068),paint,.032,rig)
        box((.561,s*1.01,1.036),(.012,.192,.066),satin,.005,rig)
    # Structure and cabin are genuine geometry under the shell.
    for x in (-.838,.012):
        for s in (-1,1):
            box((x+.061,s*.409,.547),(.484,.484,.168),seats,.078,rig)
            box((x-.141,s*.409,.859),(.149,.489,.634),seats,.072,rig).rotation_euler.y=-.182
            box((x-.205,s*.409,1.206),(.14,.264,.196),seats,.062,rig)
    box((.843,0,.854),(.371,1.566,.208),trim,.08,rig)
    box((.006,0,.354),(3.98,1.434,.144),silicon,.06,rig)
    for s in (-1,1):
        tube([(x,s*.805,.338) for x in (-1.686,1.698)],.031,satin,rig)
    box(DASH,(.048,.383,.231),trim,.019,rig)
    box((.68,-.046,.998),(.007,.35,.19),xray,.002,rig)
    box(COMPUTER,(.304,.487,.142),satin,.023,rig)
    for y in span(-.445,-.061,15):
        box((.83,y,.871),(.284,.012,.016),trim,.003,rig)
    box((.818,-.501,.8),(.204,.014,.09),copper,.004,rig)
    box(ROOF,(.148,.122,.038),paint,.018,rig)
    box((-.43,0,1.482),(.119,.105,.023),copper,.009,rig)
    box(PORT,(.126,.086,.163),silicon,.011,rig)
    box((.617,-.591,.509),(.059,.009,.117),copper,.004,rig)
    box(TAG,(.074,.071,.022),satin,.009,rig)
    # The second skin traces actual roof, sill and window contours.
    for s in (-1,1):
        for u in (.841,.984):
            tube([canopy(x,s*u) for x in gl],.0042,xray,rig)
        for idx in (0,6,9):
            tube([(line[idx][0],s*line[idx][1],line[idx][2]) for line in sills],.0034,xray,rig)
        tube([(-.251,s*.821,.407),(-.244,s*.827,1.03),(-.242,s*.685,1.418)],.006,xray,rig)
        tube([(-1.7,s*.68,.335),(1.782,s*.68,.335)],.006,xray,rig)
    for x in (-1.48,-.882,-.249,.261,.864):
        tube([canopy(x,u) for u in span(-1,1,66)],.0038,xray,rig)
    # Steering column, sensor wiring, seat rails and battery enclosure.
    column = obj('Steering',at=(.527,-.427,.928),parent=rig)
    column.rotation_euler.z = pi/2
    column.rotation_euler.x = -.43
    tube([(.167*cos(t),0,.167*sin(t)) for t in span(0,tau,68)],.018,trim,column,True)
    box((0,0,0),(.28,.072,.086),trim,.021,column)
    for y in (-.655,-.224,.224,.655):
        box((-.286,y,.45),(1.781,.033,.033),satin,.009,rig)
    for z in (.222,.439):
        tube([(x,y,z) for x,y in [(-1.15,-.739),(1.114,-.739),(1.114,.739),(-1.15,.739)]],
             .0047,xray,rig,True)
    return rig,wheels,[(opacity(m,1),a) for m,a in
           [(paint,.126),(glazing,.15),(trim,.43),(seats,.28),(xray,1),(seam,.32),(silicon,.76)]]

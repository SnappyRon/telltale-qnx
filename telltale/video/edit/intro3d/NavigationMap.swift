// Night navigation for the recorded edit. Coordinates are on the original
// fictional survey. Both screens use the same vector paths, camera and fix.
import AppKit

private let paper:H=0xf7f9fc, mapInk:H=0x101720
private let labelSurface:H=0x111a25, labelEdge:H=0x617183
private let parkLabel:H=0xd1e9d9, parkHalo:H=0x162e26
private let handsetCentre=1540.0
let handsetEdge=handsetCentre-168

private func surveyPoint(_ u:Double,_ v:Double)->P {
    p(u+0.17*(v-540),v-0.20*(u-900))
}
private func river(_ u:Double)->Double {
    961-0.00057*(u-300)*(u-300)+19*sin(u*0.012)
}

private func typeOnMap(_ text:String,_ at:P,_ size:Double,_ hue:H,
                       _ weight:NSFont.Weight = .medium, angle:Double=0,
                       edge:H?=nil, limit:Double=1920) {
    let font=NSFont.systemFont(ofSize:size,weight:weight)
    let attrs:[NSAttributedString.Key:Any]=[.font:font,.foregroundColor:color(hue)]
    let line=NSAttributedString(string:text,attributes:attrs)
    let dim=line.size()
    precondition(dim.width<=limit, "Label outside map: \(text) \(dim.width)")
    ctx.saveGState()
    ctx.translateBy(x:at.x,y:1080-at.y)
    ctx.rotate(by:angle)
    let origin=p(-dim.width/2,-dim.height/2)
    if let edge {
        let outline=NSAttributedString(string:text,attributes:[
            .font:font,.strokeWidth:16,.strokeColor:color(edge,0.98)])
        outline.draw(at:origin)
    }
    line.draw(at:origin)
    ctx.restoreGState()
}

// Prepare the geometry once. Draw the three road widths over shared casings. Only
// the designated bridges cross the river. Draw at the output resolution.
private struct DistrictPlan {
    let blocks=CGMutablePath(), buildings=CGMutablePath(), parks=CGMutablePath()
    let banks=CGMutablePath(), water=CGMutablePath(), walks=CGMutablePath()
    let trees=CGMutablePath(), fairways=CGMutablePath()
    let roads=[CGMutablePath(),CGMutablePath(),CGMutablePath()]
    init() {
        func pt(_ x:Double,_ y:Double)->P {flip(surveyPoint(x,y))}
        func poly(_ path:CGMutablePath,_ pts:[P]) {
            path.addLines(between:pts)
            path.closeSubpath()
        }
        func quad(_ path:CGMutablePath,_ x:Double,_ y:Double,_ w:Double,_ h:Double) {
            poly(path,[pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h)])
        }
        let xs:[Double]=[-335,-149,-20,103,235,395,555,695,860,1015,1160,1310,1455,1594,1734,1890,2085,2290]
        let ys:[Double]=[-460,-292,-116,20,160,332,450,552,640,785,901,1035,1168,1315,1460]
        var state:UInt32=7739
        func random()->Double {
            state=state &* 1664525 &+ 1013904223
            return Double(state)/4294967296
        }
        for (x,right) in zip(xs,xs.dropFirst()) {
            for (y,bottom) in zip(ys,ys.dropFirst()) {
                if (x==695 && (y==450 || y==552)) || (x==103 && y==640) ||
                    (x==235 && y==640) || (x==395 && y==160) || (x==1160 && y==785) ||
                    (x==1015 && y==20) || (x==1310 && y==450) {
                    quad(parks,x,y,right-x,bottom-y)
                    for _ in 0..<16 {
                        let q=pt(x+17+random()*(right-x-34),y+15+random()*(bottom-y-30))
                        let r=3+random()*6
                        trees.addEllipse(in:CGRect(x:q.x-r,y:q.y-r,width:r*2,height:r*2))
                    }
                    continue
                }
                if random()<0.24 {quad(blocks,x,y,right-x,bottom-y)}
                let cols=2+Int(random()*3), rows=bottom-y<112 ? 2 : 3
                let dx=(right-x-30)/Double(cols),dy=(bottom-y-34)/Double(rows)
                for i in 0..<cols {
                    for j in 0..<rows where random()>0.13 {
                        let a=x+16+Double(i)*dx+random()*5,b=y+18+Double(j)*dy+random()*4
                        let w=dx*(0.55+random()*0.33),h=dy*(0.58+random()*0.33)
                        if random()>0.57 {
                            poly(buildings,[pt(a,b),pt(a+w,b),pt(a+w,b+h*0.61),
                               pt(a+w*0.40,b+h*0.61),pt(a+w*0.40,b+h),pt(a,b+h)])
                        } else {quad(buildings,a,b,w,h)}
                    }
                }
            }
        }
        let knots=stride(from:-480.0,through:2550.0,by:6.0)
        func shore(_ d:Double)->[P] {knots.map { pt($0,river($0)+d) }}
        poly(banks,shore(-116)+shore(116).reversed())
        poly(water,shore(-84)+shore(84).reversed())
        for d in [-102.0,102.0] {walks.addLines(between:shore(d))}
        // Walking paths through the two park blocks.
        walks.move(to:pt(695,494))
        walks.addCurve(to:pt(860,578),control1:pt(791,430),control2:pt(727,632))
        walks.move(to:pt(185,640))
        walks.addCurve(to:pt(356,785),control1:pt(199,766),control2:pt(257,674))
        walks.move(to:pt(395,231))
        walks.addCurve(to:pt(555,272),control1:pt(494,310),control2:pt(468,208))
        quad(fairways,718,567,49,51)
        quad(fairways,452,181,72,38)

        // Intersect the grid with the curved banks before stroking. A local
        // street ends at the waterside path unless it is a through crossing.
        func segment(_ u:Double,_ v:Double,_ a:Double,_ b:Double,_ grade:Int,_ bridge:Bool) {
            let road=roads[grade]
            if bridge {
                road.addLines(between:[pt(u,v),pt(a,b)])
                return
            }
            let n=Int(hypot(a-u,b-v)/3)
            var inRoad=false
            for i in 0...n {
                let f=Double(i)/Double(n)
                let x=u+(a-u)*f,y=v+(b-v)*f
                if abs(y-river(x))<112 {inRoad=false; continue}
                if inRoad {road.addLine(to:pt(x,y))} else {road.move(to:pt(x,y))}
                inRoad=true
            }
        }
        for (x,a) in zip(xs,xs.dropFirst()) {
            for (y,b) in zip(ys,ys.dropFirst()) {
                if !(y==552 && x==695) && !(y==450 && x==103) {
                    let grade = y==640 ? 2 : (y==332 || y==450 || y==1035 ? 1 : 0)
                    segment(x,y,a,y,grade,y==640 || y==332)
                }
                if !(x==235 && y==640) && !(x==860 && y==160) {
                    let grade = (x==395 || x==1015 || x==555 || x==1594) ? 1 : 0
                    segment(x,y,x,b,grade,x==395 || x==1455)
                }
            }
        }
    }

    func draw(_ camera:MapCamera) {
        ctx.saveGState()
        ctx.translateBy(x:camera.x,y:1080*(1-camera.scale)-camera.y)
        ctx.scaleBy(x:camera.scale,y:camera.scale)
        func fill(_ path:CGPath,_ value:H,_ alpha:Double=1) {
            ctx.addPath(path)
            ctx.setFillColor(color(value,alpha).cgColor)
            ctx.fillPath()
        }
        func line(_ path:CGPath,_ value:H,_ w:Double) {
            ctx.setLineWidth(w)
            ctx.setStrokeColor(color(value).cgColor)
            ctx.setLineJoin(.round)
            ctx.setLineCap(.round)
            ctx.addPath(path)
            ctx.strokePath()
        }
        // Extend the ground past the camera crop for the full-bleed phone.
        rect(-400,-480,2720,2040,0,0x1c222b,1)
        fill(blocks,0x1f2630)
        fill(buildings,0x303946,0.59+0.39*ease(1.12,1.94,camera.scale))
        fill(parks,0x244739)
        fill(trees,0x376249,0.58)
        fill(fairways,0x305740)
        fill(banks,0x223c36)
        line(walks,0x597565,3.6)
        fill(water,0x143d5c)
        line(water,0x295470,1.4)
        let widths=[9.0,16,27]
        let surface:[H]=[0x46505c,0x586370,0x75808c]
        for i in 0...2 {line(roads[i],0x141c26,widths[i]+2.1)}
        for i in 0...2 {line(roads[i],surface[i],widths[i])}
        ctx.restoreGState()
    }
}
private let plan=DistrictPlan()

private func mapLabels(_ c:MapCamera,small:Bool) {
    // The same survey anchors are used even at handset scale.
    func name(_ label:String,_ x:Double,_ y:Double,_ size:Double,_ tint:H=0xe6ecf2,
              angle:Double=0.1974,outline:H=mapInk) {
        let pos=c.project(surveyPoint(x,y))
        if !small && pos.y<200 {
            layer(ease(164,200,pos.y)) {typeOnMap(label,pos,size,tint,.medium,angle:angle,edge:outline)}
        } else {
            typeOnMap(label,pos,size,tint,.medium,angle:angle,edge:outline)
        }
    }
    if !small {
        name("Elm St",460,332,21)
        name("Harbour Rd",803,640,22)
        name("Kestrel Ln",140,552,19)
        name("Alder Way",395,475,20,angle:1.4024)
        name("Mallow St",601,785,20)
        name("Ternwater",921,river(921),22,0xd0e6f5,angle:0.58,outline:0x0f283b)
        name("Fernwick",259,704,23,parkLabel,angle:0,outline:parkHalo)
        name("Park",259,704+24/c.scale,22,parkLabel,angle:0,outline:parkHalo)
    }
    name("Larkbend",779,535,small ? 28 : 22,parkLabel,angle:0,outline:parkHalo)
    name("Park",779,535+(small ? 30 : 23)/c.scale,small ? 27 : 21,parkLabel,angle:0,outline:parkHalo)
}

private func waypoint(_ q:P,pool:Bool,caption:Bool,small:Bool) {
    let hue:H=pool ? 0x136993 : 0x354e64
    let centre=p(q.x,q.y-(small ? 72 : 64))
    ctx.saveGState()
    ctx.translateBy(x:centre.x,y:1080-centre.y)
    let k=small ? 1.20 : 1.0
    ctx.scaleBy(x:k,y:-k)
    let pin=CGMutablePath()
    pin.move(to:p(0,41))
    pin.addCurve(to:p(-26,0),control1:p(-8,30),control2:p(-26,15))
    pin.addArc(center:.zero,radius:26,startAngle:.pi,endAngle:2*Double.pi,clockwise:false)
    pin.addCurve(to:p(0,41),control1:p(26,15),control2:p(8,30))
    pin.closeSubpath()
    ctx.setShadow(offset:CGSize(width:0,height:-2),blur:5,color:color(mapInk,0.32).cgColor)
    ctx.addPath(pin)
    ctx.setLineWidth(3.6)
    ctx.setStrokeColor(color(paper).cgColor)
    ctx.setFillColor(color(hue).cgColor)
    ctx.drawPath(using:.fillStroke)
    ctx.setShadow(offset:.zero,blur:0)
    ctx.setStrokeColor(color(paper).cgColor)
    ctx.setFillColor(color(paper).cgColor)
    ctx.setLineCap(.round)
    ctx.setLineJoin(.round)
    ctx.setLineWidth(3.1)
    if pool {
        // Arm, head and waves of the aquatic centre symbol.
        ctx.fillEllipse(in:CGRect(x:5,y:-11,width:7.5,height:7.5))
        ctx.addLines(between:[p(-13,-6),p(-5,-12),p(3,-4),p(-6,1)])
        ctx.strokePath()
        for dy in [4.0,11] {
            ctx.move(to:p(-14,dy))
            for x in [-14.0,0] {
                ctx.addCurve(to:p(x+14,dy),control1:p(x+6,dy-6),control2:p(x+8,dy+6))
            }
            ctx.strokePath()
        }
    } else {
        ctx.addLines(between:[p(-14,-1),p(0,-13),p(14,-1)])
        ctx.strokePath()
        ctx.addLines(between:[p(-10,-1),p(0,-9),p(10,-1),p(10,11),p(3,11),
                              p(3,2),p(-3,2),p(-3,11),p(-10,11)])
        ctx.fillPath()
    }
    ctx.restoreGState()
    if caption {
        let mid=p(centre.x+(pool ? 119 : -119),centre.y)
        ctx.saveGState()
        ctx.setShadow(offset:CGSize(width:0,height:-2),blur:9,color:color(0x080d12,0.38).cgColor)
        rect(mid.x-80,mid.y-40,160,80,15,labelSurface,1,labelEdge,1,1.3)
        ctx.restoreGState()
        typeOnMap(pool ? "Pool" : "Home",p(mid.x,mid.y-14),33,paper,.bold,limit:142)
        typeOnMap(pool ? "THU 18:10" : "MON 07:42",p(mid.x,mid.y+18),22,0xc5d1dc,.semibold,limit:142)
    }
}

private func routeLine(_ line:[P],_ shade:H,_ hue:H,_ w:Double) {
    stroke(line,mapInk,0.98,w+8)
    stroke(line,shade,1,w+4)
    stroke(line,hue,1,w)
}

private func locationDot(_ point:P,_ shade:H,_ hue:H,_ k:Double,_ pulse:Double) {
    if pulse>=0 && pulse<1 {
        dot(point,(24+46*pulse)*k,hue,0.15*(1-pulse))
        dot(point,(24+46*pulse)*k,shade,0.67*(1-pulse),2.4*k)
    }
    dot(point,23*k,mapInk,0.14)
    dot(point,21*k,paper,1)
    dot(point,17*k,shade,1)
    dot(point,15*k,hue,1)
    dot(point,7.5*k,paper,1)
}

private func mapLayer(_ trip:Trip,small:Bool=false,returning:Bool=false) {
    plan.draw(trip.camera)
    mapLabels(trip.camera,small:small)
    let shade:H=returning ? 0x778a98 : 0xb36105
    let hue:H=returning ? 0xb6c3cb : 0xffac1c
    routeLine(trip.path,shade,hue,small ? 13 : 10)
    dot(trip.home,11,paper,1)
    dot(trip.home,8,shade,1)
    dot(trip.home,5,paper,1)
    waypoint(trip.home,pool:false,caption:!small && !returning,small:small)
    let opacity=ease(4.68,5.12)
    if opacity>0 {
        layer(opacity) {waypoint(trip.fix,pool:true,caption:!small && !returning,small:small)}
    }
    if !returning {
        locationDot(trip.fix,shade,hue,small ? 1.32 : 1+0.36*(1-ease(0,5.12)),trip.pulse)
    } else {
        locationDot(trip.fix,0x50606c,0x88949a,small ? 1.32 : 0.78,-1)
    }
}

// App coordinates start at the top left of the 318 × 710 display. All
// graphics are drawn with paths and the same system sans as the film.
private func statusBar() {
    gradient(p(159,0),p(159,53),0x080e17,0.76)
    typeOnMap("18:10",p(49,21),16,paper,.semibold,limit:56)
    for i in 0..<4 {
        let h=4+Double(i)*3
        rect(219+4.5*Double(i),27-h,3.3,h,1,paper,1)
    }
    // Two curved bands and the centre of the Wi-Fi indicator.
    for r in [7.2,11.4] {
        let band=(0...16).map { j -> P in
            let a=Double(j)*0.0975-0.78
            return p(250+r*sin(a),26-r*cos(a))
        }
        stroke(band,paper,1,2.1)
    }
    dot(p(250,24.5),2.1,paper,1)
    rect(265,15,22,11,3,paper,0,paper,0.85,1.3)
    rect(267,17,15,7,1.5,paper,1)
    rect(288.5,18.5,1.5,4,0.75,paper,0.8)
    dot(p(159,20),9,0x58606b,1)
    dot(p(159,20),8,0x030506,1)
    dot(p(159,20),4,0x172125,1)
    dot(p(157.6,18.6),1.4,0x8394a2,0.72)
}

private func appHeader() {
    rect(16,48,286,48,16,0x101720,0.91,0xa6b4c4,0.34,1)
    stroke([p(44,64),p(36,72),p(44,80)],paper,1,2.3)
    typeOnMap("My Car",p(159,72),19,paper,.semibold,limit:156)
    // Generic front view with a windscreen, lamps and tyres.
    stroke([p(270,70),p(273,64.5),p(283,64.5),p(286,70)],paper,1,1.7)
    rect(267.5,70,21,8,2.6,paper,0,paper,1,1.7)
    for dx in [0.0,13] {
        rect(269.5+dx,78,4,3,1.2,paper,1)
        stroke([p(270.5+dx,74),p(272.5+dx,74)],paper,1,1.8)
    }
}

private func actionButton(_ left:Double,_ directions:Bool) {
    let mid=left+67.5, y=648.0
    rect(left,624,135,48,14,0x293544,1,0x637183,0.5,1)
    let hue:H=0xe0e9f2
    let x=mid-(directions ? 40 : 29)
    if directions {
        stroke([p(x,y-9),p(x+9,y),p(x,y+9),p(x-9,y),p(x,y-9)],hue,1,1.65)
        stroke([p(x-2.6,y+2.5),p(x-2.6,y-1.4),p(x+3,y-1.4)],hue,1,1.65)
        stroke([p(x+1,y-3.6),p(x+3.3,y-1.4),p(x+1,y+0.8)],hue,1,1.65)
    } else {
        stroke([p(x+4,y-6),p(x-5,y),p(x+4,y+6)],hue,1,1.8)
        for centre in [p(x+5,y-6),p(x-6,y),p(x+5,y+6)] {
            dot(centre,3.2,hue,1)
        }
    }
    typeOnMap(directions ? "Directions" : "Share",p(mid+13,y),15,hue,.semibold,limit:88)
}

private func locationSheet(_ stale:Bool) {
    // The lower corners extend past the screen and clip to the display.
    rect(0,488,318,248,24,0x121b26,1,0x657282,0.66,1)
    rect(139,496,40,4,2,0x74818f,0.92)
    func row(_ text:String,_ y:Double,_ size:Double,_ hue:H,_ weight:NSFont.Weight,_ limit:Double) {
        let font=NSFont.systemFont(ofSize:size,weight:weight)
        let w=(text as NSString).size(withAttributes:[.font:font]).width
        typeOnMap(text,p(16+w/2,y),size,hue,weight,limit:limit)
    }
    row("Vehicle location",536,20,paper,.semibold,196)
    let pill:H=stale ? 0xe4e6e9 : 0xffc35c
    let w=stale ? 78.0 : 62.0
    rect(302-w,523,w,26,13,stale ? 0x39414a : 0x493317,1)
    dot(p(315-w,536),3.4,stale ? 0xbcc2cb : 0xffb335,1)
    typeOnMap(stale ? "Offline" : "Live",p(308-w/2,536),14,pill,.semibold,limit:w-23)
    row(stale ? "Last seen near Larkbend Park" : "Near Larkbend Park",568,17.5,0xd1dae4,.medium,286)
    row(stale ? "Last updated Thu 18:10" : "Updated just now",592,15,0xaab9c9,.regular,286)
    actionButton(16,true)
    actionButton(167,false)
    rect(105,696,108,4.5,2.25,paper,0.92)
}

private func companionApp(_ trip:Trip,_ stale:Bool) {
    let screen=CGRect(x:0,y:1080-710,width:318,height:710)
    ctx.addPath(CGPath(roundedRect:screen,cornerWidth:44,cornerHeight:44,transform:nil))
    ctx.clip()
    // Preserve the 40% projection and the original crop origin at x=240,
    // y=0. The extra map above it continues behind the status and title bars.
    ctx.saveGState()
    ctx.translateBy(x:-240*0.4,y:1080*(1-0.4)-139)
    ctx.scaleBy(x:0.4,y:0.4)
    mapLayer(trip,small:true,returning:stale)
    ctx.restoreGState()
    if stale {
        ctx.setBlendMode(.saturation)
        rect(0,0,318,710,0,0x888888,1)
        ctx.setBlendMode(.normal)
        rect(0,0,318,710,0,0x080808,0.18)
    }
    statusBar()
    appHeader()
    locationSheet(stale)
}

func handset(_ trip:Trip,_ stale:Bool,_ show:Double) {
    guard show>0 else { return }
    layer(show) {
        // 336 by 728 is 9:19.5. The display and both radii are inset nine
        // pixels all the way round. The camera is cut into the display.
        let cx=handsetCentre+108*(1-show), cy=550.0
        let x=cx-168, y=cy-364
        ctx.saveGState()
        ctx.setShadow(offset:CGSize(width:6,height:-12),blur:29,color:color(0x030507,0.66).cgColor)
        rect(x,y,336,728,53,0x394651,1,0x121b25,1,1.5)
        ctx.restoreGState()
        for (edge,dy,length) in [(x-5,147.0,52.0),(x-5,214,52),(x+334,198,86)] {
            rect(edge,y+dy,7,length,3,0x586571,1,0x202832,1,1.3)
            stroke([p(edge+2,y+dy+3),p(edge+2,y+dy+length-4)],0xcdd4da,0.67,1.2)
        }
        rect(x+2,y+2,332,724,51,0x07090b,1,0xabb4bb,0.92,1.4)
        ctx.saveGState()
        ctx.translateBy(x:x+9,y:-(y+9))
        companionApp(trip,stale)
        ctx.restoreGState()
        // Editorial identification stays outside the app on all three shots.
        rect(cx-242,y-70,484,52,10,ink,0.94)
        typeOnMap("Someone else's phone · carmaker app",p(cx,y-44),24,white,.semibold,limit:458)
    }
}

func mapView(_ route:Survey,_ returning:Bool) {
    let trip=Trip(route.shared)
    mapLayer(trip,returning:returning)
    if returning {
        // Keep the spoken Pool cue beside the landmark, leaving the offline
        // sheet and its last known position unchanged throughout the shot.
        layer(ease(32.96,33.26,seconds)) {
            let a=p(trip.fix.x+95,trip.fix.y-76)
            rect(a.x-56,a.y-30,112,60,15,labelSurface,1,labelEdge,1,1.3)
            typeOnMap("Pool",a,32,paper,.semibold)
        }
        let line=route.onward.until(ease(27.72,30.44)).map(trip.camera.project)
        layer(ease(36.04,36.28,seconds)) {
            routeLine(line,0x057694,0x12cce7,11)
            locationDot(line.last!,0x006b92,0x12cdeb,1,-1)
            let a=p(trip.fix.x-158,trip.fix.y-76)
            rect(a.x-112,a.y-30,224,60,16,0x06596f,1,paper,1,3)
            typeOnMap("Navigation",a,32,paper,.semibold)
        }
    } else {
        layer(ease(0.48,0.86)*(1-ease(4.68,5.00))) {
            rect(49,111,353,56,11,labelSurface,0.97,labelEdge,0.9)
            typeOnMap("Simulation · a car’s trips",p(225,139),28,paper,.semibold,limit:344)
        }
        layer(ease(9.00,9.28)) {
            rect(49,116,1216,52,10,ink,0.94)
            typeOnMap(slate,p(657,142),24,white,.medium,limit:1192)
        }
    }
    handset(trip,returning,ease(9.60,10.48))
}

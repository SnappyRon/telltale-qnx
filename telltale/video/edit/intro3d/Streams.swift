// Native UHD opticals. All design coordinates below are relative to the 1920 × 1080 capture.
import AppKit

typealias P = CGPoint
typealias H = UInt32
let ice: H = 0x84e4ff, warm: H = 0xffb352, soft: H = 0xc1cfdf, white: H = 0xf7fbff
let deny: H = 0xff837a, signed: H = 0x91e5bd, ink: H = 0x030913
let base = URL(fileURLWithPath:"out/v6")
struct Cue: Decodable {
    let id, first, end, beat: Int
    let text: String
}
let story = CommandLine.arguments.contains("--story")
let output = story ? URL(fileURLWithPath:"out/v62") : base
let script: [Cue] = story ? try JSONDecoder().decode([Cue].self,
    from: Data(contentsOf:output.appendingPathComponent("cues.json"))) : []
let points = try JSONDecoder().decode([[String:[Double]]].self,
    from: Data(contentsOf:base.appendingPathComponent("track.json")))
var ctx: CGContext!
var t: Double = 0

func p(_ x:Double,_ y:Double) -> P { P(x:x,y:y) }
func flip(_ a:P) -> P { p(a.x,1080-a.y) }
func clamp(_ x:Double) -> Double { min(1,max(0,x)) }
func ease(_ a:Double,_ b:Double,_ at:Double? = nil) -> Double {
    let u = clamp(((at ?? t)-a)/(b-a))
    return u*u*(3-2*u)
}
func mix(_ a:P,_ b:P,_ s:Double) -> P { p(a.x+(b.x-a.x)*s,a.y+(b.y-a.y)*s) }
func color(_ h:H,_ a:Double = 1) -> NSColor {
    NSColor(srgbRed:Double(h>>16)/255, green:Double(h>>8&255)/255, blue:Double(h&255)/255, alpha:clamp(a))
}
func rect(_ x:Double,_ y:Double,_ w:Double,_ h:Double,_ r:Double,
          _ c:H,_ alpha:Double,_ edge:H = 0,_ opacity:Double = 0,_ line:Double = 1) {
    let path = CGPath(roundedRect:CGRect(x:x,y:1080-y-h,width:w,height:h),
                      cornerWidth:r,cornerHeight:r,transform:nil)
    ctx.addPath(path)
    ctx.setFillColor(color(c,alpha).cgColor)
    ctx.fillPath()
    if opacity>0 {
        ctx.addPath(path)
        ctx.setStrokeColor(color(edge,opacity).cgColor)
        ctx.setLineWidth(line)
        ctx.strokePath()
    }
}
func put(_ s:String,_ x:Double,_ y:Double,_ size:Double,_ col:H,_ op:Double = 1,
         _ align:Double = 0.5,_ mono:Bool = false,_ weight:NSFont.Weight = .medium, _ space:Double = 0) {
    if op<=0 {return}
    let face = mono ? NSFont(name:"Menlo",size:size)! : NSFont.systemFont(ofSize:size,weight:weight)
    let shadow = NSShadow()
    shadow.shadowBlurRadius = col==ink ? 0 : 7
    shadow.shadowColor = color(ink,col==ink ? 0 : 0.82*op)
    shadow.shadowOffset = NSSize(width:0,height:-1)
    let a = NSAttributedString(string:s,attributes:[
        .font:face,.foregroundColor:color(col,op),.kern:space,.shadow:shadow])
    let dim = a.size()
    a.draw(at:p(x-align*dim.width,1080-y-dim.height/2))
}
func gradient(_ a:P,_ b:P,_ h:H,_ q:Double) {
    let colors = [color(h,q).cgColor,color(h,0).cgColor] as CFArray
    ctx.drawLinearGradient(CGGradient(colorsSpace:nil,colors:colors,locations:nil)!,
                            start:flip(a),end:flip(b),options:[.drawsBeforeStartLocation])
}
func halo(_ pt:P,_ radius:Double,_ h:H,_ q:Double) {
    if q<=0 {return}
    let colors = [color(h,q).cgColor,color(h,q*0.18).cgColor,color(h,0).cgColor] as CFArray
    ctx.drawRadialGradient(CGGradient(colorsSpace:nil,colors:colors,locations:[0,0.37,1])!,
        startCenter:flip(pt),startRadius:0,endCenter:flip(pt),endRadius:radius,options:[])
}
func dot(_ pt:P,_ radius:Double,_ h:H,_ q:Double,_ rim:Double = 0) {
    let b = CGRect(x:pt.x-radius,y:1080-pt.y-radius,width:radius*2,height:radius*2)
    if rim == 0 {
        ctx.setFillColor(color(h,q).cgColor)
        ctx.fillEllipse(in:b)
    } else {
        ctx.setLineWidth(rim)
        ctx.setStrokeColor(color(h,q).cgColor)
        ctx.strokeEllipse(in:b)
    }
}
func stroke(_ pts:[P],_ c:H,_ alpha:Double,_ width:Double,_ dash:[CGFloat]=[]) {
    if alpha<=0 || pts.count<2 {return}
    ctx.setLineDash(phase:0,lengths:dash)
    ctx.setLineCap(.round)
    ctx.setLineJoin(.round)
    ctx.setStrokeColor(color(c,alpha).cgColor)
    ctx.setLineWidth(width)
    ctx.addLines(between:pts.map(flip))
    ctx.strokePath()
    ctx.setLineDash(phase:0,lengths:[])
}
func bz(_ a:P,_ b:P,_ c:P,_ d:P,_ count:Int = 120) -> [P] {
    (0...count).map { i in
        let f = Double(i)/Double(count)
        let mid = mix(b,c,f)
        return mix(mix(mix(a,b,f),mid,f),mix(mid,mix(c,d,f),f),f)
    }
}
func spark(_ pt:P,_ r:Double,_ hue:H,_ a:Double) {
    halo(pt,9*r,hue,a*0.7)
    dot(pt,r*1.4,hue,a)
    dot(pt,r,white,a)
}
func ribbon(_ line:[P],_ hue:H,_ a:Double,_ w:Double,_ fill:Double = 1,
            _ dots:Bool = false,_ count:Int = 0,_ phase:Double = 0,_ opacity:Double = 1) {
    if a<=0 || fill<=0 {return}
    let n = line.count-1
    let f = Int(clamp(fill)*Double(n))
    let pts = Array(line.prefix(f+1))
    stroke(pts,ink,a*0.29,w+4)
    for (k,o) in [(8.0,0.04),(4.0,0.085),(2.0,0.19)] {
        stroke(pts,hue,a*o,w*k)
    }
    stroke(pts,hue,a,w,dots ? [0.12,4.15*w] : [])
    if !dots { stroke(pts,white,a*0.45,w*0.33) }
    if fill<1 { spark(line[f],3.25,hue,a) }
    for j in 0..<count {
        let s = (Double(j)/Double(count)+phase).truncatingRemainder(dividingBy:1)
        let i = Int(s*Double(n))
        if i<1 || i>=f {continue}
        let intensity = a*opacity*min(1,12*s,12*(1-s))
        if !dots {
            stroke(Array(line[max(i-3,0)...i]),white,intensity*0.88,w*1.13)
        }
        spark(line[i],1.39+w*0.48,hue,intensity)
    }
}

func server(_ a:P,_ h:H,_ op:Double) {
    // Recessed machined edges and a single illuminated link on each rack.
    let x=a.x, y=a.y
    halo(p(x,y-40),149,ink,0.95*op)
    for j in 0...2 {
        let dy = y-86+Double(j)*26
        rect(x-37,dy,74,23,4,0x0e1724,op,soft,0.6*op)
        gradientEdge(x,dy,op)
        for i in 0...7 {
            let v=x-28+Double(i)*4.5
            stroke([p(v,dy+8),p(v,dy+15)],soft,op*0.62,1.4)
        }
        dot(p(x+25,dy+11),2.36,h,op)
    }
    spark(a,3,h,op)
}
func gradientEdge(_ x:Double,_ y:Double,_ op:Double) {
    stroke([p(x-34,y+1),p(x+34,y+1)],white,op*0.6,1.2)
    stroke([p(x-34,y+3),p(x+34,y+3)],soft,op*0.18,3)
}

func road(_ f:Int) {
    let row = points[f]
    func at(_ name:String) -> P { let v=row[name]!; return p(v[0],v[1]) }
    let roof = at("gnss"), cpu = at("computer"), display = at("dash")
    let port = at("port"), tag = at("tag"), sos = at("sos")
    let show = ease(4.5,6.32)*(1-ease(10.9,12.4))
    let type = 1-ease(10.81,11.44)
    let traffic = 1-ease(12.04,13.13)
    if show>0 {
        gradient(p(0,170),p(0,554),ink,0.81*show)
        gradient(p(0,1034),p(0,815),ink,0.96*show)
        gradient(p(305,0),p(588,0),ink,0.79*show)
        gradient(p(1588,0),p(1368,0),ink,0.86*show)
    }
    guard t>=5.32 else {return}
    let a = ease(5.32,5.81)*traffic
    // Let the two distant sockets pass outside the framing as we enter the car.
    let push = ease(11.24,12.21)
    let cloud = p(346-560*push,326-475*push)
    let insurer = p(1574+560*push,326-475*push)
    let ping = clamp((t-5.76)/1.04)
    let power = sin(ping * .pi)
    let nav = ease(6.31,6.91)*traffic
    let c = ease(6.24,7.55)
    let speed = ease(6.61,7.95)
    let dx = cpu.x, dy = cpu.y
    let trunk = bz(roof,p(roof.x+97,roof.y),p(dx-110,dy-25),cpu)
    ribbon(trunk,warm,a,3.1,ease(5.88,6.44),false,2,t*0.43)
    // External paths use separate tangents and stroke patterns.
    let up = bz(cpu,p(dx-228,174),p(557-190*push,450-232*push),cloud,240)
    let ins = bz(cpu,p(dx+18,339),p(1461+190*push,443-232*push),insurer,220)
    ribbon(up,warm,traffic,3.2,c,false,4,t*0.206)
    ribbon(ins,ice,traffic,3.05,speed,true,3,t*0.218)
    ribbon(bz(cpu,p(dx+38,dy-34),p(display.x+29,display.y+12),display),
           ice,traffic,3.65,ease(6.35,6.98),false,1,t*0.84)
    stroke(bz(cpu,p(dx-85,dy-30),p(sos.x+54,sos.y+138),sos),
           soft,0.77*nav,2.4,[7,7])
    ribbon(bz(port,p(port.x+10,port.y-42),p(dx-57,dy+29),cpu),
           warm,0.94*traffic,1.91,ease(7.11,7.62),false,1,t*0.91)
    halo(roof,96+power*55,warm,a*(0.38+0.42*power))
    spark(roof,6.1+5.1*power,warm,a)
    if power>0 {dot(roof,8+78*ping,warm,0.7*(1-ping),1.7)}
    spark(cpu,5.7,warm,a)
    spark(display,4.8,ice,nav)
    dot(sos,5,soft,nav,2.1)
    spark(port,3.3,warm,ease(7.04,7.56)*traffic)
    let beacon = ease(7.27,7.84)*type
    dot(tag,5,soft,beacon)
    for start in [7.54,9.24] {
        let u = clamp((t-start)/1.41)
        dot(tag,7+43*u,soft,beacon*(1-u),2.45)
        halo(tag,35,soft,beacon*sin(u * .pi)*0.58)
    }
    guard type>0 else {return}
    let name = type*ease(5.66,6.19)
    server(cloud,warm,c*type)
    server(insurer,ice,speed*type)
    for (x,s,q,col,l) in [(417.0,"Carmaker app",c,warm,"Exact location"),
                           (1503.0,"Insurer",speed,ice,"Speed only")] {
        let align:Double = x<960 ? 0 : 1
        put(s,x,261,35,white,q*type,align,false,.semibold)
        put(l,x,303,30,col,q*type,align)
    }
    func leader(_ pts:[P],_ op:Double) {
        stroke(pts,ink,op*0.67,3.6)
        stroke(pts,soft,op*0.81,1.3)
    }
    // Leave space below the outbound spline while the camera gains height.
    let clearance = 1-ease(6.74,8.27)
    let gx = roof.x-110-24*clearance, gy = roof.y-87+35*clearance
    leader([p(roof.x-7,roof.y-12),p(roof.x-39,gy+26),p(gx+5,gy+26)],name)
    put("GNSS",gx,gy,25,white,name,0,true)
    let dormant = ease(7.09,7.57)*type
    leader([p(sos.x+9,sos.y-8),p(1136,454),p(1316,454)],dormant)
    put("SOS · simulated",1334,454,26,soft,dormant,0)
    leader([p(tag.x-15,tag.y),p(411,669),p(366,669)],beacon)
    put("Bluetooth tag",348,643,32,white,beacon,1,false,.semibold)
    put("Flagged across trips",348,683,27,soft,beacon,1)
    let call = ease(7.36,7.89)*type
    leader([p(port.x,port.y+11),p(1000,895),p(934,895)],call)
    put("Port device",914,895,29,white,call,1,false,.semibold)
    put("Requesting location",914,931,26,warm,call,1)
    leader([p(display.x+13,display.y-4),p(1362,566),p(1500,566)],nav*type)
    put("Navigation",1520,551,32,white,nav*type,0,false,.semibold)
    put("In the car",1520,590,27,ice,nav*type,0)
    let cx = 1520+80*(1-ease(6.13,7.81))
    leader([p(dx+17,dy),p(1385,738),p(cx-20,738)],name)
    put("In-car computer",cx,738,30,white,name,0)
    put("Reported: abusers have tracked partners through connected-car apps · The New York Times, Dec 31, 2023",
        960,story ? 149 : 1010,29,white,ease(5.89,6.35)*(1-ease(10.75,11.22)))
}
// Output sockets align with the native layout in the recorded proof shot.
// The port module is a separate discovery item, outside the four dashboard cards.
let sockets = [p(498,626),p(834.5,639),p(1127.5,639),p(1420.5,639),p(1762,639)]
let verdicts = ["Exact location","Exact location","Speed only","Ready","Blocked"]
let recipients = ["Navigation","Carmaker app","Insurer","Emergency SOS","Port device"]
let release = [16.25,16.77,17.33,15.67,17.91]
let inlet = p(960,249), outlet = p(960,494)
let cut = 20.24
func gate(retries: [Double] = [22.32,23.14]) {
    let show = ease(12.85,13.74)
    let switchAt = ease(19.52,19.96)
    let locked = t>=cut
    let closing = 1-ease(19.78,19.96)
    let pause = t-min(2.04,max(0,t-cut))
    // Soft negative fill leaves polished copper visible at the edges.
    gradient(p(0,960),p(0,472),ink,show*0.85)
    gradient(p(0,32),p(0,276),ink,show*0.62)
    halo(inlet,139,warm,0.38*show)
    halo(outlet,154,ice,0.46*show)

    // Gather the independent splines into a single aperture. SOS has no particles.
    let bind = ease(13.34,15.52)
    let loose = 1-ease(15.14,15.6)
    let roots = [-60.0,542,1472,1988,375]
    let tag = ease(14.88,15.52)
    if loose>0 {
        for i in 0..<5 {
            let start = roots[i], end = sockets[i]
            let h = i == 3 ? soft : i == 0 || i == 2 ? ice : warm
            let dir:Double = i%2 == 0 ? 1 : -1
            for j in -2...2 {
                if i>2 && j != 0 {continue}
                let thickness = j == 0 ? 2.9 : 1.03
                let offset = (1-bind)*Double(j)
                let a = mix(p(start+offset*89,-62),p(960,81),bind)
                let b = mix(p(start+dir*377,266+offset*43),p(960,139),bind)
                let c = mix(p(967-dir*296+offset*93,171),p(960,174),bind)
                let d = mix(p(953+dir*206+offset*49,412),inlet,bind)
                let e = mix(p(end.x-dir*611,560+offset*31),p(960,567),bind)
                let g = mix(p(end.x+dir*220,354+offset*44),p(end.x,515),bind)
                var path = bz(a,b,c,d)
                let o = mix(d,outlet,bind)
                let fan = bz(o,e,g,end)
                let alpha = show*loose*(j == 0 ? 0.8 : 0.32)
                // Keep each initial filament unbroken until it slips under the lid.
                let under = 1-ease(14.12,14.68)
                let join = bz(d,mix(d,c,-0.15*bind),mix(o,e,-0.15*bind),o,36)
                stroke(join,h,alpha*under,thickness,i==3 || i==2 ? [3,7] : [])
                if i==3 {
                    stroke(path,soft,alpha*0.7,2,[7,9])
                    stroke(fan,soft,alpha*0.7,2,[7,9])
                } else {
                    if i==4 {path.reverse()}
                    ribbon(path,h,alpha,thickness,1,i==2,2,t*0.27)
                    ribbon(i==4 ? Array(fan.reversed()) : fan,h,alpha,thickness,1,i==2,1,t*0.61)
                }
            }
        }
    }
    let face = ease(14.19,14.95)
    ribbon(bz(p(960,96),p(960,162),p(960,191),inlet),warm,tag,4,1,false,2,pause*0.56)
    put("GNSS",960,67,25,warm,tag,0.5,true)
    put("QNX 8.0",960,311,29,soft,face,0.5,false,.medium,2)
    put("/dev/location",960,365,51,white,face,0.5,true)
    put("TELLTALE  GUARDIAN",960,417,21,ice,face,0.5,false,.semibold,3)
    let call = ease(14.44,15.65)
    let cloud = bz(sockets[1],p(834.5,546),p(928,583),p(944,494))
    if t>14.44 && t<16.52 {
        let pt = cloud[Int(call*120)]
        ribbon(cloud,warm,1-ease(15.8,16.52),3.2,call)
        spark(pt,4.9,warm,1-ease(15.81,16.46))
    }
    let idA = ease(14.47,14.87)
    let id = mix(p(663,586),p(410,368),ease(14.63,15.74))
    let reach = mix(cloud[Int(call*120)],p(673,366),ease(15.18,15.71))
    stroke([p(id.x+146,id.y),reach],warm,idA*0.64,1.7)
    spark(reach,3.5,warm,idA)
    rect(id.x-152,id.y-32,304,64,12,ink,idA*0.91,warm,0.56*idA,1.5)
    put("uid 220 · cloud",id.x,id.y,29,warm,idA,0.5,true)
    halo(p(410,300),211,ink,ease(15.43,15.93)*0.73)
    put("User ID from QNX kernel",id.x,id.y-68,25,white,ease(15.43,15.93))
    let driver = ease(15.42,15.98)
    let m = 1502.0
    halo(p(m,307),250,ink,driver*0.83)
    put("Driver mode",m,300,26,white,driver)
    rect(m-180,332,360,72,18,ink,driver*0.9,soft,0.45*driver,1.5)
    rect(m-174+174*switchAt,338,174,60,13,t>=19.96 ? white : warm,driver)
    put("Sharing",m-87,368,28,switchAt<0.45 ? ink : soft,driver,0.5,false,.semibold)
    put("Unfollow",m+87,368,28,switchAt>0.55 ? ink : white,driver,0.5,false,.semibold)

    for i in 0..<5 {
        let q = sockets[i]
        let d = p(960+Double(i==4 ? 4 : i*2-3)*13,494)
        let line = bz(d,p(d.x,570),p(q.x,512),q,160)
        let op = ease(14.1,14.78)
        let showVerdict = ease(release[i],release[i]+0.43)
        let blocked = i==4 || (i==1 && locked)
        let h:H = blocked ? deny : i==3 ? soft : ice
        let current = i==1 && !locked ? closing : 1
        let w:Double = i==0 ? 284 : i==4 ? 238 : 281
        let left = q.x-w/2
        let height:Double = i==0 ? 240 : 214
        stroke(line,soft,op*0.62,1.86,[6,10])
        if blocked {
            let arrive = i==4 ? ease(17.03,17.89) : 1
            let timing = i==4 ? (1-showVerdict) : 0
            ribbon(Array(line.reversed()),warm,timing,2.4,arrive)
            let stop = line[6]
            halo(stop,68,deny,showVerdict*0.89)
            stroke([p(stop.x-17,stop.y),p(stop.x+17,stop.y)],deny,showVerdict,5.5)
            if i==1 {
                for start in retries {
                    let age = (t-start)/0.78
                    if age<0 || age>1 {continue}
                    let idx = 6+Int(154*(age<0.65 ? (1-age/0.65) : 0.54*(age-0.65)/0.35))
                    let k = min(160,idx)
                    let c = age<0.65 ? warm : deny
                    let a = (1-ease(0.72,1,age))*ease(0,0.09,age)
                    stroke(Array(line[k...min(160,k+16)]),c,a,4)
                    spark(line[k],5.5,c,a)
                    halo(stop,97,deny,sin(max(0,min(1,(age-0.56)/0.38)) * .pi))
                }
            }
        } else if i<3 {
            let f = ease(release[i],release[i]+0.4)
            ribbon(line,ice,current,i==2 ? 2.77 : 4.0,f,i==2,i==0 ? 3 : 2,pause*0.41)
            spark(q,3.7,ice,f*current)
        }
        // Native card outlines, labels, verdict baselines and underlines.
        rect(left,q.y,w,height,13,0x08101b,op*0.86,h,op*(0.22+showVerdict*0.47*current),1.75)
        put(recipients[i],q.x,q.y+47,i==3 ? 28 : 30,white,op,0.5,false,.semibold)
        let sub = ["In the car",locked ? "Open link refused" : "Location request","Outside the car","Simulated","Driver block"]
        put(sub[i],q.x,q.y+87,24,i==1 && locked ? deny : soft,op)
        let title = i==1 && locked ? "Cut off" : verdicts[i]
        let base = q.y+height-49
        put(title,q.x,base,i==0 || (i==1 && !locked) ? 33 : 36,h,showVerdict*current,0.5,false,.bold)
        let dash:[CGFloat] = i==2 ? [1,7.1] : i==3 ? [7,8] : []
        if blocked {
            stroke([p(left+20,base+27),p(left+w-20,base+27)],soft,showVerdict*0.4,2,[7,8])
            stroke([p(left+20,base+22),p(left+20,base+32)],h,showVerdict,3.6)
        } else {
            stroke([p(left+20,base+27),p(left+w-20,base+27)],h,showVerdict*current,3.4,dash)
        }
    }
    ledger()
}

func ledger() {
    // read_location skips NAV. Only leases for the two outbound disclosures,
    // the driver mode and the first guardian refusal appear (ADR-0006).
    // Subsequent retries share a window and do not append individual entries.
    let alpha = ease(15.68,16.17)
    let y = 962.0
    let names = ["Cloud · exact","Insurer · speed","Mode · Unfollow","Refused · cloud"]
    let times = [16.24,16.79,19.56,cut]
    put("Signed receipts",247,y,30,signed,alpha,0)
    for (i,start) in times.enumerated() {
        if t<start {continue}
        let x = 649.0+Double(i)*298
        let drop = i==3 ? 1 : ease(start,start+0.42)
        if drop<1 {
            let pos = bz(outlet,p(960,621),p(976,858),p(x,y))[Int(drop*120)]
            spark(pos,4.4,signed,1)
        }
        let a = ease(0.71,1,drop)
        if i>0 {stroke([p(x-162,y),p(x-136,y)],signed,a*0.79,2)}
        rect(x-136,y-30,272,60,9,0x102922,a*0.81,signed,a*0.71,1.4)
        put(names[i],x,y,25,signed,a,0.5,true)
    }
}
func surround() {
    let q = 1-ease(25.5,27)
    let y = 76+254*q
    rect(282,y+78,1356,512,44,0x111d2b,q,0x688198,q*0.74,2)
    rect(301,y+96,1318,476,26,0x060b0e,q,0x020508,q,3)
    put("Telltale · running live on QNX 8.0 · simulated sensor inputs",960,131,33,white)
}

func subtitle(_ cue:Cue, belowLedger:Bool? = nil) {
    // One stable baseline per cue. Keep the entire box below the signed ledger.
    let gateRow = belowLedger ?? (cue.first >= 345 && cue.first < 600)
    let y:Double = gateRow ? 1029 : 1005
    let height:Double = gateRow ? 56 : 68
    let size:Double = 36
    let type = NSFont.systemFont(ofSize:size,weight:.semibold)
    let width = ceil((cue.text as NSString).size(withAttributes:[.font:type]).width)+58
    precondition(width < 1740)
    rect(960-width/2,y-height/2,width,height,12,0x0b0e11,0.90,0x2f3b48,0.90,1.5)
    put(cue.text,960,y,size,white,1,0.5,false,.semibold)
}

func render(_ frame:Int, sample:Cue? = nil) throws {
    t = Double(frame)/25
    let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:3840,pixelsHigh:2160,
        bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,
        colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:rep)!
    ctx = NSGraphicsContext.current!.cgContext
    ctx.scaleBy(x:2,y:2)
    if let cue = sample {
        subtitle(cue)
    } else {
        drawFrame(frame)
    }
    NSGraphicsContext.restoreGraphicsState()
    let name = sample.map {String(format:"sub-%02d.png",$0.id)}
        ?? String(format:"graphics/g%04d.png",frame)
    try rep.representation(using:.png,properties:[:])!.write(to:output.appendingPathComponent(name))
}

func drawFrame(_ frame:Int) {
    if frame<345 {road(frame)}
    if frame>=320 && frame<600 {gate()}
    if frame>=600 {surround()}
    if let cue = script.first(where: { $0.first <= frame && frame < $0.end }) {
        subtitle(cue)
    }
    // Sample the 24.00–24.50 s fade at frame centres. Fade the label and
    // its backing together, independently of the live dashboard title.
    illustration(1-clamp((Double(frame-600)+0.5)/(25*0.5)))
}

func illustration(_ opacity:Double) {
    if opacity>0 {
        if opacity<1 {
            ctx.setAlpha(opacity)
            ctx.beginTransparencyLayer(auxiliaryInfo:nil)
        }
        rect(49,43,497,51,10,ink,0.85)
        put("ILLUSTRATION · not a real incident or place",67,68,23,white,1,0,false,.medium)
        if opacity<1 {ctx.endTransparencyLayer()}
    }
}

#if COCKPIT
try CockpitArt.main()
#elseif V7
try Animatic.main()
#else
if story {
    for cue in script where cue.beat == 0 {
        try autoreleasepool {try render(cue.first,sample:cue)}
    }
}
for arg in CommandLine.arguments.dropFirst() where arg != "--story" {
    let idx = arg.split(separator:"-").map {Int($0)!}
    for f in idx[0]...idx.last! {
        try autoreleasepool {try render(f)}
    }
}
#endif

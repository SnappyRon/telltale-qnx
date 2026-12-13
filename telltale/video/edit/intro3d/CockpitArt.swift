// Original display artwork for the cockpit style frames. Use the same text
// renderer as the edit, with extra resolution for the display at macro scale.
import AppKit

private let art=URL(fileURLWithPath:"out/v8/style",isDirectory:true)
private let pearl:H=0xe4edf7, dim:H=0x8f9caa, coolant:H=0x6cc8f5
private let red:H=0xff432b, amber:H=0xffa71e
private let black:H=0x020407
private func graphic(_ name:String, _ w:Int=1920, _ h:Int=1080, _ scale:Int=1, draw:()->Void) throws {
    let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w*scale,pixelsHigh:h*scale,
        bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,
        colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)!
    ctx=NSGraphicsContext.current!.cgContext
    ctx.interpolationQuality = .high
    ctx.scaleBy(x:CGFloat(scale),y:CGFloat(scale))
    ctx.translateBy(x:0,y:CGFloat(h-1080))
    draw()
    NSGraphicsContext.restoreGraphicsState()
    try rep.representation(using:.png,properties:[:])!.write(to:art.appendingPathComponent(name+".png"))
}
private func lines(_ coords:[Double],_ c:H,_ w:Double,_ a:Double=1) {
    stroke(stride(from:0,to:coords.count,by:2).map{p(coords[$0],coords[$0+1])},c,a,w)
}
private func arc(_ x:Double,_ y:Double,_ r:Double,_ start:Double,_ end:Double) -> [P] {
    (0...100).map { i in
        let a=(start+(end-start)*Double(i)/100) * .pi/180
        return p(x+r*cos(a),y+r*sin(a))
    }
}
private func local(_ x:Double,_ y:Double,_ scale:Double=1,_ draw:()->Void) {
    ctx.saveGState()
    ctx.translateBy(x:x,y:1080*(1-scale)-y)
    ctx.scaleBy(x:scale,y:scale)
    draw()
    ctx.restoreGState()
}

// Four original instrument marks in a 100-unit square. The last position
// in the lamp row is left clear on the conventional instrument panel.
private func oil() {
    lines([3,29,30,29,30,38,53,38,79,26,89,31,77,32,55,59,54,71,29,71,4,42,3,29],red,6)
    lines([30,38,30,56,13,37,29,37],red,5)
    lines([43,38,43,23],red,6)
    lines([34,22,52,22],red,6)
    dot(p(88,58),8,red,1)
    for i in 0...12 {dot(p(88,43+Double(i)),1+Double(i)*0.5,red,1)}
}
private func tyre() {
    for s in [-1.0,1] {
        let a=p(50+s*24,13), b=p(50+s*36,76)
        stroke(bz(a,p(50+s*26,35),p(50+s*50,44),b),amber,1,7)
        stroke([b,p(50,76)],amber,1,7)
    }
    for i in -3...3 {lines([50+Double(i)*10,76,50+Double(i)*10,83],amber,5)}
    lines([50,28,50,50],amber,8)
    dot(p(50,63),4.5,amber,1)
}
private func battery() {
    rect(9,30,82,48,3,black,0,red,1,6)
    for x in [18.0,66.0] {rect(x,20,16,8,1,red,1)}
    lines([21,51,36,51],red,5)
    lines([63,51,79,51],red,5)
    lines([71,43,71,59],red,5)
}
private func belt() {
    dot(p(49,19),11,red,1)
    lines([35,42,35,59,32,84],red,9)
    lines([63,42,63,56,68,84],red,9)
    lines([33,76,42,56,55,56,66,75],red,7)
    rect(31,34,36,30,8,red,1)
    lines([18,72,80,18],black,13)
    lines([18,72,80,18],red,6)
    lines([25,69,75,69],black,12)
    lines([23,69,75,69],red,6)
}
private func pump() {
    rect(0,3,27,38,4,black,0,pearl,1,3.5)
    rect(5,8,17,13,2,pearl,1)
    lines([-3,41,30,41],pearl,4)
    lines([27,25,33,25,33,35,36,38,40,38,42,35,42,12,34,4],pearl,3.4)
    dot(p(39,14),4,pearl,1)
}
private func temperature() {
    dot(p(19,25),5,pearl,1)
    lines([19,25,19,2],pearl,5)
    for y in [4.0,11,18] {lines([19,y,29,y],pearl,3)}
    for y in [33.0,41] {
        stroke((0...38).map{i in p(Double(i),y+1.8*sin(Double(i)*0.43))},pearl,1,3)
    }
}

private func gauge(_ left:Bool) {
    let x=left ? 412.0 : 1388.0
    let start=left ? 142.0 : 38.0
    let sign=left ? 1.0 : -1.0
    let f=left ? 0.742 : 0.18
    func pos(_ angle:Double,_ r:Double)->P {
        let v=(start+76*sign*angle) * .pi/180
        return p(x+cos(v)*r,303+sin(v)*r)
    }
    func sweep(_ a:Double,_ b:Double,_ r:Double,_ w:Double,_ c:H,_ alpha:Double=1) {
        stroke(arc(x,303,r,start+76*sign*a,start+76*sign*b),c,alpha,w)
    }
    sweep(0,1,302,4,0x435465)
    sweep(0,1,292,9,0x15202d)
    sweep(0,f,292,9,coolant)
    sweep(left ? 0 : 0.93,left ? 0.064 : 1,302,5,left ? amber : red)
    for j in 0...24 {
        let t=Double(j)/24
        stroke([pos(t,277),pos(t,j%6==0 ? 253 : 267)],pearl,j%6==0 ? 0.96 : 0.48,j%6==0 ? 3.2 : 2)
    }
    stroke([pos(f,314),pos(f,263)],white,1,6)
    for v in [0.0,1.0] {
        let q=pos(v,219)
        put(left ? (v==0 ? "E" : "F") : (v==0 ? "C" : "H"),q.x,q.y,32,pearl)
    }
    local(left ? 196 : 1564,281,1,left ? pump : temperature)
}

private func cluster() {
    rect(0,0,1800,620,0,black,1)
    gradient(p(0,670),p(0,238),0x112338,0.88)
    for i in 0..<33 {
        let y=Double(i)*3.6
        for s in [-1.0,1] {
            let v=bz(p(900+850*s,281+y),p(900+420*s,620-y*0.55),
                     p(900+386*s,286+y*1.23),p(900,392))
            stroke(v,0x479ad1,0.075,1.3)
        }
    }
    gauge(true)
    gauge(false)
    put("18:10",380,94,40,pearl)
    put("12°C",1420,94,40,pearl)
    for i in 0...3 {
        let x=803+Double(i)*65
        if i==0 {rect(x-26,42,52,50,9,pearl,1)}
        put(["P","R","N","D"][i],x,67,34,i==0 ? black : dim,1,0.5,false,.semibold)
    }
    put("0",900,224,242,white,1,0.5,false,.light)
    put("km/h",900,367,37,0xb9cfe2,1,0.5,false,.medium,2)
    put("RANGE",444,280,24,dim,1,0.5,false,.medium,5)
    put("348",436,338,56,pearl,1,0.5,false,.regular)
    put("km",516,345,26,dim)
    put("TRIP A",1356,280,24,dim,1,0.5,false,.medium,5)
    put("24.7",1336,338,56,pearl,1,0.5,false,.regular)
    put("km",1420,345,26,dim)
    lines([400,433,1400,433],0x758fab,1.8,0.55)
    let icons=[oil,tyre,battery,belt]
    for i in 0...3 {local(514+168*Double(i),456,1,icons[i])}
    for i in 0...3 {
        let x=648+168*Double(i)
        lines([x,478,x,536],0x708398,2,0.52)
    }
    lines([400,578,1400,578],0x758fab,1.8,0.3)
}

private func keys(_ right:Bool) {
    rect(0,0,460,138,0,black,1)
    if right {
        lines([59,45,35,69,59,93],pearl,9)
        lines([401,45,425,69,401,93],pearl,9)
        put("OK",230,69,48,pearl)
    } else {
        lines([20,68,74,68],pearl,9)
        lines([386,68,440,68],pearl,9)
        lines([413,41,413,95],pearl,9)
        for j in 0...2 {let y=48+21*Double(j);lines([200,y,260,y],pearl,7)}
    }
}


// CloudIcon from web/src/components/Icons.tsx. These are its three circular
// SVG arcs sampled in the original 24-unit box.
private func cloudMark(_ hue:H) {
    var path=[p(7.5,18),p(16.7,18)]
    func curve(_ r:Double,_ end:P) {
        let start=path.last!
        let x=end.x-start.x, y=end.y-start.y
        let k=sqrt(max(0,r*r/(x*x+y*y)-0.25))
        let c=p((end.x+start.x)/2+y*k,(end.y+start.y)/2-x*k)
        let a=atan2(start.y-c.y,start.x-c.x)
        var b=atan2(end.y-c.y,end.x-c.x)
        if b>a { b-=2*Double.pi }
        for i in 1...48 {
            let angle=a+(b-a)*Double(i)/48
            path.append(p(c.x+r*cos(angle),c.y+r*sin(angle)))
        }
    }
    curve(4.3,p(17.3,9.45))
    curve(5.5,p(6.7,8.1))
    curve(3.8,p(7.5,18))
    stroke(path,hue,1,1.8)
}

private func still(_ file:URL) {
    guard let data=try? Data(contentsOf:file),let rep=NSBitmapImageRep(data:data),
          let image=rep.cgImage else {
        preconditionFailure("Missing style plate \(file.path)")
    }
    precondition(image.width*9==image.height*16 && image.width>=1920)
    ctx.draw(image,in:CGRect(x:0,y:0,width:1920,height:1080))
}

private func badge(_ text:String,_ w:Double) {
    rect(1871-w,43,w,51,10,ink,0.87)
    put(text,1871-w/2,68,23,white,1,0.5,false,.medium)
}

private func vignette(_ opacity:Double) {
    let colors=[color(0x02060a,0).cgColor,color(0x02060a,opacity*0.16).cgColor,
                color(0x02060a,opacity).cgColor] as CFArray
    ctx.drawRadialGradient(CGGradient(colorsSpace:nil,colors:colors,locations:[0,0.51,1])!,
        startCenter:flip(p(936,457)),startRadius:60,endCenter:flip(p(936,457)),
        endRadius:1180,options:[.drawsAfterEndLocation])
}

// Pictograms identify the four locd callers and the independent port path.
// Coordinates line up with the five original verdict centres in Streams.
private func clientSymbol(_ i:Int,_ q:P,_ c:H) {
    local(q.x-24,q.y-24,2) {
        switch i {
        case 0:
            lines([4,20,12,3,20,20,12,16.5,4,20],c,1.9)
        case 1: cloudMark(c)
        case 2:
            stroke(arc(12,14,9,162,378),c,1,1.9)
            lines([12,14,17,9],c,2)
            dot(p(12,14),1.8,c,1)
            lines([7,19,17,19],c,1.9)
        case 3:
            lines([4,20,20,20],c,1.9)
            stroke([p(6,17)]+bz(p(7,11),p(7,5),p(17,5),p(17,11))+[p(18,17),p(6,17)],c,1,1.9)
            lines([12,2,12,4],c,1.9)
            lines([3,5,5,7],c,1.9)
            lines([19,7,21,5],c,1.9)
        default:
            rect(3,5,18,10,2,black,0,c,1,1.9)
            for x in [8.0,12,16] {lines([x,9,x,11],c,1.8)}
            for x in [8.0,16] {lines([x,16,x,20],c,1.9)}
        }
    }
}

private func diagram(entering:Bool=false) {
    #if MASTER
    plate(board)
    #else
    still(URL(fileURLWithPath:"out/v73/gate/guardian-2560.png"))
    #endif
    let shade:H=0x080d12
    // Preserve the etched text. Subdue the traces wherever the diagram
    // carries new lines so that the two cannot be mistaken for each other.
    gradient(p(0,65),p(0,244),shade,0.95)
    gradient(p(0,624),p(0,485),shade,0.95)
    gradient(p(408,0),p(668,0),shade,0.82)
    gradient(p(1512,0),p(1252,0),shade,0.82)
    if !entering {badge("QNX 8.0 · Software diagram",346)}
    let gold:H=0xffb547
    let faint:H=0xacbbc9
    func lead(_ path:[P],_ hue:H,_ style:[CGFloat]=[],_ progress:Double=0.6) {
        stroke(path,0x030609,0.62,6)
        stroke(path,hue,0.86,2.8,style)
        if style.isEmpty {
            #if MASTER
            let u=(progress+(seconds-20)*0.42).truncatingRemainder(dividingBy:1)
            #else
            let u=progress
            #endif
            dot(path[Int(Double(path.count-1)*u)],4.6,hue,1)
        }
        let tip=path.last!
        let start=path[path.count-3]
        let dir=atan2(tip.y-start.y,tip.x-start.x)
        stroke([p(tip.x-11*cos(dir-0.48),tip.y-11*sin(dir-0.48)),tip,
                p(tip.x-11*cos(dir+0.48),tip.y-11*sin(dir+0.48))],hue,1,2.8)
    }
    func pair(_ x:Double,_ y:Double,_ name:String,_ detail:String) {
        put(name,x,y,36,white,1,0.5,false,.semibold)
        put(detail,x,y+49,27,faint,1,0.5,true)
    }
    if entering {
        // The same diagram, before names and verdicts settle. Trace the
        // amber request from the centre display to the shared chip plate.
        lead(bz(p(246,600),p(714,600),p(925,743),p(925,503)),gold,[],0.71)
        lead(bz(p(960,0),p(960,80),p(960,180),p(960,243)),gold)
        lead(bz(p(1266,350),p(1420,350),p(1510,297),p(1870,297)),gold)
        return
    }
    pair(960,86,"Simulated GNSS","gnss_sim")
    lead(bz(p(960,171),p(960,190),p(960,217),p(960,243)),gold)
    pair(304,324,"Supervisor","tt_super")
    lead(bz(p(445,350),p(498,350),p(582,350),p(652,350)),faint,[7,10])
    pair(1616,324,"Signed record","HMAC-SHA256")
    lead(bz(p(1266,350),p(1320,350),p(1373,350),p(1450,350)),gold)
    put("locd  ·  location resource manager",960,540,31,white,1,0.5,false,.semibold)
    put("obd_gw",sockets[4].x,520,29,white,1,0.5,true)
    put("/dev/obd",sockets[4].x,561,26,faint,1,0.5,true)
    lines([1581,511,1581,864],0x536374,1.5,0.68)
    let names=["Navigation","Carmaker cloud","Insurer","Simulated SOS","Port device"]
    let ids=[210,220,230,240,271]
    for i in 0..<5 {
        let x=sockets[i].x
        let target=i==4 ? x : 960+Double(2*i-3)*33
        let c=i==1 ? gold : pearl
        let channel=i==3 ? faint : gold
        let start=p(x,661)
        let end=p(target,i==4 ? 597 : 580)
        lead(bz(start,p(x,606),p(target,638),end),channel,i==3 ? [6,9] : [],Double([36,69,48,0,57][i])/100)
        clientSymbol(i,p(x,714),c)
        put(names[i],x,777,31,c,1,0.5,false,.semibold)
        let detail=["Exact","Exact","Speed only","Ready","Blocked by driver"][i]
        put(detail,x,823,27,faint)
        put(String(ids[i]),x,896,30,ice,1,0.5,true)
    }
    lines([74,862,1850,862],0x3b4855,1.6,0.97)
    put("User ID from QNX",74,896,28,ice,1,0,false,.semibold)
}

#if MASTER
// Frame numbers here are on the owner's presentation clock. The outgoing
// X-ray and the incoming verdict keep their original optical clock.
func journey(_ n:Int,_ trip:Trip) {
    let at=Double(n)
    func image(_ prefix:String) -> CGImage {
        bitmap(work.appendingPathComponent(String(format:"%@-%04d.png",prefix,n)))
    }
    func glassEdge() {
        // Reveal the diagram from the passenger side. A soft edge follows
        // the angle of the glass so the insurer text clears before the chip.
        let x=2160-2400*ease(476,486,at)
        let gradient=CGGradient(colorsSpace:CGColorSpaceCreateDeviceRGB(),
            colors:[color(black,0).cgColor,color(black).cgColor] as CFArray,locations:nil)!
        ctx.saveGState()
        ctx.beginTransparencyLayer(auxiliaryInfo:nil)
        plate(image("glass"))
        ctx.setBlendMode(.destinationIn)
        ctx.drawLinearGradient(gradient,start:p(x-135,518),end:p(x+135,562),
                               options:[.drawsBeforeStartLocation,.drawsAfterEndLocation])
        ctx.endTransparencyLayer()
        ctx.restoreGState()
    }
    func interior() {
        if n<486 {
            // The cover refracts the near card 4–9 pixels to the left
            // at quarter scale. Match that displacement before the reveal.
            let extra=22*ease(471,487,at)
            plate(image("cabin"),-extra,-0.10*extra,1920+extra,1080+extra*9/16)
            if n>476 {glassEdge()}
        } else {
            plate(image("glass"))
        }
        vignette(0.52-0.14*ease(380,418,at))
        layer(ease(480,485,at)) {badge("QNX 8.0 · Software diagram",346)}
    }
    if n<372 {
        source(96+n-streetIn,trip)
        layer(ease(364,372,at)) {interior()}
    } else if n<503 {
        interior()
        layer(ease(496,503,at)) {diagram()}
    } else {
        diagram()
        layer(ease(526,536,at)) {guardian()}
    }
}
#else
private func frame(_ name:String,_ index:Int) throws {
    let items=try JSONDecoder().decode([Cue].self,from:Data(contentsOf:art.appendingPathComponent("cues.json")))
    guard let cue=items.first(where:{$0.first<=index && index<$0.end}) else {
        preconditionFailure("Missing opening line")
    }
    try graphic(name) {
        if name=="architecture" {diagram()} else {
            still(art.appendingPathComponent(name+"-1920.png"))
            vignette(name=="cockpit" ? 0.52 : 0.38)
            if name=="through" {badge("QNX 8.0 · Software diagram",346)}
        }
        illustration(1)
        // Match the v7.4 subtitle baseline for the entire spoken cue.
        subtitle(cue,belowLedger:cue.first<771 && cue.end>426)
    }
}

enum CockpitArt {
    static func main() throws {
        let samples=try JSONDecoder().decode([String:Int].self,
            from:Data(contentsOf:art.appendingPathComponent("samples.json")))
        for key in CommandLine.arguments.dropFirst() {
            let start=ProcessInfo.processInfo.systemUptime
            if key=="textures" {
                try graphic("section",1920,1080,2) {diagram(entering:true)}
                try graphic("instruments",1800,620,2,draw:cluster)
                try graphic("left",460,138,1) {keys(false)}
                try graphic("right",460,138,1) {keys(true)}
            } else {
                guard let index=samples[key] else {preconditionFailure(key)}
                try frame(key,index)
            }
            let elapsed=ProcessInfo.processInfo.systemUptime-start
            print("MEASURED \(key) seconds=\(String(format:"%.3f",elapsed))")
        }
    }
}
#endif

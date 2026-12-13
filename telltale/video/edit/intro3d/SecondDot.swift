// Story compositor for the v7.1 checkpoint. Build with Streams.swift and -D V7.
// Use the original camera projections for the roof-to-gate reveal.
import AppKit
import ImageIO

// The voice edit supplies pairs of presentation time and v7.1 optical time.
// The original animatic still runs on its own unmodified clock.
let recorded = ProcessInfo.processInfo.environment["TELLTALE_RECORDED"] != nil
#if MASTER
let work = URL(fileURLWithPath:"out/v7/final")
let width = 3840
#else
let work = URL(fileURLWithPath:recorded ? "out/v74/check" : "out/v71/animatic")
let width = 1920
#endif
let keys:[[Double]] = recorded ? try! JSONDecoder().decode([[Double]].self,
    from:Data(contentsOf:work.appendingPathComponent("clock.json"))) : []
func keyFrame(_ time:Double) -> Int {
    let second = recorded ? keys.first(where:{$0[1]==time})![0] : time
    return Int((25*second).rounded())
}
func opticalTime(_ n:Int) -> Double {
    let seconds=Double(n)/25
    guard recorded else {return seconds}
    let k=keys.firstIndex(where:{$0[0]>seconds})!
    let a=keys[k-1], b=keys[k]
    return a[1]+(seconds-a[0])*(b[1]-a[1])/(b[0]-a[0])
}
let streetIn=keyFrame(13.20), dissolve=keyFrame(17.88), chipIn=keyFrame(18.40)
let surveyFiles = recorded ? work : URL(fileURLWithPath:"out/v7/animatic")
let slate = "Reported: abusers have tracked partners through connected-car apps · The New York Times, Dec 31, 2023"
let firstReturn=keyFrame(27.24), firstLive=keyFrame(30.48), endFrame=keyFrame(33.00)
var seconds=0.0
let carmakerGreen:H = 0x52d98f // --ll-green in the recorded dashboard

#if !VECTOR_MAP
let phoneTitle = "Someone else’s phone · Carmaker app"
let liveFooter = "THU 18:10 · Live", frozenFooter = "Last update · THU 18:10"
#endif

func bitmap(_ url:URL) -> CGImage {
    let source = CGImageSourceCreateWithURL(url as CFURL, nil)!
    return CGImageSourceCreateImageAtIndex(source,0,[kCGImageSourceShouldCacheImmediately:true] as CFDictionary)!
}
#if !VECTOR_MAP
let district = bitmap(surveyFiles.appendingPathComponent("district.png"))
let board = bitmap(base.appendingPathComponent("gate/guardian-3840.png"))
#elseif MASTER
let board = bitmap(work.appendingPathComponent("guardian.png"))
#else
let board = bitmap(URL(fileURLWithPath:"out/v73/gate/guardian-2560.png"))
#endif
let dashboard = bitmap(base.appendingPathComponent("proof-row.png"))

func plate(_ cg:CGImage,_ x:Double=0,_ y:Double=0,_ w:Double=1920,_ h:Double=1080) {
    ctx.draw(cg,in:CGRect(x:x,y:1080-y-h,width:w,height:h))
}
func layer(_ opacity:Double,_ draw:()->Void) {
    guard opacity > 0 else { return }
    ctx.saveGState()
    ctx.setAlpha(opacity)
    ctx.beginTransparencyLayer(auxiliaryInfo:nil)
    draw()
    ctx.endTransparencyLayer()
    ctx.restoreGState()
}

// Constant ground speed through turns, with a short ease at the kerb.
struct Leg {
    let samples:[P]
    let distance:[Double]

    init(_ xy:[[Double]]) {
        samples = xy.map { p($0[0],$0[1]) }
        var d = [0.0]
        for (a,b) in zip(samples,samples.dropFirst()) {
            d.append(d.last! + hypot(b.x-a.x,b.y-a.y))
        }
        distance = d
    }

    func until(_ progress:Double) -> [P] {
        let target = distance.last! * clamp(progress)
        guard let i = distance.firstIndex(where:{$0>target}) else { return samples }
        let f = (target-distance[i-1])/(distance[i]-distance[i-1])
        return Array(samples[..<i])+[mix(samples[i-1],samples[i],f)]
    }
}

// The phone never gets the continuation. Both displays use the same survey.
struct Survey {
    let shared:Leg
    let onward:Leg
    init() throws {
        let data = try Data(contentsOf:surveyFiles.appendingPathComponent("route.json"))
        let legs = try JSONDecoder().decode([[[Double]]].self,from:data)
        precondition(legs[1].last==legs[2].first && legs[2].last==legs[3].first)
        shared = Leg(legs[1])
        onward = Leg(legs[2]+legs[3].dropFirst())
    }
}

struct MapCamera {
    let scale, x, y:Double
    init(_ pool:P, _ clock:Double) {
        // Keep the dolly smooth when the pulse intervals get shorter.
        let pull = 1-(recorded ? ease(-1,5.35,seconds) : ease(-1.4,7.8,clock))
        let match = ease(9.60,12.80,clock)
        let roof = points[96]["gnss"]!
        let targetScale = 1.31
        scale = 1.12+pull*0.92+(targetScale-1.12)*match
        x = -30 + (roof[0]-targetScale*pool.x+30)*match
        y = -105 - 843*pull + (roof[1]-targetScale*pool.y+105)*match
        precondition(x<=0 && y<=0 && 1920*scale+x>=1920 && 1080*scale+y>=1080)
    }
    func project(_ a:P) -> P {p(x+a.x*scale,y+a.y*scale)}
}

#if !VECTOR_MAP
let greyCity:CGImage = {
    let gray=CGContext(data:nil,width:district.width,height:district.height,bitsPerComponent:8,
                       bytesPerRow:0,space:CGColorSpaceCreateDeviceGray(),bitmapInfo:0)!
    gray.draw(district,in:CGRect(x:0,y:0,width:district.width,height:district.height))
    return gray.makeImage()!
}()

#endif
func signal(_ q:P,_ hue:H,_ size:Double,_ pulse:Double) {
    halo(q,125*size,hue,0.56)
    halo(q,48*size,hue,0.94)
    dot(q,27*size,hue,0.69,1.6)
    dot(q,16.5*size,ink,0.9)
    dot(q,15*size,hue,1)
    dot(q,8*size,white,1)
    if pulse>=0 && pulse<1 {
        dot(q,(28+81*pulse)*size,hue,0.88*(1-pulse),2.8)
    }
}

#if !VECTOR_MAP
func place(_ pt:P,_ day:String,_ name:String,_ align:Double,_ dy:Double,_ alpha:Double) {
    guard alpha>0 else {return}
    let x=pt.x+align*43, y=pt.y+dy
    let just = align<0 ? 1.0 : 0.0
    let s = dy>0 ? 1.0 : -1.0
    let lead = [p(pt.x,pt.y+19*s),p(pt.x, y-20*s),p(x-14*align,y-20*s)]
    layer(alpha) {
        halo(p(x+align*69,y),190,ink,0.99)
        halo(p(x+align*69,y),130,ink,0.87)
        stroke(lead,ink,0.71,4.5)
        stroke(lead,warm,0.91,1.75)
        put(day,x,y-22,24,warm,1,just,true,.medium,1)
        put(name,x,y+18,40,white,1,just,false,.semibold)
    }
}

#endif
// One lens model, one sampled path and one clock for both images. The
// handset repeats the left-hand map area at a constant reduction.
struct Trip {
    let camera:MapCamera
    let path:[P]
    let pulse:Double
    var home:P {path.first!}
    var fix:P {path.last!}
    init(_ leg:Leg) {
        let lens=MapCamera(leg.samples.last!,t)
        camera=lens
        path=leg.until(ease(0.64,5.12)).map(lens.project)
        let last=[0.44,5.12,7.88,10.56,12.20,15.84].last(where:{$0<=t}) ?? 0.44
        pulse=(t-last)/1.07
    }

    #if !VECTOR_MAP
    func draw(small:Bool=false,stale:Bool=false,continuing:Bool=false) {
        let c=camera
        plate(stale ? greyCity : district,c.x,c.y,1920*c.scale,1080*c.scale)
        rect(0,0,1920,1080,0,stale ? 0x060606 : ink,stale ? 0.39 : 0.22)
        gradient(p(0,0),p(0,309),ink,0.64)
        gradient(p(0,1060),p(0,787),ink,0.86)
        gradient(p(0,0),p(244,0),ink,0.56)
        let hue=stale || continuing ? soft : warm
        let age=continuing ? 0.32 : stale ? 0.66 : 1.0
        ribbon(path,hue,age,small ? 9 : 6.1)
        dot(home,11,ink,1)
        dot(home,9,hue,age,3.6)
        if stale {
            dot(fix,26,ink,1)
            dot(fix,22,soft,1,5)
            dot(fix,8,white,1)
        } else if !continuing {
            signal(fix,hue,small ? 1.32 : 1+0.41*(1-ease(0,5.12)),pulse)
        }
    }
    #endif
}

#if !VECTOR_MAP
let handsetEdge=1288.0
func handset(_ trip:Trip,_ stale:Bool,_ show:Double) {
    guard show>0 else {return}
    gradient(p(1772,0),p(1170,0),ink,0.88*show)
    layer(show) {
        let cx=1540+108*(1-show), cy=553.0
        let x=cx-248, y=cy-349
        halo(p(cx,cy),498,ink,0.94)
        ctx.saveGState()
        ctx.setShadow(offset:CGSize(width:16,height:-17),blur:38,color:color(0,0.9).cgColor)
        rect(x-4,y-3,504,706,60,0x526274,1,0x97a3ad,1,1.3)
        ctx.restoreGState()
        rect(x-7,y+131,5,48,2,0x758495,1,soft,0.4)
        rect(x-7,y+203,5,78,2,0x758495,1,soft,0.4)
        rect(x+498,y+213,5,103,2,0x758495,1,soft,0.4)
        rect(x-1,y,498,700,58,0x020509,1,0x0a0e11,1,3)
        rect(x+12,y+12,472,674,47,stale ? 0x16181a : 0x0d1826,1,0x304050,0.9)
        rect(cx-34,y+24,68,6,3,0x04070b,1,0x233340,0.8)
        put(phoneTitle,cx,y+86,25,stale ? soft : white,1,0.5,false,.semibold)
        let k=472.0/1250, h=1080*k
        ctx.saveGState()
        ctx.translateBy(x:x+12,y:1080-cy-h/2)
        ctx.scaleBy(x:k,y:k)
        ctx.clip(to:CGRect(x:0,y:0,width:1250,height:1080))
        trip.draw(small:true,stale:stale)
        ctx.restoreGState()
        for dy in [-h/2,h/2] {
            stroke([p(x+12,cy+dy),p(x+484,cy+dy)],white,0.19,1)
        }
        put(stale ? frozenFooter : liveFooter,cx,y+609,stale ? 30 : 32,
            stale ? soft : warm,1,0.5,false,.semibold)
        if recorded && stale {
            let focus=ease(32.96,33.26,seconds)
            put("Pool",cx,y+654,26,white,focus,0.5,false,.semibold)
        }
    }
}

func mapView(_ route:Survey,_ returning:Bool) {
    let trip=Trip(route.shared)
    trip.draw(continuing:returning)
    if returning {
        let line=route.onward.until(ease(27.72,30.44)).map(trip.camera.project)
        let q=line.last!
        dot(trip.fix,10,ink,1)
        dot(trip.fix,9,ice,1,3)
        layer(recorded ? ease(36.04,36.28,seconds) : 1) {
            ribbon(line,ice,1,6.7)
            signal(q,ice,0.97,-1)
            halo(p(trip.fix.x-150,trip.fix.y-32),181,ink,0.96)
            put("Navigation",trip.fix.x-54,trip.fix.y-33,36,ice,1,1,false,.semibold)
        }
    } else {
        let intro=ease(0.48,0.86)*(1-ease(4.68,5.00))
        put("Simulation · a car’s trips",67,139,29,white,intro,0,false,.medium)
        place(trip.home,"MON 07:42","Home",1,94,1-0.25*ease(5,7))
        place(trip.camera.project(route.shared.samples.last!),"THU 18:10","Pool",
              1,92,ease(4.68,5.12))
    }
    handset(trip,returning,ease(9.60,10.48))
    if !returning {
        let a=ease(9.00,9.28)
        gradient(p(0,126),p(0,235),ink,0.74*a)
        put(slate,960,142,29,white,a)
    }
}

#endif
func source(_ f:Int,_ trip:Trip) {
    #if MASTER
    let path=work.appendingPathComponent(String(format:"road-%04d.png",f))
    #else
    let path=base.appendingPathComponent(String(format:"plates/road-%04d.png",f))
    #endif
    plate(bitmap(path))
    gradient(p(0,24),p(0,270),ink,0.71)
    gradient(p(0,1080),p(0,827),ink,0.77)
    let at=points[f]
    let roof=p(at["gnss"]![0],at["gnss"]![1])
    let cpu=p(at["computer"]![0],at["computer"]![1])
    let app=p(handsetEdge,502)
    signal(roof,warm,1-0.44*ease(13.55,14.94),(t-13.2)/1.16)
    let leg=bz(roof,p(roof.x+119,roof.y),p(cpu.x-96,cpu.y-31),cpu)
    ribbon(leg,warm,1,3.7,ease(13.86,14.79),false,2,t*0.5)
    spark(cpu,6,warm,ease(14.52,14.79))
    let cable=bz(cpu,p(cpu.x+54,cpu.y-146),p(app.x-108,app.y-26),app,200)
    handset(trip,false,ease(14.92,15.68))
    ribbon(cable,warm,1,3.8,ease(14.79,15.84),false,2,t*0.34)
    if recorded && seconds>=15.48 && seconds<16.84 {
        let point = cable[Int(199*ease(15.48,16.84,seconds))]
        spark(point,6,warm,1-ease(16.62,16.84,seconds))
    }
    spark(app,5,warm,ease(15.56,15.84))
}

// Keep the v6 board and port positions. Lead the eye from the die to one
// request and then across the results. No unused wires or subsidiary text.
let releases=[21.44,22.04,22.64,23.24,23.84]
let switchTime=25.48
let modeTime=recorded ? 25.28 : switchTime

func receipts() {
    let labels=["Cloud · exact","Insurer · speed","Mode · Unfollow","Refused · cloud"]
    let starts=[releases[1],releases[2],recorded ? modeTime : 25.20,switchTime]
    let y=950.0
    put("Signed receipts",221,y,28,signed,0.84*ease(21.84,22.04),0)
    for (i,start) in starts.enumerated() where t>=start {
        let x=617+Double(i)*306
        let alpha=(0.72+0.28*(1-ease(start+0.41,start+0.87)))*(0.38+0.62*ease(start,start+0.18))
        if i>0 {stroke([p(x-164,y),p(x-142,y)],signed,alpha*0.7,2)}
        rect(x-142,y-29,284,58,10,0x102922,alpha*0.89,signed,0.54*alpha,1.4)
        put(labels[i],x,y,25,signed,alpha,0.5,true)
    }
}

func recipient(_ i:Int) {
    let at=releases[i]
    guard t>=at else {return}
    let nav=i==0, cloud=i==1, sos=i==3, blocked=i==4
    let closed=cloud && t>=switchTime
    let hue:H=cloud ? (closed ? carmakerGreen : warm) : blocked ? deny : sos ? soft : ice
    let light=(0.38+0.62*ease(at,at+0.2))*(1-(cloud ? 0.31 : 0.42)*ease(at+0.46,at+0.80))
    let a=cloud ? max(light,ease(24.20,24.54)) : light
    let q=sockets[i], end=p(q.x,646)
    let start=p(960+Double(i==4 ? 4 : i*2-3)*13,494)
    let wire=bz(start,p(start.x,576),p(end.x,516),end,160)
    let stop=wire[8]
    let op=ease(at-0.06,at+0.16)
    if closed || blocked {
        stroke(wire,soft,0.42*a,2,[6,9])
        halo(stop,59,deny,0.74*a)
        stroke([p(stop.x-15,stop.y),p(stop.x+15,stop.y)],deny,a,5)
        if cloud {
            for tick in [25.56,26.36] {
                let u=(t-tick)/0.74
                guard u>=0 && u<1 else {continue}
                let v=u<0.60 ? 1-ease(0,0.60,u) : ease(0.60,1,u)*0.65
                let k=8+Int(152*v)
                let pulse=ease(0,0.1,u)*(1-ease(0.72,1,u))
                stroke(Array(wire[k...min(k+15,160)]),deny,pulse,4)
                spark(wire[k],5,deny,pulse)
                halo(stop,100,deny,0.83*sin(.pi*ease(0.44,0.78,u)))
            }
        }
    } else if sos {
        stroke(wire,soft,0.85*a,2,[6,9])
    } else {
        let flowing=cloud ? 1-ease(25.22,modeTime) : 1.0
        ribbon(wire,hue,op*a*flowing,i==2 ? 3.1 : 4.3,ease(at-0.12,at+0.18),i==2,2,t*0.46)
        spark(end,3.8,hue,flowing*a)
    }

    let w:Double=nav ? 282 : blocked ? 236 : 280
    let x=q.x-w/2
    let name=sos ? "SOS · simulated" : recipients[i]
    let result=["Exact","Exact","Speed only","Ready","Blocked"][i]
    rect(x,646,w,179,14,0x08101b,0.94*op,hue,a*0.72,1.8)
    put(name,q.x,698,28,white,a,0.5,false,.semibold)
    if closed {
        put("Cut off · retries refused",q.x,765,22,carmakerGreen,1,0.5,false,.bold)
    } else if cloud && t>=modeTime {
        // The mode change precedes the refusal. Leave no stale Exact verdict.
        stroke([p(q.x-82,762),p(q.x+82,762)],soft,0.35,2,[4,8])
    } else {
        put(result,q.x,761,35,hue,a,0.5,false,.bold)
    }
    stroke([p(x+20,799),p(x+w-20,799)],hue,a,3.1,
           sos || closed || blocked ? [7,8] : i==2 ? [1,7] : [])
}

func guardian() {
    plate(board)
    let shade:H=recorded ? 0x0a0a0a : ink
    gradient(p(0,950),p(0,458),shade,0.86)
    gradient(p(0,38),p(0,277),shade,0.67)
    let face=ease(18.40,19.05)*(1-0.34*ease(20.08,20.44))
    #if !VECTOR_MAP
    halo(inlet,139,warm,0.40*face)
    halo(outlet,132,ice,0.33*face)
    #endif
    ribbon(bz(p(960,64),p(960,132),p(960,189),inlet),warm,face,3,ease(18.40,19.08),false,2,t*0.56)
    #if !VECTOR_MAP
    put("QNX 8.0",960,311,28,soft,face,0.5,false,.medium,2)
    put("TELLTALE GUARDIAN",960,366,37,white,face,0.5,false,.semibold,1)
    put("/dev/location",960,417,28,ice,face,0.5,true)
    #endif
    let id=ease(20.04,20.36)*(1-0.46*ease(21.92,22.36))
    halo(p(413,328),291,ink,0.84*id)
    put("Who’s asking?",407,299,27,white,id)
    rect(200,332,414,68,12,ink,0.94*id,warm,id*0.57,1.6)
    put("uid 220 · carmaker cloud",407,366,25,warm,id,0.5,true)
    stroke([p(614,366),p(674,366)],warm,0.82*id,2)
    spark(p(674,366),3.4,warm,id)
    for i in 0..<5 {recipient(i)}
    receipts()
    let driver=ease(24.30,24.64)
    let flip=ease(25.12,modeTime)
    halo(p(1500,320),276,ink,0.88*driver)
    put("Driver mode",1500,299,28,white,driver)
    rect(1320,330,360,72,18,ink,0.93*driver,soft,0.58*driver,1.5)
    rect(1326+174*flip,336,174,60,13,t<modeTime ? warm : white,driver)
    put("Sharing",1413,366,28,flip<0.48 ? ink : soft,driver,0.5,false,.semibold)
    put("Unfollow",1587,366,28,flip>0.52 ? ink : white,driver,0.5,false,.semibold)
}

func handoff() {
    rect(0,0,1920,1080,0,0x080d12,1)
    put("Telltale · running live on QNX 8.0 · simulated sensor inputs",960,131,33,white)
    // The enlarged capture eases back to the original body registration.
    let move=ease(31.98,32.96)
    let size=1+0.15*(1-move)
    let centre=604-196*move
    func surroundBox(_ w:Double,_ h:Double,_ r:Double,_ c:H,_ edge:H) {
        rect(960-w*size/2,centre-h*size/2,w*size,h*size,r*size,c,1-move,edge,0.74*(1-move),2)
    }
    surroundBox(1356,512,44,0x111d2b,0x688198)
    surroundBox(1318,476,26,0x060b0e,0x020508)
    plate(dashboard,960-638*size,centre-220*size,1276*size,440*size)
}

func picture(_ n:Int,_ survey:Survey,_ items:[Cue]) {
    seconds=Double(n)/25
    t=opticalTime(n)
    switch n {
    case 0..<streetIn, firstReturn..<firstLive:
        mapView(survey,n>=firstReturn)
    #if MASTER
    case streetIn..<365:
        source(96+n-streetIn,Trip(survey.shared))
    case 365..<536:
        journey(n,Trip(survey.shared))
    case 536..<firstReturn:
        guardian()
    #else
    case streetIn..<chipIn:
        source(96+n-streetIn,Trip(survey.shared))
        if n>=dissolve {layer(ease(17.88,18.40)) { guardian() }}
    case chipIn..<firstReturn:
        guardian()
    #endif
    case firstLive..<endFrame:
        handoff()
    default:
        preconditionFailure("Out of range")
    }
    if let cue=items.first(where:{$0.first<=n && n<$0.end}) {
        if recorded && cue.beat>0 {
            let file=String(format:"cap-%02d.png",cue.id)
            plate(bitmap(work.appendingPathComponent(file)))
        } else {
            subtitle(cue,belowLedger:cue.first<firstReturn && cue.end>dissolve)
        }
    }
    illustration(1-clamp((Double(n-firstLive)+0.5)/12.5))
}

enum Animatic {
    static func main() throws {
        let survey=try Survey()
        let json=try Data(contentsOf:work.appendingPathComponent("cues.json"))
        let items=try JSONDecoder().decode([Cue].self,from:json)
        let args=CommandLine.arguments.dropFirst()
        let env=ProcessInfo.processInfo.environment
        let first=Int(env["TELLTALE_FIRST"] ?? "") ?? 0
        let stop=Int(env["TELLTALE_STOP"] ?? "") ?? endFrame
        let frames=args.isEmpty ? Array(first..<stop) : args.map {Int($0)!}
        let height=width*9/16
        for n in frames {
            try autoreleasepool {
                let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:width,pixelsHigh:height,
                    bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,
                    colorSpaceName:.deviceRGB,bytesPerRow:width*4,bitsPerPixel:32)!
                NSGraphicsContext.saveGraphicsState()
                NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)!
                ctx=NSGraphicsContext.current!.cgContext
                ctx.interpolationQuality = .high
                ctx.scaleBy(x:Double(width)/1920,y:Double(width)/1920)
                picture(n,survey,items)
                NSGraphicsContext.restoreGraphicsState()
                if args.isEmpty {
                    let rgba=Data(bytesNoCopy:rep.bitmapData!,count:width*height*4,deallocator:.none)
                    try FileHandle.standardOutput.write(contentsOf:rgba)
                    withExtendedLifetime(rep) {}
                } else {
                    let path=work.appendingPathComponent(String(format:"test-%03d.png",n))
                    try rep.representation(using:.png,properties:[:])!.write(to:path)
                }
            }
        }
    }
}

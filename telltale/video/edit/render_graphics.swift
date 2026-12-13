#!/usr/bin/env swift
// Renders crisp PNG overlays (20 px dark monospace console panels, positioned
// lower-third/top/left captions, Take-2 reset banner, and the dark MIT end card)
// using macOS CoreGraphics/AppKit and system fonts only. Zero third-party assets.

import AppKit
import Foundation

func die(_ msg: String) -> Never {
    FileHandle.standardError.write(Data((msg + "\n").utf8))
    exit(1)
}

func monoFont(_ size: CGFloat, weight: NSFont.Weight = .regular) -> NSFont {
    if let f = NSFont(name: "Menlo-Regular", size: size) {
        if weight == .bold, let fb = NSFont(name: "Menlo-Bold", size: size) { return fb }
        return f
    }
    return NSFont.monospacedSystemFont(ofSize: size, weight: weight)
}

func sansFont(_ size: CGFloat, weight: NSFont.Weight = .regular) -> NSFont {
    return NSFont.systemFont(ofSize: size, weight: weight)
}

func color(_ hex: UInt32, alpha: CGFloat = 1.0) -> NSColor {
    let r = CGFloat((hex >> 16) & 0xFF) / 255.0
    let g = CGFloat((hex >> 8) & 0xFF) / 255.0
    let b = CGFloat(hex & 0xFF) / 255.0
    return NSColor(srgbRed: r, green: g, blue: b, alpha: alpha)
}

func makeCanvas(width: Int, height: Int, draw: (CGContext) -> Void) -> NSBitmapImageRep {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: width,
        pixelsHigh: height,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ), let nsCtx = NSGraphicsContext(bitmapImageRep: rep) else {
        die("Failed to create RGBA bitmap context")
    }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = nsCtx
    draw(nsCtx.cgContext)
    NSGraphicsContext.restoreGraphicsState()
    return rep
}

func saveRepPNG(_ rep: NSBitmapImageRep, to path: String) {
    guard let png = rep.representation(using: .png, properties: [:]) else {
        die("Failed to encode PNG: \(path)")
    }
    do {
        try png.write(to: URL(fileURLWithPath: path))
    } catch {
        die("Failed to write \(path): \(error)")
    }
}

func wrapLine(_ line: String, maxCols: Int) -> [String] {
    if line.count <= maxCols { return [line] }
    var out: [String] = []
    var rem = line
    while rem.count > maxCols {
        let cutIdx = rem.index(rem.startIndex, offsetBy: maxCols)
        if let sp = rem[..<cutIdx].lastIndex(of: " "), sp > rem.startIndex {
            out.append(String(rem[..<sp]))
            rem = String(rem[rem.index(after: sp)...])
        } else {
            out.append(String(rem[..<cutIdx]))
            rem = String(rem[cutIdx...])
        }
    }
    if !rem.isEmpty { out.append(rem) }
    return out
}

func renderConsole(textPath: String, title: String, outPath: String) {
    let width: CGFloat = 640
    let height: CGFloat = 1080
    let rawText = (try? String(contentsOfFile: textPath, encoding: .utf8)) ?? "(no console output)"

    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        // Dark console background
        color(0x090B0D).setFill()
        ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))

        // Left divider line separating dashboard (1280) and console (640)
        color(0x2A3440).setFill()
        ctx.fill(CGRect(x: 0, y: 0, width: 2, height: height))

        // Top header bar
        let headerH: CGFloat = 58
        color(0x11161C).setFill()
        ctx.fill(CGRect(x: 2, y: height - headerH, width: width - 2, height: headerH))
        color(0x2A3440).setFill()
        ctx.fill(CGRect(x: 2, y: height - headerH, width: width - 2, height: 1))

        let headerAttrs: [NSAttributedString.Key: Any] = [
            .font: monoFont(16, weight: .bold),
            .foregroundColor: color(0x8FA3B8)
        ]
        NSAttributedString(string: title, attributes: headerAttrs).draw(at: NSPoint(x: 22, y: height - headerH + 18))

        // 20 px monospace console text (<= 48 columns)
        let fontSize: CGFloat = 20.0
        let lineH: CGFloat = 28.0
        let maxCols = 47
        var displayLines: [(text: String, style: String)] = []
        for rawLine in rawText.components(separatedBy: .newlines) {
            let expanded = rawLine.replacingOccurrences(of: "\t", with: "    ")
            var st = "normal"
            if expanded.hasPrefix("# ") || expanded.hasPrefix("$ ") || expanded.hasPrefix("root@") {
                st = "cmd"
            } else if expanded.contains("Refused") || expanded.contains("EACCES") || expanded.contains("exit=3") {
                st = "err"
            } else if expanded.contains("committed") || expanded.contains("confirmed by") || expanded.contains("exit=0") {
                st = "ok"
            } else if expanded.contains("slog") || expanded.contains("[Telltale]") {
                st = "slog"
            }
            for w in wrapLine(expanded, maxCols: maxCols) {
                displayLines.append((w, st))
            }
        }

        let topY = height - headerH - 22
        let bottomMargin: CGFloat = 32
        let maxVisible = Int((topY - bottomMargin) / lineH)
        let visible = displayLines.count > maxVisible ? Array(displayLines.suffix(maxVisible)) : displayLines

        let regularFont = monoFont(fontSize, weight: .regular)
        let boldFont = monoFont(fontSize, weight: .bold)

        for (i, item) in visible.enumerated() {
            let y = topY - CGFloat(i + 1) * lineH
            var fg = color(0xDCE4EC)
            var f = regularFont
            switch item.style {
            case "cmd":
                fg = color(0x5CC8FF)
                f = boldFont
            case "err":
                fg = color(0xFF6F61)
                f = boldFont
            case "ok":
                fg = color(0x52D98F)
                f = boldFont
            case "slog":
                fg = color(0xF5C26B)
            default:
                break
            }
            let attrs: [NSAttributedString.Key: Any] = [.font: f, .foregroundColor: fg]
            NSAttributedString(string: item.text, attributes: attrs).draw(at: NSPoint(x: 22, y: y))
        }
    }
    saveRepPNG(rep, to: outPath)
}

func renderCaption(pos: String, lines: [String], outPath: String) {
    let width: CGFloat = 1920
    let height: CGFloat = 1080
    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        ctx.clear(CGRect(x: 0, y: 0, width: width, height: height))

        let fontSize: CGFloat = (pos == "top") ? 31 : 34
        let font = sansFont(fontSize, weight: .semibold)
        let attrs: [NSAttributedString.Key: Any] = [
            .font: font,
            .foregroundColor: color(0xF5F7FA)
        ]

        let clipped = Array(lines.prefix(2))
        let sizes = clipped.map { NSAttributedString(string: $0, attributes: attrs).size() }
        let maxW = sizes.map { $0.width }.max() ?? 0
        let lineH: CGFloat = (pos == "top") ? 40 : 45
        let padX: CGFloat = 28
        let padY: CGFloat = (pos == "top") ? 10 : 14

        // Split beats center on the 1280 px left pane; bottom-right clears bottom-left timings; full beats center on 1920 px
        let paneW: CGFloat = (pos == "left") ? 1280 : (pos == "bottom-right" ? 1160 : width)
        let boxW = min(paneW - 40, maxW + padX * 2)
        let boxH = CGFloat(clipped.count) * lineH + padY * 2
        let boxX: CGFloat = (pos == "bottom-right") ? (width - boxW - 40) : ((paneW - boxW) / 2.0)
        // CoreGraphics origin is bottom-left:
        // 'top' puts box at y = 1080 - 14 - boxH (14 px from top edge)
        // 'bottom' / 'left' / 'bottom-right' puts box 38 px above bottom edge
        let boxY: CGFloat = (pos == "top") ? (height - 14 - boxH) : 38

        let rect = CGRect(x: boxX, y: boxY, width: boxW, height: boxH)
        let path = NSBezierPath(roundedRect: rect, xRadius: 12, yRadius: 12)
        color(0x0B0E11, alpha: 0.90).setFill()
        path.fill()
        color(0x2F3B48, alpha: 0.95).setStroke()
        path.lineWidth = 1.5
        path.stroke()

        for (idx, line) in clipped.enumerated() {
            let attrStr = NSAttributedString(string: line, attributes: attrs)
            let sz = attrStr.size()
            let x = boxX + (boxW - sz.width) / 2.0
            let y = boxY + boxH - padY - CGFloat(idx + 1) * lineH + 4
            attrStr.draw(at: NSPoint(x: x, y: y))
        }
    }
    saveRepPNG(rep, to: outPath)
}

func renderBanner(text: String, outPath: String) {
    let width: CGFloat = 1920
    let height: CGFloat = 1080
    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        ctx.clear(CGRect(x: 0, y: 0, width: width, height: height))

        let attrs: [NSAttributedString.Key: Any] = [
            .font: monoFont(20, weight: .bold),
            .foregroundColor: color(0xF5C26B)
        ]
        let attrStr = NSAttributedString(string: text, attributes: attrs)
        let sz = attrStr.size()
        let padX: CGFloat = 18
        let padY: CGFloat = 9
        let boxW = sz.width + padX * 2
        let boxH = sz.height + padY * 2
        // Lower-left chip (y ≈ 960 from top -> CoreGraphics boxY = 1080 - 960 - boxH = 76)
        let boxX: CGFloat = 32
        let boxY: CGFloat = 86

        let rect = CGRect(x: boxX, y: boxY, width: boxW, height: boxH)
        let path = NSBezierPath(roundedRect: rect, xRadius: 10, yRadius: 10)
        color(0x0B0E11, alpha: 0.88).setFill()
        path.fill()
        color(0xF5A623, alpha: 0.9).setStroke()
        path.lineWidth = 1.5
        path.stroke()

        attrStr.draw(at: NSPoint(x: boxX + padX, y: boxY + padY))
    }
    saveRepPNG(rep, to: outPath)
}

func renderColdOpenOverlay(mode: String, outPath: String) {
    let width: CGFloat = 1920
    let height: CGFloat = 1080
    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        ctx.clear(CGRect(x: 0, y: 0, width: width, height: height))

        if mode == "label" {
            // Persistent top-left illustration disclosure (0-9.5 s)
            let attrs: [NSAttributedString.Key: Any] = [
                .font: monoFont(20, weight: .bold),
                .foregroundColor: color(0x8FA3B8)
            ]
            let s = NSAttributedString(string: "ILLUSTRATION · not a real incident or place", attributes: attrs)
            let sz = s.size()
            let rect = CGRect(x: 36, y: height - 36 - sz.height - 16, width: sz.width + 28, height: sz.height + 16)
            let path = NSBezierPath(roundedRect: rect, xRadius: 8, yRadius: 8)
            color(0x0B0E11, alpha: 0.82).setFill()
            path.fill()
            color(0x232B34).setStroke()
            path.lineWidth = 1.0
            path.stroke()
            s.draw(at: NSPoint(x: rect.minX + 14, y: rect.minY + 8))
        } else if mode == "source" {
            // Plain-text source tag (0.5 s to end of Beat 0, no masthead)
            let srcTxt = NSAttributedString(
                string: "Reported: The New York Times, Dec 31, 2023",
                attributes: [.font: sansFont(22, weight: .medium), .foregroundColor: color(0xB8C7D9)]
            )
            srcTxt.draw(at: NSPoint(x: 40, y: 162))
        } else if mode == "shotb" {
            // Shot B (3.5-6.5 s): App server box on right edge
            let srvRect = CGRect(x: 1620, y: height - 290, width: 220, height: 84)
            let srvPath = NSBezierPath(roundedRect: srvRect, xRadius: 12, yRadius: 12)
            color(0x11161C, alpha: 0.94).setFill()
            srvPath.fill()
            color(0xF5A623).setStroke()
            srvPath.lineWidth = 2.0
            srvPath.stroke()
            let srvTxt = NSAttributedString(
                string: "App server",
                attributes: [.font: sansFont(26, weight: .semibold), .foregroundColor: color(0xF5C26B)]
            )
            let ss = srvTxt.size()
            srvTxt.draw(at: NSPoint(x: srvRect.midX - ss.width / 2, y: srvRect.midY - ss.height / 2))
        } else if mode == "shotc" {
            // Shot C (6.5-10.5 s): Two recipient boxes ("Carmaker app", "Insurer") + amber branch to title
            // (The former '?' node becomes the title so it does not read as a third recipient.)
            ctx.setLineWidth(2.0)
            let targets: [(String, CGFloat)] = [
                ("Carmaker app", height - 220),
                ("Insurer",      height - 340)
            ]
            for (label, cy) in targets {
                ctx.beginPath()
                ctx.setStrokeColor(color(0x4B5B6B).cgColor)
                ctx.move(to: CGPoint(x: 780, y: height - 220))
                ctx.addLine(to: CGPoint(x: 1180, y: height - 220))
                ctx.addLine(to: CGPoint(x: 1180, y: cy))
                ctx.addLine(to: CGPoint(x: 1300, y: cy))
                ctx.strokePath()

                let bw: CGFloat = 250
                let bh: CGFloat = 68
                let bRect = CGRect(x: 1300, y: cy - bh / 2, width: bw, height: bh)
                let bPath = NSBezierPath(roundedRect: bRect, xRadius: 12, yRadius: 12)
                color(0x11161C, alpha: 0.96).setFill()
                bPath.fill()
                color(0x3D4C5C).setStroke()
                bPath.lineWidth = 1.5
                bPath.stroke()

                let txt = NSAttributedString(
                    string: label,
                    attributes: [
                        .font: sansFont(26, weight: .bold),
                        .foregroundColor: color(0xDCE4EC)
                    ]
                )
                let ts = txt.size()
                txt.draw(at: NSPoint(x: bRect.midX - ts.width / 2, y: bRect.midY - ts.height / 2))
            }

            // Amber elbow branch from the car dot down to the title question (replaces '?' node)
            ctx.beginPath()
            ctx.setStrokeColor(color(0xF5A623).cgColor)
            ctx.setLineWidth(2.5)
            ctx.move(to: CGPoint(x: 780, y: height - 220))
            ctx.addLine(to: CGPoint(x: 960, y: height - 220))
            ctx.addLine(to: CGPoint(x: 960, y: 410))
            ctx.strokePath()

            // Title: 64 px white ("Who gets your location?")
            let title = NSAttributedString(
                string: "Who gets your location?",
                attributes: [.font: sansFont(64, weight: .bold), .foregroundColor: color(0xF5F7FA)]
            )
            let tsz = title.size()
            title.draw(at: NSPoint(x: (width - tsz.width) / 2.0, y: 315))
        }
    }
    saveRepPNG(rep, to: outPath)
}

func renderEndCard(repoURL: String, outPath: String) {
    let width: CGFloat = 1920
    let height: CGFloat = 1080
    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        color(0x0B0E11).setFill()
        ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))

        // Subtle horizontal accent rule
        color(0x232B34).setFill()
        ctx.fill(CGRect(x: 560, y: height - 488, width: 800, height: 2))

        let titleAttrs: [NSAttributedString.Key: Any] = [
            .font: sansFont(76, weight: .bold),
            .foregroundColor: color(0xF5F7FA)
        ]
        let subAttrs: [NSAttributedString.Key: Any] = [
            .font: sansFont(34, weight: .semibold),
            .foregroundColor: color(0x52D98F)
        ]
        let proofAttrs: [NSAttributedString.Key: Any] = [
            .font: sansFont(28, weight: .regular),
            .foregroundColor: color(0xDCE4EC)
        ]
        let honestAttrs: [NSAttributedString.Key: Any] = [
            .font: sansFont(24, weight: .regular),
            .foregroundColor: color(0x8FA3B8)
        ]
        let urlAttrs: [NSAttributedString.Key: Any] = [
            .font: monoFont(40, weight: .bold),
            .foregroundColor: color(0x5CC8FF)
        ]

        func drawCentered(_ s: String, attrs: [NSAttributedString.Key: Any], y: CGFloat) {
            let a = NSAttributedString(string: s, attributes: attrs)
            let sz = a.size()
            precondition(sz.width < width - 120)
            a.draw(at: NSPoint(x: (width - sz.width) / 2.0, y: height - y - sz.height / 2))
        }

        drawCentered("Telltale", attrs: titleAttrs, y: 337)
        drawCentered("Built on QNX 8.0 · Open source · MIT License", attrs: subAttrs, y: 429)
        drawCentered("Separate QNX processes · /dev/location gated by uid · HMAC-SHA256 signed log · AI summaries checked on QNX", attrs: proofAttrs, y: 549)
        drawCentered("Sensor inputs simulated · QEMU timings emulated", attrs: honestAttrs, y: 604)
        drawCentered(repoURL, attrs: urlAttrs, y: 704)
    }
    saveRepPNG(rep, to: outPath)
}

func renderBadge(xTop: CGFloat, yTop: CGFloat, accentHex: UInt32, text: String, outPath: String, fontSize: CGFloat = 22) {
    let width: CGFloat = 1920
    let height: CGFloat = 1080
    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        ctx.clear(CGRect(x: 0, y: 0, width: width, height: height))

        let attrs: [NSAttributedString.Key: Any] = [
            .font: sansFont(fontSize, weight: .semibold),
            .foregroundColor: color(0xF5F7FA)
        ]
        let s = NSAttributedString(string: text, attributes: attrs)
        let sz = s.size()
        let padX: CGFloat = fontSize <= 18 ? 14 : 18
        let padY: CGFloat = fontSize <= 18 ? 6 : 9
        let boxW = sz.width + padX * 2
        let boxH = sz.height + padY * 2
        let boxY = height - yTop - boxH

        let rect = CGRect(x: xTop, y: boxY, width: boxW, height: boxH)
        let path = NSBezierPath(roundedRect: rect, xRadius: 9, yRadius: 9)
        color(0x0B0E11, alpha: 0.92).setFill()
        path.fill()
        color(accentHex, alpha: 0.95).setStroke()
        path.lineWidth = 2.0
        path.stroke()
        s.draw(at: NSPoint(x: rect.minX + padX, y: rect.minY + padY))
    }
    saveRepPNG(rep, to: outPath)
}

func renderTamperSideBySide(leftText: String, rightText: String, outPath: String) {
    let width: CGFloat = 1920
    let height: CGFloat = 1080
    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        ctx.clear(CGRect(x: 0, y: 0, width: width, height: height))

        let leftAttrs: [NSAttributedString.Key: Any] = [
            .font: sansFont(26, weight: .bold),
            .foregroundColor: color(0xFF8A8A)
        ]
        let rightAttrs: [NSAttributedString.Key: Any] = [
            .font: sansFont(26, weight: .bold),
            .foregroundColor: color(0x52D98F)
        ]
        let ls = NSAttributedString(string: leftText, attributes: leftAttrs)
        let rs = NSAttributedString(string: rightText, attributes: rightAttrs)
        let lsz = ls.size()
        let rsz = rs.size()
        let padX: CGFloat = 24
        let padY: CGFloat = 14
        let gap: CGFloat = 24
        let lw = lsz.width + padX * 2
        let rw = rsz.width + padX * 2
        let boxH = max(lsz.height, rsz.height) + padY * 2
        let totalW = lw + gap + rw
        // Center in the empty dark band on the left/centre (y=452..512 from top)
        let startX = max(36.0, (1240.0 - totalW) / 2.0)
        let boxY = height - 452 - boxH

        let lRect = CGRect(x: startX, y: boxY, width: lw, height: boxH)
        let lPath = NSBezierPath(roundedRect: lRect, xRadius: 12, yRadius: 12)
        color(0x1B0F12, alpha: 0.94).setFill()
        lPath.fill()
        color(0xFF6B6B, alpha: 0.95).setStroke()
        lPath.lineWidth = 2.0
        lPath.stroke()
        ls.draw(at: NSPoint(x: lRect.minX + padX, y: lRect.minY + padY))

        let rRect = CGRect(x: startX + lw + gap, y: boxY, width: rw, height: boxH)
        let rPath = NSBezierPath(roundedRect: rRect, xRadius: 12, yRadius: 12)
        color(0x0D1B14, alpha: 0.94).setFill()
        rPath.fill()
        color(0x52D98F, alpha: 0.95).setStroke()
        rPath.lineWidth = 2.0
        rPath.stroke()
        rs.draw(at: NSPoint(x: rRect.minX + padX, y: rRect.minY + padY))
    }
    saveRepPNG(rep, to: outPath)
}

// Full-resolution typography stays outside the 3D colour transform.
func renderIntro(_ shot: String, _ line: String, _ output: String) {
    let rep = makeCanvas(width: 1920, height: 1080) { ctx in
        func scrim(_ start: CGFloat, _ end: CGFloat) {
            let grad = NSGradient(starting: color(0x050D18, alpha: 0.99),
                                  ending: color(0x050D18, alpha: 0))!
            grad.draw(from: NSPoint(x: 0, y: start), to: NSPoint(x: 0, y: end), options: [])
        }
        func type(_ s: String, _ x: CGFloat, _ top: CGFloat, _ f: NSFont,
                  _ hue: UInt32 = 0xF5F7FA, _ anchor: CGFloat = 0.5) {
            let a = NSAttributedString(string: s, attributes: [.font: f, .foregroundColor: color(hue)])
            let origin = x - anchor * a.size().width
            precondition(origin >= 32 && origin + a.size().width <= 1888)
            a.draw(at: NSPoint(x: origin, y: 1080 - top - a.size().height / 2))
        }
        scrim(1080, 886)
        scrim(0, 266)
        type("ILLUSTRATION · not a real incident or place", 64, 66, monoFont(23, weight: .bold), 0xFFFFFF, 0)
        if ["street", "link", "follow"].contains(shot) {
            type("Reported: The New York Times, Dec 31, 2023", 1856, 66, sansFont(26, weight: .medium), 0xFFFFFF, 1)
        }
        if shot == "link" || shot == "follow" {
            type("Carmaker app", 1466, 246, sansFont(36, weight: .bold))
        }
        if shot == "lamp" {
            type("Who gets your location?", 960, 620, sansFont(76, weight: .bold))
        }
        if shot == "screen" {
            type("Prototype  ·  simulated inputs", 1856, 66, sansFont(26, weight: .medium), 0xFFFFFF, 1)
        }
        if shot == "street" {
            type(line, 960, 945, sansFont(82, weight: .bold))
        } else {
            type(line, 960, 974, sansFont(46, weight: .semibold))
        }
    }
    saveRepPNG(rep, to: output)
}

// Index the v5 and v6 sheets using frame numbers from the same selection as the TSV.
func renderContact(_ source: String, _ output: String, _ ticks: [String]) {
    guard let sheet = NSImage(contentsOfFile: source), [55,81].contains(ticks.count) else {
        die("Expected 81 quarter-second or 55 half-second samples")
    }
    let w = 384, h = 216, gap = 4, strip = 30
    let cols = ticks.count == 55 ? 5 : 9
    let rows = ticks.count/cols
    let width = cols*(w+gap)+gap, height = rows*(h+strip)+gap
    let rep = makeCanvas(width: width, height: height) { context in
        context.setFillColor(color(0x0B1119).cgColor)
        context.fill(CGRect(x:0,y:0,width:width,height:height))
        let font = monoFont(15, weight:.bold)
        for (i, index) in ticks.enumerated() {
            let x = gap+(w+gap)*(i%cols), y = height-gap-h-(h+strip)*(i/cols)
            let rect = CGRect(x:x,y:y,width:w,height:h)
            let crop = CGRect(x:w*(i%cols),y:h*(rows-1-i/cols),width:w,height:h)
            sheet.draw(in:rect, from:crop, operation:.copy, fraction:1)
            // Time is the requested sample, f is the actual 25 fps index.
            let seconds = String(format:"%05.2f s",Double(i)/(ticks.count == 55 ? 2 : 4))
            let label = NSAttributedString(string:seconds, attributes:[
                .font:font,.foregroundColor:color(0xE5EDF8)])
            label.draw(at:NSPoint(x:x+4,y:y-23))
            let number = NSAttributedString(string:"f "+index, attributes:[
                .font:font,.foregroundColor:color(0xFFBA61)])
            number.draw(at:NSPoint(x:CGFloat(x+w-5)-number.size().width,y:CGFloat(y-23)))
        }
    }
    saveRepPNG(rep, to:output)
}

// V5 uses an in-world face texture and screen-space labels on every CG shot.
func renderBridge(_ cue: String, _ line: String, _ output: String) {
    let white = color(0xF7F9FA)
    func text(_ s: String, _ font: NSFont, _ x: CGFloat, _ y: CGFloat, _ anchor: CGFloat = 0.5) {
        let type = NSAttributedString(string:s, attributes:[.font:font, .foregroundColor:white])
        let left = x - anchor * type.size().width
        precondition(left >= 32 && left + type.size().width <= (cue == "app" ? 1368 : 1888))
        type.draw(at: NSPoint(x:left, y:y-type.size().height/2))
    }
    if cue == "app" {
        let rep = makeCanvas(width:1400, height:242) { _ in
            text("Carmaker app", sansFont(170, weight:.semibold), 700, 121)
        }
        saveRepPNG(rep, to:output)
        return
    }
    let rep = makeCanvas(width:1920, height:1080) { _ in
        if cue == "outline" {
            // Thin editorial stroke around the copy. It leaves the radio state alone.
            let rect = CGRect(x:1182, y:1080-758, width:218, height:66)
            let edge = NSBezierPath(roundedRect:rect, xRadius:9, yRadius:9)
            color(0xA8DDF7).setStroke()
            edge.lineWidth = 2.5
            edge.stroke()
            return
        }
        func fade(_ from:CGFloat, _ to:CGFloat) {
            let g = NSGradient(starting:color(0x040910, alpha:0.96), ending:color(0x040910, alpha:0))!
            g.draw(from:NSPoint(x:0,y:from), to:NSPoint(x:0,y:to), options:[])
        }
        let cockpit = ["question","show","control"].contains(cue)
        if cockpit {
            color(0x040910, alpha:0.96).setFill()
            NSBezierPath(rect:CGRect(x:0, y:965, width:1920, height:115)).fill()
            fade(965,895)
        } else {
            fade(1080,843)
        }
        fade(0,225)
        let shadow = NSShadow()
        shadow.shadowColor = color(0x000000, alpha:0.88)
        shadow.shadowBlurRadius = 6
        shadow.shadowOffset = NSSize(width:0, height:-1)
        shadow.set()
        text("ILLUSTRATION · not a real incident or place", monoFont(23, weight:.bold), 64, 1014, 0)
        text("Reported: The New York Times, Dec 31, 2023", sansFont(26, weight:.medium), 1856, 1014, 1)
        if cue == "question" {
            text("Who gets your location?", sansFont(44, weight:.bold), 960, 974)
        } else if cue == "show" || cue == "control" {
            text("Telltale · QNX 8.0 prototype · Simulated inputs", sansFont(34, weight:.semibold), 960, 974)
        }
        shadow.shadowBlurRadius = 12
        shadow.shadowOffset = NSSize(width:0, height:-2)
        shadow.set()
        let size: CGFloat = ["map", "report"].contains(cue) ? 54 : (["car","phone"].contains(cue) ? 74 : 62)
        if !line.isEmpty { text(line, sansFont(size, weight:.bold), 960, 104) }
    }
    saveRepPNG(rep, to:output)
}

// Evidence sits between the header and caption rails, never behind the words.
func renderPlate(_ title: String, _ labels: [String], _ output: String) {
    let rep = makeCanvas(width: 1920, height: 1080) { ctx in
        func text(_ s: String, _ x: CGFloat, _ y: CGFloat, _ font: NSFont,
                  _ hue: UInt32, _ anchor: CGFloat = 0) {
            let a = NSAttributedString(string: s, attributes: [.font: font, .foregroundColor: color(hue)])
            let origin = x - anchor * a.size().width
            precondition(origin >= 32 && origin + a.size().width <= 1888)
            a.draw(at: NSPoint(x: origin, y: 1080 - y - a.size().height / 2))
        }
        color(0x283747).setFill()
        ctx.fill(CGRect(x: 40, y: 982, width: 1840, height: 2))
        color(0xFFA944).setFill()
        ctx.fill(CGRect(x: 40, y: 1003, width: 5, height: 36))
        text(title, 66, 58, sansFont(34, weight: .bold), 0xF5F7FA)
        text("QNX 8.0   ·   Sensors simulated   ·   QEMU timings emulated", 1874, 58,
             sansFont(23, weight: .medium), 0xBAD0E1, 1)
        for spec in labels {
            let parts = spec.components(separatedBy: "|")
            guard parts.count == 5, let x = Double(parts[0]), let y = Double(parts[1]),
                  let size = Double(parts[2]), let hue = UInt32(parts[3], radix: 16)
                else { die("Invalid label") }
            text(parts[4], x, y, sansFont(size, weight: .semibold), hue, 0.5)
        }
    }
    saveRepPNG(rep, to: output)
}

let args = CommandLine.arguments
if args.count < 2 {
    die("Usage: render_graphics.swift <console|caption|banner|badge|tamper_sbs|coldopen|intro|bridge|contact|plate|endcard> ...")
}

switch args[1] {
case "console":
    guard args.count >= 5 else { die("Usage: console <textPath> <title> <outPath>") }
    renderConsole(textPath: args[2], title: args[3], outPath: args[4])
case "caption":
    guard args.count >= 5 else { die("Usage: caption <pos> <outPath> <line1> [line2]") }
    let lines = Array(args.dropFirst(4))
    renderCaption(pos: args[2], lines: lines, outPath: args[3])
case "banner":
    guard args.count >= 4 else { die("Usage: banner <text> <outPath>") }
    renderBanner(text: args[2], outPath: args[3])
case "badge":
    guard args.count >= 7 else { die("Usage: badge <xTop> <yTop> <accentHex> <text> <outPath> [fontSize]") }
    let xTop = CGFloat(Double(args[2]) ?? 40)
    let yTop = CGFloat(Double(args[3]) ?? 40)
    let hex = UInt32(args[4], radix: 16) ?? 0xF5A623
    let fs = args.count >= 8 ? CGFloat(Double(args[7]) ?? 22) : 22
    renderBadge(xTop: xTop, yTop: yTop, accentHex: hex, text: args[5], outPath: args[6], fontSize: fs)
case "tamper_sbs":
    guard args.count >= 5 else { die("Usage: tamper_sbs <leftText> <rightText> <outPath>") }
    renderTamperSideBySide(leftText: args[2], rightText: args[3], outPath: args[4])
case "plate":
    guard args.count >= 4 else { die("Usage: plate title output [labels ...]") }
    renderPlate(args[2], Array(args.dropFirst(4)), args[3])
case "contact":
    guard [59,85].contains(args.count) else { die("Usage: contact sheet output indices...") }
    renderContact(args[2], args[3], Array(args.dropFirst(4)))
case "bridge":
    guard args.count == 5 else { die("Usage: bridge cue line output") }
    renderBridge(args[2], args[3], args[4])
case "intro":
    guard args.count == 5 else { die("Usage: intro shot line output") }
    renderIntro(args[2], args[3], args[4])
case "coldopen":
    guard args.count >= 4 else { die("Usage: coldopen <label|source|shotb|shotc> <outPath>") }
    renderColdOpenOverlay(mode: args[2], outPath: args[3])
case "endcard":
    guard args.count == 4 else { die("Usage: endcard <repoURL> <outPath>") }
    renderEndCard(repoURL: args[2], outPath: args[3])
default:
    die("Unknown mode: \(args[1])")
}

#!/usr/bin/env swift
// Renders crisp PNG overlays (dark monospace console panels, lower-third captions,
// and the dark MIT end card) using macOS CoreGraphics/AppKit and system fonts only.
// Zero third-party dependencies, no downloaded fonts, no logos.

import AppKit
import Foundation

func die(_ msg: String) -> Never {
    FileHandle.standardError.write(Data((msg + "\n").utf8))
    exit(1)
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

func renderConsole(textPath: String, title: String, outPath: String) {
    let width: CGFloat = 640
    let height: CGFloat = 1080
    let rawText = (try? String(contentsOfFile: textPath, encoding: .utf8)) ?? "(no console output)"

    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        // Dark console background
        color(0x090B0D).setFill()
        ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))

        // Left divider line separating dashboard (1280) and console (640)
        color(0x232B34).setFill()
        ctx.fill(CGRect(x: 0, y: 0, width: 2, height: height))

        // Top header bar
        let headerH: CGFloat = 56
        color(0x11161C).setFill()
        ctx.fill(CGRect(x: 2, y: height - headerH, width: width - 2, height: headerH))
        color(0x232B34).setFill()
        ctx.fill(CGRect(x: 2, y: height - headerH, width: width - 2, height: 1))

        let headerAttrs: [NSAttributedString.Key: Any] = [
            .font: monoFont(15, weight: .bold),
            .foregroundColor: color(0x8FA3B8)
        ]
        NSAttributedString(string: title, attributes: headerAttrs).draw(at: NSPoint(x: 22, y: height - headerH + 18))

        // Wrap & draw console lines from top to bottom
        let fontSize: CGFloat = 13.5
        let lineH: CGFloat = 19.5
        let maxCols = 68
        var displayLines: [(text: String, style: String)] = []
        for rawLine in rawText.components(separatedBy: .newlines) {
            let expanded = rawLine.replacingOccurrences(of: "\t", with: "    ")
            var st = "normal"
            if expanded.hasPrefix("# ") || expanded.hasPrefix("$ ") || expanded.contains("root@") {
                st = "cmd"
            } else if expanded.contains("Refused") || expanded.contains("EACCES") || expanded.contains("exit=3") || expanded.contains("exit 3") {
                st = "err"
            } else if expanded.contains("committed") || expanded.contains("CONFIRMED") || expanded.contains("exit=0") {
                st = "ok"
            }
            for w in wrapLine(expanded, maxCols: maxCols) {
                displayLines.append((w, st))
            }
        }

        // Keep the most recent lines that fit cleanly above the lower-third caption safe area
        let topY = height - headerH - 20
        let bottomMargin: CGFloat = 150
        let maxVisible = Int((topY - bottomMargin) / lineH)
        let visible = displayLines.count > maxVisible ? Array(displayLines.suffix(maxVisible)) : displayLines

        let regularFont = monoFont(fontSize, weight: .regular)
        let boldFont = monoFont(fontSize, weight: .bold)

        for (i, item) in visible.enumerated() {
            let y = topY - CGFloat(i + 1) * lineH
            var fg = color(0xDCE4EC)
            var f = regularFont
            if item.style == "cmd" {
                fg = color(0x5CC8FF)
                f = boldFont
            } else if item.style == "err" {
                fg = color(0xFF6F61)
                f = boldFont
            } else if item.style == "ok" {
                fg = color(0x52D98F)
                f = boldFont
            }
            let attrs: [NSAttributedString.Key: Any] = [.font: f, .foregroundColor: fg]
            NSAttributedString(string: item.text, attributes: attrs).draw(at: NSPoint(x: 20, y: y))
        }
    }
    saveRepPNG(rep, to: outPath)
}

func renderCaption(lines: [String], outPath: String) {
    let width: CGFloat = 1920
    let height: CGFloat = 1080
    let rep = makeCanvas(width: Int(width), height: Int(height)) { ctx in
        ctx.clear(CGRect(x: 0, y: 0, width: width, height: height))

        let font = sansFont(34, weight: .semibold)
        let attrs: [NSAttributedString.Key: Any] = [
            .font: font,
            .foregroundColor: color(0xF5F7FA)
        ]

        let clipped = Array(lines.prefix(2))
        let sizes = clipped.map { NSAttributedString(string: $0, attributes: attrs).size() }
        let maxW = sizes.map { $0.width }.max() ?? 0
        let lineH: CGFloat = 46
        let padX: CGFloat = 32
        let padY: CGFloat = 16
        let boxW = min(width - 160, maxW + padX * 2)
        let boxH = CGFloat(clipped.count) * lineH + padY * 2
        let boxX = (width - boxW) / 2.0
        let boxY: CGFloat = 44

        let rect = CGRect(x: boxX, y: boxY, width: boxW, height: boxH)
        let path = NSBezierPath(roundedRect: rect, xRadius: 14, yRadius: 14)
        color(0x0B0E11, alpha: 0.88).setFill()
        path.fill()
        color(0x2A3440, alpha: 0.9).setStroke()
        path.lineWidth = 1.5
        path.stroke()

        for (idx, line) in clipped.enumerated() {
            let attrStr = NSAttributedString(string: line, attributes: attrs)
            let sz = attrStr.size()
            let x = (width - sz.width) / 2.0
            let y = boxY + boxH - padY - CGFloat(idx + 1) * lineH + 4
            attrStr.draw(at: NSPoint(x: x, y: y))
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

        let titleAttrs: [NSAttributedString.Key: Any] = [
            .font: sansFont(64, weight: .bold),
            .foregroundColor: color(0xF5F7FA)
        ]
        let lineAttrs: [NSAttributedString.Key: Any] = [
            .font: monoFont(30, weight: .regular),
            .foregroundColor: color(0xB8C7D9)
        ]

        let title = NSAttributedString(string: "Telltale", attributes: titleAttrs)
        let tSz = title.size()
        title.draw(at: NSPoint(x: (width - tSz.width) / 2.0, y: height / 2.0 + 36))

        let mainLine = "Telltale · built on QNX 8.0 · MIT License · \(repoURL)"
        let sub = NSAttributedString(string: mainLine, attributes: lineAttrs)
        let sSz = sub.size()
        sub.draw(at: NSPoint(x: (width - sSz.width) / 2.0, y: height / 2.0 - 46))
    }
    saveRepPNG(rep, to: outPath)
}

let args = CommandLine.arguments
if args.count < 2 {
    die("Usage: render_graphics.swift <console|caption|endcard> ...")
}

switch args[1] {
case "console":
    guard args.count >= 5 else { die("Usage: console <textPath> <title> <outPath>") }
    renderConsole(textPath: args[2], title: args[3], outPath: args[4])
case "caption":
    guard args.count >= 4 else { die("Usage: caption <outPath> <line1> [line2]") }
    let lines = Array(args.dropFirst(3))
    renderCaption(lines: lines, outPath: args[2])
case "endcard":
    guard args.count >= 4 else { die("Usage: endcard <repoURL> <outPath>") }
    renderEndCard(repoURL: args[2], outPath: args[3])
default:
    die("Unknown mode: \(args[1])")
}

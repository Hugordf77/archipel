// Icône de l'appli : l'île au lever du jour de la coque Android (android/app/src/main/res/drawable/ic_launcher_avant.xml).
// Usage : swift macos/icone.swift <dossier.iconset>
import Cocoa

let dossier = CommandLine.arguments[1]
try FileManager.default.createDirectory(atPath: dossier, withIntermediateDirectories: true)
func couleur(_ h: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1)
}
func dessiner(_ px: Int) -> Data {
    let r = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                             isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: r)
    // carré arrondi de macOS : 824 / 1024 au centre ; dedans, le disque utile de 72 dp du dessin Android
    let t = NSAffineTransform()
    t.scale(by: CGFloat(px) / 1024)
    t.concat()
    let carre = NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 185, yRadius: 185)
    NSGradient(starting: couleur(0x9FD6C8), ending: couleur(0xCFE9EA))!.draw(in: carre, angle: 90)
    carre.addClip()
    let d = NSAffineTransform()
    d.translateX(by: 100, yBy: 924)
    d.scaleX(by: 824 / 76, yBy: -824 / 76)
    d.translateX(by: -16, yBy: -18)
    d.concat()
    func trace(_ p: NSBezierPath, _ fond: Int) {
        couleur(fond).setFill()
        p.fill()
        couleur(0x5B4A63).setStroke()
        p.lineWidth = 1.6
        p.lineJoinStyle = .round
        p.stroke()
    }
    trace(NSBezierPath(ovalIn: NSRect(x: 60, y: 32, width: 16, height: 16)), 0xFFD9A0)
    trace(NSBezierPath(ovalIn: NSRect(x: 26, y: 58, width: 56, height: 16)), 0xF4E2B6)
    let c = NSBezierPath()
    c.move(to: NSPoint(x: 34, y: 65))
    c.curve(to: NSPoint(x: 58, y: 44), controlPoint1: NSPoint(x: 38, y: 48), controlPoint2: NSPoint(x: 50, y: 42))
    c.curve(to: NSPoint(x: 74, y: 65), controlPoint1: NSPoint(x: 66, y: 46), controlPoint2: NSPoint(x: 72, y: 54))
    c.close()
    trace(c, 0x8FD08A)
    let h = NSBezierPath()
    h.move(to: NSPoint(x: 30, y: 82))
    for k in 0..<4 {
        let x = 30 + CGFloat(k) * 12
        let s: CGFloat = k % 2 == 0 ? -2.7 : 2.7
        h.curve(to: NSPoint(x: x + 12, y: 82), controlPoint1: NSPoint(x: x + 4, y: 82 + s), controlPoint2: NSPoint(x: x + 8, y: 82 + s))
    }
    couleur(0xFFF8EC).setStroke()
    h.lineWidth = 2.6
    h.lineCapStyle = .round
    h.stroke()
    NSGraphicsContext.restoreGraphicsState()
    return r.representation(using: .png, properties: [:])!
}
for b in [16, 32, 128, 256, 512] {
    try dessiner(b).write(to: URL(fileURLWithPath: "\(dossier)/icon_\(b)x\(b).png"))
    try dessiner(b * 2).write(to: URL(fileURLWithPath: "\(dossier)/icon_\(b)x\(b)@2x.png"))
}

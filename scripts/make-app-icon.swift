// Draws Tempo's macOS app icon from the same geometry as extension/icons/icon.svg
// and writes every size the Xcode asset catalog asks for.
// Run: swift scripts/make-app-icon.swift
import AppKit

let out = URL(fileURLWithPath: CommandLine.arguments.first.map { _ in FileManager.default.currentDirectoryPath }!)
  .appendingPathComponent("safari/Tempo/Tempo/Assets.xcassets/AppIcon.appiconset")

func render(_ px: Int) -> Data {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8,
                             samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                             colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let s = CGFloat(px) / 1024
  // macOS icon grid: an 824 pt rounded square centred on a 1024 canvas.
  let tile = NSRect(x: 100 * s, y: 100 * s, width: 824 * s, height: 824 * s)
  let shape = NSBezierPath(roundedRect: tile, xRadius: 185 * s, yRadius: 185 * s)
  NSGraphicsContext.saveGraphicsState()
  let shadow = NSShadow()
  shadow.shadowColor = NSColor.black.withAlphaComponent(0.3)
  shadow.shadowBlurRadius = 20 * s
  shadow.shadowOffset = NSSize(width: 0, height: -10 * s)
  shadow.set()
  NSColor(calibratedRed: 0.13, green: 0.13, blue: 0.14, alpha: 1).setFill()
  shape.fill()
  NSGraphicsContext.restoreGraphicsState()
  NSGradient(starting: NSColor(calibratedWhite: 0.24, alpha: 1), ending: NSColor(calibratedWhite: 0.11, alpha: 1))!
    .draw(in: shape, angle: -90)
  // The two chevrons from icon.svg, mapped from its 4...124 tile onto this one (y flipped).
  let k = 824 * s / 120
  func p(_ x: CGFloat, _ y: CGFloat) -> NSPoint { NSPoint(x: tile.minX + (x - 4) * k, y: tile.maxY - (y - 4) * k) }
  let chevrons = NSBezierPath()
  for dx in [CGFloat(0), 31] {
    chevrons.move(to: p(36 + dx, 40)); chevrons.line(to: p(58 + dx, 64)); chevrons.line(to: p(36 + dx, 88))
  }
  chevrons.lineWidth = 12 * k
  chevrons.lineCapStyle = .round
  chevrons.lineJoinStyle = .round
  NSColor.white.setStroke()
  chevrons.stroke()
  NSGraphicsContext.restoreGraphicsState()
  return rep.representation(using: .png, properties: [:])!
}

for (pt, scales) in [(16, [1, 2]), (32, [1, 2]), (128, [1, 2]), (256, [1, 2]), (512, [1, 2])] {
  for scale in scales {
    try! render(pt * scale).write(to: out.appendingPathComponent("mac-icon-\(pt)@\(scale)x.png"))
  }
}
print("wrote", out.path)

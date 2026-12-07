// Draws Tempo's icon art in the style BarCut and see.computer share: a cream tile (navy in
// dark mode), a dark-brown stroke (cream in dark mode) and a glossy tomato object.
// The tile ("key") layers come from that family unchanged. This script draws the "art" layers,
// then flattens both into every PNG the extension, the Safari app fallback and the site need.
// Run from the repo root: swift scripts/make-icon.swift
import AppKit

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let iconAssets = root.appendingPathComponent("safari/Tempo/Tempo/AppIcon.icon/Assets")

func rgb(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
  CGColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255,
          blue: CGFloat(hex & 255) / 255, alpha: alpha)
}

func context(_ size: Int) -> CGContext {
  let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpace(name: CGColorSpace.sRGB)!,
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.interpolationQuality = .high
  return ctx
}

func save(_ image: CGImage, _ url: URL) {
  let rep = NSBitmapImageRep(cgImage: image)
  try! rep.representation(using: .png, properties: [:])!.write(to: url)
}

// A triangle pointing right with rounded corners, in a top-left-origin 1024 space.
func playTriangle(center: CGPoint, height: CGFloat, radius: CGFloat) -> CGPath {
  let width = height * 0.9
  let a = CGPoint(x: center.x - width * 0.42, y: center.y - height / 2)
  let b = CGPoint(x: center.x + width * 0.58, y: center.y)
  let c = CGPoint(x: center.x - width * 0.42, y: center.y + height / 2)
  let path = CGMutablePath()
  path.move(to: CGPoint(x: (a.x + c.x) / 2, y: (a.y + c.y) / 2))
  path.addArc(tangent1End: a, tangent2End: b, radius: radius)
  path.addArc(tangent1End: b, tangent2End: c, radius: radius)
  path.addArc(tangent1End: c, tangent2End: a, radius: radius)
  path.closeSubpath()
  return path
}

func drawArt(dark: Bool) -> CGImage {
  let ctx = context(1024)
  // Work in a top-left origin like the family's layer files.
  ctx.translateBy(x: 0, y: 1024)
  ctx.scaleBy(x: 1, y: -1)

  // The chevron that trails the play button, in the family's stroke.
  let chevron = CGMutablePath()
  chevron.move(to: CGPoint(x: 252, y: 332))
  chevron.addLine(to: CGPoint(x: 400, y: 512))
  chevron.addLine(to: CGPoint(x: 252, y: 692))
  ctx.addPath(chevron)
  ctx.setLineWidth(56)
  ctx.setLineCap(.round)
  ctx.setLineJoin(.round)
  ctx.setStrokeColor(dark ? rgb(0xf5eddd) : rgb(0x3a2722))
  ctx.strokePath()

  // The glossy tomato play button, tilted a little like BarCut's tile.
  ctx.saveGState()
  ctx.translateBy(x: 641, y: 512)
  ctx.rotate(by: -6 * .pi / 180)
  ctx.translateBy(x: -641, y: -512)
  let face = playTriangle(center: CGPoint(x: 641, y: 504), height: 430, radius: 62)
  // Soft shadow and the darker lip underneath.
  ctx.saveGState()
  ctx.setShadow(offset: CGSize(width: 0, height: 22), blur: 34, color: rgb(0x3a1a10, dark ? 0.45 : 0.28))
  ctx.translateBy(x: 0, y: 16)
  ctx.addPath(face)
  ctx.setFillColor(rgb(0xa8321a))
  ctx.fillPath()
  ctx.restoreGState()
  // The face: a top-to-bottom tomato gradient with a highlight near the top-left.
  ctx.saveGState()
  ctx.addPath(face)
  ctx.clip()
  let body = CGGradient(colorsSpace: nil, colors: [rgb(0xe8664a), rgb(0xd04526), rgb(0xc23c1d)] as CFArray,
                        locations: [0, 0.55, 1])!
  ctx.drawLinearGradient(body, start: CGPoint(x: 641, y: 290), end: CGPoint(x: 641, y: 720), options: [])
  let shine = CGGradient(colorsSpace: nil, colors: [rgb(0xf3907a, 0.55), rgb(0xf3907a, 0)] as CFArray,
                         locations: [0, 1])!
  ctx.drawRadialGradient(shine, startCenter: CGPoint(x: 575, y: 395), startRadius: 0,
                         endCenter: CGPoint(x: 575, y: 395), endRadius: 230, options: [])
  ctx.restoreGState()
  ctx.restoreGState()
  return ctx.makeImage()!
}

func layer(_ name: String) -> CGImage {
  let source = CGImageSourceCreateWithURL(iconAssets.appendingPathComponent(name) as CFURL, nil)!
  return CGImageSourceCreateImageAtIndex(source, 0, nil)!
}

// The tile and the art flattened, with macOS's corner radius when `rounded`.
func flat(_ appearance: String, size: Int, rounded: Bool, inset: CGFloat = 0) -> CGImage {
  let ctx = context(size)
  let whole = CGRect(x: 0, y: 0, width: size, height: size).insetBy(dx: inset * CGFloat(size), dy: inset * CGFloat(size))
  if rounded {
    let radius = whole.width * 0.2237
    ctx.addPath(CGPath(roundedRect: whole, cornerWidth: radius, cornerHeight: radius, transform: nil))
    ctx.clip()
  }
  ctx.draw(layer("key-\(appearance).png"), in: whole)
  ctx.draw(layer("art-\(appearance).png"), in: whole)
  return ctx.makeImage()!
}

for dark in [false, true] {
  save(drawArt(dark: dark), iconAssets.appendingPathComponent("art-\(dark ? "dark" : "light").png"))
}
// Toolbar icons: the light tile reads on both light and dark browser toolbars.
for size in [16, 32, 48, 128] {
  save(flat("light", size: size, rounded: true), root.appendingPathComponent("extension/icons/icon-\(size).png"))
}
// The Safari app's in-window picture and the site's icons.
save(flat("light", size: 256, rounded: true), root.appendingPathComponent("safari/Tempo/Tempo/Resources/Icon.png"))
let site = root.appendingPathComponent("site")
if FileManager.default.fileExists(atPath: site.path) {
  save(flat("light", size: 128, rounded: true), site.appendingPathComponent("icon.png"))
  save(flat("dark", size: 128, rounded: true), site.appendingPathComponent("icon-dark.png"))
  save(flat("light", size: 180, rounded: false), site.appendingPathComponent("apple-touch-icon.png"))
}
print("icons written")

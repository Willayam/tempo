// Draws Tempo's icon art, rising beats, in the style BarCut and see.computer share: a cream tile (navy in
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

// Rising beats: two strokes and a tomato slab, all leaning forward a little, growing from a half
// to three quarters to the full height with equal gaps between them. Coordinates are in a
// top-left-origin 1024 space. `small` draws the 16 and 32 px version: larger, with heavier strokes.
let lean: CGFloat = 0.2, slabHeight: CGFloat = 440, slabWidth: CGFloat = 120, gap: CGFloat = 64

func slab(center: CGPoint, corner: CGFloat = 28) -> CGPath {
  let (h, w, c) = (slabHeight, slabWidth, center)
  let points = [CGPoint(x: c.x - w / 2 - lean * h / 2, y: c.y + h / 2), CGPoint(x: c.x - w / 2 + lean * h / 2, y: c.y - h / 2),
                CGPoint(x: c.x + w / 2 + lean * h / 2, y: c.y - h / 2), CGPoint(x: c.x + w / 2 - lean * h / 2, y: c.y + h / 2)]
  func toward(_ p: CGPoint, _ q: CGPoint) -> CGPoint {
    let (dx, dy) = (q.x - p.x, q.y - p.y), length = (dx * dx + dy * dy).squareRoot()
    return CGPoint(x: p.x + dx / length * corner, y: p.y + dy / length * corner)
  }
  let path = CGMutablePath()
  for (i, p) in points.enumerated() {
    let before = toward(p, points[(i + 3) % 4]), after = toward(p, points[(i + 1) % 4])
    if i == 0 { path.move(to: before) } else { path.addLine(to: before) }
    path.addQuadCurve(to: after, control: p)
  }
  path.closeSubpath()
  return path
}

func drawArt(dark: Bool, small: Bool = false) -> CGImage {
  let ctx = context(1024)
  ctx.translateBy(x: 0, y: 1024)
  ctx.scaleBy(x: 1, y: -1)
  if small {
    ctx.translateBy(x: 512, y: 512)
    ctx.scaleBy(x: 1.25, y: 1.25)
    ctx.translateBy(x: -512, y: -512)
  }
  let stroke: CGFloat = small ? 81 : 60
  // A round-capped stroke of length L stands L + stroke tall, so subtract the caps.
  let heights = [slabHeight * 0.5 - stroke, slabHeight * 0.75 - stroke]
  let x2 = stroke + gap, xs = x2 + stroke / 2 + gap + slabWidth / 2
  let left = -lean * heights[0] / 2 - stroke / 2, right = xs + slabWidth / 2 + lean * slabHeight / 2
  let dx = 512 - (left + right) / 2, cy: CGFloat = 506

  let marks = CGMutablePath()
  for (x, h) in zip([0, x2], heights) {
    marks.move(to: CGPoint(x: x + dx - lean * h / 2, y: cy + h / 2))
    marks.addLine(to: CGPoint(x: x + dx + lean * h / 2, y: cy - h / 2))
  }
  ctx.addPath(marks)
  ctx.setLineWidth(stroke)
  ctx.setLineCap(.round)
  ctx.setStrokeColor(dark ? rgb(0xf5eddd) : rgb(0x3a2722))
  ctx.strokePath()

  let face = slab(center: CGPoint(x: xs + dx, y: cy))
  let box = face.boundingBox
  // A soft shadow, then the darker lip that makes the slab look thick.
  ctx.saveGState()
  ctx.setShadow(offset: CGSize(width: 0, height: -28), blur: 24, color: rgb(0x2b140a, 0.2))
  ctx.translateBy(x: 0, y: 16)
  ctx.addPath(face)
  ctx.setFillColor(rgb(0xa8321a))
  ctx.fillPath()
  ctx.restoreGState()
  ctx.saveGState()
  ctx.translateBy(x: 0, y: 8)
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
  ctx.drawLinearGradient(body, start: CGPoint(x: box.midX, y: box.minY), end: CGPoint(x: box.midX, y: box.maxY), options: [])
  let shine = CGGradient(colorsSpace: nil, colors: [rgb(0xffffff, 0.2), rgb(0xffffff, 0)] as CFArray, locations: [0, 1])!
  let spot = CGPoint(x: box.minX + box.width * 0.32, y: box.minY + box.height * 0.22)
  ctx.drawRadialGradient(shine, startCenter: spot, startRadius: 0, endCenter: spot,
                         endRadius: max(box.width, box.height) * 0.7, options: [])
  ctx.restoreGState()
  return ctx.makeImage()!
}

func layer(_ name: String) -> CGImage {
  let source = CGImageSourceCreateWithURL(iconAssets.appendingPathComponent(name) as CFURL, nil)!
  return CGImageSourceCreateImageAtIndex(source, 0, nil)!
}

// The tile and the art flattened, with macOS's corner radius when `rounded`.
func flat(_ appearance: String, size: Int, rounded: Bool, inset: CGFloat = 0) -> CGImage {
  let art = size <= 32 ? drawArt(dark: appearance == "dark", small: true) : layer("art-\(appearance).png")
  let ctx = context(size)
  let whole = CGRect(x: 0, y: 0, width: size, height: size).insetBy(dx: inset * CGFloat(size), dy: inset * CGFloat(size))
  if rounded {
    let radius = whole.width * 0.2237
    ctx.addPath(CGPath(roundedRect: whole, cornerWidth: radius, cornerHeight: radius, transform: nil))
    ctx.clip()
  }
  ctx.draw(layer("key-\(appearance).png"), in: whole)
  ctx.draw(art, in: whole)
  return ctx.makeImage()!
}

for dark in [false, true] {
  save(drawArt(dark: dark), iconAssets.appendingPathComponent("art-\(dark ? "dark" : "light").png"))
}
// Toolbar icons: the light tile reads on both light and dark browser toolbars. 16 and 32 px use
// the small art.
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

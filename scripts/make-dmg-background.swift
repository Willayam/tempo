// Draws the installer window's background: BarCut's plate and arrow with Tempo's title, in Fraunces.
// Run from the repo root: swift scripts/make-dmg-background.swift <barcut dmg-background.tiff> <Fraunces woff2>
import AppKit
import CoreText

let args = CommandLine.arguments
let base = NSImage(contentsOfFile: args[1])!
var error: Unmanaged<CFError>?
CTFontManagerRegisterFontsForURL(URL(fileURLWithPath: args[2]) as CFURL, .process, &error)
let font = NSFont(name: "Fraunces", size: 23)?.withWeight() ?? NSFont(name: "NewYork-Bold", size: 22)!
extension NSFont {
  func withWeight() -> NSFont? {
    // Fraunces is a variable font; 'wght' 600 matches BarCut's installer title.
    let wght = 0x77676874
    let descriptor = fontDescriptor.addingAttributes([.variation: [wght: 600]])
    return NSFont(descriptor: descriptor, size: pointSize)
  }
}

for scale in [1, 2] {
  let size = NSSize(width: 640, height: 400)
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 640 * scale, pixelsHigh: 400 * scale, bitsPerSample: 8,
                             samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                             bytesPerRow: 0, bitsPerPixel: 0)!
  rep.size = size
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  base.draw(in: NSRect(origin: .zero, size: size))
  // Cover BarCut's title with the paper behind it, then set Tempo's.
  // The strip above the title is plain paper; lay it over the old title.
  let k = base.size.width / 640
  base.draw(in: NSRect(x: 100, y: 302, width: 440, height: 46),
            from: NSRect(x: 100 * k, y: 352 * k, width: 440 * k, height: 46 * k), operation: .copy, fraction: 1)
  let title = NSAttributedString(string: "Drag Tempo to Applications", attributes: [
    .font: font, .foregroundColor: NSColor(srgbRed: 0x2c / 255, green: 0x1d / 255, blue: 0x1a / 255, alpha: 1),
  ])
  let width = title.size().width
  title.draw(at: NSPoint(x: (640 - width) / 2, y: 310))
  NSGraphicsContext.restoreGraphicsState()
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "safari/Assets/dmg-background\(scale == 2 ? "@2x" : "").png"))
}
print("wrote safari/Assets/dmg-background.png")

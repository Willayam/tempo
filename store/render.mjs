// Renders the store images from frames.html: Chrome Web Store screenshots at 1280×800, Mac App
// Store screenshots at 2560×1600 and Chrome's 440×280 promo tile, into store/images/.
// Run from the repo root: node store/render.mjs
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = `${here}images`;
await mkdir(out, { recursive: true });
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = await import("playwright");

const browser = await chromium.launch({ channel: "chromium" });
for (const [scale, store] of [[1, "chrome"], [2, "appstore"]]) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: scale, colorScheme: "light" });
  await page.goto(new URL("frames.html", import.meta.url).href);
  await page.evaluate(() => document.fonts.ready);
  for (const frame of await page.locator(".frame").all()) {
    const id = await frame.getAttribute("id");
    if (id === "promo" && store !== "chrome") continue;
    await frame.screenshot({ path: `${out}/${store}-${id}.png` });
  }
  await page.close();
}
await browser.close();
console.log(`store images written to ${out}`);

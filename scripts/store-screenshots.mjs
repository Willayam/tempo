// Renders the 1280x800 store screenshots into store/ with the unpacked extension loaded.
// Needs network for YouTube. Run: PLAYWRIGHT_BROWSERS_PATH=0 node scripts/store-screenshots.mjs
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const extension = join(root, "extension");
const out = join(root, "store");
const id = [...createHash("sha256").update(extension).digest("hex").slice(0, 32)]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
const context = await chromium.launchPersistentContext("", {
  headless: false,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  locale: "en-US",
  colorScheme: "dark",
  args: ["--headless=new", `--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
    "--autoplay-policy=no-user-gesture-required"],
});
await context.addCookies([{ name: "SOCS", value: "CAI", domain: ".youtube.com", path: "/" }]);
const page = context.pages()[0] ?? await context.newPage();

// Big Buck Bunny, (c) Blender Foundation, CC BY 3.0.
await page.goto("https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=95", { waitUntil: "domcontentloaded" });
await page.waitForSelector("video");
await page.waitForTimeout(5000);
const video = page.locator("video").first();
await video.evaluate((element) => { element.muted = true; return element.play().catch(() => {}); });
await page.waitForTimeout(1500);
await page.keyboard.press("f");
await page.waitForTimeout(1500);
const player = await page.locator("#movie_player").boundingBox();
await page.mouse.move(player.x + player.width / 2, player.y + player.height / 2);
await page.keyboard.press("d");
await page.waitForTimeout(150);
const dock = await page.locator("tempo-speed").boundingBox();
await page.mouse.move(dock.x + dock.width / 2, dock.y + dock.height / 2);
await page.waitForTimeout(350);
await page.screenshot({ path: join(out, "1-youtube.png"), scale: "css" });

// The popup on a plain backdrop, at the size it opens in the toolbar.
await page.goto(`chrome-extension://${id}/popup.html?demo=1.5`);
await page.evaluate(() => chrome.storage.local.set({ settings: { appearance: "dark" } }));
await page.reload();
await page.addStyleTag({ content: `
  html { background: radial-gradient(circle at 30% 20%, #3a3d44, #141517 70%) !important; height: 100%; }
  body { margin: 40px auto !important; border-radius: 12px; box-shadow: 0 24px 60px rgb(0 0 0 / 0.5), 0 0 0 1px rgb(255 255 255 / 0.08); background: #202124 !important; }
` });
await page.waitForTimeout(300);
await page.screenshot({ path: join(out, "2-popup.png"), scale: "css" });
await page.evaluate(() => chrome.storage.local.clear());
await context.close();
console.log("wrote store/1-youtube.png and store/2-popup.png");

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const extension = join(root, "extension");
const output = join(root, "screenshots");
const results = join(root, "test-results");
await mkdir(results, { recursive: true });
await mkdir(output, { recursive: true });
const session = await mkdtemp(join(results, "chromium-"));
process.env.TMPDIR = session;
if (existsSync(join(root, "node_modules/playwright-core/.local-browsers"))) {
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
}
const { chromium } = await import("playwright");

const files = new Map([
  ["/test/page.html", "text/html; charset=utf-8"],
  ["/test/frame.html", "text/html; charset=utf-8"],
  ["/test/fixture.mp4", "video/mp4"],
]);

const server = createServer(async (request, response) => {
  const type = files.get(request.url);
  if (!type) {
    response.writeHead(404).end();
    return;
  }
  const path = join(root, request.url);
  try {
    const { size } = await stat(path);
    const headers = { "Content-Type": type, "Accept-Ranges": "bytes" };
    let start = 0;
    let end = size - 1;
    const range = request.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match?.[1]) {
        start = Number(match[1]);
        if (match[2]) end = Math.min(end, Number(match[2]));
      } else if (match?.[2]) {
        start = Math.max(0, size - Number(match[2]));
      } else {
        start = size;
      }
      if (start > end) {
        response.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
        return;
      }
      headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    }
    headers["Content-Length"] = end - start + 1;
    response.writeHead(range ? 206 : 200, headers);
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    const stream = createReadStream(path, { start, end });
    response.on("close", () => stream.destroy());
    stream.on("error", (error) => response.destroy(error));
    stream.pipe(response);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
});

const extensionId = createHash("sha256").update(extension).digest("hex").slice(0, 32)
  .replace(/./g, (digit) => String.fromCharCode(97 + Number.parseInt(digit, 16)));
const extensionOrigin = `chrome-extension://${extensionId}`;
let context;

async function check(label, run) {
  try {
    const detail = await run();
    console.log(`PASS ${label}${detail ? ` (${detail})` : ""}`);
  } catch (error) {
    process.exitCode = 1;
    console.error(`FAIL ${label}\n${error.stack}`);
  }
}

try {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  context = await chromium.launchPersistentContext(join(session, "profile"), {
    channel: "chromium",
    headless: true,
    viewport: { width: 920, height: 740 },
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      "--disable-background-networking",
    ],
  });
  const requests = [];
  context.on("request", (request) => requests.push(request.url()));
  const page = context.pages()[0] ?? await context.newPage();
  const video = page.locator("#video");
  const overlay = page.locator("tempo-overlay");
  const fixture = `${origin}/test/page.html`;
  const rate = () => video.evaluate((element) => element.playbackRate);
  const time = () => video.evaluate((element) => element.currentTime);
  const press = (key) => page.keyboard.press(key);
  const expectRate = (expected) => page.waitForFunction(
    (value) => document.querySelector("#video").playbackRate === value,
    expected,
    { timeout: 2500 },
  );
  const expectOpen = () => page.waitForSelector("tempo-overlay:popover-open", { timeout: 2500 });
  const expectClosed = () => page.waitForSelector("tempo-overlay:popover-open", { state: "hidden", timeout: 2500 });
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const play = () => video.evaluate((element) => element.play());

  // The rate assertions below use 0.1 steps; the shipped default is 0.5.
  await page.goto(`${extensionOrigin}/popup.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { step: 0.1 } }));
  await page.goto(fixture);
  await overlay.waitFor({ state: "attached" });
  await play();
  await video.evaluate((element) => element.pause());

  await check("The video starts without a visible overlay", async () => {
    assert.equal(await overlay.evaluate((element) => element.matches(":popover-open")), false);
  });

  await check("D, S, G, G and R set the expected playback rates", async () => {
    assert.equal(await rate(), 1);
    for (const [key, speed] of [["d", 1.1], ["s", 1], ["g", 1.8], ["g", 1], ["d", 1.1], ["r", 1], ["r", 1.1], ["r", 1]]) {
      await press(key);
      await expectRate(speed);
    }
  });

  await check("The overlay opens after a key press and hides after inactivity", async () => {
    await expectClosed();
    await press("d");
    await expectRate(1.1);
    await expectOpen();
    await sleep(1600);
    assert.equal(await overlay.evaluate((element) => element.matches(":popover-open")), false);
  });

  await check("Typing in a text input leaves playback speed alone", async () => {
    const input = page.locator("input");
    const before = await rate();
    await input.press("d");
    assert.equal(await input.inputValue(), "d");
    assert.equal(await rate(), before);
    await input.blur();
  });

  await check("Z and X seek by 10 seconds and stop at both duration bounds", async () => {
    const duration = await video.evaluate((element) => {
      element.currentTime = 6;
      return element.duration;
    });
    for (const [key, expected] of [["x", 16], ["x", duration], ["z", duration - 10], ["z", 0]]) {
      await press(key);
      assert.ok(Math.abs(await time() - expected) < 0.1, `Expected ${expected}s after ${key}`);
    }
  });

  await check("A chosen 1.5× rate is remembered across reload and play", async () => {
    await press("r");
    for (let count = 0; count < 5; count++) await press("d");
    await expectRate(1.5);
    // Wait until the popup can read the stored value before navigating away.
    const storagePage = await context.newPage();
    try {
      await storagePage.goto(`${extensionOrigin}/popup.html`);
      await storagePage.waitForFunction(async () => {
        const { siteSpeeds } = await chrome.storage.local.get("siteSpeeds");
        return siteSpeeds?.["127.0.0.1"] === 1.5;
      }, undefined, { timeout: 2500 });
    } finally {
      await storagePage.close();
    }
    await page.reload();
    await overlay.waitFor({ state: "attached" });
    await play();
    await expectRate(1.5);
    await video.evaluate((element) => element.pause());
  });

  await check("Tempo restores an immediate site reset and accepts a later external rate", async () => {
    await press("s");
    await expectRate(1.4);
    await press("d");
    await expectRate(1.5);
    await video.evaluate((element) => { element.playbackRate = 1; });
    await expectRate(1.5);
    await sleep(2000);
    await video.evaluate((element) => { element.playbackRate = 1.25; });
    await expectRate(1.25);
    await sleep(150);
    assert.equal(await rate(), 1.25);
  });

  await check("The overlay stays open in fullscreen and its plus button works over the wrapper", async () => {
    await press("d");
    await expectRate(1.35);
    await expectOpen();
    for (const [id, keyboardRate] of [["player", 1.45], ["video", 1.65]]) {
      await page.mouse.move(2, 2);
      await page.locator(`#${id}`).evaluate((element) => element.requestFullscreen());
      try {
        await page.waitForFunction((target) => document.fullscreenElement?.id === target, id);
        await press("d");
        await expectRate(keyboardRate);
        await expectOpen();
        await page.waitForFunction(() => {
          const pill = document.querySelector("tempo-overlay").getBoundingClientRect();
          const video = document.querySelector("#video").getBoundingClientRect();
          return pill.left === video.left + 12 && pill.top === video.top + 12;
        }, undefined, { timeout: 1000 });
        if (id === "player") {
          const bounds = await overlay.boundingBox();
          await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
          await page.waitForFunction((initialWidth) =>
            document.querySelector("tempo-overlay").getBoundingClientRect().width > initialWidth + 50,
          bounds.width, { timeout: 1000 });
          const expanded = await overlay.boundingBox();
          await page.mouse.click(expanded.x + expanded.width - 21, expanded.y + expanded.height / 2);
          await expectRate(1.55);
        }
      } finally {
        await page.evaluate(() => document.exitFullscreen());
        await page.mouse.move(2, 2);
        await expectClosed();
      }
    }
  });

  await check("The iframe supports shortcuts and its overlay under a strict CSP", async () => {
    const frame = page.frameLocator("iframe");
    const second = frame.locator("video");
    const before = await rate();
    const frameRate = await second.evaluate((element) => element.playbackRate);
    await second.press("d");
    const expected = Math.round((frameRate + 0.1) * 100) / 100;
    const frameOverlay = frame.locator("tempo-overlay:popover-open");
    await frameOverlay.waitFor();
    assert.equal((await frameOverlay.boundingBox()).height, 32);
    assert.equal(await second.evaluate((element) => element.playbackRate), expected);
    assert.equal(await rate(), before);
  });

  await check("V flashes feedback and toggles the readout without changing speed", async () => {
    await video.focus();
    await page.mouse.move(2, 2);
    const before = await rate();
    await press("v");
    await expectOpen();
    await expectClosed();
    await video.hover({ position: { x: 200, y: 120 } });
    assert.equal(await overlay.evaluate((element) => element.matches(":popover-open")), false);
    await press("v");
    await expectOpen();
    assert.equal(await rate(), before);
  });

  await check("Saved overlay, hover buttons, light and dark popup, and 1.5× demo screenshots", async () => {
    await video.hover({ position: { x: 200, y: 120 } });
    await expectOpen();
    await sleep(200);
    await page.locator("#player").screenshot({ path: join(output, "overlay.png") });
    const bounds = await overlay.boundingBox();
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.waitForFunction((initialWidth) =>
      document.querySelector("tempo-overlay").getBoundingClientRect().width > initialWidth + 40, bounds.width);
    await sleep(180);
    await page.locator("#player").screenshot({ path: join(output, "overlay-buttons.png") });

    const popup = await context.newPage();
    try {
      await popup.setViewportSize({ width: 300, height: 620 });
      for (const colorScheme of ["light", "dark"]) {
        await popup.emulateMedia({ colorScheme });
        await popup.goto(`${extensionOrigin}/popup.html`);
        await popup.getByText("No video on this page").waitFor();
        await popup.locator("body").screenshot({ path: join(output, `popup-${colorScheme}.png`) });
      }
      await popup.emulateMedia({ colorScheme: "light" });
      await popup.goto(`${extensionOrigin}/popup.html?demo=1.5`);
      await popup.locator("#rate").getByText("1.5×").waitFor();
      assert.equal(await popup.getByRole("button", { name: "1.5×" }).getAttribute("aria-pressed"), "true");
      await popup.locator("body").screenshot({ path: join(output, "popup-demo.png") });
    } finally {
      await popup.close();
    }
  });

  await check("The popup changes one frame and sends live settings updates", async () => {
    const popup = await context.newPage();
    try {
      await page.bringToFront();
      await popup.goto(`${extensionOrigin}/popup.html`);
      const second = page.frameLocator("iframe").locator("video");
      const frameRate = await second.evaluate((element) => element.playbackRate);
      await popup.getByRole("button", { name: "2×", exact: true }).click({ timeout: 2500 });
      await expectRate(2);
      assert.equal(await second.evaluate((element) => element.playbackRate), frameRate);

      await popup.getByRole("radio", { name: "0.25", exact: true }).check();
      await popup.getByRole("button", { name: "Faster" }).click();
      await expectRate(2.25);
      await popup.getByRole("switch", { name: "Show speed on video" }).uncheck();
      await page.bringToFront();
      await expectClosed();
      await video.focus();
      await press("d");
      await expectRate(2.5);
      assert.equal(await overlay.evaluate((element) => element.matches(":popover-open")), false);

      await page.locator("#player").evaluate((element) => element.remove());
      await popup.reload();
      await popup.getByRole("button", { name: "1.25×", exact: true }).click({ timeout: 2500 });
      await popup.locator("#rate").getByText("1.25×").waitFor();
      assert.equal(await second.evaluate((element) => element.playbackRate), 1.25);
    } finally {
      await popup.close();
    }
  });

  await check("All network requests go to the test server", async () => {
    const network = requests.filter((url) => !url.startsWith(`${extensionOrigin}/`));
    assert.ok(network.length > 0, "Expected to record fixture traffic");
    for (const url of network) assert.equal(new URL(url).origin, origin, url);
    return `${network.length} local requests, 0 external`;
  });
} catch (error) {
  process.exitCode = 1;
  console.error(`FAIL Chromium setup or test page\n${error.stack}`);
} finally {
  await context?.close();
  server.close();
  await rm(session, { recursive: true, force: true });
}

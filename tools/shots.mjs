/** Dev helper: grab the title / map-select / mid-round screens for eyeballing. */
import { chromium } from "playwright";
import { serve } from "./verify.mjs";

const BASE = "/runs/verify-1234/build";
const PORT = 4319;
const server = await serve(PORT, BASE);
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on("pageerror", (e) => console.error("PAGEERROR", e.message));
await page.goto(`http://127.0.0.1:${PORT}${BASE}/`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);

const click = async (x, y) => { await page.mouse.click(x, y); await page.waitForTimeout(400); };

await page.screenshot({ path: "/tmp/shot-title.png" });

await click(640, 423);                       // CONTAINMENT
await page.screenshot({ path: "/tmp/shot-maps.png" });

await click(190, 528);                       // defend the easy map
await page.waitForTimeout(300);

// Lay a spread board beside the conduit, then run the round.
const build = async (key, x, y) => {
  await page.keyboard.press(key);
  await click(x, y);
  await page.keyboard.press("Escape");
};
await build("1", 300, 260);
await build("1", 480, 250);
await build("2", 640, 250);
await build("3", 700, 480);
await build("6", 420, 470);
await build("7", 250, 300);
await page.screenshot({ path: "/tmp/shot-build.png" });

await page.keyboard.press("Space");
await page.waitForTimeout(6000);
await page.screenshot({ path: "/tmp/shot-round.png" });

await browser.close();
server.close();
console.log("wrote /tmp/shot-{title,maps,build,round}.png");

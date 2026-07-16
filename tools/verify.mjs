/**
 * Smoke-verify the production build: serve `dist/` from a NON-ROOT sub-path (the way the
 * build is actually played back), load it in headless Chromium, and fail on any console
 * error, page error, or failed request.
 *
 *   node tools/verify.mjs
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const ROOT = new URL("../dist/", import.meta.url).pathname;
const BASE = "/runs/verify-1234/build";
const PORT = 4317;

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".wav": "audio/wav", ".json": "application/json",
  ".mid": "audio/midi", ".svg": "image/svg+xml",
};

export function serve(port = PORT, base = BASE, root = ROOT) {
  const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (!path.startsWith(base)) {
      res.writeHead(404).end("outside base");
      return;
    }
    path = path.slice(base.length) || "/";
    if (path === "/" || path === "") path = "/index.html";
    const file = join(root, normalize(path).replace(/^(\.\.[/\\])+/, ""));
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = await serve();
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => errors.push(`404/failed: ${r.url()}`));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`);
  });

  // Serve from a sub-path — a root-absolute asset URL would 404 here.
  await page.goto(`http://127.0.0.1:${PORT}${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);

  const state = await page.evaluate(() => ({
    canvas: !!document.querySelector("#stage"),
    w: document.querySelector("#stage")?.width,
    h: document.querySelector("#stage")?.height,
    boot: !!document.querySelector("#boot"),
  }));

  console.log("canvas:", JSON.stringify(state));
  if (state.boot) errors.push("boot overlay never cleared — start() did not finish");
  if (!state.canvas || !state.w) errors.push("stage canvas has no backing size");

  await browser.close();
  server.close();

  if (errors.length) {
    console.error(`\n${errors.length} problem(s):`);
    for (const e of [...new Set(errors)]) console.error("  -", e);
    process.exit(1);
  }
  console.log("\nOK — build loads clean from a sub-path with no console errors.");
}

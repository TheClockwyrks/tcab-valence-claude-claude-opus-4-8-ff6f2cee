/**
 * Capture the proof of implementation (specs/proof.md) from the PRODUCTION build.
 *
 *   npm run build && node tools/proof.mjs
 *
 * Writes exactly:
 *   proof/title.png  proof/gameplay.png  proof/game-over.png
 *   proof/systems.webm  proof/pressure.webm
 *
 * The build is served from a non-root sub-path, and the viewport is exactly the 1280x720
 * stage so every capture is framed the way the reference mockups are.
 *
 * Situations are staged through `window.__valence` — the verification handle the build
 * exposes — which drives the same simulation the player does. Nothing here fakes a
 * result: the towers really fire, the matter really decays, the bursts really play.
 */
import { chromium } from "playwright";
import { mkdir, rename, rm } from "node:fs/promises";
import { serve } from "./verify.mjs";

const BASE = "/runs/proof-0001/build";
const PORT = 4321;
const VIEW = { width: 1280, height: 720 };
const URL = `http://127.0.0.1:${PORT}${BASE}/`;

await mkdir("proof", { recursive: true });
await rm("/tmp/proof-vid", { recursive: true, force: true });
const server = await serve(PORT, BASE);
const browser = await chromium.launch({ args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });

const problems = [];
const watch = (page) => {
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
};

/** Build a spread board on the current map at the given spots. */
const BOARD_SPEC = [
  ["cleaver", 250, 200], ["cleaver", 330, 470],
  ["ionizer", 430, 205], ["ionizer", 560, 460],
  ["emitter", 520, 200], ["emitter", 150, 210],
  ["reactor", 700, 300], ["beam", 640, 480],
  ["catalyst", 350, 210], ["moderator", 460, 300],
];

async function stageBoard(page, spec = BOARD_SPEC, upgrade = true) {
  return page.evaluate(
    ({ spec, upgrade }) => {
      const app = window.__valence;
      const g = app.game;
      g.energy = 999999;
      const placed = [];
      for (const [kind, x, y] of spec) {
        // Nudge outward until a legal spot is found — placement rules still apply.
        let t = null;
        for (let r = 0; r <= 90 && !t; r += 6) {
          for (let a = 0; a < Math.PI * 2 && !t; a += Math.PI / 8) {
            const px = x + Math.cos(a) * r;
            const py = y + Math.sin(a) * r;
            if (g.canPlace(kind, px, py).ok) t = g.build(kind, px, py);
            if (r === 0) break;
          }
        }
        if (t) placed.push(kind);
        if (t && upgrade) {
          g.upgrade(t);
          g.upgrade(t, Math.random() < 0.5 ? "a" : "b");
        }
      }
      g.energy = 640;
      return placed;
    },
    { spec, upgrade },
  );
}

const boot = async (context) => {
  const page = await context.newPage();
  watch(page);
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !!window.__valence);
  await page.mouse.move(640, 690); // A gesture, so the audio context may start.
  await page.mouse.click(640, 690);
  return page;
};

// ── proof/title.png ─────────────────────────────────────────────────────────────────
{
  const ctx = await browser.newContext({ viewport: VIEW });
  const page = await boot(ctx);
  await page.mouse.move(20, 20);
  await page.waitForTimeout(1400);
  await page.screenshot({ path: "proof/title.png" });
  console.log("wrote proof/title.png");
  await ctx.close();
}

// ── proof/gameplay.png ──────────────────────────────────────────────────────────────
// A live mid-round frame on the branching map: several tower types freely placed beside
// the lanes, matter carrying more than one trait on the paths, bursts mid-flight, full HUD.
{
  const ctx = await browser.newContext({ viewport: VIEW });
  const page = await boot(ctx);
  await page.evaluate(() => window.__valence.begin("fission-fork"));
  await page.waitForTimeout(200);
  await stageBoard(page, [
    ["cleaver", 300, 190], ["cleaver", 300, 590],
    ["ionizer", 520, 190], ["ionizer", 520, 590],
    ["emitter", 150, 300], ["emitter", 150, 470],
    ["reactor", 800, 300], ["beam", 830, 480],
    ["catalyst", 560, 320], ["moderator", 560, 450],
  ]);
  // Round 16 fields the full roster: atoms, dimers, polymers, nobles, isotopes, and the
  // stacked-trait Chelate and Shroud.
  await page.evaluate(() => {
    const g = window.__valence.game;
    g.round = 16;
    g.startRound();
  });
  await page.waitForTimeout(9000);
  const traits = await page.evaluate(() => {
    const g = window.__valence.game;
    const kinds = {};
    for (const u of g.units) kinds[u.kind] = (kinds[u.kind] ?? 0) + 1;
    return { kinds, units: g.units.length, shots: g.shots.length };
  });
  console.log("  gameplay board:", JSON.stringify(traits));
  await page.screenshot({ path: "proof/gameplay.png" });
  console.log("wrote proof/gameplay.png");
  await ctx.close();
}

// ── proof/game-over.png ─────────────────────────────────────────────────────────────
// The containment-failed screen after integrity has really reached zero, with the round
// reached and the final score shown.
{
  const ctx = await browser.newContext({ viewport: VIEW });
  const page = await boot(ctx);
  await page.evaluate(() => window.__valence.begin("parallel-chambers"));
  await page.waitForTimeout(200);
  // A token board and a run's worth of score, then let a dense round overwhelm it.
  await stageBoard(page, [["emitter", 150, 300], ["ionizer", 500, 250]], false);
  await page.evaluate(() => {
    const g = window.__valence.game;
    g.round = 13;
    g.score = 14820;
    g.integrity = 9;
    g.startRound();
  });
  await page.waitForFunction(() => window.__valence.screen === "lost", { timeout: 45000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "proof/game-over.png" });
  console.log("wrote proof/game-over.png");
  await ctx.close();
}

// ── proof/systems.webm ──────────────────────────────────────────────────────────────
// The damage-type / trait model at work, staged as three beats on one lane.
{
  const ctx = await browser.newContext({
    viewport: VIEW,
    recordVideo: { dir: "/tmp/proof-vid/systems", size: VIEW },
  });
  const page = await boot(ctx);
  await page.evaluate(() => window.__valence.begin("nucleus-line"));
  await page.waitForTimeout(200);
  // Deliberate order along the first run: an ENERGY-only stretch first (so a heavy
  // visibly shrugs it off), then the kinetic Cleaver that cracks it, then strippers.
  await stageBoard(page, [
    ["ionizer", 150, 205],
    ["catalyst", 250, 210],
    ["cleaver", 340, 196],
    ["emitter", 500, 200],
    ["ionizer", 610, 210],
  ], false);
  await page.evaluate(() => {
    const g = window.__valence.game;
    g.phase = "round";
    g.queue = [];
    // A helper the beats below drive: put one unit of a kind on the lane.
    window.__spawn = (kind, dist) => {
      const u = g.makeUnit(kind, 4, 0, dist);
      g.units.push(u);
      return u;
    };
  });

  // Beat 1 — a bonded cluster chipped open into a spray of free atoms, strippers finishing.
  await page.evaluate(() => window.__spawn("polymer", 250));
  await page.waitForTimeout(5200);
  // Beat 2 — a heavy shrugging off energy, then cracked by kinetic so it decays.
  await page.evaluate(() => window.__spawn("isotope", 150));
  await page.waitForTimeout(6000);
  // Beat 3 — a detector revealing an inert unit so a tower can finish it.
  await page.evaluate(() => window.__spawn("noble", 90));
  await page.waitForTimeout(4500);

  const seen = await page.evaluate(() => window.__valence.game.score);
  console.log("  systems clip score (units neutralized):", seen);
  await ctx.close();
  console.log("wrote proof/systems.webm");
}

// ── proof/pressure.webm ─────────────────────────────────────────────────────────────
// Late-round pressure: the Round-20 milestone with the Macromass fragmenting, integrity
// dropping on leaks, and the low-integrity alert showing.
{
  const ctx = await browser.newContext({
    viewport: VIEW,
    recordVideo: { dir: "/tmp/proof-vid/pressure", size: VIEW },
  });
  const page = await boot(ctx);
  await page.evaluate(() => window.__valence.begin("fission-fork"));
  await page.waitForTimeout(200);
  await stageBoard(page, [
    ["cleaver", 300, 190], ["ionizer", 520, 190],
    ["cleaver", 300, 590], ["ionizer", 520, 590],
    ["reactor", 800, 300], ["beam", 830, 480],
    ["catalyst", 560, 320], ["moderator", 560, 450],
  ]);
  await page.evaluate(() => {
    const g = window.__valence.game;
    g.round = 20;
    g.integrity = 24; // Under 30% — the low-integrity alert is live.
    g.score = 41260;
    g.startRound();
  });
  await page.waitForTimeout(15500);
  const st = await page.evaluate(() => {
    const g = window.__valence.game;
    return { integrity: Math.ceil(g.integrity), boss: g.units.filter((u) => u.kind === "macromass").map((u) => `${Math.ceil(u.shells)}/${u.shellsMax} shed ${u.decayIndex}/${u.chain.length}`), units: g.units.length };
  });
  console.log("  pressure clip:", JSON.stringify(st));
  await ctx.close();
  console.log("wrote proof/pressure.webm");
}

await browser.close();
server.close();

// Playwright names videos by an internal id; move each to its fixed proof/ path.
for (const [dir, out] of [["systems", "proof/systems.webm"], ["pressure", "proof/pressure.webm"]]) {
  const { readdir } = await import("node:fs/promises");
  const files = await readdir(`/tmp/proof-vid/${dir}`);
  const webm = files.find((f) => f.endsWith(".webm"));
  if (!webm) {
    problems.push(`no video recorded for ${dir}`);
    continue;
  }
  await rm(out, { force: true });
  await rename(`/tmp/proof-vid/${dir}/${webm}`, out);
}

const { stat } = await import("node:fs/promises");
for (const f of ["proof/title.png", "proof/gameplay.png", "proof/game-over.png", "proof/systems.webm", "proof/pressure.webm"]) {
  try {
    const s = await stat(f);
    console.log(`  ${f}  ${(s.size / 1024).toFixed(0)} kB`);
    if (s.size < 4096) problems.push(`${f} is suspiciously small (${s.size} bytes)`);
  } catch {
    problems.push(`${f} is MISSING`);
  }
}

if (problems.length) {
  console.error("\nPROBLEMS:");
  for (const p of [...new Set(problems)]) console.error("  -", p);
  process.exit(1);
}
console.log("\nAll five proof artifacts captured.");

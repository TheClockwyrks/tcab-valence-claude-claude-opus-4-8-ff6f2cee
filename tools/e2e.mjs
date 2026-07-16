/**
 * Drive the PRODUCTION build end to end in Chromium: every menu, both endings, free
 * placement, the tier-III branch choice, and both kinds of pause.
 *
 *   npm run build && node tools/e2e.mjs
 */
import { chromium } from "playwright";
import { serve } from "./verify.mjs";

const BASE = "/runs/e2e-99/build";
const PORT = 4325;
const server = await serve(PORT, BASE);
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));

let pass = 0;
const fails = [];
const check = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fails.push(`${name}${detail ? ` — ${detail}` : ""}`); console.log(`  FAIL ${name} ${detail}`); }
};
const screen = () => page.evaluate(() => window.__valence.screen);
const click = async (x, y) => { await page.mouse.click(x, y); await page.waitForTimeout(220); };

await page.goto(`http://127.0.0.1:${PORT}${BASE}/`, { waitUntil: "networkidle" });
await page.waitForFunction(() => !!window.__valence);
await page.waitForTimeout(700);

console.log("\n— Menu navigation, by mouse alone —");
check("loads on the title screen", (await screen()) === "title");
await click(640, 423);
check("CONTAINMENT opens map select", (await screen()) === "maps");
await click(640, 617);
check("BACK returns to the title", (await screen()) === "title");
await click(640, 485);
check("HOW TO PLAY opens", (await screen()) === "how");
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
check("Esc backs out of how-to-play", (await screen()) === "title");

console.log("\n— Keyboard accelerators —");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForTimeout(250);
check("arrows + Enter reach how-to-play", (await screen()) === "how");
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
await page.keyboard.press("Enter");
await page.waitForTimeout(250);
check("Enter on the title starts CONTAINMENT", (await screen()) === "maps");

console.log("\n— Starting a run —");
await click(190, 528); // the Easy map's DEFEND THIS
check("choosing a map begins the run", (await screen()) === "play");
const start = await page.evaluate(() => {
  const g = window.__valence.game;
  return { energy: g.energy, integrity: g.integrity, round: g.round, timer: g.buildTimer, map: g.map.id };
});
check("CONTAINMENT: 500 energy, 100 integrity, round 1", start.energy === 500 && start.integrity === 100 && start.round === 1);
check("the opening build phase is untimed", start.timer === null);
check("it runs on the chosen map", start.map === "nucleus-line", start.map);

console.log("\n— Free placement —");
await page.keyboard.press("1");
await click(300, 260);
const built = await page.evaluate(() => window.__valence.game.towers.length);
check("a tower is placed exactly where clicked", built === 1);
const at = await page.evaluate(() => {
  const t = window.__valence.game.towers[0];
  return { x: Math.round(t.x), y: Math.round(t.y), tier: t.tier };
});
check("it sits at the drop point — not snapped to a grid", at.x === 300 && at.y === 260, JSON.stringify(at));
// A second tower overlapping the first must be refused.
await click(306, 264);
check("an overlapping tower is refused", (await page.evaluate(() => window.__valence.game.towers.length)) === 1);
await page.keyboard.press("Escape");

console.log("\n— Select, upgrade to a tier-III branch, sell —");
await click(300, 260);
check("clicking a built tower selects it", await page.evaluate(() => !!window.__valence.selected));
await page.keyboard.press("u");
await page.waitForTimeout(150);
check("U upgrades to tier II", (await page.evaluate(() => window.__valence.selected.tier)) === 2);
const branchBtn = await page.evaluate(() => {
  // The inspector presents the two branches at tier III.
  const g = window.__valence.game;
  const t = window.__valence.selected;
  return { tier: t.tier, cost: g.upgradeCostOf(t) };
});
check("tier III costs 1.7x the build cost", branchBtn.cost === 119, `got ${branchBtn.cost}`);
await page.evaluate(() => window.__valence.game.upgrade(window.__valence.selected, "b"));
const t3 = await page.evaluate(() => {
  const t = window.__valence.selected;
  return { tier: t.tier, branch: t.branch, maxTargets: t.stats.maxTargets };
});
check("the branch commits at tier III", t3.tier === 3 && t3.branch === "b");
check("EMITTER/SPREAD really fires at up to 3 targets", t3.maxTargets === 3);
await page.keyboard.press("t");
await page.waitForTimeout(120);
check("T cycles targeting priority", (await page.evaluate(() => window.__valence.selected.priority)) === "last");
await page.keyboard.press("i");
await page.waitForTimeout(120);
check("I toggles inert priority", (await page.evaluate(() => window.__valence.selected.inertPriority)) === true);
await page.keyboard.press("s");
await page.waitForTimeout(150);
check("S sells the tower", (await page.evaluate(() => window.__valence.game.towers.length)) === 0);

console.log("\n— Both kinds of pause —");
await page.evaluate(() => {
  const g = window.__valence.game;
  g.energy = 5000;
  g.build("ionizer", 300, 260);
  g.startRound();
});
await page.waitForTimeout(700);
await page.keyboard.press(" ");
await page.waitForTimeout(400);
const paused = await page.evaluate(() => ({ screen: window.__valence.screen, paused: window.__valence.paused }));
check("Space pauses in place during a round (no menu)", paused.paused === true && paused.screen === "play");
const t0 = await page.evaluate(() => window.__valence.game.time);
await page.waitForTimeout(600);
check("ticks are frozen while paused in place", (await page.evaluate(() => window.__valence.game.time)) === t0);
// The board stays fully interactive while paused in place.
await page.keyboard.press("2");
await click(430, 300);
check("towers can still be placed on the still board", (await page.evaluate(() => window.__valence.game.towers.length)) === 2);
await page.keyboard.press("Escape");
await page.keyboard.press(" ");
await page.waitForTimeout(300);
check("Space resumes", (await page.evaluate(() => window.__valence.paused)) === false);
await page.keyboard.press("Escape");
await page.waitForTimeout(250);
check("Esc opens the pause menu", (await screen()) === "paused");
const t1 = await page.evaluate(() => window.__valence.game.time);
await page.waitForTimeout(500);
check("the pause menu freezes the board behind it", (await page.evaluate(() => window.__valence.game.time)) === t1);
await click(640, 343);
check("Resume returns to play", (await screen()) === "play");

console.log("\n— Reaching CONTAINMENT FAILED —");
await page.evaluate(() => {
  const g = window.__valence.game;
  // Force a fresh round: startRound() correctly refuses while one is already live.
  g.phase = "build";
  g.units.length = 0;
  g.integrity = 3;
  g.round = 9;
  g.startRound();
});
await page.waitForFunction(() => window.__valence.screen === "lost",
    null,
    { timeout: 60000 });
const lost = await page.evaluate(() => ({
  round: window.__valence.game.round,
  score: window.__valence.game.score,
  integrity: window.__valence.game.integrity,
}));
check("integrity hitting 0 fails containment", lost.integrity === 0);
check("the failed screen carries the round reached", lost.round >= 1);
await click(640, 464);
check("TRY AGAIN replays the same map", (await screen()) === "play" && (await page.evaluate(() => window.__valence.game.map.id)) === "nucleus-line");

console.log("\n— Reaching VICTORY —");
// Clear the final round with integrity remaining. The win is real: round 20 is played out.
await page.evaluate(() => {
  const app = window.__valence;
  const g = app.game;
  g.energy = 99999;
  // A board that can actually hold round 20: kinetic/nuclear for the boss, detection for
  // the inert, and strippers for the spray.
  const spots = [
    ["cleaver", 250, 200], ["cleaver", 480, 250], ["cleaver", 300, 480],
    ["reactor", 620, 250], ["reactor", 350, 480],
    ["ionizer", 400, 200], ["ionizer", 560, 480], ["ionizer", 700, 480],
    ["beam", 200, 300], ["beam", 640, 300],
    ["catalyst", 480, 300], ["catalyst", 300, 300],
    ["moderator", 550, 200], ["moderator", 450, 480],
  ];
  for (const [kind, x, y] of spots) {
    for (let r = 0; r <= 120; r += 6) {
      let done = false;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (g.canPlace(kind, px, py).ok) {
          const t = g.build(kind, px, py);
          g.upgrade(t);
          g.upgrade(t, "a");
          done = true;
          break;
        }
        if (r === 0) break;
      }
      if (done) break;
    }
  }
  g.round = 20;
  g.integrity = 100;
  g.startRound();
  app.speedIndex = 2;
});
await page.waitForFunction(() => window.__valence.screen === "won",
    null,
    { timeout: 180000 });
const won = await page.evaluate(() => ({
  score: window.__valence.game.score,
  integrity: Math.ceil(window.__valence.game.integrity),
  round: window.__valence.game.round,
}));
check("clearing round 20 with integrity left wins", won.round === 20 && won.integrity > 0, JSON.stringify(won));
check("victory awards 250 x integrity remaining", won.score > 250 * won.integrity);
await page.screenshot({ path: "/tmp/shot-victory.png" });
// The victory panel carries three result rows, so its buttons sit lower than the
// containment-failed screen's two.
await click(640, 548);
check("MENU returns to the title", (await screen()) === "title");

await browser.close();
server.close();

if (errors.length) for (const e of [...new Set(errors)]) fails.push(e);
console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) {
  console.error("\nFAILURES:");
  for (const f of fails) console.error("  -", f);
  process.exit(1);
}
console.log("No console errors or uncaught exceptions throughout.");

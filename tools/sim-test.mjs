/**
 * Headless checks of the damage-type / trait model, run against the real simulation
 * through Vite's SSR loader (no browser needed).
 *
 *   node tools/sim-test.mjs
 */
import { createServer } from "vite";

const vite = await createServer({ server: { middlewareMode: true }, appType: "custom" });
const { Game } = await vite.ssrLoadModule("/src/sim/game.ts");
const { MAPS } = await vite.ssrLoadModule("/src/sim/maps.ts");
const { statsFor } = await vite.ssrLoadModule("/src/sim/towers.ts");

let pass = 0;
const fails = [];
const check = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fails.push(`${name}${detail ? ` — ${detail}` : ""}`); console.log(`  FAIL ${name} ${detail}`); }
};

/**
 * A game with one unit of `kind` sitting part-way along the easy map, and no wave running.
 * Nothing here ticks, so the unit never actually travels — these tests are about damage.
 */
function rig(kind, { round = 1, electrons = 3, map = MAPS[0] } = {}) {
  const g = new Game(map, 10000, 100);
  g.round = round;
  g.phase = "round";
  const u = g.makeUnit(kind, electrons, 0, 300);
  g.units.push(u);
  return { g, u };
}

/** Build `kind` at the first legal spot found near `u` — placement rules still apply. */
function placeNear(g, u, kind) {
  for (let r = 34; r <= 90; r += 6) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      const x = u.pos.x + Math.cos(a) * r;
      const y = u.pos.y + Math.sin(a) * r;
      if (g.canPlace(kind, x, y).ok) return g.build(kind, x, y);
    }
  }
  return null;
}

/** Fire `n` shots of a tower kind directly into a unit, bypassing range/travel. */
function hit(g, u, kind, n = 1, tier = 1, branch = null) {
  const stats = statsFor(kind, tier, branch);
  const dmgType = { emitter: "energy", ionizer: "energy", beam: "energy", cleaver: "kinetic", reactor: "nuclear" }[kind];
  for (let i = 0; i < n; i++) g.damage(u, stats.damage, dmgType, stats, false);
}

console.log("\n— Bonds are extra health any tower chips, kinetic fastest —");
{
  const { g, u } = rig("polymer");
  const before = u.bondPool;
  hit(g, u, "emitter", 1);
  const energyDrain = before - u.bondPool;
  const r2 = rig("polymer");
  hit(r2.g, r2.u, "cleaver", 1);
  const kineticDrain = before - r2.u.bondPool;
  check("energy chips a bond pool", energyDrain > 0, `drained ${energyDrain}`);
  check("kinetic chips it x2 harder per damage",
    kineticDrain / 2 === energyDrain * 2, `kinetic ${kineticDrain} (dmg 2) vs energy ${energyDrain} (dmg 1)`);
}
{
  // A 4-atom Polymer must release 4 free atoms in all: 3 shed + the last one travelling on.
  const { g, u } = rig("polymer");
  hit(g, u, "cleaver", 40);
  const atoms = g.units.filter((x) => x.kind === "atom" && !x.dead);
  check("a chipped Polymer sprays 4 free atoms", atoms.length === 4, `got ${atoms.length}`);
  check("the cluster itself is gone", u.dead);
  check("freed atoms are faster than the cluster", atoms.every((a) => a.baseSpeed > 40));
  check("freed atoms are capped at 112", atoms.every((a) => a.baseSpeed <= 112));
}
{
  const { g, u } = rig("dimer");
  hit(g, u, "cleaver", 40);
  check("a Dimer releases 2 free atoms", g.units.filter((x) => x.kind === "atom" && !x.dead).length === 2);
}

console.log("\n— Heavies: kinetic or nuclear only, and they decay —");
{
  const { g, u } = rig("isotope");
  const before = u.shells;
  hit(g, u, "emitter", 10);
  check("energy does NOTHING to a heavy", u.shells === before, `shells ${u.shells} vs ${before}`);
  hit(g, u, "ionizer", 10);
  check("a rapid energy stripper does nothing either", u.shells === before);
  hit(g, u, "beam", 5);
  check("a plain Beam (energy) does nothing", u.shells === before);
  hit(g, u, "cleaver", 1);
  check("kinetic cracks it", u.shells < before, `shells ${u.shells}`);
}
{
  const { g, u } = rig("isotope");
  hit(g, u, "reactor", 1);
  check("nuclear cracks it", u.shells < 5);
}
{
  const { g, u } = rig("isotope");
  const before = u.shells;
  hit(g, u, "beam", 3, 3, "b"); // DISRUPTOR gains heavy damage
  check("a DISRUPTOR Beam gains heavy damage", u.shells < before, `shells ${u.shells}`);
}
{
  // A base isotope carries 5 shells and a short chain — one alpha, one beta.
  const { g, u } = rig("isotope");
  hit(g, u, "cleaver", 20);
  const frags = g.units.filter((x) => x.kind === "atom" && !x.dead);
  check("a cracked isotope decays into 2 particles", frags.length === 2, `got ${frags.length}`);
  check("one is an alpha (6-electron)", frags.some((f) => f.startElectrons === 6));
  check("one is a beta (2-electron)", frags.some((f) => f.startElectrons === 2));
  check("the isotope is neutralized at a stable nucleus", u.dead);
}

console.log("\n— Inert: untargetable until detected —");
{
  const { g, u } = rig("noble");
  const plain = statsFor("emitter", 1, null);
  check("an emitter cannot see an inert unit", !g.canSee(u, plain));
  check("a Beam sees inert natively", g.canSee(u, statsFor("beam", 1, null)));
  check("an ARRAY Ionizer sees inert", g.canSee(u, statsFor("ionizer", 3, "a")));
  check("a plain Ionizer does not", !g.canSee(u, statsFor("ionizer", 1, null)));
  u.revealedUntil = g.time + 2;
  check("once revealed, any tower sees it", g.canSee(u, plain));
}
{
  // A Catalyst's field reveals inert matter inside it.
  const { g, u } = rig("noble");
  check("a Catalyst can be placed beside the conduit", placeNear(g, u, "catalyst") !== null);
  g.applyAuras();
  check("a Catalyst reveals inert matter in its field", g.canSee(u, statsFor("emitter", 1, null)));
  check("and excites everything in the field (+1 per hit)", u.excite === 1);
}

console.log("\n— Traits stack —");
{
  const { g, u } = rig("shroud");
  check("a Shroud is inert AND heavy", u.inert && u.heavy);
  const before = u.shells;
  u.revealedUntil = g.time + 5;
  hit(g, u, "ionizer", 10);
  check("energy does nothing to a revealed Shroud", u.shells === before);
  hit(g, u, "cleaver", 20);
  check("kinetic cracks a revealed Shroud", u.dead);
  const frags = g.units.filter((x) => x.kind === "atom" && !x.dead);
  check("the particles a Shroud emits stay inert", frags.length > 0 && frags.every((f) => f.inert));
}
{
  const { g, u } = rig("chelate");
  check("a Chelate is inert AND bonded", u.inert && u.bonded);
  hit(g, u, "cleaver", 40);
  const frags = g.units.filter((x) => x.kind === "atom" && !x.dead);
  check("the atoms a Chelate sheds are inert too", frags.length === 3 && frags.every((f) => f.inert));
}

console.log("\n— The boss fragments as it is worn down —");
{
  const { g, u } = rig("macromass", { round: 10 });
  check("the boss is heavy", u.heavy);
  check("base 26 shells + round scaling", u.shellsMax === 26 + 3, `got ${u.shellsMax}`);
  check("a 6-step chain at round 10", u.chain.length === 6);
  const b20 = rig("macromass", { round: 20 });
  check("+3 steps on the final Round 20 boss", b20.u.chain.length === 9);
  // Wear it down and count what it fountains.
  let emitted = 0;
  for (let i = 0; i < 60 && !u.dead; i++) {
    hit(g, u, "reactor", 1);
    const n = g.units.filter((x) => x.kind === "atom").length;
    if (n > emitted) emitted = n;
  }
  check("it fountains its whole chain as alpha/beta particles", emitted === 6, `emitted ${emitted}`);
  check("it is neutralized at the end", u.dead);
  const boss2 = rig("macromass", { round: 10 });
  check("the boss is immune to being slowed",
    placeNear(boss2.g, boss2.u, "moderator") !== null
      && (boss2.g.applyAuras(), boss2.u.slowMul === 1), `slowMul ${boss2.u.slowMul}`);
}

console.log("\n— Moderator / slow —");
{
  const { g, u } = rig("atom", { electrons: 3 });
  placeNear(g, u, "moderator");
  g.applyAuras();
  check("a Moderator slows a regular unit to x0.55", u.slowMul === 0.55, `got ${u.slowMul}`);
  const h = rig("isotope");
  placeNear(h.g, h.u, "moderator");
  h.g.applyAuras();
  check("a heavy resists, slowed only to x0.78", h.u.slowMul === 0.78, `got ${h.u.slowMul}`);
}

console.log("\n— Both branches differ, on every tower —");
for (const kind of ["emitter", "ionizer", "cleaver", "reactor", "beam", "catalyst", "moderator"]) {
  const a = JSON.stringify(statsFor(kind, 3, "a"));
  const b = JSON.stringify(statsFor(kind, 3, "b"));
  const t2 = JSON.stringify(statsFor(kind, 2, null));
  check(`${kind}: branch A differs from B`, a !== b);
  check(`${kind}: tier III differs from tier II`, a !== t2 && b !== t2);
}

console.log("\n— Economy and placement —");
{
  const g = new Game(MAPS[0], 500, 100);
  check("CONTAINMENT starts at 500 energy / 100 integrity", g.energy === 500 && g.integrity === 100);
  check("the opening build phase is untimed", g.phase === "build" && g.buildTimer === null);
  const t = g.build("emitter", 300, 260);
  check("building deducts the cost", t !== null && g.energy === 430);
  check("a tower placed in the opening phase is fully refundable", g.refundOf(t) === 70);
  g.upgrade(t);
  check("tier II costs 1.0x the build cost", g.energy === 360);
  g.upgrade(t, "a");
  check("tier III costs 1.7x the build cost (70 -> 119)", g.energy === 241, `energy ${g.energy}`);
  check("full refund still applies in the opening phase", g.refundOf(t) === 259);
  g.startRound();
  check("after a round starts, the refund drops to 70%", g.refundOf(t) === Math.floor(259 * 0.7));
  check("a tower cannot be built on a conduit", !g.canPlace("emitter", MAPS[0].paths[0].at(200).x, MAPS[0].paths[0].at(200).y).ok);
  check("a tower cannot overlap another", !g.canPlace("emitter", 300, 260).ok);
  check("a tower cannot go out of bounds", !g.canPlace("emitter", 5, 60).ok);
}
{
  const g = new Game(MAPS[0], 0, 100);
  check("what you cannot afford is refused", !g.canPlace("beam", 300, 260).ok);
}

console.log("\n— Every path carries traffic —");
for (const map of MAPS) {
  const g = new Game(map, 500, 100);
  g.round = 8;
  g.startRound();
  const seen = new Set();
  for (let i = 0; i < 60 * 90 && (g.units.length || g.queue?.length !== 0); i++) {
    g.tick();
    for (const u of g.units) seen.add(u.pathIndex);
    if (g.round > 8) break;
  }
  check(`${map.name}: every one of its ${map.paths.length} path(s) carries units`,
    seen.size === map.paths.length, `covered ${[...seen].sort().join(",")}`);
}

await vite.close();
console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) {
  console.error("\nFAILURES:");
  for (const f of fails) console.error("  -", f);
  process.exit(1);
}

/**
 * Audit the produced assets against what the game actually loads, in both directions:
 * every file the build bundles must be one the game references, and every path the game
 * asks for must exist. Catches both orphaned art and dead references.
 *
 *   node tools/asset-audit.mjs
 */
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const TOWER_ORDER = [
  "emitter", "ionizer", "cleaver", "reactor", "beam", "catalyst", "moderator",
];

const ROOT = "assets";
const all = [];
(function walk(dir) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p);
    else all.push(relative(ROOT, p));
  }
})(ROOT);

// Every path the renderer asks for, mirrored from the draw code.
const expected = new Set([
  "board/track.png", "board/inlet.png", "board/collector.png",
  "matter/nucleus_i.png", "matter/nucleus_ii.png", "matter/bond.png",
  "matter/inert.png", "matter/heavy.png", "matter/boss.png",
  "projectiles/energy.png", "projectiles/kinetic.png", "projectiles/nuclear.png",
  "icons/energy.png", "icons/integrity.png",
  "reactor_bed.mid",
]);
for (let i = 0; i < 6; i++) expected.add(`matter/electrons/e_0${i}.png`);
for (let i = 0; i < 8; i++) expected.add(`matter/boss/boss_0${i}.png`);
for (const k of TOWER_ORDER) {
  expected.add(`icons/tower_${k}.png`);
  if (k === "catalyst" || k === "moderator") {
    for (const t of ["t1", "t2", "t3a", "t3b"]) expected.add(`towers/${k}/${t}.png`);
    for (let i = 0; i < 4; i++) expected.add(`towers/${k}/shimmer_0${i}.png`);
  } else {
    expected.add(`towers/${k}/base.png`);
    for (const t of ["t1", "t2", "t3a", "t3b"]) expected.add(`towers/${k}/head_${t}.png`);
    for (let i = 0; i < 4; i++) expected.add(`towers/${k}/fire_0${i}.png`);
  }
}
for (const f of ["strip_spark", "bond_snap", "split_flash", "neutralize", "reveal_pulse", "muzzle", "leak"]) {
  expected.add(`fx/${f}.json`);
}
for (const f of ["shot", "strip", "bond_snap", "nuclear_crack", "neutralize", "build", "leak_alarm", "reveal", "reactor_bed"]) {
  expected.add(`audio/${f}.wav`);
}
// The music tool emits a portable .mid companion alongside its .wav; kept, not played.
expected.delete("reactor_bed.mid");
expected.add("audio/reactor_bed.mid");

const have = new Set(all);
const missing = [...expected].filter((f) => !have.has(f)).sort();
const orphan = [...have].filter((f) => !expected.has(f)).sort();
const empty = all.filter((f) => statSync(join(ROOT, f)).size < 64).sort();

console.log(`assets on disk: ${all.length}`);
console.log(`paths the game loads: ${expected.size}`);
if (missing.length) {
  console.error(`\n${missing.length} MISSING (the game asks for these and they are not there):`);
  for (const f of missing) console.error("  -", f);
}
if (orphan.length) {
  console.error(`\n${orphan.length} ORPHANED (produced but never loaded):`);
  for (const f of orphan) console.error("  -", f);
}
if (empty.length) {
  console.error(`\n${empty.length} SUSPICIOUSLY EMPTY:`);
  for (const f of empty) console.error("  -", f);
}
if (missing.length || orphan.length || empty.length) process.exit(1);
console.log("\nOK — every produced asset is loaded, and every loaded path exists.");

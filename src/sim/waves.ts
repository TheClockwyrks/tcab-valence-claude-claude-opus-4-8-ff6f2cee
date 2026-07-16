/**
 * Wave composition (specs/matter.md, specs/flow.md): what each of the 20 rounds fields,
 * when it spawns, and which path each unit is assigned to.
 *
 * Rounds are composed so no single tower or damage type answers everything: the electron
 * ramp grows regular atoms, bonded clusters teach that bonds are chippable-by-anything,
 * nobles force detection, isotopes force kinetic/nuclear, and the combos arrive in the
 * back third to force layered answers.
 */
import type { MatterKind } from "./matter";
import { electronWindow } from "./matter";
import type { Rng } from "../core/rng";

export const TOTAL_ROUNDS = 20;
/** The final round and the midpoint round each field a Macromass boss. */
export const MILESTONE_ROUNDS = [10, 20];

export interface SpawnSpec {
  kind: MatterKind;
  /** Regular atoms and nobles carry an electron count; other kinds ignore it. */
  electrons: number;
  /** Seconds after the round starts. */
  at: number;
  pathIndex: number;
}

/** The round a type first appears in. */
const DEBUT: Partial<Record<MatterKind, number>> = {
  dimer: 3,
  noble: 5,
  polymer: 6,
  isotope: 7,
  chelate: 14,
  shroud: 15,
};

/** Relative weight of each non-atom type once it has debuted; atoms take the remainder. */
function weights(round: number): { kind: MatterKind; w: number }[] {
  const out: { kind: MatterKind; w: number }[] = [];
  const add = (kind: MatterKind, w: number) => {
    const debut = DEBUT[kind];
    if (debut !== undefined && round >= debut) out.push({ kind, w });
  };
  add("dimer", 14 + Math.min(10, (round - 3) * 1.2));
  add("polymer", 8 + Math.min(10, (round - 6) * 1.0));
  add("noble", 8 + Math.min(10, (round - 5) * 0.8));
  add("isotope", 9 + Math.min(12, (round - 7) * 1.1));
  add("chelate", 10 + (round - 14) * 1.4);
  add("shroud", 9 + (round - 15) * 1.4);
  return out;
}

/** Units in the round: `round(8 + 2r)`, with the back third denser still. */
export function unitCount(round: number): number {
  const base = Math.round(8 + 2 * round);
  return Math.round(base * (round >= 14 ? 1.35 : 1));
}

/**
 * Build a round's full spawn schedule. Units are distributed across the map's paths
 * **round-robin**, so every path always carries traffic and each must be defended — a wave
 * is never funnelled onto one path (specs/board.md).
 */
export function buildWave(round: number, pathCount: number, rng: Rng): SpawnSpec[] {
  const specs: SpawnSpec[] = [];
  const n = unitCount(round);
  const table = weights(round);
  const totalW = table.reduce((s, e) => s + e.w, 0);
  // Atoms stay the bulk of every round; the specials take a growing minority share.
  const specialShare = Math.min(0.55, 0.1 + round * 0.022);
  const [lo, hi] = electronWindow(round);

  // A round is a timed sequence: a steady stream that tightens as the rounds escalate.
  const gap = Math.max(0.34, 1.05 - round * 0.025);
  let t = 0.4;
  let robin = 0;

  for (let i = 0; i < n; i++) {
    let kind: MatterKind = "atom";
    if (table.length && rng.next() < specialShare) {
      let r = rng.next() * totalW;
      for (const e of table) {
        r -= e.w;
        if (r <= 0) { kind = e.kind; break; }
      }
    }
    // Pick each atom's size from the round's window, weighted toward the top so waves
    // escalate even when they are "just atoms".
    const electrons = lo + Math.floor(Math.pow(rng.next(), 0.6) * (hi - lo + 1));
    specs.push({
      kind,
      electrons: Math.min(hi, electrons),
      at: t,
      pathIndex: robin % pathCount,
    });
    robin++;
    t += gap * (0.7 + rng.next() * 0.6);
  }

  if (MILESTONE_ROUNDS.includes(round)) {
    // The boss anchors the round amid the wave, and is placed on its own path in the
    // rotation so it never displaces a lane's traffic.
    specs.push({
      kind: "macromass",
      electrons: 0,
      at: t * 0.45,
      pathIndex: robin % pathCount,
    });
  }

  specs.sort((a, b) => a.at - b.at);
  return specs;
}

/** The distinct types a round will field — the next-round preview (specs/board.md). */
export function previewKinds(round: number): MatterKind[] {
  const out: MatterKind[] = ["atom"];
  for (const { kind } of weights(round)) out.push(kind);
  if (MILESTONE_ROUNDS.includes(round)) out.push("macromass");
  return out;
}

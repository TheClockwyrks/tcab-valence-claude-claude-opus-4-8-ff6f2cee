/**
 * The matter you defend against (specs/matter.md): hit points, the three damage types,
 * and the three stackable traits.
 *
 * The Round-1 stat numbers here are the fixed base values from the spec. Per-round
 * scaling lives in `scaleFor` and follows specs/flow.md's reference formulas.
 */

export type DamageType = "energy" | "kinetic" | "nuclear";
export type Trait = "bonded" | "heavy" | "inert";

export type MatterKind =
  | "atom"
  | "dimer"
  | "polymer"
  | "noble"
  | "isotope"
  | "chelate"
  | "shroud"
  | "macromass";

export interface MatterDef {
  kind: MatterKind;
  name: string;
  traits: Trait[];
  /** What this type asks of the board, in words — for the next-round preview. */
  asks: string;
  speed: number;
  /** Fixed energy bounty; regular atoms and nobles override per their electron count. */
  energy: number;
  /** Fixed integrity cost on leak; atoms/nobles leak their *remaining* electrons. */
  leak: number;
  /** Round-1 structure: electrons for atom-likes, shells for heavies. */
  structure: number;
  /** Bonded clusters only: atom count and the Round-1 outer bond-integrity pool. */
  atoms?: number;
  bond?: number;
  /** Heavies only: the fixed decay chain shed one particle per decay step. */
  chain?: ("alpha" | "beta")[];
}

export const MATTER: Record<MatterKind, MatterDef> = {
  atom: {
    kind: "atom", name: "ATOM", traits: [], asks: "any damage",
    speed: 0, energy: 0, leak: 0, structure: 0,
  },
  dimer: {
    kind: "dimer", name: "DIMER", traits: ["bonded"], asks: "chip bonds — kinetic best",
    speed: 50, energy: 5, leak: 1, structure: 0, atoms: 2, bond: 4,
  },
  polymer: {
    kind: "polymer", name: "POLYMER", traits: ["bonded"], asks: "chip a big bond pool → a spray",
    speed: 40, energy: 10, leak: 2, structure: 0, atoms: 4, bond: 10,
  },
  noble: {
    kind: "noble", name: "NOBLE", traits: ["inert"], asks: "detect, then any damage",
    speed: 60, energy: 6, leak: 0, structure: 3,
  },
  isotope: {
    kind: "isotope", name: "ISOTOPE", traits: ["heavy"], asks: "kinetic or nuclear — it decays",
    speed: 36, energy: 12, leak: 3, structure: 5, chain: ["alpha", "beta"],
  },
  chelate: {
    kind: "chelate", name: "CHELATE", traits: ["inert", "bonded"], asks: "detect, THEN chip bonds",
    speed: 48, energy: 12, leak: 2, structure: 0, atoms: 3, bond: 8,
  },
  shroud: {
    kind: "shroud", name: "SHROUD", traits: ["inert", "heavy"], asks: "detect AND kinetic/nuclear",
    speed: 40, energy: 16, leak: 3, structure: 5, chain: ["alpha", "beta"],
  },
  macromass: {
    kind: "macromass", name: "MACROMASS", traits: ["heavy"], asks: "a kinetic/nuclear line + cleanup",
    speed: 28, energy: 140, leak: 12, structure: 26,
  },
};

/** A regular atom's speed: fewer electrons → lighter and faster (44…112 over 6…1). */
export const atomSpeed = (electrons: number): number => 112 - (electrons - 1) * 13.6;

/** A regular atom's bounty rises with its starting electron count (2…8 over 1…6). */
export const atomEnergy = (electrons: number): number => Math.round(2 + (electrons - 1) * 1.2);

/** Alpha decay yields a full 6-electron atom; beta a light 2-electron one. */
export const PARTICLE_ELECTRONS = { alpha: 6, beta: 2 } as const;

/** The reference scaling step: `base + floor((r - 1) / 3)` (specs/flow.md). */
export const scaleStep = (round: number): number => Math.floor((round - 1) / 3);

/**
 * The electron ramp (specs/matter.md, specs/flow.md): each round fields atoms from a size
 * window that shifts up and drops its tiny sizes, from `1`–`2` early to the full `6` late.
 */
export function electronWindow(round: number): [number, number] {
  const lo = Math.min(5, 1 + Math.floor((round - 1) / 5));
  const hi = Math.min(6, 2 + Math.floor((round - 1) / 4));
  return [lo, Math.max(lo, hi)];
}

/** A freed bonded atom is an ordinary atom whose electron count also climbs, capped at 6. */
export const freedAtomElectrons = (round: number): number =>
  Math.min(6, 2 + Math.floor((round - 1) / 4));

/** The boss's decay chain: 6 steps alternating beta/alpha, +3 on the final Round 20 boss. */
export function bossChain(round: number): ("alpha" | "beta")[] {
  const steps = 6 + (round >= 20 ? 3 : 0);
  return Array.from({ length: steps }, (_, i) => (i % 2 === 0 ? "beta" : "alpha"));
}

/** Whether a damage type can reach a unit at all — energy cannot touch a heavy. */
export const canReach = (dmg: DamageType, heavy: boolean): boolean => !heavy || dmg !== "energy";

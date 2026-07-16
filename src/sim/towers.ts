/**
 * The seven towers (specs/towers.md). Every damage tower is generally useful; the special
 * capabilities are shared, not owned — heavies answer to any kinetic/nuclear tower, bonds
 * to any tower at all, and detection comes from four separate sources.
 *
 * The stat numbers here are the fixed values from the spec.
 */
import type { DamageType } from "./matter";

export type TowerKind =
  | "emitter" | "ionizer" | "cleaver" | "reactor" | "beam" | "catalyst" | "moderator";

export type Branch = "a" | "b";

export type Priority = "first" | "last" | "nearest" | "farthest" | "strongest" | "weakest";

export const PRIORITIES: Priority[] = [
  "first", "last", "nearest", "farthest", "strongest", "weakest",
];

export interface BranchDef {
  id: Branch;
  name: string;
  desc: string;
}

export interface TowerDef {
  kind: TowerKind;
  name: string;
  /** Support towers are auras: no target, no projectile, no rotation. */
  support: boolean;
  damageType?: DamageType;
  cost: number;
  range: number;
  /** Shots per second (damage towers only). */
  rate?: number;
  /** Shells removed per shot (damage towers only). */
  damage?: number;
  colour: string;
  role: string;
  /** Sees inert matter natively at every tier (the Beam). */
  detects?: boolean;
  branches: [BranchDef, BranchDef];
}

/** The shop order — and the `1`–`7` hotkeys (specs/controls.md). */
export const TOWER_ORDER: TowerKind[] = [
  "emitter", "ionizer", "cleaver", "reactor", "beam", "catalyst", "moderator",
];

export const TOWERS: Record<TowerKind, TowerDef> = {
  emitter: {
    kind: "emitter", name: "EMITTER", support: false, damageType: "energy",
    cost: 70, range: 100, rate: 1.8, damage: 1, colour: "#8fb9ff",
    role: "Cheap, quick energy. Chips bonds and strips atoms all day; does nothing to a heavy.",
    branches: [
      { id: "a", name: "CHARGED", desc: "+2 damage and a small energy splash (radius 30)." },
      { id: "b", name: "SPREAD", desc: "Fires at up to 3 targets at once, and +25 range." },
    ],
  },
  ionizer: {
    kind: "ionizer", name: "IONIZER", support: false, damageType: "energy",
    cost: 105, range: 110, rate: 3.0, damage: 1, colour: "#4aa6ff",
    role: "A rapid energy stripper — the workhorse against swarms. Cannot touch a heavy.",
    branches: [
      { id: "a", name: "ARRAY", desc: "x1.5 fire rate, +20 range, and detection (sees inert)." },
      { id: "b", name: "OVERCHARGE", desc: "+1 damage and the hit arcs to one nearby atom." },
    ],
  },
  cleaver: {
    kind: "cleaver", name: "CLEAVER", support: false, damageType: "kinetic",
    cost: 150, range: 88, rate: 1.2, damage: 2, colour: "#ff8646",
    role: "Kinetic: x2 damage to bond pools (the fastest opener) and it cracks heavies. Short range.",
    branches: [
      { id: "a", name: "REND", desc: "The shot pierces a line (up to 2 more units); bond bonus x3." },
      { id: "b", name: "IMPACTOR", desc: "+3 vs heavies, splash (radius 46) on a cracked heavy, brief slow." },
    ],
  },
  reactor: {
    kind: "reactor", name: "REACTOR", support: false, damageType: "nuclear",
    cost: 240, range: 118, rate: 0.6, damage: 2, colour: "#ff5470",
    role: "Nuclear: a slow area burst (radius 40) that damages everything in it, heavies included.",
    branches: [
      { id: "a", name: "CHAIN", desc: "The blast radius grows (+34, to 74)." },
      { id: "b", name: "FALLOUT", desc: "Leaves an irradiated zone (r46, 3 dmg/s, 3s) that reveals inert." },
    ],
  },
  beam: {
    kind: "beam", name: "BEAM", support: false, damageType: "energy",
    cost: 300, range: 200, rate: 0.85, damage: 4, colour: "#c9f24a", detects: true,
    role: "A long-range lance landing one big energy hit. Sees inert matter natively.",
    branches: [
      { id: "a", name: "LANCE", desc: "The shot pierces the whole lane, and +1 damage." },
      { id: "b", name: "DISRUPTOR", desc: "Gains heavy damage (+2 vs heavies) and marks the target (+1 dmg, 2s)." },
    ],
  },
  catalyst: {
    kind: "catalyst", name: "CATALYST", support: true,
    cost: 165, range: 120, colour: "#e267c8",
    role: "Aura. Reveals inert matter in its field (lingering 2s) and excites it: +1 to every hit.",
    branches: [
      { id: "a", name: "BROAD", desc: "+30 range and the reveal lingers 4s." },
      { id: "b", name: "REAGENT", desc: "A stronger excite: matter in the field takes +2 per hit." },
    ],
  },
  moderator: {
    kind: "moderator", name: "MODERATOR", support: true,
    cost: 150, range: 120, colour: "#46d6c2",
    role: "Aura. Slows every non-boss unit to x0.55. A heavy resists (x0.78); the boss is immune.",
    branches: [
      { id: "a", name: "CRYOSTAT", desc: "A deeper slow (x0.40) that also grips heavies (x0.60)." },
      { id: "b", name: "CONTAINMENT", desc: "Slow x0.48 and matter in the field is brittle (+1 per hit)." },
    ],
  },
};

/** A tower's footprint radius — free placement, no grid (specs/board.md). */
export const TOWER_RADIUS = 16;

/** Upgrade cost: `1.0x` the build cost to reach II, `1.7x` to reach III. */
export const upgradeCost = (def: TowerDef, tier: number): number =>
  tier === 1 ? Math.round(def.cost * 1.0) : Math.round(def.cost * 1.7);

/** The live, tier- and branch-resolved stats of one built tower. */
export interface TowerStats {
  range: number;
  rate: number;
  damage: number;
  detects: boolean;
  /** Kinetic's bond multiplier (base x2, Cleaver REND x3). */
  bondBonus: number;
  splashRadius: number;
  maxTargets: number;
  pierce: number;
  heavyBonus: number;
  slowFactor: number;
  heavySlowFactor: number;
  exciteBonus: number;
  revealLinger: number;
  falloutZone: boolean;
  arcs: boolean;
  marks: boolean;
  brittle: boolean;
  impactorSlow: boolean;
}

/**
 * Resolve a tower's live stats. Tier II is a generic bump (`+12` range, `x1.15` rate,
 * `+1` damage for damage towers; `+14` range for supports); tier III applies the chosen
 * branch on top of tier II.
 */
export function statsFor(kind: TowerKind, tier: number, branch: Branch | null): TowerStats {
  const d = TOWERS[kind];
  const s: TowerStats = {
    range: d.range,
    rate: d.rate ?? 0,
    damage: d.damage ?? 0,
    detects: !!d.detects,
    bondBonus: d.damageType === "kinetic" ? 2 : 1,
    splashRadius: kind === "reactor" ? 40 : 0,
    maxTargets: 1,
    pierce: 0,
    heavyBonus: 0,
    slowFactor: kind === "moderator" ? 0.55 : 1,
    heavySlowFactor: kind === "moderator" ? 0.78 : 1,
    exciteBonus: kind === "catalyst" ? 1 : 0,
    revealLinger: kind === "catalyst" ? 2 : 0,
    falloutZone: false,
    arcs: false,
    marks: false,
    brittle: false,
    impactorSlow: false,
  };

  if (tier >= 2) {
    if (d.support) {
      s.range += 14;
    } else {
      s.range += 12;
      s.rate *= 1.15;
      s.damage += 1;
    }
  }

  if (tier >= 3 && branch) {
    const A = branch === "a";
    switch (kind) {
      case "emitter":
        if (A) { s.damage += 2; s.splashRadius = 30; }
        else { s.maxTargets = 3; s.range += 25; }
        break;
      case "ionizer":
        if (A) { s.rate *= 1.5; s.range += 20; s.detects = true; }
        else { s.damage += 1; s.arcs = true; }
        break;
      case "cleaver":
        if (A) { s.pierce = 2; s.bondBonus = 3; }
        else { s.heavyBonus = 3; s.splashRadius = 46; s.impactorSlow = true; }
        break;
      case "reactor":
        if (A) s.splashRadius = 74;
        else { s.falloutZone = true; }
        break;
      case "beam":
        if (A) { s.pierce = 999; s.damage += 1; }
        else { s.heavyBonus = 2; s.marks = true; }
        break;
      case "catalyst":
        if (A) { s.range += 30; s.revealLinger = 4; }
        else s.exciteBonus = 2;
        break;
      case "moderator":
        if (A) { s.slowFactor = 0.40; s.heavySlowFactor = 0.60; }
        else { s.slowFactor = 0.48; s.heavySlowFactor = 0.48; s.brittle = true; }
        break;
    }
  }
  return s;
}

/**
 * A Disruptor Beam's damage type effectively becomes able to reach heavies (`heavyBonus`
 * is only granted on the branches that gain heavy damage), so reach is asked here rather
 * than off the base damage type alone.
 */
export function reachesHeavy(kind: TowerKind, stats: TowerStats): boolean {
  const dt = TOWERS[kind].damageType;
  if (dt === "kinetic" || dt === "nuclear") return true;
  return stats.heavyBonus > 0; // Beam / DISRUPTOR
}

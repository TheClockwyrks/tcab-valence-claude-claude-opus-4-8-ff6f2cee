/**
 * The Valence simulation: a fixed-timestep model of matter flowing along the chosen map's
 * paths, towers firing real projectiles at it, and the economy that pays for them.
 *
 * The whole file is deliberately render-free — it owns no canvas and reads no input. The
 * app layer drives `tick()` at a fixed rate and drains `events` for the produced particle
 * bursts and audio cues.
 */
import { Rng } from "../core/rng";
import type { Vec2 } from "../core/geom";
import { v2 } from "../core/geom";
import type { GameMap } from "./maps";
import { PATH_CLEARANCE, PATH_HALF_WIDTH } from "./maps";
import type { DamageType, MatterKind } from "./matter";
import {
  MATTER, PARTICLE_ELECTRONS, atomEnergy, atomSpeed, bossChain, canReach,
  electronWindow, freedAtomElectrons, scaleStep,
} from "./matter";
import type { Branch, Priority, TowerKind, TowerStats } from "./towers";
import { TOWER_RADIUS, TOWERS, reachesHeavy, statsFor, upgradeCost } from "./towers";
import type { SpawnSpec } from "./waves";
import { MILESTONE_ROUNDS, TOTAL_ROUNDS, buildWave } from "./waves";

export const TICK = 1 / 60;
export const BUILD_SECONDS = 15;

export type Phase = "build" | "round";
export type Outcome = "playing" | "won" | "lost";

export interface Unit {
  id: number;
  kind: MatterKind;
  pathIndex: number;
  dist: number;
  baseSpeed: number;
  bonded: boolean;
  heavy: boolean;
  inert: boolean;
  /** Atom-likes: current electrons *are* the hit points. */
  electrons: number;
  startElectrons: number;
  /** Bonded clusters: the outer bond-integrity pool in front of the atoms. */
  bondPool: number;
  bondMax: number;
  atomCount: number;
  shed: number;
  /** Heavies: the shells worn down, and the fixed decay chain shed one per decay step. */
  shells: number;
  shellsMax: number;
  chain: ("alpha" | "beta")[];
  decayIndex: number;
  element: 0 | 1;
  /** Status, recomputed from the auras each tick. */
  revealedUntil: number;
  slowMul: number;
  excite: number;
  brittle: number;
  markUntil: number;
  impactorSlowUntil: number;
  wasRevealed: boolean;
  bornAt: number;
  phase: number;
  pos: Vec2;
  prev: Vec2;
  dead: boolean;
}

export interface Tower {
  id: number;
  kind: TowerKind;
  x: number;
  y: number;
  tier: number;
  branch: Branch | null;
  spend: number;
  priority: Priority;
  inertPriority: boolean;
  fullRefund: boolean;
  cooldown: number;
  heading: number;
  fireAnim: number;
  stats: TowerStats;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  heading: number;
  dmgType: DamageType;
  towerKind: TowerKind;
  damage: number;
  stats: TowerStats;
  targetId: number | null;
  pierceLeft: number;
  hit: Set<number>;
  life: number;
  dead: boolean;
}

export interface FalloutZone {
  x: number;
  y: number;
  radius: number;
  dps: number;
  life: number;
  born: number;
}

export type GameEvent =
  | { t: "strip"; x: number; y: number; dmg: DamageType }
  | { t: "bondsnap"; x: number; y: number }
  | { t: "split"; x: number; y: number }
  | { t: "neutralize"; x: number; y: number }
  | { t: "reveal"; x: number; y: number }
  | { t: "muzzle"; x: number; y: number }
  | { t: "leak"; x: number; y: number }
  | { t: "shot" }
  | { t: "build" };

export interface PlacementCheck {
  ok: boolean;
  reason: "" | "on a conduit" | "overlaps a tower" | "out of bounds" | "not enough energy";
}

export const BOARD = { x0: 0, y0: 56, x1: 1000, y1: 720 };

export class Game {
  readonly map: GameMap;
  readonly rng = new Rng(0xa71c5);

  energy: number;
  integrity: number;
  readonly startIntegrity: number;
  score = 0;
  round = 1;
  phase: Phase = "build";
  /** `null` during the untimed opening build phase — no countdown, never auto-starts. */
  buildTimer: number | null = null;
  outcome: Outcome = "playing";
  time = 0;

  units: Unit[] = [];
  towers: Tower[] = [];
  shots: Projectile[] = [];
  zones: FalloutZone[] = [];
  events: GameEvent[] = [];

  private queue: SpawnSpec[] = [];
  private roundClock = 0;
  private nextId = 1;

  constructor(map: GameMap, startEnergy = 500, startIntegrity = 100) {
    this.map = map;
    this.energy = startEnergy;
    this.integrity = startIntegrity;
    this.startIntegrity = startIntegrity;
  }

  // ── Round flow ────────────────────────────────────────────────────────────────────

  /** Start (or send early) the next round. Returns false if a round is already live. */
  startRound(): boolean {
    if (this.phase !== "build" || this.outcome !== "playing") return false;
    // The early-send bonus pays 1 energy per whole second left on the countdown. The
    // untimed opening phase has no countdown and pays nothing.
    if (this.buildTimer !== null && this.buildTimer > 0) {
      this.energy += Math.floor(this.buildTimer);
    }
    this.phase = "round";
    this.buildTimer = null;
    this.roundClock = 0;
    this.queue = buildWave(this.round, this.map.paths.length, this.rng);
    // Everything on the board has now faced a round: no more full refunds.
    for (const t of this.towers) t.fullRefund = false;
    return true;
  }

  private clearRound() {
    this.energy += 20 + 5 * this.round;
    this.score += 100 * this.round;
    if (this.round >= TOTAL_ROUNDS) {
      this.outcome = "won";
      this.score += 250 * Math.max(0, Math.round(this.integrity));
      return;
    }
    this.round++;
    this.phase = "build";
    this.buildTimer = BUILD_SECONDS;
    // Interest is paid at the start of each between-round build phase: 5%, capped at +50.
    this.energy += Math.min(50, Math.floor(this.energy * 0.05));
  }

  get roundProgress(): number {
    if (this.phase !== "round") return 0;
    const total = this.queue.length + this.units.length;
    return total === 0 ? 1 : 1 - total / (total + 1);
  }

  // ── Placement, building, upgrading, selling ───────────────────────────────────────

  /** Whether a tower of `kind` may be built at `(x, y)`: off the paths, no overlap, in bounds. */
  canPlace(kind: TowerKind, x: number, y: number, checkCost = true): PlacementCheck {
    if (checkCost && this.energy < TOWERS[kind].cost) return { ok: false, reason: "not enough energy" };
    const r = TOWER_RADIUS;
    if (x - r < BOARD.x0 || x + r > BOARD.x1 || y - r < BOARD.y0 || y + r > BOARD.y1) {
      return { ok: false, reason: "out of bounds" };
    }
    const p = v2(x, y);
    const minPathDist = r + PATH_HALF_WIDTH + PATH_CLEARANCE;
    for (const path of this.map.paths) {
      if (path.distanceTo(p) < minPathDist) return { ok: false, reason: "on a conduit" };
    }
    for (const ep of [...this.map.inlets, ...this.map.collectors]) {
      if (Math.hypot(ep.x - x, ep.y - y) < r + 22) return { ok: false, reason: "on a conduit" };
    }
    for (const t of this.towers) {
      if (Math.hypot(t.x - x, t.y - y) < r * 2) return { ok: false, reason: "overlaps a tower" };
    }
    return { ok: true, reason: "" };
  }

  build(kind: TowerKind, x: number, y: number): Tower | null {
    if (!this.canPlace(kind, x, y).ok) return null;
    const def = TOWERS[kind];
    this.energy -= def.cost;
    const t: Tower = {
      id: this.nextId++,
      kind, x, y,
      tier: 1,
      branch: null,
      spend: def.cost,
      priority: "first",
      inertPriority: false,
      fullRefund: this.phase === "build",
      cooldown: 0,
      heading: 0,
      fireAnim: 0,
      stats: statsFor(kind, 1, null),
    };
    this.towers.push(t);
    this.events.push({ t: "build" });
    return t;
  }

  upgradeCostOf(t: Tower): number {
    return t.tier >= 3 ? 0 : upgradeCost(TOWERS[t.kind], t.tier);
  }

  /** Upgrade to II, or commit to a branch at III. Returns false if refused. */
  upgrade(t: Tower, branch: Branch | null = null): boolean {
    if (t.tier >= 3) return false;
    if (t.tier === 2 && !branch) return false;
    const cost = this.upgradeCostOf(t);
    if (this.energy < cost) return false;
    this.energy -= cost;
    t.spend += cost;
    t.tier++;
    if (t.tier === 3) t.branch = branch;
    t.stats = statsFor(t.kind, t.tier, t.branch);
    this.events.push({ t: "build" });
    return true;
  }

  refundOf(t: Tower): number {
    // A tower sold during the same build phase it was placed on, before that round has
    // started, refunds its full spend; otherwise 70%, rounded down.
    return t.fullRefund && this.phase === "build" ? t.spend : Math.floor(t.spend * 0.7);
  }

  sell(t: Tower): void {
    this.energy += this.refundOf(t);
    this.towers = this.towers.filter((x) => x !== t);
  }

  // ── The tick ──────────────────────────────────────────────────────────────────────

  tick(): void {
    if (this.outcome !== "playing") return;
    const dt = TICK;
    this.time += dt;

    if (this.phase === "build") {
      if (this.buildTimer !== null) {
        this.buildTimer -= dt;
        if (this.buildTimer <= 0) this.startRound();
      }
    } else {
      this.roundClock += dt;
      while (this.queue.length && this.queue[0].at <= this.roundClock) {
        this.spawn(this.queue.shift()!);
      }
    }

    this.applyAuras();
    this.stepZones(dt);
    this.stepUnits(dt);
    this.stepTowers(dt);
    this.stepShots(dt);

    this.units = this.units.filter((u) => !u.dead);
    this.shots = this.shots.filter((s) => !s.dead);

    if (this.integrity <= 0) {
      this.integrity = 0;
      this.outcome = "lost";
      return;
    }
    if (this.phase === "round" && this.queue.length === 0 && this.units.length === 0) {
      this.clearRound();
    }
  }

  // ── Spawning ──────────────────────────────────────────────────────────────────────

  private spawn(s: SpawnSpec) {
    const u = this.makeUnit(s.kind, s.electrons, s.pathIndex, 0);
    this.units.push(u);
  }

  private makeUnit(kind: MatterKind, electrons: number, pathIndex: number, dist: number): Unit {
    const def = MATTER[kind];
    const r = this.round;
    const step = scaleStep(r);
    const u: Unit = {
      id: this.nextId++,
      kind,
      pathIndex,
      dist,
      baseSpeed: def.speed,
      bonded: def.traits.includes("bonded"),
      heavy: def.traits.includes("heavy"),
      inert: def.traits.includes("inert"),
      electrons: 0, startElectrons: 0,
      bondPool: 0, bondMax: 0, atomCount: 0, shed: 0,
      shells: 0, shellsMax: 0, chain: [], decayIndex: 0,
      element: (this.rng.next() < 0.5 ? 0 : 1) as 0 | 1,
      revealedUntil: -1,
      slowMul: 1, excite: 0, brittle: 0,
      markUntil: -1, impactorSlowUntil: -1,
      wasRevealed: false,
      bornAt: this.time,
      phase: this.rng.next() * Math.PI * 2,
      pos: v2(0, 0), prev: v2(0, 0),
      dead: false,
    };

    if (kind === "atom") {
      u.electrons = u.startElectrons = Math.max(1, Math.min(6, electrons));
      u.baseSpeed = atomSpeed(u.electrons);
    } else if (kind === "noble") {
      // An inert atom. Its structure scales like the other fixed-structure types; its
      // bounty is the flat per-type value, and it leaks its remaining electrons.
      u.electrons = u.startElectrons = Math.min(6, def.structure + step);
    } else if (u.bonded) {
      // Clusters gain length (one more atom every 7 rounds) and a tougher bond pool.
      const extraAtoms = Math.floor((r - 1) / 7);
      u.atomCount = (def.atoms ?? 2) + extraAtoms;
      u.bondMax = u.bondPool = (def.bond ?? 4) + step + extraAtoms;
    } else if (u.heavy) {
      if (kind === "macromass") {
        u.shellsMax = u.shells = def.structure + step;
        u.chain = bossChain(r);
      } else {
        u.shellsMax = u.shells = def.structure + step;
        u.chain = [...(def.chain ?? [])];
      }
    }

    const p = this.map.paths[pathIndex].at(dist);
    u.pos = v2(p.x, p.y);
    u.prev = v2(p.x, p.y);
    return u;
  }

  /** A fragment continues on the **same** path at its parent's position (specs/board.md). */
  private spawnFragment(parent: Unit, electrons: number, speed: number, inert: boolean) {
    const u = this.makeUnit("atom", electrons, parent.pathIndex, parent.dist);
    u.baseSpeed = speed;
    u.inert = inert;
    if (inert) u.revealedUntil = parent.revealedUntil;
    this.units.push(u);
  }

  // ── Auras ─────────────────────────────────────────────────────────────────────────

  /**
   * The two support towers are auras: they affect every valid unit in range at once, with
   * no target and no projectile. Effects are recomputed from scratch each tick, and do not
   * stack multiplicatively — a unit in two fields takes the strongest single value.
   */
  private applyAuras() {
    for (const u of this.units) {
      u.slowMul = 1;
      u.excite = 0;
      u.brittle = 0;
    }
    for (const t of this.towers) {
      if (!TOWERS[t.kind].support) continue;
      const r2 = t.stats.range * t.stats.range;
      for (const u of this.units) {
        const dx = u.pos.x - t.x;
        const dy = u.pos.y - t.y;
        if (dx * dx + dy * dy > r2) continue;
        if (t.kind === "catalyst") {
          if (u.inert) this.reveal(u, this.time + t.stats.revealLinger);
          u.excite = Math.max(u.excite, t.stats.exciteBonus);
        } else {
          // The boss is too massive to slow; a heavy resists.
          if (u.kind !== "macromass") {
            const f = u.heavy ? t.stats.heavySlowFactor : t.stats.slowFactor;
            u.slowMul = Math.min(u.slowMul, f);
          }
          if (t.stats.brittle) u.brittle = Math.max(u.brittle, 1);
        }
      }
    }
  }

  private reveal(u: Unit, until: number) {
    if (!u.inert) return;
    if (!u.wasRevealed) {
      u.wasRevealed = true;
      this.events.push({ t: "reveal", x: u.pos.x, y: u.pos.y });
    }
    u.revealedUntil = Math.max(u.revealedUntil, until);
  }

  private stepZones(dt: number) {
    for (const z of this.zones) {
      z.life -= dt;
      for (const u of this.units) {
        if (u.dead) continue;
        if (Math.hypot(u.pos.x - z.x, u.pos.y - z.y) > z.radius) continue;
        // A Fallout zone reveals inert matter inside it, and irradiates everything.
        if (u.inert) this.reveal(u, this.time + 0.25);
        this.damage(u, z.dps * dt, "nuclear", null, false);
      }
    }
    this.zones = this.zones.filter((z) => z.life > 0);
  }

  // ── Units ─────────────────────────────────────────────────────────────────────────

  private stepUnits(dt: number) {
    for (const u of this.units) {
      if (u.dead) continue;
      const path = this.map.paths[u.pathIndex];
      let mul = u.slowMul;
      if (this.time < u.impactorSlowUntil && u.kind !== "macromass") mul = Math.min(mul, 0.7);
      u.prev = u.pos;
      u.dist += u.baseSpeed * mul * dt;
      if (u.dist >= path.length) {
        this.leak(u);
        continue;
      }
      u.pos = path.at(u.dist);
    }
  }

  private leak(u: Unit) {
    u.dead = true;
    const def = MATTER[u.kind];
    // A regular atom (and a noble) costs its remaining electrons — so partial damage still
    // helps; everything else costs its fixed per-type value.
    const cost = u.kind === "atom" || u.kind === "noble" ? Math.max(1, u.electrons) : def.leak;
    this.integrity -= cost;
    const p = this.map.paths[u.pathIndex].at(this.map.paths[u.pathIndex].length);
    this.events.push({ t: "leak", x: p.x, y: p.y });
  }

  /** A unit's remaining hit points, as `strongest` / `weakest` count them. */
  hpOf(u: Unit): number {
    if (u.bonded) return u.bondPool + (u.atomCount - u.shed);
    if (u.heavy) return u.shells;
    return u.electrons;
  }

  /** Whether a tower can *see* a unit: not inert, or revealed, or the tower detects. */
  canSee(u: Unit, stats: TowerStats): boolean {
    return !u.inert || this.time < u.revealedUntil || stats.detects;
  }

  private valid(u: Unit, t: Tower): boolean {
    if (u.dead) return false;
    if (!this.canSee(u, t.stats)) return false;
    if (u.heavy && !reachesHeavy(t.kind, t.stats)) return false;
    return true;
  }

  // ── Towers ────────────────────────────────────────────────────────────────────────

  private stepTowers(dt: number) {
    for (const t of this.towers) {
      if (t.fireAnim > 0) t.fireAnim -= dt;
      const def = TOWERS[t.kind];
      if (def.support) continue;

      t.cooldown -= dt;
      const targets = this.pickTargets(t);
      if (!targets.length) continue; // A tower with nothing valid in range holds fire.

      // The head rotates to face what it is firing at, and keeps its last heading otherwise.
      t.heading = Math.atan2(targets[0].pos.y - t.y, targets[0].pos.x - t.x);
      if (t.cooldown > 0) continue;
      t.cooldown = 1 / Math.max(0.05, t.stats.rate);
      t.fireAnim = 0.16;
      for (const target of targets) this.fire(t, target);
      this.events.push({ t: "shot" });
    }
  }

  private pickTargets(t: Tower): Unit[] {
    const r2 = t.stats.range * t.stats.range;
    let cands: Unit[] = [];
    for (const u of this.units) {
      const dx = u.pos.x - t.x;
      const dy = u.pos.y - t.y;
      if (dx * dx + dy * dy > r2) continue;
      if (!this.valid(u, t)) continue;
      cands.push(u);
    }
    if (!cands.length) return cands;

    // Inert priority reorders the units already valid for the tower — it never makes an
    // unseen inert unit targetable.
    if (t.inertPriority) {
      const visibleInert = cands.filter((u) => u.inert);
      if (visibleInert.length) cands = visibleInert;
    }

    const key = (u: Unit): number => {
      switch (t.priority) {
        case "first": return -u.dist;
        case "last": return u.dist;
        case "nearest": return Math.hypot(u.pos.x - t.x, u.pos.y - t.y);
        case "farthest": return -Math.hypot(u.pos.x - t.x, u.pos.y - t.y);
        case "strongest": return -this.hpOf(u);
        case "weakest": return this.hpOf(u);
      }
    };
    // Ties resolve toward the unit furthest along the conduit, so the choice is deterministic.
    cands.sort((a, b) => key(a) - key(b) || b.dist - a.dist);
    return cands.slice(0, Math.max(1, t.stats.maxTargets));
  }

  private fire(t: Tower, target: Unit) {
    const def = TOWERS[t.kind];
    const dmgType = def.damageType!;
    const ang = Math.atan2(target.pos.y - t.y, target.pos.x - t.x);
    const speed = t.kind === "beam" ? 900 : t.kind === "cleaver" ? 560 : 460;
    const muzzle = 15;
    const x = t.x + Math.cos(ang) * muzzle;
    const y = t.y + Math.sin(ang) * muzzle;
    this.events.push({ t: "muzzle", x, y });
    this.shots.push({
      id: this.nextId++,
      x, y, prevX: x, prevY: y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      heading: ang,
      dmgType,
      towerKind: t.kind,
      damage: t.stats.damage,
      stats: t.stats,
      targetId: t.stats.pierce > 0 ? null : target.id,
      pierceLeft: t.stats.pierce,
      hit: new Set(),
      life: t.stats.pierce > 0 ? 1.6 : 2.2,
      dead: false,
    });
  }

  // ── Projectiles — the shot is what carries the hit ────────────────────────────────

  private stepShots(dt: number) {
    for (const s of this.shots) {
      s.life -= dt;
      if (s.life <= 0) { s.dead = true; continue; }
      s.prevX = s.x;
      s.prevY = s.y;

      if (s.targetId !== null) {
        const target = this.units.find((u) => u.id === s.targetId && !u.dead);
        if (target) {
          // Home on the assigned target; if it dies first the shot flies on and misses.
          const ang = Math.atan2(target.pos.y - s.y, target.pos.x - s.x);
          const sp = Math.hypot(s.vx, s.vy);
          const cur = Math.atan2(s.vy, s.vx);
          let d = ang - cur;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          const turn = Math.max(-12 * dt, Math.min(12 * dt, d));
          const na = cur + turn;
          s.vx = Math.cos(na) * sp;
          s.vy = Math.sin(na) * sp;
        } else {
          s.targetId = null;
        }
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.heading = Math.atan2(s.vy, s.vx);

      if (s.x < -40 || s.x > BOARD.x1 + 40 || s.y < BOARD.y0 - 40 || s.y > BOARD.y1 + 40) {
        s.dead = true;
        continue;
      }

      for (const u of this.units) {
        if (u.dead || s.hit.has(u.id)) continue;
        // A pierce shot only bites units its own damage can actually act on.
        if (u.heavy && !reachesHeavy(s.towerKind, s.stats)) continue;
        if (u.inert && !this.canSee(u, s.stats)) continue;
        if (Math.hypot(u.pos.x - s.x, u.pos.y - s.y) > radiusOf(u) + 5) continue;
        s.hit.add(u.id);
        this.impact(s, u);
        if (s.pierceLeft > 0) {
          s.pierceLeft--;
        } else if (s.stats.pierce === 0) {
          s.dead = true;
          break;
        }
      }
    }
  }

  private impact(s: Projectile, u: Unit) {
    const wasHeavy = u.heavy;
    const heavyShellsBefore = u.shells;

    if (s.stats.splashRadius > 0 && s.towerKind !== "cleaver") {
      // The Reactor's area burst and the Charged Emitter's splash hit everything in radius.
      this.splash(s, s.x, s.y, s.stats.splashRadius);
    } else {
      this.damage(u, s.damage, s.dmgType, s.stats, true);
    }

    if (s.stats.marks) u.markUntil = this.time + 2;
    if (s.stats.impactorSlow) u.impactorSlowUntil = this.time + 0.8;

    // IMPACTOR: a splash when a heavy is *cracked* (its shells actually moved).
    if (s.stats.impactorSlow && s.stats.splashRadius > 0 && wasHeavy && u.shells < heavyShellsBefore) {
      this.splash(s, u.pos.x, u.pos.y, s.stats.splashRadius, u.id);
    }

    // OVERCHARGE: the hit arcs to one nearby atom.
    if (s.stats.arcs) {
      let best: Unit | null = null;
      let bd = 70;
      for (const o of this.units) {
        if (o.dead || o.id === u.id || o.bonded || o.heavy) continue;
        if (!this.canSee(o, s.stats)) continue;
        const d = Math.hypot(o.pos.x - u.pos.x, o.pos.y - u.pos.y);
        if (d < bd) { bd = d; best = o; }
      }
      if (best) this.damage(best, s.damage, s.dmgType, s.stats, true);
    }

    if (s.stats.falloutZone) {
      this.zones.push({ x: s.x, y: s.y, radius: 46, dps: 3, life: 3, born: this.time });
    }
  }

  private splash(s: Projectile, x: number, y: number, radius: number, skip?: number) {
    for (const o of this.units) {
      if (o.dead || o.id === skip) continue;
      if (Math.hypot(o.pos.x - x, o.pos.y - y) > radius + radiusOf(o) * 0.5) continue;
      if (o.heavy && !reachesHeavy(s.towerKind, s.stats)) continue;
      if (o.inert && !this.canSee(o, s.stats)) continue;
      this.damage(o, s.damage, s.dmgType, s.stats, true);
    }
  }

  // ── Damage: the whole damage-type / trait interaction ─────────────────────────────

  /**
   * Apply `amount` of `dmg` to `u`. This is the single place the trait model is enforced:
   * energy cannot touch a heavy at all, a bonded pool sits in front of the atoms and takes
   * kinetic at a multiplier, and a heavy decays as it is worn down.
   */
  private damage(u: Unit, amount: number, dmg: DamageType, stats: TowerStats | null, burst: boolean) {
    if (u.dead) return;
    // Energy damage cannot touch a heavy nucleus at all — unless the tower gained heavy
    // damage from a branch (a Disruptor Beam).
    if (u.heavy && !canReach(dmg, true) && !(stats && stats.heavyBonus > 0)) return;

    let eff = amount + u.excite + u.brittle;
    if (this.time < u.markUntil) eff += 1;
    if (u.heavy && stats) eff += stats.heavyBonus;
    if (eff <= 0) return;

    if (u.bonded && u.bondPool > 0) {
      // Any damage type drains the bond pool; kinetic just does it fastest.
      const bonus = stats && dmg === "kinetic" ? stats.bondBonus : 1;
      u.bondPool -= eff * bonus;
      if (burst) this.events.push({ t: "strip", x: u.pos.x, y: u.pos.y, dmg });
      this.shedAtoms(u);
      if (u.bondPool <= 0) this.breakCluster(u);
      return;
    }

    if (u.heavy) {
      u.shells -= eff;
      if (burst) this.events.push({ t: "strip", x: u.pos.x, y: u.pos.y, dmg });
      this.decayCheck(u);
      if (u.shells <= 0) this.neutralize(u, true);
      return;
    }

    const before = u.electrons;
    u.electrons -= eff;
    if (burst && Math.floor(u.electrons) < Math.floor(before)) {
      // A shot stripped a shell: the atom visibly sheds an electron.
      this.events.push({ t: "strip", x: u.pos.x, y: u.pos.y, dmg });
    }
    if (u.electrons <= 0) this.neutralize(u, false);
  }

  /**
   * As the pool drains past each fragment threshold the cluster sheds a free atom off its
   * leading end. A `k`-atom cluster sheds `k − 1` and continues as the final free atom.
   */
  private shedAtoms(u: Unit) {
    const k = u.atomCount;
    const frac = Math.max(0, u.bondPool) / u.bondMax;
    const target = Math.min(k - 1, Math.max(0, k - Math.ceil(frac * k)));
    while (u.shed < target) {
      u.shed++;
      this.emitFreeAtom(u);
      this.events.push({ t: "bondsnap", x: u.pos.x, y: u.pos.y });
    }
  }

  private emitFreeAtom(u: Unit) {
    // Freed atoms are a little faster than the cluster they came from, capped.
    const speed = Math.min(112, u.baseSpeed * 1.25);
    // If the cluster is also inert (a Chelate), the atoms it sheds are inert too.
    this.spawnFragment(u, freedAtomElectrons(this.round), speed, u.inert);
  }

  /** The pool is spent: the cluster's last atom travels on free. */
  private breakCluster(u: Unit) {
    u.dead = true;
    this.events.push({ t: "bondsnap", x: u.pos.x, y: u.pos.y });
    this.emitFreeAtom(u);
    // The cluster itself pays its bounty as its bonds finally give.
    this.payout(u);
  }

  /**
   * A heavy breaks down the way a real radioactive material does: each time its shells
   * cross a decay step it emits the next particle in its chain and transmutes into a
   * lighter isotope that travels on.
   */
  private decayCheck(u: Unit) {
    const n = u.chain.length;
    if (!n) return;
    while (u.decayIndex < n && u.shells <= (u.shellsMax * (n - u.decayIndex)) / (n + 1)) {
      this.emitDecayParticle(u, u.chain[u.decayIndex]);
      u.decayIndex++;
    }
  }

  private emitDecayParticle(u: Unit, which: "alpha" | "beta") {
    const electrons = PARTICLE_ELECTRONS[which];
    // The particles a Shroud emits stay inert.
    this.spawnFragment(u, electrons, atomSpeed(electrons), u.inert);
    this.events.push({ t: "split", x: u.pos.x, y: u.pos.y });
  }

  private payout(u: Unit) {
    const def = MATTER[u.kind];
    const value = u.kind === "atom" ? atomEnergy(u.startElectrons) : def.energy;
    this.energy += value;
    this.score += value;
  }

  /** A unit stripped to zero shells is neutralized, removed, and pays its bounty. */
  private neutralize(u: Unit, radioactive: boolean) {
    if (u.dead) return;
    u.dead = true;
    if (radioactive) {
      // The core bursts, emitting any remaining decay steps at once, and reaches a stable
      // nucleus.
      while (u.decayIndex < u.chain.length) {
        this.emitDecayParticle(u, u.chain[u.decayIndex]);
        u.decayIndex++;
      }
      this.events.push({ t: "split", x: u.pos.x, y: u.pos.y });
    }
    this.events.push({ t: "neutralize", x: u.pos.x, y: u.pos.y });
    this.payout(u);
  }
}

/** A unit's drawn radius — also its projectile hit radius. */
export function radiusOf(u: Unit): number {
  if (u.kind === "macromass") return 26 * (0.72 + 0.28 * Math.max(0.25, u.shells / u.shellsMax));
  if (u.bonded) return 12 + Math.min(3, u.atomCount - u.shed) * 2.5;
  if (u.heavy) return 14;
  if (u.kind === "noble") return 12;
  return 10 + u.electrons;
}

export { MILESTONE_ROUNDS, TOTAL_ROUNDS, electronWindow };

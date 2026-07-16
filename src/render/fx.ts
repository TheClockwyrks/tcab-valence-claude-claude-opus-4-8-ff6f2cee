/**
 * The decomposition effects: the systems authored with `particle-2d`, played **live**
 * through `@test-cabinet/particle-runtime`'s canvas binding (specs/assets.md).
 *
 * Placing a burst takes one trick. `ParticleCanvasPlayer` fits a system's field across the
 * whole canvas — it maps a field point `f` to `(f.x * cw/fieldW, ch - f.y * ch/fieldH)` in
 * *backing* pixels. To land a burst at an arbitrary board position we pre-multiply a
 * transform that undoes that fit and re-centres the field on the event, so the field's
 * centre `(80, 45)` sits exactly on the burst and one field unit is one logical pixel.
 * Because every system is authored 16:9 (160x90) like the stage, the x and y scales come
 * out equal and the particles stay round rather than being stretched into ellipses.
 */
import { ParticleCanvasPlayer } from "@test-cabinet/particle-runtime/canvas";
import type { ParticleSystem } from "@test-cabinet/particle-runtime";
import { systemFor } from "./assets";

export type FxName =
  | "strip_spark" | "bond_snap" | "split_flash" | "neutralize"
  | "reveal_pulse" | "muzzle" | "leak";

interface Live {
  player: ParticleCanvasPlayer;
  system: ParticleSystem;
  x: number;
  y: number;
  scale: number;
  age: number;
}

/** Keeps the frame cost bounded when a Polymer sprays or the boss fountains. */
const MAX_LIVE = 56;

export class FxLayer {
  private live: Live[] = [];
  private readonly ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  /** Fire a burst of `name` at a board position, in logical pixels. */
  spawn(name: FxName, x: number, y: number, scale = 1): void {
    const system = systemFor(name);
    if (!system) return;
    if (this.live.length >= MAX_LIVE) {
      // Drop the oldest rather than the newest: the newest burst is the one the player is
      // looking at.
      this.live.shift();
    }
    const player = new ParticleCanvasPlayer(system, this.ctx, {
      clear: false,
      composite: "lighter",
    });
    this.live.push({ player, system, x, y, scale, age: 0 });
  }

  /**
   * Advance and composite every live burst. This both steps and draws (the runtime's
   * `update` does both), so it must be called in the render pass at the right z-order.
   */
  render(dt: number): void {
    const ctx = this.ctx;
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    if (!cw || !ch) return;

    for (const fx of this.live) {
      const fw = Math.max(1, fx.system.field.width);
      const fh = Math.max(1, fx.system.field.height);
      const k = fx.scale;
      ctx.save();
      ctx.transform(
        (k * fw) / cw, 0,
        0, (k * fh) / ch,
        fx.x - (k * fw) / 2,
        fx.y - (k * fh) / 2,
      );
      fx.player.update(dt);
      ctx.restore();
      fx.age += dt;
    }

    // A one-shot system emits and decays to empty; retire it once it has.
    this.live = this.live.filter(
      (fx) => fx.age < 4 && (fx.age < 0.12 || fx.player.simulator.liveCount > 0),
    );
  }

  get liveCount(): number {
    return this.live.length;
  }

  clear(): void {
    this.live = [];
  }
}

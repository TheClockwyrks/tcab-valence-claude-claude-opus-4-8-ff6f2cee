/**
 * Drawing the towers and their shots (specs/towers.md, specs/assets.md).
 *
 * The five damage towers are produced as a fixed base plus a head drawn facing `+x`, so
 * the head here rotates to its live heading over a mount that does not. The two support
 * towers are auras: they neither aim nor fire, so they draw upright with their field.
 */
import { C, alpha } from "../core/palette";
import type { FalloutZone, Projectile, Tower } from "../sim/game";
import { TOWERS } from "../sim/towers";
import { frames, img } from "./assets";

const TIER_SPRITE = (tier: number, branch: string | null): string =>
  tier === 1 ? "t1" : tier === 2 ? "t2" : branch === "a" ? "t3a" : "t3b";

export function drawTower(
  ctx: CanvasRenderingContext2D,
  t: Tower,
  time: number,
  selected: boolean,
) {
  const def = TOWERS[t.kind];
  const S = 36;

  if (selected) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = alpha(def.colour, 0.16);
    ctx.beginPath();
    ctx.arc(t.x, t.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (def.support) {
    // An aura tower: a breathing field ring plus the produced shimmer cycle.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = alpha(def.colour, 0.14 + Math.sin(time * 2 + t.id) * 0.05);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.stats.range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = alpha(def.colour, 0.04);
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.stats.range, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // The tier sprite is the identity — it carries the tier and branch mark — and the
    // produced shimmer cycle rides over it additively, so the aura visibly breathes at
    // every tier without losing what tier it is.
    const sprite = img(`towers/${t.kind}/${TIER_SPRITE(t.tier, t.branch)}.png`);
    if (sprite) ctx.drawImage(sprite, t.x - S / 2, t.y - S / 2, S, S);
    else {
      ctx.fillStyle = def.colour;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    const shimmer = frames(`towers/${t.kind}/shimmer`, 4);
    if (shimmer.length) {
      const f = shimmer[Math.floor(time * 7 + t.id) % shimmer.length];
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.42;
      ctx.drawImage(f, t.x - S / 2, t.y - S / 2, S, S);
      ctx.restore();
    }
    return;
  }

  // The fixed mount.
  const base = img(`towers/${t.kind}/base.png`);
  if (base) ctx.drawImage(base, t.x - S / 2, t.y - S / 2, S, S);

  // The head, rotated to face what it is firing at.
  const firing = t.fireAnim > 0;
  const cyc = firing ? frames(`towers/${t.kind}/fire`, 4) : [];
  const head =
    (cyc.length ? cyc[Math.floor((0.16 - t.fireAnim) * 26) % cyc.length] : undefined) ??
    img(`towers/${t.kind}/head_${TIER_SPRITE(t.tier, t.branch)}.png`);

  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.heading);
  // A touch of recoil along the barrel as it fires.
  if (firing) ctx.translate(-t.fireAnim * 9, 0);
  if (head) {
    ctx.drawImage(head, -S / 2, -S / 2, S, S);
  } else {
    ctx.fillStyle = def.colour;
    ctx.fillRect(-6, -4, 18, 8);
  }
  ctx.restore();

  // The tier read, so a board says which capability sits where without a click.
  if (t.tier > 1) {
    ctx.save();
    ctx.fillStyle = def.colour;
    for (let i = 0; i < t.tier - 1; i++) {
      ctx.beginPath();
      ctx.arc(t.x - 4 + i * 8, t.y + 15, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawShot(ctx: CanvasRenderingContext2D, s: Projectile) {
  const name =
    s.dmgType === "energy" ? "energy" : s.dmgType === "kinetic" ? "kinetic" : "nuclear";
  const colour =
    s.dmgType === "energy" ? C.dmgEnergy : s.dmgType === "kinetic" ? C.dmgKinetic : C.dmgNuclear;
  const sprite = img(`projectiles/${name}.png`);

  // A short trail, so a fast shot still reads as a travelling object.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createLinearGradient(s.prevX, s.prevY, s.x, s.y);
  g.addColorStop(0, alpha(colour, 0));
  g.addColorStop(1, alpha(colour, 0.55));
  ctx.strokeStyle = g;
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(s.prevX, s.prevY);
  ctx.lineTo(s.x, s.y);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.heading);
  if (sprite) {
    const d = s.towerKind === "beam" ? 18 : 12;
    ctx.drawImage(sprite, -d / 2, -d / 2, d, d);
  } else {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A Reactor's Fallout branch leaves an irradiated zone that also reveals inert matter. */
export function drawZone(ctx: CanvasRenderingContext2D, z: FalloutZone, time: number) {
  const fade = Math.max(0, Math.min(1, z.life / 3));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.radius);
  g.addColorStop(0, alpha(C.dmgNuclear, 0.22 * fade));
  g.addColorStop(1, alpha(C.dmgNuclear, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -time * 12;
  ctx.strokeStyle = alpha(C.dmgNuclear, 0.5 * fade);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The held-tower ghost: it follows the pointer and its spot is cued legal or refused. */
export function drawGhost(
  ctx: CanvasRenderingContext2D,
  kind: Tower["kind"],
  x: number,
  y: number,
  ok: boolean,
) {
  const def = TOWERS[kind];
  const S = 36;
  ctx.save();
  ctx.globalAlpha = 0.75;
  const base = img(`towers/${kind}/base.png`);
  const head = def.support
    ? img(`towers/${kind}/t1.png`)
    : img(`towers/${kind}/head_t1.png`);
  if (base && !def.support) ctx.drawImage(base, x - S / 2, y - S / 2, S, S);
  if (head) ctx.drawImage(head, x - S / 2, y - S / 2, S, S);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = ok ? alpha(C.placeCue, 1) : alpha(C.alert, 0.95);
  ctx.fillStyle = alpha(ok ? C.placeCue : C.alert, 0.2);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (!ok) {
    // An illegal spot is clearly refused.
    ctx.strokeStyle = C.alert;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 8);
    ctx.lineTo(x + 8, y + 8);
    ctx.moveTo(x + 8, y - 8);
    ctx.lineTo(x - 8, y + 8);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Drawing the matter (specs/matter.md, specs/overview.md).
 *
 * Traits must be unmistakable and readable by **more than colour alone**, and because they
 * stack, a unit can show more than one read at once — so this composites: the produced orb
 * sprite underneath, then the in-code integrity read (a free atom's shell rings, a
 * cluster's draining bond arc, a heavy's draining hit-point arc), then the cloak/reveal
 * mark over the top. A shrouded heavy therefore reads as a heavy *under a shroud*.
 */
import { C, alpha } from "../core/palette";
import type { Game, Unit } from "../sim/game";
import { radiusOf } from "../sim/game";
import { frames, img } from "./assets";

/** How many electrons sit on the inner and outer shells: inner fills first, outer empties first. */
export function shellSplit(electrons: number): [number, number] {
  const e = Math.max(0, Math.min(6, Math.ceil(electrons)));
  const outer = Math.min(4, Math.max(0, e - 2));
  const inner = Math.min(2, e - outer);
  return [inner, outer];
}

function arc(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, r: number,
  frac: number, colour: string, width = 2.5,
) {
  const f = Math.max(0, Math.min(1, frac));
  ctx.save();
  ctx.strokeStyle = alpha(colour, 0.2);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  if (f > 0.001) {
    ctx.strokeStyle = colour;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f);
    ctx.stroke();
  }
  ctx.restore();
}

/** The orbiting electrons — the produced `draw-sheet` cycle, composited once per electron. */
function drawElectrons(
  ctx: CanvasRenderingContext2D,
  u: Unit, x: number, y: number, R: number, time: number,
) {
  const cyc = frames("matter/electrons/e", 6);
  const [inner, outer] = shellSplit(u.electrons);
  const rings: [number, number, number][] = [
    [inner, R * 0.74, 1.9],
    [outer, R * 1.24, -1.15],
  ];

  // The two shells themselves, drawn in code over the produced nucleus orb.
  ctx.save();
  ctx.strokeStyle = alpha(C.shells, 0.18);
  ctx.lineWidth = 1;
  for (const [, rr] of rings) {
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  const f = cyc.length ? cyc[Math.floor(time * 14 + u.phase * 3) % cyc.length] : undefined;
  for (const [count, rr, spin] of rings) {
    for (let i = 0; i < count; i++) {
      const a = u.phase + time * spin + (i * Math.PI * 2) / Math.max(1, count);
      const ex = x + Math.cos(a) * rr;
      const ey = y + Math.sin(a) * rr;
      if (f) {
        ctx.drawImage(f, ex - 5, ey - 5, 10, 10);
      } else {
        ctx.fillStyle = C.shells;
        ctx.beginPath();
        ctx.arc(ex, ey, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawAtomBody(
  ctx: CanvasRenderingContext2D,
  u: Unit, x: number, y: number, R: number, time: number,
) {
  const orb = img(u.element === 0 ? "matter/nucleus_i.png" : "matter/nucleus_ii.png");
  const d = R * 1.25;
  if (orb) ctx.drawImage(orb, x - d / 2, y - d / 2, d, d);
  drawElectrons(ctx, u, x, y, R, time);
}

/** A bonded cluster: composed in code from the produced atom and bond sprites. */
function drawCluster(
  ctx: CanvasRenderingContext2D,
  u: Unit, x: number, y: number, R: number, time: number, tangent: { x: number; y: number },
) {
  const left = Math.max(1, u.atomCount - u.shed);
  const ang = Math.atan2(tangent.y, tangent.x);
  // Space the atoms wider than they are drawn, so the bond sticks between them stay
  // visible — a cluster has to read as ball-and-stick, not as a row of touching orbs.
  const spacing = 17;
  const orb = img(u.element === 0 ? "matter/nucleus_i.png" : "matter/nucleus_ii.png");
  const stick = img("matter/bond.png");
  const d = 13;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  // Bond sticks first, so the atoms sit over them.
  for (let i = 0; i < left - 1; i++) {
    const px = (i - (left - 1) / 2 + 0.5) * spacing;
    if (stick) {
      ctx.drawImage(stick, px - spacing / 2, -4, spacing, 8);
    } else {
      ctx.strokeStyle = C.bond;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px - spacing / 2, 0);
      ctx.lineTo(px + spacing / 2, 0);
      ctx.stroke();
    }
  }
  for (let i = 0; i < left; i++) {
    const px = (i - (left - 1) / 2) * spacing;
    // A gentle bond vibration, so a cluster never sits dead still.
    const py = Math.sin(time * 6 + i * 1.7 + u.phase) * 0.9;
    if (orb) ctx.drawImage(orb, px - d / 2, py - d / 2, d, d);
  }
  ctx.restore();

  // The draining bond-integrity read.
  arc(ctx, x, y, R + 5, u.bondPool / u.bondMax, C.bond, 2.5);
}

/** A heavy: a dense radioactive isotope with a shimmer and its own hit-point read. */
function drawHeavy(
  ctx: CanvasRenderingContext2D,
  u: Unit, x: number, y: number, R: number, time: number,
) {
  const orb = img("matter/heavy.png");
  // It transmutes into a lighter isotope as it decays — so it visibly shrinks.
  const d = R * 2 * (0.72 + 0.28 * Math.max(0.2, u.shells / u.shellsMax));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = alpha(C.heavy, 0.1 + Math.abs(Math.sin(time * 5 + u.phase)) * 0.09);
  ctx.beginPath();
  ctx.arc(x, y, R + 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (orb) ctx.drawImage(orb, x - d / 2, y - d / 2, d, d);
  arc(ctx, x, y, R + 5, u.shells / u.shellsMax, C.heavy, 2.5);
}

/** The boss: the produced unstable-wobble cycle, seething harder as it is worn down. */
function drawBoss(
  ctx: CanvasRenderingContext2D,
  u: Unit, x: number, y: number, R: number, time: number,
) {
  const cyc = frames("matter/boss/boss", 8);
  const hurt = 1 - u.shells / u.shellsMax;
  const f = cyc.length
    ? cyc[Math.floor(time * (9 + hurt * 10)) % cyc.length]
    : undefined;
  const d = R * 2.25;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = alpha(C.boss, 0.14 + hurt * 0.16);
  ctx.beginPath();
  ctx.arc(x, y, R + 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (f) {
    ctx.save();
    ctx.translate(x, y);
    // The wobble grows as the core destabilises.
    ctx.rotate(Math.sin(time * 2.2 + u.phase) * 0.06 * (1 + hurt));
    ctx.drawImage(f, -d / 2, -d / 2, d, d);
    ctx.restore();
  } else {
    ctx.fillStyle = C.boss;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.fill();
  }
  arc(ctx, x, y, R + 9, u.shells / u.shellsMax, C.boss, 3.5);
}

export function drawUnit(
  ctx: CanvasRenderingContext2D,
  game: Game,
  u: Unit,
  time: number,
  x: number,
  y: number,
) {
  const R = radiusOf(u);
  const cloaked = u.inert && time >= u.revealedUntil;
  const tangent = game.map.paths[u.pathIndex].tangentAt(u.dist);

  // A Noble is genuinely a sealed atom, so its casing hides it. But because traits stack,
  // a cloaked *cluster* or a shrouded *heavy* must still read as a cluster or a heavy —
  // so those keep their body and take only a shroud veil over it.
  const sealed = cloaked && u.kind === "noble";

  ctx.save();
  if (cloaked) ctx.globalAlpha = sealed ? 0.35 : 0.62;

  if (u.kind === "macromass") drawBoss(ctx, u, x, y, R, time);
  else if (u.bonded) drawCluster(ctx, u, x, y, R, time, tangent);
  else if (u.heavy) drawHeavy(ctx, u, x, y, R, time);
  else drawAtomBody(ctx, u, x, y, R, time);
  ctx.restore();

  if (u.inert) {
    if (cloaked) {
      // The produced sealed casing: opaque over a Noble (which *is* a sealed atom), and a
      // translucent veil over a stacked-trait unit so its cluster / heavy body still reads.
      const seal = img("matter/inert.png");
      const d = sealed ? R * 2.3 : R * 1.5;
      ctx.save();
      ctx.globalAlpha = sealed ? 0.92 : 0.38;
      if (seal) ctx.drawImage(seal, x - d / 2, y - d / 2, d, d);
      ctx.restore();
      // A dashed cloak ring: readable as "inert" by shape, not colour.
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.lineDashOffset = -time * 10;
      ctx.strokeStyle = alpha(C.inert, 0.85);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, R + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      // It has snapped to its revealed state.
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = alpha(C.catalyst, 0.7);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, R + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Status rings: excited / slowed / marked.
  let ring = R + 9;
  const status: [boolean, string][] = [
    [u.excite > 0, C.catalyst],
    [u.slowMul < 1, C.moderator],
    [time < u.markUntil, C.beam],
  ];
  for (const [on, colour] of status) {
    if (!on) continue;
    ctx.save();
    ctx.setLineDash([2, 4]);
    ctx.lineDashOffset = time * 14;
    ctx.strokeStyle = alpha(colour, 0.75);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, ring, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ring += 3.5;
  }
}

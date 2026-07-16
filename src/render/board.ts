/**
 * The board: the substrate, the chosen map's conduits laid out from the produced track
 * sprite, the inlets and collectors, and the placement/range feedback drawn in code.
 */
import { C, alpha } from "../core/palette";
import type { Path } from "../core/geom";
import type { GameMap } from "../sim/maps";
import { PATH_HALF_WIDTH } from "../sim/maps";
import { BOARD } from "../sim/game";
import { img } from "./assets";

/**
 * Lay the produced track sprite along a path.
 *
 * The sprite tiles along `x`, so it is laid as a run of thin slices: each step takes the
 * source column at that arc length and draws it rotated onto the path's tangent. That
 * tiles the pattern 1:1 with arc length — so the conduit's marks stay crisp and evenly
 * spaced rather than smearing — and it follows a curve as happily as a right-angle corner.
 */
function layTrack(ctx: CanvasRenderingContext2D, path: Path) {
  const track = img("board/track.png");
  const h = PATH_HALF_WIDTH * 2 + 4;
  if (!track) {
    // The produced sprite is the intended art; this only keeps the board legible if an
    // asset ever fails to decode.
    ctx.strokeStyle = C.path;
    ctx.lineWidth = h;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(path.pts[0].x, path.pts[0].y);
    for (const p of path.pts) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    return;
  }
  const tile = track.width;
  const step = 4;
  for (let d = 0; d < path.length; d += step) {
    const sx = d % tile;
    const sw = Math.min(step, tile - sx);
    const mid = d + sw / 2;
    const p = path.at(mid);
    const t = path.tangentAt(mid);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(t.y, t.x));
    // A hair of overlap closes the seam on the outside of a bend.
    ctx.drawImage(track, sx, 0, sw, track.height, -sw / 2 - 0.3, -h / 2, sw + 0.6, h);
    ctx.restore();
  }
}

/** The moving glow that shows which way matter is travelling, toward the collector. */
function drawFlow(ctx: CanvasRenderingContext2D, path: Path, time: number) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const spacing = 120;
  const drift = (time * 46) % spacing;
  for (let d = drift; d < path.length; d += spacing) {
    const p = path.at(d);
    const t = path.tangentAt(d);
    const a = Math.atan2(t.y, t.x);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(-16, 0, 8, 0);
    g.addColorStop(0, alpha(C.pathGlow, 0));
    g.addColorStop(1, alpha(C.pathGlow, 0.35));
    ctx.fillStyle = g;
    ctx.fillRect(-16, -3, 24, 6);
    // A chevron head, so direction reads even in a still frame.
    ctx.strokeStyle = alpha(C.pathGlow, 0.6);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(3, -3.5);
    ctx.lineTo(8, 0);
    ctx.lineTo(3, 3.5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawBoard(ctx: CanvasRenderingContext2D, map: GameMap, time: number) {
  ctx.fillStyle = C.substrate;
  ctx.fillRect(BOARD.x0, BOARD.y0, BOARD.x1 - BOARD.x0, BOARD.y1 - BOARD.y0);

  // A faint reactor grid, so the substrate is never a flat field.
  ctx.strokeStyle = alpha(C.placeCue, 0.16);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = BOARD.x0 + 40; x < BOARD.x1; x += 40) {
    ctx.moveTo(x + 0.5, BOARD.y0);
    ctx.lineTo(x + 0.5, BOARD.y1);
  }
  for (let y = BOARD.y0 + 40; y < BOARD.y1; y += 40) {
    ctx.moveTo(BOARD.x0, y + 0.5);
    ctx.lineTo(BOARD.x1, y + 0.5);
  }
  ctx.stroke();

  // A soft outer glow under every conduit, then the produced track art over it.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const path of map.paths) {
    ctx.strokeStyle = alpha(C.pathGlow, 0.05);
    ctx.lineWidth = PATH_HALF_WIDTH * 2 + 16;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(path.pts[0].x, path.pts[0].y);
    for (const p of path.pts) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.restore();

  for (const path of map.paths) layTrack(ctx, path);
  for (const path of map.paths) drawFlow(ctx, path, time);

  const inlet = img("board/inlet.png");
  const collector = img("board/collector.png");
  for (const p of map.inlets) {
    if (inlet) ctx.drawImage(inlet, p.x - 24, p.y - 24, 48, 48);
  }
  for (const p of map.collectors) {
    if (collector) ctx.drawImage(collector, p.x - 24, p.y - 24, 48, 48);
    // The collector pulses — it is the thing you are defending against.
    const pulse = 0.28 + Math.sin(time * 3) * 0.1;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = alpha(C.alert, pulse);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/** The range ring shown while a tower is held or selected. */
export function drawRange(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  colour: string,
  ok = true,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = alpha(ok ? colour : C.alert, 0.07);
  ctx.fill();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = alpha(ok ? colour : C.alert, 0.7);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

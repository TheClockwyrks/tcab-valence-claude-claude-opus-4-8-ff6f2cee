/** Geometry helpers: 2D points, Catmull-Rom sampling, and arc-length-parameterised paths. */

export interface Vec2 {
  x: number;
  y: number;
}

export const v2 = (x: number, y: number): Vec2 => ({ x, y });

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * A path resampled to a dense, evenly-spaced polyline with cumulative arc lengths, so a
 * unit's progress can be stored as a single scalar (arc length toward the collector) and
 * mapped back to a position — the "first" ordering the towers target by (specs/board.md).
 */
export class Path {
  readonly pts: Vec2[];
  readonly cum: number[];
  readonly length: number;

  constructor(polyline: Vec2[], step = 3) {
    // Resample the incoming polyline at a fixed spacing so `cum` is near-uniform.
    const out: Vec2[] = [polyline[0]];
    let carry = 0;
    for (let i = 1; i < polyline.length; i++) {
      const a = polyline[i - 1];
      const b = polyline[i];
      const seg = dist(a, b);
      if (seg <= 1e-6) continue;
      let t = step - carry;
      while (t <= seg) {
        out.push(v2(a.x + ((b.x - a.x) * t) / seg, a.y + ((b.y - a.y) * t) / seg));
        t += step;
      }
      carry = (carry + seg) % step;
    }
    const last = polyline[polyline.length - 1];
    if (dist(out[out.length - 1], last) > 1e-6) out.push(last);

    this.pts = out;
    this.cum = new Array(out.length);
    this.cum[0] = 0;
    for (let i = 1; i < out.length; i++) this.cum[i] = this.cum[i - 1] + dist(out[i - 1], out[i]);
    this.length = this.cum[this.cum.length - 1];
  }

  /** The point at arc length `d` (clamped to the path). */
  at(d: number): Vec2 {
    const { pts, cum } = this;
    if (d <= 0) return pts[0];
    if (d >= this.length) return pts[pts.length - 1];
    // Binary search the segment containing `d`.
    let lo = 0;
    let hi = cum.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid;
      else hi = mid;
    }
    const span = cum[hi] - cum[lo];
    const t = span > 1e-6 ? (d - cum[lo]) / span : 0;
    return v2(pts[lo].x + (pts[hi].x - pts[lo].x) * t, pts[lo].y + (pts[hi].y - pts[lo].y) * t);
  }

  /** The unit tangent (direction of travel) at arc length `d`. */
  tangentAt(d: number): Vec2 {
    const a = this.at(Math.max(0, d - 4));
    const b = this.at(Math.min(this.length, d + 4));
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return v2((b.x - a.x) / len, (b.y - a.y) / len);
  }

  /** The shortest distance from `p` to this path's centreline. */
  distanceTo(p: Vec2): number {
    let best = Infinity;
    const pts = this.pts;
    for (let i = 1; i < pts.length; i++) {
      const d = pointSegDist(p, pts[i - 1], pts[i]);
      if (d < best) best = d;
    }
    return best;
  }
}

export function pointSegDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 <= 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Sample a Catmull-Rom spline through `ctrl` — the smooth-curve path style
 * (specs/board.md). Endpoints are duplicated so the curve starts and ends on them.
 */
export function catmullRom(ctrl: Vec2[], perSeg = 24): Vec2[] {
  const p = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]];
  const out: Vec2[] = [];
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push(
        v2(
          0.5 *
            (2 * p1.x +
              (-p0.x + p2.x) * t +
              (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
              (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          0.5 *
            (2 * p1.y +
              (-p0.y + p2.y) * t +
              (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
              (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
        ),
      );
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

/**
 * Expand an axis-aligned corner list into a polyline — the straight / right-angle path
 * style (specs/board.md). Consecutive points must share an `x` or a `y`.
 */
export function rightAngle(corners: Vec2[]): Vec2[] {
  return corners.map((c) => v2(c.x, c.y));
}

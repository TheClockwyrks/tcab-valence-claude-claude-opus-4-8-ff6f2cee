/** Small drawing/hit-testing helpers shared by the HUD and the menus. All chrome is code. */
import { C, alpha, font } from "../core/palette";

export interface Region {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  enabled: boolean;
}

/** Collects the frame's clickable regions so input hit-tests exactly what was drawn. */
export class Hits {
  private regions: Region[] = [];

  reset() {
    this.regions = [];
  }

  add(r: Region) {
    this.regions.push(r);
  }

  at(x: number, y: number): Region | null {
    // Last drawn wins, so an overlay's controls take precedence over the board beneath.
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function panel(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  border: string = alpha(C.placeCue, 0.6),
  fill: string = C.panel,
) {
  roundRect(ctx, x, y, w, h, 4);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();
}

export interface ButtonOpts {
  accent?: string;
  enabled?: boolean;
  hot?: boolean;
  size?: number;
  align?: CanvasTextAlign;
  filled?: boolean;
}

export function button(
  ctx: CanvasRenderingContext2D,
  hits: Hits,
  id: string,
  label: string,
  x: number, y: number, w: number, h: number,
  opts: ButtonOpts = {},
): void {
  const enabled = opts.enabled ?? true;
  const accent = opts.accent ?? C.integrity;
  const hot = opts.hot ?? false;
  roundRect(ctx, x, y, w, h, 3);
  ctx.fillStyle = !enabled
    ? alpha(C.panel, 0.8)
    : opts.filled
      ? alpha(accent, hot ? 0.34 : 0.22)
      : hot
        ? alpha(accent, 0.16)
        : alpha(C.void, 0.55);
  ctx.fill();
  ctx.strokeStyle = enabled ? alpha(accent, hot ? 1 : 0.65) : alpha(C.text3, 0.4);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = enabled ? (hot ? C.text : accent) : C.text3;
  ctx.font = font(opts.size ?? 11, "bold");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
  hits.add({ id, x, y, w, h, enabled });
}

/** Word-wrap `text` to `width`, returning the lines. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const probe = line ? `${line} ${w}` : w;
    if (ctx.measureText(probe).width > width && line) {
      lines.push(line);
      line = w;
    } else {
      line = probe;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number, y: number,
  colour: string = C.text,
  size = 11,
  weight: "" | "bold" = "",
  align: CanvasTextAlign = "left",
) {
  ctx.fillStyle = colour;
  ctx.font = font(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x, y);
}

/**
 * The state screens (specs/flow.md): title, map select, how to play, pause, victory, and
 * containment failed. All chrome is drawn in code, in the palette and monospace type.
 */
import { C, alpha, font } from "../core/palette";
import type { GameMap } from "../sim/maps";
import { MAPS } from "../sim/maps";
import { TOTAL_ROUNDS } from "../sim/waves";
import { Hits, button, panel, roundRect, text, wrap } from "./ui";

const W = 1280;
const H = 720;

/** The scanline/vignette wash every menu sits on, so the screens feel like one machine. */
function veil(ctx: CanvasRenderingContext2D, strength = 0.82) {
  ctx.fillStyle = alpha(C.void, strength);
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = alpha(C.void, 0.5);
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
  ctx.restore();
}

export function drawTitle(
  ctx: CanvasRenderingContext2D,
  hits: Hits,
  hot: string | null,
  sel: number,
  time: number,
) {
  veil(ctx, 0.74);

  // The wordmark, with an electron sweeping its shell behind it.
  const cx = W / 2;
  const cy = 236;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 2; i++) {
    const rx = 250 - i * 60;
    const ry = 72 - i * 20;
    const rot = time * (i === 0 ? 0.25 : -0.36);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot * 0.4);
    ctx.strokeStyle = alpha(i === 0 ? C.dmgEnergy : C.elementI, 0.32);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    const a = time * (i === 0 ? 1.1 : -1.5);
    const ex = Math.cos(a) * rx;
    const ey = Math.sin(a) * ry;
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 9);
    g.addColorStop(0, alpha(C.shells, 0.95));
    g.addColorStop(1, alpha(C.shells, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, ey, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  ctx.save();
  ctx.textAlign = "center";
  ctx.font = font(86, "bold");
  ctx.shadowColor = alpha(C.dmgEnergy, 0.55);
  ctx.shadowBlur = 26;
  ctx.fillStyle = C.text;
  ctx.fillText("VALENCE", cx, cy + 22);
  ctx.restore();

  text(ctx, "BREAK THE MATTER DOWN BEFORE IT REACHES THE COLLECTOR", cx, cy + 56, C.text2, 12, "", "center");
  text(ctx, "A CHEMISTRY-THEMED TOWER DEFENCE", cx, cy + 76, C.text3, 10, "", "center");

  const items = [
    { id: "containment", label: "CONTAINMENT" },
    { id: "how", label: "HOW TO PLAY" },
  ];
  items.forEach((it, i) => {
    const y = 400 + i * 62;
    const on = hot === it.id || sel === i;
    button(ctx, hits, it.id, it.label, cx - 150, y, 300, 46, {
      accent: i === 0 ? C.energy : C.integrity,
      hot: on,
      filled: i === 0,
      size: 16,
    });
  });

  text(
    ctx,
    "MOUSE, OR ARROWS / W-S AND ENTER",
    cx, 596, C.text3, 9, "", "center",
  );
  text(ctx, "20 ROUNDS · 7 TOWERS · 3 MAPS", cx, 616, C.text3, 9, "", "center");
}

/** A small preview of a map's path shape, drawn from its real geometry. */
function mapPreview(ctx: CanvasRenderingContext2D, map: GameMap, x: number, y: number, w: number, h: number) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 3);
  ctx.clip();
  ctx.fillStyle = C.substrate;
  ctx.fillRect(x, y, w, h);
  const sx = w / 1000;
  const sy = h / 664;
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.translate(0, -56);
  for (const p of map.paths) {
    ctx.strokeStyle = alpha(C.pathGlow, 0.85);
    ctx.lineWidth = 12;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.pts[0].x, p.pts[0].y);
    for (const q of p.pts) ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  for (const p of map.inlets) {
    ctx.fillStyle = C.elementI;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of map.collectors) {
    ctx.fillStyle = C.alert;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  roundRect(ctx, x, y, w, h, 3);
  ctx.strokeStyle = alpha(C.placeCue, 0.9);
  ctx.lineWidth = 1;
  ctx.stroke();
}

const DIFF_COLOUR = { EASY: C.elementI, MEDIUM: C.energy, HARD: C.alert } as const;

export function drawMapSelect(
  ctx: CanvasRenderingContext2D,
  hits: Hits,
  hot: string | null,
  sel: number,
) {
  veil(ctx, 0.9);
  text(ctx, "MAP SELECT", W / 2, 96, C.text, 34, "bold", "center");
  text(
    ctx,
    "Every map runs the same 20-round campaign, economy and matter — only the layout changes.",
    W / 2, 122, C.text2, 11, "", "center",
  );

  const cw = 340;
  const gap = 30;
  const total = MAPS.length * cw + (MAPS.length - 1) * gap;
  const x0 = (W - total) / 2;

  MAPS.forEach((map, i) => {
    const x = x0 + i * (cw + gap);
    const y = 164;
    const h = 400;
    const on = hot === `map:${map.id}` || sel === i;
    const accent = DIFF_COLOUR[map.difficulty];
    panel(ctx, x, y, cw, h, on ? accent : alpha(C.placeCue, 0.8), on ? alpha(accent, 0.09) : C.panel);

    text(ctx, map.name, x + 18, y + 32, C.text, 17, "bold");
    text(ctx, map.difficulty, x + cw - 18, y + 32, accent, 13, "bold", "right");

    mapPreview(ctx, map, x + 18, y + 46, cw - 36, 200);

    let cy = y + 270;
    const rows: [string, string][] = [
      ["TOPOLOGY", map.topology],
      ["PATH STYLE", map.style],
      ["PATHS", String(map.paths.length)],
    ];
    for (const [k, v] of rows) {
      text(ctx, k, x + 18, cy, C.text3, 9);
      text(ctx, v.toUpperCase(), x + cw - 18, cy, C.text, 9, "bold", "right");
      cy += 13;
    }
    cy += 6;
    ctx.font = font(9);
    for (const line of wrap(ctx, map.blurb, cw - 36)) {
      text(ctx, line, x + 18, cy, C.text2, 9);
      cy += 11;
    }
    button(ctx, hits, `map:${map.id}`, "DEFEND THIS", x + 18, y + h - 42, cw - 36, 30, {
      accent, hot: on, filled: on, size: 12,
    });
  });

  button(ctx, hits, "back", "BACK", W / 2 - 70, 600, 140, 34, {
    accent: C.text2, hot: hot === "back" || sel === MAPS.length, size: 12,
  });
  text(ctx, "ESC RETURNS TO THE MAIN MENU", W / 2, 654, C.text3, 9, "", "center");
}

export function drawHowTo(ctx: CanvasRenderingContext2D, hits: Hits, hot: string | null) {
  veil(ctx, 0.92);
  text(ctx, "HOW TO PLAY", W / 2, 74, C.text, 30, "bold", "center");

  const col = (x: number, w: number, title: string, colour: string, body: [string, string][]) => {
    panel(ctx, x, 100, w, 500, alpha(colour, 0.45));
    text(ctx, title, x + 16, 128, colour, 13, "bold");
    let cy = 150;
    for (const [head, para] of body) {
      if (head) {
        text(ctx, head, x + 16, cy, C.text, 10, "bold");
        cy += 13;
      }
      ctx.font = font(9);
      for (const line of wrap(ctx, para, w - 32)) {
        text(ctx, line, x + 16, cy, C.text2, 9);
        cy += 11;
      }
      cy += 9;
    }
  };

  col(60, 380, "THE GOAL", C.integrity, [
    [
      "BREAK IT DOWN",
      "Unstable matter streams from an inlet along a fixed conduit toward a collector. Place towers beside the conduit and neutralize the matter before it escapes.",
    ],
    [
      "INTEGRITY",
      "Every unit that reaches the collector costs you integrity. At 0, containment fails. It never regenerates. An atom costs its remaining electrons — so partial damage still helps.",
    ],
    [
      "ENERGY",
      "Neutralizing a unit pays its energy bounty. You also earn a round-clear bonus, 5% interest each build phase (capped +50), and 1 energy per second left if you send a round early. Spend it on towers and upgrades; sell for 70% back (full refund in the build phase you placed it).",
    ],
    [
      "SHELLS ARE HIT POINTS",
      "Every unit carries electron shells. Any of three damage types — energy, kinetic, nuclear — strips them. What differs is a unit's TRAITS.",
    ],
  ]);

  col(460, 380, "THE THREE TRAITS", C.catalyst, [
    [
      "BONDED — CHIP ITS BONDS",
      "A molecule wraps its atoms in an outer bond pool: extra health ANY tower chips through. Kinetic (the Cleaver) chews it fastest, but an Emitter, Ionizer, Beam or Reactor all work — slower, not never. As the pool drains it sheds a spray of free atoms.",
    ],
    [
      "HEAVY — KINETIC OR NUCLEAR",
      "A radioactive isotope, immune to energy entirely. Only a Cleaver, a Reactor, or a Disruptor Beam cracks it. As it is worn down it DECAYS, shedding alpha (6-electron) and beta (2-electron) particles your strippers must clean up.",
    ],
    [
      "INERT — DETECT IT FIRST",
      "Sealed and untargetable until a detector reveals it. Detection comes from a Catalyst aura, a Reactor's Fallout zone, an Array Ionizer, or a Beam natively.",
    ],
    [
      "THEY STACK",
      "Late rounds combine them: a SHROUD is inert + heavy (detect AND kinetic/nuclear); a CHELATE is inert + bonded. No single tower answers them — a spread board does.",
    ],
  ]);

  col(860, 360, "CONTROLS", C.energy, [
    [
      "",
      "1-7 or click the shop — hold a tower. Click a legal spot to build. Esc / right-click cancels.",
    ],
    ["", "Click a built tower to select it. U upgrades, S sells."],
    ["", "T cycles targeting (first / last / nearest / farthest / strongest / weakest). I toggles inert priority."],
    ["", "Space starts the round; once a round is live, Space pauses in place — the board stays fully interactive."],
    ["", "F cycles game speed (1x / 2x / 3x). M mutes. Esc opens the pause menu."],
    [
      "SUPPORT",
      "A Catalyst reveals inert matter and excites everything in its field (+1 damage per hit). A Moderator slows matter — a heavy resists, and the boss is immune.",
    ],
    [
      "THE RUN",
      `${TOTAL_ROUNDS} rounds. A Macromass boss anchors rounds 10 and 20; it fragments into alpha and beta particles as it is worn down. Clear round ${TOTAL_ROUNDS} with integrity left to win.`,
    ],
  ]);

  button(ctx, hits, "back", "BACK", W / 2 - 70, 624, 140, 36, {
    accent: C.integrity, hot: hot === "back", size: 13,
  });
}

export function drawPauseMenu(
  ctx: CanvasRenderingContext2D,
  hits: Hits,
  hot: string | null,
  sel: number,
) {
  veil(ctx, 0.72);
  const cx = W / 2;
  panel(ctx, cx - 170, 210, 340, 300, alpha(C.integrity, 0.5));
  text(ctx, "PAUSED", cx, 268, C.text, 32, "bold", "center");
  text(ctx, "The board is frozen behind this menu.", cx, 292, C.text3, 9, "", "center");
  const items = [
    { id: "resume", label: "RESUME", c: C.integrity },
    { id: "restart", label: "RESTART", c: C.energy },
    { id: "quit", label: "QUIT TO MENU", c: C.alert },
  ];
  items.forEach((it, i) => {
    const y = 322 + i * 56;
    button(ctx, hits, it.id, it.label, cx - 130, y, 260, 42, {
      accent: it.c, hot: hot === it.id || sel === i, filled: sel === i, size: 13,
    });
  });
}

export interface EndInfo {
  score: number;
  round: number;
  integrity: number;
}

export function drawEnd(
  ctx: CanvasRenderingContext2D,
  hits: Hits,
  hot: string | null,
  sel: number,
  won: boolean,
  info: EndInfo,
  time: number,
) {
  veil(ctx, 0.86);
  const cx = W / 2;
  const accent = won ? C.integrity : C.alert;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(cx, 250, 0, cx, 250, 420);
  g.addColorStop(0, alpha(accent, 0.16 + Math.sin(time * 2) * 0.03));
  g.addColorStop(1, alpha(accent, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  ctx.save();
  ctx.textAlign = "center";
  ctx.font = font(won ? 62 : 58, "bold");
  ctx.shadowColor = alpha(accent, 0.6);
  ctx.shadowBlur = 24;
  ctx.fillStyle = accent;
  ctx.fillText(won ? "CONTAINED" : "CONTAINMENT FAILED", cx, 220);
  ctx.restore();

  text(
    ctx,
    won
      ? "Every round held. The reactor is stable."
      : "Integrity reached zero. The matter got out.",
    cx, 256, C.text2, 13, "", "center",
  );

  const rows: [string, string][] = won
    ? [
        ["FINAL SCORE", String(info.score)],
        ["ROUNDS SURVIVED", `${TOTAL_ROUNDS} / ${TOTAL_ROUNDS}`],
        ["INTEGRITY REMAINING", String(Math.max(0, Math.ceil(info.integrity)))],
      ]
    : [
        ["FINAL SCORE", String(info.score)],
        ["ROUND REACHED", `${info.round} / ${TOTAL_ROUNDS}`],
      ];

  panel(ctx, cx - 210, 292, 420, rows.length * 40 + 24, alpha(accent, 0.4));
  rows.forEach(([k, v], i) => {
    const y = 328 + i * 40;
    text(ctx, k, cx - 186, y, C.text3, 11);
    text(ctx, v, cx + 186, y, C.text, 22, "bold", "right");
  });

  const y0 = 292 + rows.length * 40 + 56;
  const items = [
    { id: "again", label: won ? "PLAY AGAIN" : "TRY AGAIN", c: accent },
    { id: "menu", label: "MENU", c: C.text2 },
  ];
  items.forEach((it, i) => {
    button(ctx, hits, it.id, it.label, cx - 150, y0 + i * 58, 300, 44, {
      accent: it.c, hot: hot === it.id || sel === i, filled: i === 0, size: 15,
    });
  });
}

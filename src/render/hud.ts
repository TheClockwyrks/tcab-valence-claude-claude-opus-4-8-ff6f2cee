/**
 * The HUD (specs/board.md, specs/flow.md): the top status bar and the right build panel,
 * drawn entirely in code in the palette — only their small icons are produced sprites.
 */
import { C, alpha, font } from "../core/palette";
import type { Game, Tower } from "../sim/game";
import { BUILD_SECONDS } from "../sim/game";
import { MATTER } from "../sim/matter";
import type { TowerKind } from "../sim/towers";
import { PRIORITIES, TOWERS, TOWER_ORDER } from "../sim/towers";
import { TOTAL_ROUNDS, previewKinds } from "../sim/waves";
import { img } from "./assets";
import { Hits, button, panel, roundRect, text, wrap } from "./ui";

export const PANEL = { x: 1000, y: 56, w: 280, h: 664 };
const BAR_H = 56;

export interface HudState {
  hoverShop: TowerKind | null;
  selected: Tower | null;
  held: TowerKind | null;
  hotId: string | null;
  speed: number;
  paused: boolean;
  muted: boolean;
}

// ── Status bar ──────────────────────────────────────────────────────────────────────

export function drawStatusBar(
  ctx: CanvasRenderingContext2D,
  hits: Hits,
  game: Game,
  st: HudState,
) {
  ctx.fillStyle = C.panel;
  ctx.fillRect(0, 0, 1280, BAR_H);
  ctx.strokeStyle = alpha(C.placeCue, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, BAR_H + 0.5);
  ctx.lineTo(1280, BAR_H + 0.5);
  ctx.stroke();

  // Energy.
  const eIcon = img("icons/energy.png");
  if (eIcon) ctx.drawImage(eIcon, 16, 20, 16, 16);
  text(ctx, String(Math.floor(game.energy)), 40, 33, C.energy, 20, "bold");
  text(ctx, "ENERGY", 40, 45, C.text3, 8);

  // Integrity — it turns to the alert colour as it runs low.
  const low = game.integrity <= game.startIntegrity * 0.3;
  const iIcon = img("icons/integrity.png");
  if (iIcon) ctx.drawImage(iIcon, 168, 20, 16, 16);
  const iCol = low ? C.alert : C.integrity;
  text(ctx, String(Math.max(0, Math.ceil(game.integrity))), 192, 33, iCol, 20, "bold");
  text(ctx, "INTEGRITY", 192, 45, low ? C.alert : C.text3, 8);
  if (low) {
    // A low-integrity alert pulse the player cannot miss.
    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(game.time * 7) * 0.25;
    roundRect(ctx, 160, 10, 128, 38, 3);
    ctx.strokeStyle = C.alert;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Round + progress / countdown / paused.
  text(ctx, `ROUND ${game.round} / ${TOTAL_ROUNDS}`, 330, 28, C.text, 15, "bold");
  let sub: string;
  let subCol: string = C.text2;
  if (st.paused) {
    sub = "PAUSED";
    subCol = C.energy;
  } else if (game.phase === "build") {
    sub =
      game.buildTimer === null
        ? "BUILD PHASE — START WHEN READY"
        : `BUILD PHASE — ${game.buildTimer.toFixed(1)}s`;
  } else {
    sub = "ROUND LIVE";
  }
  text(ctx, sub, 330, 44, subCol, 9);

  // The round's progress bar.
  const bw = 150;
  ctx.fillStyle = alpha(C.void, 0.7);
  ctx.fillRect(560, 24, bw, 8);
  const frac =
    game.phase === "build"
      ? game.buildTimer === null
        ? 0
        : 1 - game.buildTimer / BUILD_SECONDS
      : game.roundProgress;
  ctx.fillStyle = game.phase === "build" ? C.integrity : C.energy;
  ctx.fillRect(560, 24, bw * Math.max(0, Math.min(1, frac)), 8);
  ctx.strokeStyle = alpha(C.placeCue, 0.9);
  ctx.lineWidth = 1;
  ctx.strokeRect(560.5, 24.5, bw, 8);

  text(ctx, `SCORE ${game.score}`, 740, 33, C.text2, 12);

  // Global controls.
  button(ctx, hits, "speed", `${st.speed}x`, 1000, 14, 56, 28, {
    accent: C.energy, hot: st.hotId === "speed",
  });
  button(ctx, hits, "pause", st.paused ? "RESUME" : "PAUSE", 1064, 14, 76, 28, {
    accent: st.paused ? C.energy : C.integrity,
    hot: st.hotId === "pause",
    filled: st.paused,
  });
  button(ctx, hits, "mute", st.muted ? "UNMUTE" : "MUTE", 1148, 14, 72, 28, {
    accent: st.muted ? C.alert : C.moderator, hot: st.hotId === "mute",
  });
  button(ctx, hits, "menu", "ESC", 1228, 14, 40, 28, {
    accent: C.text2, hot: st.hotId === "menu",
  });
}

// ── Build panel ─────────────────────────────────────────────────────────────────────

const SHOP_Y = 66;
const SHOP_H = 38;
const INSPECT_Y = SHOP_Y + 7 * (SHOP_H + 3) + 10;

export function drawBuildPanel(
  ctx: CanvasRenderingContext2D,
  hits: Hits,
  game: Game,
  st: HudState,
) {
  ctx.fillStyle = C.panel;
  ctx.fillRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
  ctx.strokeStyle = alpha(C.placeCue, 0.8);
  ctx.beginPath();
  ctx.moveTo(PANEL.x + 0.5, PANEL.y);
  ctx.lineTo(PANEL.x + 0.5, 720);
  ctx.stroke();

  drawShop(ctx, hits, game, st);

  const inspectH = 606 - INSPECT_Y - 6;
  if (st.selected) drawInspector(ctx, hits, game, st, st.selected, INSPECT_Y, inspectH);
  else if (st.hoverShop) drawShopInfo(ctx, st.hoverShop, INSPECT_Y, inspectH);
  else drawPreview(ctx, game, INSPECT_Y, inspectH);

  drawRoundControl(ctx, hits, game, st);
}

function drawShop(ctx: CanvasRenderingContext2D, hits: Hits, game: Game, st: HudState) {
  text(ctx, "SHOP", PANEL.x + 12, SHOP_Y - 6, C.text3, 9, "bold");
  TOWER_ORDER.forEach((kind, i) => {
    const def = TOWERS[kind];
    const y = SHOP_Y + i * (SHOP_H + 3);
    const x = PANEL.x + 10;
    const w = PANEL.w - 20;
    const afford = game.energy >= def.cost;
    const held = st.held === kind;
    const hot = st.hotId === `shop:${kind}`;

    roundRect(ctx, x, y, w, SHOP_H, 3);
    ctx.fillStyle = held ? alpha(def.colour, 0.28) : hot ? alpha(def.colour, 0.12) : alpha(C.void, 0.5);
    ctx.fill();
    ctx.strokeStyle = held ? def.colour : afford ? alpha(def.colour, 0.55) : alpha(C.text3, 0.35);
    ctx.lineWidth = held ? 1.6 : 1;
    ctx.stroke();

    const icon = img(`icons/tower_${kind}.png`);
    if (icon) {
      ctx.save();
      if (!afford) ctx.globalAlpha = 0.4;
      ctx.drawImage(icon, x + 7, y + 9, 20, 20);
      ctx.restore();
    }

    text(ctx, def.name, x + 33, y + 17, afford ? C.text : C.text3, 11, "bold");
    text(
      ctx,
      def.support ? "AURA" : def.damageType!.toUpperCase(),
      x + 33, y + 30,
      afford ? alpha(def.colour, 0.95) : C.text3, 8,
    );
    text(ctx, String(def.cost), x + w - 8, y + 17, afford ? C.energy : C.text3, 12, "bold", "right");
    text(ctx, `[${i + 1}]`, x + w - 8, y + 30, C.text3, 8, "", "right");

    hits.add({ id: `shop:${kind}`, x, y, w, h: SHOP_H, enabled: true });
  });
}

/** The shop-hover info: role, range, what it targets, and its per-level effects. */
function drawShopInfo(ctx: CanvasRenderingContext2D, kind: TowerKind, y: number, h: number) {
  const def = TOWERS[kind];
  panel(ctx, PANEL.x + 10, y, PANEL.w - 20, h, alpha(def.colour, 0.5));
  const x = PANEL.x + 20;
  let cy = y + 20;
  text(ctx, def.name, x, cy, def.colour, 13, "bold");
  cy += 14;
  text(
    ctx,
    def.support ? "SUPPORT AURA" : `${def.damageType!.toUpperCase()} DAMAGE`,
    x, cy, C.text2, 9,
  );
  cy += 16;

  ctx.font = font(9);
  for (const line of wrap(ctx, def.role, PANEL.w - 40)) {
    text(ctx, line, x, cy, C.text2, 9);
    cy += 11;
  }
  cy += 6;

  const rows: [string, string][] = [["COST", String(def.cost)], ["RANGE", String(def.range)]];
  if (!def.support) {
    rows.push(["RATE", `${def.rate}/s`], ["DAMAGE", `${def.damage} shells`]);
    rows.push(["TARGETS", "first (changeable)"]);
  } else {
    rows.push(["AFFECTS", "every unit in field"]);
  }
  if (def.detects) rows.push(["DETECTS", "sees inert natively"]);
  for (const [k, v] of rows) {
    text(ctx, k, x, cy, C.text3, 9);
    text(ctx, v, PANEL.x + PANEL.w - 20, cy, C.text, 9, "", "right");
    cy += 12;
  }

  cy += 6;
  text(ctx, "TIER II", x, cy, C.text3, 8, "bold");
  cy += 11;
  ctx.font = font(9);
  const t2 = def.support ? "+14 range." : "+12 range, x1.15 fire rate, +1 damage.";
  for (const line of wrap(ctx, t2, PANEL.w - 40)) {
    text(ctx, line, x, cy, C.text2, 9);
    cy += 11;
  }
  cy += 4;
  text(ctx, "TIER III — ONE BRANCH", x, cy, C.text3, 8, "bold");
  cy += 11;
  for (const b of def.branches) {
    text(ctx, b.name, x, cy, def.colour, 9, "bold");
    cy += 10;
    ctx.font = font(8);
    for (const line of wrap(ctx, b.desc, PANEL.w - 44)) {
      text(ctx, line, x + 6, cy, C.text2, 8);
      cy += 9;
    }
    cy += 3;
  }
}

/** The selected-tower inspector: tier, branch, live stats, upgrade, sell, targeting. */
function drawInspector(
  ctx: CanvasRenderingContext2D,
  hits: Hits,
  game: Game,
  st: HudState,
  t: Tower,
  y: number,
  h: number,
) {
  const def = TOWERS[t.kind];
  panel(ctx, PANEL.x + 10, y, PANEL.w - 20, h, alpha(def.colour, 0.6));
  const x = PANEL.x + 20;
  const right = PANEL.x + PANEL.w - 20;
  let cy = y + 20;

  const tierName = ["I", "II", "III"][t.tier - 1];
  text(ctx, def.name, x, cy, def.colour, 13, "bold");
  text(ctx, `TIER ${tierName}`, right, cy, C.text, 11, "bold", "right");
  cy += 13;
  const branchName = t.branch ? def.branches.find((b) => b.id === t.branch)!.name : null;
  text(
    ctx,
    def.support ? "SUPPORT AURA" : `${def.damageType!.toUpperCase()} DAMAGE`,
    x, cy, C.text2, 9,
  );
  if (branchName) text(ctx, branchName, right, cy, def.colour, 9, "bold", "right");
  cy += 15;

  const s = t.stats;
  const rows: [string, string][] = [["RANGE", s.range.toFixed(0)]];
  if (!def.support) {
    rows.push(["FIRE RATE", `${s.rate.toFixed(2)}/s`], ["DAMAGE", `${s.damage} shells`]);
    if (s.bondBonus > 1) rows.push(["VS BONDS", `x${s.bondBonus}`]);
    if (s.heavyBonus > 0) rows.push(["VS HEAVIES", `+${s.heavyBonus}`]);
    if (s.splashRadius > 0) rows.push(["SPLASH", `r${s.splashRadius}`]);
    if (s.maxTargets > 1) rows.push(["TARGETS", `up to ${s.maxTargets}`]);
    if (s.pierce > 0) rows.push(["PIERCE", s.pierce > 90 ? "whole lane" : `+${s.pierce}`]);
    rows.push(["SEES INERT", s.detects ? "yes" : "only if revealed"]);
  } else if (t.kind === "catalyst") {
    rows.push(["EXCITE", `+${s.exciteBonus} per hit`], ["REVEAL LINGERS", `${s.revealLinger}s`]);
  } else {
    rows.push(["SLOW", `x${s.slowFactor}`], ["VS HEAVY", `x${s.heavySlowFactor}`]);
    if (s.brittle) rows.push(["BRITTLE", "+1 per hit"]);
    rows.push(["VS BOSS", "immune"]);
  }
  if (s.falloutZone) rows.push(["FALLOUT", "r46, 3/s, 3s, reveals"]);
  for (const [k, v] of rows) {
    text(ctx, k, x, cy, C.text3, 9);
    text(ctx, v, right, cy, C.text, 9, "", "right");
    cy += 12;
  }
  cy += 4;

  // Targeting + inert priority — damage towers only; the auras have no single target.
  if (!def.support) {
    button(ctx, hits, "priority", `TARGET: ${t.priority.toUpperCase()}`, x, cy, 156, 22, {
      accent: C.integrity, hot: st.hotId === "priority", size: 9,
    });
    button(ctx, hits, "inert", t.inertPriority ? "INERT ✓" : "INERT ✗", x + 162, cy, 78, 22, {
      accent: t.inertPriority ? C.catalyst : C.text3,
      hot: st.hotId === "inert",
      filled: t.inertPriority,
      size: 9,
    });
    cy += 28;
  }

  // Upgrade: tier II is one control; at tier III the two branches are presented.
  const bw = PANEL.w - 40;
  if (t.tier === 1) {
    const cost = game.upgradeCostOf(t);
    button(ctx, hits, "upgrade", `UPGRADE TO II — ${cost}`, x, cy, bw, 26, {
      accent: C.energy, enabled: game.energy >= cost, hot: st.hotId === "upgrade", size: 10,
    });
    cy += 32;
  } else if (t.tier === 2) {
    const cost = game.upgradeCostOf(t);
    text(ctx, `TIER III — CHOOSE A BRANCH (${cost})`, x, cy + 8, C.text3, 8, "bold");
    cy += 16;
    for (const b of def.branches) {
      button(ctx, hits, `branch:${b.id}`, b.name, x, cy, bw, 22, {
        accent: def.colour, enabled: game.energy >= cost,
        hot: st.hotId === `branch:${b.id}`, size: 10,
      });
      cy += 24;
      ctx.font = font(8);
      for (const line of wrap(ctx, b.desc, bw - 4)) {
        text(ctx, line, x + 2, cy + 6, C.text2, 8);
        cy += 9;
      }
      cy += 5;
    }
  } else {
    const b = def.branches.find((x2) => x2.id === t.branch)!;
    text(ctx, `${b.name} — MAX TIER`, x, cy + 8, def.colour, 9, "bold");
    cy += 16;
    ctx.font = font(8);
    for (const line of wrap(ctx, b.desc, bw)) {
      text(ctx, line, x, cy + 6, C.text2, 8);
      cy += 9;
    }
    cy += 8;
  }

  const refund = game.refundOf(t);
  const full = t.fullRefund && game.phase === "build";
  button(
    ctx, hits, "sell",
    `SELL — ${refund}${full ? " (FULL)" : ""}`,
    x, y + h - 30, bw, 24,
    { accent: C.alert, hot: st.hotId === "sell", size: 10 },
  );
}

/** The next-round preview: the coming round's types and what each asks of the board. */
function drawPreview(ctx: CanvasRenderingContext2D, game: Game, y: number, h: number) {
  panel(ctx, PANEL.x + 10, y, PANEL.w - 20, h);
  const x = PANEL.x + 20;
  let cy = y + 20;
  const next = game.phase === "build" ? game.round : Math.min(TOTAL_ROUNDS, game.round);
  text(ctx, game.phase === "build" ? "NEXT ROUND" : "THIS ROUND", x, cy, C.integrity, 12, "bold");
  text(ctx, `${next}`, PANEL.x + PANEL.w - 20, cy, C.text, 12, "bold", "right");
  cy += 8;
  ctx.strokeStyle = alpha(C.placeCue, 0.8);
  ctx.beginPath();
  ctx.moveTo(x, cy);
  ctx.lineTo(PANEL.x + PANEL.w - 20, cy);
  ctx.stroke();
  cy += 16;

  for (const kind of previewKinds(next)) {
    const def = MATTER[kind];
    const colour =
      kind === "macromass" ? C.boss
      : def.traits.includes("heavy") ? C.heavy
      : def.traits.includes("inert") ? C.inert
      : def.traits.includes("bonded") ? C.bond
      : C.elementI;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x + 4, cy - 3, 4, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, def.name, x + 14, cy, C.text, 10, "bold");
    const traits = def.traits.length ? def.traits.join("+") : "—";
    text(ctx, traits, PANEL.x + PANEL.w - 20, cy, colour, 8, "", "right");
    cy += 11;
    ctx.font = font(8);
    for (const line of wrap(ctx, def.asks, PANEL.w - 48)) {
      text(ctx, line, x + 14, cy, C.text2, 8);
      cy += 9;
    }
    cy += 6;
    if (cy > y + h - 16) break;
  }
}

function drawRoundControl(ctx: CanvasRenderingContext2D, hits: Hits, game: Game, st: HudState) {
  const x = PANEL.x + 10;
  const w = PANEL.w - 20;
  const y = 612;
  if (game.phase === "build") {
    const early = game.buildTimer !== null && game.buildTimer > 0;
    const label = early
      ? `SEND EARLY  +${Math.floor(game.buildTimer!)}`
      : "START ROUND";
    button(ctx, hits, "start", label, x, y, w, 40, {
      accent: C.energy, hot: st.hotId === "start", filled: true, size: 13,
    });
    text(
      ctx,
      early ? "Sending early pays 1 energy per second left." : "Lay your board, then commit.",
      x + w / 2, y + 54, C.text3, 8, "", "center",
    );
  } else {
    panel(ctx, x, y, w, 40, alpha(C.energy, 0.35));
    text(ctx, "ROUND LIVE", x + w / 2, y + 18, C.energy, 12, "bold", "center");
    text(
      ctx,
      `${game.units.length} units on the board`,
      x + w / 2, y + 32, C.text2, 8, "", "center",
    );
  }
  button(ctx, hits, "speed2", `SPEED ${st.speed}x`, x, y + 62, w * 0.48, 24, {
    accent: C.energy, hot: st.hotId === "speed2", size: 9,
  });
  button(ctx, hits, "pause2", st.paused ? "RESUME" : "PAUSE", x + w * 0.52, y + 62, w * 0.48, 24, {
    accent: st.paused ? C.energy : C.integrity, hot: st.hotId === "pause2", size: 9,
  });
}

export { PRIORITIES };

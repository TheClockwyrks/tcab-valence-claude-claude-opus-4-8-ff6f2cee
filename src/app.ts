/**
 * The app: the state machine, input, the fixed-timestep loop, and the render pass.
 *
 * The simulation runs on a fixed tick decoupled from rendering (specs/controls.md); the
 * speed control scales how many ticks pass per real second and pause halts them entirely.
 */
import { C, alpha } from "./core/palette";
import { Audio } from "./audio/audio";
import { loadSprites } from "./render/assets";
import { drawBoard, drawRange } from "./render/board";
import { FxLayer } from "./render/fx";
import { drawStatusBar, drawBuildPanel, type HudState } from "./render/hud";
import { drawEnd, drawHowTo, drawMapSelect, drawPauseMenu, drawTitle } from "./render/menus";
import { drawGhost, drawShot, drawTower, drawZone } from "./render/towers";
import { drawUnit } from "./render/units";
import { Hits } from "./render/ui";
import { BOARD, Game, TICK, type Tower } from "./sim/game";
import { MAPS, mapById, type GameMap } from "./sim/maps";
import { PRIORITIES, TOWERS, TOWER_ORDER, type Branch, type TowerKind } from "./sim/towers";

const W = 1280;
const H = 720;
const SPEEDS = [1, 2, 3];

type Screen = "title" | "maps" | "how" | "play" | "paused" | "won" | "lost";

/** Starting energy and integrity for the CONTAINMENT campaign (specs/mode.md). */
const START_ENERGY = 500;
const START_INTEGRITY = 100;

export class App {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly hits = new Hits();
  private readonly fx: FxLayer;
  private readonly audio = new Audio();

  private screen: Screen = "title";
  private game: Game | null = null;
  private mapId = MAPS[0].id;

  private held: TowerKind | null = null;
  private selected: Tower | null = null;
  private hoverShop: TowerKind | null = null;
  private hotId: string | null = null;
  private menuSel = 0;

  private speedIndex = 0;
  /** The in-place pause: ticks freeze but the board stays fully interactive. */
  private paused = false;

  private mouse = { x: 0, y: 0, inBoard: false };
  private accumulator = 0;
  private last = 0;
  private clock = 0;
  /** A dim slice of a live board behind the title, for atmosphere. */
  private attract: Game | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas is unavailable");
    this.ctx = ctx;
    this.fx = new FxLayer(ctx);
  }

  async start(): Promise<void> {
    await loadSprites();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.bindInput();
    this.attract = this.makeAttract();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ── Stage fit ─────────────────────────────────────────────────────────────────────

  /**
   * Fit the whole 1280x720 stage into the window, preserving 16:9 and letterboxing the
   * remainder. The canvas element itself is kept exactly 16:9 (the body's background is
   * the letterbox), which also keeps the particle field's aspect matched to the canvas so
   * bursts composite round rather than stretched.
   */
  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    const cssW = W * scale;
    const cssH = H * scale;
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
  }

  private toStage(ev: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / r.width) * W,
      y: ((ev.clientY - r.top) / r.height) * H,
    };
  }

  // ── Input ─────────────────────────────────────────────────────────────────────────

  private bindInput() {
    const c = this.canvas;
    c.addEventListener("mousemove", (e) => {
      const p = this.toStage(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.inBoard = p.x < BOARD.x1 && p.y > BOARD.y0;
      const r = this.hits.at(p.x, p.y);
      this.hotId = r?.enabled ? r.id : null;
      this.hoverShop =
        r && r.id.startsWith("shop:") ? (r.id.slice(5) as TowerKind) : null;
      c.style.cursor = r?.enabled ? "pointer" : this.held ? "crosshair" : "default";
    });
    c.addEventListener("mouseleave", () => {
      this.hotId = null;
      this.hoverShop = null;
    });
    c.addEventListener("mousedown", (e) => {
      void this.audio.start();
      if (e.button === 2) {
        this.held = null;
        return;
      }
      const p = this.toStage(e);
      this.click(p.x, p.y);
    });
    c.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", (e) => {
      void this.audio.start();
      this.key(e);
    });
  }

  private click(x: number, y: number) {
    const region = this.hits.at(x, y);
    const id = region?.enabled ? region.id : null;

    switch (this.screen) {
      case "title":
        if (id === "containment") this.screen = "maps";
        else if (id === "how") this.screen = "how";
        this.menuSel = 0;
        return;
      case "maps":
        if (id === "back") { this.screen = "title"; this.menuSel = 0; }
        else if (id?.startsWith("map:")) this.begin(id.slice(4));
        return;
      case "how":
        if (id === "back") { this.screen = "title"; this.menuSel = 0; }
        return;
      case "paused":
        if (id === "resume") { this.screen = "play"; this.paused = false; }
        else if (id === "restart") this.begin(this.mapId);
        else if (id === "quit") this.toTitle();
        return;
      case "won":
      case "lost":
        if (id === "again") this.begin(this.mapId);
        else if (id === "menu") this.toTitle();
        return;
      case "play":
        this.playClick(x, y, id);
    }
  }

  private playClick(x: number, y: number, id: string | null) {
    const g = this.game;
    if (!g) return;

    if (id) {
      if (id.startsWith("shop:")) {
        const kind = id.slice(5) as TowerKind;
        this.held = this.held === kind ? null : kind;
        this.selected = null;
        return;
      }
      switch (id) {
        case "start": g.startRound(); this.paused = false; return;
        case "speed": case "speed2":
          this.speedIndex = (this.speedIndex + 1) % SPEEDS.length; return;
        case "pause": case "pause2": this.paused = !this.paused; return;
        case "mute": this.audio.toggleMute(); return;
        case "menu": this.screen = "paused"; this.menuSel = 0; return;
        case "upgrade": if (this.selected) g.upgrade(this.selected); return;
        case "branch:a": case "branch:b":
          if (this.selected) g.upgrade(this.selected, id.slice(7) as Branch);
          return;
        case "sell":
          if (this.selected) { g.sell(this.selected); this.selected = null; }
          return;
        case "priority": this.cyclePriority(); return;
        case "inert":
          if (this.selected) this.selected.inertPriority = !this.selected.inertPriority;
          return;
      }
      return;
    }

    // A click on the board: place the held tower, or select/deselect a built one.
    if (x >= BOARD.x1 || y <= BOARD.y0) return;
    if (this.held) {
      const built = g.build(this.held, x, y);
      if (built) {
        this.selected = null;
        // Build mode stays active so several of a type can be placed in a row.
      }
      return;
    }
    const hit = g.towers.find((t) => Math.hypot(t.x - x, t.y - y) <= 18);
    this.selected = hit ?? null;
  }

  private cyclePriority() {
    const t = this.selected;
    if (!t || TOWERS[t.kind].support) return;
    t.priority = PRIORITIES[(PRIORITIES.indexOf(t.priority) + 1) % PRIORITIES.length];
  }

  private key(e: KeyboardEvent) {
    const k = e.key;
    const menuScreens: Screen[] = ["title", "maps", "how", "paused", "won", "lost"];

    if (menuScreens.includes(this.screen)) {
      const counts: Record<string, number> = {
        title: 2, maps: MAPS.length + 1, how: 1, paused: 3, won: 2, lost: 2,
      };
      const n = counts[this.screen];
      if (k === "ArrowDown" || k === "s" || k === "S") {
        this.menuSel = (this.menuSel + 1) % n; e.preventDefault(); return;
      }
      if (k === "ArrowUp" || k === "w" || k === "W") {
        this.menuSel = (this.menuSel + n - 1) % n; e.preventDefault(); return;
      }
      if (k === "Enter" || k === " ") {
        e.preventDefault();
        this.confirmMenu();
        return;
      }
      if (k === "Escape") {
        if (this.screen === "maps" || this.screen === "how") { this.screen = "title"; this.menuSel = 0; }
        else if (this.screen === "paused") { this.screen = "play"; this.paused = false; }
        return;
      }
      return;
    }

    if (this.screen !== "play" || !this.game) return;
    const g = this.game;

    if (k >= "1" && k <= "7") {
      const kind = TOWER_ORDER[Number(k) - 1];
      this.held = this.held === kind ? null : kind;
      this.selected = null;
      return;
    }
    switch (k) {
      case " ":
        e.preventDefault();
        // Space starts/sends the round while the build phase runs; once a round is live
        // there is no round to send, so the key becomes the in-place pause toggle.
        if (g.phase === "build") { g.startRound(); this.paused = false; }
        else this.paused = !this.paused;
        return;
      case "Escape":
        // Esc first cancels a held tower or a selection; otherwise it opens the menu.
        if (this.held) this.held = null;
        else if (this.selected) this.selected = null;
        else { this.screen = "paused"; this.menuSel = 0; }
        return;
      case "u": case "U": if (this.selected) g.upgrade(this.selected); return;
      case "s": case "S":
        if (this.selected) { g.sell(this.selected); this.selected = null; }
        return;
      case "t": case "T": this.cyclePriority(); return;
      case "i": case "I":
        if (this.selected && !TOWERS[this.selected.kind].support) {
          this.selected.inertPriority = !this.selected.inertPriority;
        }
        return;
      case "f": case "F":
        this.speedIndex = (this.speedIndex + 1) % SPEEDS.length; return;
      case "m": case "M": this.audio.toggleMute(); return;
    }
  }

  private confirmMenu() {
    switch (this.screen) {
      case "title":
        if (this.menuSel === 0) this.screen = "maps";
        else this.screen = "how";
        this.menuSel = 0;
        return;
      case "maps":
        if (this.menuSel < MAPS.length) this.begin(MAPS[this.menuSel].id);
        else { this.screen = "title"; this.menuSel = 0; }
        return;
      case "how":
        this.screen = "title"; this.menuSel = 0; return;
      case "paused":
        if (this.menuSel === 0) { this.screen = "play"; this.paused = false; }
        else if (this.menuSel === 1) this.begin(this.mapId);
        else this.toTitle();
        return;
      case "won":
      case "lost":
        if (this.menuSel === 0) this.begin(this.mapId);
        else this.toTitle();
        return;
    }
  }

  // ── State transitions ─────────────────────────────────────────────────────────────

  private begin(mapId: string) {
    this.mapId = mapId;
    this.game = new Game(mapById(mapId), START_ENERGY, START_INTEGRITY);
    this.screen = "play";
    this.held = null;
    this.selected = null;
    this.paused = false;
    this.speedIndex = 0;
    this.menuSel = 0;
    this.fx.clear();
    void this.audio.start();
    this.audio.resumeMusic();
  }

  private toTitle() {
    this.screen = "title";
    this.game = null;
    this.menuSel = 0;
    this.fx.clear();
    this.attract = this.makeAttract();
  }

  /** A self-playing board that idles behind the title screen. */
  private makeAttract(): Game {
    const g = new Game(MAPS[0], 0, 100);
    g.startRound();
    return g;
  }

  // ── Loop ──────────────────────────────────────────────────────────────────────────

  private frame(now: number) {
    const dtReal = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.clock += dtReal;

    const speed = SPEEDS[this.speedIndex];
    const g = this.game;

    if (this.screen === "play" && g && !this.paused) {
      this.accumulator += dtReal * speed;
      let guard = 0;
      while (this.accumulator >= TICK && guard++ < 12) {
        this.accumulator -= TICK;
        g.tick();
        if (g.outcome !== "playing") break;
      }
      this.consume(g);
      if (g.outcome === "won") { this.screen = "won"; this.menuSel = 0; }
      else if (g.outcome === "lost") { this.screen = "lost"; this.menuSel = 0; }
    } else if (this.screen === "title" && this.attract) {
      // The attract board keeps ticking so the title has life behind it.
      this.accumulator += dtReal;
      let guard = 0;
      while (this.accumulator >= TICK && guard++ < 6) {
        this.accumulator -= TICK;
        this.attract.tick();
      }
      if (this.attract.outcome !== "playing" || this.attract.integrity < 40) {
        this.attract = this.makeAttract();
      }
      this.attract.events.length = 0;
    } else {
      this.accumulator = 0;
      if (g) g.events.length = 0;
    }

    this.render(dtReal);
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Drain the simulation's events into the produced particle bursts and audio cues. */
  private consume(g: Game) {
    for (const ev of g.events) {
      switch (ev.t) {
        case "strip":
          this.fx.spawn("strip_spark", ev.x, ev.y, 0.85);
          this.audio.play("strip");
          break;
        case "bondsnap":
          this.fx.spawn("bond_snap", ev.x, ev.y);
          this.audio.play("bond_snap");
          break;
        case "split":
          this.fx.spawn("split_flash", ev.x, ev.y, 1.15);
          this.audio.play("nuclear_crack");
          break;
        case "neutralize":
          this.fx.spawn("neutralize", ev.x, ev.y);
          this.audio.play("neutralize");
          break;
        case "reveal":
          this.fx.spawn("reveal_pulse", ev.x, ev.y);
          this.audio.play("reveal");
          break;
        case "muzzle":
          this.fx.spawn("muzzle", ev.x, ev.y, 0.7);
          break;
        case "leak":
          this.fx.spawn("leak", ev.x, ev.y, 1.2);
          this.audio.play("leak_alarm");
          break;
        case "shot":
          this.audio.play("shot");
          break;
        case "build":
          this.audio.play("build");
          break;
      }
    }
    g.events.length = 0;
  }

  // ── Render ────────────────────────────────────────────────────────────────────────

  private render(dt: number) {
    const ctx = this.ctx;
    const scale = this.canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = C.void;
    ctx.fillRect(0, 0, W, H);

    this.hits.reset();

    const board = this.screen === "play" || this.screen === "paused" ? this.game : null;
    if (board) {
      this.drawPlay(board, dt);
    } else if (this.attract && this.screen === "title") {
      ctx.save();
      ctx.globalAlpha = 0.5;
      drawBoard(ctx, this.attract.map, this.clock);
      for (const u of this.attract.units) drawUnit(ctx, this.attract, u, this.clock, u.pos.x, u.pos.y);
      ctx.restore();
    } else {
      ctx.fillStyle = C.substrate;
      ctx.fillRect(0, 0, W, H);
    }

    switch (this.screen) {
      case "title": drawTitle(ctx, this.hits, this.hotId, this.menuSel, this.clock); break;
      case "maps": drawMapSelect(ctx, this.hits, this.hotId, this.menuSel); break;
      case "how": drawHowTo(ctx, this.hits, this.hotId); break;
      case "paused": drawPauseMenu(ctx, this.hits, this.hotId, this.menuSel); break;
      case "won":
      case "lost":
        if (this.game) {
          drawEnd(
            ctx, this.hits, this.hotId, this.menuSel,
            this.screen === "won",
            { score: this.game.score, round: this.game.round, integrity: this.game.integrity },
            this.clock,
          );
        }
        break;
      case "play": break;
    }
  }

  private drawPlay(g: Game, dt: number) {
    const ctx = this.ctx;
    drawBoard(ctx, g.map, this.clock);

    for (const z of g.zones) drawZone(ctx, z, this.clock);

    // Aura fields sit under the units; the damage towers over them.
    for (const t of g.towers) {
      if (TOWERS[t.kind].support) drawTower(ctx, t, this.clock, t === this.selected);
    }
    for (const u of g.units) drawUnit(ctx, g, u, this.clock, u.pos.x, u.pos.y);
    for (const t of g.towers) {
      if (!TOWERS[t.kind].support) drawTower(ctx, t, this.clock, t === this.selected);
    }
    for (const s of g.shots) drawShot(ctx, s);

    // The produced particle systems, simulated live over the board.
    ctx.save();
    ctx.beginPath();
    ctx.rect(BOARD.x0, BOARD.y0, BOARD.x1 - BOARD.x0, BOARD.y1 - BOARD.y0);
    ctx.clip();
    this.fx.render(this.paused ? 0 : dt);
    ctx.restore();

    if (this.selected) {
      drawRange(ctx, this.selected.x, this.selected.y, this.selected.stats.range, TOWERS[this.selected.kind].colour);
    }
    if (this.held && this.mouse.inBoard) {
      const check = g.canPlace(this.held, this.mouse.x, this.mouse.y);
      drawRange(
        ctx, this.mouse.x, this.mouse.y, TOWERS[this.held].range,
        TOWERS[this.held].colour, check.ok,
      );
      drawGhost(ctx, this.held, this.mouse.x, this.mouse.y, check.ok);
      if (!check.ok) {
        ctx.fillStyle = C.alert;
        ctx.font = "bold 10px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(check.reason.toUpperCase(), this.mouse.x, this.mouse.y - 24);
      }
    }

    // A clear frozen read while the game is paused in place, with no menu over it.
    if (this.paused && this.screen === "play") {
      ctx.save();
      ctx.strokeStyle = alpha(C.energy, 0.5 + Math.sin(this.clock * 5) * 0.2);
      ctx.lineWidth = 2;
      ctx.strokeRect(BOARD.x0 + 1, BOARD.y0 + 1, BOARD.x1 - BOARD.x0 - 2, BOARD.y1 - BOARD.y0 - 2);
      ctx.fillStyle = alpha(C.energy, 0.85);
      ctx.font = "bold 13px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText("PAUSED — THE BOARD IS STILL YOURS", (BOARD.x0 + BOARD.x1) / 2, BOARD.y0 + 24);
      ctx.restore();
    }

    const st: HudState = {
      hoverShop: this.hoverShop,
      selected: this.selected,
      held: this.held,
      hotId: this.hotId,
      speed: SPEEDS[this.speedIndex],
      paused: this.paused,
      muted: this.audio.muted,
    };
    drawStatusBar(ctx, this.hits, g, st);
    drawBuildPanel(ctx, this.hits, g, st);
  }
}

export type { GameMap };

/**
 * The hand-authored map set (specs/board.md). Difficulty is **topology, not numbers** —
 * every map runs the identical 20-round campaign, economy, matter roster and towers; a
 * harder map is harder only because its layout is harder to cover.
 *
 * The set covers all three required topologies (single / branching / multiple-separate)
 * and both required path styles (smooth curves and straight right-angle runs).
 */
import { catmullRom, Path, rightAngle, v2, type Vec2 } from "../core/geom";

export type Topology = "single" | "branching" | "multiple";
export type PathStyle = "curved" | "straight";
export type Difficulty = "EASY" | "MEDIUM" | "HARD";

export interface GameMap {
  id: string;
  name: string;
  difficulty: Difficulty;
  topology: Topology;
  style: PathStyle;
  blurb: string;
  paths: Path[];
  /** Distinct inlet mouths, de-duplicated across paths that share an entry. */
  inlets: Vec2[];
  /** Distinct collectors, de-duplicated across paths that drain to one exit. */
  collectors: Vec2[];
}

/** The visible conduit channel's half-width, and the clearance a tower must keep beyond it. */
export const PATH_HALF_WIDTH = 11;
export const PATH_CLEARANCE = 5;

const dedupe = (pts: Vec2[]): Vec2[] => {
  const out: Vec2[] = [];
  for (const p of pts) if (!out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 12)) out.push(p);
  return out;
};

function make(
  spec: Omit<GameMap, "paths" | "inlets" | "collectors">,
  polylines: Vec2[][],
): GameMap {
  const paths = polylines.map((p) => new Path(p));
  return {
    ...spec,
    paths,
    inlets: dedupe(paths.map((p) => p.pts[0])),
    collectors: dedupe(paths.map((p) => p.pts[p.pts.length - 1])),
  };
}

// ── EASY — one inlet, one collector, one unbroken curved serpentine ──────────────────
// A single sweeping route: three long horizontal runs joined by smooth bends. Every unit
// travels it, and one well-placed tower line covers a lot of it.
const NUCLEUS_LINE = make(
  {
    id: "nucleus-line",
    name: "NUCLEUS LINE",
    difficulty: "EASY",
    topology: "single",
    style: "curved",
    blurb: "One conduit, end to end. Every unit takes the same road — build a kill box.",
  },
  [
    catmullRom([
      v2(-30, 150), v2(160, 150), v2(400, 150), v2(620, 150),
      v2(770, 185), v2(825, 275), v2(800, 362), v2(690, 398),
      v2(500, 398), v2(300, 398), v2(178, 434), v2(148, 522),
      v2(205, 596), v2(335, 618), v2(560, 618), v2(800, 618), v2(1030, 618),
    ]),
  ],
);

// ── MEDIUM — a branching fork, drawn as straight runs with 90° corners ───────────────
// One shared trunk out of the inlet, two distinct lanes, then a shared final run into one
// collector. The trunk and the final run are the premium spots — a tower there covers both
// lanes — and there are deliberately few of them.
const TRUNK: Vec2[] = [v2(-30, 388), v2(200, 388)];
const FINAL: Vec2[] = [v2(700, 388), v2(1030, 388)];
const FISSION_FORK = make(
  {
    id: "fission-fork",
    name: "FISSION FORK",
    difficulty: "MEDIUM",
    topology: "branching",
    style: "straight",
    blurb: "A trunk forks into two lanes and rejoins. Cover both — or pay at the merge.",
  },
  [
    rightAngle([
      ...TRUNK,
      v2(200, 140), v2(420, 140), v2(420, 240), v2(700, 240), v2(700, 388),
      ...FINAL,
    ]),
    rightAngle([
      ...TRUNK,
      v2(200, 636), v2(420, 636), v2(420, 530), v2(700, 530), v2(700, 388),
      ...FINAL,
    ]),
  ],
);

// ── HARD — three fully independent curved tracks, each with its own inlet and collector ─
// No stretch is shared, so coverage can never be doubled up: every front costs its own
// towers, and one board's worth of energy has to hold three of them.
const PARALLEL_CHAMBERS = make(
  {
    id: "parallel-chambers",
    name: "PARALLEL CHAMBERS",
    difficulty: "HARD",
    topology: "multiple",
    style: "curved",
    blurb: "Three separate tracks, three fronts. Nothing is shared. Spread thin and pray.",
  },
  [
    catmullRom([
      v2(-30, 122), v2(150, 122), v2(310, 214), v2(480, 214),
      v2(640, 122), v2(810, 122), v2(940, 186), v2(1030, 226),
    ]),
    catmullRom([
      v2(-30, 432), v2(140, 432), v2(292, 340), v2(470, 340),
      v2(640, 432), v2(820, 432), v2(958, 372), v2(1030, 340),
    ]),
    catmullRom([
      v2(-30, 600), v2(170, 600), v2(322, 690), v2(500, 690),
      v2(660, 600), v2(840, 600), v2(978, 656), v2(1030, 690),
    ]),
  ],
);

export const MAPS: GameMap[] = [NUCLEUS_LINE, FISSION_FORK, PARALLEL_CHAMBERS];

export const mapById = (id: string): GameMap => MAPS.find((m) => m.id === id) ?? MAPS[0];

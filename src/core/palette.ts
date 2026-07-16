/** The canonical Valence palette (specs/overview.md). Every colour the game draws. */
export const C = {
  void: "#090d13",
  substrate: "#10171f",
  path: "#22303e",
  pathGlow: "#3d6b8c",
  placeCue: "#2b3d4e",
  energy: "#ffcf4a",
  integrity: "#46d6e6",
  elementI: "#7fe0a0",
  elementII: "#6cb6ff",
  shells: "#eaf3ff",
  bond: "#93a6ba",
  inert: "#c4cbd6",
  heavy: "#c7e14a",
  boss: "#a45cff",
  dmgEnergy: "#4aa6ff",
  emitter: "#8fb9ff",
  dmgKinetic: "#ff8646",
  dmgNuclear: "#ff5470",
  beam: "#c9f24a",
  catalyst: "#e267c8",
  moderator: "#46d6c2",
  alert: "#ff5a52",
  panel: "#121821",
  text: "#e8eef5",
  text2: "#93a2b2",
  text3: "#5d6b7a",
} as const;

/** A system monospace stack — no downloaded web font, so the game renders identically offline. */
export const MONO =
  'ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace';

export const font = (px: number, weight: "" | "bold" = "") =>
  `${weight ? weight + " " : ""}${px}px ${MONO}`;

/** `#rrggbb` + alpha `0..1` → `rgba(...)`, for glow rims and dimmed chrome. */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Blend two `#rrggbb` colours; `t = 0` → `a`, `t = 1` → `b`. */
export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) =>
    Math.round((((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t));
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

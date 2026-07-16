#!/usr/bin/env bash
# Shared helpers for the Valence sprite generators (see tools/ASSET_BRIEF.md).
#
# Every generator sources this, then calls `canvas <slug> <w> <h> <outpath>` and issues
# ops. The `draw` config's `preview` path IS the rendered PNG, so finished art lands
# directly in /work/assets/... ; all config/action logs go to the scratch dir.
#
# Verified `draw` semantics (do not re-derive):
#   * ops REPLACE pixels — `#rrggbbaa` writes straight alpha, it does not blend.
#     => draw soft glow halos FIRST, then the opaque body over them.
#   * `mirror-horizontal --axis-x N` reflects column N-1 onto N, i.e. symmetry about
#     the line x = N-0.5. For a W-wide canvas, --axis-x W/2 is the true canvas centre.
#     => symmetric sprites are drawn in the LEFT half only (centre column W/2-1),
#        then mirrored; the result is exactly centred, which matters for the rotating
#        tower heads (the game rotates about the canvas centre).
#   * flag names are `--width/--height` and `--x0/--y0/--x1/--y1`.

set -euo pipefail

SCRATCH="${SCRATCH:-/tmp/gen-sprites}"
ASSETS="${ASSETS:-/work/assets}"
mkdir -p "$SCRATCH"

# ---------------------------------------------------------------- palette
# Exactly the hexes from tools/ASSET_BRIEF.md. Shading uses the neutral metal ramp
# plus alpha variants of the palette tints (the board is dark, so a tint at partial
# alpha reads as that tint's shadow tone while staying palette-exact).
VOID="#090d13"      # deep field  -> outline / silhouette
PANEL="#121821"     # panels      -> deepest metal
TRACK="#22303e"     # path        -> mid metal
CUE="#2b3d4e"       # placement   -> light metal / bevel
FLOW="#3d6b8c"      # path glow
STEEL="#93a6ba"     # molecular bond -> machined steel highlight
CHROME="#c4cbd6"    # inert/noble    -> brightest metal
WHITE="#eaf3ff"     # electron shells -> specular core
TEXT="#e8eef5"
ATOM2="#6cb6ff"     # free atom II
ALERT="#ff5a52"
ENERGY="#ffcf4a"
INTEG="#46d6e6"

T_EMITTER="#8fb9ff"
T_IONIZER="#4aa6ff"
T_CLEAVER="#ff8646"
T_REACTOR="#ff5470"
T_BEAM="#c9f24a"
T_CATALYST="#e267c8"
T_MODERATOR="#46d6c2"

# ---------------------------------------------------------------- canvas + ops
CFG=""; CW=0; CH=0

canvas() { # slug width height outpath
  local slug=$1; CW=$2; CH=$3; local out=$4
  mkdir -p "$(dirname "$out")"
  CFG="$SCRATCH/$slug.config.json"
  printf '{ "width": %d, "height": %d, "background": "transparent", "actions": "%s", "preview": "%s" }\n' \
    "$CW" "$CH" "$SCRATCH/$slug.actions.json" "$out" > "$CFG"
  draw init --config "$CFG" >/dev/null
}

R()   { draw fill-rect     --config "$CFG" --x "$1" --y "$2" --width "$3" --height "$4" --color "$5" >/dev/null; }
SR()  { draw stroke-rect   --config "$CFG" --x "$1" --y "$2" --width "$3" --height "$4" --color "$5" >/dev/null; }
L()   { draw line          --config "$CFG" --x0 "$1" --y0 "$2" --x1 "$3" --y1 "$4" --color "$5" >/dev/null; }
C()   { draw fill-circle   --config "$CFG" --cx "$1" --cy "$2" --r "$3" --color "$4" >/dev/null; }
SC()  { draw stroke-circle --config "$CFG" --cx "$1" --cy "$2" --r "$3" --color "$4" >/dev/null; }
P()   { draw set-pixel     --config "$CFG" --x "$1" --y "$2" --color "$3" >/dev/null; }
MIR() { draw mirror-horizontal --config "$CFG" --axis-x "$1" >/dev/null; }

# --- vertical-symmetry helpers ------------------------------------------------
# There is no mirror-vertical op, so shapes that must be symmetric about the
# horizontal centre line (every +x-facing head, every projectile) are drawn as
# explicit top/bottom pairs. Mirror of row y is (CH-1-y); mirror of a rect at
# top y with height h is (CH-y-h).
RM() { # x y w h color  -- rect + its vertical mirror
  R "$1" "$2" "$3" "$4" "$5"
  local my=$((CH - $2 - $4))
  if [ "$my" -ne "$2" ]; then R "$1" "$my" "$3" "$4" "$5"; fi
}
PM() { # x y color -- pixel + its vertical mirror
  P "$1" "$2" "$3"
  local my=$((CH - 1 - $2))
  if [ "$my" -ne "$2" ]; then P "$1" "$my" "$3"; fi
}
LM() { # x0 y0 x1 y1 color -- line + its vertical mirror
  L "$1" "$2" "$3" "$4" "$5"
  L "$1" $((CH - 1 - $2)) "$3" $((CH - 1 - $4)) "$5"
}
CM() { # cx r color -- disc pair straddling the horizontal centre line (even diameter)
  C "$1" $((CH / 2 - 1)) "$2" "$3"
  C "$1" $((CH / 2))     "$2" "$3"
}
SCM() { # cx r color -- ring pair straddling the horizontal centre line
  SC "$1" $((CH / 2 - 1)) "$2" "$3"
  SC "$1" $((CH / 2))     "$2" "$3"
}

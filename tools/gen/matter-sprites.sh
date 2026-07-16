#!/usr/bin/env bash
# matter-sprites.sh — every `draw` command for /work/assets/matter/*.png
#
# Re-runnable from scratch:  bash tools/gen/matter-sprites.sh
# Scratch (configs + action logs) lives in /tmp/gen-matter, never in the repo.
# Finished PNGs are written straight to /work/assets/matter/ (draw's `preview`
# path IS the rendered PNG — it is re-rendered after every op).
#
# Silhouette contract (specs/assets.md: traits must read by more than colour):
#   free atom  -> smooth ROUND orb, open, visible packed nucleons
#   inert      -> pointed HEXAGONAL sealed gem, plated, no interior, cloak dither
#   heavy      -> compact OCTAGONAL core with four diagonal SPIKES (star)
# Those three are tellable apart with the colour stripped out.

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/_matter_lib.sh"

OUT=/work/assets/matter
SCRATCH=/tmp/gen-matter
rm -rf "$SCRATCH"; mkdir -p "$SCRATCH" "$OUT"

G_TOOL=draw
G_FA=()

# new_canvas <name> <w> <h> <preview-path>
new_canvas() {
  G_CFG="$SCRATCH/$1.config.json"
  cat > "$G_CFG" <<EOF
{ "width": $2, "height": $3, "background": "transparent",
  "actions": "$SCRATCH/$1.actions.json", "preview": "$4" }
EOF
  draw init --config "$G_CFG" >/dev/null
}

# =========================================================================
# 1/2. nucleus_i.png / nucleus_ii.png — 24x24 free-atom nucleus orb
# =========================================================================
# Round silhouette. Layers, outside in: alpha glow halo -> void outline ->
# dark rim -> shadow body -> lit mid body (offset up-left) -> bright centre ->
# packed proton/neutron nucleon dots -> specular.
nucleus() {
  local name="$1" MID="$2" G="$3" DARK="$4" SHAD="$5" LIGHT="$6"
  new_canvas "$name" 24 24 "$OUT/$name.png"

  # soft alpha glow halo
  op fill-circle --cx 11 --cy 11 --r 11 --color "#${G}14"
  op fill-circle --cx 11 --cy 11 --r 10 --color "#${G}26"
  op fill-circle --cx 11 --cy 11 --r  9 --color "#${G}42"
  # hard outline + dark rim
  op fill-circle --cx 11 --cy 11 --r  8 --color "$VOID"
  op fill-circle --cx 11 --cy 11 --r  7 --color "$DARK"
  # perfectly symmetric orb in one op
  op mirror-horizontal --axis-x 12

  # shaded body: shadow shell, then the lit mid disc pushed up-left so the
  # rim reads dark toward bottom-right
  op fill-circle --cx 11 --cy 11 --r 6 --color "$SHAD"
  op fill-circle --cx 10 --cy 10 --r 6 --color "$MID"
  # bright centre
  op fill-circle --cx 11 --cy 11 --r 2 --color "$LIGHT"
  op set-pixel --x 11 --y 11 --color "$SPEC"

  # densely packed nucleons, 1px each so they read as discrete particles rather
  # than one blob — light = proton, dark = neutron. Two neutrons sit inside the
  # bright centre so the core reads as packed, not hollow.
  for p in 9,8 14,9 15,12 11,15; do op set-pixel --x "${p%,*}" --y "${p#*,}" --color "$LIGHT"; done
  for p in 11,7 7,11 8,14 14,14 12,10 10,12; do op set-pixel --x "${p%,*}" --y "${p#*,}" --color "$DARK"; done

  # specular
  op set-pixel --x 8 --y 7 --color "$SPEC"
  op set-pixel --x 7 --y 8 --color "$SPEC"
  op set-pixel --x 9 --y 6 --color "$LIGHT"
}
nucleus nucleus_i  "$I_MID"  "$I_G"  "$I_DARK"  "$I_SHAD"  "$I_LIGHT"
nucleus nucleus_ii "$II_MID" "$II_G" "$II_DARK" "$II_SHAD" "$II_LIGHT"

# =========================================================================
# 3. bond.png — 16x8 ball-and-stick bond rod
# =========================================================================
# Every row is constant along x, so the rod tiles AND stretches along x with no
# seam. Shading is the vertical ramp: void edge / specular / mid / shadow / void,
# with an alpha bloom row top and bottom.
new_canvas bond 16 8 "$OUT/bond.png"
op fill-rect --x 0 --y 0 --width 16 --height 1 --color "#${B_G}22"
op fill-rect --x 0 --y 1 --width 16 --height 1 --color "$VOID"
op fill-rect --x 0 --y 2 --width 16 --height 1 --color "$B_LIGHT"
op fill-rect --x 0 --y 3 --width 16 --height 1 --color "$B_MID"
op fill-rect --x 0 --y 4 --width 16 --height 1 --color "$B_MID"
op fill-rect --x 0 --y 5 --width 16 --height 1 --color "$B_SHAD"
op fill-rect --x 0 --y 6 --width 16 --height 1 --color "$VOID"
op fill-rect --x 0 --y 7 --width 16 --height 1 --color "#${B_G}22"

# =========================================================================
# 4. inert.png — 24x24 sealed noble gem
# =========================================================================
# Pointed hexagon (sharp top/bottom vertices, flat sides): unmistakably NOT the
# round free atom. Quadrant facets + casing seams read as a closed shell with no
# interior, and a semi-transparent dither over the plating is the cloak.
# HEXL[y] = leftmost column of the hex on row y (drawn to col 11, then mirrored).
declare -A HEXL=( [2]=11 [3]=10 [4]=8 [5]=7 [6]=5 [7]=3 [8]=3 [9]=3 [10]=3 [11]=3 \
                  [12]=3 [13]=3 [14]=3 [15]=3 [16]=3 [17]=5 [18]=7 [19]=8 [20]=10 [21]=11 )
hexl() { local y=$1; (( y < 2 )) && y=2; (( y > 21 )) && y=21; echo "${HEXL[$y]}"; }

new_canvas inert 24 24 "$OUT/inert.png"
# soft alpha glow aura
op fill-circle --cx 11 --cy 11 --r 11 --color "#${N_G}12"
op fill-circle --cx 11 --cy 11 --r 10 --color "#${N_G}22"
op fill-circle --cx 11 --cy 11 --r  9 --color "#${N_G}34"
# void outline (1px proud of the body, plus the top/bottom vertex caps)
for y in $(seq 1 22); do L=$(( $(hexl "$y") - 1 )); op fill-rect --x "$L" --y "$y" --width $((12-L)) --height 1 --color "$VOID"; done
# shadow body
for y in $(seq 2 21); do L=$(hexl "$y"); op fill-rect --x "$L" --y "$y" --width $((12-L)) --height 1 --color "$N_SHAD"; done
op mirror-horizontal --axis-x 12
# inner casing plate (inset 2px) — the sealed shell face
for y in $(seq 4 19); do L=$(( $(hexl "$y") + 2 )); op fill-rect --x "$L" --y "$y" --width $((24-2*L)) --height 1 --color "$N_MID"; done
# faceting: upper-left facet lit, lower-right facet shadowed
for y in $(seq 4 10); do L=$(( $(hexl "$y") + 2 )); op fill-rect --x "$L" --y "$y" --width $((12-L)) --height 1 --color "$N_LIGHT"; done
for y in $(seq 13 19); do L=$(( $(hexl "$y") + 2 )); op fill-rect --x 12 --y "$y" --width $((12-L)) --height 1 --color "$N_SHAD"; done
# casing seams
op line --x0 5 --y0 11 --x1 18 --y1 11 --color "$N_DARK"
op line --x0 11 --y0 6 --x1 11 --y1 17 --color "$N_DARK"
# cloak dither — a regular grid of semi-transparent pixels punched across the
# whole plating. This is the camouflage read: the shell half-vanishes.
for y in $(seq 4 19); do
  L=$(( $(hexl "$y") + 2 )); R=$(( 21 - $(hexl "$y") ))
  for x in $(seq "$L" "$R"); do
    (( x % 2 == 0 && y % 2 == 0 )) && op set-pixel --x "$x" --y "$y" --color "$N_CLOAK"
  done
done
# specular + vertex highlights
op set-pixel --x 7 --y 7 --color "$SPEC"
op set-pixel --x 8 --y 6 --color "$SPEC"
op set-pixel --x 6 --y 9 --color "$N_LIGHT"
op set-pixel --x 11 --y 3 --color "$N_LIGHT"
op set-pixel --x 12 --y 3 --color "$N_LIGHT"

# =========================================================================
# 5. heavy.png — 28x28 dense radioactive isotope
# =========================================================================
# Compact octagonal core (tighter than a free atom's orb) with four diagonal
# spikes: a star silhouette, distinct from both the round atom and the hex gem.
# OCTL[y] = leftmost column of the core on row y (drawn to col 13, mirrored @14).
declare -A OCTL=( [5]=11 [6]=10 [7]=9 [8]=8 [9]=7 [10]=6 [11]=6 [12]=6 [13]=6 \
                  [14]=6 [15]=6 [16]=6 [17]=7 [18]=8 [19]=9 [20]=10 [21]=11 )
octl() { local y=$1; (( y < 5 )) && y=5; (( y > 21 )) && y=21; echo "${OCTL[$y]}"; }

new_canvas heavy 28 28 "$OUT/heavy.png"
# radioactive aura
op fill-circle --cx 13 --cy 13 --r 13 --color "#${H_G}10"
op fill-circle --cx 13 --cy 13 --r 12 --color "#${H_G}1c"
op fill-circle --cx 13 --cy 13 --r 11 --color "#${H_G}2c"
op fill-circle --cx 13 --cy 13 --r 10 --color "#${H_G}40"
# spikes (drawn under the core so the core caps their roots). Each is a fan of
# lines from an apex: void outline fan, dark fan inset, then a lit ridge.
for t in 11,6 10,7 9,8 8,9 7,10 6,11; do op line --x0 2 --y0 2 --x1 "${t%,*}" --y1 "${t#*,}" --color "$VOID"; done
for t in 10,6 9,7 8,8 7,9 6,10;      do op line --x0 3 --y0 3 --x1 "${t%,*}" --y1 "${t#*,}" --color "$H_DARK"; done
op line --x0 4 --y0 4 --x1 8 --y1 8 --color "$H_MID"
for t in 11,20 10,19 9,18 8,17 7,16 6,15; do op line --x0 2 --y0 24 --x1 "${t%,*}" --y1 "${t#*,}" --color "$VOID"; done
for t in 10,20 9,19 8,18 7,17 6,16;       do op line --x0 3 --y0 23 --x1 "${t%,*}" --y1 "${t#*,}" --color "$H_DARK"; done
op line --x0 4 --y0 22 --x1 8 --y1 18 --color "$H_MID"
# octagonal core: void outline, dark body, shadow inset
for y in $(seq 4 22); do L=$(( $(octl "$y") - 1 )); op fill-rect --x "$L" --y "$y" --width $((14-L)) --height 1 --color "$VOID"; done
for y in $(seq 5 21); do L=$(octl "$y"); op fill-rect --x "$L" --y "$y" --width $((14-L)) --height 1 --color "$H_DARK"; done
for y in $(seq 6 20); do L=$(( $(octl "$y") + 1 )); op fill-rect --x "$L" --y "$y" --width $((14-L)) --height 1 --color "$H_SHAD"; done
op mirror-horizontal --axis-x 14
# tightly-bound inner mass — octagonal like the casing (not a disc), so the
# whole unit stays angular and never reads as the round free atom
for y in $(seq 8 18); do L=$(( $(octl "$y") + 3 )); op fill-rect --x "$L" --y "$y" --width $((22-2*L)) --height 1 --color "$H_MID"; done
# lit upper-left edge of the inner mass
for y in $(seq 8 12); do L=$(( $(octl "$y") + 3 )); op set-pixel --x "$L" --y "$y" --color "$H_LIGHT"; done
# hot inner glow
op fill-circle --cx 13 --cy 13 --r 2 --color "$H_LIGHT"
op fill-circle --cx 13 --cy 13 --r 1 --color "$SPEC"
# radioactive hot speckles
for p in 9,9 11,17 8,14 7,12 13,19 16,20; do op set-pixel --x "${p%,*}" --y "${p#*,}" --color "$H_LIGHT"; done
for p in 17,10 18,15 15,7 20,12 19,18 10,20; do op set-pixel --x "${p%,*}" --y "${p#*,}" --color "$SPEC"; done
# specular
op set-pixel --x 10 --y 9 --color "$SPEC"
op set-pixel --x 9 --y 10 --color "$H_LIGHT"

# =========================================================================
# 6. boss.png — 56x56 Macromass core (static hero pose)
# =========================================================================
# Drawn from the same boss_body() the 8-frame cycle uses; phase 2 is the pose
# (mid-bulge, cracks flared) so the static sprite matches the animation.
new_canvas boss 56 56 "$OUT/boss.png"
boss_body 2

echo "matter-sprites: wrote nucleus_i, nucleus_ii, bond, inert, heavy, boss -> $OUT"

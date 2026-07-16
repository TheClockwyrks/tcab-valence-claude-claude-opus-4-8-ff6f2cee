#!/usr/bin/env bash
# anims-towers.sh — every `draw-sheet` command for the tower animation cycles.
#
#   bash tools/gen/anims-towers.sh
#     -> assets/towers/{emitter,ionizer,cleaver,reactor,beam}/fire_00..03.png (36x36)
#        assets/towers/{catalyst,moderator}/shimmer_00..03.png                (36x36)
#
# Scratch (configs + action logs) lives in /tmp/gen-anims, never in the repo.
#
# The five fire_* cycles replace head_t1.png in place while a tower fires, so each
# frame is the SAME head, in the SAME pose, facing +x, symmetric about y=17.5 and
# centred on the 36x36 the game rotates about (18,18). They are built from the very
# same parts as tools/gen/sprites-towers.sh — `_lib.sh` supplies the palette and the
# RM/PM/CM mirror helpers, and `receiver` / `tail_collar` below are copied verbatim
# from sprites-towers.sh so the animation cannot drift from the static art.
#
# The two shimmer_* cycles are the upright aura towers' idle breathe: t1's pose
# exactly (left half + `mirror-horizontal --axis-x 18`), with only the glow moving.
#
# draw-sheet notes (verified — same as tools/gen/matter-anims.sh):
#   * "frames" in the config is a LIST of frame indices, not a count.
#   * "preview" is a pattern whose only placeholder is {frame}; it expands UNPADDED
#     (fire_0.png), so each cycle renders to scratch and is moved into place.
#   * The action log stores NO frame index: a shared log makes frame N inherit every
#     op issued before it. So every frame gets its OWN config + OWN action log.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRATCH=/tmp/gen-anims
ASSETS=/work/assets
export SCRATCH ASSETS
. "$HERE/_lib.sh"          # palette + RM/PM/CM/SCM vertical-mirror helpers

rm -rf "$SCRATCH"; mkdir -p "$SCRATCH"

# ---------------------------------------------------------------- draw-sheet ops
# _lib.sh's primitives target `draw`; override them to target `draw-sheet` with the
# current --frame. Everything above them (RM/PM/LM/CM/SCM) then works unchanged.
CFG=""; FRAME=0
R()   { draw-sheet fill-rect     --config "$CFG" --frame "$FRAME" --x "$1" --y "$2" --width "$3" --height "$4" --color "$5" >/dev/null; }
SR()  { draw-sheet stroke-rect   --config "$CFG" --frame "$FRAME" --x "$1" --y "$2" --width "$3" --height "$4" --color "$5" >/dev/null; }
L()   { draw-sheet line          --config "$CFG" --frame "$FRAME" --x0 "$1" --y0 "$2" --x1 "$3" --y1 "$4" --color "$5" >/dev/null; }
C()   { draw-sheet fill-circle   --config "$CFG" --frame "$FRAME" --cx "$1" --cy "$2" --r "$3" --color "$4" >/dev/null; }
SC()  { draw-sheet stroke-circle --config "$CFG" --frame "$FRAME" --cx "$1" --cy "$2" --r "$3" --color "$4" >/dev/null; }
P()   { draw-sheet set-pixel     --config "$CFG" --frame "$FRAME" --x "$1" --y "$2" --color "$3" >/dev/null; }
MIR() { draw-sheet mirror-horizontal --config "$CFG" --frame "$FRAME" --axis-x "$1" >/dev/null; }

# frame_canvas <cycle> <frame> — one config + one action log for ONE 36x36 frame.
frame_canvas() {
  local name=$1 f=$2
  CW=36; CH=36; FRAME=$f
  mkdir -p "$SCRATCH/$name"
  CFG="$SCRATCH/${name}_${f}.config.json"
  printf '{ "width": 36, "height": 36, "background": "transparent", "frames": [%d],\n  "actions": "%s", "preview": "%s" }\n' \
    "$f" "$SCRATCH/${name}_${f}.actions.json" "$SCRATCH/$name/${name}_{frame}.png" > "$CFG"
  draw-sheet init --config "$CFG" >/dev/null
}

# collect <cycle> <dest-dir> <prefix> — unpadded {frame} -> the game's zero-padded names
collect() {
  local name=$1 dir=$2 prefix=$3 f
  mkdir -p "$dir"
  for f in 0 1 2 3; do
    mv "$SCRATCH/$name/${name}_${f}.png" "$dir/$(printf '%s_%02d.png' "$prefix" "$f")"
  done
}

# ------------------------------------------- shared head parts (from sprites-towers.sh)
receiver() { # cx r tint
  local cx=$1 r=$2 T=$3
  CM "$cx" $((r + 3)) "${T}0d"
  CM "$cx" $((r + 1)) "${T}1f"
  CM "$cx" "$r"       "$VOID"
  CM "$cx" $((r - 1)) "$CUE"
  CM "$cx" $((r - 2)) "$TRACK"
  RM $((cx - 3)) $((19 - r)) 6 1 "$STEEL"
  RM $((cx - 2)) $((20 - r)) 4 1 "$CHROME"
  CM "$cx" $((r - 4)) "$PANEL"
  SCM "$cx" $((r - 4)) "$VOID"
  SCM "$cx" $((r - 5)) "${T}88"
  CM "$cx" $((r - 6)) "$T"
  CM "$cx" 1 "$WHITE"
}

tail_collar() {
  RM 0 14 5 4 "$VOID"
  RM 1 15 3 2 "$TRACK"
  RM 1 15 3 1 "$STEEL"
}

# chamber <cx> <r> <tint> <f> — the receiver plus the per-frame charge state of the
# energy chamber: the socket ring lights, the core swells, then both dump on the shot.
CH_RING=("$VOID" "" "" "")        # per-tower rings are set from the tables below
chamber() { # cx r tint f  + arrays CHG_RING/CHG_CORE_R/CHG_CORE_C
  local cx=$1 r=$2 T=$3 f=$4
  receiver "$cx" "$r" "$T"
  SCM "$cx" $((r - 4)) "${CHG_RING[$f]}"
  CM "$cx" "${CHG_CORE_R[$f]}" "${CHG_CORE_C[$f]}"
}

# ================================================================ EMITTER — charge pulse
# The chamber winds up (f1), dumps into the muzzle as a bloom while the barrel kicks
# back 2px (f2), and the barrel walks home through f3. Frame 0 is head_t1 plus the
# first ember of the next charge, so 3 -> 0 loops.
emitter_fire() { # f
  local f=$1 T=$T_EMITTER b
  local BOFF=(0 0 -2 -1)                       # barrel recoil along x
  # Bloom budget: a disc at the muzzle necessarily runs off the east edge, so the
  # outer halo stays at t3a-grade alpha (<=0x20) where the clip is invisible, and the
  # bright core stays at cx<=32,r<=3 so it never touches x=35 and never reads as a block.
  local HR=(2 4 6 3)   HA=(10 18 20 14)        # muzzle halo — faint, may clip
  local IR=(0 2 3 2)   IA=(00 44 88 33)        # inner bloom — bright, never clips
  local BEAD=(0 26 0 0)                        # charge bead running up the bore
  local MUZ=("$T" "${T}cc" "$WHITE" "${T}cc")  # muzzle block
  local TIPA=(33 66 ff 55)                     # tip flare alpha
  CHG_RING=("$VOID" "${T}66" "$WHITE" "${T}33")
  CHG_CORE_R=(1 2 1 1)
  CHG_CORE_C=("$WHITE" "$WHITE" "${T}88" "${T}cc")
  b=${BOFF[$f]}

  # soft blooms FIRST — ops replace, they do not blend
  CM 32 "${HR[$f]}" "${T}${HA[$f]}"
  [ "${IR[$f]}" -gt 0 ] && CM 32 "${IR[$f]}" "${T}${IA[$f]}"

  chamber 13 9 "$T" "$f"

  RM $((20 + b)) 15 13 3 "$VOID"
  RM $((21 + b)) 16 11 2 "$CUE"
  RM $((21 + b)) 16 11 1 "$STEEL"
  RM $((22 + b)) 17 10 1 "$T"
  [ "${BEAD[$f]}" -gt 0 ] && RM "${BEAD[$f]}" 17 2 1 "$WHITE"
  R $((32 + b)) 15 2 6 "$VOID"; R $((32 + b)) 16 2 4 "${MUZ[$f]}"; R $((33 + b)) 17 1 2 "$WHITE"
  R 34 16 1 4 "${T}${TIPA[$f]}"; R 35 17 1 2 "${T}33"
  if [ "$f" = 2 ]; then R 33 16 3 4 "${T}cc"; R 34 17 2 2 "$WHITE"; PM 35 16 "${T}88"; fi
  tail_collar
}

# ================================================================ IONIZER — arc charge
# The two prongs pull an arc between them: it thickens and forks (f1), jumps the gap
# and throws a bolt down +x (f2), then gutters out (f3).
ionizer_fire() { # f
  local f=$1 T=$T_IONIZER
  local HR=(2 4 6 3) HA=(10 18 20 14)
  local GAP=("${T}44" "${T}99" "$WHITE" "${T}66")   # the arc column between the prongs
  local PT=("$WHITE" "$WHITE" "$WHITE" "${T}cc")    # prong tips
  CHG_RING=("$VOID" "${T}66" "$WHITE" "${T}33")
  CHG_CORE_R=(1 2 1 1)
  CHG_CORE_C=("$WHITE" "$WHITE" "${T}88" "${T}cc")

  CM 31 "${HR[$f]}" "${T}${HA[$f]}"
  [ "$f" = 2 ] && CM 32 3 "${T}88"

  chamber 13 9 "$T" "$f"

  RM 19 14 5 4 "$VOID"; RM 20 15 3 3 "$TRACK"
  RM 22 13 9 3 "$VOID"; RM 23 14 7 1 "$T"
  RM 29 12 3 5 "$VOID"; RM 30 13 2 3 "$T"; PM 31 14 "${PT[$f]}"
  R 31 16 1 4 "${GAP[$f]}"; R 30 17 1 2 "${T}88"
  P 31 17 "$WHITE"; P 31 18 "$WHITE"

  case "$f" in
    1) PM 31 15 "${T}cc"; PM 32 16 "${T}99"; RM 30 16 1 1 "${T}cc"           # forks reaching
       RM 32 17 2 1 "${T}aa" ;;
    2) RM 30 15 2 1 "${T}66"; RM 30 16 4 1 "${T}cc"                          # gap jumped
       R 30 17 5 2 "$WHITE"; RM 34 16 1 1 "${T}cc"; PM 35 17 "${T}aa"
       PM 33 15 "${T}66"; PM 35 16 "${T}44" ;;
    3) RM 32 17 2 1 "${T}66"; PM 32 16 "${T}33" ;;                           # guttering out
  esac
  tail_collar
}

# ================================================================ CLEAVER — cleaving slam
# blade <x0> — the t1 wedge, verbatim geometry, parked at an arbitrary x so it can be
# hauled back and driven forward; the arm is the ram that grows/shrinks behind it.
cleaver_blade() { # x0
  local x0=$1 i h T=$T_CLEAVER
  RM 18 15 $((x0 - 17)) 3 "$VOID"; RM 19 16 $((x0 - 19)) 2 "$TRACK"; RM 20 17 $((x0 - 19)) 1 "$T"
  for i in $(seq 0 8); do h=$((9 - i)); RM $((x0 + i)) $((18 - h)) 1 "$h" "$VOID"; done
  for i in $(seq 0 7); do h=$((8 - i)); RM $((x0 + i)) $((18 - h)) 1 "$h" "$TRACK"; done
  for i in $(seq 0 7); do h=$((8 - i)); PM $((x0 + i)) $((18 - h)) "$CHROME"; PM $((x0 + i)) $((19 - h)) "$STEEL"; done
  RM $((x0 + 1)) 17 7 1 "$T"; PM $((x0 + 8)) 17 "$WHITE"
}

# f0 rest -> f1 wind-back -> f2 SLAM (+3px, impact flash, smear behind) -> f3 return.
cleaver_fire() { # f
  local f=$1 T=$T_CLEAVER i
  local X0=(23 21 26 24)
  # head_t1's own halo is CM 26 11 at alpha 0x12 and already clips east; these track it
  # rather than exceeding it, so the swing never turns the clip into a visible block.
  local HX=(26 24 28 27) HR=(11 9 12 11) HA=(12 10 1c 14)

  CM "${HX[$f]}" "${HR[$f]}" "${T}${HA[$f]}"
  [ "$f" = 2 ] && CM 32 3 "${T}66"

  receiver 11 8 "$T"
  SCM 11 4 "${CHG_RING2[$f]}"

  # motion smear left behind by the swing — laid down before the blade covers it
  if [ "$f" = 2 ]; then
    for i in 22 23 24; do RM "$i" 11 1 6 "${T}2b"; done
    RM 25 12 1 5 "${T}44"
  fi

  cleaver_blade "${X0[$f]}"

  case "$f" in
    2) RM 34 15 1 2 "${T}aa"; PM 34 17 "$WHITE"; PM 35 17 "${T}cc"           # edge impact flash
       PM 33 13 "${T}88"; PM 35 14 "${T}44" ;;
    3) PM 33 17 "${T}66" ;;
  esac
  tail_collar
}
CHG_RING2=("$VOID" "${T_CLEAVER}44" "${T_CLEAVER}cc" "${T_CLEAVER}33")

# ================================================================ REACTOR — rotor + flash
# rotor <f> — four blades on the chamber axis, stepped 22.5 deg per frame (a quarter
# turn across the cycle, so 3 -> 0 keeps turning). Built as one spoke pair plus its
# 180-deg point reflection through the chamber centre (13, 17.5): (x,y) -> (26-x, 35-y),
# which is what makes it read as SPIN rather than as the head's y-mirror symmetry.
R_AX=(18 18 17 15); R_AY=(17 16 14 13)
R_BX=(13 11  9  8); R_BY=(12 13 14 16)
rotor() { # f color
  local f=$1 c=$2 ax=${R_AX[$f]} ay=${R_AY[$f]} bx=${R_BX[$f]} by=${R_BY[$f]}
  L 13 17 "$ax" "$ay" "$c";  L 13 18 $((26 - ax)) $((35 - ay)) "$c"
  L 13 17 "$bx" "$by" "$c";  L 13 18 $((26 - bx)) $((35 - by)) "$c"
  P "$ax" "$ay" "$WHITE"; P $((26 - ax)) $((35 - ay)) "$WHITE"
  P "$bx" "$by" "$WHITE"; P $((26 - bx)) $((35 - by)) "$WHITE"
}

reactor_fire() { # f
  local f=$1 T=$T_REACTOR i hh
  local ROT=("${T}99" "$T" "$WHITE" "${T}cc")     # blades heat as the core spins up
  local CORE=(1 2 3 2)
  local MW=("${T}66" "${T}cc" "$WHITE" "${T}99")  # mouth throat
  local MR=("$STEEL" "$CHROME" "$WHITE" "$CHROME")
  local HR=(3 5 8 4) HA=(12 18 22 16)

  CM 32 "${HR[$f]}" "${T}${HA[$f]}"
  [ "$f" = 2 ] && CM 32 3 "${T}88"

  receiver 13 9 "$T"
  CM 13 "${CORE[$f]}" "$WHITE"
  rotor "$f" "${ROT[$f]}"

  RM 20 14 4 4 "$VOID"; RM 21 15 2 2 "$T"
  for i in $(seq 0 3); do hh=$((3 + 2 * i)); RM $((24 + 2 * i)) $((18 - hh)) 2 "$hh" "$VOID"; done
  for i in $(seq 0 3); do hh=$((2 + 2 * i)); RM $((24 + 2 * i)) $((18 - hh)) 2 "$hh" "$CUE"; done
  RM 24 16 8 1 "${MW[$f]}"
  RM 24 17 8 1 "$T"
  R 30 9 2 18 "$VOID"; R 30 10 2 16 "${MR[$f]}"
  R 32 12 1 12 "${T}55"; R 33 15 1 6 "${T}33"

  case "$f" in
    1) R 32 13 1 10 "${T}99"; R 33 16 1 4 "${T}66" ;;
    2) R 32 11 2 14 "$WHITE"; R 34 14 1 8 "${T}cc"; R 35 16 1 4 "${T}66"     # nuclear flash
       PM 34 11 "${T}88"; PM 35 13 "${T}44" ;;
    3) R 32 13 1 10 "${T}88"; R 33 16 1 4 "${T}44" ;;
  esac
  tail_collar
}

# ================================================================ BEAM — lens charge pulse
# No recoil: a beam gun charges through its two focusing lenses (they light in sequence
# up the bore), then lances a hard white line out of the aperture on f2.
beam_fire() { # f
  local f=$1 T=$T_BEAM
  local L1=("${T}99" "$WHITE" "$WHITE" "${T}cc")
  local L2=("${T}66" "${T}99" "$WHITE" "${T}88")
  local APR=("$T" "${T}cc" "$WHITE" "${T}cc")
  local HR=(2 4 7 3) HA=(10 18 20 14)
  CHG_RING=("$VOID" "${T}66" "$WHITE" "${T}33")
  CHG_CORE_R=(1 2 3 1)
  CHG_CORE_C=("$WHITE" "$WHITE" "$WHITE" "${T}cc")

  CM 32 "${HR[$f]}" "${T}${HA[$f]}"
  [ "$f" = 2 ] && CM 32 3 "${T}99"

  chamber 13 9 "$T" "$f"

  RM 20 15 13 3 "$VOID"
  RM 21 16 11 2 "$TRACK"
  RM 22 17 10 1 "$T"
  R 23 13 2 10 "$VOID"; R 23 14 2 8 "${L1[$f]}"
  R 27 13 2 10 "$VOID"; R 27 14 2 8 "${L2[$f]}"
  R 32 15 2 6 "$VOID"; R 32 16 2 4 "${APR[$f]}"; R 33 17 1 2 "$WHITE"
  R 34 17 1 2 "${T}66"

  case "$f" in
    1) R 34 17 1 2 "${T}cc"; PM 34 16 "${T}44" ;;
    2) R 32 16 2 4 "$WHITE"; R 34 16 2 4 "${T}cc"; R 34 17 2 2 "$WHITE"      # the lance
       PM 34 15 "${T}55"; PM 35 15 "${T}33" ;;
    3) R 34 17 1 2 "${T}88"; PM 35 17 "${T}44" ;;
  esac
  tail_collar
}

# ================================================================ CATALYST — reveal shimmer
aura_plinth() { # x w   (verbatim from sprites-towers.sh)
  local x=$1 w=$2
  R "$x" 27 "$w" 7 "$VOID"
  R $((x + 1)) 28 $((w - 1)) 5 "$TRACK"
  R $((x + 1)) 28 $((w - 1)) 1 "$CUE"
  R $((x + 1)) 32 $((w - 1)) 1 "$PANEL"
  R $((x + 2)) 29 3 3 "$VOID"; R $((x + 3)) 30 2 2 "$STEEL"; P $((x + 3)) 30 "$CHROME"
}

# t1's pose exactly; only the light moves. A reveal ring is emitted from the lens and
# walks outward (r 10 -> 16, fading) while the lens core pulses with it — so f3 -> f0
# reads as the next ring being born rather than a jump.
catalyst_shimmer() { # f
  local f=$1 T=$T_CATALYST
  local HA=(0d 12 18 12)                       # outer field breathe
  local RR=(10 12 14 16) RA=(66 44 2b 18)      # the travelling reveal ring
  local L4=(55 88 cc 88)                       # lens body
  local CORE=(1 2 3 2)                         # lens hot core
  local IR=(00 33 66 33)                       # inner ring, inside the dish

  C 17 15 12 "${T}${HA[$f]}"; C 17 15 10 "${T}1a"
  SC 17 14 "${RR[$f]}" "${T}${RA[$f]}"
  SC 17 14 $((${RR[$f]} - 1)) "${T}${RA[$f]}"

  aura_plinth 8 10
  R 15 21 3 7 "$VOID"; R 16 22 2 5 "$CUE"; P 16 22 "$STEEL"
  C 17 14 9 "$VOID"; C 17 14 8 "$CUE"; C 17 14 7 "$TRACK"; SC 17 14 8 "$STEEL"
  C 17 14 5 "$VOID"; C 17 14 4 "${T}${L4[$f]}"; C 17 14 3 "$T"; C 17 14 "${CORE[$f]}" "$WHITE"
  [ "${IR[$f]}" != 00 ] && SC 17 14 6 "${T}${IR[$f]}"
  MIR 18
}

# ================================================================ MODERATOR — damping breathe
# The coil's four glow gaps carry a wave that walks one band per frame (band i lights at
# phase (i+f)%4), a damping field ring pushes outward behind the column, and the crown
# bead pulses with it. Four bands / four frames => f3 -> f0 continues the wave.
moderator_shimmer() { # f
  local f=$1 T=$T_MODERATOR y i k
  local COIL=("${T}44" "${T}77" "${T}bb" "$T")
  local HA=(0d 12 18 12)
  local FR=(9 11 13 15) FA=(55 3a 24 14)       # damping field ring, behind the column
  local BEAD=(1 2 2 1) BHR=(5 6 7 6) BHA=(1a 24 30 24)

  C 17 17 12 "${T}${HA[$f]}"; C 17 "${BHR[$f]}" 5 "${T}${BHA[$f]}"
  SC 17 17 "${FR[$f]}" "${T}${FA[$f]}"

  aura_plinth 8 10
  R 12 8 6 21 "$VOID"; R 13 9 5 19 "$PANEL"
  for y in 10 14 18 22; do R 8 "$y" 10 2 "$VOID"; R 8 "$y" 10 1 "$STEEL"; R 8 $((y + 1)) 10 1 "$CUE"; done
  i=0
  for y in 12 16 20 24; do
    k=$(((i + f) % 4))
    R 13 "$y" 5 2 "${COIL[$k]}"
    if [ "$k" = 3 ]; then R 14 "$y" 4 1 "$WHITE"; fi   # crest core, inset so the band still rims
    i=$((i + 1))
  done
  R 13 5 5 4 "$VOID"; R 14 6 4 2 "$CUE"
  C 17 4 2 "$VOID"; C 17 4 "${BEAD[$f]}" "$T"; P 17 4 "$WHITE"
  MIR 18
}

# ================================================================ render
for f in 0 1 2 3; do frame_canvas emitter_fire   "$f"; emitter_fire   "$f"; done
collect emitter_fire   "$ASSETS/towers/emitter"   fire
for f in 0 1 2 3; do frame_canvas ionizer_fire   "$f"; ionizer_fire   "$f"; done
collect ionizer_fire   "$ASSETS/towers/ionizer"   fire
for f in 0 1 2 3; do frame_canvas cleaver_fire   "$f"; cleaver_fire   "$f"; done
collect cleaver_fire   "$ASSETS/towers/cleaver"   fire
for f in 0 1 2 3; do frame_canvas reactor_fire   "$f"; reactor_fire   "$f"; done
collect reactor_fire   "$ASSETS/towers/reactor"   fire
for f in 0 1 2 3; do frame_canvas beam_fire      "$f"; beam_fire      "$f"; done
collect beam_fire      "$ASSETS/towers/beam"      fire

for f in 0 1 2 3; do frame_canvas catalyst_shim  "$f"; catalyst_shimmer  "$f"; done
collect catalyst_shim  "$ASSETS/towers/catalyst"  shimmer
for f in 0 1 2 3; do frame_canvas moderator_shim "$f"; moderator_shimmer "$f"; done
collect moderator_shim "$ASSETS/towers/moderator" shimmer

echo "anims-towers: wrote fire_00..03 for emitter/ionizer/cleaver/reactor/beam"
echo "              and shimmer_00..03 for catalyst/moderator -> $ASSETS/towers"

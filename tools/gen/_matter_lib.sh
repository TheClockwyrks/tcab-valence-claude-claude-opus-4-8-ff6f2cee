#!/usr/bin/env bash
# _matter_lib.sh — shared palette, op helper, and the Macromass body geometry.
#
# Sourced by matter-sprites.sh and matter-anims.sh so the static boss.png and the
# 8-frame seethe cycle are drawn from ONE definition and cannot drift apart.
#
# Palette identity colours are taken EXACTLY from tools/ASSET_BRIEF.md. Each orb's
# key/body tone is the literal palette hex; the dark outline is the palette void
# (#090d13) and speculars are the palette electron-shell white (#eaf3ff). The
# intermediate rim/shadow/light tones are ramps derived from the palette hex by
# scaling toward black / white — a pixel-art orb cannot be shaded without them.

set -euo pipefail

# ---- palette (exact, from the brief) -------------------------------------
VOID='#090d13'      # deep field  — hard outline on every sprite
SPEC='#eaf3ff'      # electron shells — specular / hot centre

# element I  #7fe0a0
I_MID='#7fe0a0'; I_G='7fe0a0'; I_DARK='#355e43'; I_SHAD='#4f8b63'; I_LIGHT='#b9efcc'
# element II #6cb6ff
II_MID='#6cb6ff'; II_G='6cb6ff'; II_DARK='#2d4c6b'; II_SHAD='#43719e'; II_LIGHT='#aedaff'
# bond       #93a6ba
B_MID='#93a6ba'; B_G='93a6ba'; B_DARK='#3b424a'; B_SHAD='#606c79'; B_LIGHT='#c5d1de'
# inert      #c4cbd6
N_MID='#c4cbd6'; N_G='c4cbd6'; N_DARK='#4e5156'; N_SHAD='#7a7e85'; N_LIGHT='#e2e5eb'
N_CLOAK='#c4cbd680'   # semi-transparent cloak dither — the camouflage read
# heavy      #c7e14a
H_MID='#c7e14a'; H_G='c7e14a'; H_DARK='#505a1e'; H_SHAD='#7b8c2e'; H_LIGHT='#e3f096'
# boss       #a45cff
P_MID='#a45cff'; P_G='a45cff'; P_DARK='#3e2361'; P_SHAD='#623799'; P_LIGHT='#cea3ff'

# ---- op helper -----------------------------------------------------------
# G_TOOL = draw | draw-sheet ; G_CFG = config path ; G_FA = ( --frame N ) or ()
op() {
  local o="$1"; shift
  "$G_TOOL" "$o" --config "$G_CFG" "${G_FA[@]+"${G_FA[@]}"}" "$@" >/dev/null
}

# ---- Macromass body ------------------------------------------------------
# boss_body <f>  — draws one 56x56 Macromass at cycle phase f (0..7) into the
# already-init'd canvas selected by G_TOOL/G_CFG/G_FA.
#
# Per-phase drivers (this is what makes the core seethe):
#   BULGE  — the mass swells and contracts (silhouette radius 18..22)
#   LVL    — crack flare / hot-core size / glow intensity, 0 (dim) .. 3 (white-hot)
#   lumps  — four surface lumps, each on a phase-shifted wobble, so the
#            silhouette itself boils rather than just scaling
BOSS_BULGE=(0  1  2  1  0 -1 -2 -1)
BOSS_LVL=(  0  1  2  3  3  2  1  0)
BOSS_W=(    0  1  2  1  0 -1 -2 -1)
BOSS_CR=('#623799' '#a45cff' '#cea3ff' '#eaf3ff')   # crack flare ramp
BOSS_A1=(0c 10 14 18); BOSS_A2=(18 1e 24 2a)
BOSS_A3=(2c 34 3c 44); BOSS_A4=(48 54 60 6c)        # glow halo alpha per level

boss_body() {
  local f="$1"
  local B=${BOSS_BULGE[$f]} L=${BOSS_LVL[$f]}
  local R=$((20 + B))
  local CORE=$((5 + L))
  local CR=${BOSS_CR[$L]}

  # four lumps, each wobbling on its own phase offset
  local rA=$(( 8 + BOSS_W[ f % 8 ] ))
  local rB=$(( 7 + BOSS_W[ (f+3) % 8 ] ))
  local rC=$(( 7 + BOSS_W[ (f+5) % 8 ] ))
  local rD=$(( 6 + BOSS_W[ (f+2) % 8 ] ))

  # soft alpha glow halo (outermost/faintest first — fills REPLACE, never blend)
  op fill-circle --cx 27 --cy 27 --r $((R+6)) --color "#${P_G}${BOSS_A1[$L]}"
  op fill-circle --cx 27 --cy 27 --r $((R+4)) --color "#${P_G}${BOSS_A2[$L]}"
  op fill-circle --cx 27 --cy 27 --r $((R+2)) --color "#${P_G}${BOSS_A3[$L]}"
  op fill-circle --cx 27 --cy 27 --r $((R+1)) --color "#${P_G}${BOSS_A4[$L]}"

  # hard outline silhouette: main mass + protruding lumps
  op fill-circle --cx 27 --cy 27 --r "$R"  --color "$VOID"
  op fill-circle --cx 15 --cy 14 --r "$rA" --color "$VOID"
  op fill-circle --cx 10 --cy 30 --r "$rB" --color "$VOID"
  op fill-circle --cx 22 --cy  9 --r "$rC" --color "$VOID"
  op fill-circle --cx 16 --cy 41 --r "$rD" --color "$VOID"
  # dark rim
  op fill-circle --cx 27 --cy 27 --r $((R-1))  --color "$P_DARK"
  op fill-circle --cx 15 --cy 14 --r $((rA-1)) --color "$P_DARK"
  op fill-circle --cx 10 --cy 30 --r $((rB-1)) --color "$P_DARK"
  op fill-circle --cx 22 --cy  9 --r $((rC-1)) --color "$P_DARK"
  op fill-circle --cx 16 --cy 41 --r $((rD-1)) --color "$P_DARK"
  # shadow body
  op fill-circle --cx 27 --cy 27 --r $((R-3))  --color "$P_SHAD"
  op fill-circle --cx 15 --cy 14 --r $((rA-3)) --color "$P_SHAD"
  op fill-circle --cx 10 --cy 30 --r $((rB-3)) --color "$P_SHAD"
  op fill-circle --cx 22 --cy  9 --r $((rC-3)) --color "$P_SHAD"
  op fill-circle --cx 16 --cy 41 --r $((rD-3)) --color "$P_SHAD"

  # symmetric silhouette in one op
  op mirror-horizontal --axis-x 28

  # lit body, offset up-left so the rim darkens toward bottom-right
  op fill-circle --cx 25 --cy 25 --r $((R-5)) --color "$P_MID"

  # re-cut each lump's seam over the lit body (the mid disc above flattens them),
  # both the drawn lumps and their mirrored twins, so the surface reads as
  # boiling mass rather than one smooth ball
  boss_lump_seam 15 14 $((rA-1)); boss_lump_seam 10 30 $((rB-1))
  boss_lump_seam 22  9 $((rC-1)); boss_lump_seam 16 41 $((rD-1))

  # fissures: a dark fissure wall with a hot crack riding it. The crack colour
  # ramps from dim violet to white-hot across the cycle, so the surface flares.
  boss_crack 27 27 $((38+B)) $((14-B)) "$CR"
  boss_crack 34 19 $((41+B)) $((17-B)) "$CR"
  boss_crack 27 27 $((16-B)) $((18-B)) "$CR"
  boss_crack 21 22 $((14-B)) 24        "$CR"
  boss_crack 27 27 $((20-B)) $((39+B)) "$CR"
  boss_crack 24 34 $((17-B)) 36        "$CR"
  boss_crack 27 27 $((40+B)) $((34+B)) "$CR"
  boss_crack 35 31 $((43+B)) 30        "$CR"
  boss_crack 27 27 30        $((44+B)) "$CR"

  # seething hot core (pulses 5..8 with a white-hot centre that grows with it)
  op fill-circle --cx 27 --cy 27 --r "$CORE" --color "$P_LIGHT"
  op fill-circle --cx 27 --cy 27 --r $((CORE-4)) --color "$SPEC"

  # specular
  op fill-circle --cx 19 --cy 18 --r 2 --color "$P_LIGHT"
  op set-pixel --x 18 --y 17 --color "$SPEC"
}

# stroke a lump's seam on both the drawn side and its mirror (x' = 55 - x)
boss_lump_seam() {
  local x="$1" y="$2" r="$3"
  op stroke-circle --cx "$x" --cy "$y" --r "$r" --color "$P_DARK"
  op stroke-circle --cx $((55-x)) --cy "$y" --r "$r" --color "$P_DARK"
}

boss_crack() {
  local x0="$1" y0="$2" x1="$3" y1="$4" c="$5"
  op line --x0 $((x0+1)) --y0 $((y0+1)) --x1 $((x1+1)) --y1 $((y1+1)) --color "$P_DARK"
  op line --x0 "$x0" --y0 "$y0" --x1 "$x1" --y1 "$y1" --color "$c"
}

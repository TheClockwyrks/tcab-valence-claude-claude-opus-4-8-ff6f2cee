#!/usr/bin/env bash
# Valence tower sprites.
#
#   ./sprites-towers.sh
#     -> assets/towers/{emitter,ionizer,cleaver,reactor,beam}/base.png
#        assets/towers/{...}/head_{t1,t2,t3a,t3b}.png     (36x36, drawn facing +x)
#        assets/towers/{catalyst,moderator}/{t1,t2,t3a,t3b}.png  (36x36, upright auras)
#
# The five damage towers are a fixed base + a rotating head. Heads are drawn pointing
# EAST (+x) and are built from explicit top/bottom pairs (RM/PM/CM in _lib.sh) so they
# are exactly symmetric about y=17.5 — the canvas centre the game rotates about. All
# head detail stays inside r~17 of the centre so nothing clips when it spins.
#
# Bases and the two aura towers are left/right symmetric: only the left half is drawn,
# then `mirror-horizontal --axis-x 18` completes them exactly on centre.
#
# Tier reads: I -> II grows the receiver and the barrel and adds vents/coils.
# Tier III carries the branch mark from specs/towers.md:
#   Emitter   A CHARGED  coil-wrapped barrel + muzzle orb | B SPREAD    triple barrel
#   Ionizer   A ARRAY    4-prong comb + detector lens     | B OVERCHARGE fat coil + arc forks
#   Cleaver   A REND     long serrated spike              | B IMPACTOR  blunt hammer block
#   Reactor   A CHAIN    huge flared blast mouth          | B FALLOUT   drum + drip nozzles
#   Beam      A LANCE    full-length piercing needle      | B DISRUPTOR tuning-fork emitter
#   Catalyst  A BROAD    wide concentric rings            | B REAGENT   canisters + hot core
#   Moderator A CRYOSTAT frost-spike crown                | B CONTAINMENT chrome cage + clamps
set -euo pipefail
cd "$(dirname "$0")"
. ./_lib.sh

# ---------------------------------------------------------------- shared head parts
# The energy chamber every damage head is built around: a machined ring with a dark
# socket and a glowing core. Its radius grows with tier, which is half the tier read.
receiver() { # cx r tint
  local cx=$1 r=$2 T=$3
  CM "$cx" $((r + 3)) "${T}0d"
  CM "$cx" $((r + 1)) "${T}1f"
  CM "$cx" "$r"       "$VOID"
  CM "$cx" $((r - 1)) "$CUE"
  CM "$cx" $((r - 2)) "$TRACK"
  # machined caps rather than a full bright collar, so the role tint stays dominant
  RM $((cx - 3)) $((19 - r)) 6 1 "$STEEL"
  RM $((cx - 2)) $((20 - r)) 4 1 "$CHROME"
  CM "$cx" $((r - 4)) "$PANEL"
  SCM "$cx" $((r - 4)) "$VOID"
  SCM "$cx" $((r - 5)) "${T}88"
  CM "$cx" $((r - 6)) "$T"
  CM "$cx" 1 "$WHITE"
}

# The mount collar at the west end — gives the head an unmistakable "back" so its
# heading reads even when the barrel is pointing at the camera.
tail_collar() {
  RM 0 14 5 4 "$VOID"
  RM 1 15 3 2 "$TRACK"
  RM 1 15 3 1 "$STEEL"
}

# ---------------------------------------------------------------- bases
mkbase() { # name tint accent_fn
  local name=$1 T=$2 accent=$3
  canvas "base_$name" 36 36 "$ASSETS/towers/$name/base.png"

  CM 17 15 "${T}0d"
  CM 17 13 "${T}1c"
  CM 17 13 "$VOID"
  CM 17 12 "$CUE"
  CM 17 11 "$TRACK"
  SCM 17 12 "$STEEL"

  "$accent" "$T"

  # the socket the head sits in
  CM 17 8 "$PANEL"
  SCM 17 8 "$VOID"
  SCM 17 7 "${T}66"
  CM 17 5 "${T}33"
  SCM 17 5 "$T"
  CM 17 3 "$PANEL"
  SCM 17 2 "${T}99"

  # bolts
  R 10 10 4 4 "$VOID"; R 11 11 2 2 "$STEEL"; P 11 11 "$CHROME"
  R 10 22 4 4 "$VOID"; R 11 23 2 2 "$STEEL"; P 11 24 "$PANEL"

  MIR 18
}

acc_ring()  { SCM 17 10 "${1}44"; }
acc_coil()  { SCM 17 10 "${1}44"; SCM 17 9 "${1}22"; }
acc_brack() { R 3 11 4 14 "$VOID"; R 4 12 2 12 "$TRACK"; R 4 12 2 1 "$STEEL"; R 4 23 2 1 "$PANEL"; }
acc_fins()  { local y; for y in 9 16 23; do R 1 "$y" 6 4 "$VOID"; R 2 "$y" 4 1 "$STEEL"; R 2 $((y + 1)) 4 2 "$TRACK"; done; }
acc_legs()  { R 2 5 5 7 "$VOID"; R 3 6 3 5 "$CUE"; R 3 6 3 1 "$STEEL";
              R 2 24 5 7 "$VOID"; R 3 25 3 5 "$CUE"; R 3 29 3 1 "$PANEL"; }

# ================================================================ EMITTER
emitter_heads() {
  local T=$T_EMITTER

  canvas emitter_t1 36 36 "$ASSETS/towers/emitter/head_t1.png"
  receiver 13 9 "$T"
  RM 20 15 13 3 "$VOID"
  RM 21 16 11 2 "$CUE"
  RM 21 16 11 1 "$STEEL"
  RM 22 17 10 1 "$T"
  R 32 15 2 6 "$VOID"; R 32 16 2 4 "$T"; R 33 17 1 2 "$WHITE"
  R 34 16 1 4 "${T}55"; R 35 17 1 2 "${T}33"
  tail_collar

  canvas emitter_t2 36 36 "$ASSETS/towers/emitter/head_t2.png"
  receiver 13 10 "$T"
  RM 19 14 15 4 "$VOID"
  RM 20 15 13 3 "$CUE"
  RM 20 15 13 1 "$STEEL"
  RM 21 17 12 1 "$T"
  RM 22 12 7 2 "$VOID"; RM 23 12 5 1 "${T}99"     # vents
  R 33 14 2 8 "$VOID"; R 33 15 2 6 "$T"; R 34 17 1 2 "$WHITE"
  R 35 16 1 4 "${T}55"
  tail_collar

  # A: CHARGED — coil-wrapped barrel feeding a fat splash orb
  canvas emitter_t3a 36 36 "$ASSETS/towers/emitter/head_t3a.png"
  CM 29 8 "${T}14"                                   # halo FIRST — ops replace, not blend
  receiver 13 11 "$T"
  RM 18 14 10 4 "$VOID"
  RM 19 15 8 3 "$CUE"
  RM 19 15 8 1 "$STEEL"
  RM 20 17 7 1 "$T"
  R 19 12 2 12 "$VOID"; R 19 13 2 10 "$T"
  R 22 12 2 12 "$VOID"; R 22 13 2 10 "${T}99"
  CM 29 6 "$VOID"; CM 29 5 "${T}99"; CM 29 4 "$T"; CM 29 2 "$WHITE"
  tail_collar

  # B: SPREAD — three barrels on a yoke
  canvas emitter_t3b 36 36 "$ASSETS/towers/emitter/head_t3b.png"
  receiver 13 10 "$T"
  RM 16 8 4 10 "$VOID"
  RM 17 9 2 9 "$TRACK"
  RM 19 9 12 4 "$VOID"
  RM 20 10 10 2 "$CUE"
  RM 20 10 10 1 "$STEEL"
  RM 21 11 9 1 "$T"
  RM 30 9 3 4 "$VOID"; RM 31 10 2 2 "$T"; PM 32 11 "$WHITE"
  RM 20 15 13 3 "$VOID"
  RM 21 16 11 2 "$CUE"
  RM 21 16 11 1 "$STEEL"
  RM 22 17 10 1 "$T"
  R 32 15 2 6 "$VOID"; R 32 16 2 4 "$T"; R 33 17 1 2 "$WHITE"
  RM 33 10 1 2 "${T}55"; R 34 17 1 2 "${T}55"
  tail_collar
}

# ================================================================ IONIZER
ionizer_heads() {
  local T=$T_IONIZER

  canvas ionizer_t1 36 36 "$ASSETS/towers/ionizer/head_t1.png"
  receiver 13 9 "$T"
  RM 19 14 5 4 "$VOID"; RM 20 15 3 3 "$TRACK"
  RM 22 13 9 3 "$VOID"; RM 23 14 7 1 "$T"
  RM 29 12 3 5 "$VOID"; RM 30 13 2 3 "$T"; PM 31 14 "$WHITE"
  R 31 16 1 4 "${T}44"; R 30 17 1 2 "${T}88"
  P 31 17 "$WHITE"; P 31 18 "$WHITE"
  tail_collar

  canvas ionizer_t2 36 36 "$ASSETS/towers/ionizer/head_t2.png"
  receiver 13 10 "$T"
  RM 18 13 6 5 "$VOID"; RM 19 14 4 4 "$TRACK"
  RM 24 12 8 4 "$VOID"
  RM 25 13 6 2 "$CUE"
  RM 25 13 6 1 "$STEEL"
  RM 26 14 5 1 "$T"
  RM 31 11 3 6 "$VOID"; RM 32 12 2 4 "$T"; PM 33 13 "$WHITE"
  R 19 11 2 14 "$VOID"; R 19 12 2 12 "$T"          # coil windings
  R 22 11 2 14 "$VOID"; R 22 12 2 12 "${T}99"
  R 33 16 1 4 "${T}44"; R 32 17 1 2 "${T}88"
  P 33 17 "$WHITE"; P 33 18 "$WHITE"
  tail_collar

  # A: ARRAY — a four-prong comb plus a central detector lens (it sees inert)
  canvas ionizer_t3a 36 36 "$ASSETS/towers/ionizer/head_t3a.png"
  receiver 13 11 "$T"
  R 19 6 3 24 "$VOID"; R 20 7 1 22 "${T}66"
  RM 21 7 10 3 "$VOID";  RM 22 8 8 1 "$T"
  RM 21 13 10 3 "$VOID"; RM 22 14 8 1 "$T"
  RM 30 6 2 5 "$VOID";  RM 30 7 2 3 "${T}99"
  RM 30 12 2 5 "$VOID"; RM 30 13 2 3 "${T}99"
  R 21 16 13 4 "$VOID"; R 22 17 11 2 "${T}99"       # detector rod
  R 33 15 3 6 "$VOID"; R 33 16 3 4 "$T"; R 34 17 2 2 "$WHITE"
  tail_collar

  # B: OVERCHARGE — one fat coil-wrapped emitter throwing arc forks
  canvas ionizer_t3b 36 36 "$ASSETS/towers/ionizer/head_t3b.png"
  receiver 13 11 "$T"
  RM 18 13 8 5 "$VOID"
  RM 19 14 6 4 "$CUE"
  RM 19 14 6 1 "$STEEL"
  RM 20 17 5 1 "$T"
  RM 25 15 7 3 "$VOID"; RM 26 16 5 2 "$CUE"; RM 26 17 5 1 "$T"
  R 20 11 2 14 "$VOID"; R 20 12 2 12 "$T"
  R 23 11 2 14 "$VOID"; R 23 12 2 12 "$T"
  R 31 13 3 10 "$VOID"; R 31 14 3 8 "${T}99"; R 32 16 2 4 "$WHITE"
  PM 34 12 "${T}88"; PM 35 11 "${T}55"; PM 34 14 "${T}55"
  R 34 16 1 4 "${T}66"; R 35 17 1 2 "${T}44"
  tail_collar
}

# ================================================================ CLEAVER
cleaver_heads() {
  local T=$T_CLEAVER i h
  # The Cleaver's receiver sits further west (cx=11) than the other towers' so its
  # tall blade has room to hang off the front without swallowing the chamber.

  canvas cleaver_t1 36 36 "$ASSETS/towers/cleaver/head_t1.png"
  CM 26 11 "${T}12"                                  # halo FIRST — ops replace, not blend
  receiver 11 8 "$T"
  RM 18 15 6 3 "$VOID"; RM 19 16 4 2 "$TRACK"; RM 20 17 4 1 "$T"
  for i in $(seq 0 8); do h=$((9 - i)); RM $((23 + i)) $((18 - h)) 1 "$h" "$VOID"; done
  for i in $(seq 0 7); do h=$((8 - i)); RM $((23 + i)) $((18 - h)) 1 "$h" "$TRACK"; done
  for i in $(seq 0 7); do h=$((8 - i)); PM $((23 + i)) $((18 - h)) "$CHROME"; PM $((23 + i)) $((19 - h)) "$STEEL"; done
  RM 24 17 7 1 "$T"; PM 31 17 "$WHITE"
  tail_collar

  canvas cleaver_t2 36 36 "$ASSETS/towers/cleaver/head_t2.png"
  CM 26 13 "${T}12"
  receiver 11 9 "$T"
  RM 18 15 5 3 "$VOID"; RM 19 16 3 2 "$TRACK"; RM 20 17 3 1 "$T"
  for i in $(seq 0 10); do h=$((11 - i)); RM $((22 + i)) $((18 - h)) 1 "$h" "$VOID"; done
  for i in $(seq 0 9);  do h=$((10 - i)); RM $((22 + i)) $((18 - h)) 1 "$h" "$TRACK"; done
  for i in $(seq 0 9);  do h=$((10 - i)); PM $((22 + i)) $((18 - h)) "$CHROME"; PM $((22 + i)) $((19 - h)) "$STEEL"; done
  RM 23 16 9 1 "${T}66"
  RM 23 17 9 1 "$T"; PM 32 17 "$WHITE"
  tail_collar

  # A: REND — a long serrated spike that runs a line through
  canvas cleaver_t3a 36 36 "$ASSETS/towers/cleaver/head_t3a.png"
  CM 27 12 "${T}12"
  receiver 11 10 "$T"
  for i in $(seq 0 13); do h=$((10 - i / 2)); RM $((20 + i)) $((18 - h)) 1 "$h" "$VOID"; done
  for i in $(seq 0 13); do h=$((9 - i / 2));  RM $((20 + i)) $((18 - h)) 1 "$h" "$TRACK"; done
  for i in $(seq 0 13); do h=$((9 - i / 2));  PM $((20 + i)) $((18 - h)) "$CHROME"; PM $((20 + i)) $((19 - h)) "$STEEL"; done
  RM 22  6 2 2 "$VOID"; RM 22  6 2 1 "$T"           # saw teeth, riding the taper
  RM 26  8 2 2 "$VOID"; RM 26  8 2 1 "$T"
  RM 30 10 2 2 "$VOID"; RM 30 10 2 1 "$T"
  RM 21 17 13 1 "$T"
  PM 34 17 "$WHITE"; PM 35 17 "${T}66"
  tail_collar

  # B: IMPACTOR — a blunt, heavy hammer block
  canvas cleaver_t3b 36 36 "$ASSETS/towers/cleaver/head_t3b.png"
  CM 28 11 "${T}12"
  receiver 11 10 "$T"
  RM 19 15 6 3 "$VOID"; RM 20 16 4 2 "$CUE"; RM 21 17 4 1 "$T"
  R 24 8 9 20 "$VOID"
  R 25 9 7 18 "$TRACK"
  SR 25 9 7 18 "$CUE"
  R 25 9 7 1 "$CUE"; R 25 26 7 1 "$PANEL"
  R 31 9 2 18 "$STEEL"
  RM 26 11 3 2 "$T"
  R 26 17 3 2 "$T"
  R 33 12 1 12 "${T}66"
  R 34 15 1 6 "${T}44"
  tail_collar
}

# ================================================================ REACTOR
reactor_heads() {
  local T=$T_REACTOR i hh

  canvas reactor_t1 36 36 "$ASSETS/towers/reactor/head_t1.png"
  receiver 13 9 "$T"
  RM 20 14 4 4 "$VOID"; RM 21 15 2 2 "$T"           # neck
  for i in $(seq 0 3); do hh=$((3 + 2 * i)); RM $((24 + 2 * i)) $((18 - hh)) 2 "$hh" "$VOID"; done
  for i in $(seq 0 3); do hh=$((2 + 2 * i)); RM $((24 + 2 * i)) $((18 - hh)) 2 "$hh" "$CUE"; done
  RM 24 16 8 1 "${T}66"
  RM 24 17 8 1 "$T"
  R 30 9 2 18 "$VOID"; R 30 10 2 16 "$STEEL"
  R 32 12 1 12 "${T}55"; R 33 15 1 6 "${T}33"
  tail_collar

  canvas reactor_t2 36 36 "$ASSETS/towers/reactor/head_t2.png"
  receiver 13 10 "$T"
  RM 19 13 4 5 "$VOID"; RM 20 14 2 3 "$T"
  RM 21 9 2 4 "$VOID"; RM 21 10 2 2 "$T"            # rotor fins
  for i in $(seq 0 3); do hh=$((4 + 2 * i)); RM $((23 + 2 * i)) $((18 - hh)) 2 "$hh" "$VOID"; done
  for i in $(seq 0 3); do hh=$((3 + 2 * i)); RM $((23 + 2 * i)) $((18 - hh)) 2 "$hh" "$CUE"; done
  RM 23 16 8 1 "${T}66"
  RM 23 17 8 1 "$T"
  R 30 8 2 20 "$VOID"; R 30 9 2 18 "$STEEL"
  R 32 11 1 14 "${T}55"; R 33 14 1 8 "${T}33"
  tail_collar

  # A: CHAIN — the blast mouth flares out hugely
  canvas reactor_t3a 36 36 "$ASSETS/towers/reactor/head_t3a.png"
  receiver 13 11 "$T"
  RM 18 12 6 6 "$VOID"; RM 19 13 4 5 "$TRACK"
  for i in $(seq 0 4); do hh=$((4 + 2 * i)); RM $((22 + 2 * i)) $((18 - hh)) 2 "$hh" "$VOID"; done
  for i in $(seq 0 4); do hh=$((3 + 2 * i)); RM $((22 + 2 * i)) $((18 - hh)) 2 "$hh" "$CUE"; done
  RM 22 16 10 1 "${T}66"
  RM 22 17 10 1 "$T"
  R 30 6 2 24 "$VOID"; R 30 7 2 22 "$STEEL"
  R 33 8 1 20 "${T}44"
  R 34 11 1 14 "${T}22"
  tail_collar

  # B: FALLOUT — a hazard drum with drip nozzles trailing motes
  canvas reactor_t3b 36 36 "$ASSETS/towers/reactor/head_t3b.png"
  receiver 13 11 "$T"
  RM 20 14 4 4 "$VOID"; RM 21 15 2 2 "$T"
  R 23 8 9 20 "$VOID"
  R 24 9 7 18 "$TRACK"
  SR 24 9 7 18 "$CUE"
  RM 24 11 7 2 "$T"
  R 24 17 7 2 "$PANEL"
  RM 24 16 7 1 "${T}99"
  RM 32 10 2 3 "$VOID"; RM 32 11 2 1 "$T"
  R 32 16 3 4 "$VOID"; R 32 17 3 2 "$T"
  PM 33 10 "${T}88"; PM 35 13 "${T}55"
  P 35 17 "${T}88"; P 35 18 "${T}88"
  tail_collar
}

# ================================================================ BEAM
beam_heads() {
  local T=$T_BEAM

  canvas beam_t1 36 36 "$ASSETS/towers/beam/head_t1.png"
  receiver 13 9 "$T"
  RM 20 15 13 3 "$VOID"
  RM 21 16 11 2 "$TRACK"
  RM 22 17 10 1 "$T"
  R 23 13 2 10 "$VOID"; R 23 14 2 8 "${T}99"
  R 27 13 2 10 "$VOID"; R 27 14 2 8 "${T}66"
  R 32 15 2 6 "$VOID"; R 32 16 2 4 "$T"; R 33 17 1 2 "$WHITE"
  R 34 17 1 2 "${T}66"
  tail_collar

  canvas beam_t2 36 36 "$ASSETS/towers/beam/head_t2.png"
  receiver 13 10 "$T"
  RM 19 15 15 3 "$VOID"
  RM 20 16 13 2 "$CUE"
  RM 20 16 13 1 "$STEEL"
  RM 21 17 12 1 "$T"
  R 22 12 2 12 "$VOID"; R 22 13 2 10 "$T"
  R 26 12 2 12 "$VOID"; R 26 13 2 10 "${T}99"
  R 30 13 2 10 "$VOID"; R 30 14 2 8 "${T}66"
  R 33 14 2 8 "$VOID"; R 33 15 2 6 "$T"; R 34 17 1 2 "$WHITE"
  R 35 16 1 4 "${T}55"
  tail_collar

  # A: LANCE — a needle that runs the whole lane
  canvas beam_t3a 36 36 "$ASSETS/towers/beam/head_t3a.png"
  receiver 13 11 "$T"
  RM 20 15 12 3 "$VOID"
  RM 21 16 10 2 "$CUE"
  RM 21 16 10 1 "$STEEL"
  RM 22 17 9 1 "$T"
  R 23 12 2 12 "$VOID"; R 23 13 2 10 "$T"
  R 27 13 2 10 "$VOID"; R 27 14 2 8 "${T}99"
  RM 31 16 5 2 "$VOID"
  RM 32 17 4 1 "$WHITE"
  RM 31 15 5 1 "${T}55"
  tail_collar

  # B: DISRUPTOR — a tuning-fork emitter that marks what it hits
  canvas beam_t3b 36 36 "$ASSETS/towers/beam/head_t3b.png"
  receiver 13 11 "$T"
  RM 20 15 8 3 "$VOID"
  RM 21 16 6 2 "$CUE"
  RM 21 16 6 1 "$STEEL"
  RM 22 17 5 1 "$T"
  RM 27 11 6 3 "$VOID"; RM 28 12 4 1 "$T"
  RM 32 10 2 5 "$VOID"; RM 32 11 2 3 "${T}99"
  R 28 15 3 6 "$VOID"; R 28 16 3 4 "$T"; R 30 17 1 2 "$WHITE"
  R 33 15 1 6 "${T}55"
  R 34 16 1 4 "${T}33"
  P 33 17 "$WHITE"; P 33 18 "$WHITE"
  tail_collar
}

# ================================================================ CATALYST (aura)
aura_plinth() { # x w
  local x=$1 w=$2
  R "$x" 27 "$w" 7 "$VOID"
  R $((x + 1)) 28 $((w - 1)) 5 "$TRACK"
  R $((x + 1)) 28 $((w - 1)) 1 "$CUE"
  R $((x + 1)) 32 $((w - 1)) 1 "$PANEL"
  R $((x + 2)) 29 3 3 "$VOID"; R $((x + 3)) 30 2 2 "$STEEL"; P $((x + 3)) 30 "$CHROME"
}

catalyst_towers() {
  local T=$T_CATALYST

  canvas catalyst_t1 36 36 "$ASSETS/towers/catalyst/t1.png"
  C 17 15 12 "${T}0d"; C 17 15 10 "${T}1a"
  aura_plinth 8 10
  R 15 21 3 7 "$VOID"; R 16 22 2 5 "$CUE"; P 16 22 "$STEEL"
  C 17 14 9 "$VOID"; C 17 14 8 "$CUE"; C 17 14 7 "$TRACK"; SC 17 14 8 "$STEEL"
  C 17 14 5 "$VOID"; C 17 14 4 "${T}66"; C 17 14 3 "$T"; C 17 14 1 "$WHITE"
  MIR 18

  canvas catalyst_t2 36 36 "$ASSETS/towers/catalyst/t2.png"
  C 17 15 13 "${T}0d"; C 17 14 11 "${T}1a"
  aura_plinth 8 10
  R 15 21 3 7 "$VOID"; R 16 22 2 5 "$CUE"; P 16 22 "$STEEL"
  R 4 12 4 5 "$VOID"; R 5 13 2 3 "$T"
  C 17 14 10 "$VOID"; C 17 14 9 "$CUE"; C 17 14 8 "$TRACK"; SC 17 14 9 "$STEEL"
  C 17 14 6 "$VOID"; C 17 14 5 "${T}66"; C 17 14 4 "$T"; C 17 14 2 "$WHITE"
  SC 17 14 12 "${T}55"
  MIR 18

  # A: BROAD — a much wider dish ringed by reach markers
  canvas catalyst_t3a 36 36 "$ASSETS/towers/catalyst/t3a.png"
  C 17 15 15 "${T}0d"; C 17 14 12 "${T}1a"
  aura_plinth 6 12
  R 0 13 6 4 "$VOID"; R 1 14 4 2 "$T"
  C 17 14 12 "$VOID"; C 17 14 11 "$CUE"; C 17 14 10 "$TRACK"; SC 17 14 11 "$STEEL"
  SC 17 14 8 "${T}44"
  C 17 14 6 "$VOID"; C 17 14 5 "${T}66"; C 17 14 4 "$T"; C 17 14 2 "$WHITE"
  SC 17 14 14 "${T}55"; SC 17 14 16 "${T}2b"
  MIR 18

  # B: REAGENT — flanking reagent canisters and a white-hot core
  canvas catalyst_t3b 36 36 "$ASSETS/towers/catalyst/t3b.png"
  C 17 15 13 "${T}0d"; C 17 14 11 "${T}1f"
  aura_plinth 8 10
  R 2 16 6 12 "$VOID"; R 3 17 4 10 "$TRACK"; R 3 18 4 8 "${T}99"; R 3 17 4 1 "$CUE"
  R 4 13 2 4 "$VOID"; R 4 14 2 3 "$STEEL"
  R 15 21 3 7 "$VOID"; R 16 22 2 5 "$CUE"; P 16 22 "$STEEL"
  C 17 14 10 "$VOID"; C 17 14 9 "$CUE"; C 17 14 8 "$TRACK"; SC 17 14 9 "$STEEL"
  C 17 14 6 "$VOID"; SC 17 14 6 "${T}99"; C 17 14 5 "$T"; C 17 14 3 "$WHITE"
  SC 17 14 7 "${T}44"
  MIR 18
}

# ================================================================ MODERATOR (aura)
moderator_towers() {
  local T=$T_MODERATOR y

  canvas moderator_t1 36 36 "$ASSETS/towers/moderator/t1.png"
  C 17 17 12 "${T}0d"; C 17 5 5 "${T}1a"
  aura_plinth 8 10
  R 12 8 6 21 "$VOID"; R 13 9 5 19 "$PANEL"
  for y in 10 14 18 22; do R 8 "$y" 10 2 "$VOID"; R 8 "$y" 10 1 "$STEEL"; R 8 $((y + 1)) 10 1 "$CUE"; done
  for y in 12 16 20 24; do R 13 "$y" 5 2 "$T"; done
  R 13 5 5 4 "$VOID"; R 14 6 4 2 "$CUE"
  C 17 4 2 "$VOID"; C 17 4 1 "$T"; P 17 4 "$WHITE"
  MIR 18

  canvas moderator_t2 36 36 "$ASSETS/towers/moderator/t2.png"
  C 17 17 13 "${T}12"; C 17 3 5 "${T}1a"
  aura_plinth 8 10
  R 11 6 7 23 "$VOID"; R 12 7 6 21 "$PANEL"
  for y in 8 12 16 20 24; do R 7 "$y" 11 2 "$VOID"; R 7 "$y" 11 1 "$STEEL"; R 7 $((y + 1)) 11 1 "$CUE"; done
  for y in 10 14 18 22; do R 12 "$y" 6 2 "$T"; done
  R 12 3 6 4 "$VOID"; R 13 4 5 2 "$CUE"
  C 17 2 2 "$VOID"; C 17 2 1 "$T"; P 17 2 "$WHITE"
  MIR 18

  # A: CRYOSTAT — a cryo tank crowned with frost spikes
  canvas moderator_t3a 36 36 "$ASSETS/towers/moderator/t3a.png"
  C 17 17 14 "${T}12"; C 17 4 7 "${T}1a"
  aura_plinth 8 10
  R 12 8 6 21 "$VOID"; R 13 9 5 19 "$TRACK"; R 13 9 5 1 "$CUE"
  for y in 11 15 19 23; do R 13 "$y" 5 2 "$T"; P 13 "$y" "$WHITE"; P 14 "$y" "$WHITE"; done
  for y in 13 21; do R 9 "$y" 9 2 "$VOID"; R 9 "$y" 9 1 "$CHROME"; done
  # frost-spike crown (the CRYOSTAT mark) — tapered, not blunt
  R 16 0 2 4 "$VOID"; R 15 3 3 3 "$VOID"; R 14 5 4 5 "$VOID"
  R 17 1 1 3 "$T";    R 16 4 2 2 "$T";    R 15 6 3 3 "$T"
  P 17 1 "$WHITE"; R 17 4 1 5 "$WHITE"
  R 11 4 3 5 "$VOID"; R 12 5 2 4 "$T"; P 12 5 "$WHITE"
  R  8 7 3 4 "$VOID"; R  9 8 2 3 "$T"; P 9 8 "$WHITE"
  MIR 18

  # B: CONTAINMENT — the coil sealed inside a chrome cage with heavy clamps
  canvas moderator_t3b 36 36 "$ASSETS/towers/moderator/t3b.png"
  C 17 17 14 "${T}12"; C 17 15 12 "${T}1a"
  aura_plinth 8 10
  R 13 8 5 21 "$VOID"; R 14 9 4 19 "$PANEL"
  for y in 11 15 19 23; do R 14 "$y" 4 2 "$T"; done
  SC 17 15 12 "$VOID"; SC 17 15 11 "$CHROME"
  SC 17 15 13 "${T}44"; SC 17 15 14 "${T}22"
  R 3 13 5 9 "$VOID"; R 4 14 3 7 "$STEEL"; R 4 14 3 1 "$CHROME"
  MIR 18
}

mkbase emitter   "$T_EMITTER"  acc_ring
mkbase ionizer   "$T_IONIZER"  acc_coil
mkbase cleaver   "$T_CLEAVER"  acc_brack
mkbase reactor   "$T_REACTOR"  acc_fins
mkbase beam      "$T_BEAM"     acc_legs

emitter_heads
ionizer_heads
cleaver_heads
reactor_heads
beam_heads
catalyst_towers
moderator_towers

echo "tower sprites written to $ASSETS/towers"

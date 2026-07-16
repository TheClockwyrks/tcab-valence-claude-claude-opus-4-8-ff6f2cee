#!/usr/bin/env bash
# Valence projectile + HUD icon sprites.
#
#   ./sprites-icons.sh
#     -> assets/projectiles/{energy,kinetic,nuclear}.png   (12x12, drawn facing +x)
#     -> assets/icons/{energy,integrity}.png               (16x16)
#     -> assets/icons/tower_<name>.png                     (20x20, all seven)
#
# Projectiles share the heads' canonical +x facing (the game rotates each to its
# heading), and are built from RM/PM pairs so they are exactly symmetric about the
# canvas centre line. Icons are left/right symmetric: left half drawn, then mirrored.
set -euo pipefail
cd "$(dirname "$0")"
. ./_lib.sh

# ================================================================ projectiles (12x12)
projectiles() {
  # energy — a blue bolt: dark rim, mid flank, white-hot core, tapering trail
  local T=$T_IONIZER
  canvas proj_energy 12 12 "$ASSETS/projectiles/energy.png"
  RM 6 2 4 1 "${T}33"
  RM 5 3 6 1 "$VOID"
  RM 4 4 7 1 "${T}99"
  RM 3 4 1 1 "$VOID"
  R 0 5 3 2 "${T}44"
  R 2 5 3 2 "${T}aa"
  R 4 5 4 2 "$T"
  R 8 5 3 2 "$WHITE"
  R 11 5 1 2 "$T"

  # kinetic — an orange shard: hard faceted edges, no soft rim
  T=$T_CLEAVER
  canvas proj_kinetic 12 12 "$ASSETS/projectiles/kinetic.png"
  RM 4 3 3 1 "$VOID"
  RM 3 4 6 1 "$T"
  RM 3 4 1 1 "$VOID"
  RM 5 4 3 1 "$CHROME"
  R 0 5 2 2 "${T}44"
  R 1 5 2 2 "${T}99"
  R 3 5 6 2 "$T"
  R 9 5 2 2 "$WHITE"
  R 11 5 1 2 "$T"
  PM 2 4 "${T}55"

  # nuclear — a red slug: heavy round body with a hot core and a smeared tail
  T=$T_REACTOR
  canvas proj_nuclear 12 12 "$ASSETS/projectiles/nuclear.png"
  R 0 5 8 2 "${T}44"
  R 3 5 5 2 "${T}99"
  R 5 5 3 2 "$T"
  CM 8 4 "${T}33"
  CM 8 3 "$VOID"
  CM 8 2 "$T"
  CM 8 1 "$WHITE"
  PM 5 4 "${T}55"
}

# ================================================================ HUD icons (16x16)
icon_energy() {
  local T=$ENERGY s y a b w
  canvas icon_energy 16 16 "$ASSETS/icons/energy.png"
  # A real bolt, as an explicit per-row span table: upper stroke rakes down-left, kinks
  # right at rows 7-8, lower stroke rakes down-left to a point. Three passes over the
  # same table (glow widened 2, outline widened 1, body) give the required ramp.
  local spans=( "1:10:12" "2:9:12" "3:8:11" "4:7:11" "5:6:10" "6:5:10" "7:4:13" "8:4:12" \
                "9:8:11" "10:7:10" "11:6:9" "12:5:8" "13:4:7" "14:3:5" )
  for s in "${spans[@]}"; do IFS=: read -r y a b <<<"$s"; w=$((b - a + 5)); a=$((a - 2))
    [ "$a" -lt 0 ] && { w=$((w + a)); a=0; }; R "$a" "$y" "$w" 1 "${T}22"; done
  for s in "${spans[@]}"; do IFS=: read -r y a b <<<"$s"; w=$((b - a + 3)); a=$((a - 1))
    [ "$a" -lt 0 ] && { w=$((w + a)); a=0; }; R "$a" "$y" "$w" 1 "$VOID"; done
  for s in "${spans[@]}"; do IFS=: read -r y a b <<<"$s"; R "$a" "$y" $((b - a + 1)) 1 "$T"; done
  # lit leading edge down the left side of the stroke
  for s in "${spans[@]}"; do IFS=: read -r y a b <<<"$s"; P "$a" "$y" "$WHITE"; done
}

icon_integrity() {
  local T=$INTEG
  canvas icon_integrity 16 16 "$ASSETS/icons/integrity.png"
  C 7 8 8 "${T}14"
  # shield silhouette (left half; MIR completes it)
  R 4  1 4 1 "$VOID"; R 2  2 6 1 "$VOID"; R 1  3 7 6 "$VOID"; R 1  9 7 1 "$VOID"
  R 2 10 6 1 "$VOID"; R 3 11 5 1 "$VOID"; R 4 12 4 1 "$VOID"; R 5 13 3 1 "$VOID"
  R 6 14 2 1 "$VOID"
  # shield body
  R 5  2 3 1 "$T"; R 3  3 5 1 "$T"; R 2  4 6 5 "$T"; R 2  9 6 1 "$T"
  R 3 10 5 1 "$T"; R 4 11 4 1 "$T"; R 5 12 3 1 "$T"; R 6 13 2 1 "$T"
  # containment core
  C 7 7 3 "$PANEL"; SC 7 7 3 "$VOID"; C 7 7 1 "$WHITE"
  # bevel down the lit edge
  R 2 4 1 5 "$WHITE"; P 3 3 "$WHITE"; P 5 2 "$WHITE"
  MIR 8
}

# ================================================================ tower icons (20x20)
# One distinct silhouette per tower so the shop list reads at a glance:
#   emitter nozzle | ionizer twin prongs | cleaver wedge | reactor spiked core
#   beam lance     | catalyst lens       | moderator finned coil
ico_emitter() {
  local T=$T_EMITTER
  canvas icon_tower_emitter 20 20 "$ASSETS/icons/tower_emitter.png"
  C 9 2 4 "${T}1c"
  R 5 15 5 4 "$VOID"; R 6 16 4 2 "$TRACK"; R 6 16 4 1 "$CUE"
  C 9 11 5 "$VOID"; C 9 11 4 "$CUE"; C 9 11 3 "$TRACK"
  R 7 2 3 10 "$VOID"; R 8 3 2 8 "$T"                 # barrel AFTER the chamber
  C 9 11 2 "$T"; P 9 11 "$WHITE"
  P 9 3 "$WHITE"
  MIR 10
}
ico_ionizer() {
  local T=$T_IONIZER
  canvas icon_tower_ionizer 20 20 "$ASSETS/icons/tower_ionizer.png"
  C 9 15 6 "${T}12"; C 9 7 6 "${T}14"
  R 4 12 6 7 "$VOID"; R 5 13 5 5 "$TRACK"; R 5 13 5 1 "$CUE"
  R 5 4 3 9 "$VOID"; R 6 5 2 7 "$T"; P 6 5 "$WHITE"
  R 8 6 2 1 "${T}66"; R 8 5 2 1 "${T}33"; P 9 8 "${T}99"
  MIR 10
}
ico_cleaver() {
  local T=$T_CLEAVER i x0
  canvas icon_tower_cleaver 20 20 "$ASSETS/icons/tower_cleaver.png"
  C 9 9 9 "${T}10"
  for i in $(seq 3 15); do x0=$((9 - (15 - i))); [ "$x0" -lt 0 ] && x0=0; R "$x0" "$i" $((10 - x0)) 1 "$VOID"; done
  for i in $(seq 4 14); do x0=$((10 - (14 - i))); [ "$x0" -lt 1 ] && x0=1; R "$x0" "$i" $((10 - x0)) 1 "$T"; done
  for i in $(seq 4 14); do x0=$((10 - (14 - i))); [ "$x0" -lt 1 ] && x0=1; P "$x0" "$i" "$CHROME"; done
  R 6 1 4 3 "$VOID"; R 7 2 3 1 "$STEEL"
  MIR 10
}
ico_reactor() {
  local T=$T_REACTOR
  canvas icon_tower_reactor 20 20 "$ASSETS/icons/tower_reactor.png"
  C 9 9 9 "${T}14"
  R 8 0 2 5 "$VOID"; R 8 1 2 3 "$T"
  R 8 14 2 5 "$VOID"; R 8 16 2 3 "$T"
  R 0 8 5 2 "$VOID"; R 1 8 3 2 "$T"
  C 9 9 6 "$VOID"; C 9 9 5 "${T}99"; C 9 9 3 "$VOID"; C 9 9 2 "$T"; P 9 9 "$WHITE"
  MIR 10
}
ico_beam() {
  local T=$T_BEAM
  canvas icon_tower_beam 20 20 "$ASSETS/icons/tower_beam.png"
  C 9 8 8 "${T}10"
  R 5 15 5 4 "$VOID"; R 6 16 4 2 "$TRACK"; R 6 16 4 1 "$CUE"
  R 8 1 2 15 "$VOID"; R 9 2 1 13 "$T"
  C 9 8 3 "$VOID"; C 9 8 2 "$T"; P 9 8 "$WHITE"
  P 9 1 "$WHITE"; P 9 2 "$WHITE"
  MIR 10
}
ico_catalyst() {
  local T=$T_CATALYST
  canvas icon_tower_catalyst 20 20 "$ASSETS/icons/tower_catalyst.png"
  C 9 8 9 "${T}12"
  R 5 15 5 4 "$VOID"; R 6 16 4 2 "$TRACK"; R 6 16 4 1 "$CUE"
  R 8 12 2 4 "$VOID"; R 8 13 2 2 "${T}66"
  C 9 8 6 "$VOID"; C 9 8 5 "$CUE"; C 9 8 4 "$TRACK"; SC 9 8 5 "$STEEL"
  C 9 8 3 "$VOID"; C 9 8 2 "$T"; P 9 8 "$WHITE"
  SC 9 8 8 "${T}44"                                  # the reveal field it projects
  MIR 10
}
ico_moderator() {
  local T=$T_MODERATOR y
  canvas icon_tower_moderator 20 20 "$ASSETS/icons/tower_moderator.png"
  C 9 9 9 "${T}12"
  R 3 2 7 16 "$VOID"; R 4 3 6 14 "$PANEL"
  for y in 4 8 12 16; do R 1 "$y" 9 2 "$VOID"; R 1 "$y" 9 1 "$STEEL"; R 1 $((y + 1)) 9 1 "$CUE"; done
  for y in 6 10 14; do R 4 "$y" 6 2 "$T"; P 4 "$y" "$WHITE"; done
  MIR 10
}

projectiles
icon_energy
icon_integrity
ico_emitter
ico_ionizer
ico_cleaver
ico_reactor
ico_beam
ico_catalyst
ico_moderator

echo "projectile + icon sprites written to $ASSETS/projectiles and $ASSETS/icons"

#!/usr/bin/env bash
# Valence board sprites: the tiling conduit track, the inlet (matter source) and the
# collector (the drain that must not be reached).
#
#   ./sprites-board.sh          -> writes /work/assets/board/{track,inlet,collector}.png
#
# Re-runnable from scratch; scratch config/action logs live in $SCRATCH (/tmp/gen-sprites).
set -euo pipefail
cd "$(dirname "$0")"
. ./_lib.sh

# =============================================================== track.png (32x32)
# A horizontal conduit channel. Tiles seamlessly left-right: every feature is either a
# full-width row or lives on an 8px period (32 = 4*8), so column 31 meets column 0
# cleanly. Vertically symmetric about y=15.5 (the true canvas centre).
track() {
  canvas track 32 32 "$ASSETS/board/track.png"

  # glow bleeding out of the channel onto the substrate
  R 0  4 32 1 "${FLOW}14"
  R 0  5 32 1 "${FLOW}2b"
  R 0 26 32 1 "${FLOW}2b"
  R 0 27 32 1 "${FLOW}14"

  # channel walls: dark silhouette + bevel
  R 0  6 32 1 "$VOID"
  R 0 25 32 1 "$VOID"
  R 0  7 32 1 "$CUE"      # lit top bevel
  R 0 24 32 1 "$PANEL"    # shadowed bottom bevel

  # channel floor
  R 0  8 32 16 "$TRACK"

  # structural ribs, period 8 -> tiles
  for x in 3 11 19 27; do
    R "$x" 8 1 16 "$CUE"
    P "$x"  8 "$STEEL"
    P "$x" 23 "$PANEL"
  done

  # glowing core line down the middle (rows 15/16 straddle the centre)
  R 0 13 32 1 "${FLOW}33"
  R 0 14 32 1 "${FLOW}88"
  R 0 15 32 2 "$FLOW"
  R 0 17 32 1 "${FLOW}88"
  R 0 18 32 1 "${FLOW}33"

  # flow sparks riding the core, period 8 -> tiles
  for x in 6 14 22 30; do
    P "$x" 15 "$WHITE"
    P "$x" 16 "$WHITE"
  done
}

# =============================================================== inlet.png (48x48)
# The matter source: an iris aperture in a machined housing, blazing with flow-glow.
# Drawn in the left half around cx=23 with CM/SCM for vertical pairing, then mirrored
# about x=24 -> 4-fold symmetry about the exact canvas centre (23.5, 23.5).
inlet() {
  canvas inlet 48 48 "$ASSETS/board/inlet.png"

  # glow falloff
  CM 23 22 "${FLOW}10"
  CM 23 19 "${FLOW}1f"
  CM 23 17 "${ATOM2}2b"

  # housing
  CM 23 16 "$VOID"     # silhouette
  CM 23 15 "$CUE"      # bevel
  CM 23 14 "$TRACK"    # body
  SCM 23 15 "$STEEL"   # machined rim

  # housing segment spokes (upper-left quadrant only; LM + MIR complete them)
  LM 15 15 19 19 "$CUE"
  LM 23 12 23 16 "$CUE"
  LM 12 23 16 23 "$CUE"

  # mounting lug
  R 20  7 4 5 "$VOID"
  R 21  8 3 4 "$STEEL"
  R 21  8 3 1 "$CHROME"
  R 20 36 4 5 "$VOID"
  R 21 36 3 4 "$STEEL"
  R 21 39 3 1 "$PANEL"

  # aperture
  CM 23 12 "$VOID"
  CM 23 11 "$PANEL"

  # the emitting core
  CM 23  9 "${FLOW}66"
  CM 23  7 "$FLOW"
  CM 23  5 "$ATOM2"
  CM 23  3 "$WHITE"

  MIR 24
}

# =============================================================== collector.png (48x48)
# The drain. A square containment frame (deliberately unlike the round inlet) with
# hazard ticks, funnelling into a stepped red throat.
collector() {
  canvas collector 48 48 "$ASSETS/board/collector.png"

  # danger glow
  CM 23 22 "${ALERT}10"
  CM 23 18 "${ALERT}1f"

  # frame
  R  4  4 40 40 "$VOID"
  R  6  6 36 36 "$PANEL"
  SR  6  6 36 36 "$CUE"
  SR  5  5 38 38 "${ALERT}33"

  # corner bolts (upper-left + lower-left; MIR gives the right pair)
  R  7  7 4 4 "$VOID"; R  8  8 2 2 "$STEEL"; P  8  8 "$CHROME"
  R  7 37 4 4 "$VOID"; R  8 38 2 2 "$STEEL"; P  8 38 "$CHROME"

  # hazard ticks along the frame
  for x in 13 18 23; do R "$x" 4 3 2 "$ALERT"; R "$x" 42 3 2 "$ALERT"; done
  for y in 13 18 23; do R 4 "$y" 2 3 "$ALERT"; R 42 "$y" 2 3 "$ALERT"; done

  # throat: concentric steps falling into the core
  CM 23 14 "$VOID"
  CM 23 13 "$TRACK"
  SCM 23 13 "$ALERT"
  CM 23 12 "$PANEL"
  SCM 23 11 "${ALERT}66"
  CM 23 10 "$VOID"
  SCM 23  9 "${ALERT}99"
  CM 23  8 "$PANEL"
  SCM 23  6 "$ALERT"
  CM 23  5 "$TRACK"

  # containment struts across the throat
  LM 16 16 20 20 "$CUE"
  LM 23 10 23 14 "$CUE"
  LM 10 23 14 23 "$CUE"

  # the sink
  CM 23  3 "$ALERT"
  CM 23  1 "$WHITE"

  MIR 24
}

track
inlet
collector
echo "board sprites written to $ASSETS/board"

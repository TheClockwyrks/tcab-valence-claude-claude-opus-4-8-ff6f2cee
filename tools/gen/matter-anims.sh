#!/usr/bin/env bash
# matter-anims.sh — every `draw-sheet` command for the matter animation cycles.
#
# Re-runnable from scratch:  bash tools/gen/matter-anims.sh
# Scratch (configs + action logs) lives in /tmp/gen-matter-anims, never in the repo.
#
# draw-sheet notes verified against the real binary (the brief is stale on these):
#   * "frames" in the config is a LIST of frame indices ([0,1,2,...]), not a count.
#   * "preview" is a pattern whose only placeholder is {frame}, and it expands
#     UNPADDED (e_0.png, not e_00.png). The game's contract wants zero-padded
#     names, so each cycle renders to the scratch dir and is moved into place.
#   * IMPORTANT — the action log stores NO frame index. Issuing an op against
#     frame N makes draw-sheet re-render frame N by replaying the WHOLE log onto
#     it, so with one config covering every frame, frame N silently inherits each
#     op issued before it (frame 0 clean, the last frame = union of all frames).
#     It is only invisible where a later frame happens to repaint the same pixels
#     — e.g. a frame drawn with a smaller glow keeps the largest earlier glow.
#     So every frame gets its OWN config + OWN action log below, which is the
#     only way to keep the frames independent. Verified: with a shared log a
#     contracted frame kept an earlier frame's wider halo; with per-frame logs it
#     does not.
#
# Emits:
#   assets/matter/electrons/e_00..05.png (10x10)  — one electron, pulse cycle
#   assets/matter/boss/boss_00..07.png  (56x56)  — Macromass unstable seethe

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/_matter_lib.sh"

OUT=/work/assets/matter
SCRATCH=/tmp/gen-matter-anims
rm -rf "$SCRATCH"; mkdir -p "$SCRATCH" "$OUT/electrons" "$OUT/boss"

G_TOOL=draw-sheet

# frame_canvas <name> <w> <h> <frame> — one config + one action log for ONE frame,
# so the log draw-sheet replays contains only this frame's ops. Sets G_CFG/G_FA.
frame_canvas() {
  local name="$1" w="$2" h="$3" f="$4"
  G_CFG="$SCRATCH/${name}_${f}.config.json"
  cat > "$G_CFG" <<EOF
{ "width": $w, "height": $h, "background": "transparent", "frames": [$f],
  "actions": "$SCRATCH/${name}_${f}.actions.json", "preview": "$SCRATCH/$name/${name}_{frame}.png" }
EOF
  draw-sheet init --config "$G_CFG" >/dev/null
  G_FA=(--frame "$f")
}

# collect <name> <nframes> <dest-dir> <dest-prefix> — unpadded {frame} -> zero-padded
collect() {
  local name="$1" n="$2" dir="$3" prefix="$4"
  for ((f=0; f<n; f++)); do
    mv "$SCRATCH/$name/${name}_${f}.png" "$dir/$(printf '%s_%02d.png' "$prefix" "$f")"
  done
}

# =========================================================================
# 7. electrons/e_00..05.png — 10x10, a SINGLE electron, 6-frame pulse
# =========================================================================
# The game composites this once per electron around two shells and orbits it, so
# it must hold up at any rotation: every frame is concentric discs about one
# centre and is mirrored, i.e. radially symmetric. Nothing translates — the
# electron only pulses in size and brightness, so orbiting motion comes from the
# game's transform and never fights the sprite.
#
# Level ramp 0..3, sequenced 0,1,2,3,2,1 so frame 5 -> frame 0 loops cleanly.
E_LVL=(0 1 2 3 2 1)
# R1 is capped at 4: r=5 would clip against the 10x10 edge and leave the halo a
# hard square, which would visibly wrong-foot the sprite as the game orbits it.
E_R1=(3 3 4 4);  E_A1=(10 16 1e 26)   # outer alpha bloom
E_R2=(2 2 3 3);  E_A2=(44 55 66 7a)   # mid glow
E_R3=(1 1 2 2);  E_A3=(aa c0 d8 ee)   # bright body
E_R4=(0 0 1 1)                        # hot core, fully opaque

mkdir -p "$SCRATCH/electron"
for f in 0 1 2 3 4 5; do
  frame_canvas electron 10 10 "$f"
  L=${E_LVL[$f]}
  op fill-circle --cx 4 --cy 4 --r "${E_R1[$L]}" --color "#eaf3ff${E_A1[$L]}"
  op fill-circle --cx 4 --cy 4 --r "${E_R2[$L]}" --color "#eaf3ff${E_A2[$L]}"
  op fill-circle --cx 4 --cy 4 --r "${E_R3[$L]}" --color "#eaf3ff${E_A3[$L]}"
  op fill-circle --cx 4 --cy 4 --r "${E_R4[$L]}" --color "$SPEC"
  op mirror-horizontal --axis-x 5
done
collect electron 6 "$OUT/electrons" e

# =========================================================================
# 8. boss/boss_00..07.png — 56x56, the Macromass unstable wobble/pulse
# =========================================================================
# boss_body() (tools/gen/_matter_lib.sh) drives, per phase: the mass bulging and
# contracting, four surface lumps each wobbling on its own phase offset, the
# fissures flaring from dim violet to white-hot, the hot core pulsing, and the
# glow halo swelling. Phase tables run 0..7 and return to their frame-0 value, so
# frame 7 -> frame 0 loops.
mkdir -p "$SCRATCH/boss"
for f in 0 1 2 3 4 5 6 7; do
  frame_canvas boss 56 56 "$f"
  boss_body "$f"
done
collect boss 8 "$OUT/boss" boss

echo "matter-anims: wrote electrons/e_00..05, boss/boss_00..07 -> $OUT"

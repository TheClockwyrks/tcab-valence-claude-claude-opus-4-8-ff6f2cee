#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Valence — particle systems (assets/fx/*.json), authored with `particle-2d`.
#
# Re-runnable from scratch:  bash tools/gen/fx.sh
# Logs + GIF previews land in the scratch dir ($SCRATCH, default /tmp/gen-fx);
# the finished system.json files are written straight into /work/assets/fx/.
# The game's `npm run build` must NEVER invoke this script.
#
# ── Notes on the tool/runtime, verified against @test-cabinet/particle-runtime
#    (dist/simulator.js), which is what actually plays these in-game:
#
#  * FIELD IS 160x90, EMITTERS AT THE CENTRE (80, 45). The game maps the field
#    centre onto the burst's world position via a transform that requires the
#    16:9 field. Field units == logical game pixels. `y` is UP.
#  * GRAVITY SIGN: the runtime does `accel += normalize(gravityDir ?? [0,-1,0])
#    * gravity`, so a POSITIVE `--gravity` pulls DOWN and a negative one lifts.
#    (particle-2d's own --help says the opposite; the runtime is authoritative.)
#  * VORTEX IS A NO-OP IN 2D: its accel is `cross([0,1,0], radialOut)`, which is
#    purely `z`, and the 2D path zeroes `vel[2]` every tick. So the "flourish" on
#    neutralize/split_flash is built from `--radial` + `--turbulence` instead.
#  * DIRECTION IGNORES SHAPE: `sampleDirection` only reads `--dir-*`/`--cone-angle`,
#    never the emitter shape. A full radial spray therefore needs `--cone-angle 360`
#    (half-spread 180 => a full circle about the base direction).
#  * PARTICLE SIZE UNITS: ParticleCanvasPlayer's default pixelRadius is
#    `max(field) * 0.02` = 3.2 field units, so `--size-* 1` draws a ~3px radius
#    disc. Sizes here live in ~0.2 .. 3.0.
#  * DRAG IS EXPONENTIAL: velocity is damped by `1/(1 + drag*dt)` per step, so a
#    particle coasts roughly `speed / drag` units before stopping. Every burst's
#    reach below is tuned with that identity.
#  * DEATH SUBEMITTERS spawn the child's `--burst` count per dying parent particle,
#    and a child emitter never self-emits at top level.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRATCH="${SCRATCH:-/tmp/gen-fx}"
OUT="${OUT:-/work/assets/fx}"

rm -rf "$SCRATCH"
mkdir -p "$SCRATCH" "$OUT"

# cfg <name> <duration_ms>  — seed a config whose `system` path is the shipped asset.
cfg() {
  local name="$1" dur="$2"
  cat > "$SCRATCH/$name.config.json" <<EOF
{
  "width": 160,
  "height": 90,
  "duration_ms": $dur,
  "fps": 30,
  "log": "$SCRATCH/$name.log.json",
  "preview": "$SCRATCH/$name.gif",
  "system": "$OUT/$name.json"
}
EOF
  echo "$SCRATCH/$name.config.json"
}

# ═════════════════════════════════════════════════════════════════════════════
# 1. strip_spark — a shot strips an electron shell (specs/matter.md: shells are
#    hit points). SHARP and fast: a tight radial spray of electron-white that
#    cools to energy blue, killed by heavy drag so it stops on a dime.
#    Reach ~ speed/drag = 115/6.5 ~= 18 units.
# ═════════════════════════════════════════════════════════════════════════════
C=$(cfg strip_spark 520)
particle-2d init --config "$C"
particle-2d add-emitter --config "$C" --name spark --shape point \
  --x 80 --y 45 --burst 18 --at 0 \
  --lifetime 360 --lifetime-spread 70 \
  --speed 115 --speed-spread 30 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 1301
particle-2d set-particle --config "$C" --emitter spark \
  --size-curve ease-out --size-from 1.5 --size-to 0.15 \
  --opacity-curve ease-out --opacity-from 1 --opacity-to 0 \
  --color-gradient "#ffffff@0,#eaf3ff@0.22,#8fb9ff@0.6,#4aa6ff@1" \
  --stretch 2.2 --rotation 60
particle-2d set-forces --config "$C" --emitter spark \
  --drag 6.5 --radial 55 --turbulence 6,0.35
particle-2d set-timeline --config "$C" --loop false
particle-2d render --config "$C"

# ═════════════════════════════════════════════════════════════════════════════
# 2. bond_snap — a bonded cluster's bond pool is chipped and it sheds an atom
#    (specs/matter.md). SHARDS: elongated along motion (--stretch), spinning
#    (--rotation), arcing over and falling (--gravity, +ve == down). Wider,
#    slower scatter than the strip spark; each shard puffs a dim mote on death.
#    Reach ~ 54/2.8 ~= 19 units out, plus ~16 units of fall over its 600ms life
#    (simulated: mean radius ~22, furthest shard ~30 — a scatter sized to the 24px
#    atom it sheds, not a field-wide spray).
# ═════════════════════════════════════════════════════════════════════════════
C=$(cfg bond_snap 900)
particle-2d init --config "$C"
particle-2d add-emitter --config "$C" --name shards --shape point \
  --x 80 --y 45 --burst 16 --at 0 \
  --lifetime 600 --lifetime-spread 120 \
  --speed 54 --speed-spread 20 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 2207
particle-2d set-particle --config "$C" --emitter shards \
  --size-curve bezier --size-from 1.25 --size-to 0.3 \
  --opacity-curve ease-in --opacity-from 1 --opacity-to 0 \
  --color-gradient "#d6e2ee@0,#93a6ba@0.4,#5d6b7a@0.75,#22303e@1" \
  --stretch 3.2 --rotation 240
particle-2d set-forces --config "$C" --emitter shards \
  --gravity 90 --drag 2.8 --radial 25 --turbulence 4,0.3
# Dim dust left where each shard gives out.
particle-2d add-emitter --config "$C" --name dust --shape point \
  --x 80 --y 45 --burst 1 \
  --lifetime 260 --lifetime-spread 60 \
  --speed 10 --speed-spread 6 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 2208
particle-2d set-particle --config "$C" --emitter dust \
  --size-curve ease-out --size-from 0.55 --size-to 0.05 \
  --opacity-curve ease-out --opacity-from 0.6 --opacity-to 0 \
  --color-gradient "#93a6ba@0,#3d4b58@1"
particle-2d set-forces --config "$C" --emitter dust --gravity 45 --drag 3
particle-2d add-subemitter --config "$C" --parent shards --on death --emitter dust
particle-2d set-timeline --config "$C" --loop false
particle-2d render --config "$C"

# ═════════════════════════════════════════════════════════════════════════════
# 3. split_flash — THE HERO. An isotope decays (sheds an alpha/beta) and, at the
#    end of its decay chain, bursts (specs/matter.md). Violent/nuclear, built
#    from THREE emitters:
#      core   — a hot fast white->yellow-green shove (reach ~150/7 ~= 21 units),
#      halo   — a slower, expanding, growing-size ring lagging 40ms behind
#               (drag-limited terminal ~ radial/drag = 90/3 = 30 u/s),
#      embers — one nuclear-red ember shaken loose per dying core particle.
#    Peak concurrency ~32 (core+halo, then embers+halo) — the core is dead before
#    its embers exist, so the budget never stacks.
# ═════════════════════════════════════════════════════════════════════════════
C=$(cfg split_flash 1000)
particle-2d init --config "$C"
# -- the hot core burst
particle-2d add-emitter --config "$C" --name core --shape point \
  --x 80 --y 45 --burst 20 --at 0 \
  --lifetime 320 --lifetime-spread 60 \
  --speed 150 --speed-spread 45 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 3301
particle-2d set-particle --config "$C" --emitter core \
  --size-curve ease-out --size-from 2.2 --size-to 0.2 \
  --opacity-curve ease-out --opacity-from 1 --opacity-to 0 \
  --color-gradient "#ffffff@0,#f4ffd0@0.18,#c7e14a@0.62,#4f6b10@1" \
  --stretch 2.5 --rotation 40
particle-2d set-forces --config "$C" --emitter core \
  --drag 7 --radial 120 --turbulence 8,0.4
# -- the slow expanding halo
particle-2d add-emitter --config "$C" --name halo --shape disc --radius 3 \
  --x 80 --y 45 --burst 12 --at 40 \
  --lifetime 750 --lifetime-spread 120 \
  --speed 18 --speed-spread 6 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 3302
particle-2d set-particle --config "$C" --emitter halo \
  --size-curve ease-in-out --size-from 0.8 --size-to 3 \
  --opacity-curve ease-in --opacity-from 0.85 --opacity-to 0 \
  --color-gradient "#e8ffa8@0,#c7e14a@0.45,#7c9a24@0.8,#22300a@1" \
  --stretch 0.6
particle-2d set-forces --config "$C" --emitter halo \
  --drag 3 --radial 90 --turbulence 3,0.25
# -- embers thrown off as the core dies
particle-2d add-emitter --config "$C" --name embers --shape point \
  --x 80 --y 45 --burst 1 \
  --lifetime 400 --lifetime-spread 110 \
  --speed 45 --speed-spread 22 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 3303
particle-2d set-particle --config "$C" --emitter embers \
  --size-curve ease-out --size-from 0.7 --size-to 0.05 \
  --opacity-curve ease-out --opacity-from 0.95 --opacity-to 0 \
  --color-gradient "#ffffff@0,#c7e14a@0.4,#ff5470@0.85,#3a0a12@1" \
  --stretch 1.6 --rotation 180
particle-2d set-forces --config "$C" --emitter embers \
  --gravity 40 --drag 4 --turbulence 5,0.5
particle-2d add-subemitter --config "$C" --parent core --on death --emitter embers
particle-2d set-timeline --config "$C" --loop false
particle-2d render --config "$C"

# ═════════════════════════════════════════════════════════════════════════════
# 4. neutralize — a unit is stripped to nothing and pays its bounty
#    (specs/matter.md / specs/flow.md). An energy RELEASE that reads as a payout:
#    currency gold blooming out to white, drifting UP (gravity -30 == lift) with
#    a turbulent curl for the flourish, and a sparkle shed at each mote's death.
#    (--vortex would be the obvious flourish but is a verified no-op in 2D.)
#    Reach ~ 75/4.5 ~= 17 units + the radial shove.
# ═════════════════════════════════════════════════════════════════════════════
C=$(cfg neutralize 750)
particle-2d init --config "$C"
particle-2d add-emitter --config "$C" --name bloom --shape point \
  --x 80 --y 45 --burst 20 --at 0 \
  --lifetime 500 --lifetime-spread 90 \
  --speed 75 --speed-spread 25 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 4401
particle-2d set-particle --config "$C" --emitter bloom \
  --size-curve ease-out --size-from 1.6 --size-to 0.25 \
  --opacity-curve ease-out --opacity-from 1 --opacity-to 0 \
  --color-gradient "#ffcf4a@0,#ffe9a3@0.55,#fffdf2@0.85,#ffffff@1" \
  --stretch 1.8 --rotation 90
particle-2d set-forces --config "$C" --emitter bloom \
  --gravity -30 --drag 4.5 --radial 70 --turbulence 5,0.3
particle-2d add-emitter --config "$C" --name sparkle --shape point \
  --x 80 --y 45 --burst 1 \
  --lifetime 260 --lifetime-spread 70 \
  --speed 25 --speed-spread 12 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 4402
particle-2d set-particle --config "$C" --emitter sparkle \
  --size-curve ease-in-out --size-from 0.6 --size-to 0.05 \
  --opacity-curve ease-out --opacity-from 1 --opacity-to 0 \
  --color-gradient "#ffffff@0,#ffcf4a@1"
particle-2d set-forces --config "$C" --emitter sparkle --gravity -45 --drag 6
particle-2d add-subemitter --config "$C" --parent bloom --on death --emitter sparkle
particle-2d set-timeline --config "$C" --loop false
particle-2d render --config "$C"

# ═════════════════════════════════════════════════════════════════════════════
# 5. reveal_pulse — a detector reveals an inert unit (specs/matter.md: inert
#    matter needs detection). A quick expanding RING, catalyst magenta cooling to
#    inert grey. Ring recipe: a small disc so every mote is born just off-centre
#    (a tight annulus), near-zero launch speed with ZERO speed spread, and a big
#    --radial against --drag so they all coast outward at the same drag-limited
#    terminal speed (radial/drag = 520/9 ~= 58 u/s => ~19 units in 340ms). No
#    turbulence — the ring must stay a ring, not smear into a blob.
# ═════════════════════════════════════════════════════════════════════════════
C=$(cfg reveal_pulse 500)
particle-2d init --config "$C"
particle-2d add-emitter --config "$C" --name ring --shape disc --radius 2.5 \
  --x 80 --y 45 --burst 24 --at 0 \
  --lifetime 340 --lifetime-spread 25 \
  --speed 4 --speed-spread 0 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 5501
particle-2d set-particle --config "$C" --emitter ring \
  --size-curve ease-in-out --size-from 1 --size-to 0.45 \
  --opacity-curve ease-in --opacity-from 0.95 --opacity-to 0 \
  --color-gradient "#f7c4ec@0,#e267c8@0.3,#d2a3cf@0.7,#c4cbd6@1" \
  --stretch 1.2
particle-2d set-forces --config "$C" --emitter ring --radial 520 --drag 9
particle-2d set-timeline --config "$C" --loop false
particle-2d render --config "$C"

# ═════════════════════════════════════════════════════════════════════════════
# 6. muzzle — a damage tower's barrel flash as it fires (specs/towers.md). This
#    one fires CONSTANTLY, so it is deliberately the cheapest system here: 8
#    particles, 150ms, one emitter, no subemitters. A tight forward cone along
#    the tower's canonical +x facing (the game rotates the head, and the field
#    centre is mapped onto the muzzle). Reach ~ 70/12 ~= 6 units, ~8 with spread.
# ═════════════════════════════════════════════════════════════════════════════
C=$(cfg muzzle 250)
particle-2d init --config "$C"
particle-2d add-emitter --config "$C" --name flash --shape cone --radius 1 \
  --x 80 --y 45 --burst 8 --at 0 \
  --lifetime 150 --lifetime-spread 40 \
  --speed 70 --speed-spread 25 \
  --dir-x 1 --dir-y 0 --cone-angle 34 --seed 6601
particle-2d set-particle --config "$C" --emitter flash \
  --size-curve ease-out --size-from 1.3 --size-to 0.1 \
  --opacity-curve ease-out --opacity-from 1 --opacity-to 0 \
  --color-gradient "#ffffff@0,#8fb9ff@0.5,#4aa6ff@1" \
  --stretch 2.8
particle-2d set-forces --config "$C" --emitter flash --drag 12
particle-2d set-timeline --config "$C" --loop false
particle-2d render --config "$C"

# ═════════════════════════════════════════════════════════════════════════════
# 7. leak — a unit reaches the collector and escapes (specs/flow.md). Alert red.
#    An alarm SPLASH that is then SUCKED back in: motes launch outward but sit in
#    a NEGATIVE --radial (an inward pull toward the field centre), so the burst
#    blooms, reverses, and collapses while --gravity drags it down. Drips fall
#    out of each mote as it dies.
# ═════════════════════════════════════════════════════════════════════════════
C=$(cfg leak 800)
particle-2d init --config "$C"
particle-2d add-emitter --config "$C" --name alarm --shape point \
  --x 80 --y 45 --burst 18 --at 0 \
  --lifetime 560 --lifetime-spread 110 \
  --speed 85 --speed-spread 30 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 7701
particle-2d set-particle --config "$C" --emitter alarm \
  --size-curve ease-in-out --size-from 1.4 --size-to 0.3 \
  --opacity-curve ease-out --opacity-from 1 --opacity-to 0 \
  --color-gradient "#ffffff@0,#ff8646@0.18,#ff5a52@0.55,#6e1512@1" \
  --stretch 2 --rotation 120
particle-2d set-forces --config "$C" --emitter alarm \
  --gravity 60 --drag 3 --radial -90 --turbulence 5,0.35
particle-2d add-emitter --config "$C" --name drips --shape point \
  --x 80 --y 45 --burst 1 \
  --lifetime 300 --lifetime-spread 80 \
  --speed 12 --speed-spread 8 \
  --dir-x 1 --dir-y 0 --cone-angle 360 --seed 7702
particle-2d set-particle --config "$C" --emitter drips \
  --size-curve ease-out --size-from 0.6 --size-to 0.05 \
  --opacity-curve ease-out --opacity-from 0.8 --opacity-to 0 \
  --color-gradient "#ff5a52@0,#3a0d0b@1" \
  --stretch 2.4
particle-2d set-forces --config "$C" --emitter drips --gravity 140 --drag 1
particle-2d add-subemitter --config "$C" --parent alarm --on death --emitter drips
particle-2d set-timeline --config "$C" --loop false
particle-2d render --config "$C"

echo
echo "fx: wrote 7 systems to $OUT (previews + logs in $SCRATCH)"

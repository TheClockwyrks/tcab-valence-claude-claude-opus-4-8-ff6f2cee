#!/usr/bin/env bash
#
# Valence — sound-effect production.
#
# Regenerates every cue in /work/assets/audio/*.wav (except the music bed, see
# audio-music.sh) from scratch using the `sfx-synth` / `sfx-sample` tools.
#
# Re-runnable:  bash /work/tools/gen/audio-sfx.sh
# Scratch (logs + preview PNGs) goes to /tmp/gen-audio — never into the repo.
# The only files written into the repo are the `wav` paths in each config.
#
# Direction: "a reactor seen as an atomic diagram in the dark" — cold, tense,
# electric. Cues are dry and tight; the music bed sits well underneath them.

set -euo pipefail

OUT=/work/assets/audio
SCRATCH=/tmp/gen-audio
PACK=/opt/sample-packs/pack

mkdir -p "$OUT" "$SCRATCH"

# cfg <name> <max_duration_ms> <seed> <channels> [pack]
# Writes $SCRATCH/<name>.config.json and echoes its path.
cfg() {
  local name=$1 dur=$2 seed=$3 chans=$4 pack=${5:-}
  local path="$SCRATCH/$name.config.json"
  if [ -n "$pack" ]; then
    cat > "$path" <<EOF
{
  "sample_rate": 44100,
  "channels": "$chans",
  "max_duration_ms": $dur,
  "seed": $seed,
  "pack_dir": "$pack",
  "log": "$SCRATCH/$name.log.json",
  "preview": "$SCRATCH/$name.png",
  "wav": "$OUT/$name.wav"
}
EOF
  else
    cat > "$path" <<EOF
{
  "sample_rate": 44100,
  "channels": "$chans",
  "max_duration_ms": $dur,
  "seed": $seed,
  "log": "$SCRATCH/$name.log.json",
  "preview": "$SCRATCH/$name.png",
  "wav": "$OUT/$name.wav"
}
EOF
  fi
  echo "$path"
}

# ---------------------------------------------------------------------------
# 1. shot.wav — a damage tower firing.  ~120ms, pure synthesis.
#
# This fires many times a second for a whole round, so it is deliberately the
# quietest cue in the set: a tight, dry electric "tik" with no tail at all.
# A fast down-sweep gives it pitch without ringing; the bandpass keeps it out
# of both the sub (where the music bed lives) and the fatiguing top end.
# ---------------------------------------------------------------------------
echo "[sfx] shot.wav"
C=$(cfg shot 160 11 mono)
sfx-synth init --config "$C"
# Body: a short saw blip snapping downward — the "discharge".
sfx-synth add-voice --config "$C" --name body --wave saw --freq 760 --dur 90 --gain -9 --start 0
sfx-synth set-pitch --config "$C" --voice body --slide-to 230 --over 70
sfx-synth set-envelope --config "$C" --voice body --attack 1 --decay 55 --sustain 0.0 --release 25
# Keep it electric, not buzzy: band around the mids, closing as it decays.
sfx-synth add-filter --config "$C" --voice body --type bandpass --cutoff 1900 --sweep-to 700 --over 90
# Click: the transient that makes it read at low volume.
sfx-synth add-voice --config "$C" --name click --wave noise --dur 26 --gain -15 --start 0
sfx-synth set-envelope --config "$C" --voice click --env pluck
sfx-synth add-filter --config "$C" --voice click --type highpass --cutoff 2600
# A whisper of sub so it has weight on small speakers without any boom.
sfx-synth add-voice --config "$C" --name thud --wave sine --freq 150 --dur 60 --gain -16 --start 0
sfx-synth set-pitch --config "$C" --voice thud --slide-to 70 --over 55
sfx-synth set-envelope --config "$C" --voice thud --env pluck
# Grit, not fizz.
sfx-synth add-distortion --config "$C" --voice body --drive 1.7
sfx-synth add-compressor --config "$C" --bus master --threshold -14 --ratio 3
sfx-synth render --config "$C"

# ---------------------------------------------------------------------------
# 2. strip.wav — an electron shell stripped off.  ~150ms, pure synthesis.
#
# Crystalline: an FM-belled sine that sweeps UP (energy leaving the atom),
# doubled by a glassy triangle an octave above, with just enough reverb to
# glitter without smearing into the next shot.
# ---------------------------------------------------------------------------
echo "[sfx] strip.wav"
C=$(cfg strip 185 23 mono)
sfx-synth init --config "$C"
sfx-synth add-voice --config "$C" --name bell --wave sine --freq 2050 --dur 120 --gain -7 --start 0
sfx-synth set-pitch --config "$C" --voice bell --slide-to 3400 --over 100
sfx-synth set-envelope --config "$C" --voice bell --attack 1 --decay 45 --sustain 0.12 --release 40
# Inharmonic ratio -> glass/metal, not flute.
sfx-synth add-fm --config "$C" --voice bell --modulator 2.41 --index 3.2
sfx-synth add-voice --config "$C" --name shard --wave triangle --freq 4300 --dur 100 --gain -13 --start 4
sfx-synth set-pitch --config "$C" --voice shard --slide-to 6100 --over 80
sfx-synth set-envelope --config "$C" --voice shard --env pluck
sfx-synth add-voice --config "$C" --name tick --wave noise --dur 22 --gain -16 --start 0
sfx-synth set-envelope --config "$C" --voice tick --env pluck
sfx-synth add-filter --config "$C" --voice tick --type highpass --cutoff 4200
# Metallic sparkle on the bell only.
sfx-synth add-ringmod --config "$C" --voice bell --freq 730
sfx-synth add-filter --config "$C" --bus master --type highpass --cutoff 600
sfx-synth add-reverb --config "$C" --bus master --size 0.24 --mix 0.14
sfx-synth add-compressor --config "$C" --bus master --threshold -12 --ratio 3
sfx-synth render --config "$C"

# ---------------------------------------------------------------------------
# 3. bond_snap.wav — a molecular bond breaking.  ~250ms, sampled + synth.
#
# snap_transient for the crack, a trimmed debris_glass for the brittle
# scatter, and a synth "crack" body (down-swept square through distortion)
# to give the sample layers a pitched spine.
# ---------------------------------------------------------------------------
echo "[sfx] bond_snap.wav"
C=$(cfg bond_snap 275 37 mono "$PACK")
sfx-sample init --config "$C"
# The break itself.
sfx-sample add-sample --config "$C" --name snap_transient --t 0 --gain -3 --pitch 3
# Brittle shards — only the first 235ms, faded so nothing rings on.
sfx-sample add-sample --config "$C" --name debris_glass --t 14 --gain -11 --pitch 5 \
  --trim 0,235 --fade-in 2 --fade-out 130
# A dry metallic edge on the transient.
sfx-sample add-sample --config "$C" --name impact_metal_dry --t 2 --gain -13 --pitch 7 \
  --trim 0,120 --fade-out 60
# Synth crack: the pitched spine that makes it a *bond* and not just glass.
sfx-sample add-voice --config "$C" --name crack --wave square --freq 420 --dur 120 --gain -12 --start 0
sfx-sample set-pitch --config "$C" --voice crack --slide-to 90 --over 90
sfx-sample set-envelope --config "$C" --voice crack --env pluck
sfx-sample add-distortion --config "$C" --voice crack --drive 2.6
sfx-sample add-filter --config "$C" --voice crack --type bandpass --cutoff 1400 --sweep-to 420 --over 120
# Brittle ring-off: the bond's remnant, decaying to nothing by ~250ms.
sfx-sample add-voice --config "$C" --name ring --wave triangle --freq 1650 --dur 235 --gain -20 --start 12
sfx-sample set-envelope --config "$C" --voice ring --env pluck
sfx-sample add-fm --config "$C" --voice ring --modulator 2.73 --index 2.1
sfx-sample add-filter --config "$C" --bus master --type highpass --cutoff 180
sfx-sample add-reverb --config "$C" --bus master --size 0.2 --mix 0.1
sfx-sample add-compressor --config "$C" --bus master --threshold -12 --ratio 3.5
sfx-sample render --config "$C"

# ---------------------------------------------------------------------------
# 4. nuclear_crack.wav — a heavy isotope / the boss decaying.  ~700ms.
#
# The big one. Three strata:
#   - the blast:  boom_low_kick + cannon_body_heavy (body + broadband report)
#   - the sub:    a synth sine dropping 80 -> 32 Hz (the dangerous part)
#   - the ion:    zap_electric + a trimmed arc_electric, bitcrushed = radioactive
# Everything is glued with a hard master compressor so it hits as one event.
# ---------------------------------------------------------------------------
echo "[sfx] nuclear_crack.wav"
C=$(cfg nuclear_crack 720 53 mono "$PACK")
sfx-sample init --config "$C"
# Blast body.
sfx-sample add-sample --config "$C" --name boom_low_kick --t 0 --gain -4 --pitch -3 \
  --trim 0,600 --fade-out 220
sfx-sample add-sample --config "$C" --name cannon_body_heavy --t 6 --gain -8 --pitch -2 \
  --trim 0,580 --fade-out 250
# The rip that opens it.
sfx-sample add-sample --config "$C" --name zap_electric --t 0 --gain -8 --pitch -4 --fade-out 60
# Radioactive crackle riding the tail.
sfx-sample add-sample --config "$C" --name arc_electric --t 40 --gain -15 --pitch 2 \
  --trim 0,520 --fade-in 20 --fade-out 280
# Debris settling.
sfx-sample add-sample --config "$C" --name debris_rubble --t 120 --gain -19 --pitch -2 \
  --trim 200,520 --fade-in 30 --fade-out 300
# Sub drop — the danger.
sfx-sample add-voice --config "$C" --name sub --wave sine --freq 82 --dur 500 --gain -3 --start 0
sfx-sample set-pitch --config "$C" --voice sub --slide-to 32 --over 480
sfx-sample set-envelope --config "$C" --voice sub --attack 4 --decay 240 --sustain 0.28 --release 190
sfx-sample add-distortion --config "$C" --voice sub --drive 1.6
# Fission growl: an FM'd saw, ring-modded into something inharmonic and wrong.
sfx-sample add-voice --config "$C" --name growl --wave saw --freq 190 --dur 450 --gain -16 --start 10
sfx-sample set-pitch --config "$C" --voice growl --slide-to 58 --over 420
sfx-sample set-envelope --config "$C" --voice growl --attack 2 --decay 200 --sustain 0.2 --release 230
sfx-sample add-fm --config "$C" --voice growl --modulator 1.77 --index 4.5
sfx-sample add-ringmod --config "$C" --voice growl --freq 61
sfx-sample add-filter --config "$C" --voice growl --type lowpass --cutoff 2600 --sweep-to 380 --over 520
# Geiger-ish digital breakup on the electric layer.
sfx-sample add-bitcrush --config "$C" --voice growl --bits 6 --rate 11000
sfx-sample add-reverb --config "$C" --bus master --size 0.6 --mix 0.16
sfx-sample add-compressor --config "$C" --bus master --threshold -15 --ratio 5
sfx-sample render --config "$C"

# ---------------------------------------------------------------------------
# 5. neutralize.wav — a unit broken down, paying its bounty.  ~350ms.
#
# Tuned, bright, rewarding — a rising E-minor-ish arpeggio of FM bells
# (E5 - B5 - E6) so it reads as a payout, not a noise burst. Related to the
# bed's key (E phrygian) so it never clashes with the music underneath.
# ---------------------------------------------------------------------------
echo "[sfx] neutralize.wav"
C=$(cfg neutralize 380 71 mono)
sfx-synth init --config "$C"
# E5 = 659.3, B5 = 987.8, E6 = 1318.5
sfx-synth add-voice --config "$C" --name n1 --wave sine --freq 659.3 --dur 200 --gain -8 --start 0
sfx-synth set-envelope --config "$C" --voice n1 --attack 2 --decay 90 --sustain 0.1 --release 120
sfx-synth add-fm --config "$C" --voice n1 --modulator 3.01 --index 1.6

sfx-synth add-voice --config "$C" --name n2 --wave sine --freq 987.8 --dur 180 --gain -9 --start 55
sfx-synth set-envelope --config "$C" --voice n2 --attack 2 --decay 80 --sustain 0.1 --release 100
sfx-synth add-fm --config "$C" --voice n2 --modulator 3.01 --index 1.4

sfx-synth add-voice --config "$C" --name n3 --wave sine --freq 1318.5 --dur 160 --gain -10 --start 110
sfx-synth set-envelope --config "$C" --voice n3 --attack 2 --decay 70 --sustain 0.08 --release 80
sfx-synth add-fm --config "$C" --voice n3 --modulator 2.0 --index 1.1

# A glassy top octave to sparkle the last step.
sfx-synth add-voice --config "$C" --name shine --wave triangle --freq 2637 --dur 180 --gain -19 --start 112
sfx-synth set-envelope --config "$C" --voice shine --env pluck
# Soft attack chiff so each step has an onset.
sfx-synth add-voice --config "$C" --name chiff --wave noise --dur 18 --gain -24 --start 0
sfx-synth set-envelope --config "$C" --voice chiff --env pluck
sfx-synth add-filter --config "$C" --voice chiff --type highpass --cutoff 3000
# Slight upward lift on the top note = "collected".
sfx-synth set-pitch --config "$C" --voice n3 --slide-to 1345 --over 155
sfx-synth add-filter --config "$C" --bus master --type highpass --cutoff 300
sfx-synth add-delay --config "$C" --bus master --time 84 --feedback 0.2 --mix 0.16
sfx-synth add-reverb --config "$C" --bus master --size 0.35 --mix 0.18
sfx-synth add-compressor --config "$C" --bus master --threshold -13 --ratio 3
sfx-synth render --config "$C"

# ---------------------------------------------------------------------------
# 6. build.wav — a tower placed.  ~350ms, sampled + synth.
#
# Two gestures: the seat (mech_clip_load + mech_clank = it locks down) and
# then the power-up (servo_motor whir + a rising filtered saw = it comes
# online). The whir arrives slightly late so the clunk lands first.
# ---------------------------------------------------------------------------
echo "[sfx] build.wav"
C=$(cfg build 380 89 mono "$PACK")
sfx-sample init --config "$C"
# Seat.
sfx-sample add-sample --config "$C" --name mech_clip_load --t 0 --gain -4 --pitch -2
sfx-sample add-sample --config "$C" --name mech_clank --t 18 --gain -8 --pitch -4 \
  --trim 0,260 --fade-out 110
sfx-sample add-sample --config "$C" --name impact_metal_hollow --t 10 --gain -18 --pitch -5 \
  --trim 0,300 --fade-out 160
# Power-up whir.
sfx-sample add-sample --config "$C" --name servo_motor --t 60 --gain -13 --pitch 4 \
  --trim 0,250 --fade-in 25 --fade-out 120
# Energising sweep: the tower charging its field.
sfx-sample add-voice --config "$C" --name charge --wave saw --freq 160 --dur 200 --gain -15 --start 55
sfx-sample set-pitch --config "$C" --voice charge --slide-to 620 --over 190
sfx-sample set-envelope --config "$C" --voice charge --attack 40 --decay 110 --sustain 0.35 --release 90
sfx-sample add-filter --config "$C" --voice charge --type lowpass --cutoff 700 --sweep-to 3200 --over 200
# Confirmation tone (E4), tuned to the bed.
sfx-sample add-voice --config "$C" --name conf --wave sine --freq 329.6 --dur 130 --gain -13 --start 150
sfx-sample set-envelope --config "$C" --voice conf --attack 3 --decay 55 --sustain 0.12 --release 60
sfx-sample add-fm --config "$C" --voice conf --modulator 2.0 --index 0.9
# Sub thump under the seat.
sfx-sample add-voice --config "$C" --name seat --wave sine --freq 110 --dur 110 --gain -12 --start 0
sfx-sample set-pitch --config "$C" --voice seat --slide-to 52 --over 90
sfx-sample set-envelope --config "$C" --voice seat --env pluck
sfx-sample add-filter --config "$C" --bus master --type highpass --cutoff 60
sfx-sample add-reverb --config "$C" --bus master --size 0.28 --mix 0.1
sfx-sample add-compressor --config "$C" --bus master --threshold -13 --ratio 3.5
sfx-sample render --config "$C"

# ---------------------------------------------------------------------------
# 7. leak_alarm.wav — matter reached the collector.  ~500ms.
#
# Must read as BAD and cut through the bed. A two-tone klaxon: a square voice
# arpeggiating between two pitches a tritone apart (the most "wrong" interval
# available), driven through distortion and ring-mod, sitting in the 700Hz-2kHz
# band where the ear is most sensitive and the bed is emptiest.
# ---------------------------------------------------------------------------
echo "[sfx] leak_alarm.wav"
C=$(cfg leak_alarm 520 97 mono)
sfx-synth init --config "$C"
# Klaxon: square + arpeggio = the hi/lo warble of a real alarm.
sfx-synth add-voice --config "$C" --name klax --wave square --freq 740 --dur 380 --gain -14 --start 0
sfx-synth add-arpeggio --config "$C" --voice klax --rate 11 --depth 6
sfx-synth set-envelope --config "$C" --voice klax --attack 4 --decay 60 --sustain 0.75 --release 95
sfx-synth add-distortion --config "$C" --voice klax --drive 3.2
sfx-synth add-filter --config "$C" --voice klax --type bandpass --cutoff 1500
# Second klaxon a tritone below, beating against the first.
sfx-synth add-voice --config "$C" --name klax2 --wave square --freq 523 --dur 380 --gain -19 --start 0
sfx-synth add-arpeggio --config "$C" --voice klax2 --rate 11 --depth 6
sfx-synth set-envelope --config "$C" --voice klax2 --attack 4 --decay 60 --sustain 0.7 --release 95
sfx-synth add-ringmod --config "$C" --voice klax2 --freq 37
sfx-synth add-distortion --config "$C" --voice klax2 --drive 2.4
# Containment failure underneath: a falling saw = something is being lost.
sfx-synth add-voice --config "$C" --name fall --wave saw --freq 300 --dur 400 --gain -21 --start 20
sfx-synth set-pitch --config "$C" --voice fall --slide-to 96 --over 400
sfx-synth set-envelope --config "$C" --voice fall --attack 8 --decay 150 --sustain 0.4 --release 70
sfx-synth add-filter --config "$C" --voice fall --type lowpass --cutoff 1800 --sweep-to 300 --over 400
# Digital fault: the bitcrush makes it read as an instrument warning, not a
# tone. Applied per-voice, NOT on the master — a master crush quantizes the
# mix to near-full-scale steps and pins the peak at 0 dBFS no matter how far
# the voices are backed off.
sfx-synth add-bitcrush --config "$C" --voice klax --bits 7 --rate 16000
sfx-synth add-bitcrush --config "$C" --voice klax2 --bits 7 --rate 14000
sfx-synth add-filter --config "$C" --bus master --type highpass --cutoff 200
sfx-synth add-reverb --config "$C" --bus master --size 0.3 --mix 0.1
sfx-synth add-compressor --config "$C" --bus master --threshold -16 --ratio 4
sfx-synth render --config "$C"

# ---------------------------------------------------------------------------
# 8. reveal.wav — a detector revealing inert matter.  ~250ms.
#
# Soft sonar blip: a clean sine ping with a small upward bend, long-ish
# reverb and one delay repeat so it feels like it went out and came back.
# Deliberately gentle — it is information, not an event.
# ---------------------------------------------------------------------------
echo "[sfx] reveal.wav"
C=$(cfg reveal 280 103 mono)
sfx-synth init --config "$C"
sfx-synth add-voice --config "$C" --name ping --wave sine --freq 1180 --dur 150 --gain -4 --start 0
sfx-synth set-pitch --config "$C" --voice ping --slide-to 1420 --over 145
sfx-synth set-envelope --config "$C" --voice ping --attack 8 --decay 70 --sustain 0.14 --release 75
sfx-synth add-vibrato --config "$C" --voice ping --rate 15 --depth 0.2
# A quiet fifth above widens it without making it a chord.
sfx-synth add-voice --config "$C" --name ping2 --wave sine --freq 1770 --dur 140 --gain -14 --start 6
sfx-synth set-envelope --config "$C" --voice ping2 --env pluck
sfx-synth add-filter --config "$C" --bus master --type bandpass --cutoff 1400
sfx-synth add-delay --config "$C" --bus master --time 105 --feedback 0.22 --mix 0.28
sfx-synth add-reverb --config "$C" --bus master --size 0.45 --mix 0.22
sfx-synth add-compressor --config "$C" --bus master --threshold -12 --ratio 2.5
sfx-synth render --config "$C"

echo "[sfx] done -> $OUT"

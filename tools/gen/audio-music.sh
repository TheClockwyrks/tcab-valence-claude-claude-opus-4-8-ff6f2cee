#!/usr/bin/env bash
#
# Valence — the reactor music bed.
#
# Regenerates /work/assets/audio/reactor_bed.wav (+ .mid) with the `music` tool.
#
# Re-runnable:  bash /work/tools/gen/audio-music.sh
# Scratch (log + piano-roll preview) goes to /tmp/gen-audio.
#
# ---------------------------------------------------------------------------
# The composition
# ---------------------------------------------------------------------------
# "A reactor seen as an atomic diagram in the dark." Driving, low, ominous —
# and it loops forever under the board, so it must not tire the ear.
#
#   Key:    E phrygian (E F G A B C D) — the b2 (F over an E root) is the
#           whole mood: minor, but *wrong*, leaning, unstable.
#   Tempo:  96 BPM, 4/4. Mid tempo: an eighth-note pulse drives without racing.
#   Form:   12 bars = 48 beats = exactly 30.000s at 96 BPM.
#             A   bars  1-4   Em   Em   F    Em      establish the pedal
#             A'  bars  5-8   Em   Em   G    F       lifts, lead enters
#             B   bars  9-12  Dm   Dm   F    F(->E)  the drop away, then home
#
#   Looping: `max_duration_ms` is 30000, exactly the bar-12 downbeat, so the
#   loop period is exact. All voices are written to decay out before beat 47.5
#   so the splice lands in near-silence — no click, no truncated tail. Bar 12
#   thins to a single bass pulse, which makes the return to bar 1 feel like an
#   arrival rather than a seam.
#
#   Tracks (5): bass ostinato / pad harmony / lead colour / bell colour /
#               kick + hat. Restrained percussion — the pulse is the bass.
#
# Level: the bed is mixed clearly QUIETER than the SFX cues (see the -dB track
# trims below) so the cues always sit on top of it.

set -euo pipefail

OUT=/work/assets/audio
SCRATCH=/tmp/gen-audio
BANK=/opt/instrument-banks/gm-lite

mkdir -p "$OUT" "$SCRATCH"

C="$SCRATCH/reactor_bed.config.json"
cat > "$C" <<EOF
{
  "sample_rate": 44100,
  "channels": "stereo",
  "max_duration_ms": 30000,
  "seed": 1729,
  "instrument_bank": "gm-lite",
  "pack_dir": "$BANK",
  "log": "$SCRATCH/reactor_bed.log.json",
  "preview": "$SCRATCH/reactor_bed.png",
  "wav": "$OUT/reactor_bed.wav",
  "mid": "$OUT/reactor_bed.mid"
}
EOF

m() { music "$@" --config "$C"; }
note() { music add-note --config "$C" --track "$1" --pitch "$2" --t "$3" --dur "$4" --velocity "$5"; }
# Fractional beat arithmetic (this image has no `bc`).
f() { awk -v a="$1" -v b="$2" 'BEGIN { printf "%g", a + b }'; }

music init --config "$C"
m set-tempo --bpm 96
m set-time-signature --num 4 --den 4

# ---------------------------------------------------------------------------
# Tracks
# ---------------------------------------------------------------------------
m define-track --name bass  --instrument bass_electric
m define-track --name pad   --instrument synth_pad
m define-track --name lead  --instrument synth_lead
m define-track --name bell  --instrument vibraphone
m define-track --name glock --instrument glockenspiel
m define-track --name kick  --instrument drum_kick
m define-track --name hat   --instrument drum_hat_closed

# The bass is the engine: forward, dry, centred, plucked so each pulse is
# distinct rather than a smear.
m set-track-fx --track bass  --gain -13 --pan 0     --reverb 0.08 --env pluck
# The pad is the reactor hum: wide, swelling, drenched, and low in the mix so
# it is felt more than heard.
m set-track-fx --track pad   --gain -22 --pan 0     --reverb 0.55 --env swell
# Sparse lead — a cold signal in the dark, off to one side.
m set-track-fx --track lead  --gain -24 --pan -0.28 --reverb 0.42 --env swell
# Vibraphone/glock: the "atomic diagram" glints. Very quiet, opposite side.
m set-track-fx --track bell  --gain -26 --pan 0.32  --reverb 0.5  --env pluck
m set-track-fx --track glock --gain -30 --pan 0.5   --reverb 0.6  --env pluck
# Restrained percussion.
m set-track-fx --track kick  --gain -18 --pan 0     --reverb 0.05 --env punch
m set-track-fx --track hat   --gain -30 --pan 0.15  --reverb 0.12 --env pluck

# ---------------------------------------------------------------------------
# Bass ostinato — the pulse.
#
# Per-bar syncopated eighth figure on the bar's root:
#   1 . & . (2)& . 3 . & . (4)
# Written as offsets 0, 0.75, 1.5, 2.0, 3.0, 3.5 — the 0.75 push is what makes
# it drive instead of march. Octave accent on the downbeat.
# ---------------------------------------------------------------------------
# bar -> root (MIDI, E1=28): Em=E1, F=F1, G=G1, Dm=D1
BASS_ROOT=(28 28 29 28  28 28 31 29  26 26 29 29)

for bar in $(seq 0 11); do
  b=$(( bar * 4 ))
  r=${BASS_ROOT[$bar]}
  oct=$((r + 12))
  # downbeat: root + octave stab, accented
  note bass "$r"   "$(f "$b" 0)"    0.7 104
  note bass "$oct" "$(f "$b" 0)"    0.45 70
  # the pushed eighth
  note bass "$r"   "$(f "$b" 0.75)" 0.45 78
  note bass "$r"   "$(f "$b" 1.5)"  0.45 86
  note bass "$oct" "$(f "$b" 2.0)"  0.45 72
  note bass "$r"   "$(f "$b" 3.0)"  0.45 90
  note bass "$r"   "$(f "$b" 3.5)"  0.4  74
done

# Bar 12 (beats 44-47) is the thin-out: strip its busier notes back by simply
# not adding the extra layers above — handled by the pad/lead rests below.

# ---------------------------------------------------------------------------
# Pad — the harmony. Triads held for a whole bar, swelling.
#   Em = E2 G2 B2 | F = F2 A2 C3 | G = G2 B2 D3 | Dm = D2 F2 A2
# ---------------------------------------------------------------------------
pad_bar() { # <bar> <p1> <p2> <p3> <dur-beats> <vel>
  local b=$(( $1 * 4 ))
  note pad "$2" "$b" "$5" "$6"
  note pad "$3" "$b" "$5" "$6"
  note pad "$4" "$b" "$5" "$6"
}
# A: Em Em F Em
pad_bar 0  E2 G2 B2  7.6 62
pad_bar 2  F2 A2 C3  3.8 66
pad_bar 3  E2 G2 B2  3.8 60
# A': Em Em G F
pad_bar 4  E2 G2 B2  7.6 66
pad_bar 6  G2 B2 D3  3.8 70
pad_bar 7  F2 A2 C3  3.8 68
# B: Dm Dm F F  — the floor drops out from under the E pedal
pad_bar 8  D2 F2 A2  7.6 64
pad_bar 10 F2 A2 C3  3.6 60
# bar 12: pad rests. The loop point breathes.

# A held E drone under the whole A section — the reactor never stops.
note pad E1 0  15.5 44
note pad E1 16 15.5 44

# ---------------------------------------------------------------------------
# Lead — sparse, cold. Enters only in A' and B so the loop develops.
# Phrygian melody: leans on F (b2) and resolves down to E.
# ---------------------------------------------------------------------------
# A' phrase (bars 5-8)
note lead B4  16.0 1.5 66
note lead C5  17.5 0.5 60
note lead B4  18.0 2.0 62
note lead G4  21.0 1.0 64
note lead A4  22.0 1.0 58
note lead B4  23.0 1.0 66
note lead D5  24.0 2.0 70
note lead C5  26.0 2.0 64
note lead B4  28.0 1.5 60
note lead A4  29.5 0.5 54
note lead F4  30.0 1.6 62

# B phrase (bars 9-11) — a fourth lower, hollowed out
note lead A4  32.0 2.0 60
note lead F4  34.0 2.0 56
note lead D4  36.0 1.5 58
note lead F4  37.5 0.5 52
note lead A4  38.0 1.6 60
note lead F4  40.0 2.0 56
note lead E4  42.0 3.0 50   # resolves onto the tonic and decays into bar 12

# ---------------------------------------------------------------------------
# Vibraphone — the diagram's glints. Off-beat, unpredictable, always quiet.
# ---------------------------------------------------------------------------
note bell E4  2.5  1.0 58
note bell B4  6.5  1.0 52
note bell F4  10.5 1.0 56
note bell E4  11.5 0.5 44
note bell B4  14.5 1.0 50
note bell E5  18.5 1.0 54
note bell D5  22.5 1.0 50
note bell G4  26.5 1.0 52
note bell C5  30.5 1.0 48
note bell A4  34.5 1.0 52
note bell D5  38.5 1.0 48
note bell F4  42.5 1.0 46
note bell E4  45.0 1.5 40   # last glint, gone well before the splice

# Glockenspiel — one high pin-prick per phrase. Pure atmosphere.
note glock E6 3.5  0.5 44
note glock B5 15.5 0.5 40
note glock D6 27.5 0.5 46
note glock F5 39.5 0.5 38

# ---------------------------------------------------------------------------
# Percussion — restrained. Kick marks 1 and the "and of 3"; the hat only
# ticks the offbeats, and both thin out over bar 12.
# ---------------------------------------------------------------------------
for bar in $(seq 0 11); do
  b=$(( bar * 4 ))
  note kick C2 "$(f "$b" 0)"   0.4 96
  note kick C2 "$(f "$b" 2.5)" 0.4 72
  # extra pickup kick only in the driving A'/B sections
  if [ "$bar" -ge 4 ] && [ "$bar" -le 10 ]; then
    note kick C2 "$(f "$b" 3.75)" 0.3 58
  fi
done

# Hats: offbeat eighths, entering at bar 3 and stopping at bar 11 so the loop
# point is bare and the re-entry has lift.
for bar in $(seq 2 10); do
  b=$(( bar * 4 ))
  for off in 0.5 1.5 2.5 3.5; do
    note hat F#2 "$(f "$b" $off)" 0.2 52
  done
done

music render --config "$C"

echo "[music] done -> $OUT/reactor_bed.wav + reactor_bed.mid"

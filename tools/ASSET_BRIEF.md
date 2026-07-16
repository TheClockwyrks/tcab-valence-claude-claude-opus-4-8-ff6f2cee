# Valence — shared asset-production brief

Read this before producing any asset. It records how the six on-PATH tools work (already
figured out — do not re-derive) and pins the exact file layout the game loads.

## Palette (from specs/overview.md — use these exact hexes)

| Role | Hex |
| --- | --- |
| Deep field / void | `#090d13` |
| Substrate (board fill) | `#10171f` |
| Path / track | `#22303e` |
| Path flow glow | `#3d6b8c` |
| Placement cue | `#2b3d4e` |
| Energy (currency) | `#ffcf4a` |
| Integrity | `#46d6e6` |
| Free atom — element I | `#7fe0a0` |
| Free atom — element II | `#6cb6ff` |
| Electron shells | `#eaf3ff` |
| Molecular bond | `#93a6ba` |
| Inert / noble | `#c4cbd6` |
| Heavy nucleus | `#c7e14a` |
| Boss macromass | `#a45cff` |
| Energy damage / Ionizer | `#4aa6ff` |
| Emitter | `#8fb9ff` |
| Kinetic / Cleaver | `#ff8646` |
| Nuclear / Reactor | `#ff5470` |
| Beam | `#c9f24a` |
| Catalyst | `#e267c8` |
| Moderator | `#46d6c2` |
| Alert | `#ff5a52` |
| Panels | `#121821` |
| Primary text | `#e8eef5` |
| Secondary text | `#93a2b2` |
| Tertiary text | `#5d6b7a` |

## Tool usage (verified — these exact invocations work)

All tools are: write a config JSON → `init` → issue operations → output appears.
Every op takes `--config <path>`. Run from a scratch dir; write outputs into `/work/assets/...`.

### `draw` — one sprite → one PNG

```json
{ "width": 32, "height": 32, "background": "transparent",
  "actions": "actions.json", "preview": "/work/assets/foo/bar.png" }
```
`draw init --config c.json` then ops. **The `preview` path IS the rendered PNG** — it is
re-rendered after every op, so no explicit render step is needed.

Ops: `fill-background --color`, `set-pixel --x --y --color`,
`fill-rect --x --y --width --height --color`, `stroke-rect`,
`line --x0 --y0 --x1 --y1 --color`,
`fill-circle --cx --cy --r --color`, `stroke-circle --cx --cy --r --color`,
`flood-fill --x --y --color`, `mirror-horizontal --axis-x`.
Colors are `#rrggbb` or `#rrggbbaa`. **Alpha fills REPLACE rather than blend**, so layer a
glow outermost-faint → innermost-opaque.

### `draw-sheet` — one PNG **per frame**

Config adds `"frames"`, which is a **list of frame indices** (`[0,1,2,3]`) — an integer is
a hard config error. `preview` is a pattern using the `{frame}` placeholder, which expands
**unpadded** (`e_0.png`), so a zero-padded name needs a rename step after rendering.
Every drawing op additionally requires `--frame <index>` (0-based).

**TRAP — `draw-sheet` leaks ops across frames.** Its action log records **no** frame index,
and issuing an op against frame N re-renders N by replaying the *entire* log. With one
config covering every frame, frame N inherits every op issued before it (frame 0 clean,
the last frame the union of all). It hides wherever a later op repaints the same pixels, so
it surfaces only as subtle anomalies. **Use one config + one log per frame.**

### `particle-2d` — a `system.json`

```json
{ "width": 160, "height": 90, "duration_ms": 900, "fps": 30,
  "log": "p.log.json", "preview": "p.gif", "system": "/work/assets/fx/foo.json" }
```
**Field MUST be 160x90** (16:9, matching the stage) and the **emitter at x=80, y=45**
(the field centre) — the game maps the field centre to the burst's world position with a
transform that requires a 16:9 field. Field units == logical game pixels. `y` is **up**.

Ops: `add-emitter --name --shape point|disc|sphere|cone|box|edge --x --y [--radius]
[--rate N | --burst N --at MS] --lifetime MS [--lifetime-spread] --speed [--speed-spread]
[--dir-x --dir-y] [--cone-angle DEG] [--seed]`;
`set-particle --emitter --size-curve --size-from --size-to --opacity-curve --opacity-from
--opacity-to --color-gradient "#rrggbb@0,#rrggbb@1" [--rotation] [--stretch]`;
`set-forces [--emitter] [--gravity] [--gravity-dir] [--drag] [--radial] [--vortex]
[--turbulence amp,scale] [--wind x,y]`;
`add-subemitter`; `set-timeline --loop true|false`; then **`particle-2d render`** which
writes the `system.json`.
Curves: `constant|linear|bezier|ease-in|ease-out|ease-in-out`.
All bursts are one-shot: `--loop false`.

### `sfx-synth` — a `.wav` from pure synthesis

```json
{ "sample_rate": 44100, "channels": "mono", "max_duration_ms": 2000, "seed": 7,
  "log": "s.log.json", "preview": "s.png", "wav": "/work/assets/audio/foo.wav" }
```
**`channels` is the string `"mono"` or `"stereo"`, NOT a number** (a number is a hard
config error). Ops: `add-voice --name --wave sine|square|saw|triangle|noise --freq --dur
[--gain dB] [--pan] [--start ms]`; `set-envelope`; `set-pitch --slide-to --over`;
`add-vibrato`; `add-arpeggio`; `add-fm`; `add-filter`; `add-distortion`; `add-bitcrush`;
`add-ringmod`; `add-reverb --bus master`; `add-delay`; `add-compressor`; then
**`sfx-synth render`**.

### `sfx-sample` — a `.wav` layered over the baked pack

Config as above **plus `"pack_dir": "/opt/sample-packs/pack"`** (without it the library
lists empty). `sfx-sample list-samples` / `sample-info --name` browse it; `add-sample
--name <sample> ...` places a layer. All the `sfx-synth` voice/fx ops also exist here.
Then `sfx-sample render`.

Pack `combat-core` contains: `boom_sub_rumble`, `boom_low_kick`, `cannon_body_heavy`,
`impact_metal_dry`, `impact_metal_hollow`, `clang_metal`, `debris_rubble`, `debris_glass`,
`mech_clip_load`, `mech_ratchet`, `mech_clank`, `whoosh_air`, `whoosh_swipe`,
`snap_transient`, `fire_crackle`, `zap_electric`, `arc_electric`, `engine_diesel_idle`,
`servo_motor`.

### `music` — a `.wav` + `.mid`

Config as above plus `"instrument_bank": "gm-lite"` or
`"pack_dir": "/opt/instrument-banks/gm-lite"`, and a `"mid"` output path.
Ops: `set-tempo --bpm`; `set-time-signature --num --den`;
`define-track --name --instrument <synth wave | bank instrument>`;
`add-note --track --pitch C4|60 --t <beats> --dur <beats> --velocity 1..127`;
`set-track-fx --track [--gain dB] [--pan] [--reverb 0..1] [--env linear|pluck|swell|punch|gate]`;
then **`music render`**.

Bank `gm-lite`: `grand_piano`, `electric_piano`, `music_box`, `nylon_guitar`,
`electric_guitar`, `bass_electric`, `violin`, `cello`, `string_ensemble`, `trumpet`,
`trombone`, `french_horn`, `flute`, `clarinet`, `saxophone`, `marimba`, `vibraphone`,
`glockenspiel`, `synth_lead`, `synth_pad`, `drum_kick`, `drum_snare`, `drum_hat_closed`,
`drum_clap`, `drum_tom`, `drum_crash`.

## Rules

- **Every generation command must live in a committed script** under `/work/tools/gen/`,
  so the asset production is reproducible and auditable. Write a shell script per domain.
  The game's `npm run build` must NEVER invoke these tools.
- Sprites are **pixel art**: draw at native size, no anti-aliasing tricks; the game samples
  them nearest-neighbour. Use `#rrggbbaa` for soft glow rims rather than blurring.
- Use `mirror-horizontal` for symmetric sprites — it is the highest-leverage op.
- **Do not ship flat rectangles.** Every sprite needs shading, a rim, and a readable
  silhouette. These are judged as art.

## File layout — the game loads exactly these paths

```
assets/
  board/      track.png(32) inlet.png(48) collector.png(48)
  towers/
    emitter/  base.png(36) head_t1.png head_t2.png head_t3a.png head_t3b.png (36, facing +x)
              fire_00..03.png (36)
    ionizer/  same
    cleaver/  same
    reactor/  same
    beam/     same
    catalyst/ t1.png t2.png t3a.png t3b.png (36)  shimmer_00..03.png
    moderator/ t1.png t2.png t3a.png t3b.png (36) shimmer_00..03.png
  projectiles/ energy.png kinetic.png nuclear.png (12x12, facing +x)
  matter/
    nucleus_i.png nucleus_ii.png (24)  bond.png (16x8)
    inert.png(24) heavy.png(28) boss.png(56)
    electrons/ e_00..05.png (10x10, one electron, pulse cycle)
    boss/      boss_00..07.png (56, unstable wobble)
  icons/      energy.png integrity.png (16)
              tower_emitter.png tower_ionizer.png tower_cleaver.png tower_reactor.png
              tower_beam.png tower_catalyst.png tower_moderator.png (20)
  fx/         strip_spark.json bond_snap.json split_flash.json neutralize.json
              reveal_pulse.json muzzle.json leak.json
  audio/      shot.wav strip.wav bond_snap.wav nuclear_crack.wav neutralize.wav
              build.wav leak_alarm.wav reveal.wav
              reactor_bed.wav reactor_bed.mid
```

Sizes in parentheses are the canvas dimension in px (square unless given as WxH).
Damage-tower **heads face +x (east)** in their canonical drawing; the game rotates them.
Projectiles likewise point **+x**.

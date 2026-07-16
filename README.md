# Valence

A chemistry-themed **tower-defense** game that runs entirely in the browser — and whose
art, animation, particle effects, and audio were all produced as part of building it.

Unstable **matter** streams out of an **inlet** and flows along a fixed **conduit** toward
a **collector**. You stop it by **freely placing towers** beside the conduit and breaking
the matter down before it escapes. Every unit that reaches the collector costs you
**integrity**; every unit you neutralize releases the **energy** that pays for more towers.

## The idea

Valence is not a "pop a layer" ladder where each form has exactly one counter. Matter is
**hit points, damage types, and stackable traits**:

- Every unit carries **electron shells** — its hit points. Any of three damage types
  (**energy**, **kinetic**, **nuclear**) strips them.
- **Bonded** matter wraps its atoms in an outer **bond pool**: extra health *any* tower
  chips through, shedding a spray of free atoms as it breaks. Kinetic chews bonds fastest
  — but it is not the only opener.
- **Heavy** matter is a **radioactive isotope**, immune to energy entirely. Only kinetic or
  nuclear cracks it, and as it is worn down it **decays**, shedding **alpha** (6-electron)
  and **beta** (2-electron) particles and transmuting into lighter isotopes.
- **Inert** matter is untargetable until **detected** — and detection comes from four
  separate sources, not one.

Traits **stack** late in the run (a **Shroud** is inert + heavy; a **Chelate** is inert +
bonded), forcing layered defenses. Seven general-purpose towers each deal a damage type and
each commit to **one of two upgrade branches** at tier III, so a board is a set of real
choices rather than a checklist.

## Install and run

Requires Node.js 20+. No API keys, no backend, no accounts — everything needed to play is
in this repository.

```sh
npm ci          # install dependencies (needs the committed package-lock.json)
npm run dev     # development server with hot reload
npm run build   # the static production build → dist/
npm run preview # serve the production build locally
```

`npm run build` writes a self-contained static site to `dist/`, with `index.html` at its
root. Serving that directory as-is runs the game, **at any base path** — every URL the
build requests is page-relative (Vite `base: './'`), so it works mounted under a sub-path
as happily as at an origin root.

The build only bundles files that are already committed. It does **not** invoke the
asset-generation tools (see *Assets*, below).

## Controls

| Input | Action |
| --- | --- |
| `1`–`7` / click a shop entry | Hold that tower for placement |
| Click a legal spot | Build it there (build mode stays active for another) |
| `Esc` / right-click | Cancel the held tower, then the selection, then open the pause menu |
| Click a built tower | Select it — shows its range ring and its inspector |
| `U` | Upgrade the selected tower (at tier III, pick a branch in the inspector) |
| `S` | Sell the selected tower |
| `T` | Cycle targeting: first → last → nearest → farthest → strongest → weakest |
| `I` | Toggle inert priority for the selected damage tower |
| `Space` | Start / send the round; once a round is live, pause **in place** |
| `F` | Cycle game speed (1× / 2× / 3×) |
| `M` | Mute |
| `Esc` (in play) | The pause menu — Resume / Restart / Quit to menu |
| Arrows or `W`/`S`, `Enter` | Menu navigation (every menu is also fully mouse-operable) |

There are two kinds of pause: the **in-place pause** freezes the simulation but leaves the
board fully interactive, so you can keep building on the still board. The **pause menu**
(`Esc`) freezes the game *and* covers it.

## The run

**CONTAINMENT** is the campaign. Pick a map, then hold 20 rounds with a starting **500
energy** and **100 integrity**:

| Map | Difficulty | Topology | Path style |
| --- | --- | --- | --- |
| **Nucleus Line** | Easy | One unbroken path | Smooth curves |
| **Fission Fork** | Medium | A trunk forking into two lanes that rejoin | Straight, right-angle |
| **Parallel Chambers** | Hard | Three fully independent tracks | Smooth curves |

**Difficulty is topology, not numbers.** Every map plays the same 20 rounds with the same
economy, integrity, matter roster, scaling and towers — a harder map is harder only because
its layout is harder to cover. A Macromass boss anchors rounds 10 and 20. Clear round 20
with integrity remaining to win; hit 0 integrity and containment fails.

Economy: neutralize bounties, a round-clear bonus of `20 + 5 × round`, `5%` interest at the
start of each between-round build phase (capped at `+50`), and `1` energy per whole second
left when you send a round early. Selling refunds `70%` — or the full spend if you sell in
the same build phase you placed it, before that round has started.

## Assets — produced, not placed

There is no pre-made art in this project. Every sprite, animation frame, particle system,
sound effect and the music bed under `assets/` was **produced during the build** with the
six asset-generation tools (`draw`, `draw-sheet`, `particle-2d`, `sfx-synth`, `sfx-sample`,
`music`), and the exact commands are committed as re-runnable scripts under `tools/gen/`.

Asset generation is a **one-time step whose outputs are committed**. `npm run build` merely
bundles those committed files — it never shells out to the tools, so the build works
anywhere, including where the tools are absent.

- `assets/board`, `assets/towers`, `assets/matter`, `assets/projectiles`, `assets/icons` —
  pixel-art sprites from `draw`, sampled nearest-neighbour so they stay crisp.
- `assets/matter/electrons`, `assets/matter/boss`, `assets/towers/*/fire_*` — animation
  cycles from `draw-sheet`, one PNG per frame.
- `assets/fx/*.json` — particle systems from `particle-2d`, **simulated live** at runtime
  through `@test-cabinet/particle-runtime`'s canvas binding, so every burst varies.
- `assets/audio/*.wav` — sound from `sfx-synth` / `sfx-sample`, and a 30-second seamless
  reactor music bed from `music` (its `.mid` score is kept alongside), played via Web Audio.

The HUD, build panel, menus, placement cues, range rings and each unit's integrity read are
drawn in code — there is no UI tool in the image — in the palette from
`specs/overview.md`.

## Verifying

```sh
npm run typecheck      # tsc, strict
npm run test:sim       # 69 headless checks of the damage-type / trait model
npm run test:assets    # every produced asset is loaded; every loaded path exists
npm run test:e2e       # 35 checks driving the real build in Chromium
npm run verify         # serve the build from a sub-path and load it, failing on any error
npm run proof          # regenerate the proof/ screenshots and clips
```

`tools/sim-test.mjs` drives the real simulation and asserts the specified behaviour:
energy does nothing to a heavy, kinetic chips bonds twice as hard, a Polymer sprays exactly
four free atoms, an isotope decays into an alpha and a beta, a Shroud's particles stay
inert, the boss is immune to slowing and fountains its whole chain, both branches of all
seven towers differ, and every map's every path carries traffic.

`tools/e2e.mjs` drives the production build in a real browser through every menu, free
placement, the tier-III branch choice, both kinds of pause, and **both endings** —
including playing out round 20 to a genuine victory.

`tools/verify.mjs` serves `dist/` from a non-root sub-path (`/runs/<id>/build/`), the way
the build is actually played back, and fails on any console error, uncaught exception, or
failed request — so a root-absolute asset URL could not slip through.

The build exposes `window.__valence` as a verification handle. It reads and drives the same
simulation the player does, which is what lets the scripts above stage a late round or a
boss instead of grinding 20 rounds to reach one. It adds no mechanic and changes no rule.

## Layout

```
src/sim/     the simulation — maps, matter, towers, waves, and the fixed-step game loop
src/render/  the canvas renderer — board, units, towers, HUD, menus, particle layer
src/audio/   Web Audio playback of the produced sounds
src/app.ts   the state machine, input, and the frame loop
tools/gen/   the committed asset-generation scripts (one-time; not part of the build)
assets/      the produced art, effects, and audio the game ships
specs/       the specification this was built to
proof/       proof-of-implementation captures
```

## Structural notes

- The simulation runs on a **fixed 1/60 s tick** decoupled from rendering, so matter
  movement, tower fire, decomposition and the economy do not depend on frame rate. The speed
  control scales ticks per real second; pause halts them.
- The stage is a fixed **1280×720** logical space, fitted and centred at any window size and
  letterboxed — the whole board, status bar and build panel are always on screen.
- `src/sim/` is render-free: it owns no canvas and reads no input, which is what lets
  `tools/sim-test.mjs` drive it headlessly.
- Two readings the spec leaves open, resolved explicitly: a **Noble**'s electron count
  scales with the round like the other fixed-structure types (`base + floor((r-1)/3)`,
  capped at 6) while its bounty stays the flat per-type `6` and it leaks its remaining
  electrons; and Catalyst excite / Moderator slow each take the **strongest single** value
  rather than stacking, matching the spec's explicit rule for Moderators.

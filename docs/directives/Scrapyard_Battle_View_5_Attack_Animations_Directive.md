# Scrapyard battle view 5: attack animations as data, baked for the Miyoo host (Size L)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | feature/scrapyard-picture-story |
| Depends on | Scrapyard_Battle_View_3_Host_Directive.md, Scrapyard_Battle_View_4_Screens_Directive.md |

**Status log**
- 2026-12-01 · claude-laptop · none → Draft — written after the owner asked for attack animations; not queued
<!-- queue:end -->

**Base:** a builder branches from `feature/scrapyard-picture-story`, the branch that holds `hosts/core`, `hosts/miyoo`, the screens and the sprite gate. These documents must be merged into it (or into the branch the controller names) before dispatch.

**Depends on:** directives `Scrapyard_Battle_View_3` (host) and `Scrapyard_Battle_View_4` (screens)
merged, and the unmerged branch `origin/directive/battle-effects` (commit `72e9f013`, the
`ts/src/engine/fx` effects and particles module with its tests) landed on the base first, or this
branch rebased onto it. Do not rewrite that module; its test file is `tests/test_fx_effects.ts` (run from `ts/`). If `ts/src/engine/fx/registry.ts` is not on the
base, STOP and write why. No other builder in `hosts/core`, `hosts/miyoo` or `ts/src/engine/paperDoll`.
**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-scrapyard-battle-view-design.md`
(sections 3, 7, 10, 11, 15), `ts/src/engine/paperDoll/chimeraAnimationEngine.ts`,
`ts/src/engine/paperDoll/chimeraTypes.ts`, `ts/src/engine/fx/types.ts`, `registry.ts`, `bake.ts`,
`evaluate.ts`, `ts/tests/test_fx_effects.ts`, `hosts/core/src/battle_view.rs`, `sprites.rs`,
`hosts/miyoo/screens/chimera_scrapyard.lua`, `hosts/miyoo/sprites/layout.json`.

## 1. Why this exists

The owner asked for attack animations. Today a hit is a stance swap and a punched-in frame. The
engine already has a pose-angle animation module (anticipation and snap per brand) and, on its own
branch, an effects and particles module. This directive adds the missing middle: each attack authored
as data, played in the shared TypeScript engine, and exported as small tables the Miyoo host can play
without new art for every frame. It changes no battle rule and no outcome.

## 2. Scope

1. `ts/src/engine/battleAnim/` <!-- new: ts/src/engine/battleAnim -->
   (`types.ts`, `evaluate.ts`, `export.ts`, `index.ts`, `data/attacks.yaml`)
2. `ts/tools/miyoo-battle-anim.ts` <!-- new: ts/tools/miyoo-battle-anim.ts -->
3. `hosts/miyoo/sprites/battle/anim/` <!-- new: hosts/miyoo/sprites/battle/anim -->
   (generated tables only; the rotation atlas pictures go under `hosts/miyoo/sprites/battle/`)
4. `hosts/core/src/battle_view.rs`, `hosts/core/src/render.rs`, `hosts/core/src/battle_screen_tests.rs`
5. `hosts/miyoo/screens/chimera_scrapyard.lua`, `games/chimera_scrapyard/ui.yaml` (key `battle_view.anim`),
   `tests/test_miyoo_scrapyard_screen.py`
6. `ts/tests/test_battle_attack_animations.ts` <!-- new: ts/tests/test_battle_attack_animations.ts -->
   (run from `ts/` as `tests/test_battle_attack_animations.ts`) and `ts/tests/golden/battle_anim/` <!-- new: ts/tests/golden/battle_anim -->

## 3. The work

### 3.1 Attack animations as data

One entry per move id in `data/attacks.yaml`, checked by a zod schema when loaded (the way
`fx/types.ts` does). An entry has phases, each a list of keyframes of the six paper doll part
transforms (`head`, `chest`, `arm_l`, `arm_r`, `leg_l`, `leg_r`: `dx`, `dy`, `rot` in design units and
degrees) with a time in milliseconds and an easing name:

- `anticipation` (wind-up), `strike`, `recover`, for the attacker;
- `hit_react`, `knock_down` and `ko_fall` for the defender (`knock_down` for a destroyed part,
  `ko_fall` for the last blow);
- `hit_flash` (which parts, how many frames, palette index) and `screen_shake` (amplitude in pixels,
  frames, decay), both off when `reduced` is set;
- `fx`: effect ids from the fx registry (for example `move/piston_slam`, `event/hit`) with their
  start event (`start` or `impact`), tier `q0` on the device.

Reuse, do not rewrite. Keyframe values come from `calculatePose` in `chimeraAnimationEngine.ts` where
its `attack` type fits (brand anticipation and snap exponent); a `from_pose:` key says so, and only a
move that needs a different shape has hand-written keyframes. Particles and bursts are fx module
effects evaluated with `evaluate`, never a second particle system. Every attack has all three
attacker phases, and its defender phases default to a shared table when omitted.

### 3.2 Event vocabulary

An animation emits named events at fixed times, so a later when/then layer can hook them without
this directive building one: `attack_started`, `strike_contact`, `hit_landed`, `hit_glanced`,
`miss`, `part_destroyed`, `core_exposed`, `ko`, `anim_skipped`, `anim_done`. The names are a closed
list in `types.ts` and match the studio's planned when/then events. No rule reads them; they are
output of the presentation only.

### 3.3 Architecture: art per part, never per attack

Decision (controller, 2026-12-01): there are NO frames per attack per part. An attack is data (3.1). Art
is baked per part: today 13 layers (12 parts and a shadow) in 3 poses, 39 files under
`hosts/miyoo/sprites/`, plus the battle sizes and stances of directive 1. The host draws a figure by
compositing those layers; an attack only animates transforms of the same layers: offset, a scale step,
and a discrete rotation. A new attack or a new part therefore costs data or one part's bake, never a
product of the two.

Rotation, three options. Specify and test (a); keep (b) and (c) as fallbacks behind the `rotation`
profile key in `ui.yaml`:

| Option | What | Cost | Default |
|---|---|---|---|
| (a) rotation atlas | each part picture baked once at N angles (default N = 16, so 22.5 degree steps; lower N if the packaged size limit in design 10.1 is hit) | parts x poses x N pictures, linear, independent of the number of attacks | **yes** |
| (b) hardware blit and rotate | `/dev/mi_gfx`, documented in `hosts/miyoo/PERFORMANCE.md` and not used | no picture cost; needs a dynamically linked host and is unverified | fallback, not built here |
| (c) runtime CPU transform | rotate in the host each frame | measured against the 20 ms draw budget of design 10.2 and rejected if it breaks it | fallback; measure on the PC only |

A keyframe's `rot` is snapped to the nearest atlas angle at export. The atlas is produced by the shared
bake tool (`docs/superpowers/specs/2026-12-01-studio-bake-tool-design.md`); this directive uses its
interface and does not build a second pipeline. If the bake tool is not on the base, write the atlas
step as a function with that interface in `ts/tools/miyoo-battle-sprites.ts` and say so in the report.

`export.ts` bakes each attack at a fixed 15 frames per second into a table (JSON, no images): per
frame, an integer pixel offset, scale step and atlas angle index for each of the six parts, a stance
picture name (one already in `used.json`), the screen shake offset, a flash mask and the fx draw list
from `fx/bake.ts` reduced to filled shapes. Shapes only: no AI-generated, imported or traced picture.
Atlas pictures and any burst frame are drawn by code under `hosts/miyoo/sprites/battle/`, go through the
existing contact sheet approval, and are not packaged until the controller records their digest in
`approved.json`. Do not edit `approved.json`. The tables are listed in `used.json`.

### 3.3a Effects and particles as baked overlay layers

Yes: attack effects and particles are pre-baked overlay layers composited above a part or the figure.
Order of z slots: figure, `fx_back` (behind the part), the part, `fx_front`. Rules:

1. **Bake per effect type, never per part x attack.** Types: slash, spark, burst, smoke, shock ring, hit
   flash. Count = effect types x frames (x seeds, below). Each layer is anchored at a per-part anchor
   (hit point, hand, weapon tip) listed in the manifest; the attack data (3.1) names effect, anchor,
   slot and start event only.
2. **Particles are pre-simulated headless.** The fx module's seeded, deterministic simulation (same
   seed, same frames) renders each effect to a short frame strip; 3 to 4 seeds per effect avoid visible
   repetition and the attack picks one by its own seed. The web and PC profile simulates live from the
   same module and seed, so every host shows the same frames.
3. **Device cost is bounded.** Effect frames are at most 128x128. Where transparency is binary the host
   uses colour-key row copies, not alpha blending; true alpha is kept for the few frames that need soft
   edges. The cost is measured against the 20 ms blend budget (design 10.2) in the same test harness as
   the other layers; a figure over the limit is reported, not hidden.
4. **Recolour by palette table:** one baked colour set per effect plus tint tables per element (fire, ice,
   electric and so on), not baked variants.
5. **Mirroring** is a row-reverse at draw. Directional effects use a few baked angles (the rotation
   options of 3.3), or the hardware rotate option if that is ever chosen.
6. **Hit flash on the struck part** is a baked silhouette overlay of that part's own alpha (white, tinted
   by palette table): 12 parts x 3 poses small layers, colour-key row copies. Fallback if the size limit
   bites: swap the part's palette at draw time.
7. The bake tool's `fx` profile (design doc `2026-12-01-studio-bake-tool-design.md`) does simulate,
   render, atlas and a manifest (anchor offsets, frame counts, timings), keyed by its content-hash
   cache. This depends on the fx module landing first (see **Depends on**).

### 3.4 Timing budget and input

Defaults, all constants in `ui.yaml` `battle_view.anim` so they can be tuned without code:

| Constant | Default | Meaning |
|---|---|---|
| `max_total_ms` | 700 | no attack animation is longer |
| `input_block_ms` | 150 | the longest time the animation may ignore a button; after it, any button skips to the end state |
| `frame_ms` | 66 | the step of a baked frame |
| `draw_us_avg` / `draw_us_max` | 20000 / 40000 | the wide shot limits of design 10.2; an animation frame may not exceed them |

An animation is presentation only: the host owns the clock, rules never see time, and a skipped,
shortened or reduced animation leaves the game state and its replay byte for byte the same. In
headless and test runs the host steps frames by index, never by wall clock. The host draws a frame
with row copies and the sprites it already has, offset by the table; no per-frame blending beyond
what directive 3 allows, and a fx shape is an opaque filled shape or a masked row copy.

### 3.5 Host and screen

The host view gains `anim = {attack, frame}`; it applies the six offsets, the stance picture, the
shake and the flash, and clips as today. The screen sends `anim` for the attack it is telling, using
the events it already reads (directive 4), and sends none when `reduced` is set in the profile. Skip
is any button after `input_block_ms`. No rule is added to the screen.

## 4. What NOT to do

Do not edit `hosts/miyoo/sprites/approved.json`, `logic.lua`, `data.yaml`, `engine/` Lua, or the web
paper doll. No AI-generated, imported or traced picture, anywhere. Do not rewrite or fork the fx
module or `chimeraAnimationEngine.ts`; extend through their public exports. Do not build the when/then
DSL. No timer that drives rules. No device build and no device claim before the controller's visual
check of the contact sheets and goldens. No franchise, film or game name anywhere. No new dependency.

## 5. Verification

```
cd ts && npx vitest run tests/test_battle_attack_animations.ts tests/test_fx_effects.ts
cd ts && npx tsc --noEmit
uv run pytest -q tests/test_miyoo_scrapyard_screen.py tests/test_chimera_scrapyard.py
cargo test --locked --manifest-path hosts/core/Cargo.toml
cargo test --locked --manifest-path hosts/pc/Cargo.toml
powershell -File hosts/miyoo/scripts/build.ps1 -Test
git status --porcelain -- hosts/miyoo/sprites/approved.json engine games/chimera_scrapyard/logic.lua
```

Expected: 0 failed, nothing skipped; the last prints nothing. Missing `ts/node_modules`, Docker or a
cached crate: STOP and report; no install or download.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or
  machine paths.
- Do not weaken a test. Claim no device. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Every move has a complete animation entry <!-- test: ts/tests/test_battle_attack_animations.ts::every move has anticipation, strike and recover -->
- [ ] Same attack, same frames <!-- test: ts/tests/test_battle_attack_animations.ts::is deterministic for the same attack seed and options -->
- [ ] Golden frames match <!-- test: ts/tests/test_battle_attack_animations.ts::matches the golden frame checks -->
- [ ] Budgets hold <!-- test: ts/tests/test_battle_attack_animations.ts::stays inside the total, input block and per frame budgets -->
- [ ] Reduced option removes flash and shake <!-- test: ts/tests/test_battle_attack_animations.ts::reduced removes flashes and shake -->
- [ ] Events use the closed vocabulary <!-- test: ts/tests/test_battle_attack_animations.ts::emits only vocabulary events in order -->
- [ ] Skipping leaves game state unchanged <!-- test: tests/test_miyoo_scrapyard_screen.py::test_skipping_an_attack_animation_changes_no_game_state -->
- [ ] Exported tables use only packaged stances and no unapproved picture <!-- test: ts/tests/test_battle_attack_animations.ts::exported tables cost nothing per attack in pictures -->
- [ ] Effect layers are counted per effect type and seed, not per part or attack <!-- test: ts/tests/test_battle_attack_animations.ts::effect overlay count does not grow with parts or attacks -->
- [ ] Atlas size is parts x poses x N and independent of the attack count <!-- test: ts/tests/test_battle_attack_animations.ts::atlas picture count does not grow with attacks -->
- [ ] Host golden frames for strike, hit react and KO fall updated, viewed and listed

## Report

Test tails; the budget figures (frames, total ms, PC `draw_us`) beside each limit, labelled as PC
numbers; the golden frame names; which attacks look weak by your own eye; anything you moved from the
defaults. Controller afterwards: contact sheet and golden visual check, review, merge, package and
device measurement.

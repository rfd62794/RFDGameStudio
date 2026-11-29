# Battle effects and particles for skills and attacks

## Why this exists

Owner, 2026-11-28: "Can we work on Animations and Particle Effects for the Skills and Attacks?"

Companion to `Animation_Skeleton_Framework_Directive.md` (movement) and
`Chimera_Scrapyard_Battle_Moves_Directive.md` (moves and events), both in this folder on branch
`docs/directive-anim-and-battle`. This one draws what happens around the bodies. It must build and
test on its own, without either branch.

**Read first:** `AGENTS.md`, `ts/src/engine/artGen/`, the two directives above.

## Design

- An **effect is a data file** (YAML, schema checked). Code implements layer types only.
- Everything is a pure function of `(effect, anchors, time, seed, tier)` returning a **draw list**:
  circle, line, polygon, arc, rect, full-screen flash, screen offset, each with colour and alpha.
  Hosts draw the list and hold no effect logic.
- Particle motion is **closed form** (start, velocity, gravity, exponential drag), with no
  simulation state, so effects can be scrubbed, replayed and precomputed.
- **Anchors:** `source_part, target_part, source_core, target_core, ground, screen`. Layers start
  at a named clip event (`start`, `impact`) plus an offset.

Layer types: particle emitter (dot, square, spark, triangle, plus, smoke), ring, slash arc, beam,
speed lines, reticle, shield, chain, flash, screen shake, tint.

```yaml
effect: move/piston_slam
duration: 0.7
layers:
  - {type: ring, at: target_part, start: impact, life: 0.25, radius: [4, 46], width: [6, 1], colour: spark}
  - {type: emitter, at: target_part, start: impact, count: {q0: 6, q1: 16, q2: 40}, shape: spark,
     speed: [60, 190], angle: [200, 340], gravity: 320, life: [0.2, 0.45], colour: [flash, spark, ember]}
  - {type: shake, start: impact, life: 0.2, pixels: 4}
```

## Required effects

Moves: headbutt, target_lock, brace, rake, piston_slam, pinch, hold, kick, stomp, dash, ram, one
chest defence and one chest repair. Skills: patch, overclock. Events: hit, glancing, miss,
part_damage, core_damage, part_destroyed (debris and smoke), core_exposed (pulse),
status_applied, faint, victory.

## Cost tiers (live primitives per frame; tests enforce)

| Tier | Primitives |
|---|---|
| q0 | 12 |
| q1 | 40 |
| q2 | 120 |
| q3 | 300 |

Reference measurement from a 640x480 handheld with no GPU (2026-11-28, before any effects):
drawing a frame averaged 11 ms (worst 18 ms) and presenting it 15 ms. It targets tier q1 at 30
frames per second, so effects have about 6 ms. Each frame also reports the bounding rectangle it
changed, so a host can redraw only that.

## Safety

No more than three full-screen flashes in any second. A `reduced` option removes flashes and
shake and halves particle counts.

## Scope

All new files in `ts/src/engine/fx/`: types and schema, evaluator, effect data, a web canvas
renderer for the draw list, `bake(effect, fps, tier)` producing compact per-frame draw lists for
native hosts, a preview command writing a self-contained HTML page (pick effect and tier, play,
slow down, reduced option; usable at 400 px wide) with simple stand-in bodies as anchors, filmstrip
images for visual review, and a short `README.md`.

## What NOT to do

No change to games, hosts, Lua, `paperDoll` or other engine folders. No new runtime dependency.
No imported images, sprite sheets or effect art. No push to main, no merge, no deploy.

## Verification

```
cd ts && npx vitest run <the new test files>
cd ts && npx tsc --noEmit
```

Tests: deterministic; every required effect exists and ends; tier caps hold at every frame; flash
limit and reduced option hold; baked frames match the evaluator; changed rectangle contains every
primitive.

## Report

Pull request body: test tails, how to open the preview, primitive counts per effect and tier, what
looks weak, open questions.

# fx — battle effects and particles

Pure TypeScript draw-list effects for skills, attacks and battle events. Hosts draw the list and
hold no effect logic. Directive: `docs/directives/Battle_Effects_And_Particles_Directive.md`
(branch `docs/directive-anim-and-battle`).

## Use

```ts
import { getEffect, evaluate, drawPrims, standInContext } from './index';

const frame = evaluate(getEffect('move/piston_slam'), ctx, t, seed, 'q1', { reduced: false });
drawPrims(canvas2d, frame.prims, ctx.view);   // frame.bounds = rectangle to redraw
```

`ctx` gives the six anchors (`source_part, target_part, source_core, target_core, ground, screen`),
the view size, `facing` (+1 source on the left, -1 mirrored) and optional clip event times
(`events.impact`; otherwise the effect's own `impact`).

`evaluate(effect, ctx, t, seed, tier, opts)` is a pure function: no state, so scrub, replay or
precompute freely. Particle motion is closed form (start, velocity, gravity, exponential drag).

## Add an effect

Add an entry to `data/moves.yaml`, `data/skills.yaml` or `data/events.yaml` (checked by the zod
schema in `types.ts` when loaded). Layer types: `emitter, ring, slash, beam, speedlines, reticle,
shield, chain, flash, shake, tint`. `start: impact` plus `offset` places a layer on a clip event.
`count` maps give per-tier numbers (`q0, q1` required; a missing higher tier reuses the lower).
`tier_min` hides a layer below a tier. Every layer must end within `duration`. The tests then
check tier caps, the flash limit and the reduced option. New layer types need code in `evaluate.ts`.

## Tiers, safety

Primitive caps per frame: q0 12, q1 40, q2 120, q3 300 (`evaluate` also hard-clips and reports
`dropped`; the tests require data that never needs clipping). At most 3 flashes per second per
effect (`FlashGovernor` guards overlapping effects on the host). `reduced` removes flashes and
shake, halves tint and rounds particle counts up to half.

## Native hosts

`bake(effect, ctx, fps, tier, seed, opts)` returns integer frame tables (see `bake.ts` for opcodes)
with a `changed` rectangle per frame (this frame joined with the previous one). `unbakeFrame`
decodes a frame.

## Preview

From `ts/`: `npx vite-node src/engine/fx/preview.ts [outDir]` writes `preview/index.html`
(self-contained; open it in a browser) and `preview/filmstrips/*.svg` (tier q1). The page picks
effect and tier, plays, slows down, scrubs, toggles reduced and mirror, and works at 400 px wide.

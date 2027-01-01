<!-- Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services) -->
<!-- new: Shoal 3D step S3D-1 -->
# Shoal sim export (headless bundle and golden vectors)

Step S3D-1 of the Shoal 3D plan. Shoal 3D is a new, separate arcade demo; the 2D Shoal is unchanged. This step
makes the TypeScript sim importable with no React and no DOM, and pins its behaviour so later steps (re-entrant
state, a 3D view, a z axis) can prove they changed nothing by accident.

## Contract (SIM_API = 1)

```ts
import { createShoalSimulation, SIM_API } from './src/games/shoal/simulation';   // source
// or: import { createShoalSimulation, SIM_API } from './shoal-sim.js';            // built bundle

const sim = createShoalSimulation();
let rs = sim.initGame(seed, { initialFish: 60, initialSharks: 8, initialAlgaeHubs: 6 }); // RenderState
rs = sim.tickGame(0.05, null);            // dt in seconds (clamped to 0.1); input: { tool, x, y, clicked } or null
const internal = sim.getState();          // internal state (tests only)
```

Always pass a seed. `initGame()` with no seed falls back to `Math.random`, which is the one non-seeded call in the sim.
`SIM_API` changes only when this contract changes.

## Build

```
cd ts
npm run build:shoal-sim      # -> ts/dist-shoal-sim/shoal-sim.js (git-ignored, one ES module)
```

Config: `ts/vite.shoal-sim.config.ts` (Vite library mode, ESM, esbuild minify, Yuka and the shared math bundled in).
It carries a small plugin that points the sim's one `engine/shared` barrel import at `engine/shared/math.ts`. The barrel
also re-exports the sfx engine (AudioContext, `window` listeners), persistence and more; bundled whole it added browser-only
code to the headless build. Source files are untouched.

## Golden vectors

`ts/tests/golden/shoal_golden.json`: 3 seeds (1, 941965238, 20261212) x 5 reefs (balanced, sparse, frenzy, lush, and
"tools", which scripts Spawn Fish, Spawn Shark, Spawn Algae and Cull) x checkpoints at ticks 0, 60, 600 and 2000, DT 0.05.
Each checkpoint holds the counts, the tick, an FNV-1a hash of every creature, nodule and chunk position (rounded to 3
decimals, with ids and colours) and five sample fish and sharks. The recipe lives in `ts/tests/_shared/shoalGolden.ts`
and is shared by the generator and the tests.

Regenerate only when the sim's behaviour changes on purpose:

```
cd ts
npm run gen:shoal-golden                      # writes the fixture
npx vite-node tools/gen-shoal-golden.ts -- --check   # exits 1 when stale
```

## Tests

- `test_shoal_golden.ts`: source sim and built bundle both replay the fixture; failures name the first differing checkpoint; run-order and repeat-run determinism.
- `test_shoal_bundle_pure.ts`: no DOM or storage identifiers in the bundle, loads where `window` and `document` do not exist, size budget.
- `test_shoal_state_isolation.ts`: two interleaved sims versus each alone. **Known failing today** (written with `it.fails`, so it passes now and turns red when fixed): the sim keeps module-level state (`nextIdCounter`, `currentPrng`, `wanderTargets`, `_fsmDisabled`, a fixed `CONFIG`). Step S3D-2 makes the sim re-entrant and flips it to a normal test.

## Measurements (first build)

- Bundle: 47,024 bytes (45.9 KiB), 12,522 bytes gzip. Budget: 64 KiB and 20 KiB.
- Without the barrel plugin: 53,248 bytes, with the sfx AudioContext code and `window` listeners inside.

## How ElderIchor vendors it (S3D-3)

Copy `shoal-sim.js` into the game's `vendor/` folder with a checksum and a provenance row (Studio commit, SIM_API), then replay the same golden file against the vendored copy.

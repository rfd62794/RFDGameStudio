<!-- Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services) -->
# @rfd/shoal-core

Renderer-free, seeded, deterministic TypeScript core for Shoal Evolve. Version 0.1.0.

The public entry is `src/index.ts` (built to `dist/index.js`). Gameplay is unchanged from the kit that lived at `ts/src/engine/kit/shoalCore`. That old path re-exports this package so existing studio imports keep working.

## Build

```
npm install
npm run build
```

`npm run build` emits plain ES modules under `dist/` (one `.js` and one `.d.ts` per source file). ElderIchor can vendor that folder through the shared-kit sync layer (ADR-034 locked generated copy): pin a studio commit, copy `packages/shoal-core/dist`, and check the files.

The studio also still builds the single-file bundle with `cd ts && npm run build:shoal-core` (`ts/dist-shoal-core/shoal-core.js`).

## Test

```
npm test
```

Golden vectors in `tests/golden/shoal_core_golden.json` are the same fixture the kit used. Defaults never change: every golden run uses `createGame` with no extra options.

## Use

```
import { createGame, snapshot, STEP } from '@rfd/shoal-core'

const game = createGame({ seed: 1 })
game.step({}, STEP)
const view = snapshot(game)
```

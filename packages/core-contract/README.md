<!-- Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services) -->
# @rfd/core-contract

Shared contract for renderer-free, seeded, deterministic game cores. Version 0.1.0.

A family implements four calls:

1. `create(seed, config) -> state`
2. `step(state, inputs, dt) -> { state, events, intents }`
3. `snapshot(state)` and `restore(snapshot)`
4. `checkDeterminism(core, seed, inputs, dt, config?)` runs the same seed and inputs twice and compares snapshots

`events` are things that already happened in the core (eat, bite, dash). `intents` are requests a host may honour (none yet in Shoal Core). Defaults stay with each family: Shoal Core still plays the golden vectors when `createGame` is called with no extra options.

## Build and test

```
npm install
npm run build
npm test
```

`npm run build` emits `dist/index.js` and `dist/index.d.ts`.

## Shoal Core

`@rfd/shoal-core` exports `shoalCoreContract`, which implements this contract. `create` takes a seed and optional `GameOptions` (tier and the opt-in tunings). `snapshot` records the seed, config, and the input log so `restore` can rebuild the same run. The renderer snapshot from `snapshot(game)` is unchanged.

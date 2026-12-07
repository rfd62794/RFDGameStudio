# rfdgamestudio-ts

The TypeScript side of RFDGameStudio: the web arcade and every game that runs
in it. Vite + React + Tailwind v4, tested with Vitest. A private workspace
package — nothing here is published to npm.

Two kinds of game live here:

- **TS-native games** in `src/games/` — React apps whose logic is pure
  TypeScript. This is the default for a new game (ADR-010, ADR-013).
- **Lua games** — the four-file contract (`data.yaml`, `ui.yaml`,
  `systems.yaml`, `logic.lua` in the repo's `games/` and `engine/` folders),
  loaded into a fengari Lua VM in the browser by `src/engine/`.

## Layout

| Path | Holds |
|---|---|
| `src/arcade/` | The arcade shell: `GameSelector`, `GameLoader`, `?game=` routing |
| `src/games/` | TS-native games; `registry.ts` collects each `<id>/config.ts` |
| `src/engine/` | The Lua contract runtime (`loader`, `executor`, `runtime`) and shared modules (`shared/`, `artGen/`, `paperDoll/`, `creatureArt/`, `tuning/`, …) |
| `src/ui/`, `src/components/` | The shared UI library (ADR-008) |
| `src/standalone/` | Per-game standalone build roots |
| `tests/` | The Vitest suite |
| `tools/` | Build, playtest and tuning scripts run via `vite-node` |

## The Lua contract in the browser

`src/engine/runtime.ts` exposes the same three functions the Python runtime
does (`studio/`). In `src/engine/loader.ts`, each game's YAML is a static
`?raw` import registered by hand in `GAME_ASSETS`; Lua files under `games/`
and `engine/` are bundled at build time by `import.meta.glob` — no runtime
fetch. For the Lua runtime to load a game, add its YAML imports and
`GAME_ASSETS` entry; its Lua is picked up by the glob.

```ts
import { loadGame, call, getSchema } from './src/engine/runtime';

const session = loadGame('horse_racing', 42);   // gameId, seed
const result  = call(session, 'clamp', 5, 0, 10);
const schema  = getSchema(session, 'horse');
```

fengari implements Lua 5.3, so portable game Lua targets the subset 5.3 and
5.4 share.

## Adding a TS-native game

Drop a folder in `src/games/` with a `config.ts` default-exporting a
`GameConfig`; `registry.ts` picks it up by glob — no registration step.

```ts
// src/games/shoal/config.ts
const config: GameConfig = {
  gameId: 'shoal',
  order: 30,
  moreGames: true,
  label: 'Shoal',
  description: 'A continuous steering-based reef ecosystem — …',
  color: '#3b82f6',
  status: 'stable',
  component: React.lazy(() => import('./App')),
};
export default config;
```

## Commands

```bash
npm install
npm run dev          # the arcade, locally (?game=<id> selects a game)
npm test             # vitest run
npm run build        # tsc + vite build (the arcade)
npm run build:shoal  # one game's standalone bundle -> dist-shoal/
```

Each `build:<game>` script has a matching `vite.<game>.config.ts` produced by
`vite.standalone.factory.ts` + `tools/generate-standalone-entry.ts`.

## Dependencies

React 18, Vite 6, TypeScript 5.7, Tailwind v4 (`@tailwindcss/vite`),
fengari-web for Lua, js-yaml for the contract files, Vitest 2 for
tests. Firebase, express and `@google/genai` serve individual games and the
shared `firestoreBackend` module, not the core arcade.

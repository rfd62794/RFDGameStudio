# rfdgamestudio-ts

The TypeScript side of RFDGameStudio: the web arcade and every game that runs
in it. Vite + React + Tailwind v4, tested with Vitest. A private workspace
package — nothing here is published to npm.

The in-repo games use two implementation styles:

- **TS-native games** — React apps in `src/games/` whose logic is pure
  TypeScript. This is the default for a new game (ADR-010, ADR-013).
- **Lua-backed hybrid games** — React apps in `src/games/` whose rules and
  data come through the four-file contract (`data.yaml`, `ui.yaml`,
  `systems.yaml`, `logic.lua` in the repo's `games/<id>/` folders), loaded
  with shared engine Lua from `engine/` into a fengari Lua VM in the browser
  by `src/engine/`.

## Layout

| Path | Holds |
|---|---|
| `src/arcade/` | The arcade shell: `GameSelector`, `GameLoader`, `?game=` routing |
| `src/games/` | Game config and renderer folders; `registry.ts` collects matching `<id>/config.ts` files by glob |
| `src/engine/` | The Lua contract runtime (`loader`, `executor`, `runtime`) and shared modules (`shared/`, `artGen/`, `paperDoll/`, `creatureArt/`, `tuning/`, …) |
| `src/ui/`, `src/components/` | The shared UI library (ADR-008) |
| `src/standalone/` | Per-game standalone build roots |
| `tests/` | The Vitest suite |
| `tools/` | TypeScript scripts for builds, playtests, tuning and generation |

## The Lua contract in the browser

`src/engine/runtime.ts` exposes the same three functions the Python runtime
does (`studio/`). In `src/engine/loader.ts`, each Lua game's three YAML files
are statically imported and registered in `GAME_ASSETS`; the Lua files under
`games/` and `engine/` are bundled at build time by `import.meta.glob`. Nothing
is fetched at runtime.

```ts
import { loadGame, call, getSchema } from './src/engine/runtime';

const session = loadGame('horse_racing', 42);   // gameId, seed
const [canUnlock, reason] = call(session, 'can_unlock_slot', 3, 12, 10, 500);
const schema = getSchema(session, 'horse');
```

fengari implements Lua 5.3, so portable game Lua targets the subset 5.3 and
5.4 share.

## Adding a game

For a TS-native game, drop a folder in `src/games/` with a `config.ts`
default-exporting a `GameConfig`; `registry.ts` picks it up by glob — no
registration step.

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

A Lua-backed hybrid still keeps its arcade config and renderer in `src/games/`.
Put the four contract files in the repo-level `games/<id>/` folder, then add
its YAML files to the static imports and `GAME_ASSETS` in
`src/engine/loader.ts`; the Lua files themselves are covered by the loader's
Lua glob.

## Commands

```bash
npm install
npm run dev          # the arcade, locally (?game=<id> selects a game)
npm test             # vitest run
npm run build        # tsc + vite build (the arcade)
npm run build:shoal  # one game's standalone bundle -> dist-shoal/
```

The per-game standalone Vite configs are built on
`vite.standalone.factory.ts`; `tools/generate-standalone-entry.ts` can write a
Lua game's `src/standalone/<game>/` entry and HTML shell.

## Dependencies

React 18, Vite 6, TypeScript 5.7, Tailwind v4 (`@tailwindcss/vite`),
fengari-web for Lua, js-yaml for the contract files, Vitest 2 for
tests. Firebase, express and `@google/genai` serve individual games and the
shared `firestoreBackend` module, not the core arcade.

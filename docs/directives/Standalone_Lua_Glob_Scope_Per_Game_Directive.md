# Directive: scope the eager games/**/*.lua glob to the built game in standalone bundles (Size M)

**Assignee:** devin. **Size:** M. **Status:** Draft.

## 1. Why this exists

Verified defect on origin/main `b5155250` (2026-12-12):

- `ts/src/engine/loader.ts:76-79` evaluates an eager `import.meta.glob` over the pattern `'../../../games/**/*.lua'` (`query: '?raw'`, `import: 'default'`, `eager: true`). `eager: true` inlines EVERY `games/**/*.lua` file as string constants into any bundle whose module graph reaches `loader.ts`.
- The reach is real, not theoretical: `ts/src/hooks/useLuaCall.ts:2` imports `call` from `../engine/runtime`, and `ts/src/engine/runtime.ts:2` imports `loadGameFiles` from `./loader`. Game `App.tsx` files pull `useLuaCall` (e.g. `ts/src/games/chimera_wilds/App.tsx:4`). Measured on the four games whose standalone graphs reach the loader — slimeworld, chimera_wilds, scrapcrawl, slime_coin — each `dist-<game>` index bundle ships ALL games' Lua as dead strings (~1.5 MB for chimera_wilds alone). shoal and mutant_battle_ball graphs never reach the loader, which is why they pass today.
- The proof is already in the tree: `ts/tests/test_per_game_builds.ts` fails on today's main — its `*_build_excludes_other_games_code` tests assert each built `dist-<game>/assets/index-*.js` does NOT contain other games' Lua identifiers (`resolve_brew` = brewfield, `compute_fish_forces` = shoal, `create_seed_slime` = slimeworld, `spawn_fruit` = slither_rogue). 4 failures observed 2026-12-12. The tests skip per game only when `dist-<game>` is absent (fresh clone / CI), so they are dormant until someone builds.
- Same leak class, smaller: `ts/src/engine/loader.ts:7-53` statically `?raw`-imports all 12 games' `data.yaml`/`ui.yaml`/`systems.yaml` (36 imports feeding `GAME_ASSETS` at `loader.ts:55-68`). Optional stage 2 below.
- Adjacent, explicitly out of scope: `ts/src/games/registry.ts:11` eager-globs every game's `config.ts` module into every bundle that imports the registry — small TS metadata, no Lua; not this directive's problem.

The unified arcade build must keep the full glob: `ts/src/arcade/GameSelector.tsx:94` calls `loadGameFiles` for whichever game the player picks, and `ts/src/arcade/GameLoader.tsx:55` calls `loadGame`. Every per-game standalone build funnels through `makeStandaloneConfig` in `ts/vite.standalone.factory.ts:52` (18 `ts/vite.<id>.config.ts` files, plus `ts/vite.demo.config.ts` as the `build:demo` fallback via `ts/tools/buildDemo/plan.ts`); the arcade `ts/vite.config.ts` does not use it. Scoping inside `makeStandaloneConfig` therefore touches ONLY standalone bundles.

## 2. Scope

In:

- `ts/vite.standalone.factory.ts` — add one plugin factory and register it in `makeStandaloneConfig`'s `plugins` array (line 56, after `copyGameAssetsPlugin`).

Out:

- `ts/src/engine/loader.ts` — unchanged on disk; the rewrite happens on the module source at bundle time.
- `ts/vite.config.ts`, `ts/tests/test_per_game_builds.ts`, `ts/src/games/registry.ts`, `ts/src/engine/runtime.ts` — unchanged.
- The `../../../engine/**/*.lua` glob at `loader.ts:81-84` — engine Lua is shared by design.
- Stage 2, optional inside this directive: the 36 static YAML `?raw` imports at `loader.ts:7-53`. Only attempt if it can be done entirely inside the same `transform` hook without changing what `loadGameFiles` returns for the built game — the other games' `GAME_ASSETS` entries would have to go too, or `yaml.load` reads a missing import and the module breaks. If that is not clean, do NOT do it; name it in the report as follow-up work.

## 3. The work

Add a `scope-game-lua` plugin factory in `ts/vite.standalone.factory.ts` and append it to the `plugins` array in `makeStandaloneConfig`:

```ts
function scopeGameLuaPlugin(gameId: string): Plugin {
  return {
    name: 'scope-game-lua',
    enforce: 'pre',
    transform(code, id) {
      if (!gameId) return null;
      const norm = id.replace(/\\/g, '/');
      if (!norm.endsWith('src/engine/loader.ts')) return null;
      const from = "'../../../games/**/*.lua'";
      const to = `'../../../games/${gameId}/**/*.lua'`;
      if (!code.includes(from)) return null;
      return code.replace(from, to);
    },
  };
}
```

Why this shape:

- `enforce: 'pre'` puts this `transform` ahead of Vite's core `vite:import-glob` analysis, so the rewritten literal is the pattern that gets globbed. `import.meta.glob` requires a statically analyzable string literal — the rewrite keeps it one.
- The `from` literal occurs exactly once in `loader.ts` (verified: the only `games/**/*.lua` glob in `ts/src`; the engine glob is the different string `'../../../engine/**/*.lua'`). `String.replace` hits the first occurrence; the `includes` guard keeps the hook a no-op if the source ever changes shape.
- Only `makeStandaloneConfig` gets the plugin, so only the per-game configs are affected; `ts/vite.config.ts` (arcade) and `vitest` (`npm test`, which uses the `test` block in `vite.config.ts`) never load it.
- The `!gameId` guard matters: `ts/vite.demo.config.ts` calls `makeStandaloneConfig` with `process.env.DEMO_ID ?? ''` — an empty id must leave the code untouched.
- Normalize `\` to `/` on `id` before `endsWith`: on Windows the id can arrive with either separator.
- Each standalone config already passes its own `gameId`, so `dist-<game>` embeds only `games/<gameId>/**`. The glob keys keep the `../../../games/<id>/...` prefix that `getGameLua` looks up (`loader.ts:100-108`), so `loadGameFiles` behaves identically for the built game.
- Standalone ids with no `games/<id>` directory (gladiator_arena, grainworks, house_of_kings_collab, planetofgreed, succession, voiddrift_redux) get an empty glob — no regression: the only non-arcade `loadGame`/`loadGameFiles` callers are `ts/src/games/chimera_wilds/tuning.ts:51` and `ts/src/games/scrapcrawl/utils/simulateRun.ts:16`, each passing its OWN gameId, and `GAME_ASSETS` has no entry for those ids anyway — `loadGameFiles` already throws `Unknown game` for them today. Verify while implementing (grep the standalone graphs for `engine/runtime` reachability if in doubt) and note it in the report.

## 4. What NOT to do

- Do NOT weaken, skip, mark, or allowlist `ts/tests/test_per_game_builds.ts` — it is the proof, not the thing to fix.
- Do NOT change `loader.ts` on disk, its runtime behaviour, or the arcade build: `ts/vite.config.ts` keeps the full `games/**/*.lua` glob because `GameSelector` legitimately loads any game.
- Do NOT touch the `../../../engine/**/*.lua` glob, `copyGameAssetsPlugin`, the `define` block, `optimizeDeps`, or `server.fs`.
- No new dependencies, no `--no-verify`, no changes outside `ts/vite.standalone.factory.ts` (plus stage-2 YAML work inside the same file if attempted and clean).
- Do NOT run `npm run build:*` for every game — one or two builds prove the fix; the full matrix is the overseer's call.

## 5. Verification

Run each command from the worktree root; every line starts with `cd ts` so paths resolve against `ts/`:

```
cd ts && npm run build:chimera_wilds
cd ts && npx vitest run tests/test_per_game_builds.ts
cd ts && npm run build:slimeworld
cd ts && npx vitest run tests/test_per_game_builds.ts
cd ts && npm test
cd ts && npx tsc --noEmit
cd ts && npm run build
```

What each step proves:

1. `build:chimera_wilds` is the ~1.5 MB offender; `build:slimeworld` (or `build:scrapcrawl`) adds a second reaching game so more than one exclusion test runs for real. The `*_build_excludes_other_games_code` tests for built games must now PASS.
2. Confirm the game's OWN Lua still made the bundle: the built `index-*.js` should still contain a chimera_wilds (or whichever game's) own identifier — the fix removes OTHER games' strings, not the game's own.
3. `npm test` must be unchanged: the plugin lives only in the standalone configs; vitest uses `vite.config.ts`.
4. `npx tsc --noEmit` must be clean — the plugin must typecheck (`Plugin` is already imported in the factory).
5. `npm run build` is tsc + the arcade vite build; afterwards confirm `ts/dist/assets/index-*.js` STILL contains another game's Lua identifier (e.g. `resolve_brew`) — the full glob must survive in the unified bundle. `test_unified_arcade_build_unaffected` also covers shape when `ts/dist` exists.

Note: `ts/tests/test_per_game_builds.ts` skips per-game assertions when `dist-<game>` does not exist — a fresh clone shows skips, not failures. The builds above are what turn the skips into real assertions; paste the before/after pass-skip-fail counts in the report.

## 6. Rules for this run

- Work in the dispatched worktree on your `directive/` branch; never the live checkout's main; Devin trailer on commits; push the branch when done.
- `npm`/`npx` only inside `ts/`; no installs, no dependency changes, no network fetches.
- No force-push, no protected repos, no secrets, no personal paths.
- Pre-push hook: this change touches `ts/`, so it will NOT classify docs-only — expect the affected-tests scope; never `--no-verify`.

## 7. Completion criteria

- [ ] `ts/vite.standalone.factory.ts` carries the `scope-game-lua` plugin registered in `makeStandaloneConfig`; no other source file changed (stage-2 YAML either done cleanly in the same file or explicitly deferred in the report). <!-- test: ts/tests/test_per_game_builds.ts -->
- [ ] A built `dist-<lua-game>/assets/index-*.js` no longer contains other games' Lua identifiers while the game's own Lua is still present; the `*_build_excludes_other_games_code` tests for built games pass. <!-- test: ts/tests/test_per_game_builds.ts::test_chimera_wilds_build_excludes_other_games_code -->
- [ ] `npm test` shows no new failures or skips, `npx tsc --noEmit` is clean, and the arcade `ts/dist` bundle still contains all games' Lua. <!-- test: ts/tests/test_per_game_builds.ts::test_unified_arcade_build_unaffected -->

## 8. Report

Head sha, files changed, before/after byte size of one `dist-<game>/assets/index-*.js`, which exclusion tests flipped skip→pass, whether stage-2 YAML scoping was done or deferred (and why), the arcade-bundle Lua-marker check result, and any refused command verbatim.

## Forbidden Actions

- force-push, history rewrite, deleting files, `--no-verify`, touching protected repos, secrets, editing live config, dispatching further agents, merging anything, changing `loader.ts`/`vite.config.ts`/`test_per_game_builds.ts`.

## Required from User

- none

## Sandbox needs

- Exec(cd ts && npm run build)
- Exec(cd ts && npx vitest run)
- Exec(cd ts && npx tsc --noEmit)
- Exec(cd ts && npm test)
- Exec(git status)
- Exec(git diff)
- Exec(git add)
- Exec(git commit)
- Exec(git log)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-12 · devin · none → Draft — verified 2026-12-12 on origin/main b5155250: loader.ts eager games/**/*.lua glob inlines every game's Lua into any bundle reaching engine/runtime (via hooks/useLuaCall); test_per_game_builds.ts exclusion tests fail for the 4 reaching games (slimeworld, chimera_wilds, scrapcrawl, slime_coin). Fix = scope-game-lua pre-transform plugin inside makeStandaloneConfig; arcade keeps the full glob.
<!-- queue:end -->

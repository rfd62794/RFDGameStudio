# Studio game framework and hot reload

## Why this exists

Owner, 2026-11-28: "Are we working on Game/Data Hot-Reloading or faster turnover on games for it?
And can we build a reusable framework for making the games?"

Reuse before building: the studio already has the four-file game contract (`data.yaml`, `ui.yaml`,
`logic.lua`, `systems.yaml`), shared systems in `engine/`, a layout resolver, a loader and runtime,
and (in progress) an asset library, animation and effects. This joins them so a new game is mostly
data, and a change reaches a screen in seconds.

**Read first:** `AGENTS.md`, `docs/adr/ADR-025-shared-core-many-hosts.md`,
`docs/adr/ADR-014-shared-engine-modules-default.md`, `engine/`, `studio/loader.py`,
`studio/runtime.py`.

## Part A: framework core (stage 1, new files only)

`engine/framework/` in portable Lua (subset shared by 5.3 and 5.4, also run by fengari):

1. `rng.lua`: seeded generator with identical results on native Lua and fengari (fengari has
   32-bit integers; see how `games/shoal/state.lua` splits multiplication). Pinned-value tests on
   both.
2. `scene.lua`: scenes and transitions as data; pure reducer `(state, intent) -> state, events`.
3. `focus.lua`: one menu and cursor model for D-pad and touch: lists, grids, tabs, modal.
4. `events.lua`: the event shapes screens, animation and effects consume.
5. `save.lua`: versioned, checked save and load with migrations; pure, the host does file access.
6. `view.lua`: the host-neutral screen description a rules layer returns (layout id plus component
   data). Hosts only draw it and report intents.

## Part B: making a new game

- `uv run python -m studio.new_game <id> --template menu|battle|collection|run`: writes a playable
  four-file game with `ui.yaml`, an asset list, and tests.
- A **contract test suite** every framework game passes: loads; deterministic replay on native and
  fengari; save and load round trip; every scene reachable and leavable; screen descriptions valid
  at 640x480 and phone portrait; no host calls in rules.

## Part C: fast iteration

- `uv run python -m studio.dev <id>`: watches the game, data and assets; on change validates
  schemas, checks Lua syntax, runs that game's contract tests, replays a recorded intent script and
  writes the resulting screen descriptions; reports in under 3 seconds for a small game. On error it
  names file and line and keeps the last good result.
- A reload contract hosts implement (documented here, built by each host's own directive): reload
  data, rules, screens and sprites without restarting; keep state when the save version matches,
  else restart the scene; show errors on screen and keep running the last good version.

### Handheld host (separate builder, `hosts/miyoo`)

`--dev` mode polls a `reload` marker in the content folder; a PC script copies only changed files,
touches the marker, and captures the screen. Target: under 5 seconds from save to screenshot.
Release packages ignore the marker.

## What NOT to do

No change to existing games, `engine/systems/`, `games/chimera_scrapyard/`, TypeScript engine
folders or hosts in the stage 1 build. No new runtime dependency. No push to main, merge or deploy.
Public repository: no secrets, device addresses or machine paths.

## Verification

```
uv run pytest -q tests/test_framework*.py
uv run pytest -q -m "not e2e and not slow"
```

## Completion criteria

- [ ] Framework modules with tests on both Lua runtimes
- [ ] Four templates generate games that pass the contract suite
- [ ] `studio.dev` meets the time target and survives a broken edit
- [ ] `docs/GAME_FRAMEWORK.md` shows a new game from nothing to running

## Report

Pull request body: test tails, a generated example, measured reload time, what Scrapyard would need
to adopt the framework, open questions.

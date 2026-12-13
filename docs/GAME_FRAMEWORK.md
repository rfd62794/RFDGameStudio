# Studio game framework

A new studio game is mostly data: a rules file written against six small
modules, a `ui.yaml` of layouts, and a recorded replay. This page takes a game
from nothing to running, then states the contract hosts follow.

Built under `docs/directives/Game_Framework_And_Hot_Reload_Directive.md`
(stage 1). It joins the existing four-file contract, `engine/ui/resolver`, and
the Python runtime; it changes none of them. Rules layer in the ADR-025 sense:
rules never import a host, a host never holds rules.

## Nothing to running, in four commands

```
uv run python -m studio.new_game my_game --template battle
uv run pytest -q tests/test_game_my_game.py      # the contract suite
uv run python -m studio.dev my_game              # watch; edit games/my_game/* and save
```

`--template` is one of `menu`, `battle`, `collection`, `run`:

| Template | Scenes | What it shows |
|---|---|---|
| `menu` | title, play, settings, about, quit | list focus, toggles, a dice-roll screen |
| `battle` | title, battle, result | turn rules, bars, seeded damage, win and lose |
| `collection` | title, collection, shop | grid focus, a modal, seeded pulls, coins |
| `run` | title, run, over | room choices, hp and gold, win and lose |

`studio.new_game` writes `games/<id>/` and `tests/test_game_<id>.py`:

```
data.yaml     numbers, names and text the rules read
ui.yaml       layouts: region trees for landscape and (optionally) portrait
logic.lua     rules: the global Game table
systems.yaml  engine_version, framework: 1, lua_files
assets.yaml   every asset a screen may name
replay.json   recorded intent script: {"seed": n, "intents": [...]}
```

`studio.dev my_game` prints one line per save:

```
ok   0.69s  6/6 checks on lua53, lua54, fengari  27 screens written
```

and writes `build/dev/my_game/screens.json` (the screen description after every
replayed intent) and `report.json`. On an error it prints, for example,
`demo/logic.lua:140: unexpected symbol near '='` or `data.yaml:9: expected ',' ...`,
leaves `screens.json` as it was, and says so.

## The rules file

`logic.lua` defines one global, `Game`:

```lua
Game.version     = 1                       -- save version
Game.migrations  = { [1] = function(s) ... end }   -- v -> v+1
Game.scenes      = { start = "title", scenes = { title = { on = { start = { to = "play" } } } } }
function Game.configure(data) end          -- receives data.yaml
function Game.new(seed) return state end
function Game.step(state, intent) return state, events end   -- pure
function Game.view(state) return view end
```

`step` never changes its input (the harness checks); randomness comes only from
`Framework.rng` with its state inside the game state. Intents are
`{type = "up"|"down"|"left"|"right"|"confirm"|"back"|"tap", index = n}` plus
any a game adds.

## `engine/framework/` (portable Lua: the subset of 5.3 and 5.4)

Loaded in this order into one VM, all hanging off the global `Framework`:

| File | Gives |
|---|---|
| `json.lua` | canonical `encode` (sorted keys, no runtime-specific number text), `decode`, `clone` |
| `rng.lua` | `new(seed)`, `next`, `next_u32`, `int`, `chance`, `pick`, `shuffle`, `fnv1a`, `hash_string`; state is `{s = n}` |
| `events.lua` | the event shapes (`damage`, `heal`, `gain`, `spawn`, `fx`, `sound`, `scene_entered`, ...) with `make` and `validate` |
| `scene.lua` | scenes as data, pure `reduce(def, state, intent) -> state, events`, `analyze` |
| `focus.lua` | one cursor model for lists, grids, tabs and modals; `move`, `confirm`, `tap`, `back`, `handle` |
| `save.lua` | `pack(version, state)`, `unpack(text, version, migrations)`, `reload_plan` |
| `view.lua` | `make(layout, slots)` and `validate`: the screen description |
| `harness.lua` | JSON-in, JSON-out runner the contract suite and `studio.dev` drive |

**RNG across runtimes.** `rng.lua` is mulberry32, bit-identical to
`ts/src/engine/shared/seededRandom.ts` (RNG Option 2): the same seed gives the
same sequence in Lua and TypeScript. Number seeds follow `mulberry32(seed)`
(`seed >>> 0`); string seeds hash with FNV-1a first, the twin of `fnv1aHash` in
`ts/src/engine/paperDoll/techniqueUtils.ts`. fengari has 32-bit integers, so
`rng.lua` keeps every value a float holding an unsigned 32-bit integer (every
intermediate under 2^53) and does the bitwise steps with 4-bit lookup tables.
The parity gate is `tests/test_rng_parity.py`, which replays the TypeScript
golden vectors in `tests/fixtures/rng_parity_golden.json` on Lua 5.3, Lua 5.4
and fengari; `ts/tests/test_rng_parity_golden.ts` keeps that fixture fresh
(regenerate with `npx vite-node tools/gen-rng-parity-golden.ts` from `ts/`).

## The screen description

```json
{"layout": "battle", "slots": {
  "enemy_hp": {"type": "bar", "value": 28, "max": 28, "label": "Enemy"},
  "actions":  {"type": "list", "items": ["Attack", "Heal", "Guard"], "cursor": 1}}}
```

`layout` is an id in `ui.yaml`; each slot key is a node id in that layout's tree.
Slot types: `text`, `button`, `list`, `grid`, `tabs`, `modal`, `bar`, `image`
(its `asset` must be in `assets.yaml`), `panel`. A host resolves the layout
(`engine/ui/resolver`), draws each slot by its type, and sends intents back.

## The contract suite

`studio.contract.check_game(id, games_dir)` returns one report with six checks.
`tests/test_game_<id>.py` asserts it passes. The checks, and what fails them:

1. **loads**: YAML and JSON parse; `data.yaml` passes `validator.validate_data`;
   `ui.yaml`, `assets.yaml`, `replay.json` have the right shape; `systems.yaml`
   says `framework: 1`; Lua compiles; `Game` has every function; steps do not
   change their input; every event and view the replay produces is valid.
2. **determinism**: the replay run twice gives identical output, and Lua 5.3, 5.4
   and fengari give byte-identical output.
3. **save**: state after pack and unpack equals state before; playing on from the
   loaded copy equals playing straight through; edited and newer-version saves
   are refused.
4. **scenes**: no transition to a missing scene, every scene reachable from the
   start, none a trap (each can get back to the start or a `final` scene).
5. **screens**: every view in the replay resolves at 640x480 and phone portrait
   (360x800, using `portrait_tree` when the layout has one); each slot exists, is
   at least 40x16 and stays on screen.
6. **no_host_calls**: a scan of the rules for the clock, file or console I/O,
   `print`, `require`, global `math.random`, `debug`, and host names.

## Reload contract (hosts implement; each host's own directive builds it)

When a host is told that content changed (a marker file, a socket, a poll):

1. Reload `data.yaml`, `ui.yaml`, the Lua files and sprites without restarting
   the process.
2. Call `Game.configure(data)` with the new data.
3. If `Framework.save.reload_plan(saved_version, Game.version)` is `"keep"`,
   keep the current state (or pack it and unpack it into the new rules). If it is
   `"restart_scene"`, rebuild the current scene's state with `Game.new` and move
   to that scene.
4. Redraw from `Game.view`.
5. On any load or validation error, show the message on screen and keep running
   the last good version. `studio.dev` writes the same messages to `report.json`.

`studio.dev` is the PC-side half: it proves a change is good before a host sees it.

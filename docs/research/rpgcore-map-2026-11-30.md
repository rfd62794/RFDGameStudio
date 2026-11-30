# rpgCore archive map

Read-only static survey of `archive/rpgCore/` at `origin/main` `30275428`, 2026-11-30. Nothing was run, built or tested.
Surveyed by a research agent. Re-checked separately: the scene manager mismatch in section 2 and the three copied
renderer files in section 8. Other statements have not been independently re-checked.
Paths without a prefix are relative to `archive/rpgCore/`; paths starting `studio:` are relative to the repository root.

## 0. Read with the history reports and the concept library (added later on 2026-11-30)

This map covers the final snapshot only. The full history in the original repository changes the picture:

- [rpgcore-concepts-2026-11-30.md](rpgcore-concepts-2026-11-30.md): the ideas worth keeping, whether or not the code survives.
- [rpgcore-history-2026-11-30.md](rpgcore-history-2026-11-30.md): the origin as an LLM-driven text RPG, a dated timeline, every project including deleted ones, and corrections to this map.
- [rpgcore-rendering-2026-11-30.md](rpgcore-rendering-2026-11-30.md): every rendering method found, how they relate, and what is worth reusing.
- [rpgcore-worldgen-2026-11-30.md](rpgcore-worldgen-2026-11-30.md): the layered world generation, layer by layer, determinism, and a data sketch for the studio.
- [rpgcore-systems-2026-11-30.md](rpgcore-systems-2026-11-30.md): a sweep of the other systems, with a coverage checklist of what is still unread.

Corrections: the story starts on 2026-02-05 with the text RPG, not with the "DGT Platform" SDK. `src/dgt_engine/` is unreached by demos but holds the renamed original core. "Tiny Farm" images were tracked earlier in history (no licence file found). The garden scene reads a `pipeline` attribute that nothing assigns in `src/shared/` or the app, so by static reading its first draw fails. Spot-checked by search: that attribute, one saved-log count in the history report, the doubled save method in the systems report, and the studio seed lines named in the world generation report; other findings are one reviewer's static reading.

## 1. What it is

1. A retired Python 3.12 / pygame-ce game engine plus demo games, imported as one squashed commit on 2026-09-13 (`ARCHIVE.md`).
2. Era A, "DGT Platform" SDK: `pyproject.toml` (name `dgt-engine`), `src/dgt_engine/`, `archive/legacy_docs_2026/VERSION.md` (1.0.0, 2026-02-12), with Godot C# and Rust side work in `archive/legacy_root_2026/`, `archive/legacy_refactor_2026/`.
3. Era B, a move to `src/game_engine/`, left unfinished: `src/dgt_engine/__compat__.py` describes the redirect; both trees remain.
4. Era C, shared layer plus demo apps ("Orange Box"): `src/shared/` files say "Extracted from game_engine..." (`src/shared/engine/base_system.py`); `docs/planning/MILESTONES.md`.
5. Era D, an agent toolchain and its logs: `src/tools/apj/`, `adj.py`, `docs/session_logs/` (file names 2026-02-24 to 03-03). Era order is inferred; per-commit history is not here.

## 2. Top-level map

Counting method (applies throughout): files from `git ls-tree`; code lines are non-blank lines (comments included) of `.py .cs .rs .ps1 .bat .sh` blobs, so data and documents count 0. Imports were read with Python `ast`. "Reached" means statically reachable from `game.py` or the six `src/apps/*/run_*.py`. "Test files" means files in `tests/` that import it. Total: 1,800 files, 234,531 code lines, 14.5 MiB.

| Folder | Purpose | Files | Code lines | Lang | State and evidence |
|---|---|---|---|---|---|
| (root) | Launcher, agent CLI, debug scripts, 24 audit and handoff `.md` | 45 | 1,980 | Py | partial: `game.py` and `demos.json` used; audits disagree |
| `src/shared/` | Shared UI, scenes, game rules | 121 | 11,474 | Py | partial: reached and 72 test files; API drift (below); `teams/roster_old.py` does not parse |
| `src/apps/slime_breeder/` | Garden, breeding, race, sumo, tower defense | 16 | 3,802 | Py | partial: `game.py` menu opens the garden; sub-scene signatures do not match the manager; its `run_*.py` only boots state |
| `src/apps/slime_clan/` | Faction strategy | 15 | 3,090 | Py | partial: `app.py` uses a removed API; older `overworld.py`, `auto_battle.py` have own loops |
| `src/apps/dungeon_crawler/` | Rooms, combat, loot | 15 | 1,855 | Py | partial: `--terminal` REPL path exists; graphics path uses removed API |
| `src/apps/last_appointment/` | Dialogue game | 9 | 613 | Py | partial: content complete; launcher uses removed API |
| `src/apps/space_trader/` | Trade and travel | 17 | 548 | Py | partial: `--terminal` path exists; graphics path uses removed API |
| `src/apps/asteroids/` | Arcade prototype | 15 | 343 | Py | live-looking: own loop; AI modes are stubs ("coming in Phase 2") |
| `src/apps/space/` | Asteroid AI experiments | 26 | 7,819 | Py | dead: not in `demos.json`; 13 of 25 parsed files have unresolved internal imports |
| `src/apps/tycoon/` | Turtle management | 10 | 3,648 | Py | dead: 10 of 10 files import missing modules; no tests |
| `src/apps/interface/`, `dgt_launcher.py` | Dashboards, old launcher | 7 | 2,642 | Py | dead: not reached, no tests, broken imports |
| `src/launcher/` | Manifest menu | 5 | 118 | Py | live-looking: reached; `tests/test_launcher.py` |
| `src/game_engine/` | Second engine generation | 53 | 7,800 | Py | partial, duplicate: 17 files reached (clock, ECS body systems); 9 test files |
| `src/dgt_engine/` | First engine generation | 303 | 76,301 | Py | dead, duplicate: no file reached by any demo; 13 test files |
| `src/tools/` | Agent toolchain, UI reviewer | 89 | 18,354 | Py | dead for games: development tooling; 22 test files |
| `src/foundation/` | One JSON file | 1 | 0 | data | stub: no Python |
| `tests/` | pytest suite | 129 | 21,718 | Py | partial: archived claim 1,003 pass, 65 fail, 54 error |
| `demos/` | Six single-file pygame experiments | 7 | 2,595 | Py | live-looking: no engine imports, no tests; README also names a missing `dice_roller.py` |
| `assets/`, `data/` | Demo data, font, saves, vectors | 35 | 0 | data | partial: mixed inputs and runtime output |
| `docs/` | Design notes; 253 session logs, 74 agent files | 396 | 0 | md | dead as status; useful as design ideas |
| `archive/` | Inner archive: dead tests (68), old docs (60), refactor (135), root (152), rendering (34), superseded (28), stories (3) | 482 | 69,831 | Py, C#, Rust | dead by declaration (`archive/README.md`, `dead_tests_2026/README.md`) |
| `.github/`, `.claude/` | Old workflows, tool settings | 4 | 0 | yaml, json | dead: nested workflows do not run |

Of 688 files (138,407 lines) under `src/`, demos reach 197 (21,043 lines), tests reach 329, and 342 (86,662 lines) are reached by neither. 189 of 1,306 class names are defined in more than one file. `random` module calls: 773 in 103 files.

**API drift (static reading).** `src/shared/engine/scene_manager.py` takes `SceneManager(surface, clock)`, has `switch_to` and `back`, no `register`, and `run(fps)`. `last_appointment/app.py`, `slime_clan/app.py`, `space_trader/run_space_trader.py`, `dungeon_crawler/run_dungeon_crawler.py` (and `tests/test_dungeon_ui.py`) still pass `width=`. The manager calls `on_enter(context)`; `slime_breeder/scenes/{race,breeding,team}_scene.py` define `on_enter(self)` and `scene_dungeon_path.py` takes keywords only. Expect `TypeError` on these paths. `demos.json` calls three demos "playable" (two of them affected) and lists `turbo_shells`, which has no folder.

## 3. How the main systems depend on each other

```
game.py --> src/launcher (demos.json, importlib) --> src/apps/*
game.py --> shared/ui/scenes (main menu) --> apps/slime_breeder (garden)
apps/{slime_breeder, dungeon_crawler, last_appointment, space_trader, asteroids, slime_clan} --> src/shared
apps/slime_breeder <--> apps/dungeon_crawler
apps/slime_clan --> game_engine/systems --> game_engine/{foundation, core}

shared/engine <--> shared/ui --> shared/{teams, genetics, rendering, stats}
shared/teams --> shared/{genetics, stats}
shared/persistence --> shared/{teams, session}
shared/ecs --> shared/{physics, entities, teams, genetics}
shared/ui/scenes, shared/rendering --> apps/slime_breeder      (shared imports an app)

apps/space --> dgt_engine/{foundation, systems, game_engine};  apps/space <--> apps/interface
dgt_engine/systems --> game_engine/systems                     (two compatibility shims)
apps/tycoon --> foundation.*, dgt_core.*, engines.*            (do not resolve)
tools/apj --> tools/ui_reviewer --> apps + shared
```

## 4. Systems

What the studio already has. On `main`: `studio:engine/framework/` (rng, save with migrations, scene reducer, menu focus, view, events, json, harness), `studio:engine/primitives/`, `studio:engine/systems/` (combat, genetics, inventory, market, odds), `studio:ts/src/engine/shared/` (persistence, saveMigrations, seededRandom, sfx, combat and more). On `origin/integration/scrapyard-demo` (`8dcb87bd`): also `engine/systems/tutorial.lua`, `games/chimera_scrapyard/{zones,record}.lua`, `save/shape.lua`. Handheld hosts `hosts/` are on directive branches only, e.g. `directive/scrapyard-pocket-play` (`hosts/core/src/layout.rs` has a word `wrap`; its Scrapyard screen queues talk one line per press). The dialogue selector with speech pages and the rules runner are Draft directives under `studio:docs/directives/`.

"Drags" is the transitive import closure (files / lines), including the system itself. Sizes are the named files only.

| System | Paths under `src/` | Files / lines | Test files | Drags | Studio equivalent today |
|---|---|---|---|---|---|
| Scene manager, input, templates | `shared/engine/` | 11 / 890 | 3 | 44 / 4,533; pygame, UI, genetics, dispatch | `engine/framework/scene.lua` |
| UI widgets, layout, theme | `shared/ui/` | 23 / 2,790 | 28 | 115 / 13,151; pygame, two apps | `framework/{focus,view}.lua`, `engine/ui/resolver.{lua,py}` |
| pygame rendering | `shared/rendering/` | 9 / 843 | 6 | 41 / 4,058; pygame, one app | `renderers/pygame/shared/` (copied, section 8) |
| Conversation graph, flags, keywords | `shared/narrative/` | 4 / 123 | 2 | self only | none on `main`; branch talk queue; tutorial matcher |
| Dialogue game | `apps/last_appointment/` | 9 / 613 | 1 | 46 / 4,285 from its scene | none |
| Save | `shared/persistence/save_manager.py` | 1 / 91 | 1 | 11 / 1,613; roster, genetics | `framework/save.lua`, `shared/saveMigrations.ts` |
| Roster and teams | `shared/teams/roster.py` | 1 / 568 | 20 | 9 / 1,385 | none shared |
| Genetics and breeding | `shared/genetics/` | 7 / 773 | 32 | teams, stats | `engine/systems/genetics.lua` |
| Dice, turn order, stance | `shared/combat/` | 4 / 235 | 5 | self only | `engine/systems/combat.lua`, `shared/combat/` (TS) |
| Items and loot | `shared/items/` | 4 / 118 | 2 | self only | `engine/systems/inventory.lua`; loot table: none |
| XP and stat block | `shared/progression/`, `shared/stats/` | 3 / 412 | 5 | genetics | none shared |
| Dispatch (timed expeditions) | `shared/dispatch/` | 4 / 433 | 5 | self only (engine) | none |
| Dungeon track | `shared/dungeon/` | 3 / 269 | 2 | genetics | branch `zones.lua` (ladders) |
| Racing | `shared/racing/` | 8 / 631 | 2 (engine) | genetics, teams, simulation | `games/horse_racing/` (one game) |
| ECS and tower defense | `shared/ecs/` | 16 / 1,578 | 10 | 35 / 3,687 | none |
| Physics and entities | `shared/physics/`, `shared/entities/` | 11 / 758 | 15 | genetics, teams | `engine/primitives/{movement,physics}.lua` |
| Faction simulation | `shared/world/faction.py` | 1 / 118 | 3 | self only | none |
| Trade core | `apps/space_trader/` (session) | 12 / 265 | 1 | pydantic only, no pygame | `systems/market.lua` is betting, not trade |
| Asset and config loading | `game_engine/foundation/{asset_system,config_system}/` | 3 core / 884 | 9 | 13 / 1,987; pydantic, yaml | `studio/loader.py`, `ts/src/engine/schemas/` |
| Demo manifest | `launcher/`, `demos.json` | 5 / 118 | 1 | self only | `publishing/games.yaml`; ADR-032 registry (decided) |
| Agent toolchain | `tools/apj/` | 84 / 18,216 | 22 | LLM libraries, apps | none |

## 5. Reuse candidates, ranked

Against the approved extraction order: for **text boxes, menus, paging** rpgCore offers behaviour ideas and test content, no paging code. For the **rule runner** it offers a small flag-gating shape. For **save and migration** it offers nothing better (`save_manager.py` ignores saves older than version 2, no migrations). For **seeded randomness** nothing: the studio is ahead. No sound or music exists (no mixer calls or audio files in `src/`, `demos/`, `assets/`).

Stage is the next ADR-033 step (ADR-033 is on `origin/docs/adr-033-adapt-older-projects`).

| # | What and paths | Need served | Code or idea | Stage | Effort | Main risk |
|---|---|---|---|---|---|---|
| 1 | Dialogue set `assets/demos/last_appointment/appointment.json`: 21 beats, 80 choices (16 beats with 5, 5 endings), 5 replies, no dangling links | A real second user for text boxes, choice menus and paging; branching case for the rule runner | Data | list, then convert | M | Theme (the player is Death): keep its words out of an all-ages Scrapyard. Choices are not in the Scrapyard dialogue shape |
| 2 | `demos.json`, `src/launcher/manifest.py` as seed list for registry entries | ADR-032 and 033 stage 1 | Data | list | S | Its statuses are wrong; take names only and record evidence |
| 3 | Reveal, skip, then advance: `src/apps/last_appointment/ui/text_window.py`, phases in `scenes/appointment_scene.py`, `src/shared/ui/text_window.py` | Scrapyard speech pages | Idea | with the speech-page work | S | The app version wraps only the revealed text, so words can jump lines: page and wrap first, then reveal |
| 4 | Flag and keyword gating: `src/shared/narrative/` (`required_flags`, `set_flags_on_enter`) | Story flags, `when`/`then` cases | Idea (123 lines) | with the rule runner | S | The game loader never passes flags, so the data does not exercise them; keywords would be new hard words |
| 5 | Trade core and terminal loop `src/apps/space_trader/`, `assets/demos/space_trader/locations.json` | Smallest Python adapter trial; location graph with path search | Code | adapt | S-M | `run_space_trader.py` imports pygame even for terminal; paths depend on working folder; unseeded prices |
| 6 | `demos/*.py` (culture wars, slime soccer, life variants, dice) | Cheap registry and adapter entries | Code as is | list, adapt | S | pygame only; no tests; no current consumer |
| 7 | Expeditions: `src/shared/dispatch/` (zone, minimum stage, return tick, losses) | Possible zone or salvage trips | Idea | extract only if asked | S | No stated second user; permanent losses may not suit the audience |
| 8 | History on things: `parent_ids`, `mutations` in `src/shared/genetics/genome.py`; `lineage` in `src/dgt_engine/logic/artifacts.py` | Parts that move between bodies | Idea | none | S | `artifacts.py` is tied to a world ledger and factions |
| 9 | `src/apps/slime_clan/` and `src/apps/slime_breeder/` | ADR-033 coverage; possible SlimeWorld reference | Code | list; adapt later | M | Adapting means a shim or edits for the API drift; lineage to studio games unconfirmed |

## 6. Ideas worth keeping even where the code is not

- Choice cards that fade in only when the text is ready (`src/apps/last_appointment/ui/card_layout.py`).
- Mood as data per beat: `room_brightness`, `white_room`, response `stance` (`appointment.json`). In ADR-029 terms, soft values.
- Life stages that open abilities (`SlimeGenome` in `src/shared/genetics/genome.py`) and culture tiers from combinations.
- One design-token object for sizes and colours (`src/shared/ui/spec.py`, `theme.py`).
- Prototype each mechanic as one standalone file before it enters the engine (`demos/README.md`).
- Weighted loot (`src/shared/items/loot_table.py`) and a seeded track generator (`src/shared/dungeon/dungeon_track.py`).
- World state as base seed plus changes (`docs/engine/SDD/DELTA_PERSISTENCE.md`).
- A lesson for the registry: "complete" and "playable" claims outlived a later API change. Tie each stage to a dated check.

## 7. Leave alone, and why

- `src/dgt_engine/`: unreached by demos, many unresolved imports, duplicated by later layers.
- `src/apps/space/`, `tycoon/`, `interface/`, `dgt_launcher.py`: broken imports. Under ADR-033, list as retired and record why they cannot reach stage 2.
- `src/tools/apj/`, `adj.py`, `docs/agents/`, `docs/session_logs/`: process tooling and logs, not game code.
- `archive/`: superseded variants, build logs, a committed virtual environment, Godot and Rust experiments.
- `src/shared/{persistence,engine,rendering}/`: the studio has its own versions.
- Four dice implementations (`src/shared/combat/d20_resolver.py`, `src/game_engine/engines/d20_core.py`, `src/dgt_engine/engine/d20_core.py`, `src/dgt_engine/mechanics/d20_system.py`): do not extract without a second user.
- The Python handheld launcher `archive/legacy_root_2026/scripts/launch_miyoo.sh`: the current handheld work is a different host.

## 8. Provenance and risk

- Licences: `LICENSE` (MIT, "DGT Platform Team") is the only licence file in the archive; the repository root `LICENSE` is MIT under a different holder name. Confirm they are the same owner.
- Third-party font: `assets/shared/fonts/public_pixel/` (TTF, OTF, 4 PNG sheets; "Public Pixel Font 1.24" per `font_config.json`). No font licence file; `assets/shared/README.md` implies public domain. Verify before reuse.
- Third-party art pack: `src/dgt_engine/assets/tiny_farm_*.py` and inner-archive loaders refer to a "Tiny Farm" pack. No such image files are tracked; licence not recorded.
- Dependencies: `uv.lock` lists 168 packages; `requirements.txt` disagrees with `pyproject.toml`. Third-party licences not checked.
- Binaries: 21 files, 1.3 MiB, including the font and `data/roster.db`, `archive/legacy_refactor_2026/roster.db`, `*.safetensors` (several identical copies), `data/intent_vectors.mmap`, `assets.dgt`, Godot editor caches. Largest file overall is `uv.lock` (245 KiB).
- Credential-looking names: `.env.example`, `.claude/settings.local.json`. A pattern scan of the archive, these two included, found no key-shaped strings (not proof).
- Isolation: `studio:tests/test_archive_isolation.py` blocks imports of some package names but not `shared` or `tools`.
- Older claims that did not hold:
  - `ARCHIVE.md` says `src/shared` has "no lineage found". `studio:renderers/pygame/shared/{layer_compositor,render_adapter,sprite_loader}.py` match `src/shared/rendering/` apart from line endings; `font_manager.py` and `pygame_renderer.py` differ in a few lines.
  - `ARCHIVE.md` says the workflows were removed; three remain in `.github/workflows/` (inert there).
  - `README.md` says "production-grade", "296 passing tests" and that shared code is cleanly layered; see sections 2 and 3.

## 9. Unknowns

- Whether any demo starts, and current test results. All behaviour statements are static; the pass and fail counts are the archive's own.
- Whether an installed package would resolve the unprefixed `shared.` and `apps.` imports; dynamic imports are not traced.
- Era dates beyond what files say; the source repository history was not read.
- Most documents and inner-archive code were counted and searched, not read. Per-file quality of `src/dgt_engine/`, `src/game_engine/` and `src/tools/` was judged from imports and module headers.
- Database and vector file contents; asset and dependency licences.
- Logic re-written in Lua or TypeScript: only Python-to-Python copying was compared.
- Whether the owner wants a dialogue consumer from candidate 1, and whether branch work cited here will merge as it stands.

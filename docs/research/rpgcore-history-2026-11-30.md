# rpgCore history map

Read-only study of the full git history: 3,630 commits, 2026-02-05 to 2026-09-13. It used `git log`, `show`, `ls-tree`, `grep` and `diff`, plus a few other read-only queries (`rev-parse`, `cat-file`, `branch`, `tag`, one `status`). Nothing was checked out, run, built or tested, so every "works" or "breaks" statement is a static reading. It adds to the earlier survey of the final snapshot and does not repeat it.

- Retrieval form: `git show <rev>:<path>`. `HEAD` is the last commit (`829c0989`). `X~1` means the commit before X.
- "Final snapshot" means commit `02aef64a`. `HEAD` differs from it only in `LICENSE`, `README.md` and three removed workflow files.
- Commit messages are not reliable. Many near-identical messages sit seconds apart, and some describe other software (`44fb30af` talks about a streaming prop but archives Python files; `807c4cf8` talks about a database library but moves asset folders). Search by path, not by message.

## 1. Origin: the LLM RPG core

The first README (`fd781315`) calls it "Semantic RPG Core": a terminal RPG that takes typed English, runs locally and has no network dependency.

Libraries and models: `sentence-transformers` (`all-MiniLM-L6-v2`, about 80 MB), `pydantic-ai` against a local Ollama server (`llama3.2` in 1b and 3b/latest sizes; `qwen2.5-coder:3b` named in a warm-up list), `pydantic`, `loguru`, `rich`, `numpy`, later `safetensors` for pre-computed vectors.

### 1.1 Day one, end of evening (2026-02-05)

```
typed text
  -> SemanticResolver     src/semantic_engine.py     a8b54d9b, ad268492
       cosine similarity to example sentences; best score wins; below threshold -> "I don't understand"
  -> ArbiterEngine (LLM)  src/arbiter_engine.py      c5d5c343, 8157ad4b
       success, HP change, gold change, target, NPC state, reasoning, "narrative seed"
  -> GameState update     src/game_state.py          fd781315   (+ loot roll, src/loot_system.py 8157ad4b)
  -> ChroniclerEngine (LLM) src/chronicler_engine.py c5d5c343   2-3 sentences of prose
  -> screen and savegame.json                        src/game_loop.py
VoyagerAgent (LLM, optional auto-play) writes the typed text   src/voyager_agent.py  a0a751ed
```

"Council of Three" means resolver, Arbiter and Chronicler; Voyager is described as a fourth member.

### 1.2 About 24 hours later (2026-02-06 evening)

```
typed text, or a menu label from the deterministic Voyager
  -> SemanticResolver (11 intents, pre-baked vectors, threshold 0.35)   188a558c
  -> DeterministicArbiter  (rules: difficulty, NPC state, reputation)    4f6e6005
  -> Quartermaster         (d20 + stat + item against a difficulty table) 3d196279, 4d2f4a7e
     (second orchestrator: D20Resolver, 14e44596, used by engine.py)
  -> state update, goals, loot, room change
  -> Chronicler / Narrator (LLM, streaming prose only)                   0810740e
```

### 1.3 What the model decided and what code decided

| Stage | Model decided | Code decided |
|---|---|---|
| `945bef05` first narrator | Prose, HP change (-100 to 100), NPC state (5 allowed values), success, gold change | Intent match; canned fallback outcomes |
| `c5d5c343` Arbiter and Chronicler | Arbiter: success, HP and gold deltas, target, NPC state, seed. Chronicler: prose. Voyager: the player's action | State application, loot, fallbacks |
| `3d196279`, `76bf53af` Quartermaster | Arbiter: difficulty modifier (-10 to +10), target, NPC state, seed. Chronicler: prose | Dice, success, damage, tag modifiers |
| `4f6e6005`, `57c295ee`, `0810740e` | Prose only | Difficulty, NPC state, reputation, auto-player, goals |

The direction is clear: in one day, authority moved from the model to code until the model only wrote text. The embedding model stayed as the input parser.

### 1.4 The parts

- **Intent resolution.** Day one had 10 intents with one description each (sneak, distract, attack, defend, improvised_attack, persuade, intimidate, deceive, investigate, use_item), threshold 0.5. `ad268492` changed to several example sentences per intent, best single example wins. The final 11: distract, force, finesse, charm, intimidate, deceive, investigate, use_item, defend, leave_area, improvise. The docstring says low confidence falls back to "improvise"; the code returns nothing.
- **Fallbacks.** Vectors: memory-mapped file, then safetensors, then compute live. Model calls: every engine caught errors and returned canned data; streaming prose fell back to "You attempt X. It succeeds/fails."
- **Did the models answer?** The committed debug log up to `227c341a` shows all 4 non-streaming prose calls and all 7 Arbiter calls failing (HTTP 404 and 400), and 186 of 188 streaming attempts logging a failure. Later logs (`src/game_debug.log` at `8f3e8600`) still show 5 of 6 failing. No committed log line I sampled records a completed model reply. Local runs that were never committed may differ.
- **State.** Pydantic models: player (HP, gold, inventory, four attributes), NPC (name, state, HP, description), room (name, description, NPCs, items, exits, text tags), game state (current room, rooms, turn count). Later additions: reputation, goal stack.
- **Social graph.** Per room, per NPC: disposition (-100 to 100), free tags (`knows_sewer_secret`, `owes_money`) and last-interaction turn. Only the current room's entries went into the model prompt.
- **Loot.** Fixed lists (6 tavern items, 3 dungeon items), 60% drop on investigate, 30% on force; an item boosts one stat. Later tied to world history and factions.
- **Scenarios.** Tavern (`fd781315`), Emerald City (`66b46793`), then "heist" and "peace" JSON files with rooms, tags and objectives (`227c341a`, `c240b9a0`).
- **Voyager.** Model chose free text with a personality, then picked from a fixed menu (`c5ac516c`), then became pure scoring: stat and item minus difficulty, minus a repeat penalty, plus a goal bonus (`5e67916c`, `57c295ee`).

### 1.5 What happened to each part

All "moved" entries went `src/` to `src/rpg_core/` (`045e43ff`) to `src/dgt_engine/` (`48e05e02`), 2026-02-13, as pure renames. Imports such as `from game_state import ...` were left flat, and no demo app reaches this code.

| Part | Last real change seen | Fate | At final snapshot |
|---|---|---|---|
| Semantic resolver | `ceeafddf`, 02-07 | Moved. A second `src/game_engine/engines/semantic_engine.py` (`0b7e62ba`) is a TODO stub that returns "unknown" | `src/dgt_engine/engine/semantic_engine.py` |
| First NarrativeEngine | `bf68d9f1`, 02-05 | Superseded by Arbiter and Chronicler; moved | `src/dgt_engine/narrative/narrative_engine.py` |
| LLM Arbiter | `cc9b470f`, 02-06 | Replaced by rules; file kept | `src/dgt_engine/engine/arbiter_engine.py` |
| Deterministic Arbiter | `b3809721`, 02-06 | Moved | `.../engine/deterministic_arbiter.py` |
| Quartermaster (the name first meant the loot system) | `14536700`, 02-06 | Moved | `.../game_engine/quartermaster.py` |
| D20Resolver | 02-13 (imports) | Moved. Advantage logic exists but the call was removed in `af43374a`; one method is defined twice | `.../engine/d20_core.py` |
| Chronicler and Narrator | `e6a22fca`, 02-07 | Moved. `chronicler.py` (`3da9fe56`) is a different thing: movie subtitles | `.../engine/chronicler_engine.py`, `.../narrative/narrator.py` |
| Voyager, first line | 02-06 | Archived `44fb30af`, 02-10 | `archive/superseded_v1/voyager_variants/` |
| Voyager, "actor" line | `13b59f4c` on | Renamed to AI controller `ba692bf9` | `.../game_engine/actors/ai_controller.py` |
| Loot | `ccd3db3b`, 02-13 | Moved | `.../game_engine/loot_system.py` |
| GameState, rooms, social graph | 02-13 (imports) | Moved; coordinate world added beside rooms (`7ef8fab2`) | `.../engine/game_state.py` |
| Tavern and Emerald City | `66b46793` | Moved | `.../game_engine/scenarios.py` |
| Heist and peace JSON | `227c341a` | **Deleted** `06355e2d` (get from `06355e2d~1`) | Only a different Python-dict version in `.../game_engine/world_factory.py` |
| Terminal game loop | `438137d5`, 02-10 | Moved | `.../engine/game_loop.py` |
| Origin tests | 02-06 | Archived `b063a879`, 02-22 | `archive/dead_tests_2026/` |

A static fault in the survivor: the Python-dict objectives use `description` and `required_intent`, while `create_goal_from_blueprint` reads `desc` and `success_intent`, so loading a scenario would raise a missing-key error.

## 2. Timeline of phases

| Dates (commits) | What the repo was | Markers |
|---|---|---|
| 02-05 (53) | Semantic RPG Core: text in, intent, LLM judge and narrator | `a8b54d9b`, `c5d5c343`, `a0a751ed` |
| 02-06 (236) | "Iron Frame": rules replace the LLM judge; then world database, history simulation, factions, 3D text view, dashboards | `3d196279`, `4f6e6005`, `14e44596`, `7ef8fab2`, `fb5d9aba`, `4ea6cce3` |
| 02-07 early | Pixel renderers and an autonomous "movie" the game plays itself | `ea33057d`, `5fcf09da`, `e555ba68`, `c4fac52f` |
| 02-07 day (831 that date) | "DGT" engine: actor/mind/body split, asset tools, Rust scanner, slice game | `13b59f4c`, `c02ba841`, `855df05c`, `aca82d8f`, `71066302` |
| 02-07 evening | Simulation platform: turtle genetics and racing, space fleets with evolved pilots, Miyoo launcher; root cleanup, SDK and CI; tag `v1.0.0-Singularity` | `28e7d7c2`, `995e861c`, `8f3e8600`, `06355e2d`, `f4463f95` |
| 02-08 to 02-12 (411) | Three-tier rewrite deletes `src/core` and `src/dgt_core`; asteroids slice, survival game, NEAT experiments, desktop dashboards, "DGT Platform 1.0" | `17273e8b`, `ec07892d`, `e1eab264`, `0eb47388` |
| 02-13 (288) | TurboShells turtle tycoon port; two bulk renames; second engine `src/game_engine/` begins | `53c2ee6a`, `045e43ff`, `48e05e02`, `12b56a03` |
| 02-14 (42) | Godot C# renderer attempt | `d4da6a38`, `4ba53f6e` |
| 02-15 to 02-20 | No commits | |
| 02-21 to 02-23 (376) | Restart around small demos and `src/shared/`; launcher; mass archiving; Slime Breeder | `04f56cd8`, `f4de96fa`, `6c3ab83f`, `0af2feb1`, `00527bed` |
| 02-24 to 02-28 (894) | Agent toolchain (APJ, ADJ, "swarm") growing beside teams, racing, ECS, tower defense | `8ae97338`, `26ddeb35`, `241cd823`, `f7de0f38` |
| 03-01 to 03-03 (494) | Specifications and design docs, expeditions, sumo, single-file demos; last feature work | `443ff425`, `70a360af`, `0fd19fb0`, `b2bd31c9` |
| 07-02, 09-13 (5) | Housekeeping, final local snapshot, retirement | `eb7ae130`, `02aef64a`, `829c0989` |

## 3. Inventory of everything that existed

"Last" is the last meaningful point, usually a move, archive or edit. State is by static reading. Snapshot column: Yes (live tree), Archive (only under `archive/`), Part, No.

### 3.1 RPG line and its world systems

| Name: what it was | First to last | State at last point | Retrieve | Snapshot |
|---|---|---|---|---|
| Semantic RPG Core: typed-text terminal RPG | `a8b54d9b` 02-05 to `48e05e02` 02-13 | Unreached; flat imports left after moves | `66ec164a:src/game_loop.py` (early); `HEAD:src/dgt_engine/engine/game_loop.py` | Yes |
| Voyager auto-play | `a0a751ed` 02-05 to `44fb30af` 02-10 | Deterministic, then archived or renamed | `57c295ee:src/voyager_agent.py` | Yes (two lines) |
| Heist and peace scenario files | `227c341a` 02-06 to `06355e2d` 02-07 | Complete JSON | `06355e2d~1:scenario_heist.json`, `06355e2d~1:scenario_peace.json` | No |
| Living world: coordinate database, time drift, 1,000-year history, factions, legacy of past avatars, artifacts, entity AI, perception | `7ef8fab2` 02-06 to `b063a879` 02-22 (tests archived) | Present, unreached | `HEAD:src/dgt_engine/logic/legacy.py`, `HEAD:src/dgt_engine/foundation/utils/historian.py` | Yes |
| Text 3D and isometric views, dashboards (rendering fact only) | `fb5d9aba` 02-06 to 02-25 | Present, unreached | `HEAD:src/dgt_engine/ui/renderer_3d.py` | Yes |
| Autonomous movie / theater: director, scripted beacons, subtitle writer, pre-written narration cache | `a62b1e8a` 02-07 to `3dce714d` 02-13 | Theater half deleted; director half unreached | `91a0c44e~1:src/core/theater_director.py`; `HEAD:src/dgt_engine/logic/director.py`; `06355e2d~1:archives/DGT_Movie_Volume_1.json` | Part |
| Pixel renderers: Game Boy-style, Tk, "tri-modal" terminal/cockpit/pixel (rendering fact only) | `df7782bf` 02-07 to 03-01 | Several variants archived | `HEAD:src/dgt_engine/ui/virtual_ppu.py` | Part |
| Asset editors: design lab, cartographer (map painter), weaver (quest and NPC dashboard), developer console, studio launcher, sprite ingestor | `aa478206` 02-07 to 02-25 | Present, unreached | `HEAD:src/dgt_engine/tools/` | Yes; old variants in Archive |
| YAML object, material and template system | `5868b0eb` 02-07 to `06355e2d` 02-07 (data), code to 02-13 | Data deleted, loaders remain | `06355e2d~1:assets/objects.yaml`; `HEAD:src/dgt_engine/assets/` | Part |
| Glade of Trials: tile-based slice game | `78eef11d` 02-07 to `48e05e02` 02-13 | Archived scripts | `HEAD:archive/legacy_refactor_2026/glade_of_trials_runtime.py` | Archive, plus one module |
| Third-party "Tiny Farm" images and sprites cut from them | `1a62a41d` 02-07 to `06355e2d` 02-07 | Removed. No licence file found | `1a62a41d:assets/tiny_farm`; `06355e2d~1:assets/harvested` | No (do not reuse) |
| Rust sprite scanner (with committed build output) | `855df05c` 02-07 to 02-25 | Archived source | `HEAD:archive/legacy_refactor_2026/rust_sprite_scanner.py` and its Rust sources | Archive |

### 3.2 Simulation, handheld and space

| Name: what it was | First to last | State at last point | Retrieve | Snapshot |
|---|---|---|---|---|
| `dgt_core` local-first server and client | `062bc3d7` 02-07 to `17273e8b` 02-08 | Deleted | `17273e8b~1:src/dgt_core/server.py` | No |
| First turtle game: genetics, breeding, race, 16-turtle tournament, viewers | `28e7d7c2` 02-07 to `17273e8b` 02-08 | Library deleted; viewers archived without it | `17273e8b~1:src/dgt_core/simulation/` | Archive viewers only |
| Space arena and fleets: evolved (NEAT) pilots, pilot registry, admiral orders, permadeath and graveyard, post-battle stories | `995e861c` 02-07 to `17273e8b` 02-08 | Library deleted; demo scripts archived | `17273e8b~1:src/dgt_core/tactics/`; `HEAD:archive/legacy_root_2026/scripts/demos/demo_fleet_skirmish.py` | Archive scripts only |
| Cross-engine registry (one pilot record across games) | `bed743fa` 02-07 | Moved into kernel code | `bed743fa:src/dgt_core/kernel/universal_registry.py` | Part (kernel copy) |
| Miyoo Mini launcher and compatibility layer | `d88c964d` 02-07 to `9b31dd57` 02-22 | Needed a Python binary on the device; no device proof seen | `17273e8b~1:src/dgt_core/utils/miyoo_compat.py`; `HEAD:archive/legacy_root_2026/scripts/launch_miyoo.sh` | Archive launchers |
| "Sovereign Scout": 60-second survival and extraction, loot-to-story bridge, three story pages | `ec07892d` 02-08 to 03-01 | Variants archived | `HEAD:src/dgt_engine/game_engine/survival_game.py`; `HEAD:archive/stories/` | Yes |
| Asteroids slice (Newtonian, scrap pickup) | `59645599` 02-08 to 02-22 | Merged into `apps/space` | `HEAD:src/apps/space/asteroids_slice.py` | Yes |
| Asteroid AI experiments: active learning, culture inheritance, tri-brain, tournament, shell-ship demo | `e402c5e8` 02-08 to 03-03 | Broken imports (earlier survey) | `HEAD:src/apps/space/` | Yes |
| RPG app folder (combat resolver, world engine) | `e402c5e8` 02-08 to `e8bc59af` 02-13 | Moved | `HEAD:src/dgt_engine/game_engine/dd_engine.py` | Yes |
| Desktop dashboards and DGT launcher | `36b95b91` 02-12 to 02-13 | Broken imports | `HEAD:src/apps/interface/` | Yes |
| TurboShells tycoon: roster, breeding, market, derby | `53c2ee6a` 02-13 to `4cdffa8a` 02-13 | Broke the same day when its `dgt_core` imports were renamed away | `HEAD:src/apps/tycoon/` | Yes |
| Race engine with terrain, and genome library | `bcc3be53` 02-13 to 03-03 | Unreached | `HEAD:src/dgt_engine/systems/race/` | Yes |
| Godot C# renderer for Python logic | `1a806f90` 02-14 to 02-22 | Archived attempt, many build logs | `HEAD:archive/rendering_donors/godot/` | Archive |
| `src/game_engine/`: planned replacement engine | `12b56a03` 02-13 to 03-03 | Part used; includes stubs | `HEAD:src/game_engine/` | Yes |

### 3.3 Demo era, tools and documents

| Name: what it was | First to last | State at last point | Retrieve | Snapshot |
|---|---|---|---|---|
| Slime Clan: territory grid, overworld, auto-battle, colony | `04f56cd8` 02-21 to 03-03 | Partial | `HEAD:src/apps/slime_clan/` | Yes |
| Last Appointment: dialogue game | `6c3ab83f` 02-21 to 03-03 | Content complete, launcher drifted | `HEAD:assets/demos/last_appointment/appointment.json` | Yes |
| Its story bible (voice guide, stance "rivers") | `41e5b578` 02-21 to `096fa134` 02-22 | Deleted | `096fa134~1:src/apps/last_appointment/data/STORY_BIBLE.md` | No |
| Demo launcher and manifest | `0af2feb1` 02-22 to 03-03 | Used | `HEAD:src/launcher/`, `HEAD:demos.json` | Yes |
| "TurboShells" manifest entry `turbo_shells` | 02-22 on | Folder never committed | `HEAD:demos.json` | Entry only |
| Asteroids roguelike | `315c2e4e` 02-22 to 03-03 | Prototype | `HEAD:src/apps/asteroids/` | Yes |
| Space Trader | `7062039b` 02-22 to 03-03 | Partial | `HEAD:src/apps/space_trader/` | Yes |
| Dungeon Crawler | `3a32a706` 02-22 to 03-03 | Partial | `HEAD:src/apps/dungeon_crawler/` | Yes |
| Slime Breeder: garden, breeding, teams | `00527bed` 02-23 to 03-03 | Partial | `HEAD:src/apps/slime_breeder/` | Yes |
| Slime racing | `94940c0e` 02-27 to 03-02 | Shared module | `HEAD:src/shared/racing/` | Yes |
| ECS and tower defense | `241cd823` 02-28 to 03-03 | Shared module and scene | `HEAD:src/shared/ecs/` | Yes |
| Expeditions ("dispatch") | `70a360af` 03-01 to 03-02 | Shared module | `HEAD:src/shared/dispatch/` | Yes |
| Sumo | `0fd19fb0` 03-02 to 03-03 | Scene | `HEAD:src/apps/slime_breeder/scenes/scene_sumo.py` | Yes |
| Dice visualizer | `df2ec1b2` 03-03 | Shared widget | `HEAD:src/shared/ui/dice_visualizer.py` | Yes |
| Six single-file demos | `e449e467` to `39b8a34b` 03-03 | Standalone | `HEAD:demos/` | Yes |
| APJ / ADJ agent toolchain and swarm | `6941d017` 02-22 to `1f99fc2c` 03-01 | Development tooling | `HEAD:src/tools/apj/`, `HEAD:adj.py` | Yes |
| UI reviewer (screenshots) | `cdfce453` 02-27 to 03-03 | Tool | `HEAD:src/tools/ui_reviewer/` | Yes |
| Specifications, world and engine design docs, session logs | 02-24 to 03-03 | Documents | `HEAD:docs/` | Yes |

## 4. What is worth bringing to the studio

### 4.1 The old design against the hard-word / soft-value boundary

**What matched.** The resolver turned free text into one id from a short list. The model's typed output limited NPC state to five values. By 02-06, code decided every consequence and the model only phrased it. Seeds and descriptions were soft text.

**Where it broke the boundary** (all in the surviving rules code unless noted):

1. **A hard id became soft text and was guessed back** (02-06 code, `227c341a`). The deterministic Voyager chose a menu entry with an id and a label, then passed only the label to the resolver. The committed log shows "Search for weapons" (id `investigate`) resolved as `use_item` 20 times, and "Intimidate the guard" (id `force`) resolved as `charm` 54 times. The Arbiter then gained a list of violent words to turn `charm` back into `force`.
2. **Code matched readable text.** NPCs were found by "guard" or "bartender" in the input; the words "hostile", "charmed" or "dead" anywhere in the context string changed outcomes; goals completed when a target tag appeared in the typed sentence.
3. **A soft field carried a control signal.** `if "Path Clear" in arbiter_result.narrative_seed` opened the exit and added a display tag to the room.
4. **No single closed vocabulary.** Intents, difficulty table, stat mapping, scenario files and auto-player each kept a list. Five intents (intimidate, deceive, use_item, defend, improvise) have no stat mapping; the difficulty table names verbs the resolver cannot produce (combat, stealth, magic); one heist objective requires `stealth`, with no target or state alternative.
5. **No schema check.** The scenario key mismatch in section 1.5.
6. **Display strings as keys.** "Sticky Floors" is normalised to `sticky_floors` in one place and compared raw in others.

**On a handheld.** With no model on device, the resolver has no job: a menu choice already is the intent. What survives is everything after the id.

### 4.2 Ranked candidates

| # | Candidate | Source | Code or idea | Note |
|---|---|---|---|---|
| 1 | Outcome text bank: the rules produce verb, result band and conditions; data picks the readable line; a plain default always exists | `0810740e:src/narrator.py` (seed table and roll bands); fallbacks in `HEAD:src/dgt_engine/engine/chronicler_engine.py` | Idea, tiny table to retype | Replaces the narrator with reviewed YAML text |
| 2 | Verb by situation-tag modifier table, each entry with a readable reason ("Too dark to see clearly") | `154a0238:src/quartermaster.py`; `DC_TABLE` in `HEAD:src/dgt_engine/game_engine/quartermaster.py` | Data and idea | Tags and verbs become hard words; reasons stay soft |
| 3 | Menu entry as `{hard id, soft label, stat}`, with a test that the label is never re-parsed | `227c341a:src/voyager_logic.py` and the log evidence | Idea and test case | Cheapest lesson here |
| 4 | Objective blueprint (success verb, success state, method weights) plus a validator rejecting unknown words, unknown keys and unreachable objectives | `06355e2d~1:scenario_heist.json`; `HEAD:src/dgt_engine/game_engine/objective_factory.py` | Data and idea | Use the old mismatch and `stealth` gap as failing cases |
| 5 | Rule-driven auto-player for coverage runs: score legal actions, penalise repeats, favour goals | `57c295ee:src/voyager_agent.py` | Idea | Must call the real rules; the original duplicated the difficulty maths |
| 6 | Per-NPC memory: bounded disposition number and closed flags, scoped to a place | `87921b6f` and `66b46793` (state and Emerald City) | Idea | Free tags such as `owes_money` need to be declared words |
| 7 | Last Appointment story bible, beside its dialogue data | `096fa134~1:src/apps/last_appointment/data/STORY_BIBLE.md` | Data (soft text) | Adds to the earlier survey's dialogue candidate; same theme caution (the story is about Death) |

Reuse is worth little as code: the best items are tables of a few dozen lines.

### 4.3 Leave

- Embedding model and vector files on device, and the free-text parser generally. If a desktop-only text input is ever wanted, the example sentences are a starting test set.
- The model-as-judge Arbiter and the free-text matching rules.
- `d20_core.py` as code: unused advantage path, duplicate method, and it reseeds the global random generator.
- World database, history, faction and legacy stack: large, database-bound, unreached. "Past avatars leave marks" and "history leaves tags on places" are the only ideas to note.
- NEAT pilots, fleet and server code, DGT SDK layers, Godot and Rust work, agent toolchain.
- Tiny Farm images and harvested sprites: third-party, no licence found, present only in history.

## 5. Changes and corrections to the earlier survey

| Earlier claim | What history shows |
|---|---|
| Story starts at "Era A, DGT Platform SDK" | Starts 02-05 as an LLM text RPG. "DGT" naming comes 02-07; `pyproject.toml` appears that day; "Platform 1.0" is `0eb47388`, 02-12 |
| Era order inferred; Era D after C | Order of A to C holds. C and D overlap: the shared layer starts 02-21 and the agent toolchain 02-22 |
| `src/dgt_engine/` is dead and "duplicated by later layers" | Static unreachability stands, but it holds the renamed original code. Its intent resolver is the only implemented one in the live tree; the `game_engine` version is a stub |
| Godot and Rust are side work of Era A | Rust 02-07; Godot 02-14, just before the restart |
| `ARCHIVE.md` says workflows were removed, yet three remain | They were removed in `12838977`, after the snapshot commit. True of the source repo, false of the snapshot |
| Licence holder differs from the studio's | The old repo changed the holder line in `f5fc11d0`, also after the snapshot. The snapshot carries the older line. The owner should still confirm |
| "No such image files are tracked" (Tiny Farm) | Not in the final tree, but tracked in history (`1a62a41d`), with several hundred harvested files (`da52af33` on), removed `06355e2d` |
| `turbo_shells` has no folder | None was ever committed. Turtle code lived in `dgt_core/simulation` and `apps/tycoon` |
| `demos/README.md` names a missing `dice_roller.py` | Never committed |
| `apps/tycoon` imports missing modules | Cause: written 02-13 against `dgt_core`, renamed the same day |
| No sound or music | Holds for all history: no audio file was ever added (by file extension) |
| Handheld history is one launcher script | There was also a compatibility module and an optimisation document (02-07) |
| A committed virtual environment | History also holds a second environment tree and about 1,300 Rust build files, since removed from the live tree |
| Last Appointment data listed | Its story bible existed and is missing from the snapshot |

One more history effect: a bulk find-and-replace script (`clean_legacy.py`, around `50994c30`, 03-03) renamed words across the tree, including archived and origin code; a "Coastal Town" seed became "Tundra Town". Old text is safest read from a commit before 03-03.

## Secrets

A pattern search of history patches for common key shapes (virtual environments and shader caches excluded) matched nothing. This is not proof of absence; databases, pickles and other binaries were not examined.

## Not read

- Most file bodies. Many inventory descriptions come from module headers, paths and commit stats.
- Most of the 3,630 commit messages; sampled around phase boundaries. Diffs were read only where cited.
- Rendering code (covered separately), Rust and C# source, agent toolchain internals.
- Session logs, agent files, ADRs and design documents, apart from a few headers.
- Test bodies; no pass or fail claim was checked.
- Debug logs beyond the counts above. Database, vector and image contents. Third-party licences.
- Whether anything installs or runs.

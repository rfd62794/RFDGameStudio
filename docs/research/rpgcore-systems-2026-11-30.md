# rpgCore: systems and capability sweep

Third study of the retired project rpgCore (3630 commits, 2026-02-05 to 2026-09-13; final `main` is `829c0989`), dated
2026-11-30. It covers everything except world generation (covered separately) and rendering (see the rendering report).
Nothing was checked out, run, imported, built or installed. Every "works" or "breaks" statement comes from reading
source and searching history.

**How to read references.** `rev:path` works with `git show rev:path` in the rpgCore history. `HEAD` is `829c0989`.
`studio:` is the current studio repository (a working branch, which may differ from `main`).

**State.** complete (reads as a whole path), partial, stub, broken (certain or near-certain failure in source),
design (document only). **Wired.** yes (reached from a final app), app (only inside one app), no (nothing calls it),
deleted. Entries marked "outline" were judged from class and function names or short excerpts.

## 1. Capability catalogue

Studio column: "none" means none was found in the folders searched.

### A. NPC minds, perception, memory, social

All `dgt_engine` entries are the renamed older code that no final app reaches.

| What it did and how | Reference | Dates | State / wired | Studio |
|---|---|---|---|---|
| Persona engine: seeded NPC from position (2 to 4 of 11 traits, four 0-1 knobs, tags); mood with timed decay; per-entity standing clamped to -100..100; faction standing table with six named bands; dialogue tone = mood word plus a suffix from one trait. The daily routine is an hour-to-activity map the generator never fills | `HEAD:src/dgt_engine/narrative/persona.py` | 02-07 to 02-13 | partial / no | `ts/src/engine/shared/personGenerator/` generates people; no mood or memory found |
| Entity AI: guard, merchant, bandit, animal, noble patterns (speed, sight range, radius, allowed states and goals); SQLite store with an event table | `HEAD:src/dgt_engine/logic/entity_ai.py` | 02-06 to 02-13 | partial (outline) / no | `shared/aiBehavior/` (steering and state machine) |
| Perception tiers: near gives full detail; mid gives only cues (smoke, light, sound with distance decay); far gives terrain; weather and dark or bright tags scale visibility; stats widen range | `HEAD:src/dgt_engine/logic/perception.py` | 02-06 to 02-13 | partial / no | none |
| Relationship graph: per room, per NPC disposition, free flags, last turn; only the current room is sent to the model | `HEAD:src/dgt_engine/engine/game_state.py` | 02-05 to 02-13 | complete as data / no | none (see history report) |
| Fact store: subject, relation, object, importance; records places visited and quests done | `HEAD:src/dgt_engine/narrative/chronos.py` (`Fact`, `FactEngine`) | 02-07 to 02-13 | partial / no | none |
| Trait library: 66 traits, each with per-verb difficulty changes, per-faction reputation changes and keywords (plus a 384-number embedding) | `HEAD:src/dgt_engine/vector_libraries/trait_library.py` | 02-06 to 02-13 | partial / no | none. The tables are the useful part |
| Character archetypes: stat array, skills, starting items, trait picks | `HEAD:src/dgt_engine/game_engine/character_factory.py` | 02-06 to 02-13 | partial (outline) / no | none |
| Actor decisions: pick the best nearby object by (100 - distance) x material value; intent, navigator and pawn modules; controller that follows quest, script, then exploration | `HEAD:src/dgt_engine/game_engine/actors/` | 02-07 to 02-13 | partial (outline) / no | `ts/src/engine/playtest/policies.ts` (greedy) |
| Colony sympathy: named units keep 0-100 trust; closed set of causes in the overworld (flawless win +3, protecting neighbours +5, retreat -3, nearby attack -10, isolation -2); decay every third idle day; above 60 a dice check may make the unit defect; each change appends a history line | `HEAD:src/apps/slime_clan/colony.py`, `.../scenes/overworld_scene.py` | 02-21 to 03-03 | partial / app | `games/slimeworld/favors.lua` is related (not compared) |
| Creature temperament: curiosity, energy, affection, shyness drive wander timing, edge-seeking, following or fleeing the cursor | `HEAD:src/shared/ecs/systems/behavior_system.py`, `HEAD:src/shared/entities/creature.py` | 02-23 to 02-28 | complete / app | none |
| Enemy stance: tactical enemies turn defensive at half health, mindless ones flee at a quarter; fixed multipliers | `HEAD:src/shared/combat/stance.py` | 02-22 | complete / app | none found |

### B. Quests, objectives, narrative direction, dialogue

| What it did and how | Reference | Dates | State / wired | Studio |
|---|---|---|---|---|
| Quest stack: four types, five statuses, priority order, level gate, time limit; NPC quests only if willingness > 0.3; per-chunk 5% side task; biome-to-quest-kind table; reaching the target tile completes main and discovery quests | `HEAD:src/dgt_engine/narrative/chronos.py` | 02-07 to 02-13 | partial / no | `games/slimeworld/codex.lua` contracts and petitions |
| Quest dashboard ("weaver") | `HEAD:src/dgt_engine/tools/weaver.py` | 02-07 to 02-13 | broken: asks for fields and a type the quest model does not have / no | none |
| Goal objects with method weights; per-location objective templates | `HEAD:src/dgt_engine/game_engine/objective_factory.py` | 02-06 to 02-13 | see history report | none |
| Director: scripted beacon queue (target, scene name, header, optional teleport) with modes and playback speed | `HEAD:src/dgt_engine/logic/director.py`, `playbook.py` | 02-07 to 02-13 | partial (outline) / no | none |
| Subtitle writer: hashes position, turn and place; picks a template for the kind of change | `HEAD:src/dgt_engine/engine/chronicler.py` | 02-07 to 02-13 | partial / no | `engine/framework/events.lua` supplies the events |
| Narrative pre-cache: queue likely replies by distance and priority; drop all when heading turns more than 45 degrees or jumps | `HEAD:src/dgt_engine/narrative/predictive_narrative.py` | 02-07 to 02-13 | partial / no | not needed offline |
| Context minifier: keep only tags relevant to the verb, cut to a token budget | `HEAD:src/dgt_engine/foundation/utils/context_manager.py` | 02-06 to 02-13 | partial / no | harness idea only |
| Closed intent registry: ten frozen "laws" (stat, target needed, narrative seed words, validation rule names, forbidden modifiers) | `91a0c44e~1:src/core/intent_registry.py` | 02-07 to 02-08 | complete as data; used only by validation scripts / deleted | ADR-029 vocabulary is the stronger form |
| Simulator host with observer interface and a ten-intent tag list | `91a0c44e~1:src/core/simulator.py` | 02-07 | partial (outline) / deleted | `framework/events.lua` |
| Conversation graph: nodes, edges, required flags and keywords, flags set on entry | `HEAD:src/shared/narrative/` | 02-21 | complete / app | draft rules runner directive; Scrapyard dialogue selector |
| Dialogue content: 21 beats, 80 replies, five stances, no dangling links, five endings; room brightness and white room per beat | `HEAD:assets/demos/last_appointment/appointment.json` | 02-21 to 03-03 | complete data / app (scene's single-event input method is empty, see rendering report) | none |
| Loot-to-story bridge: extraction pays scrap and credits; story pages unlock at 1, 5, 10, 25 successes; failure adds a clone number and a med-bay line | `HEAD:src/dgt_engine/game_engine/` survival game, `HEAD:src/dgt_engine/narrative/narrative_bridge.py`, `HEAD:archive/stories/` | 02-08 to 03-01 | partial: the fourth page does not exist / no | none |
| Battle and race story templates; "legendary" after five wins | `17273e8b~1:src/dgt_core/simulation/narrative.py`; output in `HEAD:data/narratives.json` | 02-07 | complete / deleted | none |
| Death records: graveyard with death save (veterans get a bonus, a bad-luck penalty after three recent deaths), cause-based epitaph, funeral text, paid resurrection | `17273e8b~1:src/dgt_core/tactics/` (`death_arbiter.py`, `graveyard_manager.py`, `stakes_manager.py`) | 02-07 | partial / deleted | none |

### C. Economy, loot, items, crafting

| What it did and how | Reference | Dates | State / wired | Studio |
|---|---|---|---|---|
| Trade loop: base price x place multiplier x daily factor 0.8-1.2, 10% spread; cargo cap; connected-location graph with path search; encounters on 15% or 40% of trips (message only); ship upgrades | `HEAD:src/apps/space_trader/` | 02-22 | partial / app | `slimeworld/economy.lua` (`calculate_market_price`, recent-sales count); `systems/market.lua` is betting |
| Item, five-slot inventory, unidentified items, weighted loot table (depth argument unused) | `HEAD:src/shared/items/` | 02-22 | complete / app | `systems/inventory.lua`; no loot table found |
| Fixed loot lists and 60% or 30% drops; 20% chance of a named artifact built from base item, faction prefix, era suffix and event | `HEAD:src/dgt_engine/game_engine/loot_system.py`, `HEAD:src/dgt_engine/logic/artifacts.py` | 02-06 to 02-13 | partial / no | none |
| Tycoon: wallet, trait-priced shop, price multiplier that drifts within 0.5-1.5 by earnings against spending; day cycle with action cap; stable with stamina | `HEAD:src/apps/tycoon/systems/`, `HEAD:src/dgt_engine/dgt_core/systems/day_cycle_manager.py` | 02-13 | broken imports (earlier survey) / no | none |
| Pilot hiring: price rises on wins and falls on losses; half refund on dismissal; auditions | `17273e8b~1:src/dgt_core/simulation/pilot_registry.py`, `fleet_service.py` | 02-07 | partial / deleted | none |
| Tournament: 16-entry bracket with odds from win rate, power, generation and earnings | `17273e8b~1:src/dgt_core/simulation/tournament.py` | 02-07 | partial (outline) / deleted | `systems/odds.lua` |
| Shared session: gold, scrap, food; garden rooms; known cultures and standing | `HEAD:src/shared/session/game_session.py` | 03-01 | partial / app | none shared |
| Achievements: stat, threshold, comparison, unlock time | `HEAD:src/dgt_engine/systems/body/systems/status_manager.py` | 02-12 to 02-13 | partial (outline) / no | none |
| Crafting, rarity tiers, affixes, shop rooms | `HEAD:docs/reference/DUNGEON_DESIGN.md` | 03 | design | none |

### D. Genetics, breeding, teams, progression, stats

| What it did and how | Reference | Dates | State / wired | Studio |
|---|---|---|---|---|
| Slime genome: shape, size, colours, pattern, accessory, temperament, six culture weights, parents, mutations; eight tiers derived from the culture set; stage from level opens abilities | `HEAD:src/shared/genetics/genome.py` | 02-23 to 03-03 | partial, adjacency table wrong (surprise 5) / app | `games/slimeworld/breeding.lua` |
| Allele-style breeding: blend culture weights with up to 15% proportional noise and renormalise; stats average with 10% noise; looks mostly from the purer parent | `HEAD:src/shared/genetics/breeding_system.py` | 03-02 | broken in the app (surprise 2) / app | as above |
| Older breeding: pick per trait, 5% mutation (15% with a Void parent), stats move 10% toward a per-culture cap, elder accessory bonus | `HEAD:src/shared/genetics/inheritance.py` | 02-23 to 03-03 | complete / used for random slimes | `systems/genetics.lua` (horses) |
| Parent cost and gate: parents lose a level unless elder; level must exceed the last breeding level | `HEAD:src/apps/slime_breeder/scenes/breeding_scene.py` | 02-27 to 03-03 | lock field present; breeding path broken / app | `calculate_breeding_cost` |
| Six-stat block: base x stage x growth + culture + equipment | `HEAD:src/shared/stats/stat_block.py` | 03-02 to 03-03 | partial (surprise 4) / app | none shared |
| XP awards: one activity table, culture amplification, diminishing return, 5 to 10% "breakthrough" | `HEAD:src/shared/progression/xp_system.py` | 03-03 | complete / no (tests only) | none |
| Roster, four teams, locks while away; canonical creation factory with validation; roster-to-registry sync with rollback | `HEAD:src/shared/teams/roster.py`, `.../genetics/entity_template.py`, `.../state/roster_sync.py` | 02-27 to 03-03 | save broken (surprise 3) / app | none shared |
| Turtle genetics: paired colour and pattern alleles, several genes per speed, stamina and wits, lineage log | `17273e8b~1:src/dgt_core/simulation/breeding.py`, `genetics.py` | 02-07 | partial / deleted | `systems/genetics.lua` |
| Typed gene schema with ranges and pure crossover variants (random, forced dominant, blended) | `HEAD:src/dgt_engine/foundation/genetics/` | 02-13 to 03-01 | complete (outline) / no | ADR-029 ranges |
| Ship genomes; fragment traits inherited when asteroids split | `HEAD:src/dgt_engine/game_engine/ship_genetics.py`, `HEAD:src/game_engine/systems/body/fracture_system.py` | 02-07 to 03-01 | partial (outline) / partly app | none |

### E. Combat families

| Family and technique | Reference | Dates | State / wired | Studio |
|---|---|---|---|---|
| d20 resolution (four implementations) | see earlier reports; also `HEAD:src/dgt_engine/mechanics/d20_system.py` | 02-06 to 02-21 | mixed | `primitives/resolution.lua` (`resolve_check`) |
| Initiative queue, speed sorted, stable ties | `HEAD:src/shared/combat/turn_order.py` | 02-22 | complete / app | none found |
| 3v3 auto battle: shape sets stats, hat sets role; taunt, taunt break, crit focus, heal that scales with missing health and is capped at 30% | `HEAD:src/apps/slime_clan/auto_battle.py` | 02-21 to 03-03 | partial / app | `systems/combat.lua` (part-based) |
| Squad movement map that launches the auto battle; grid conquest where win chance = strength share (tiles held plus 3 per adjacent) | `HEAD:src/apps/slime_clan/battle_field.py`, `territorial_grid.py` | 02-21 to 03-03 | partial / app | `games/slimeworld/territory.lua` |
| Culture rock-paper-scissors: two triangles in sumo; a two-wins web in documents and demos | `HEAD:docs/engine/GDD/CULTURE_COMBAT.md`, `HEAD:docs/engine/SDD/STAT_SYSTEM.md` | 03 | inconsistent | `ts/src/engine/shared/wheelRelation.ts` |
| Sumo: score = 0.5 attack + 0.3 health + 0.2 speed, 15% culture bonus | `HEAD:src/apps/slime_breeder/scenes/scene_sumo.py` | 03-02 to 03-03 | stat comparison only; physics is design | none |
| Tower defence: temperament picks tower type; upgrades +10% with rising cost; waves scale | `HEAD:src/shared/ecs/`, `.../scenes/scene_tower_defense.py` | 02-28 to 03-03 | broken (surprise 6) / app | `games/choke_point` (not compared) |
| Vector-space fleets: orders (free, focus, rally, defend) fed to pilot networks; priority queue that avoids overkill | `17273e8b~1:src/dgt_core/tactics/` | 02-07 | partial / deleted | none |
| Turn-based party built from ship genomes (role from hull, stats from trait weights) | `17273e8b~1:src/dgt_core/engines/shells/` | 02-07 | partial (outline) / deleted | none |
| Early combat resolver (initiative, tag bonus, 50-round cap); status effects with four stacking modes | `HEAD:src/dgt_engine/game_engine/combat_resolver.py`, `HEAD:src/game_engine/systems/body/status_manager.py` | 02-07 to 02-21 | partial (outline) / no or partly | none found |

### F. Expeditions, dungeon runs, racing, ECS

| What and technique | Reference | Dates | State / wired | Studio |
|---|---|---|---|---|
| Expeditions: six zone rows (minimum stage, risk word, resource weights, duration, stat growth); success = risk base x (0.5 + squad power), clamped 10-95%; permanent loss only on failed high-risk trips | `HEAD:src/shared/dispatch/` | 03-01 to 03-02 | broken end to end (surprise 1) / app | `games/slimeworld/missions.lua` (`launch_dispatch`, one cycle) |
| Dungeon: main path plus one or two branch rooms, fog reveal; separately a seeded zone strip the party walks, stopping at fights and treasure; squad templates by depth | `HEAD:src/apps/dungeon_crawler/world/`, `HEAD:src/shared/dungeon/` | 02-22 to 03-02 | partial / app | Scrapyard zone ladders (branch) |
| Hall of Ancestors: every named hero's class, depth and cause of end | `.../ui/dungeon_session.py` | 02-22 on | partial: not carried in the shared save / app | none |
| Racing: mass from size, jump, scooter and roller movement profiles, terrain modifiers | `HEAD:src/shared/racing/`; older energy and terrain referee in `HEAD:src/dgt_engine/systems/race/` | 02-13 to 03-02 | complete (outline for older) / app | `games/horse_racing` |
| ECS: registry keyed by creature id and component type, with deactivate; systems return forces | `HEAD:src/shared/ecs/` | 02-28 | complete core; the runner is unused in tower defence / app | none |
| Arcade slice: waves, safe spawn circle with edge fallback, fracturing, object pools | `HEAD:src/apps/asteroids/`, `HEAD:src/game_engine/systems/body/`, ADR 202 under `HEAD:archive/legacy_docs_2026/adr/` | 02-12 to 03-03 | partial (outline) | `primitives/physics.lua` |
| Territory simulations: pressure to claim, supply by graph search from a capital, collapse | `HEAD:demos/culture_node_wars.py`, `culture_wars.py`, `conway_cultures.py`; `HEAD:docs/engine/SDD/CONQUEST_TERRITORY.md` | 03-03 | complete standalone / no | already present: `update_planet_supply_and_pressure` in `slimeworld/codex.lua` |

### G. Evolved AI and training

| What and technique | Reference | Dates | State / wired | Studio |
|---|---|---|---|---|
| NEAT-library pilots: ten sensed values, thrust, turn, fire; headless dogfights; chess-style ratings; novelty score; selection biased by prestige | `17273e8b~1:src/dgt_core/simulation/neuro_pilot.py`, `training_paddock.py`, `evolution/selection.py` | 02-07 | partial; the committed report shows no shots fired by the "elite" / deleted | none |
| Home-grown "NEAT": one hidden layer, 5% chance to add a node (zero-weight in), uniform crossover; no species or connection genes | `HEAD:src/dgt_engine/game_engine/neat/` | 02-12 to 02-13 | complete but simpler than its name / no | none; `ts/src/engine/tuning/sweep.ts` sweeps numbers |
| Fixed-weight network file and training loop | `HEAD:data/best_pilot_network.json`, `HEAD:src/apps/space/training_loop.py` | 02-12 | partial | none |
| Three small networks (avoid, fight, collect) with a priority arbiter | `HEAD:src/dgt_engine/game_engine/tri_brain.py` | 02-12 | partial (outline); random weights at creation / no | none |
| Learning layers: 3-second memory with stress and near-miss records; extraction of stable input-output "techniques" into a shared JSON library; parent queue that spawns mutated successors | `.../game_engine/logic/`, `HEAD:src/dgt_engine/foundation/persistence/successor_registry.py` | 02-12 | partial; library holds 15 recorded techniques / no | none |
| Culture inheritance, scavenger and tournament demos | `HEAD:src/apps/space/` | 02-12 to 03-03 | broken imports (earlier survey) | none |

### H. Autonomous play and testing

| What | Reference | State | Studio |
|---|---|---|---|
| Scored auto-player | history report | see there | `ts/src/engine/playtest/` (policies, stall and non-finite checks) is ahead |
| Determinism: repeat 10,000 ticks with one seed and compare; d20 repeatability script; stress and burn scripts | `HEAD:tests/benchmarks/test_determinism.py`, `HEAD:archive/legacy_root_2026/scripts/validate_deterministic.py` | partial; excluded from the default test run | `framework/rng.lua`, `framework/harness.lua`; `resolution.lua` still calls `math.random` |
| Architecture checks: import-tier checker, import-graph and dead-module "sweeper", drift pattern finder | `HEAD:archive/legacy_root_2026/scripts/tier_enforcement_check.py`, `sweeper.py`; `HEAD:archive/legacy_refactor_2026/tools/prune_drift.py` | complete or partial (outline) | `tests/test_archive_isolation.py` is related |
| Circuit breaker, error recovery with "which parts may degrade" list, performance monitor | `HEAD:src/dgt_engine/foundation/utils/`, `91a0c44e~1:src/core/error_recovery.py` | partial (outline) / no | `ts/src/engine/diagnostics/` |

### I. Assets, data formats, saves, cross-game identity

| What and technique | Reference | Dates | State / wired | Studio |
|---|---|---|---|---|
| Materials with `inherits`, objects with dice checks and triggers, templates, prefabs with "logic beacons" | `06355e2d~1:assets/objects.yaml`, `materials.yaml`, `prefabs.yaml` | 02-07 | data deleted, loaders remain | ADR-029/030, `studio/loader.py` |
| "Raw file" loader: version picks a parser; unknown fields are absorbed; a failed load switches on built-in fallback objects | `HEAD:src/dgt_engine/assets/sovereign_schema.py`, `raw_loader.py` | 02-07 to 02-13 | partial / no | opposite policy to ADR-029 (unknown hard word is an error) |
| Binary pack: YAML to one memory-mapped file (magic, version, checksum, compressed pickle) with caches and prefab factory | `HEAD:src/dgt_engine/foundation/utils/asset_baker.py`, `HEAD:src/dgt_engine/models/` | 02-07 to 02-13 | partial: header says data starts at byte 32, it starts at 40, the loader searches for the compression marker; loading unpickles the file | do not copy |
| Entity templates and config schemas with validation | `HEAD:assets/demos/asteroids/space_entities.yaml`, `HEAD:src/game_engine/foundation/` | 02-14 to 03-01 | the final YAML is stored as UTF-16 | `ts/src/engine/schemas/` |
| Save manager: temp file, backup copy, replace; falls back to backup; version below 2 ignored | `HEAD:src/shared/persistence/save_manager.py` | 03-01 to 03-03 | complete writer, lossy content | `framework/save.lua` (checksum, migrations) is ahead |
| Cross-game pilot record: one row per ship with totals per engine and a feat history with trait snapshot | `17273e8b~1:src/dgt_core/kernel/universal_registry.py` | 02-07 to 02-08 | partial / deleted (kernel copy in `dgt_engine`) | `shared/saveNamespace.ts`; no shared creature |
| Locker, registries and single "universal packet" for creatures | `HEAD:data/locker.json`, `HEAD:src/dgt_engine/foundation/registry.py` | 02-08 to 02-13 | partial (outline) | none |
| "Soul" shared across six games | `HEAD:docs/reference/LIVING_WORLD.md`, `THE_LIVING_WORLD.md` | 03 | design | none |

### J. Entry points, handheld, contracts

| What | Reference | State | Studio |
|---|---|---|---|
| Final launcher: manifest, registry, `--list`, `--run`, `--info`; no argument opens the slime menu | `HEAD:game.py`, `HEAD:src/launcher/`, `HEAD:demos.json` | partial; manifest statuses unreliable | `publishing/`, decided registry |
| Many earlier launchers (theater, universal, premiere, trinity, platform launcher) | `HEAD:archive/legacy_refactor_2026/`, `HEAD:src/apps/dgt_launcher.py` | broken or archived | none |
| Local-first split: simulation server publishes state snapshots through a bounded queue or socket to replaceable views | `17273e8b~1:src/dgt_core/server.py`, `client.py`; `HEAD:archive/legacy_refactor_2026/README_ADR_123_LOCAL_FIRST.md` | partial (outline) / deleted | hosts and `load_game`/`call` contract |
| Handheld: detect device, rotate 90 degrees, cap frame rate, ships and memory; launcher expects a bundled desktop Python and uses a variable it never sets for it | `17273e8b~1:src/dgt_core/utils/miyoo_compat.py`, `HEAD:archive/legacy_root_2026/scripts/launch_miyoo.sh` | stub in practice; detects any ARM Linux as the device | `studio:hosts/` is real |
| Protocol files, Result type, dependency injection container, command queue with validation, four-"pillar" facades | `HEAD:src/dgt_engine/foundation/interfaces/`, `.../di/`, `.../game_engine/dd_engine.py`, `c_style_facades.py` | partial (outline) / no | ADR-025 contract |
| Input priority router, render pipeline, scene context | `HEAD:src/shared/engine/` | see rendering and earlier survey | `framework/{scene,focus}.lua` |

### K. Agent toolchain (planning, specification, review)

This area is development tooling rather than game code; its comparison is left out of this report. Its main techniques: typed planning records with a link validator, deterministic checks run before any model step, a symbol map that gives briefs real paths, and agents configured by data files.

### L. Systems designed and never built (or only partly)

| Design | Core idea | Reference |
|---|---|---|
| Personality | Six axes derived from existing culture weights; small experience deltas from a closed event list; computed on read; evaluated only on behaviour changes; drives idle habits, zone preference and dialogue manner. Only the derivation exists in code | `HEAD:docs/world/GDD/PERSONALITY_SPECIFICATION.md` |
| Lifecycle | Six stages gating dispatch, breeding and gear; mentoring; a permanent lore record of elders | `.../LIFECYCLE_SPECIFICATION.md` |
| Core loop | Breeder, conqueror and wanderer loops; manual, auto or idle control per system; minigames as training; overnight conquest tick; two battle modes on one map | `.../SYSTEMS_MAP_DESIGN.md` |
| Living colonies | Persistent maps from a seed, named veterans, buildings, hawk and dove colonies | `.../COLONY_SYSTEM.md` |
| Diplomacy and story | Five standing levels per culture; four-phase arc ending in a leave-or-stay choice | `.../NARRATIVE_ARC.md`, `docs/engine/SDD/GAME_INTEGRATION.md` |
| Grid backpack, run levels, meta unlock tree with depth gates | Item shapes in a grid; points spent on permanent unlocks | `HEAD:docs/world/GDD/RPG_SYSTEMS_DESIGN.md` |
| Procedure log | Every state change is a serialisable object, for replay, undo and recovery | `HEAD:docs/engine/SDD/ECS_EXTENSIONS.md` pattern 1 |
| Zone inventory | Typed slots with capacity and allowed stages | same, pattern 4 |
| Minigame tree | Sumo, bowling, king of the hill, hurdles, volleyball, climbing, beauty contest, all from existing stats | `HEAD:docs/agent_memory.md` |
| Sumo opponent | Predict the trajectory N ticks ahead; three phases; personality as thresholds and look-ahead | `HEAD:docs/engine/SDD/SLIME_AI_BEHAVIOR.md`, `SUMO_PHYSICS.md` (working form in `demos/slime_soccer.py`) |
| Test tiers | Run by priority and dependency rather than everything | `HEAD:docs/engine/SDD/TEST_SUITE_OPTIMIZATION.md` |

## 2. Surprises: not in the two earlier reports, or different from them

The history report calls the last-era game systems "partial" or "shared module". Several headline loops cannot work at
all, while tests pass on stand-ins. All are static readings at `HEAD`.

1. **Expeditions can never start or finish from the app.** The dispatch check requires `can_dispatch` on each slime;
   only the genome has it, and the tests set it on mock objects. The panel builds a private dispatch system, would add
   the record twice, and reads a value it has just cleared. The garden then reads `end_tick` (the record has
   `return_tick`), calls the resolver without the squad, and treats the returned dictionary as an object. Saved sessions
   always write an empty dispatch list. (`src/shared/dispatch/`, `ui/dispatch_panel.py`, `ui/scene_garden.py`,
   `shared/session/game_session.py`)
2. **The newer breeding system returns nothing for real slimes.** It asks the genome whether it may breed; that depends
   on `genome.level`, which no roster path ever sets above 0. The roster uses its own level field, so the screen lets
   you choose parents, then reads stats from an empty result. The tests build genomes with level 4.
3. **Hybrid genetics do not survive a save.** `Roster` defines `to_dict` twice; the later "legacy" one wins and omits
   culture weights, parents and mutations (the creature serialiser omits them too). On load, weights are rebuilt as a
   single pure culture, so the 63-combination, eight-tier system collapses.
4. **Progression is disconnected.** The XP system and the builder that reads stat XP have no callers outside tests.
   The roster's stat block passes no level, so every slime is computed at the 0.6 hatchling factor. At least four
   level curves coexist (5 + 2 x level; 100 x next level; total XP / 100 in the contract; a flat 100 in sumo).
5. **The culture wheel in code contradicts the design.** The adjacency table is not symmetric and its "opposites" pair
   Ember with Crystal, which the design names as neighbours. An Ember and Crystal slime is classed as the clashing
   tier instead of the neighbouring one.
6. **Tower defence cannot play.** No code ever gives a tower a target (the finder returns a zero vector) and firing
   requires one; enemies are never moved; the lives counter is never reduced. Sumo has no physics; it compares scores.
7. **The agent "swarm" simulated its work.** The task executor writes a one-line "Stub for ..." file, only warns when
   tests fail, checks that files exist, runs `git add -A` and commits as a feature. One such stub is still in the shared
   code (`src/shared/ecs/components/render.py`). Specialist executors sleep and report random counts of issues and
   docstrings. A status audit is a hand-written table that cites app folders that never existed.
8. **Most "session logs" are test output.** All 214 archivist logs in `docs/session_logs/` carry the unit test's fake
   report, because the test runs the real save path. Of 253 files there, only the other kinds (39) can be real runs, and
   6 of 20 strategist plans are offline fallbacks.
9. **The agent system silently lost its prompt files.** `b2c39191` (03-02) moved them all to an archive folder; the
   configs and loaders still point at the old folder, and a missing file loads as an empty string.
10. **Test numbers could not be trusted.** The "floor" is written as many different values (296 to 1001 across journal,
    prompts, validator and documents). The scribe counts collected tests and substitutes 443 if it finds no count. The default
    run excludes the integration, benchmark and verification folders, and integration tests still point at asset folders
    that have moved.

Smaller corrections: to the history report's point that there was no single closed vocabulary, add that a frozen intent registry did exist
for about a day (`91a0c44e~1:src/core/intent_registry.py`); only validation scripts used it, so the point holds for the game. The earlier snapshot
survey lists no studio equivalent for timed expeditions; `games/slimeworld/missions.lua` has a simple one. The home-grown
"NEAT" is plain weight mutation with node growth; a real NEAT library was used only in the code deleted on 02-08. No
error was found in the rendering report.

## 3. Candidates (ranked, at most ten)

Effort: S about a day or less, M a few days. Rough estimates.

| # | For | Candidate (source) | Code or idea | Effort | Risk | Licence or assets |
|---|---|---|---|---|---|---|
| 1 | Studio | Save round-trip test: build each saved thing from real data, save, load, compare every declared field (surprise 3) | Idea | S | Low. Check what the studio already tests first | None |
| 2 | Studio | "Dead loop" check in the playtest bot: across seeds, every declared action must succeed at least once and its counters must move (surprises 1, 2, 6). Use real constructors, never hand-built stand-ins | Idea | S to M | Needs a per-game adapter | None |
| 3 | Studio | Expedition table as data: zone id, minimum stage, risk word, duration in turns, returns, growth; seeded resolve in `engine/systems` (`shared/dispatch/zone_types.py`) | Idea and a small table | S to M | Second consumer needed; permanent loss may not suit the audience | Own code, MIT root licence |
| 4 | Studio | Derived personality: base from existing genes, bounded deltas from a closed event list, computed on read, evaluated on state changes | Idea (design only) | S to M | Keep it visible in play or it is wasted | None |
| 5 | Studio | Trust ledger: named causes with signed amounts, slow decay, threshold plus roll for joining, one readable history line each (`colony.py`) | Idea, a few dozen lines | S | Cause ids must be hard words; reword "defection" for all ages | Own |
| 6 | Studio | Milestone and ending text banks: pages at win counts, epitaph by cause, legend after N wins, wall of past runs | Idea and data shape | S | Write new text; old themes include death | Own; do not reuse old prose without a tone check |
| 7 | Studio | Distance-tiered awareness: near shows detail, mid shows cues (light, sound, smoke), far shows terrain | Idea | M | No current consumer; wait for one | None |

Leave: the swarm and executor code, the pickle asset pack, the tolerant "absorb unknown fields" loader, evolved pilots
(no studio need, weak handheld), model-driven narration. Confirm the licence holder line before moving any code
(see the rendering report).

## 4. Coverage

**Population.** 7,657 distinct paths ever tracked. 3,151 are virtual environments, build output or caches and were
excluded. Of the other 4,506: 2,374 Python, 46 Rust and C#, 745 Markdown, 661 JSON and YAML, 469 images and fonts,
34 binaries, 121 text and log files, the rest other. Test files (all history): 408. Session log paths: 337.
Python, Rust and C# collapse to 1,124 module versions by file name and class list; those names and class lists were all
listed and used to build this checklist.

**Depth.** Roughly 180 source files and 55 documents were opened, many only in part, with comments filtered out, or as
outlines. The rest are known only by path, class names or search hits.

**Checklist** (H covered here, P covered in part here, E covered elsewhere, U unread):

| Item | Status and note |
|---|---|
| NPC persona, entity AI, perception, memory, social | H |
| Traits, archetypes | P: headings and tables sampled |
| Quests, objectives, facts | H |
| Director, playbook, subtitles, pre-cache | P |
| Theater director, stage manager, movie engine, session manifest generator | E history and rendering for scope; bodies U |
| Original text RPG (resolver, arbiter, narrator, dice, auto-player, scenarios) | E history |
| Dialogue graph, dialogue data, story bible | H, E |
| Economy: trade, tycoon, hiring, tournament | H and P (tycoon and tournament outline) |
| Items, loot, artifacts | H |
| Crafting | H: design only |
| Genetics, breeding, teams, XP, stats (shared) | H |
| Turtle and ship genetics, older gene schema | P |
| Combat families | H; older resolvers P |
| Expeditions, dungeon | H |
| Racing | P |
| ECS, tower defence | H |
| Asteroids apps and arcade body systems | P: mostly names |
| Space apps with evolved pilots | P: outlines |
| Evolved AI engines, memory, successors | H and P |
| Auto-play, determinism, performance and architecture tooling | P |
| Contracts, protocols, DI, command engine, event shapes | P |
| Server and client split | P |
| Raw loaders, binary pack, templates, config schemas | P |
| Saves, cross-game identity | H |
| Entry points, launchers, manifests | P: archived launchers by name |
| Handheld | H; the optimisation document U |
| Agent toolchain: planning corpus, session agents, router, context builder, executor, validators | H |
| Agent toolchain: other swarm modules | U: about 45 modules (registry, routers, swarm coordinator and manager, messaging, boot, analyzers, reporters, monitors, remaining schemas and parser) |
| Agent prompts, configs, usage logs | P |
| Session logs | P: archivist logs tallied by search, about six read; the rest U (bulk, repetitive) |
| World and living-colony designs, constitution, stat, ECS, genetics, lifecycle, personality documents | P: several long documents read only to part way |
| Specification tooling documents and validation reports | P: one report read; the long origin spec by headings |
| Decision records | P: titles of archived ones, two or three openings |
| Archived summaries, guides, production and architecture documents, early root-level reports | U: titles or names only (historic self-reports) |
| `archive/` code (superseded variants, old scripts, old tests) | P: listed by class; bodies mostly U |
| `scripts/`, `tools/`, root test and debug scripts, `legacy_logic_extraction/`, `final_validation/` | U: names only |
| Test bodies | U except about six |
| World generation, history, world factions, legacy marks, delta saves, prefabs as maps, map editor, path finding | E world-generation study (legacy marks only skimmed here; path finding not opened here) |
| Rendering, UI widgets, dashboards, asset image tools | E rendering |
| Rust and C# | E rendering |
| Committed saves and data JSON | P: sampled |
| Databases, pickles, vector files, memory-mapped files, compiled libraries | U: binary, deliberately never loaded |
| Images, fonts | E rendering |
| Debug and run logs | U: history report counted the key ones |
| Local tool settings and environment example files | U: deliberately not opened |
| Environments, build output, lock files | U: not project capability |
| Audio | none ever existed (history report) |

Counted by row: 47 items. Fully covered here 10; partly covered here (including mixed rows) 22; covered elsewhere 6;
unread 8; never existed 1.

**Limits.** Nothing was run, so no behaviour, test count or training result is verified. "No caller" and "no equivalent"
mean a text search found none. The studio was searched only far enough to name equivalents.

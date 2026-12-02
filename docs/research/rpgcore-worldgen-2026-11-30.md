# rpgCore layered world generation

Read-only study of the full history (3,630 commits, 2026-02-05 to 2026-09-13). All dates are 2026.

How to read this:

- `rev:path` works with `git show rev:path`. `HEAD` is the last commit (`829c0989`).
- `R1` means `045e43ff~1`, the last commit before the first large rename on 02-13.
- "Wired" means a game or demo entry point reaches the code. "Tests only" means no such caller was found at the revisions searched.
- Findings are static readings unless marked **checked**. Checked items come from committed databases and logs, or from a small script of my own that re-implements a formula. No repository code was run.
- Python note: several files name a type they never import. On Python before 3.14 that stops the import. Python 3.14 evaluates annotations lazily, so the same file can load. The history holds both 3.12 and 3.14 bytecode, and the final project file pins 3.12.

## Bottom line

1. There was a real layered design: coordinate ledger, 1,000-year history, factions, time drift, entities, perception, legacy of past characters, artifacts. Most of it was written in about 20 minutes on the evening of 02-06 (`7ef8fab2` 22:59 to `e46d56ea` 23:18).
2. The layers were never joined into one working chain. The history simulator is only called by tests. The time engine drives its own empty faction list. Legacy marks do not feed artifacts. The narration step that should read history throws and prints a fallback line.
3. "Deterministic" was mostly a claim. History, factions, chunk contents, rooms and most demo generators use the unseeded global random generator. The two good seeded pieces are small: an MD5-keyed tile and point placement (02-07), and a dungeon road that takes its own seeded generator (02-28).
4. There were at least six generations of world code. None contains every layer. The 02-06 living world has the most layers; the 02-28 dungeon road and the 02-22 to 03-03 demo graphs are the parts that demos actually used.
5. For the studio: bring over shapes and failure cases, not code. The most useful items are stable seed streams, a map validator, a "gap" planner for events on a road, knowledge states per place, and bounded marks left by earlier runs.

## 1. The generations

| Gen | When | What a "world" was | Layers present | Wired |
|---|---|---|---|---|
| A. Room scripts | 02-05 to 02-06 | Hand-written rooms with exits; then random pick from small pools; then 8 linked templates and a validator | locations, props, NPCs, objectives | Yes: `src/game_loop.py` (starter campaign, then `location_factory`) |
| B. Living world | 02-06 evening | Endless (x, y, time) grid in SQLite with history, factions, time, entities, perception, legacy, artifacts | almost all | Partly: `run_game.py` builds factions and chunks |
| C. Drawn geometry | 02-07 | Rectangular zones, landmarks, portals, tile maps in YAML, prefab templates, one hand-made glade | geometry, objects | Partly: simulator and director use the zone map |
| D. Seed world | 02-07 to 02-08 | Tile or chunk grid from a seed string, interest points, seeded NPCs, quests, change records | seed, terrain, points, NPCs, quests, deltas | Yes for tiles and quests (`src/main.py`); delta saving not wired |
| E. Race terrain | 02-07 to 03-03 | Terrain cells and segments with speed and energy modifiers | terrain only | Not traced, except the demo race track |
| F. Demo graphs | 02-21 to 03-03 | Node maps, room graphs, event roads, territory ownership | graph, events, factions, saves | Yes, inside separate demos |

Most complete: **B** by number of layers. **D** is the nearest to a seed-to-save pipeline. **F** is the code most likely to have been played.

## 2. How the layers fed each other (generation B, with D beside it)

`-->` connected in code. `-x-` intended but broken or never called.

```
            history "world seed" (parameters, no random seed)
                          |
                 HISTORY EPOCHS (10 x 100 years)  <-x- no game path calls it
                          |
                          v
                 historical_tags table (one row per cell)
                          |
        +-----------------+------------------+
        | (factory only,  |                  |
        |  memory only)   |                  +--> ARTIFACTS --> loot item
        v                 |                  |
 hash(x,y) % 5 --> CHUNK (place, NPCs, items)|
                    ^   |    |                |
   TIME DRIFT ------+   |    +--tags--> FACTIONS (expansion priority)
   (3 fixed cells)      |                  |
        |               |                  v
        +-x- its own,   |            territory table --> NPC mood, dice penalty,
             empty      |                                artifact affinity
             factions   v
                    PERCEPTION (near / mid / far) -x-> context text (tests, UI helper)

 finished character --x--> LEGACY marks --x--> (only a UI helper reads them)
 all of it -x-> NARRATION (throws on history rows, prints a fallback line)

 Generation D:
 seed text --> tile or noise --> biome --> interest points --> quests
          \--> NPC personality
 base world + position-keyed deltas --x--> save file (manager never created)
```

## 3. The layers in order

### Layer 0. Seed

| Variant | Where | Form | Reproducible? |
|---|---|---|---|
| History "world seed" | `f5f0db55:src/utils/historian.py` | Resource, climate, population, starting factions, centre, radius | No random seed at all; it is only parameters |
| Predefined seeds | `R1:src/world_factory.py` | `river_valley` (water, temperate, 200 people, radius 4), `mountain_pass` (iron, cold, 100, 3), `coastal_town` (fish, temperate, 300, 5), `frontier_outpost` (wood, arid, 50, 2) | Same |
| Seed string | `71f6ebaa:src/engines/world_engine.py` | Text such as `SEED_ZERO`, `TAVERN_SEED`, MD5-hashed | Yes for tiles |
| "Master seed" | `99a49529:MASTER_SEED.md` | YAML blocks inside a document | Never read by any Python file (text search of history) |
| "Golden seed" | `52d7e6fb:final_validation/golden_seed_epoch_10.json` | `sha256("DGT_EPOCH_10_" + current time)`, first 8 hex digits | Different on every run; referenced only by validation and manifest scripts |
| "Seed Zero" | `06213971:Seed_Zero.json`, made by `tools/first_voyage.py` | Log of a 100-turn scripted play | Not a seed. **Checked:** all 100 turns failed (65 raised a missing-attribute error, 35 were not understood) and every location is `unknown` |
| Dungeon run seed | `HEAD:src/apps/dungeon_crawler/ui/dungeon_session.py` | Random 0 to 99999, kept on the session | Partly, see layer 2F |

Other files with seed-like names are not seeds either. `premiere_voyage_biome.json` (`14940733`) is a save taken after two turns. `WORLD_CHRONICLE.md` (`62d2f54c`) is the log of a scripted five-act walk.

### Layer 1. Terrain and biome

#### 1a. Hash tiles (best behaved)

`71f6ebaa:src/engines/world_engine.py` (02-07 09:05).

- Input: seed text, width and height (default 100 x 100; the tavern demo uses 50 x 50).
- Table: `p = [0..255]`; `b = md5(seed)`; for `i` from 255 down to 1: `j = b[i % 16] % (i+1)`; swap `p[i]`, `p[j]`.
- Per tile: `v = p[(x*374761393 + y*668265263) % 256] / 255`, which equals `p[(177x + 47y) % 256] / 255`.
- Bands: below 0.2 water (blocks), below 0.3 sand, below 0.6 grass, below 0.8 forest, else mountain (blocks).
- Extras: "special places" are found by scanning neighbours: a grass tile with two or more kinds around it, water beside land, forest with under 5 forest tiles in its 3 x 3. The tavern world then overwrites four tiles (spawn, two doors, goal).
- Output: tile type, walkable flag, small metadata.
- Determinism: fully deterministic. No global random, no `hash()`, no time in the base map.
- Faults: no spatial smoothing, so the map is a repeating lattice of speckle (period 256). About 40% of tiles block (water plus mountain), with no connectivity check. The shuffle only draws from 16 byte values. Changes are written into the base map itself, so the original cannot be recovered.

#### 1b. Chunked noise and biomes

`dc796697` (09:18) and `7acfac32:src/engines/world/world_engine.py` (09:38), the fullest form.

- Constants: world 50 x 50 (later 100 x 100), chunk 10, table 256, scale 0.1, 4 octaves, persistence 0.5, lacunarity 2.
- Table: start `[0..255]`; take the four 32-bit words of `md5(seed)` mod 256 as `s[0..3]`; for `i` in 0..255 swap `t[i]` with `t[s[i % 4]]`.
- Gradient at lattice point `(x, y)`: `h = t[(x+y) % 256]`; `(h%3 - 1, (h//3)%3 - 1)`.
- Noise: sum of four gradient-noise octaves with the curve `6t^5 - 15t^4 + 10t^3`, then `(sum + 1) / 2`.
- Biome: noise at `(x//10, y//10)`: below 0.2 water, below 0.4 forest, below 0.6 grass, below 0.8 mountain, else desert.
- Tile: water biome gives water; forest gives grass below 0.3 else forest; mountain gives stone below 0.4 else mountain; desert gives sand; grass gives water below 0.1, grass below 0.8, else stone. Water, mountain, wall and closed door block.
- **Checked** (own re-implementation): four table slots cannot shuffle 256 entries. For `SEED_ZERO`, 244 of 256 entries are simply `t[i] = i - 4`; for `TAVERN_SEED`, 242. The seed therefore changes little. Gradients also depend only on `x + y`. A 50 x 50 world came out as two to four biomes (for `SEED_ZERO`, 900 grass and 1,600 forest cells).

How the file broke during the day:

| Commit (02-07) | State by static reading |
|---|---|
| `dc796697` 09:18 | `get_biome` does not `await` the async biome function; `Any` not imported |
| `7acfac32` 09:38 | `await` restored. The most complete chunk generator, with interest points |
| `a68c243b` 09:48 | Interest-point call removed in favour of quest spawning; chunk constructor arguments no longer match the local class that shadows the imported one |
| `573ed4ea` 11:56 | Arguments changed again, still to the wrong class; point seed value switched from MD5 digits to Python `hash()` |
| `8cb486ea` 12:59 | Object spawning added; position helper removed; constructor mismatch remains |
| `253900f9` 13:13 | Constructor called positionally (fields shift); tiles stored in a dict keyed `(x, y)` but read as `tiles[y][x]`, so lookup fails |
| after the 02-08 move | The object loader in the new location has no `get_spawnable_objects`, so spawning fails |

**Checked** (committed logs, for example at `253900f9`): chunk errors around 09:30 ("coroutine object has no attribute value", missing biome names `WATER` and `GRASS`), matching later fixes. I found no committed log line that records a chunk generated successfully; success is logged at a level those logs may omit.

#### 1c. Race and strategy terrain (separate family)

| Piece | Where | Algorithm | Faults |
|---|---|---|---|
| Grid terrain | `HEAD:src/dgt_engine/systems/body/systems/terrain_engine.py` (02-13) | 160 x 144 cells; 34 water and 23 rough blobs, radius 2 to 5, fill chance `0.8 - 0.6*d/r`; one smoothing pass (take the neighbour type if at least 3 agree); centre path with 10% obstacles; cleared start and finish. Land friction 1.0; water 0.3, drain 0.5; rough 0.6, drain 1.5 | The seed is always replaced by the clock, so a seed passed to `regenerate_terrain` is ignored. Smoothing copies rows but not cells, so it edits the grid it is reading |
| Terrain race system | `HEAD:src/dgt_engine/systems/race/terrain_system.py` (02-13 to 03-03) | Eight types with speed, energy, difficulty, hazard (mud 0.6 / 1.5, water 0.4 / 1.2, sand 0.7 / 1.3, rock 0.5 / 1.4, rough 0.8 / 1.2, track 1.1 / 0.9), multiplied by body-trait bonuses (fins in water 1.5 speed, 0.8 energy). Test track cycles a fixed order in 200-unit segments | Deterministic; wiring not traced |
| Asset-to-terrain mapper | `17273e8b~1:src/dgt_core/simulation/terrain_mapper.py` (02-07) | Keyword match on asset names to terrain, first substring wins | A lookup table, not generation |
| Demo race track | `HEAD:src/shared/racing/race_track.py` | `generate_zones`: grass 200 to 400, then water, rock or mud 150 to 300, one lap copied per lap. `generate_track`: per 10 units, grass 50%, water 20%, rock 20%, mud 10% | Both unseeded and independent. Speed reads the second; the screen draws the first (`race_scene.py`), so drawn water and slow water differ |

### Layer 2. Locations

#### 2A. Rooms

- `R1:src/world_map.py` (02-06): three fixed places (tavern, plaza, gate) with tags, props, NPCs, direction links; the first game loop used them until `c0e0db7d`. Reputation adds tags, still used afterwards: law at -10 or less "Wanted Posters", -20 or less "Heavy Guard Presence", otherwise 10 or more "Friendly Guards".
- `R1:src/location_factory.py`: templates tavern, plaza, dungeon; random name of 4, 2 to 3 tags, 2 to 3 props, 1 to 2 NPCs; fixed three-room chain. Unseeded. Wired into the terminal loop.
- `5d2b8d3f:src/world_factory.py` (22:38): 8 templates with direction links plus two scripted act sequences. **Eight exits point at templates that do not exist** (`market`, `rooftop`, `crypt`, `surface`, `treasure_room`, `cell_block`, `cave_entrance`, `ruins`).
- Validator `107f5aaa:src/utils/verify_world.py` (22:42) checks missing names, exits to nowhere, places with no way in, one-way links, unknown objective verbs and targets absent from the place. A good idea. The factory was rewritten 29 minutes later (`600e9934`) without `templates` or `scenarios`, so the validator no longer matched. The rewrite also left `get_location` reading fields its model lacks and `load_scenario` reading an attribute that is never set.

#### 2B. Coordinate chunks (the ledger)

`R1:src/world_ledger.py` (02-06).

- Input: `(x, y, t)` and the current turn. Output: name, description, tags, NPCs, items, relative exits, discovery list, environment state.
- Lookup: memory cache by `(x, y)`, then SQLite row `"x,y"`, else generate and save at once.
- Generate: `blueprint = list[hash((x, y)) % 5]`.

| Blueprint | Tags | NPC chance, pool | Item chance, pool |
|---|---|---|---|
| tavern | indoor, social, safe | 0.8: bartender, guard, merchant, bard | 0.3: coin, mug, knife |
| forest | outdoor, nature, wild | 0.4: bandit, hermit, hunter, animal | 0.2: stick, berry, feather |
| plaza | outdoor, social, urban | 0.9: merchant, guard, noble, child | 0.4: coin, fruit, craft |
| cave | indoor, dark, dangerous | 0.6: goblin, bear, hermit, bat | 0.5: gem, bone, torch |
| shrine | outdoor, sacred, quiet | 0.3: priest, pilgrim, guardian | 0.6: holy_water, relic, incense |

- NPCs: 1 to 3, state neutral, disposition 0. Items: 1 to 2, value 1 to 10.
- Determinism: the blueprint is stable. **Checked:** all 1,282 chunks in the committed ledger (`7981ed0c:data/world_ledger.sqlite`) match `hash((x,y)) % 5` on Python 3.12, because integer tuple hashes are not randomised. It is still tied to the interpreter. NPCs and items use the global random generator, so they are only fixed because the first result is saved.
- Persistence: SQLite tables `world_chunks`, `world_events`, `entities`, `entity_events`, `historical_tags`. Every update rewrites the chunk and appends an event.
- Worth noting: "freeze on first visit, then record changes" is a sound pattern.
- Faults: five places repeat forever; exits are offsets, not destinations; the cache ignores time; history tags and blueprint overrides are applied to the cached object and not saved (**checked:** no saved chunk holds a history tag).

#### 2C. Drawn geometry

- `91a0c44e~1:src/core/world_map.py` (02-07, removed 02-08): town square (0,0)-(20,20), tavern (25,30)-(40,40), forest path (0,21)-(20,40); landmarks with kinds (exit, portal, object, chest, npc); portals as trigger and destination cells. Hand-written, deterministic, used by the simulator and director. Fault: portal destinations are themselves triggers back, and one trigger cell has two portals so the second is never found.
- `R1:src/logic/location_resolver.py` with `06355e2d~1:assets/ASSET_MANIFEST.yaml`: environments with run-length tile pairs `[tile, count, ...]`, objects, NPCs, tags. Faults: every environment is decoded from (0,0), so later ones overwrite earlier ones; the run lengths cover 128 of 360, 520 of 750 and 500 of 1,200 cells.
- `06355e2d~1:src/world/glade_of_trials.py`: a 20 x 15 authored scene; only grass tufts are random (30%).

#### 2F. Demo graphs and roads

**Space trade map.** `HEAD:assets/demos/space_trader/locations.json` with `src/apps/space_trader/world/` (02-22). Seven authored nodes in one ring, each with faction and per-good price multipliers; breadth-first path finding. Price: `ceil(base * local * daily * 1.1 to buy, 0.9 to sell)`, with `daily` between 0.8 and 1.2 for the whole map. Travel costs 1 fuel; encounter chance 0.15, or 0.40 touching two frontier nodes; three types. Global random. The cleanest "graph as data" example in the history.

**Room floor.** `HEAD:src/apps/dungeon_crawler/world/room_generator.py` (02-22). A chain entrance, then `randint(3,5) + depth//2` fight rooms, then boss; 1 to 2 side rooms (treasure, rest, merchant) off random chain rooms; neighbours revealed on entry. Accepts a seed but seeds the global generator, and the demo passes none. In the session code, `descend` reads a field that `start_run` never sets, so it returns nothing.

**Event road (best generator in the history).** `HEAD:src/shared/dungeon/dungeon_track.py`, `enemy_squads.py`, `dungeon_engine.py` (02-28 to 03-02), used by the breeder demo.

```
rng = Random(seed)
safe 0..300
repeat 4 + depth times:
    safe, width uniform(150, 250)
    event: combat 50, trap 20, rest 20, treasure 10; width uniform(100, 200)
    combat: squad template (depth <= 2: low or medium threat only)
safe uniform(150, 200)
boss, width 200, one of two boss squads
```

Squads: six templates and two bosses with size, culture and level range; member health `15 + 5*level`. A party walks at 60 units a second; entering a zone pauses for fight, treasure or boss; rest heals 10% after 2 seconds. Layout is deterministic for a given seed and depth. Faults: member genomes are not (`random_for_culture` accepts a seed and ignores it); with no seed the chosen one is not kept; one session seed serves every depth.

An older sibling, `src/apps/dungeon_crawler/world/dungeon_track.py`, builds a 2,000-unit road with equal odds and fixed 50-unit buffers from the global generator. Its engine names `Any` without importing it.

**Authored colony map.** `HEAD:src/apps/slime_clan/scenes/overworld_scene.py` (02-21 to 03-03): seven nodes with a type (resource, recruitment, stronghold, ship parts), links and grid coordinate. See layer 5.

**Battle grid.** `HEAD:src/apps/slime_clan/territorial_grid.py`: 10 x 10, two 2 x 2 home blocks, 8 random blocked tiles outside the 3 x 3 corners; win at 60% of open tiles; attack chance `a/(a+d)` where strength is owned tiles plus 3 per adjacent owned tile.

### Layer 3. Prefabs and objects

| Piece | Where | Content | Use |
|---|---|---|---|
| Prefab templates | `06355e2d~1:assets/prefabs.yaml` (02-07) | Ten: chest, campfire, altar, workbench, ritual circle, alchemy lab, throne room, library, bridge, gate. Each has sprite id, collision, friction, size, per-cell `internal_deltas`, and `logic_beacons` `{position, trigger, action, parameters}`; bridge and gate list named states | The asset loader registers them. I found no code that reads a cell delta, beacon or state |
| Prefab factory | `R1:src/models/prefab_factory.py` (02-07) | Loads a packed binary of sprites, objects, environments; caches instances; map data is run-length compressed | Loader, not generator |
| Systemic objects | `253900f9:assets/objects.yaml` | Material, state, rarity, tags, resistances, dice checks, triggers | Chunk spawn: `int(md5(seed_objects_x_y)[:8]/0xFFFFFFFF * 3)` objects; each repeats `int((1-rarity)*10)` times in the pick list, chosen by `Random(text)`; position from MD5. Deterministic apart from the stored `hash()` value |
| Editor prefabs | `HEAD:.../foundation/utils/delta_save.py` | Named lists of tile and surface changes with checksum, gzip JSON, undo and redo (50) | Never created by any caller found. `set_tile` and `apply_surface` exist in no engine; region extraction returns empty; at `HEAD` the tile types are never imported |

The nested idea "a template is a small patch of cell changes plus trigger rows" is clear and data-only. It was not implemented.

### Layer 4. People and entities

**Entity movement** (`R1:src/logic/entity_ai.py`, 02-06; tests only). Four fixed entities (guard, merchant, bandit, wolf) with speed, sight, state. Guards step randomly inside radius 3; traders step toward the nearest of three hubs; fleeing moves away from the player. Faults: a trader at a hub is nearest to that hub, so it never leaves; "player" is not an entity, so hunting never moves; states are saved as text such as `EntityState.PATROLLING` and compared to enums after reload, so reloaded entities stop; movement is random despite the "deterministic" description.

**Seeded personalities** (`R1:src/narrative/persona.py`, 02-07; wired in `main.py`). `h = md5(worldseed_npc_x_y_type)`; `random.seed(h)`; name from fixed lists, faction by role, 2 to 4 traits, four 0..1 numbers, tags, sprite colour. Repeatable, but reseeds the global generator, and the id includes the clock. Faction standing starts: town-guard 50, town-merchant 25, guard-bandit -75, town-goblin -50, cultist-mystic -100 (stored one way only until first changed).

**Interest points** (`7acfac32`). Count `int(md5(seed_chunk_x_y)[:8]/0xFFFFFFFF * 3)`; position from `md5(seed_pos_...)` bytes mod 10; kind from `md5(seed_type_...)` in five equal bands (structure, natural, mysterious, resource, story); a per-point value from further hex digits. This is the best example of independent keyed streams in the project.

**Quests** (`R1:src/narrative/chronos.py`, a different engine from the time engine below). Main quest at fixed coordinates; 5% side task per chunk from five templates; quest kinds per biome. Whether a task appears is rolled on the global generator before it is reseeded, so it depends on call order. `main.py` never gives this engine the world, so point-based quests are not created.

**Colony units** (`HEAD:src/apps/slime_clan/colony.py`). Three named units per neutral colony; sympathy 0 to 100 starting at 20, decaying 1 every third idle day; above 60 a unit may defect with difficulty `max(5, 25 - sympathy//5)`.

### Layer 5. Factions and territory

Four unrelated faction models exist: history labels (nobility, clergy, merchants and four more), the simulation below (legion, cult, traders), persona standings (ten types), and the demo manager.

**Simulation** (`R1:src/logic/faction_system.py`, 02-06). Home cells (0,0), (10,10), (-5,-5) with power 0.8 / 0.6 / 0.7 and aggression 0.9 / 0.7 / 0.3.

- Each tick, per faction idle 10 turns: 30% chance to expand to the best of its 8-neighbour cells. Priority 0.5, plus 0.3 or 0.2 for tags matching its type, plus 0.4 hostile owner, 0.5 war, minus 0.3 allied.
- Free cell: claim at strength 0.5. Owned cell: open a conflict, resolved later with 20% chance per tick.
- Battle: attacker `power*aggression + 0.1*cells`; defender `power*(1 - aggression/2) + 0.15*cells`; each times `random()`; a 1.2 margin wins, else both lose 5%.
- Then: `strength *= 0.05 ^ (turn - acquired)`, and power becomes mean strength.
- Persistence: three SQLite tables; factions are not reloaded from them.
- Faults: the decay is exponential in total age and re-applied each tick, so control collapses at the first later tick (**checked:** all 12 committed territory rows have strength 0.0, and there are no conflicts). The returned new-conflict list is never filled. The preference tags mostly do not exist in any blueprint. Priority checks create and save chunks as a side effect.
- Effects when wired: NPC mood from reputation and relations; a dice penalty of -2 or -5 on social actions at reputation below -10 or -20.

**Demo manager** (`HEAD:src/shared/world/faction.py`, 02-21; wired). Per day, chance `0.3 * expansion_rate`; from a random owned cell along the map links; free cells first (hostile cells first if aggression above 0.6); takes a hostile cell with chance `aggression * power`. In memory only. In the colony demo: all three factions' home cells are off the map graph, so a turn that starts from one is wasted; conquest changes the manager's owner but not the colony's own faction field; I found no save of faction state.

**Territory experiments** (`HEAD:demos/culture_node_wars.py`, 03-03). 180 scattered nodes at least 45 apart; join closest pairs within 110, at most 6 links each; six cultures seeded as small blobs. Each tick owned nodes push pressure (4 times culture factor times strength; x1.4 against prey, x0.6 against predator); claim empty at 60; weaken above 90; the capital is the best-connected node; supply is a flood fill from it; unsupplied nodes decay. Unseeded, standalone. `culture_wars.py` is the cell-grid version.

### Layer 6. History epochs

`f5f0db55:src/utils/historian.py` (02-06 23:11; later changes are imports only).

State starts: population from the seed, each starting faction 1.0, prosperity 0.5, stability 0.7, climate from the seed.

| Event | Weight | Population x | Faction candidates | Tags | Intensity |
|---|---|---|---|---|---|
| prosperity | 0.30 | 1.2-2.0 | merchants, nobility | prosperous, thriving, expanding | 0.6-0.9 |
| conflict | 0.40 | 0.7-0.9 | nobility, outlaws | war-torn, battleground, scarred | 0.7-1.0 |
| disaster | 0.20 | 0.3-0.6 | none | ruined, abandoned, devastated | 0.8-1.0 |
| plague | 0.15 | 0.4-0.7 | peasantry, clergy | plague-scarred, abandoned, haunted | 0.6-0.9 |
| economic boom | 0.25 | 1.3-1.8 | merchants | prosperous, trade-hub, wealthy | 0.5-0.8 |
| magic surge | 0.10 | 0.8-1.2 | wizards | magical, enchanted, otherworldly | 0.7-1.0 |
| renaissance | 0.15 | 1.1-1.5 | clergy, nobility | renewed, rebuilt, hopeful | 0.4-0.7 |

Weight changes: prosperity x1.5 if prosperity above 0.7, else x0.5 if stability below 0.3. Conflict x2 if stability below 0.4, else x0.3 if prosperity above 0.8. Disaster x1.8 if stability below 0.2, else x0.5 if above 0.8. Plague x1.5 if population above 1,000, else x1.2 if cold. Normalise and roll.

Per epoch: dominant faction is the candidate with the most influence (ties go to the first listed) and gains 1; make 3 to 8 tags at a random angle and distance within the radius (truncated to whole cells); each stores epoch, event, faction, sentence, intensity, decay rate and a state snapshot. State change (prosperity, stability, clamped 0..1): prosperity +0.2 / +0.1; conflict -0.3 / -0.4; disaster -0.5 / -0.6; renaissance +0.3 / +0.2; others none.

- Output and saving: tags into the ledger's `historical_tags`; epoch summaries into a second database.
- Seed: none. Not repeatable.
- Wired: tests only. The factory call that would run it is itself called only by tests. `run_game.py` builds the object and never calls it; its first version printed "1,000-year history simulated" with no call (`4ea6cce3`), and the later version still opens by telling the player the world was shaped by 1,000 years.
- **Checked** in committed data: 42 tagged cells (10 from the final epoch). Sample sentence: "After a period of decline, renewed was renewed with hope". Population fell to values between 19 and 171 in the sampled rows.
- Faults:
  - One row per cell with replace-on-conflict, so later epochs erase earlier ones. The "sedimentary" layering is lost.
  - The reader with decay queries a table no longer written, and its formula `intensity * rate^years` with rates 0.01 to 0.08 would erase everything within a year.
  - Sentences insert the tag word where a place name belongs.
  - Event duration is rolled and unused.
  - With a random seed, the factory passes a coordinate object where a pair is indexed, which fails.
  - Factory influence by seed can only ever pick one existing blueprint; four named targets do not exist.
  - From 02-06 the factory names `Tuple` without importing it; from 02-13 the historian names the ledger type without importing it.

### Layer 7. Time drift

`R1:src/chronos.py` (02-06). Every 10 turns, over three hard-coded cells:

- NPC state rolls, first success wins: neutral to hostile 0.10, friendly 0.05, charmed 0.02; hostile to neutral 0.15, fleeing 0.10; friendly to neutral 0.10, charmed 0.05; charmed to neutral 0.20, friendly 0.10.
- Disposition moves 1 toward zero, then -1 in dangerous places, +1 in safe ones.
- Fire burns out after 5 turns into `burnt`; weather re-rolls every 20 turns; NPC pairs "interact" 10% of the time (text only).
- Keep the last 5 events. A "time gap" routine picks `min(gap//50, 3)` headline events that change nothing (tests only).

Unseeded. Wired only through the scripted journey in `run_game.py`. Faults: the engine creates its own faction system, which has no factions, so its faction step cannot expand anyone; its expansion report uses a condition that is always true.

### Layer 8. Artifacts

`R1:src/logic/artifacts.py` (02-06).

- Input: cell, base item (14 kinds with type, value, stats), turn.
- History: tag rows plus territory rows. No history means no artifact.
- Affinity: latest owning faction, else strongest tag's event (war to legion, plague or disaster to cult, wealth to traders).
- Rarity points: tag above 0.7 is 2, above 0.5 is 1, each "legacy echo" is 1; 5 legendary, 3 epic, 2 rare, 1 uncommon.
- Name: faction prefix 50%, base, event word 30%, age suffix 40% (10 age lists).
- Stats: base plus affinity bonus, times 1 / 1.5 / 2 / 3 / 5. Value: base times 1 / 2 / 5 / 10 / 25, plus 20 per special property.
- Unseeded; not stored.
- Faults: the "legacy echo" is a second read of the same history rows, not of legacy data, and puts a raw record into the lineage text. With one row per cell the points stop at 3, so legendary cannot occur. The loot system calls it correctly; the cinematic orchestrator passes two arguments where three are required.

The idea, "an item's name and note come from the place it was found", is the useful part.

### Layer 9. Legacy of past characters

`R1:src/logic/legacy.py` (02-06).

- Input: finished game state and cause (death, retirement, victory).
- Marks: the final cell at weight 100, plus one per reputation swing above 20 and per recent goal (50), keep the top three; strength `min(1, weight/100)`; text such as "Final resting place of NAME the TYPE"; top item by value.
- Also counts runs per character type; at three or more, an average above 0.5 would grant small stat bonuses.
- Saved in SQLite. Reading: marks at a cell, or within 3 cells above 0.3.
- Wired: tests, and a UI helper that reads nearby marks. Nothing found that writes marks during play.
- Faults: all marks use the final cell; the average is fed a constant 0.5, so bonuses never trigger. An import names a module that had moved by R1 and is still named at `HEAD`.

Later versions of the idea: the crawler keeps a list of past heroes (name, class, floor, cause) in the session object (`dungeon_session.py`), and a hub room with a chest that is meant to persist.

### Layer 10. Perception

`R1:src/logic/perception.py` (02-06; tests only).

- Range `min(15 + (wis-10)//2 + ((int-10)//2)//2, 30)`.
- Up to 5 cells: full chunk and entity. Up to 15: signs and terrain word. Up to range: terrain word only. Beyond: nothing.
- Signs from nearby chunks: smoke `0.8^d`, hostile voices `0.7*0.6^d`, light `0.7^d * 0.8`; keep above 0.1.
- Visibility: fog 0.6, rain 0.8, dark 0.5, clamped 0.1 to 1.
- Output: a text block for a language model, and radar blips.
- Deterministic given the chunks, but asking about far cells generates and saves them. Visibility is computed and filters nothing. Fire is never set, and most terrain words match no blueprint tag.

### Layer 11. Persistence and change records

| Variant | Where | Format | Wired | Faults |
|---|---|---|---|---|
| Ledger | layer 2B | SQLite chunk rows and event log | `run_game.py` | See 2B |
| Change record in state | `759fbd30~1:src/engines/mind/dd_engine.py` | `{(x,y): {delta_type, data, timestamp}}` | Yes, in memory | One entry per cell, last write wins; a movement can overwrite an interaction |
| Delta save manager | `759fbd30~1:src/foundation/utils/persistence.py` (first `261862ab`, 02-07) | gzip JSON: metadata, state, deltas, interest points; MD5; save each 10 turns, backup each 50, keep 5 | No (`persistence_manager=None  # Not implemented yet`) | Checksum is computed while its field is empty and verified after the field is filled, so **every load would be rejected** |
| Editor delta prefabs | layer 3 | gzip JSON change lists | No | See layer 3 |
| Demo save | `HEAD:src/shared/persistence/save_manager.py` | `saves/player.json`, version 2, write temp, copy backup, replace | Yes | Version below 2 is ignored, not upgraded. The crawler saves a **brand-new empty session** over the real one when a run starts and ends. Its own session loader calls an unimported function, catches the error and returns a new session |

Design record: `ADR_058_DELTA_PERSISTENCE.md` (`3da9fe56`, 02-07; archived copy at `HEAD:archive/legacy_docs_2026/adr/`) says base world from seed plus deltas equals the full world, and marks itself implemented and validated. The first part exists as layer 1a. The recovery path does not work as written. `HEAD:docs/engine/SDD/DELTA_PERSISTENCE.md` (03-02) restates it as a contract and advises versioned, ordered deltas; neither was built.

### Layer 12. Narration

- Ledger path: factory returns tag sentences above intensity 0.3 (tests only).
- Orchestrator path (`R1:src/engine.py`): calls `.lower()` on a history record, so whenever a cell has history it prints "shrouded in mystery"; otherwise "untouched". I found nothing that creates this orchestrator.
- `run_game.py`: fixed scripted lines.
- Interest points were designed to be given meaning by a language model and saved as a "manifestation". The fields and delta type exist; I did not trace a producer.

## 4. Determinism at a glance

| Layer | Source of randomness | Repeatable from a seed? |
|---|---|---|
| Hash tiles, interest points, object positions | MD5 of seed text | Yes |
| Chunked noise | MD5 table | Yes, but the seed barely matters |
| Ledger blueprint | `hash()` of integer pair | Stable on one interpreter family |
| Ledger NPCs and items, history, factions, drift, entities, artifacts, rooms, trade, territory demos, race tracks | global `random`, unseeded | No |
| Terrain grid | clock | No |
| Personalities | global generator reseeded from MD5 | Yes, order effects on others |
| Point seed value (late engine) | `hash()` of text | No: differs per process |
| Event road | own `Random(seed)` | Layout yes; enemy genomes no |
| Time dependence elsewhere | timestamps in ids, deltas, quests | Ids differ each run |

## 5. Designed in documents, never implemented

Everything here is **documents only** unless a note says otherwise.

| Idea | Source |
|---|---|
| Ten named history ages (founding, expansion, conflict, plague, recovery, empire, decline, ruin, mystery, present) with intensity, event lists, factions appearing by age, player arriving in the last; 100 traits; dialogue banks. Its loading example cannot work against the code | `99a49529:MASTER_SEED.md` |
| "No random numbers in core systems", 100% reproducible, 1,000 tracked entities | `8c2e0cda:README_IRON_FRAME.md` (contradicted by the code) |
| Hexagon world: six culture regions, six wild zones between neighbours (each with two elements, a danger level, resources, encounter table), a safe garden at the centre. Axial coordinates, 10 x 10 per region | `HEAD:docs/reference/WORLD_BIBLE.md`, `docs/engine/SDD/WORLD_SYSTEMS.md`, `docs/world/PHASES/SPECIFY.md` |
| The map as 17 nodes; only wild zones can be conquered, hubs are relationships, garden never attacked. The listed parts add to 13 | `HEAD:docs/world/GDD/SYSTEMS_MAP_DESIGN.md` |
| One "dispatch road" for race, dungeon, foraging, trade, mission and arena zones. Zone table exists in code (`src/shared/dispatch/zone_types.py`) | same |
| The world moves only overnight, in one conquest tick | same |
| Standing levels unknown, neutral, acknowledged, trusted, allied, each unlocking something | same |
| Node network with supply channels, permanent hubs, neutral barrier zones; overextension past 12 steps; capital loss causing 40 ticks of collapse. Prototyped in the standalone demos only | `docs/world/GDD/WORLD.md`, `docs/engine/SDD/CONQUEST_TERRITORY.md` |
| Colonies as persistent places: seeded battle map that keeps its scars, buildings, history log, units that remember, hawk and dove variants within one faction. Only the `map_seed` and history fields exist; the seed is never read | `docs/world/GDD/COLONY_SYSTEM.md` |
| Ruins under every region, older than anyone, hinted at by field notes; a scholar who stopped publishing sixty years ago; the question of why ships fall here. "Design the mystery. Not the answer." | `docs/world/GDD/WORLD.md`, `docs/world/GDD/VISION.md` |
| Fog of war until adjacent rooms are cleared; floor unlock conditions as testable rules; a torch as forward pressure; a start room with a lore fragment; floor completion shown as progress; named past heroes on a wall | `docs/world/GDD/DUNGEON_CRAWLER_DESIGN.md`, `docs/reference/DUNGEON_DESIGN.md`, `docs/world/GDD/RPG_SYSTEMS_DESIGN.md` |
| One shared world state across all demos (economy, factions, routes, events log, unlocks); additive cross-demo bonuses, never gates; a hub that changes with the player's history. The named file `src/shared/world/world_state.py` appears in no commit | `docs/reference/THE_LIVING_WORLD.md`, `docs/reference/LIVING_WORLD.md` |
| A three-act arc ending in a choice to leave or stay; factions remembering act 1 in act 3 | `docs/world/GDD/NARRATIVE_ARC.md`, `VISION.md` |
| Change records with versions, applied in time order | `docs/engine/SDD/DELTA_PERSISTENCE.md` |

## 6. Fit for the current studio game

Studio read at branches `integration/scrapyard-demo` (`d5724ca8`), `docs/scrapyard-title` (`df10e7eb`) and the dialogue selector branch (`ebf4991b`). `main` does not yet hold the design documents.

### 6.1 What the studio already has

| Need | Existing equivalent | State |
|---|---|---|
| Seeded randomness | `lcg_mix` in `engine/systems/combat.lua`; `engine/framework/rng.lua` (state fits in a save) | Built, and far better than anything in rpgCore |
| Zones and ladders | `data.yaml` zones with rung counts, scale, weighted part pools and variants, stages; `zones.lua` `rung_foe`, `ladder_check`, `assess_zone` | Built |
| Stage pick per fight | `record.lua` `stage_for`, no immediate repeat | Built |
| Unlocking | `record.lua` `area_state_at`: locked, open, cleared in one line of areas | Built, linear only |
| Lasting history | Record kind with sets (`open`, `cleared`, `stages`, `met`, `freed`, `held`), found order, commutative merge | Built; a better "ledger" than rpgCore's |
| Saves that walk forward | `engine/framework/save.lua`, per-step migrations, unknown fields kept (`save/shape.lua`) | Built |
| Buried lore and talk choice | `lore.yaml`, `dialogue.yaml`, selector `dialogue.lua` with seeded shuffled bags | Data built; selector on its branch |
| Conditions | `engine/systems/tutorial.lua` matcher; shared signals module and `when`/`then` rules (ADR-029) | Matcher built; shared module is a directive, not seen as code |
| Node graphs elsewhere | `games/scrapcrawl/data.yaml` rooms with `connections`; `games/slimeworld` region nodes with permanent unlocks | Built in other games |
| Web map, roads, hidden places | World map and web map designs | Design only (positions live in a script) |
| Events between fights | Events design (about two gaps in three, nine kinds, no repeat, replayable) | Design only |
| Rotating cast and rumours | Runs and rotation design | Design only |

**One thing to fix before the web map.** `rung_foe` and `stage_for` derive their seed from the zone's position in the list (`e.index * 1000 + rung`). Adding, removing or reordering a zone changes the foes and stages that an existing run seed produces. Key them by the zone id instead, either now with a one-time re-record of pinned results, or from the first new road onward.

### 6.2 Ranked candidates

| # | Candidate | From | Code or idea | Effort | Risk |
|---|---|---|---|---|---|
| 1 | **Named seed streams**: every pick comes from run seed, layer name, stable place id and draw number. Adding content in one place cannot reshuffle another | `7acfac32` interest points (good); `hash()`, global random and ignored seeds (bad) | Idea; about 15 lines on `lcg_mix` | S | Low for new layers; moving existing ladders changes pinned balance results |
| 2 | **Map validator** run in tests: unknown ids, links to nowhere, places unreachable from the start, unintended one-way links, gates that can never open, over-long text | `107f5aaa:src/utils/verify_world.py`; the eight dead exits in `5d2b8d3f` as test cases | Idea and fixtures | S | Low. The old one failed because nothing ran it after a rewrite |
| 3 | **Gap planner**: walk a road's fights, fill chosen gaps with weighted event kinds, keep rest from clumping, fix the finale, no repeat in a run. Plan once at departure and store ids in the run save | `HEAD:src/shared/dungeon/dungeon_track.py` | Shape of the loop; rewrite in Lua | S | Low. Weights need play testing; a stored plan must tolerate a removed event id |
| 4 | **Knowledge states per place**: unknown, rumoured, seen, cleared, each deciding what the map shows (nothing, a mark and a line, name and stage, full) | Tiers in `R1:src/logic/perception.py`; rumours in the design | Idea | S | Low; check readability on the small screen |
| 5 | **Marks left by earlier runs**: a short closed list (fell here, returned something here, woke someone here), added to the record, read by events, rumours and stage details. Never overwrite, always bounded | Ledger tags and legacy marks, including their faults (overwrite, nothing reads them) | Idea | M | Medium: new record version and crosswalk; the merge must stay commutative, so store sets or max counts |
| 6 | **Spine with side pockets**: authored roads, with hidden places hung off named stops and opened by conditions; optionally which pocket appears is a seeded pick | `HEAD:src/apps/dungeon_crawler/world/room_generator.py`; trade map as graph data | Idea | S | Low if hidden places stay authored |
| 7 | **Frozen world samples**: for fixed seeds, store the resolved plan (stages, cast, events) per content version and compare in Lua and TypeScript | The meaningless "golden seed" and failed "Seed Zero" are the counter-example | Idea | S | Low; samples need deliberate re-recording when content changes |
| 8 | **Build-time history drafting**: an epoch table on the PC proposes what once happened at each place; a person picks and rewrites lines into `lore.yaml` | `f5f0db55:src/utils/historian.py` | Idea only | M | Medium to high for value: the story is authored and generated lines read flat. Do this last or not at all |

Leave behind: the SQLite ledger, noise terrain (a node map has no tiles), faction expansion sims (hard to read for a young player and unreliable here), artifact name assembly, the packed binary asset loader, and anything using a model on device.

### 6.3 A sketch of a layered generator

All names below are new placeholders. Hard words are ids and kinds; text, weights and numbers are soft. Layout follows the studio rules (schema line, `when`/`then`, three lines of 36 characters).

```yaml
schema: road_world@0.1
hard: [id, kind, from, to, tags, path, opens, gate, when, then, state, who, event, mark, keep]
soft: [name, text, art, weight, chance_pct, fights, limit]

# Layer 0: seeds. Each pick uses run seed + layer + place id + draw number.
streams: [look, cast, gap, pocket]

# Layer 1: authored shape. Never generated.
places:
  - {id: home_shed,    kind: home,       name: "Home Shed",    fights: 0}
  - {id: gauge_steps,  kind: stop,       name: "Gauge Steps",  fights: 3, tags: [metal]}
  - {id: pipe_orchard, kind: crossroads, name: "Pipe Orchard", fights: 2, tags: [metal, green]}
  - {id: hush_gantry,  kind: gate,       name: "Hush Gantry",  fights: 4, tags: [high]}
  - {id: coil_pantry,  kind: pocket,     name: "Coil Pantry",  fights: 1, tags: [dark]}
links:
  - {id: link.steps,  from: home_shed,    to: gauge_steps}
  - {id: link.climb,  from: gauge_steps,  to: pipe_orchard}
  - {id: link.top,    from: pipe_orchard, to: hush_gantry}
  - id: link.pantry
    from: pipe_orchard
    to: coil_pantry
    gate: {when: {has_mark: {mark: hatch_knocked}}}
roads:
  - id: amber_road
    path: [gauge_steps, pipe_orchard, hush_gantry]
    opens: {when: {always: true}}

# Layer 2: what the player knows. Derived from the record, never saved twice.
knowledge:   # first match wins
  - {state: cleared,  when: {record_has: {set: cleared, place: here}}}
  - {state: seen,     when: {record_has: {set: stages,  place: here}}}
  - {state: rumoured, when: {heard_about: here}}
  - {state: unknown,  when: {always: true}}

# Layer 3: look of each stop.
looks:
  - {id: dawn, weight: 3}
  - {id: noon, weight: 4}
  - {id: dusk, weight: 1}

# Layer 4: who is where this run. Order of preference, then the cast stream.
cast:
  pick_order: [story_beat_ready, not_met_lately, stream]
  residents:
    gauge_steps:  [tin_wren, moss_valve]
    pipe_orchard: [moss_valve, brass_vole]
  wanderers: [paper_moth]
  finale:
    hush_gantry: old_winch

# Layer 5: gaps between fights.
gaps:
  chance_pct: 66
  repeat: never_in_run
  events:
    - id: ticking_hatch
      kind: choice
      weight: 4
      when: {place_tag: metal}
      text: ["A hatch ticks, then waits."]
      choices:
        - id: knock
          text: "Knock first"
          then: [{add_mark: {mark: hatch_knocked, place: here}}]
        - id: pry
          text: "Pry it open"
          then: [{run_cost: {health_pct: 5}}, {find_lore: lore.hatch_note}]
    - id: borrowed_lamp
      kind: rumour
      weight: 3
      when: {state_of: {place: hush_gantry, state: unknown}}
      text: ["A lamp blinks from up high."]
      then: [{tell_about: hush_gantry}]

# Layer 6: marks left by earlier runs.
marks:
  - {id: hatch_knocked, keep: once}
  - {id: fell_here,     keep: count, limit: 3, when: {run_lost: here}}

# Layer 7: lore is found, not generated.
lore:
  - {id: lore.hatch_note, text: ["Scratched inside the lid:", "back by lamp time."]}
  - {id: lore.worn_step,  when: {mark_count: {mark: fell_here, place: here, at_least: 2}},
     text: ["One step is worn smooth.", "You have been here before."]}

# Layer 8: what is saved.
save:
  run:    [seed, content_version, road, step, stops, cast, events_planned, events_done]
  record: [cleared, stages, heard, marks, lore_found]
```

How it runs, as pure Lua:

```
stream(seed, layer, place):  x = seed; for each byte of layer.."/"..place: x = lcg_mix(x, byte)
draw(stream, n, total):      (lcg_mix(stream, n) // 256) % total

plan_road(seed, road, record):          -- called once, at departure
  for place in road.path (path order):
    stops += look pick, cast pick        -- streams "look", "cast"
    for gap = 1, place.fights - 1:       -- stream "gap", draw number from gap
      roll chance; filter events by `when`, drop used ones;
      walk candidates sorted by id; weighted pick
  return ids only
```

The record can change a plan between runs but not during one. Storing the plan means a content update does not rearrange a run in progress. Give each draw its own number (for example `gap * 10 + k`) so adding a new kind of draw leaves the earlier ones alone. Sort candidates by id, never by table iteration order, as `zones.lua` already does for weights.

Suggested order: validator and seed streams first (candidates 1 and 2), then the authored graph and knowledge states, then the gap planner, then marks.

## 7. What was not read

- Rendering code and the earlier history and rendering notes' subjects, except where a world layer touched them.
- Rust, C# and Godot sources.
- `src/logic/director.py` (outline search only), the weaver tool, developer console, heartbeat, Voyager and simulator.
- `persona.py` only in parts; `dd_engine.py` only around delta writes; asset loader, asset baker and instantiation factory only in parts.
- Kernel world state, successor registry, knowledge library, universal registry, genetics and evolution code, lore vector contents.
- Slime clan auto battle, battle field and drawing code; the drawing half of the territory demos; `culture_wars.py` and `conway_cultures.py` beyond outlines; dispatch resolution beyond search hits.
- Test bodies. No pass or fail claim was checked.
- Documents: genetics, lifecycle, personality, visual and demo design documents; most of `docs/world/PHASES` (two specifications searched by keyword only); lore and systems-map validation reports; session logs; archived legacy documents other than the delta record.
- Commit messages: searched by keyword and sampled, not read in full. Diffs only where cited. Not every revision was checked for callers.
- Databases: row counts, samples and the checks stated. Other binaries not examined.
- Studio: not read are the character and dialogue, combat tutorial, front menu, brand family, reuse-scan and all-ages designs beyond what is named above; the rules-language directive; most of `logic.lua`; `content.lua`; later parts of `data.yaml`, `dialogue.yaml`, `lore.yaml` and `dialogue.lua`; ADR-030 beyond headings and its data format section.

## Method

Repository access used `git log`, `show`, `ls-tree`, `grep`, `diff`, plus `rev-parse` and `cat-file -e` to identify and confirm objects. One `git status` was also run in the history clone at the end; it changed the timestamp of the clone's metadata folder (a transient lock file) and left no new or changed file that I could see. In the studio worktree, `git status` and `git branch` were also used. Nothing was checked out, built or edited. Committed databases were piped into an in-memory reader; the noise formulas were re-implemented in a separate script outside both repositories.

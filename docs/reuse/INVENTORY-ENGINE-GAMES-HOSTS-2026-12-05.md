# Reuse inventory: engine, games, hosts (2026-12-05)

Output of `docs/directives/Reuse_Inventory_Engine_Games_Hosts_Directive.md`, written 2026-12-06 against `main` at `cbfb81d`. Read-only: no source file was changed. Findings come from Glob/Grep and header reads by research subagents and were then cross-checked by a separate verifier (see "Verification" at the end). Consumers come from grep only. A cell of `none yet` means grep found zero users.

**Headline.** Lua engine: 22 units, 10 rows marked `none yet` (11 if the Lua layout resolver is counted, which has a Python and TS twin in use). TS shared and kit: about 46 rows, 7 marked `none yet` (`standaloneLoader` is used only by `ts/src/standalone`, not by a game, an eighth case). Confirmed duplicates: leads 1, 2, 3, 4 and 6 from the first scan; lead 5 has landed on the TS side only. Shortlist: standalone bootstrap, shared sfx adoption, canvas surface hook (Section 3).

**Two things the directive assumes that are not in the tree.** `docs/ENGINE_KIT_PROVENANCE.md` and `packages/kit3d/` do not exist on `main` (`docs/status.md` says the provenance doc was written on branch `docs/kit-provenance`, not merged). `ts/tests/test_kit_private_terms.ts` is not in `ts/tests/` here either. The scanner `docs/reuse/scan_duplicates.py` hard-codes `C:\GitHub` paths, so on this host it skipped every unit (files scanned `{}`, 0 identical groups, 0 repeated definitions). That output is not a clean bill; the leads below were checked by hand.

How to read "Consumers" for Lua: engine modules use no `require`. They are concatenated into one Lua state by `hosts/core/src/contract.rs` (and the standalone generator), so a game counts as a consumer when it calls the module's functions or lists it in `systems.yaml` `engine_systems`. Licence: no copyright or SPDX header was found in `engine/`, `games/`, `hosts/*/src`, `ts/src/engine` or `ts/src/ui/components`; the repo LICENSE is MIT, and the three Cargo crates say `license = "MIT"`.

## 1. Shared surface as it stands

### engine/framework (Lua; global table `Framework`)
Loaded by contract.rs only `json.lua` + `save.lua`, and only when the game has a `save/` folder. The other six are used by tests only.

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| framework/json | engine primitive | `engine/framework/json.lua` (canonical JSON) | chimera_scrapyard (via save/shape.lua + contract.rs) | n/a | studio-authored |
| framework/save | engine primitive | `engine/framework/save.lua` (`Framework.save.pack/unpack`, Adler-32 envelope) | chimera_scrapyard (`games/chimera_scrapyard/save/shape.lua`) | n/a | studio-authored |
| framework/rng | engine primitive | `engine/framework/rng.lua` (float LCG, fengari-safe) | none yet (tests/test_framework_core.py only) | yes | studio-authored. Header: "Same full-period LCG as games/shoal/state.lua" |
| framework/events | engine primitive | `engine/framework/events.lua` | none yet (tests only) | n/a | studio-authored |
| framework/focus | engine primitive | `engine/framework/focus.lua` (list/grid/tabs cursor) | none yet (tests only) | n/a | studio-authored |
| framework/scene | engine primitive | `engine/framework/scene.lua` (scene reducer) | none yet (tests only) | n/a | studio-authored |
| framework/view | engine primitive | `engine/framework/view.lua` | none yet (tests only) | n/a | studio-authored |
| framework/harness | engine primitive | `engine/framework/harness.lua` | none yet (tests/_framework_helpers.py, test_framework_*.py) | n/a | studio-authored |

### engine/primitives (all 7 loaded unconditionally into every native-host game by `PRIMITIVES` in contract.rs; "consumers" = games actually calling)

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| primitives/action | engine primitive | `engine/primitives/action.lua`: clamp, rand_int, rand_item, collect | slither_rogue (clamp), wire_rust + horse_racing + dissonance + choke_point (`collect`; dissonance guards `if collect then`), horse_racing (genetics/odds depend on it). shoal/brewfield/scrapcrawl/slimeworld define their OWN `clamp` | no (rand_* use math.random) | studio-authored |
| primitives/entity | engine primitive | `engine/primitives/entity.lua`: generate_id, copy_entity, validate_entity | slime_coin (copy_entity). horse_racing header lists it, no call found | n/a | studio-authored |
| primitives/movement | engine primitive | `engine/primitives/movement.lua`: advance_position, move_grid, in_bounds, dist2, normalize_angle, atan2 | shoal (dist2), slither_rogue (dist2, normalize_angle, atan2) | n/a | studio-authored |
| primitives/physics | engine primitive | `engine/primitives/physics.lua`: grid_collision, self_collision | none yet | n/a | studio-authored |
| primitives/resolution | engine primitive | `engine/primitives/resolution.lua`: scores_to_odds, weighted_choice, resolve_contest, resolve_check | wire_rust (resolve_check) | no (math.random) | studio-authored |
| primitives/lifecycle | engine primitive | `engine/primitives/lifecycle.lua` (LIFECYCLE_* constants) | none yet (no LIFECYCLE_ use in games/) | n/a | studio-authored |
| primitives/consequence | engine primitive | `engine/primitives/consequence.lua` (4-line placeholder) | none yet | n/a | studio-authored. Header: "Placeholder"; "Will be populated when a shared consequence emerges across 2+ games." |

### engine/systems (loaded only when named in a game's `systems.yaml engine_systems`)

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| systems/combat | system | `engine/systems/combat.lua`: calculate_damage, resolve_hit, simulate_fight, lcg_mulmod/lcg_next/lcg_mix | chimera_scrapyard (engine_systems + calls lcg_mix/resolve_hit). Header says "Used by: BattleBots (Phase 3+)" which is stale | yes (LCG, fengari-safe) | studio-authored |
| systems/inventory | system | `engine/systems/inventory.lua`: add_item, remove_item, has_item, count_item, use_item | chimera_scrapyard, wire_rust (both declare it) | n/a | studio-authored |
| systems/genetics | system | `engine/systems/genetics.lua`: generate_horse, breed_horses, ... | horse_racing | no (math.random via rand_int) | studio-authored |
| systems/odds | system | `engine/systems/odds.lua` | horse_racing | n/a | studio-authored |
| systems/market | system | `engine/systems/market.lua`: settle_bets, calculate_payouts, sell_horse | horse_racing. Header: "DEPRECATED: Use settle_bets()" on one fn | n/a | studio-authored |
| systems/tutorial | system | `engine/systems/tutorial.lua`: tutorial_new/check/view/permits/signal/skip | none yet in games/ (tests/test_tutorial_system.py, tests/test_chimera_scrapyard_secret_ladders.py reference it); chimera_scrapyard `systems.yaml` does not list it | n/a | studio-authored |

### engine/ui

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| ui/resolver (Lua) | ui | `engine/ui/resolver.lua` (flex layout) | none in games/; Lua copy has no loader hit (hosts/core has its own `layout.rs`) | n/a | studio-authored. Header: "RFDGameStudio — Layout Resolver ... Yoga/Flutter flex layout algorithm" |
| ui/resolver (Python) | ui | `engine/ui/resolver.py` | tests/test_ui_resolver.py, PyGame renderer | n/a | studio-authored. "Identical algorithm to engine/ui/resolver.lua" |
| ts twin (outside my lane, noted) | ui | `ts/src/engine/ui_resolver.ts` | ts/src/games/horse_racing/App.tsx, ts/tests/test_ui_resolver.ts | n/a | "Same algorithm as engine/ui/resolver.lua and engine/ui/resolver.py" |

Also `engine/__init__.py` (Python package marker).

### hosts/core (Rust crate `host-core`, `license = "MIT"`, mlua 0.12.3 vendored lua54, yaml-rust2, font8x8, png). Consumers = hosts depending on it by path (`host-core = { path = "../core" }`): miyoo-host, pc-host.

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| contract | host | `hosts/core/src/contract.rs` (four-file loader, `load_saved`, PRIMITIVES list, seeds `math.randomseed`) | miyoo-host, pc-host; runs chimera_scrapyard, chimera_wilds | yes (`--seed`) | studio-authored |
| app | host | `app.rs` (shared CLI: `--root --screens --game --seed --headless --dev`) | miyoo, pc | yes (seed flag) | studio-authored |
| host | host | `host.rs` (loaded content, quit menu, `--dev` reload, atomic .bak/.bad saves) | miyoo, pc | n/a | studio-authored |
| runner | host | `runner.rs` (live loop) | miyoo, pc | n/a | studio-authored |
| intent | host | `intent.rs` (shared Intent enum) | miyoo `keys.rs`, pc `keys.rs` | n/a | studio-authored |
| layout | host | `layout.rs` (640x480 spacing plan) | miyoo, pc | n/a | studio-authored |
| render | host | `render.rs` (software renderer, 8x8 font, depends on `font8x8` =0.3.1) | miyoo, pc | n/a | studio-authored; font8x8 third-party dep |
| present / turn | host | `present.rs`, `turn.rs` (framebuffer pages, 180-degree turn, NEON) | miyoo, pc | n/a | studio-authored |
| sprites | host | `sprites.rs` (paper-doll layers + layout.json) | miyoo, pc | n/a | studio-authored |
| battle / battle_view / battle_art / shots | host | `battle.rs`, `battle_view.rs`, `battle_art.rs`, `shots.rs` | chimera_scrapyard screen only | n/a | studio-authored |
| harness | host | `harness.rs` (fixed seed + input script) | miyoo, pc | yes | studio-authored |
| bench | host | `bench.rs` (`--bench N`) | miyoo, pc | n/a | studio-authored |
| tests | host | `*_tests.rs` x8 (battle_screen, battle_view, layout_screen, host, runner, save, skin, sprites) | n/a | n/a | studio-authored |

### hosts/miyoo, hosts/pc

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| miyoo-host | host | `hosts/miyoo/src/main.rs` (+ `device.rs` fb0/input, `keys.rs`) | n/a (binary; runs chimera_scrapyard, chimera_wilds) | yes via --seed | studio-authored, MIT. PERFORMANCE.md: SigmaStar vendor libs "no open licence known to us ... has to be cleared" (not in repo) |
| miyoo screens | host / ui | `hosts/miyoo/screens/chimera_scrapyard.lua` (2889 lines), `chimera_wilds.lua` (108) | games/chimera_scrapyard, games/chimera_wilds | n/a | studio-authored. Header: "presentation only: it holds no rule" |
| miyoo sprites | host asset | `hosts/miyoo/sprites/` (+ README.md) | host-core sprites.rs | n/a | README: "shapes were written in this project as code, by its AI coding agents, and fall under the repository's MIT licence" |
| rasterize tool | host tool | `hosts/miyoo/tools/rasterize/src/main.rs` | miyoo sprite pipeline | n/a | MIT (Cargo.toml) |
| miyoo scripts | host tool | `hosts/miyoo/scripts/*.py|ps1` (title_art, story_art, world_map_art, music_sketch, contact_sheet, build.ps1) | none yet (manual) | n/a | studio-authored (not individually read) |
| pc-host | host | `hosts/pc/src/main.rs` (+ `window.rs`, `desktop.rs` minifb, `keys.rs`, `profile.rs`, `games.rs`) | n/a (binary) | yes via --seed | MIT. `minifb =0.29.0` described in README as "MIT OR Apache-2.0; origin in README.md" |
| pc profiles | host data | `hosts/pc/profiles/miyoo-mini-plus.yaml` | pc-host profile.rs | n/a | studio-authored |

### packages

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| itch_publisher | package (Python, butler wrapper) | `packages/itch_publisher/src/itch_publisher/cli.py` (`itch-publisher` script), `itchio.py`, `config.py`, `report.py` | none yet found in engine/games/hosts (publishing handled by `publishing/` and external RFD_IT_Publishing; not grepped further) | n/a | studio-authored; pyproject.toml has no license field |
| kit3d | package | `packages/kit3d/` | DOES NOT EXIST (verified `ls`). Also `docs/ENGINE_KIT_PROVENANCE.md` does NOT exist | n/a | n/a |

### games (Lua, four-file contract). Entry = `games/<id>/logic.lua` (or `lua_files`). None consume `engine/ui` or Framework except chimera_scrapyard. Tests are in `tests/`.

| Unit | Kind | Entry point | Engine consumed | Seeded | License note |
|---|---|---|---|---|---|
| brewfield | game | `games/brewfield/logic.lua` (945) | none (`engine_systems: []`, own clamp/copy_table); `ui.yaml` has "© 2026 Brewfield" text | no (math.random x5) | studio-authored (port). Examples lineage records Apache-2.0 for the original: confirm before extraction |
| chimera_scrapyard | game | `games/chimera_scrapyard/logic.lua` (1454) + content/zones/record/dialogue/talks/secrets/story_path + `save/shape.lua` | combat (lcg_mix, resolve_hit), inventory, Framework.json/save | yes (lcg_mix) | studio-authored |
| chimera_wilds | game | `games/chimera_wilds/logic.lua` (67) | none; roll left to caller | n/a (caller rolls) | studio-authored |
| choke_point | game | `games/choke_point/logic.lua` | `collect`; own copy_table | no | studio-authored |
| dissonance | game | `games/dissonance/logic/*.lua` (combat, run_state, builds, enemies, rooms, discovery) | `collect` guarded; own LCGs | yes (own LCG x3 in-file) | studio-authored |
| horse_racing | game | `games/horse_racing/logic.lua` (420) | genetics, odds, market, action | no | studio-authored |
| mutant_battle_ball | game | `games/mutant_battle_ball/logic.lua` (516) | none | no (math.random x11) | studio-authored |
| scrapcrawl | game | `games/scrapcrawl/logic.lua` | none; own clamp/copy_table | no | studio-authored |
| shoal | game | `games/shoal/{utils,state,entities,steering,logic}.lua` | movement.dist2; own clamp, own seeded PRNG `make_prng` | yes (state.lua LCG, seed or os.time()) | studio-authored |
| slime_coin | game | `games/slime_coin/logic.lua` (962) | entity.copy_entity | no | studio-authored |
| slimeworld | game | `games/slimeworld/{logic,breeding,territory,missions,economy,codex,favors,regionlock}.lua` | none; own clamp (global, in breeding.lua) | no (math.random x37) | studio-authored. Examples lineage: slimegarden/slimeworld AI Studio app: confirm before extraction. `logic_original.lua`, `naming_reference.lua` are retained history copies |
| slither_rogue | game | `games/slither_rogue/{utils,state,physics,collision,render,logic}.lua` | action.clamp, movement dist2/normalize_angle/atan2 | no | studio-authored |
| wire_rust | game | `games/wire_rust/logic.lua` (173) | inventory, resolve_check, collect; own copy_table | no | studio-authored |

### ts/src/engine, ts/src/ui/components

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| shared/persistence | system | ts/src/engine/shared/persistence.ts | chimera_wilds, coin_pusher_arcade, dissonance, early_learning_buddy, gladiator_arena, grainworks, horse_racing, mutant_battle_ball, planetofgreed, scrapcrawl, shoal, slime_coin, slimeworld, slither_rogue, succession, voiddrift_redux | n/a | studio-authored |
| shared/saveNamespace | system | shared/saveNamespace.ts | none yet (used internally by persistence/index barrel; 1 test) | n/a | studio-authored |
| shared/saveMigrations | system | shared/saveMigrations.ts | none yet (barrel only; 1 test) | n/a | studio-authored |
| shared/seededRandom (mulberry32, hashStringToSeed) | engine primitive | shared/seededRandom.ts | chimera_wilds, gladiator_arena, planetofgreed, scrapcrawl, slimeworld, wire_rust (+ shoal via artGen re-export) | yes | studio-authored |
| shared/math (clamp, dist2, normalize, lerp, makePrng LCG) | engine primitive | shared/math.ts via barrel | mutant_battle_ball, shoal | yes (LCG makePrng) | studio-authored; extracted from mbbMath/shoalSimulation |
| shared/wheelRelation | system | shared/wheelRelation.ts | brewfield | n/a | studio-authored |
| shared/partSlots | system | shared/partSlots.ts | chimera_wilds, mutant_battle_ball | n/a | studio-authored |
| shared/combat (resolveCellCombat) | system | shared/combat/index.ts | planetofgreed | no (no RNG inside) | studio-authored |
| shared/componentTypes | system | shared/componentTypes.ts | planetofgreed | n/a | studio-authored |
| shared/components (AlertQueue, BoardroomHeader, CombatResolutionView, DailyEventModal, PlanetMap) | ui | shared/components/index.ts | planetofgreed | n/a | studio-authored (harvest PR #378) |
| shared/sportsSim | system | shared/sportsSim/index.ts | mutant_battle_ball (type import of Ball in mbbSimulation; wiring was documented as a separate phase) | no (5 Math.random calls in DisposalSystem) | studio-authored |
| shared/aiBehavior (steering + yuka states) | system | shared/aiBehavior/index.ts | shoal | n/a | studio-authored |
| shared/anatomy | system | shared/anatomy/index.ts | gladiator_arena, mutant_battle_ball | no (5 Math.random in anatomyModule) | studio-authored |
| shared/sfx | system | shared/sfx/index.ts | chimera_wilds, choke_point, dissonance, mutant_battle_ball, planetofgreed, scrapcrawl, slimeworld, slither_rogue, succession, voiddrift_redux, wire_rust | no (1 Math.random) | studio-authored |
| shared/personGenerator (+RoleSymbol) | system | shared/personGenerator/index.ts | role_symbol_viewer, succession | yes | studio-authored |
| shared/portalAdapter | system | shared/portalAdapter/index.ts | shoal | n/a | studio-authored |
| shared/firestoreBackend | system | shared/firestoreBackend/{firebaseAdmin,paths,transactionHelpers,verifyAuth}.ts | none yet (3 tests only; house_of_kings_collab/server keeps own copies) | n/a | studio-authored; generalized from House of Kings Collab |
| shared/voiceRecognition | system | shared/voiceRecognition/{speechEngine,fuzzyMatch}.ts | none yet (2 tests) | n/a | studio-authored |
| engine/artGen | kit | artGen/index.ts | dissonance, planetofgreed, shoal, slimeworld | yes | studio-authored; seededRandom.ts is a re-export of shared |
| engine/paperDoll | kit | paperDoll/index.ts | chimera_wilds, mutant_battle_ball | yes (seed param; techniqueUtils holds documented single-step mulberry variant) | studio-authored (ported from ChimeraLab, own project) |
| engine/creatureArt | kit | creatureArt/index.ts | none yet (1 test) | n/a | studio-authored |
| engine/kit/plots.ts | kit | kit/plots.ts | none yet (1 test; ts/tests/_kit_source holds provenance copy - NOT decoded) | n/a | header: "Ported from the author's own private project" - confirm before extraction |
| engine/tuning | kit | tuning/index.ts | chimera_wilds, scrapcrawl (+ components/TuningPanel, GameShell, games/tuning-registry.ts) | n/a | studio-authored |
| engine/playtest | kit | playtest/index.ts | dissonance, scrapcrawl | yes (seeded runs) | studio-authored |
| engine/schemas | engine primitive | schemas/index.ts | none yet in src (1 test) | n/a | studio-authored |
| engine/diagnostics | engine primitive | diagnostics/diagnostics.ts | none in games (GameShell, ui ErrorBoundary) | n/a | studio-authored |
| engine/runtime + loader + executor + ui_interpreter/ui_resolver (Lua-contract runtime) | engine primitive | runtime.ts, loader.ts, ui_interpreter.tsx | runtime: chimera_wilds, dissonance, horse_racing, scrapcrawl, slimeworld, slither_rogue, wire_rust; ui_interpreter/resolver: horse_racing | n/a | studio-authored |
| engine/standaloneLoader | engine primitive | standaloneLoader.ts | none in games; 12 ts/src/standalone/*/entry.tsx | n/a | studio-authored |
| engine/types | engine primitive | types.ts | 39 game dirs (type-only) | n/a | studio-authored |
| ui Button | ui | ui/components/Button.tsx | choke_point, dissonance, horse_racing, mutant_battle_ball, scrapcrawl, shoal, slimeworld, succession, wire_rust (+standalone) | n/a | studio-authored |
| ui Panel | ui | Panel.tsx | choke_point, dissonance, scrapcrawl, wire_rust (+standalone) | n/a | studio-authored |
| ui Badge | ui | Badge.tsx | choke_point, coin_pusher_arcade, dissonance, horse_racing, mutant_battle_ball, scrapcrawl, slime_coin, wire_rust (+standalone, arcade, pages) | n/a | studio-authored |
| ui StatBar | ui | StatBar.tsx | chimera_wilds, dissonance, slime_coin, slimeworld | n/a | studio-authored |
| ui EmptyState | ui | EmptyState.tsx | horse_racing, scrapcrawl | n/a | studio-authored |
| ui ErrorBox | ui | ErrorBox.tsx | horse_racing, scrapcrawl, slimeworld | n/a | studio-authored |
| ui ErrorBoundary | ui | ErrorBoundary.tsx | none in games (components/GameShell) | n/a | studio-authored |
| ui Card | ui | Card.tsx | brewfield, choke_point, dissonance, horse_racing, mutant_battle_ball, scrapcrawl, wire_rust (+standalone) | n/a | studio-authored |
| ui TabBar | ui | TabBar.tsx | horse_racing, slimeworld | n/a | studio-authored |
| ui Modal | ui | Modal.tsx | chimera_wilds, horse_racing, mutant_battle_ball, slime_coin, slither_rogue | n/a | studio-authored |
| ui TitleScreen | ui | TitleScreen.tsx | brewfield, chimera_wilds, choke_point, dissonance, grainworks, horse_racing, mutant_battle_ball, shoal, voiddrift_redux, wire_rust | n/a | studio-authored |
| ui EndStateScreen | ui | EndStateScreen.tsx | brewfield, coin_pusher_arcade, dissonance, horse_racing, scrapcrawl, shoal, slime_coin | n/a | studio-authored |
| ui ProgressIndicator | ui | ProgressIndicator.tsx | brewfield, dissonance | n/a | studio-authored |
| ui MoreGamesByMe | ui | MoreGamesByMe.tsx | brewfield, chimera_wilds, coin_pusher_arcade, gladiator_arena, horse_racing, mutant_battle_ball, scrapcrawl, shoal, slime_coin, slimeworld | n/a | studio-authored |
| ui OnboardingGate (useOnboardingGate) | ui | OnboardingGate.tsx | chimera_wilds, gladiator_arena, horse_racing, planetofgreed, scrapcrawl, shoal, slime_coin, slither_rogue, succession, voiddrift_redux | n/a | studio-authored |
| ui FactionTheme | ui | FactionTheme.tsx | planetofgreed | n/a | studio-authored |


Counts: 46 rows (17 shared/* incl. barrel members, 8 kit/runtime engine rows, 16 ui/components exports; small overlap in grouping). Units with "none yet": saveNamespace, saveMigrations, firestoreBackend, voiceRecognition, creatureArt, kit/plots, schemas (7). UI consumer counts use import-line grep (barrel and direct-file imports); multi-line barrel imports were matched with a multiline grep, so treat as lower bounds.
Note: a game's own ts files not under ts/src/games (e.g. ts/src/standalone, ts/src/components) were reported separately in parentheses.

## 2. Duplication candidates

### 2a. The six ordered leads from `docs/reuse/FINDINGS-2026-12-03.md`, re-checked on current main

| # | Lead | Status | Evidence |
|---|---|---|---|
| 1 | Standalone entries repeat Lua loading | confirmed | `toEngineLuaFiles` appears in 12 ts/src/standalone/*/entry.tsx (brewfield, chimera_wilds, choke_point, dissonance, horse_racing, mutant_battle_ball, scrapcrawl, shoal, slime_coin, slimeworld, slither_rogue, wire_rust); 7 are exactly 65 lines (shoal 62); scrapcrawl vs wire_rust differ by ~20 diff lines. Other entries (grainworks, succession...) are 7-29 lines. |
| 2 | Games open own audio context despite shared sfx | confirmed | `AudioContext` still created in games/{shoal/utils/sound.ts, gladiator_arena/utils/soundEffects.ts, horse_racing/utils/sound.ts, slime_coin/utils/sound.ts, early_learning_buddy/utils/audio.ts, coin_pusher_arcade/utils/sound.ts}; shoal and slime_coin header comments still say "migrate to engine/shared/sfx when it lands". Shared sfx has 11 consumers. |
| 3 | Lua copy_table / clamp | confirmed | `local function copy_table` in engine/systems/inventory.lua, games/{brewfield,scrapcrawl,wire_rust,choke_point}/logic.lua. clamp defined in engine/framework/focus.lua, engine/primitives/action.lua, games/{brewfield,scrapcrawl,shoal,slimeworld}. Outside my TS lane (listed for completeness). |
| 4 | mbbSteering repeats shared steering | confirmed | ts/src/games/mutant_battle_ball/simulation/mbbSteering.ts defines forceSeek/forceArrive/forceFlee locally (header: "Adapted from Shoal's real production pattern"), no import of shared/aiBehavior; shoal imports shared/aiBehavior. Needs a diff of signatures before switching (MBB has extras e.g. forceInterpose). |
| 5 | Seeded random in many places | landed (TS) | ts/tests/test_seeded_random_single_copy.ts guards one mulberry32 (constant 0x6d2b79f5) outside an allow-list: shared/seededRandom.ts, paperDoll/techniqueUtils.ts (documented single-step variant), two standalone POCs, a test helper. Games hits (planetofgreed/rng.ts, wire_rust/run.ts, shoal art, scrapcrawl, gladiator championLadder, slimeworld, chimera tuning) are imports, not copies. artGen/seededRandom.ts is a re-export. Digest characterization tests pin gladiator/scrapcrawl outputs. Residuals: shared/math.ts makePrng (separate LCG, intentionally distinct), 5 Math.random in anatomy, 5 in sportsSim (unseeded). ElderIchor copies out of lane. |
| 6 | Firestore backend duplicated | confirmed, path corrected | Not games/house_of_kings_collab/server (no such dir); it is ts/src/games/house_of_kings_collab/server/{lib/firebaseAdmin,lib/paths,lib/transactionHelpers,middleware/verifyAuth}.ts vs ts/src/engine/shared/firestoreBackend/*. Copies differ (shared 82/55/22/66 lines vs game 47/11/11/57), i.e. shared is a generalized superset, not byte copy. Shared has 0 game consumers (3 tests). Collaboration/deploy constraints still apply (firestore.rules, SECURITY.md in game dir). |
Related harvest: PR #378 (component-harvest, merge cef2680) landed shared/components; git log subject search finds only #378 among #378-#388 in this clone (shallow-ish history; #389 present). Landed items otherwise: shared/math extraction (mbbMath re-exports from barrel), artGen seeded re-export.

Lead 5 on the Lua side is still confirmed (see the seeded LCG row below). Harvest PRs #379-#388 were not found in `git log` subjects in this clone; only #378 was. That is a clone-depth observation, not evidence they did not land.

### 2b. Other candidates

#### Lua, engine, hosts

| Candidate | Copies found | Consumer count | Tests? | Verdict |
|---|---|---|---|---|
| Seeded LCG (mult 1103515245, inc 12345, mod 2^31) | engine: `engine/framework/rng.lua`, `engine/systems/combat.lua` (lcg_mulmod/next/mix). games: `games/shoal/state.lua` (make_prng, fengari-safe split-multiply), `games/dissonance/logic/combat.lua:97`, `run_state.lua:870,1156`, `rooms.lua:175` (unsafe plain `seed*1103515245` past 2^53 on fengari). `games/slimeworld/economy.lua:31` string hash is a different job | 5 engine/game implementations; framework/rng has 0 consumers, combat lcg has 1 (chimera_scrapyard) | rng: tests/test_framework_core.py; shoal: tests/test_shoal.py; dissonance: test_dissonance_run_state.py | extract (route shoal + dissonance to framework/rng; golden tests first; FINDINGS lead 5 still confirmed for Lua) |
| clamp | engine `primitives/action.lua`; game copies: `games/shoal/utils.lua:4` (global), `games/brewfield/logic.lua:11` (local), `games/scrapcrawl/logic.lua:5` (local), `games/slimeworld/breeding.lua:1` (global) | engine used by slither_rogue; 4 re-implementing games | tests/test_shared_lua_primitives.py | use shared as is (adapt: shoal and slimeworld globals shadow the engine one) |
| table copy | engine: `systems/inventory.lua:6 copy_table`, `primitives/entity.lua copy_entity`, `systems/tutorial.lua copy_state`, `framework/scene.lua copy_state`, `framework/focus.lua copy_node`; games: `brewfield:22`, `scrapcrawl:21`, `wire_rust:5`, `choke_point:5` (copy_table); slime_coin uses copy_entity | 4 games local, 1 uses engine, 5 engine-internal | inventory tests only | use shared as is (`copy_entity`); engine-internal local copies: adapt/leave |
| Layout resolver (flex) | `engine/ui/resolver.lua`, `engine/ui/resolver.py`, `ts/src/engine/ui_resolver.ts`, plus Rust `hosts/core/src/layout.rs` (different, fixed 640x480 plan, not a port) | Lua copy: 0 games; Py: tests + PyGame renderer; TS: horse_racing | tests/test_ui_resolver.py, ts/tests/test_ui_resolver.ts (none for Lua) | leave (deliberate triple port, documented "identical algorithm"); Lua copy has no consumer |
| `collect()` list normaliser | engine `primitives/action.lua:27`; dissonance has 4 per-file `if collect then return collect(t) end` shims (combat, run_state, enemies, rooms) | wire_rust, horse_racing, choke_point call it directly | indirect | leave |
| Same-job RNG helpers: rand_int/rand_item | engine action.lua only; games call `math.random` directly (see Section 1 counts: ~100 call sites, 20 files) | engine fns have 0 external callers found | no | leave (prefer seeded rng at extraction time) |
| Host key mapping to Intent | `hosts/miyoo/src/keys.rs` (80), `hosts/pc/src/keys.rs` (163), shared `hosts/core/src/intent.rs` | 2 hosts | pc: tests/cli.rs; miyoo: tests | leave (per-device by design, ADR-025) |
| Game-list / CLI scaffolding | `hosts/pc/src/games.rs` vs `hosts/core/src/app.rs`; miyoo `main.rs` | 2 hosts | pc games.rs unit test | leave (thin; check later if a 3rd host appears) |
| Engine systems header drift | `engine/systems/combat.lua` header "Used by: BattleBots (Phase 3+)" while only chimera_scrapyard consumes; `market.lua` DEPRECATED fn | n/a | n/a | leave (doc fix only, not a duplicate) |

#### TypeScript

| Candidate | Copies found | Consumer count | Tests? | Verdict |
|---|---|---|---|---|
| Per-game WebAudio sound managers | 6 files listed in lead 2 | 6 own vs 11 on shared sfx | shared sfx 4 tests; games' own: unknown | adapt (extend shared/sfx, then migrate) |
| Standalone Lua bootstrap | 12 entry.tsx | 12 | none seen | extract |
| mbbSteering vs shared/aiBehavior steering | mutant_battle_ball/simulation/mbbSteering.ts; engine/shared/aiBehavior/steering.ts | 2 | aiBehavior 2 tests | adapt |
| HelpModal | grainworks/components/HelpModal.tsx (185 lines, game-specific content), coin_pusher_arcade/components/HelpModal.tsx (68 lines) | 2 | no | adapt (shell on ui Modal, content per game) |
| formatTime | slimeworld/components/MissionsTab.tsx:114, slither_rogue/components/GameHUD.tsx:45 (.bak copy in slimeworld ignored) | 2 | no | leave (trivial; fold into a shared util only if a third appears) |
| Canvas resize/input handlers | grainworks/hooks/useCanvasInput.ts, shoal (ReefPreview, RotateHint, App), voiddrift_redux/components/OrbitalCanvas.tsx, slither_rogue/components/GameCanvas.tsx, planetofgreed/App.tsx, grainworks/App.tsx | 6 games | no | extract candidate (hook useCanvasSize/useCanvasInput) after a diff read; not yet read in depth |
| Firestore backend | see lead 6 | 1 game | 3 tests on shared | adapt |
| Unseeded Math.random in shared modules | anatomy (5), sportsSim (5), sfx (1), paperDoll (1) | mutant_battle_ball, gladiator_arena | combat/sportsSim tests exist | adapt (inject rng; planetofgreed/rng.ts EngineContext is the pattern) |
| saveNamespace/saveMigrations/voiceRecognition/creatureArt/schemas | shared but unused | 0 | 1-2 tests each | leave (shared, awaiting consumers) |

## 3. Three best extractions

Only candidates with 2+ real current consumers qualify (ADR-014). All three were found by grep; the canvas one has not been diffed yet and is demoted to "adapt" if the copies diverge.

1. **Standalone game bootstrap**: Contract: `bootStandaloneLuaGame({ gameId, luaFiles, App, ...opts })` replacing the ~65-line toEngineLuaFiles + mount block; keep the per-game Lua glob so the standalone-bundle leak concern (loader.ts globbing every game's Lua) is not reintroduced. Home: host/glue layer (ts/src/engine/standaloneLoader.ts neighbour, ADR-025 "host/screen" side, no rules). Consumers: brewfield, chimera_wilds, choke_point, dissonance, horse_racing, mutant_battle_ball, scrapcrawl, shoal, slime_coin, slimeworld, slither_rogue, wire_rust (12 entries).
2. **Games onto shared/sfx (extend with per-game tone banks)**: Contract: shared sfx engine already exposes unlock/autoUnlock/events; add a tone-recipe registration so a game supplies its recipes, the engine owns the single AudioContext. Home: engine shared (contract layer, rules-free, ts/src/engine/shared/sfx). Consumers: coin_pusher_arcade, early_learning_buddy, gladiator_arena, horse_racing, shoal, slime_coin (each owns a private AudioContext now).
3. **Canvas size/pointer hook (`useCanvasSurface`)**: Contract: `{ ref, width, height, dpr, onPointer(down|move|up), onWheel }` with resize via ResizeObserver, cleanup included. Home: ts/src/ui (screen layer; no rules). Consumers: grainworks (useCanvasInput.ts already isolates it), voiddrift_redux (OrbitalCanvas), slither_rogue (GameCanvas), shoal (ReefPreview/App). Needs a code diff pass first (not read in depth here); if the copies diverge, demote to "adapt".
Runner-up: mbbSteering -> shared/aiBehavior (2 consumers: mutant_battle_ball, shoal).

Lua-side candidate worth a directive of its own: seeded LCG consolidation (`engine/framework/rng.lua` has no consumer while shoal and dissonance keep private copies). Golden tests first.

## 4. Fold-in: `examples/` and ElderIchor

The `examples/` surface is complete in `docs/reuse/EXAMPLES-INVENTORY-2026-12-03.md`. Its three best extractions follow (text copied from its Section 2; the source file's garbled arrow and dash characters were repaired on copy, nothing else changed). They are the cross-surface top candidates alongside Section 3.

All three stay inside RFDGameStudio (no new repo), satisfy ADR-014/ADR-025's 2+-real-consumer and small-contract rules, fill verified gaps absent from `engine/` and `hosts/core/`, and respect ADR-032 runtime boundaries. *(Provenance note per ADR-026/ADR-033: before landing any extracted file, confirm studio authorship / MIT licence since most demo source files omit SPDX headers.)*

### 1. Two-Step Armed Confirm (`armedConfirm` + `useArmedConfirm` + `RestartButton`)
- **Contract & target home (ADR-025):**
  - Pure core (~16 lines, zero deps) → `ts/src/engine/kit/armedConfirm.ts`: `ARM_WINDOW_MS = 3000`, `pressArmed(armed) -> { armed, confirmed }`, `armedLabel(armed, idle, confirm)`.
  - React hook (~35 lines) + thin button → `ts/src/ui/components/` (web runtime only, ADR-032): `useArmedConfirm(onConfirm, ms?) -> { armed, trigger }` and `<RestartButton />`.
  - Cleanest existing split to promote from: `examples/kingmaker-squads/` (pure util + hook + component).
- **Real consumers (5 distinct demos, 5 folders):**
  1. [examples/kingmaker-squads/src/utils/armedConfirm.ts](../../examples/kingmaker-squads/src/utils/armedConfirm.ts), [examples/kingmaker-squads/src/hooks/useArmedConfirm.ts](../../examples/kingmaker-squads/src/hooks/useArmedConfirm.ts), [examples/kingmaker-squads/src/components/RestartButton.tsx](../../examples/kingmaker-squads/src/components/RestartButton.tsx)
  2. [examples/factory-idle-precision-armory-phase2/src/engine/useArmedConfirm.ts](../../examples/factory-idle-precision-armory-phase2/src/engine/useArmedConfirm.ts)
  3. [examples/7-days-to-fry/src/components/RestartButton.tsx](../../examples/7-days-to-fry/src/components/RestartButton.tsx)
  4. [examples/ledger/src/components/RestartButton.tsx](../../examples/ledger/src/components/RestartButton.tsx)
  5. [examples/systemic-extract/src/game/restart-confirm.ts](../../examples/systemic-extract/src/game/restart-confirm.ts), [examples/systemic-extract/src/components/raid/RaidRestartButton.tsx](../../examples/systemic-extract/src/components/raid/RaidRestartButton.tsx)

### 2. Versioned `StorageLike` Web Persistence Envelope (`createVersionedStore`)
- **Contract & target home (ADR-025):**
  - Renderer-free TS (~60 lines, zero deps) → `ts/src/engine/kit/storage.ts`: `StorageLike` (`getItem`/`setItem`/`removeItem`), `browserStorage()`, and `createVersionedStore<T>({ key, version, isValid, prepare?, hydrate? }) -> { serialize, restore, load, save, clear }`.
  - Never throws on missing/blocked/full storage or corrupt JSON, takes a plain object in Vitest, and gives the TS web host parity with [engine/framework/save.lua](../../engine/framework/save.lua).
- **Real consumers (3 distinct verbatim-pattern demos + 10 ad-hoc `localStorage` demos):**
  1. [examples/7-days-to-fry/src/saveGame.ts](../../examples/7-days-to-fry/src/saveGame.ts)
  2. [examples/planetforge/src/persistence.ts](../../examples/planetforge/src/persistence.ts)
  3. [examples/factory-idle-precision-armory-phase2/src/engine/persistence.ts](../../examples/factory-idle-precision-armory-phase2/src/engine/persistence.ts)
  - *(Next-wave adopters when touched under ADR-034: `bpo-sim`, `coin-pusher-arcade`, `corpworld`/`planetofgreed`, `dissonance-prototype`, `horse-racing-&-breeding`, `kingmaker-squads`, `mutant-battle-ball`, `slimegarden`/`slimeworld`, `slither-rogue_-evolution`, `voidrift-redux-station-sim`.)*

### 3. Zero-Dependency Web Audio Procedural Synth Core (`createWebAudioSynth`)
- **Contract & target home (ADR-025 / ADR-032 / ADR-037):**
  - Web-host audio adapter (~80 lines, zero deps; browser runtime only — rules emit sound events per [engine/framework/events.lua](../../engine/framework/events.lua)) → `ts/src/engine/shared/audio/synth.ts`: lazy `AudioContext`/`webkitAudioContext` + `resume()`, `isMuted`/`setMuted`/`toggleMute`/`setVolume`, and 3 primitives: `playTone({ wave, fromHz, toHz?, duration, gain, delay? })`, `playSequence(steps)`, `playNoise({ duration, gain, filterType?, filterHz? })`. Each game keeps only its small declarative SFX map.
  - **ADR-037 reuse check:** Compare against MIT-licensed `zzfx` before writing; a ~80-line plain Web Audio wrapper is small enough to stay dependency-free while preserving exact existing SFX signatures across the 6 games.
- **Real consumers (6 distinct demos, 8 folders):**
  1. [examples/armory-storefront-spindle/src/engine/audio.ts](../../examples/armory-storefront-spindle/src/engine/audio.ts) *(and lineage copies [examples/factory-idle-precision-armory-phase1/src/engine/audio.ts](../../examples/factory-idle-precision-armory-phase1/src/engine/audio.ts), [examples/factory-idle-precision-armory-phase2/src/engine/audio.ts](../../examples/factory-idle-precision-armory-phase2/src/engine/audio.ts))*
  2. [examples/bpo-sim/src/utils/audio.ts](../../examples/bpo-sim/src/utils/audio.ts)
  3. [examples/coin-pusher-arcade/src/sound.ts](../../examples/coin-pusher-arcade/src/sound.ts)
  4. [examples/kingmaker-squads/src/utils/audio.ts](../../examples/kingmaker-squads/src/utils/audio.ts)
  5. [examples/systemic-extract/src/game/audio.ts](../../examples/systemic-extract/src/game/audio.ts)
  6. [examples/voidrift-redux-station-sim/src/services/audio.ts](../../examples/voidrift-redux-station-sim/src/services/audio.ts)

*(Close runner-up #4: **2D Voronoi Half-Plane Clipping & Polygon Adjacency** — 3 distinct consumers in [examples/kingmaker-squads/src/utils/cityGeneration/patchGenerator.ts](../../examples/kingmaker-squads/src/utils/cityGeneration/patchGenerator.ts) + [territoryAdjacency.ts](../../examples/kingmaker-squads/src/utils/territoryAdjacency.ts), [examples/planetofgreed/src/utils/mapGenerator.ts](../../examples/planetofgreed/src/utils/mapGenerator.ts) / `corpworld`, and [examples/slimeworld/src/gameLogic.ts](../../examples/slimeworld/src/gameLogic.ts) / `slimegarden`, already unit-tested in `kingmaker-squads`, pending an ADR-037 check against ISC-licensed `d3-delaunay`.)*

---

ElderIchor was not scanned: the directive makes it another lane's job. Elder Ichor's demos and their code split are covered in `docs/directives/Ready_Hands_Move_To_Studio_Directive.md` and the roadmap map, not here.

## 5. Not read

- (Lua, hosts) `engine/` bodies read only by header/first 6 lines plus function-list grep: all 22 Lua files and `resolver.py` (not read in full).
- (Lua, hosts) `games/*` logic files: not read in full; consumers and duplicates established by grep only. `games/slimeworld/logic_original.lua` excluded from greps where noted.
- (Lua, hosts) `games/*/data.yaml`, `ui.yaml`, `glossary.yaml`, `lore.yaml`, `dialogue.yaml`: not read (only `systems.yaml` engine_systems grep).
- (Lua, hosts) `hosts/core/src/*.rs`: only first 4 lines of each plus `contract.rs` lines 10-175; `*_tests.rs` not read.
- (Lua, hosts) `hosts/miyoo/src`, `hosts/pc/src`: first 4 lines only; `hosts/miyoo/screens/*.lua`: first 4 lines + 2 greps; `hosts/miyoo/scripts/*`, `Dockerfile`, `package/`, `tools/rasterize` (header only), `tests/golden*/`, `sprites/` (README licence section only), `Cargo.lock` files.
- (Lua, hosts) `packages/itch_publisher/` sources: not read (pyproject only); `docs/phases`, `docs/state` not read.
- (Lua, hosts) Not run: `scan_duplicates.py`, pytest. Not read: FINDINGS-2026-12-03.md lead verification beyond the seeded-random lead (other five leads are outside this lane or not verified here), ADRs, `docs/ENGINE_KIT_PROVENANCE.md` (does not exist), `packages/kit3d` (does not exist).
- (Lua, hosts) Skipped by instruction: examples/, intake/, _check/, archive/, studio/, studio_mcp/, ts/tests/test_kit_private_terms.ts. ts/src and ts/tests were grepped (not read) only for consumers of engine/ Lua files.
- (TS) examples/, intake/, _check/, archive/, studio/, studio_mcp/ (excluded). ts/tests/test_kit_private_terms.ts (never decoded; ts/tests/_kit_source/plots.node.txt only listed, not opened). docs/ENGINE_KIT_PROVENANCE.md does not exist at the cited path (searched, not found). Bodies of most engine modules were skimmed via headers/exports, not read in full; canvas handler candidates and per-game sound managers were not diffed; docs/adr/* and EXAMPLES-INVENTORY not read in this lane. Lua engine/, games/ Lua, hosts/, packages/kit3d (kit3d dir absent; packages/ has only itch_publisher) belong to other lanes beyond lead 3 spot-greps. ts/src/standalone beyond entry.tsx and ts/src/components, arcade, pages not inventoried.
- Not run: `uv run pytest tests/test_engine_kit_provenance.py` (the test file and the provenance doc it needs are absent) and any kit test. Docs-only change; nothing executed.
- Test counts and "Tests?" cells come from file listing and grep, not from running the suites.

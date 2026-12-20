# Reuse Inventory: engine / games / hosts — 2026-12-05

Read-only inventory of the live reuse surface: `engine/`, `games/`, `hosts/`, `ts/src/engine/`, `ts/src/games/`, `ts/src/ui/`, `packages/`. Companion to `docs/reuse/FINDINGS-2026-12-03.md` (raw duplication scan) and `docs/reuse/EXAMPLES-INVENTORY-2026-12-03.md` (the `examples/` surface). All consumers were found by grepping imports, `systems.yaml` (`engine_systems:`/`lua_files:`) and Cargo manifests — never guessed. `none yet` means zero game consumers found on current main. `examples/`, `intake/`, `_check/`, `archive/`, `studio/`, `studio_mcp/` and ElderIchor paths are out of scope per the directive.

## 1. Shared surface as it stands

### engine/ (Lua — loaded under the ADR-006 four-file contract)

All 7 `engine/primitives/*.lua` files are loaded **unconditionally** into every Lua-backed game's interpreter — by `ts/src/engine/loader.ts` (`PRIMITIVE_ORDER`) on the web host and `hosts/core/src/contract.rs` (`PRIMITIVES`) on the native hosts — so each primitive's consumer set is all 13 Lua games: brewfield, chimera_scrapyard, chimera_wilds, choke_point, dissonance, horse_racing, mutant_battle_ball, scrapcrawl, shoal, slime_coin, slimeworld, slither_rogue, wire_rust. `engine/systems/*.lua` files are opt-in via `engine_systems:` in each game's `systems.yaml`; only chimera_scrapyard, horse_racing and wire_rust declare any. No game declares `framework: 1`; framework files reach a live game only through chimera_scrapyard's `save/` contract folder.

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| engine/primitives/action.lua | engine primitive | globals `clamp`, `rand_int`, `rand_item`, `collect` | all 13 Lua games (unconditional load) | yes — `rand_int`/`rand_item` over seeded `math.random` (contract.rs sets `math.randomseed(SEED)` + `SEED` global) | studio-authored |
| engine/primitives/entity.lua | engine primitive | entity/attribute helpers (globals) | all 13 Lua games | n/a | studio-authored |
| engine/primitives/resolution.lua | engine primitive | resolution helpers (globals) | all 13 Lua games | n/a | studio-authored |
| engine/primitives/consequence.lua | engine primitive | consequence/queue helpers (globals) | all 13 Lua games | n/a | studio-authored |
| engine/primitives/movement.lua | engine primitive | `dist2`, `normalize_angle`, movement helpers | all 13 Lua games | n/a | studio-authored |
| engine/primitives/physics.lua | engine primitive | physics helpers (globals) | all 13 Lua games | n/a | studio-authored |
| engine/primitives/lifecycle.lua | engine primitive | lifecycle helpers (globals) | all 13 Lua games | n/a | studio-authored |
| engine/systems/combat.lua | system | `combat_*` globals | chimera_scrapyard | yes (seeded hit rolls via `rand_int`) | studio-authored |
| engine/systems/genetics.lua | system | `genetics_*` globals | horse_racing | yes | studio-authored |
| engine/systems/inventory.lua | system | `inventory_*` globals | chimera_scrapyard, wire_rust | n/a | studio-authored |
| engine/systems/market.lua | system | `market_*` globals | horse_racing | n/a | studio-authored |
| engine/systems/odds.lua | system | `odds_*` globals (depends on action.lua `clamp`/`rand_int`/`rand_item`) | horse_racing | yes | studio-authored |
| engine/systems/tutorial.lua | system | `tutorial_check`/`tutorial_new`/`tutorial_view`/`tutorial_permits`/`tutorial_signal`/`tutorial_skip` | none yet | n/a | studio-authored |
| engine/framework/json.lua | kit | `Framework.json.encode`/`decode`/`clone` | chimera_scrapyard (via `Framework.save` payloads) | n/a | studio-authored |
| engine/framework/save.lua | kit | `Framework.save.pack`/`unpack`/`reload_plan` | chimera_scrapyard (`games/chimera_scrapyard/save/shape.lua` calls `pack`/`unpack`; host contract drives save files) | yes (versioned payloads) | studio-authored |
| engine/framework/rng.lua | kit | `Framework.rng.new(seed)` + `.next`/`.int`/`.chance`/`.pick`/`.shuffle` | none yet — harness/tests only; contract.rs seeds `math.random` directly instead | yes | studio-authored |
| engine/framework/events.lua | kit | `Framework.events.make`/`validate` | none yet — harness/tests only | n/a | studio-authored |
| engine/framework/scene.lua | kit | `Framework.scene.reduce`/`analyze` | none yet — harness/tests only | n/a | studio-authored |
| engine/framework/focus.lua | kit | `Framework.focus` move/confirm/tap/back/handle | none yet — harness/tests only | n/a | studio-authored |
| engine/framework/view.lua | kit | `Framework.view.make`/`validate` | none yet — harness/tests only | n/a | studio-authored |
| engine/framework/harness.lua | kit | JSON-in/JSON-out batch runner | none yet — driven by studio tooling/tests, not games | n/a | studio-authored |
| engine/ui/resolver.lua | ui | `resolve` (ui.yaml layout resolver) | none yet at runtime — tests and the studio contract suite exercise `engine/ui/resolver.py`; horse_racing (TS) consumes the TS mirror `ts/src/engine/ui_resolver.ts`. No host consumes a resolver.rs (none exists). | n/a | studio-authored; three parallel mirrors (.lua/.py/.ts) — see §2 |

### hosts/ (native hosts — `host-core` + two device hosts)

`hosts/miyoo` and `hosts/pc` both depend on `host-core = { path = "../core" }` — the "many hosts, one core" shape (ADR-025) already realized for native targets.

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| hosts/core/src/contract.rs | host | `load`/`load_saved` four-file contract loader; `PRIMITIVES`/`PRIMITIVE_ORDER`; `SEED` | hosts/miyoo, hosts/pc (path deps); drives all 13 Lua games | yes (`math.randomseed(SEED)` + `SEED` global) | studio-authored |
| hosts/core/src/host.rs | host | session lifecycle, save I/O, pause menu, dev reload | miyoo, pc | n/a | studio-authored |
| hosts/core/src/app.rs | host | CLI/flags wiring | miyoo, pc | n/a | studio-authored |
| hosts/core/src/harness.rs | host | `--headless`/`--script` driver | miyoo, pc | n/a | studio-authored |
| hosts/core/src/bench.rs | host | `--bench` fps meter | miyoo, pc | n/a | studio-authored |
| hosts/core/src/intent.rs | host | `Intent` enum + key mapping | miyoo, pc | n/a | studio-authored |
| hosts/core/src/layout.rs | host | 640x480 layout constants | miyoo, pc | n/a | studio-authored |
| hosts/core/src/runner.rs | host | turn/tick/hold run loop | miyoo, pc | n/a | studio-authored |
| hosts/core/src/present.rs | host | framebuffer page presenter | miyoo, pc | n/a | studio-authored |
| hosts/core/src/turn.rs | host | 180° back-to-front write | miyoo, pc | n/a | studio-authored |
| hosts/core/src/render.rs | host | software renderer | miyoo, pc | n/a | studio-authored |
| hosts/core/src/skin.rs | host | skin/theme for chrome | miyoo, pc | n/a | studio-authored |
| hosts/core/src/sprites.rs | host | PNG paper-doll sprite compositor | miyoo (chimera_scrapyard sprite packs), pc | n/a | studio-authored |
| hosts/core/src/{battle,battle_view,battle_art,shots}.rs | host | battle screen + screenshot capture | chimera_scrapyard (`hosts/miyoo/screens/`), pc | n/a | studio-authored |
| hosts/miyoo/src/{main,device,keys}.rs | host | Miyoo Mini Plus device host (framebuffer + keys) | chimera_scrapyard, chimera_wilds (per screens/) | n/a | studio-authored |
| hosts/miyoo/screens/*.lua (2 files) | host | per-game device screens | chimera_scrapyard, chimera_wilds | n/a | studio-authored |
| hosts/miyoo/scripts/*.py (5 files) | host | art/sprite packaging tooling | chimera_scrapyard assets | n/a | studio-authored |
| hosts/miyoo/tools/rasterize | host | PNG-to-framebuffer rasterizer | chimera_scrapyard | n/a | studio-authored |
| hosts/pc/src/{main,window,keys,desktop,games,profile}.rs | host | desktop host, minifb window, game discovery, `profiles/*.yaml` | all Lua games runnable on desktop via `profiles/miyoo-mini-plus.yaml` | n/a | studio-authored (window dep minifb is MIT OR Apache-2.0 per Cargo.toml comment) |

### ts/src/engine/ (TypeScript runtime + shared layer per ADR-014/025)

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| ts/src/engine/types.ts | engine primitive | `GameConfig`/`GameSession`/`GameFiles`/`GameRendererProps` | every game in `ts/src/games/registry.ts` (TS-native + Lua-backed) | n/a | studio-authored |
| ts/src/engine/loader.ts | host | `loadGameFiles`/`createLoader`; `PRIMITIVE_ORDER` | all 13 Lua-backed games on the web host | n/a | studio-authored |
| ts/src/engine/executor.ts | engine primitive | `LuaExecutor` (fengari Lua 5.3 VM) | all 13 Lua-backed games | yes (seed param) | studio-authored (fengari MIT dep) |
| ts/src/engine/runtime.ts | host | `call`/`getStaticList`/`getSchema`/`loadGame` Lua-React bridge | chimera_wilds, dissonance, horse_racing, scrapcrawl, slimeworld, slither_rogue, wire_rust + `hooks/useLuaCall.ts`, `arcade/GameLoader.tsx` | n/a | studio-authored |
| ts/src/engine/standaloneLoader.ts | host | `buildStandaloneSession` | 12 standalone entries: brewfield, chimera_wilds, choke_point, dissonance, horse_racing, mutant_battle_ball, scrapcrawl, shoal, slime_coin, slimeworld, slither_rogue, wire_rust | n/a | studio-authored |
| ts/src/engine/ui_resolver.ts | engine primitive | `resolveViewport`/`buildBoundsMap` (TS mirror of engine/ui/resolver.lua) | horse_racing | n/a | studio-authored |
| ts/src/engine/ui_interpreter.tsx | ui | `interpretLayout` | horse_racing | n/a | studio-authored |
| ts/src/engine/diagnostics/ | kit | `recordDiagnostic`/`formatDiagnostics`/`installGlobalDiagnostics`/`createRingBuffer` | `components/GameShell.tsx`, `ui/components/ErrorBoundary.tsx` (arcade shell — reaches all arcade games transitively) | n/a | studio-authored |
| ts/src/engine/schemas/ | kit | `dataSchemas`/`validateGameData` | none yet (tests only) | n/a | studio-authored |
| ts/src/engine/tuning/ | kit | `defineKnob`/`tuned`/`GameTuning` | scrapcrawl, chimera_wilds (+ `ts/src/games/tuning-registry.ts`) | n/a | studio-authored |
| ts/src/engine/playtest/ | kit | `playRun`/`PlaytestAdapter`/`Policy` | scrapcrawl, dissonance | yes | studio-authored |
| ts/src/engine/kit/plots.ts | kit | `hexPlot`/`openGates`/`Off` | none yet — `docs/ENGINE_KIT_PROVENANCE.md` records "Named consumer: pending" (crossed 2026-11-28) | n/a | studio-authored (MIT, 2026 RFD IT Services, per provenance) |
| ts/src/engine/artGen/ | kit | `canvasTeardropFinPath`/`canvasRadialBurstPath`/`canvasIrregularFragmentPath`/`renderPolygonPoints`; re-exports `mulberry32`/`hashStringToSeed` | shoal, slimeworld, dissonance (shapes); wire_rust, scrapcrawl, planetofgreed, gladiator_arena, chimera_wilds (rng re-export) | yes | studio-authored (ADR-014 proof case — confirmed live imports) |
| ts/src/engine/creatureArt/ | kit | `resolveCreatureArt` | none yet (tests only) | n/a | studio-authored |
| ts/src/engine/paperDoll/ | ui | `PaperDoll` component, composer, bodyPlans, chimera presets | mutant_battle_ball, chimera_wilds | yes (seeded `techniqueUtils` variant, allow-listed by the seeded-random guard) | studio-authored |
| ts/src/engine/shared/seededRandom.ts | engine primitive | `mulberry32`/`hashStringToSeed` | chimera_wilds, gladiator_arena, planetofgreed, scrapcrawl, slimeworld, wire_rust (direct) + artGen re-export consumers (shoal, dissonance) | yes | studio-authored; single-copy enforced by `ts/tests/test_seeded_random_single_copy.ts` |
| ts/src/engine/shared/math.ts | engine primitive | `clamp`/`dist2`/`lerp`/`makePrng`/`prngFloat`/`prngInt`/`limitVector`/`normalize` | mutant_battle_ball (`utils/mbbMath.ts` re-export), shoal (shared barrel) | yes (`makePrng` LCG — deliberate, allow-listed) | studio-authored |
| ts/src/engine/shared/persistence.ts | kit | `loadSave`/`writeSave`/`clearSave`/`StorageLike` | chimera_wilds, coin_pusher_arcade, dissonance, early_learning_buddy, gladiator_arena, grainworks, horse_racing, mutant_battle_ball, planetofgreed, scrapcrawl, shoal, slime_coin, slimeworld, slither_rogue, succession, voiddrift_redux (16 games; zero direct `localStorage` in ts/src/games) | n/a | studio-authored |
| ts/src/engine/shared/saveNamespace.ts | kit | namespaced storage keys | none yet (internal to persistence) | n/a | studio-authored |
| ts/src/engine/shared/saveMigrations.ts | kit | `MigrationRegistry` | none yet (internal to persistence) | n/a | studio-authored |
| ts/src/engine/shared/sfx/ | kit | `sfx.play`/`sfx.autoUnlock`/`SfxEngine` + named-event registry | chimera_wilds, choke_point, dissonance, mutant_battle_ball, planetofgreed, scrapcrawl, slither_rogue, slimeworld, succession, voiddrift_redux, wire_rust (11 games) | n/a | studio-authored |
| ts/src/engine/shared/aiBehavior/ | system | `forceSeek`/`forceFlee`/`forceSeparate`/`forceAvoid`/`forceAlign`/`forceCohere` + `yukaStates` | shoal | n/a | studio-authored |
| ts/src/engine/shared/sportsSim/ | system | `GameEngine`/`BallSystem`/`CombatSystem`/`DisposalSystem`/`UniversalDecisionSystem` | mutant_battle_ball | n/a | studio-authored |
| ts/src/engine/shared/combat/ | system | `resolveCellCombat` | planetofgreed | n/a | studio-authored |
| ts/src/engine/shared/componentTypes.ts | system | Unit/Cell/Combat type re-exports | planetofgreed | n/a | studio-authored |
| ts/src/engine/shared/components/ | ui | AlertQueue, BoardroomHeader, CombatResolutionView, DailyEventModal, PlanetMap | planetofgreed | n/a | studio-authored |
| ts/src/engine/shared/partSlots.ts | system | `Part`/`PartSlot`/`PartsBySlot`/`PART_SLOTS`/`BrandId`/`QualityTier` | mutant_battle_ball, chimera_wilds | n/a | studio-authored |
| ts/src/engine/shared/wheelRelation.ts | system | `getRelation` | brewfield | n/a | studio-authored |
| ts/src/engine/shared/anatomy/ | system | `anatomyModule` + types | mutant_battle_ball, gladiator_arena | n/a | studio-authored |
| ts/src/engine/shared/personGenerator/ | system | archetypes, `RoleSymbol`, `roleSymbols` | succession, role_symbol_viewer | n/a | studio-authored |
| ts/src/engine/shared/portalAdapter/ | host | portal detection/interface + `adapters/y8` | shoal | n/a | studio-authored |
| ts/src/engine/shared/firestoreBackend/ | host | `firebaseAdmin`/`paths`/`transactionHelpers`/`verifyAuth` | none yet — tests only; `ts/src/games/house_of_kings_collab/server/` keeps its own drifted copies (§2 lead 6) | n/a | studio-authored |
| ts/src/engine/shared/voiceRecognition/ | kit | `SpeechEngine`/`fuzzyMatch`/`levenshteinDistance` | none yet — extracted from early_learning_buddy but `ts/src/games/early_learning_buddy/utils/speech.ts` still ships its own copy (§2) | n/a | studio-authored |

### ts/src/ui/components/ (shared chrome, ADR-008) and packages/

*(component rows list only verified game consumers from import greps)*

| Unit | Kind | Entry point | Consumers | Seeded | License note |
|---|---|---|---|---|---|
| ui/components/Badge.tsx | ui | `<Badge>` | wire_rust, slime_coin, mutant_battle_ball, horse_racing, dissonance, choke_point, scrapcrawl, coin_pusher_arcade | n/a | studio-authored |
| ui/components/Button.tsx | ui | `<Button>` | wire_rust, succession, slimeworld, shoal, scrapcrawl, mutant_battle_ball, horse_racing, dissonance, choke_point | n/a | studio-authored |
| ui/components/Card.tsx | ui | `<Card>` | wire_rust, scrapcrawl, mutant_battle_ball, horse_racing, dissonance, choke_point, brewfield | n/a | studio-authored |
| ui/components/EmptyState.tsx | ui | `<EmptyState>` | scrapcrawl, horse_racing | n/a | studio-authored |
| ui/components/EndStateScreen.tsx | ui | `<EndStateScreen>` | slime_coin, shoal, scrapcrawl, horse_racing, dissonance, coin_pusher_arcade, brewfield | n/a | studio-authored |
| ui/components/ErrorBoundary.tsx | ui | `<ErrorBoundary>` | `components/GameShell.tsx` (all arcade games via the shell) | n/a | studio-authored |
| ui/components/ErrorBox.tsx | ui | `<ErrorBox>` | slimeworld, scrapcrawl, horse_racing | n/a | studio-authored |
| ui/components/FactionTheme.tsx | ui | `<FactionTheme>` | planetofgreed | n/a | studio-authored |
| ui/components/Modal.tsx | ui | `<Modal title onClose showClose>` (overlay + panel + header) | slither_rogue, slime_coin, mutant_battle_ball, horse_racing, chimera_wilds | n/a | studio-authored |
| ui/components/MoreGamesByMe.tsx | ui | `<MoreGamesByMe>` | slimeworld, slime_coin, shoal, scrapcrawl, mutant_battle_ball, horse_racing, gladiator_arena, coin_pusher_arcade, chimera_wilds, brewfield | n/a | studio-authored |
| ui/components/OnboardingGate.tsx | ui | `<OnboardingGate>` | voiddrift_redux, succession, slither_rogue, slime_coin, shoal, scrapcrawl, planetofgreed, horse_racing, gladiator_arena, chimera_wilds | n/a | studio-authored |
| ui/components/Panel.tsx | ui | `<Panel>` | wire_rust, scrapcrawl, dissonance, choke_point | n/a | studio-authored |
| ui/components/ProgressIndicator.tsx | ui | `<ProgressIndicator>` | dissonance, brewfield | n/a | studio-authored |
| ui/components/StatBar.tsx | ui | `<StatBar>` | slimeworld, slime_coin, dissonance, chimera_wilds | n/a | studio-authored |
| ui/components/TabBar.tsx | ui | `<TabBar>` | slimeworld, horse_racing | n/a | studio-authored |
| ui/components/TitleScreen.tsx | ui | `<TitleScreen>` | wire_rust, voiddrift_redux, slime_coin, shoal, scrapcrawl, planetofgreed, mutant_battle_ball, horse_racing, grainworks, gladiator_arena, dissonance, choke_point, chimera_wilds, brewfield | n/a | studio-authored |
| packages/itch_publisher | host | Butler-based publish CLI/tool | none yet (publishing tool — consumed by release process, not games) | n/a | studio-authored |
| packages/kit3d/ | kit | three.js kit + classic-JS files (planned per ADR-025) | none yet — **directory does not exist on main**; may only be created under a directive that names it | n/a | n/a (planned) |

## 2. Duplication candidates

Verdicts per the directive's vocabulary: `use shared as is` / `adapt` / `extract` / `leave`. The six ordered leads from `docs/reuse/FINDINGS-2026-12-03.md` are re-verified against current main and marked **confirmed** / **stale** / **landed**.

| Candidate | Copies found | Consumer count | Tests? | Verdict |
|---|---|---|---|---|
| **Lead 1 — standalone entry glob plumbing** (`toEngineLuaFiles` + data/ui/systems yaml globs, ~35 lines each) | 12 identical copies: `ts/src/standalone/{brewfield,chimera_wilds,choke_point,dissonance,horse_racing,mutant_battle_ball,scrapcrawl,shoal,slime_coin,slimeworld,slither_rogue,wire_rust}/entry.tsx` | 12 | yes — `ts/tests/test_standalone_factory.ts` + per-game builds | **confirmed** → `extract` (a `buildStandaloneLuaModules(gameId)`/`createStandaloneGame` helper next to `standaloneLoader.ts`, or generation via `generate-standalone-entry.ts`) |
| **Lead 2 — own Web Audio engines despite shared sfx** | `coin_pusher_arcade/utils/sound.ts`, `early_learning_buddy/utils/audio.ts`, `gladiator_arena/utils/soundEffects.ts`, `horse_racing/utils/sound.ts`, `shoal/utils/sound.ts`, `slime_coin/utils/sound.ts` — each opens its own `AudioContext`; shared `ts/src/engine/shared/sfx/` already consumed by 11 games | 6 holdouts (11 adopted) | yes — `ts/tests/test_sfx.ts` + per-game sound tests | **confirmed (partially landed)** → `use shared as is` after extending the sfx event map for holdout-specific names |
| **Lead 3 — Lua `copy_table` / `clamp` shadowing** | `copy_table` redefined in `games/{brewfield,choke_point,scrapcrawl,wire_rust}/logic.lua` + `engine/systems/inventory.lua` (5); `clamp` shadowed in brewfield, scrapcrawl, shoal (`utils.lua`), slimeworld (`breeding.lua`, `logic_original.lua`) despite global in `engine/primitives/action.lua` | 5 copies (4 games + 1 system) | yes — `tests/test_inventory_system.py`, per-game suites | **confirmed** → `extract` (one Lua util into `engine/primitives/`, e.g. `util.lua`) + delete local `clamp` shadows |
| **Lead 4 — steering behaviors** | `ts/src/games/mutant_battle_ball/simulation/mbbSteering.ts` vs `ts/src/engine/shared/aiBehavior/` — `forceSeek` byte-identical; `forceFlee` adds intensity scaling absent in shared; `forceArrive`/`forceInterpose` missing from shared | 2 (shared consumer shoal + mbb local copy) | yes — `ts/tests/test_engine_aiBehavior.ts` | **confirmed** → `adapt` (extend shared with arrive + intensity-flee + interpose, then switch mbb) |
| **Lead 5 — seeded random implementations** | canonical `ts/src/engine/shared/seededRandom.ts` (+ `artGen` re-export); deliberate LCG in `shared/math.ts` (`makePrng`); allow-listed variants in `paperDoll/techniqueUtils.ts`, 2 standalone PoCs, 1 test helper | n/a — governed | yes — `ts/tests/test_seeded_random_single_copy.ts` enforces single copy + allowlist; `ts/tests/test_shared_mulberry32.ts` | **landed** — guard in place; `leave` |
| **Lead 6 — firestoreBackend** | `ts/src/engine/shared/firestoreBackend/` (firebaseAdmin, paths, transactionHelpers, verifyAuth) vs `ts/src/games/house_of_kings_collab/server/{lib,middleware}/` — drifted subsets, no shared imports | 2 copies; shared module has 0 live consumers (tests only), server copy is the live one | yes — `ts/tests/test_firestore_backend_*.ts` | **confirmed** → `adapt` — gated on deploy ownership (`server/bundle.js` build) and the collab project's release cadence; not a simple import swap |
| **New — voiceRecognition extracted but not adopted** | `ts/src/engine/shared/voiceRecognition/` (SpeechEngine/fuzzyMatch/levenshteinDistance, generalized FROM early_learning_buddy) vs `ts/src/games/early_learning_buddy/utils/speech.ts` — still the live copy | 2 copies; shared = 0 consumers | yes — `ts/tests/test_voice_recognition_*.ts` | **confirmed** → `use shared as is` (switch ELB to shared; the extraction already landed, adoption did not) |
| **New — bespoke modal overlays** | 24 `fixed inset-0` overlay shells vs shared `ui/components/Modal.tsx` (5 consumers): slimeworld (5), early_learning_buddy (4), coin_pusher_arcade (3), planetofgreed (3), grainworks (2), voiddrift_redux (2), gladiator_arena (1), succession (1) | 24 bespoke vs 5 shared | per-game suites | **confirmed** → `adapt` (extend Modal contract — size/backdrop variants, no-title mode — then switch per ADR-034 pace) |
| **New — canvas DPR resize + input listeners** | `slither_rogue/components/GameCanvas.tsx` (DPR + resize + mousemove + keys), `voiddrift_redux/components/OrbitalCanvas.tsx` (ResizeObserver + wheel), `grainworks/hooks/useCanvasInput.ts` (pan/zoom hook), `shoal/App.tsx` (DPR resize + pointer handlers) | 4 games | per-game canvas tests | **confirmed** → `extract` (`useCanvasFit`/`useResizeObserver` hook in `ts/src/ui/` + pure bounds math in `ts/src/engine/kit/`) |
| **New — artGen Path2D re-implementation** | `ts/src/games/shoal/art/pathCache.ts` re-implements `canvasTeardropFinPath`-style logic against `Path2D` for caching; artGen shapes return canvas calls, not Path2D | 2 | yes — shoal's `test_cached_path_matches_uncached` | **confirmed** → `adapt` (add Path2D-returning variants to artGen) |
| **`formatTime` helpers** | `slither_rogue/components/GameHUD.tsx`, `slimeworld/components/MissionsTab.tsx` | 2 | none direct | **confirmed** → `leave` (trivial, divergent formatting) |
| **resolver mirrors** | `engine/ui/resolver.lua`, `engine/ui/resolver.py`, `ts/src/engine/ui_resolver.ts` — same job in three languages | 3 (lua: none live; py: studio/tests; ts: horse_racing) | yes | `leave` — deliberate per-runtime mirror, not drift |

## 3. Three best extractions

Following `EXAMPLES-INVENTORY` §2's format: contract, target home (per ADR-025 layer), named real consumers. All three satisfy ADR-014's 2+-real-consumer rule.

### 1. Standalone Lua bootstrap (`toEngineLuaFiles` contract)

- **Contract & target home (ADR-025):** host-layer helper in `ts/src/engine/standaloneLoader.ts` (or generated by `ts/generate-standalone-entry.ts`): `buildStandaloneLuaModules({ gameId, globs: { gameLua, enginePrimitives, engineSystems, dataYaml, uiYaml, systemsYaml } }) -> GameFiles` — collapses the ~35-line identical glob-and-map preamble in each entry. The session construction half (`buildStandaloneSession`) is already shared; only the module-collection half is duplicated.
- **Named real consumers (12):** `ts/src/standalone/{brewfield,chimera_wilds,choke_point,dissonance,horse_racing,mutant_battle_ball,scrapcrawl,shoal,slime_coin,slimeworld,slither_rogue,wire_rust}/entry.tsx`.

### 2. Lua table util (`copy_table` + de-shadowed `clamp`)

- **Contract & target home (ADR-025):** rules layer — one new `engine/primitives/util.lua` (unconditional load, like action.lua) exporting `copy_table(t)` (deep copy) and re-affirming the global `clamp`/`dist2` already exported by `action.lua`/`movement.lua`; game-local copies and `local function clamp` shadows are deleted on adoption. Small contract, no host knowledge.
- **Named real consumers (5 copies):** `games/brewfield/logic.lua`, `games/choke_point/logic.lua`, `games/scrapcrawl/logic.lua`, `games/wire_rust/logic.lua`, plus `engine/systems/inventory.lua` itself; `clamp` shadows in `games/{brewfield,scrapcrawl,slimeworld}/`, `games/shoal/utils.lua`.

### 3. Canvas fit/input hook (`useCanvasFit` + bounds math)

- **Contract & target home (ADR-025):** React hook in `ts/src/ui/` (web runtime) — `useCanvasFit({ width, height, dpr? }) -> { ref, ctx, scale }` with ResizeObserver + DPR handling — over a renderer-free bounds/scale core in `ts/src/engine/kit/` (per the kit split). Pointer/pan/zoom stays per-game but through the same hook's handler slots.
- **Named real consumers (4):** `slither_rogue` (`components/GameCanvas.tsx`), `voiddrift_redux` (`components/OrbitalCanvas.tsx`), `grainworks` (`hooks/useCanvasInput.ts`), `shoal` (`App.tsx`).

*(Runner-up: shared `Modal` contract extension — 8 games with bespoke overlays; not listed above because the shared unit already exists and the work is adoption, not extraction.)*

## 4. Fold-in: examples/ findings and the other lane

`docs/reuse/EXAMPLES-INVENTORY-2026-12-03.md` §2's three best extractions are carried over **verbatim** below as the cross-surface top candidates (mojibake in the source file normalized: `→`, `—`, `↔`). Status cross-check against this inventory: candidate 2's live-side analogue already **landed** as `ts/src/engine/shared/persistence.ts` (16 game consumers, zero direct `localStorage` in `ts/src/games`); candidate 3's live-side analogue **landed** as `ts/src/engine/shared/sfx/` (11 consumers; 6 holdouts in §2 lead 2). Candidate 1 remains open — the only live `useArmedConfirm` is `ts/src/games/gladiator_arena/`'s own copy; the `examples/` copies stay untouched (dead prototypes, per the directive). **The ElderIchor surface is another lane's job — not scanned.**

### 1. Two-Step Armed Confirm (`armedConfirm` + `useArmedConfirm` + `RestartButton`)
- **Contract & target home (ADR-025):**
  - Pure core (~16 lines, zero deps) → `ts/src/engine/kit/armedConfirm.ts`: `ARM_WINDOW_MS = 3000`, `pressArmed(armed) -> { armed, confirmed }`, `armedLabel(armed, idle, confirm)`.
  - React hook (~35 lines) + thin button → `ts/src/ui/components/` (web runtime only, ADR-032): `useArmedConfirm(onConfirm, ms?) -> { armed, trigger }` and `<RestartButton />`.
  - Cleanest existing split to promote from: `examples/kingmaker-squads/` (pure util + hook + component).
- **Real consumers (5 distinct demos, 5 folders):**
  1. `examples/kingmaker-squads/src/utils/armedConfirm.ts`, `examples/kingmaker-squads/src/hooks/useArmedConfirm.ts`, `examples/kingmaker-squads/src/components/RestartButton.tsx`
  2. `examples/factory-idle-precision-armory-phase2/src/engine/useArmedConfirm.ts`
  3. `examples/7-days-to-fry/src/components/RestartButton.tsx`
  4. `examples/ledger/src/components/RestartButton.tsx`
  5. `examples/systemic-extract/src/game/restart-confirm.ts`, `examples/systemic-extract/src/components/raid/RaidRestartButton.tsx`

### 2. Versioned `StorageLike` Web Persistence Envelope (`createVersionedStore`)
- **Contract & target home (ADR-025):**
  - Renderer-free TS (~60 lines, zero deps) → `ts/src/engine/kit/storage.ts`: `StorageLike` (`getItem`/`setItem`/`removeItem`), `browserStorage()`, and `createVersionedStore<T>({ key, version, isValid, prepare?, hydrate? }) -> { serialize, restore, load, save, clear }`.
  - Never throws on missing/blocked/full storage or corrupt JSON, takes a plain object in Vitest, and gives the TS web host parity with `engine/framework/save.lua`.
- **Real consumers (3 distinct verbatim-pattern demos + 10 ad-hoc `localStorage` demos):**
  1. `examples/7-days-to-fry/src/saveGame.ts`
  2. `examples/planetforge/src/persistence.ts`
  3. `examples/factory-idle-precision-armory-phase2/src/engine/persistence.ts`
  - *(Next-wave adopters when touched under ADR-034: `bpo-sim`, `coin-pusher-arcade`, `corpworld`/`planetofgreed`, `dissonance-prototype`, `horse-racing-&-breeding`, `kingmaker-squads`, `mutant-battle-ball`, `slimegarden`/`slimeworld`, `slither-rogue_-evolution`, `voidrift-redux-station-sim`.)*
  - **Live-side status (this inventory):** the TS runtime already landed `ts/src/engine/shared/persistence.ts` (16 game consumers). Remaining value is the versioning/isValid envelope, not the envelope itself.

### 3. Zero-Dependency Web Audio Procedural Synth Core (`createWebAudioSynth`)
- **Contract & target home (ADR-025 / ADR-032 / ADR-037):**
  - Web-host audio adapter (~80 lines, zero deps; browser runtime only — rules emit sound events per `engine/framework/events.lua`) → `ts/src/engine/shared/audio/synth.ts`: lazy `AudioContext`/`webkitAudioContext` + `resume()`, `isMuted`/`setMuted`/`toggleMute`/`setVolume`, and 3 primitives: `playTone({ wave, fromHz, toHz?, duration, gain, delay? })`, `playSequence(steps)`, `playNoise({ duration, gain, filterType?, filterHz? })`. Each game keeps only its small declarative SFX map.
  - **ADR-037 reuse check:** Compare against MIT-licensed `zzfx` before writing; a ~80-line plain Web Audio wrapper is small enough to stay dependency-free while preserving exact existing SFX signatures across the 6 games.
- **Real consumers (6 distinct demos, 8 folders):**
  1. `examples/armory-storefront-spindle/src/engine/audio.ts` *(and lineage copies `examples/factory-idle-precision-armory-phase1/src/engine/audio.ts`, `examples/factory-idle-precision-armory-phase2/src/engine/audio.ts`)*
  2. `examples/bpo-sim/src/utils/audio.ts`
  3. `examples/coin-pusher-arcade/src/sound.ts`
  4. `examples/kingmaker-squads/src/utils/audio.ts`
  5. `examples/systemic-extract/src/game/audio.ts`
  6. `examples/voidrift-redux-station-sim/src/services/audio.ts`
- **Live-side status (this inventory):** `ts/src/engine/shared/sfx/` already landed and serves 11 games — same contract shape (`autoUnlock`/`play(event)` + per-game SFX map). The 6 holdouts in §2 lead 2 are the remaining work.

## 5. Not read

1. **`docs/ENGINE_KIT_PROVENANCE.md`** — exists on main (verified via `git show`); read on an earlier pass. Individual kit file bodies under `ts/src/engine/kit/` beyond `plots.ts` were not re-read — only `plots.ts` exists there today.
2. **`ts/tests/test_kit_private_terms.ts`** — exists; its patterns were never decoded into any file or report per the standing rule.
3. **`packages/kit3d/`** — does not exist on main yet (planned home per ADR-025); nothing to read.
4. **`studio/`, `studio_mcp/`** — tooling, out of scope per the directive; consulted only indirectly for framework consumption (the harness driver) via greps.
5. **`examples/`, `intake/`, `_check/`, `archive/`** — excluded per the directive (already inventoried or dead code).
6. **Binary/generated assets** — `hosts/miyoo/sprites/*.png`, `hosts/miyoo/package/` output, `Cargo.lock` files: not read (generated/binary).
7. **Per-game source files** under `games/` and `ts/src/games/` — read selectively where a duplication lead required it (the `toEngineLuaFiles` entries, the 6 sound modules, `speech.ts`, `mbbSteering.ts`, `pathCache.ts`, systems.yaml files); the rest were covered by grep, not full reads.
8. **`games/house_of_kings_collab/` game source** — the collab server copies were compared for lead 6; the rest of that game's client code was not read (it lives under `games/` for the collab server but its React surface is `ts/src/standalone/house_of_kings_collab/`).
9. **ElderIchor** — another lane's job per the directive; not scanned.
10. **Full pytest suite** — not run: collection requires `ts/node_modules` (test_game_metadata.py imports it) and `npm install` is forbidden by the directive. Scoped run instead: `uv run pytest tests/test_shared_lua_primitives.py` → 8 passed in 0.38s. `tests/test_engine_kit_provenance.py` does not exist on main; `pytest -k kit` collects 0 tests.

# What the studio demos offer Chimera Scrapyard

Read-only survey, 2026-11-30. Nothing was run, built, tested or moved. This proposes; it changes nothing.

Refs read:

| Short name | Ref |
|---|---|
| main | `origin/main` (`0e56f57c`) |
| SY | `origin/directive/rfdgamestudio-scrapyard-dialogue-selector-and-s-ec8622` (`fef48c7e`) |
| plans | `origin/docs/scrapyard-title` (`5a2f3cd5`) |
| rpgCore notes | `origin/docs/rpgcore-map` (`719c868e`) |
| other branches | named where used |

Paths are on main unless a ref is named. Roadmap ids are from `docs/roadmap/scrapyard.yaml` on plans. Sizes are file bytes. `hosts/` and `ts/tools/miyoo-art/` are not on main; they were read from SY.

## 1. Every demo

Closeness is to Scrapyard (parts-built bots, turn fights, story scenes, scrap). In the table, `.../name` means `ts/src/games/name`. "Low" rows were mostly judged from config descriptions and direction notes, not from code.

| Demo (duplicates joined) | Language | What it is | Close |
|---|---|---|---|
| Chimera Wilds: `games/chimera_wilds`, `ts/src/games/chimera_wilds`, `hosts/miyoo/screens/chimera_wilds.lua` (SY) | Lua, TS | One d20 roll against a random six-part enemy | High |
| ScrapCrawl: `games/scrapcrawl`, `ts/src/games/scrapcrawl`, `examples/scrapcrawl` | Lua, TS | Five rooms, scrap, disposable gear, d20 fights, weapon proficiency | High |
| Mutant Battle Ball: `games/mutant_battle_ball`, `ts/src/games/mutant_battle_ball`, `examples/mutant-battle-ball` | Lua, TS | Parts-built 2v2 ball sport with brands and a shop | High |
| Gladiator Arena: `ts/src/games/gladiator_arena` | TS | Manage part-built fighters through a five-tier ladder of automatic bouts | High |
| Wire & Rust: `games/wire_rust`, `ts/src/games/wire_rust` | Lua, TS | Scrap-card draw, d20 rooms, metal pair bonuses; thin | Medium |
| Dissonance Depths and its prototype: `games/dissonance`, `ts/src/games/dissonance`, `ts/src/games/dissonance_prototype`, `examples/dissonance-prototype` | Lua, TS | Deckbuilding roguelike with shown enemy intent and branching maps | Medium |
| Brewfield (retired): `games/brewfield`, `ts/src/games/brewfield`, `examples/brewfield` | Lua, TS | Element brewing battler with fixed enemy intent cycles | Medium (data shape only) |
| SlimeWorld family: `games/slimeworld`, `ts/src/games/slimeworld`, `.../slimegarden`, `.../slimebreeder`, `examples/slimeworld`, `examples/slimegarden`, `archive/slimebreeder`, `examples/SlimeBreeder` | Lua, TS | Slime breeding, dispatch and territory | Low |
| Succession: `ts/src/games/succession` | TS | Court persuasion and deduction with staged turns and epilogues | Low |
| Planet of Greed and CorpWorld: `ts/src/games/planetofgreed`, `.../corpworld`, `examples/planetofgreed`, `examples/corpworld` | TS | Territory strategy; CorpWorld is the ancestor | Low |
| Kingmaker Squads: `ts/src/games/kingmaker_squads`, `examples/kingmaker-squads` | TS | Squad tactics with an opening cast sequence | Low |
| Derby Sim: `games/horse_racing`, `ts/src/games/horse_racing`, `examples/horse-racing-&-breeding`, `examples/lua` (earlier extraction) | Lua, TS | Race, breed and bet on horses | Low |
| Shoal (a sequel is described in `docs/demos/shoal_evolve`): `games/shoal`, `ts/src/games/shoal`, `examples/shoal` | Lua, TS | Reef ecosystem | Low |
| Snake Roguelike: `games/slither_rogue`, `ts/src/games/slither_rogue`, `examples/slither-rogue_-evolution` | Lua, TS | Snake arena with evolution cards | Low |
| SlimeCoin: `games/slime_coin`, `ts/src/games/slime_coin` | Lua, TS | Coin pusher with chip cards | Low |
| Coin Pusher Arcade: `ts/src/games/coin_pusher_arcade`, `examples/coin-pusher-arcade` | TS | Second coin pusher | Low |
| Choke Point: `games/choke_point`, `ts/src/games/choke_point` | Lua, TS | Grid tower defence with next-move preview | Low |
| 7 Days to Fry: `ts/src/games/7_days_to_fry`, `examples/7-days-to-fry` | TS | Burger stand management | Low |
| AntSim Redux: `.../antsim_redux`, `examples/antsim-redux` | TS | Ant colony simulation | Low |
| BPO Sim: `.../bpo_sim`, `examples/bpo-sim`, `intake/bpo-sim` | TS | Call centre management | Low |
| Facility Escape: `.../facility_escape`, `examples/facility-escape` | TS | Turn-based stealth puzzle | Low |
| Factory Idle family: `.../factory_idle`, `examples/factory-idle-precision-armory-phase1`, `...-phase2`, `examples/armory-storefront-spindle` | TS | Conveyor factory and shop | Low |
| Ledger: `.../ledger`, `examples/ledger` | TS | Auction trading with debt | Low |
| PlanetForge: `.../planetforge`, `examples/planetforge` | TS | Ring-world god game | Low |
| Trinity Siege: `.../trinity_siege`, `examples/trinity-siege` | TS | Hex ring wave defence | Low |
| Systemic Extract: `.../systemic_extract`, `examples/systemic-extract` | TS | Top-down extraction sandbox | Low |
| VoidDrift family: `.../voiddrift` (embed), `.../voiddrift_redux`, `examples/voiddrift-redux-core-loop`, `examples/voidrift-redux-station-sim` | TS | Idle space mining and station sim | Low |
| GrainWorks: `.../grainworks`, `examples/grainworks` | TS | Falling-material factory sandbox | Low |
| House of Kings Collab: `.../house_of_kings_collab` | TS | Server-backed kingdom builder | Low |
| Early Learning Buddy: `.../early_learning_buddy` | TS | Voice practice app; parked in its direction note | Low |
| Tools: `.../character_viewer`, `.../technique_showcase`, `.../role_symbol_viewer` | TS | Art and shape viewers | Low |
| Notes only, no game code seen here: `docs/demos/turboshells`, `voidrift_web_renderer`, `anycreature` (only a small seam in `ts/src/engine/creatureArt`) | none | Records of outside projects or pipelines | Low |

Duplicate evidence: `examples/slimegarden` and `examples/slimeworld` share 24 identical files (of 29 and 28); `examples/corpworld` and `examples/planetofgreed` share 15 (of 23 and 33).

## 2. Candidates, ranked by value over cost

None of these needs a new shared module yet, except where a second user is named. TypeScript sources give concepts and data only.

### 1. Foe stance as a fixed pattern in data

- Take (data shape and concept): `intent_pattern` in `games/brewfield/data.yaml` (3,378; a list indexed `(turn-1) % N`, each with a description) and the cycling telegraphs in `games/dissonance/logic/combat.lua`, `get_behavior_type_intent` (about 50 lines from line 149).
- Need: `f-rules`, `f-tune`. Scrapyard's foe choice on SY (`logic.lua`, `foe_choice`) is weighted by expected damage; the new design wants a shown stance on a fixed pattern.
- How in: add a `stance_pattern` list per foe to Scrapyard data; Scrapyard's own rules read it. No code moves. Use the data form; Dissonance hardcodes its patterns in `if` branches.
- Effort: S.
- Origin: studio Lua. Brewfield's TS original is an AI Studio export (`examples/brewfield`, Apache-2.0 headers), so take the shape, not wording.

### 2. Battle effect recipes (unmerged branch work, not a demo)

- Take (data): `ts/src/engine/fx/data/moves.yaml` (9,137), `events.yaml` (6,710), `skills.yaml` (1,667) on `origin/directive/battle-effects`. Reference for evaluation: `fx/evaluate.ts` (17,267).
- Need: `i-motion`, `h-feedback`. Effect names already match starter moves (headbutt, rake, piston slam, kick, dash, brace, ram) and Scrapyard events (miss, part damage, core damage, part destroyed, core exposed, victory).
- Gaps: no `bump`; chest effects are named `chest_guard` and `chest_repair`, not move ids; the required list has no brand moves, which Zip and the Junk Queen use.
- How in: merge or copy the YAML; the handheld host draws a small subset (timing, shake, burst). The TS renderer is not translated.
- Effort: S for timings, M for a Rust renderer. The Lost Things plan cites effects and animation pull requests (not matched to these branches).
- Origin: studio branch commit `72e9f013`. Licence is the repository's.
- Related: `origin/directive/animation-skeleton-framework` (`ts/src/engine/anim`, clips `attack_melee`, `guard`, `hit`, `part_destroyed`, `faint`, `victory`). Joint rigs differ from the MVP's whole-part motion, so take timing ideas only.

### 3. Mutant Battle Ball opponent builds

- Take (data): `opponents` (three teams, six named builds) and `starter_mutants` in `games/mutant_battle_ball/data.yaml` (5,967 for the whole file). The 12 part ids and four stats match Scrapyard's scrap pool.
- Need: `r-map` foe roster, `act1-cast`.
- Caveats: builds put `arm_basic` and `leg_basic` in right-hand slots. SY rules reject that ("wrong slot" in `normalize_build`); `origin/integration/scrapyard-demo` allows arms and legs on either side, so wait for `g-merge`. No health values; Scrapyard supplies them.
- How in: copy chosen builds into Scrapyard data.
- Effort: S.
- Origin: studio YAML. The TS side began as an AI Studio export (`examples/mutant-battle-ball`).

### 4. Sound and song data (unmerged branches)

- Take (data and Python): on `origin/directive/rfdgamestudio-studio-music-sfx-yaml-directive`: `studio/music/sfx/chimera_scrapyard.yaml` (1,376), `shared.yaml` (2,763), `scrapcrawl.yaml` (1,209), `chimera_wilds.yaml` (800), `studio/music/songs/scrapyard_*.yaml` (about 3,400), `sfx.py` (12,951), `synth.py` (6,710).
- Need: `h-sound`, `h-music` (both paused; the MVP leaves sound out).
- Why before retiring anything: the ScrapCrawl and Chimera Wilds sounds become data here.
- Caution: `origin/feat/studio-music` carries an overlapping `synth.py` plus a later fix. Join them once.
- How in: merge the data; device playback is separate and does not exist.
- Effort: S for data, M to L for playback.
- Origin: the README states plain synthesised waves, no samples, no audio library.

### 5. The other three brands

- Take (code and data): code-drawn shapes for Prismworks, Mirefaith and Tidalcapital in `ts/tools/miyoo-art/{palettes,torsos,heads,arms,legs,shapes}.ts` (SY, about 29,000; `ts/tools/miyoo-brand-jobs.ts` renders six plain brand bodies). Concept: one stat leaning per brand from `ts/src/games/mutant_battle_ball/brandModifiers.ts` (7,631).
- Need: `act2-roads`, `act2-scrap`, `r-art`. Scrapyard data on SY already names a theme for all six.
- Caveats: those plain bodies are marked "not part of either game"; named parts still need drawing, stats and moves. Brand tags on the 12 basic parts disagree between Mutant Battle Ball data and the handheld art table in `hosts/miyoo/sprites/README.md` (6 of 12 differ). Decide which wins before importing tags.
- How in: art stays in TS build tooling (not translated); add parts to Scrapyard data.
- Effort: M.
- Origin: `hosts/miyoo/sprites/README.md` records code-only, no image model, nothing traced. Leanings: concept only.

### 6. Run checks for a play bot

- Take (concept): invariants (stall, non-finite values, never throw), seeded policies and report in `ts/src/engine/playtest/` (about 9,900); adapter example `ts/src/games/scrapcrawl/playtest.ts` (4,316); a two-policy run simulator, `ts/src/games/scrapcrawl/utils/simulateRun.ts` (2,425).
- Need: `k-part2` fight bot, `act1-pack`.
- How in: write the same checks against Scrapyard's rules (Python or Lua). SY and the integration branch already have `assess_zone` and balance tooling; extend those, do not add a second harness.
- Effort: S to M.
- Origin: studio TS.

### 7. Gladiator Arena ideas

- Take (concept): pose list including a contact frame (`components/StickFighter.tsx`, 20,325); repair costs between fights (`simulation/forgeEconomy.ts`, 6,287, `components/MedbayView.tsx`); personality weights for rival choices (`simulation/agentDecisionEngine.ts`, 8,326); named tiers with a one-line place description (`simulation/championLadder.ts`). All under `ts/src/games/gladiator_arena/`.
- Need: `i-motion`, `r-camp`, rival styles for `act1-cast`.
- How in: design notes; Lua written fresh.
- Effort: S.
- Origin: arrived as one large drop on 2026-08-15; a comment says it was written in AI Studio sessions. Comments name other games; do not carry names or terms across.

### 8. Scene beats

- Take (concept): reveal, skip, then advance (rpgCore notes: wrap the whole page first, then reveal); a skip control always on screen and one-line cast introductions (`examples/kingmaker-squads/src/screens/OpeningSequence.tsx`, `src/data/castIntroTemplates.ts`); intro only on a new game (`ts/src/games/planetofgreed/components/OpeningSequence.tsx`).
- Need: `m-effects`, `s-data`, `act1-gallery`.
- How in: behaviour only, inside `m-player`. Do not copy text; Kingmaker's lines are close to Scrapyard's forgotten-identity theme.
- Effort: S.
- Origin: Kingmaker and the Planet of Greed ancestors are AI Studio exports.
- Other rpgCore ideas that apply: flag gating for talk (`act1-story`), a home place and lighting that warm as characters return (`act1-yard`), expedition table (`r-events`), part history (`act1-lost`), weighted loot. rpgCore gives no paging code and nothing better for saves or seeded randomness.

### 9. Wear, mastery and metal pairs

- Take (concept and numbers): gear life, tier gate and win-only proficiency (`games/scrapcrawl/data.yaml` 2,184, `logic.lua` 7,425); three metal pair bonuses (`games/wire_rust/logic.lua`, `get_synergies`).
- Need: `act2-scrap` (maker habits, unique parts).
- How in: ScrapCrawl Lua may be shared, but it uses unseeded `math.random`; rewrite the rule inside Scrapyard when `act2-scrap` starts.
- Effort: S.
- Origin: Lua ported from `examples/scrapcrawl` (AI Studio export). Wire & Rust pairs are hardcoded in Lua.

### 10. Map checker

- Take (idea, some code): `generate_branching_map` and `evaluate_map_balance` in `games/dissonance/logic/run_state.lua` (about lines 300 to 535).
- Need: `r-map` ("a checker").
- Caveats: the design wants an authored map from data; this generates random lanes, calls `math.randomseed`, and the checker uses hardcoded Dissonance tiers and damage. Take the walk "best reachable cost along every path stays inside a band".
- How in: Scrapyard-owned checker; share when a second map game exists.
- Effort: M.
- Origin: Lua port of Dissonance's TS logic.

### 11. Small events

- Take (concept): trade-off events (`resolve_anomaly`, `resolve_treasure` in the same file) and requests generated from map state with a quiet and a costly answer (`games/slimeworld/favors.lua`, 5,287).
- Need: `r-events`, `act1-cast` rumours.
- How in: events as Scrapyard data ("ask or take"). The sources hardcode events; permanent sacrifice does not suit all ages.
- Effort: S.
- Origin: studio Lua.

### 12. Web player pattern

- Take (TS host code, usable as TS): load a four-file game and call Lua (`ts/src/engine/executor.ts`, `ts/src/hooks`, `ts/src/ui/components/TitleScreen.tsx`, `ts/src/engine/shared/persistence.ts`), as `ts/src/games/chimera_wilds/App.tsx` (10,354) does.
- Need: `web-player` (wish, after `g-merge`).
- How in: a Scrapyard web host; rules stay in Lua. Check that Scrapyard's joined `lua_files` and save format load under the browser runtime (not checked).
- Effort: M.
- Origin: studio code.

## 3. Demos that could spin into Scrapyard

| Demo | Would add | Lost if retired | Before retiring |
|---|---|---|---|
| Chimera Wilds | Little: Scrapyard already holds its 12 parts. A saved record, tuning knobs, a seeded win-rate check | The only one-press web page; a Paper Doll consumer; sounds unless candidate 4 merges | On SY it is the handheld host's default game (`hosts/miyoo/src/main.rs`, `package/App/RFDStudio/launch.sh`) and a fixture in host skin and golden tests; `tests/test_chimera_scrapyard.py` compares Scrapyard parts to it; `publishing/games.yaml`, `scripts/test_scope.py` and many TS tests name it |
| ScrapCrawl | Candidates 6 and 9, a room graph as data | The studio's one craft-and-wear loop; its playtest and tuning adoption; run end and carry-over | Merge sounds (candidate 4); update publishing, standalone build, arcade and shared UI tests that name it |
| Wire & Rust | Scrap theme and metal pairs | Almost nothing: scrap is never spent and there is no win (its own direction note says RETHINK; code agrees) | Natural next fold-in |
| Gladiator Arena | Candidate 7; scarring and part compatibility (`ts/src/engine/shared/anatomy`) | A finished manage-and-watch game with save and ladder | Keep; borrow ideas |
| Mutant Battle Ball | Candidates 3 and 5; later, `ball-rebuild` | The studio's sport sim and brand synergy | Keep until `ball-rebuild`. The Lua copy (`games/mutant_battle_ball/logic.lua`, 16,965) is shareable but holds global state and unseeded rolls |
| Brawl idea | Mentioned once, in the front menu design; no code found | Nothing | Nothing to do |

Proposed order: Wire & Rust, ScrapCrawl, Chimera Wilds, then Mutant Battle Ball only when its rebuild starts. Chimera Wilds is the most similar but has the most things depending on it.

## 4. What not to take

| Item | Why |
|---|---|
| TS code translated to Lua | Rule; also `ts/src/engine/shared/sportsSim` and anatomy are concepts only for Scrapyard |
| Code lifted from `examples/` | AI Studio exports (README link and Gemini capability in `metadata.json` in nearly all). Many files carry Apache-2.0 headers in an MIT repository, including some TS ports (`coin_pusher_arcade`, `horse_racing`); one header reads "Apache-2.5". Clear per file first |
| `ts/src/engine/paperDoll/chimera*` art (brand SVG file 51,474) | Described as imported from a "Chimera Paper Doll Studio" system (commit `7f403fbd`, 2026-08-15); no export folder or record found. The handheld host no longer uses it. Not cleared |
| Paper Doll and `artGen` patterns noted as ported from an outside reference repository | Not examined; not cleared |
| `ts/src/engine/creatureArt/fixtures/wolf.png` | Output of a fork of a third-party generator |
| `tools/svg-generator`, `tools/pixel-art-converter` | Image-model configurations; art here is shapes only |
| `examples/kingmaker-squads` art and city generator | `CREDITS.md` cites a CC-BY 3.0 tileset (attribution duty); generator origin unrecorded |
| `ts/src/games/house_of_kings_collab/server/bundle.js` | 12 MB built bundle with third-party code |
| `examples/SlimeBreeder` | A submodule pointer with no `.gitmodules`; contents unknown |
| rpgCore font, dialogue set and art references | Font without a licence file; dialogue theme unsuitable for all ages (rpgCore notes) |
| A place name in paper doll presets and Mutant Battle Ball notes; the sport's name and premise | Close to other works; check before reuse |
| Other games' and films' names in comments or keyword lists | Must not be carried over |
| `games/slimeworld/logic_original.lua` (88,375) | Not in `lua_files`; leftover |
| `engine/systems/combat.lua` `simulate_fight`; `engine/primitives/consequence.lua` | Stub that raises; empty placeholder |
| `resolve_check`, `weighted_choice` and demo rules using `math.random` | Not seeded from state; Scrapyard needs identical results |
| Dissonance `discovery.lua` | The integration branch's `record.lua` already does this |
| A second condition system, save layer or inventory | Already planned or present (Lost Things plan; `engine/framework/save.lua`) |

Broken or stale, found while reading (static, not run):

- Wire & Rust: `resolve_check(total, difficulty, 1)` adds a roll that is always 1, so a fight passes one point below the shown difficulty.
- ScrapCrawl web: Lua returns `scrap_gained`, the app reads `scrapGained`, and no key conversion was found, so the win log should print an undefined amount.
- Mutant Battle Ball: the Infirmary tab file is a stub.
- Chimera Wilds: `docs/demos/chimera_wilds/DIRECTION.md` reports a 0% win rate. Stale: current data gives 50.4% by direct count (36 builds, 20 rolls).

## 5. Needs nothing here covers

Not found on main, SY or in the branches read:

- Fight rules by height with routing, Bump and armour then core (`f-rules`, `f-screen`, `f-cards`). Gladiator's targeted hit roll is the nearest idea.
- A scene player with typed text on the handheld, and the controller dissolve at run time (`m-player`, `m-effects`, `m-reveal`). SY has mock-up scripts, `scenes.yaml` and speech paging.
- The reusable scene and fight kit (`f-kit`) and a second game for it (`two-game`).
- Sound or music playback on the handheld (`h-sound`, `h-music`).
- Settings, pause, three save slots and suspend (`h-slots`).
- An authored branching world map (`r-map`).
- Jump to a scene or fight (`k-jump`), playtest flag button, browser editor, new-story starter (`idea-*`).
- Drawn portraits and story props beyond the code-drawn set (`r-art`, `i-props`).
- Real-time fighting (`dream-fighter`).

## 6. Not checked

- Nothing was run, built or tested. Behaviour statements are from reading, apart from the win-rate count above.
- Low-closeness demos: mostly config descriptions, file sizes and direction notes. Their code and direction-note claims were not verified.
- Large files were read in part (Gladiator, Mutant Battle Ball TS, Dissonance run state, Scrapyard screen and rules).
- `origin/directive/shape-kit-library` (asset library, contact sheets; possibly useful for `k-part1`) was only listed. Its contents and origin were not reviewed.
- Other unmerged branches, including other Scrapyard build branches, were not compared.
- Licences of dependencies, secrets in history, image contents, and commit history beyond a few files.
- `archive/` was not read directly; rpgCore points rely on the existing research notes.
- Private repositories were ignored.
- Touch controls in the web demos, and whether any listed demo is currently published.

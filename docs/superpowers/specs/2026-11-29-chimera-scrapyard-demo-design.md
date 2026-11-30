# Chimera Scrapyard: playable demo on the Miyoo Mini Plus

Status: **Draft**. Nothing here is queued, approved or dispatched. Documents only.
Date: November 29, 2026.

## 1. Intent

A demo of Chimera Scrapyard that the owner can play on his own handheld and hand to someone else.

Owner, November 29, 2026:

- "I approve your game concepts so far."
- "yes, continue building the demo as you've designed, with the Extended Parts Library, Zone Types &
  Templates, Enemie Variants, Maps, etc. Draw from the work done on Dissonance Depths for reference."
- "We also need text boxes and a tutorial UI frame with arrows and pacing and locked button choices to
  guide the players."
- "I'm excited to play the full game on my miyoo as well as demo it."

Earlier decisions that still govern are in `Chimera_Scrapyard_Zones_And_Path_Directive.md` (owner
decisions, parts catalogue, build budget, art gate). They are referenced here, not repeated.

## 2. Goals

| # | Goal | How we know |
|---|---|---|
| G1 | One whole fight, salvage and refit, played with the D-pad and buttons on the device | scripted headless run, then a device capture |
| G2 | A new player finishes a first fight without outside help | tutorial script test, then a person tries it |
| G3 | Zones, each showing its risk for the current machine | rules tests, zone screen frames |
| G4 | A run of about 30 minutes on a splitting path | run simulation inside a turn budget, then a timed play |
| G5 | Content is data; rules and tutorial are portable Lua a browser can reuse | same files load on native Lua and fengari |

## 3. Non-goals (milestones 1 to 4)

- Browser screens for Scrapyard. The shared layer only makes them possible.
- The animation (PR 298) and effects (PR 299) engines on the device. The screen already carries a
  `clip` name per creature for later.
- The shape art kit and asset library formats. Demo sprites come from the Miyoo art code.
- Moving the game onto the framework runtime (PR 302). Only its save libraries are used (milestone 4).
- Sound, elements and residue combat, foes using skills, retiring any old game, new devices,
  imported art.

## 4. Constraints

- Public repository: no secrets, private names, device addresses or machine paths.
- ADR-025 layers: rules never import a host, a host holds no game rule. One change does not mix
  rules and a screen.
- Portable Lua in the subset shared by 5.3 and 5.4. The browser's fengari has 32-bit integers, so
  seeded arithmetic goes through `lcg_mix` in `engine/systems/combat.lua`. No `math.random` in
  anything that must replay the same on two hosts.
- Miyoo screen: 640x480, software drawn, 8x8 font at double size (about 39 characters a line), D-pad,
  A, B, X, SELECT, START, L, R. No timers drive the game; it moves on button presses.
- Art is code-drawn shapes only. No AI-generated images. Nothing is packaged before the controller's
  visual check records its checksum.
- No new runtime dependency. Merges need a suite with 0 failures.

## 5. What exists and what is missing

Checked November 29, 2026 after `git fetch`.

| Piece | Where | State |
|---|---|---|
| Battle rules: 12 parts, 13 moves, 4 skills, part and core health, salvage, equip | PR 303, head `9ed7599d` | Draft. Independent review: approve, conditional on a clean full suite |
| Stage 1 rules | PR 297 | Draft, superseded by 303 |
| Miyoo host, sprites for 12 parts in 3 poses, dev reload, Scrapyard battle screen | PR 301, head `a3a6ed4f` | Open. Moved from `d4893278` during this work: layout and speed changes in the host, screen script unchanged |
| Framework core, `studio.dev`, contract suite | PR 302, head `7e27f097` | Draft. Independent review: approve |
| Animation, effects engines | PR 298, PR 299 | Draft. Independent review: approve |
| Zones, path, parts catalogue, budget, art gate | branch docs/directive-chimera-scrapyard-zones | Directive only, nothing built |
| Battle moves, animation, effects, framework directives | branch docs/directive-anim-and-battle | Directives, not on main |
| Shape art kit | branch `directive/shape-kit-library` | No pull request; not used by this demo |
| Map, rest, discovery, enemy tiers | `games/dissonance/logic/` on main | Built, reference for section 9 |
| Tutorial step engine, locked choices, arrows | nowhere | **Missing** |
| Zones, enemy variants, maps, run, budget, brand parts, save | nowhere | **Missing** |

`ts/` has fire-once onboarding (`ts/src/ui/components/OnboardingGate.tsx`,
`ts/src/games/slimeworld/tutorial.ts`, tip triggers in `succession`, a React walkthrough in
`planetofgreed`). None locks choices, points at the screen or is shared Lua, so none is reused. The
"derive from real state, fire once" idea is kept for hints.

### 5.1 The Miyoo battle screen against the real rules

`hosts/miyoo/screens/chimera_scrapyard.lua` (head `d4893278`) was written against a stand-in. It was
run against the rules of `9ed7599d` with lupa. It does not work: the first view fails. Confirmed
failures are marked **run**; the rest are from reading both files.

| # | Real rules | Screen assumes | Effect |
|---|---|---|---|
| 1 | `begin_fight` returns `{state, events}`; refusal is the same state plus `invalid` | the state | first view fails: nil `parts` (**run**) |
| 2 | `salvage` returns `{state, events}` | the state; unchanged state means refused | a destroyed slot looks takable (**run**); the wrapper would replace the run |
| 3 | `equip` returns `{state, events}` | the state | the wrapper replaces the run |
| 4 | `status` returns `{core, core_max, exposed, parts, effects}`; each part also has `id`, `name` | `core_health` | view fails: nil number (**run**) |
| 5 | `part_damage {side, slot, amount, health, glancing}` | `damage` | reading a turn fails (**run**) |
| 6 | `core_damage {side, amount, core, source}`, source `pass_through`, `direct`, `recoil`, `skill_cost` | `damage` | same failure |
| 7 | self moves list one target row, `target = "self"`; the list is never empty | empty list for a self move | confirming a usable self move fails: nil index (**run**) |
| 8 | Overclock targets foe slots and the core | every skill aims at your own parts | shows "Overclock > your HEAD" (**run**) |
| 9 | utility moves (Target Lock, Shore Up) target self | only `guard` aims at yourself | wrong side named |
| 10 | Ram has `uses_max = -1`, `source_slot = "core"` | unlimited is 0 or absent | shows "-1/-1" (**run**) |
| 11 | skill rows have `source_slot = "core"`, `cost`, `power` | no source slot | skills labelled "Core" |
| 12 | `action_lost {side, id, reason}` when an action can no longer happen | no such event | silently skipped |
| 13 | `status_applied {side, status, slot?, amount?}`: lock, brace, evade, repair, restore, held, staggered | status only | raw words; amount and slot dropped |
| 14 | `fight_over {result, reason, turn, unlocked}` | `result` | turn limit and unlocks never shown |
| 15 | `fight_status(state).salvageable`, `turns_left`, `result_reason`, `bag` | not called | screen probes `salvage` instead |
| 16 | `status().effects`, target rows' `glance_chance` and `heal` | not read | player cannot see braced, locked, held, glance or heal |
| 17 | `set_skills`, skills `reboot` and `focus` unlock by wins | not called | unlocked skills cannot be chosen (milestone 3) |

Also true of the rules, and relevant later: `begin_fight` fully repairs the player, so damage does
not carry between fights yet; foes never use skills; tuned numbers in `data.yaml` differ from the
battle moves directive, and `data.yaml` is the reference.

### 5.2 Measured on the real rules (`9ed7599d`)

One laptop, lupa default runtime, a greedy attacker; other work may have been running.

| Measure | Value |
|---|---|
| Fight length over 300 seeds | median 22 turns; 10th percentile 9; 90th 40; 8 ended at the 60 turn limit |
| Messages to read per turn, one line per event | about 4.8 |
| 200 simulated fights | about 3.5 s |

Two consequences:

1. The zones directive asks for 200 fights per zone and all zones under 1 s. Three zones at today's
   speed is about 10 s on a laptop and slower on the handheld. Directive 5 must make simulation much
   cheaper or stop and report.
2. Assuming 15 s a turn (not measured), a median fight is about 5.5 minutes, so a 30 minute run holds
   four or five fights.

## 6. Milestones

| Milestone | Playable result | Directives | Exit |
|---|---|---|---|
| M1 One fight | fight, read events, salvage, refit, next fight | 1 | headless full loop; device capture |
| M2 Tutorial (**first demo version**) | scripted first fight, then free play with hints | 2, 3 | script test; frames checked; device capture |
| M3 Zones | build within a budget, pick a zone by risk, 30 parts | 4, 5, 6, 7 | rules and art gates; zone screens on device |
| M4 Path and run (**full demo**) | 30 minute run, splitting map, repairs, carry-over, save | 8, 9 | run budget test; a timed play |

After M4, toward the full game (not directed here): the other three brands (18 parts, 3 zones, 3
maps), animation and effects on the device, browser screens, sound.

"Device capture" and "verified on device" are the controller's step after merge, recorded under
`docs/state/miyoo-host/` as ADR-028 does. A builder proves things on the PC only and claims no
device.

## 7. Content plan

All counts are **proposals** except where marked approved.

| Content | Today (PR 303) | M2 | M3 | M4 | Full game |
|---|---|---|---|---|---|
| Parts | 12 | 12 | 30 (12 scrap + 3 full bodies) | 30 | 48 (approved: a full body for all 6 brands, scrap pool of at least 12) |
| Moves, besides Ram | 13 | 13 | at least 31 | at least 31 | at least 49 |
| Skills | 4 | 4 | 4 | 4 | to be decided |
| Themed sets (bonus at 2, 4, 6 parts, approved) | 0 | 0 | 3 | 3 | 6 |
| Difficulties (approved caps: 120, 100, 85) | 0 | 0 | 3 | 3 | 3 |
| Zone types | 0 | 0 | 3 | 3 plus boss | 4 |
| Zones | 0 | 0 | 3 (approved start) | 3 | 6 |
| Enemy variants | 0 | 0 | 4 | 4 plus 1 boss | 8 |
| Map node types (approved: fight, repair, cache; boss proposed) | 0 | 0 | 0 | 4 | 4 |
| Map templates | 0 | 0 | 0 | 2 | 3 |
| Maps (template plus fixed seed) | 0 | 0 | 0 | 3 | 6 |
| Tutorial steps and hints | 0 | 15 and 8 | same | plus map hints | same |

**Parts.** The 12 existing ids keep their names and stats and form the starter and scrap pool. Today
there is one right arm (`arm_pile`) and one right leg (`leg_sprint`), so brand bodies are what first
give the right side choices. Wave 1 brands: Icevault, Trueflame, Quicksilver. New ids are
`<brand>_<slot>`. Moves use only existing kinds and effects, so wave 1 adds no new battle rule.

**Zone types (templates).**

| Type | Foes drawn from | Salvage |
|---|---|---|
| `salvage_yard` | scrap pool, stats rolled in declared ranges; may mix in one brand | what the foe wears |
| `brand_territory` | one brand's parts mixed with scrap | that brand |
| `stronghold` | one brand, stronger variants | that brand |
| `boss` (M4) | a full brand body | that brand |

**Starting zones:** Rust Yard (`salvage_yard`, aimed at Low), Cold Storage (`brand_territory`,
Icevault, Moderate), Slag Row (`stronghold`, Trueflame, High). Rust Yard mixes in Quicksilver parts
until that brand has its own zone.

**Enemy variants** are data modifiers on a generated foe: `rusted` (less part health), `standard`,
`plated` (more endurance), `overclocked` (more power, smaller core), and the boss `foreman` (larger
core, full body). They use no skills.

**Maps.** A map is a template (layers, lanes, which node types a layer may hold) plus a fixed seed,
so one map's layout never changes under the player. Templates `short` (5 layers) and `long` (7
layers). Maps: First Shift (`short`), Night Shift (`long`), Foreman's Floor (`long`, harder). A
`long` path visits 7 nodes: 4 or 5 fights and 2 or 3 stops, which fits 30 minutes at the estimate
in 5.2.

**Art.** 18 new parts in the three poses the host uses (54 layers), drawn by code in
`ts/tools/miyoo-art/`. The plain brand bodies in `ts/tools/miyoo-brand-jobs.ts` are the starting
point. The tutorial box and arrow are host-drawn shapes and are checked in the golden frames.

### Ladder select (owner direction, November 29, 2026)

Owner: "What can we take from the mortal kombat ladder design with the multiple ladders of scaling
sizes?" and "the ladder idea was for the miyoo game we were designing".

The zone select screen becomes a ladder select: several ladders side by side, of different heights.
This governs where this document or a directive describes a plain zone list. Everything below the
first two sentences is a **proposal** until the owner confirms the sizes.

- A ladder is a zone. Its rungs are fights, climbed from the bottom to a final foe at the top.
- Height shows commitment: 4, 7 and 10 rungs for the three starting zones. At about 10 turns a
  fight and an assumed 15 seconds a turn, that is about 10, 18 and 25 minutes.
- Each ladder shows its risk for the current mech and what can be salvaged at the top.
- The earlier splitting path stays: in milestone 4, taller ladders fork, and the player picks which
  rung to climb next. Repair and cache stops are rungs.
- The screen is drawn with the game's own shapes: no names, art or fonts from other games.

Directives 5, 7 and 8 need this folded in before they are approved.

### Myth set themes, ladder sizes and the balance tool (approved November 29, 2026)

Owner: "we can use the Myth Themes as a Set Theme. I approve all recommendations." This confirms the
ladder sizes above (4, 7 and 10 rungs) and what follows.

**Myth themes.** Brand names stay. Each brand's set takes a myth theme, shown in part names and
shapes (not by naming gods on parts). Sample names are proposals.

| Brand | Theme | Sample parts | Final foe idea |
|---|---|---|---|
| Trueflame | Greek forge | Cyclops Visor, Anvil Arm | a Cyclops |
| Icevault | Norse frost giants | Rime Helm, Glacier Chest | a frost giant |
| Quicksilver | Mercury, the messenger | Herald Crest, Winged Heel | a swift courier |
| Prismworks | Egyptian Horus | Falcon Lens, Sun Disc Chest | a falcon guardian |
| Mirefaith | Greek Hydra | Hydra Hood, Serpent Arm | the Hydra |
| Tidalcapital | Mesopotamian Tiamat | Tide Crown, Coil Leg | a sea dragon |

Our own shapes only; nothing from film, comic or other game versions; no figures worshipped today.

**Balance check tool.** A developer tool in `studio/`, reading game data and changing nothing.

- Strength of a build = square root of (average damage per turn, hit chance included) x (effective
  toughness).
- Bonus layers: base (the six parts); link (parts sharing a material tag), at most +5 percent; set
  (2, 4, 6 matching parts), at most +15 percent; all bonuses together never above +20 percent.
- Score every legal build with the formula, then run seeded fights only for the outliers and a
  random sample, and report how far the formula is from the fights.
- Report: builds that are too strong, parts never chosen by the best builds, sets that lose to most
  mixes. Same input, same report.
- Target: a full matching set rivals the best mixed build and does not beat it.

**Systems to learn from** (ideas only, never their art, names or text): Medabots (take a part from
the beaten foe), Front Mission (parts with their own health), Armored Core (compare parts while
assembling), Teamfight Tactics (stacked trait thresholds), Into the Breach (show what the foe will
do), Slay the Spire (branching path).

## 8. Tutorial design

### 8.1 Layers

| Layer | File | Holds |
|---|---|---|
| Shared reducer | `engine/systems/tutorial.lua` (new) | step order, what is allowed, hints; knows nothing about Scrapyard or a screen |
| Script (data) | `games/chimera_scrapyard/tutorial.lua` (new) | seed, steps, hints, wording; edited without touching code |
| Screen | `hosts/miyoo/screens/chimera_scrapyard.lua` | reports signals, greys what is locked, says what to point at |
| Host | `hosts/miyoo/src/` | draws the box and arrow, resolves a named target to pixels |

The script is a Lua table because every host already loads Lua files listed in `systems.yaml` and
Lua cannot read YAML. A browser host loads the same two files through its existing loader.

### 8.2 Reducer interface (all pure)

| Function | Returns |
|---|---|
| `tutorial_check(script)` | list of problems, empty when valid |
| `tutorial_new(script)` | state |
| `tutorial_view(t)` | nil, or `{id, mode = "say"\|"choose"\|"hint", lines, point, allow}` |
| `tutorial_permits(t, signal)` | `true`, or `false` and a reason |
| `tutorial_signal(t, signal)` | new state, events |
| `tutorial_skip(t)` | new state with the script and hints off |

Signals: `{kind="press"}`, `{kind="choice", set="menu", id="fight"}` (sets `menu`, `move`, `skill`,
`target`), `{kind="event", type="core_exposed", side="foe"}`.

`point` is semantic, never pixels. `what` is `choice`, `side`, `core`, `pips`, `part` or `message`;
`side` is `player` or `foe`. Examples: `{what="choice", id="rake"}`,
`{what="part", side="foe", slot="chest"}`.

### 8.3 Locks and pacing

- A `choose` step allows exactly one choice. The cursor moves freely so the player learns it; other
  choices are greyed and A on them shows "Choose <name> for now." B and SELECT are locked during the
  script. START (quit menu) always works because the host owns it.
- A `say` step takes one A press. Nothing advances by time.
- The box is hidden while a turn's events are read one at a time, then the next step appears. A single
  press never both reads a message and answers a step.
- Enforced by `tutorial_check`: at most 3 lines of 36 characters, at most 3 `say` steps in a row,
  first `choose` step no later than step 4, unique ids.
- At start the player picks **Learn** or **Skip**. It is not remembered until saves exist (M4).
- Hints appear in free play, once each, take one press and never lock anything.

### 8.4 First script

Seed 94 on `9ed7599d` gives: turn 1 the foe hits your head and your Rake lands on its left arm;
turn 2 the foe misses and Piston Slam destroys its chest, exposing the core; turn 3 the foe misses and
Patch repairs your head. A greedy attacker then wins on turn 6. Of the first 1,500 seeds, six give
this opening and a win within 12 turns (94, 262, 648, 968, 1034, 1288). A test replays the script
against the real rules, so a change in numbers fails the test and the seed is picked again.

| # | Kind | Allows | Points at | Text |
|---|---|---|---|---|
| 1 | say | | your side | This is your machine. / The rival is on the right. |
| 2 | say | | foe core | Empty the rival's core to win. |
| 3 | say | | foe pips | Six parts, each with its own health. |
| 4 | choose | menu fight | Fight | Choose Fight, then press A. |
| 5 | choose | move rake | Rake | Moves come from your parts. / Pick Rake. |
| 6 | choose | target left_arm | foe left arm | Aim at the rival's left arm. / Left and right change the target. |
| 7 | say | | your head | Your head was hit. Part of each hit / also drains your core. |
| 8 | choose | menu fight | Fight | Fight again. |
| 9 | choose | move piston_slam | Piston Slam | Piston Slam hits hard, / but has only 3 uses. |
| 10 | choose | target chest | foe chest | The chest guards the core. / Aim there. |
| 11 | say | | foe core | Chest destroyed: the core is open. / You can hit it directly now. |
| 12 | choose | menu skill | Skill | Your head is badly damaged. / Open Skill. |
| 13 | choose | skill patch | Patch | Patch repairs a standing part. |
| 14 | choose | target head | your head | Repair your head. |
| 15 | say | | message | The fight is yours now. / Hints appear as new things happen. |

Hints (eight): the foe's core opens; one of your parts is destroyed; a move is out of uses; a limb
is held; SELECT shows both machines (turn 5); fight won, take a part; fit it or keep yours; fight
lost, try again.

### 8.5 The overlay on screen

A box across the width, over the creatures, at the top or bottom of the figure area, whichever does
not cover its target; an arrow (line and filled head) from the box to the target; a small "A: next"
on `say` and hint boxes. The box never covers the message line or the panel. Pixel positions come
from the constants in `hosts/miyoo/src/battle.rs` at build time, not from this document.

## 9. Drawing on Dissonance Depths

| Dissonance (main) | Use here | Why adapted, not moved |
|---|---|---|
| `run_state.lua`: `generate_branching_map` (3 lanes, links to the same or next lane, rest layer before the boss) | new `engine/systems/path_map.lua`, from a template | uses `math.random`, which differs between Lua 5.3, 5.4 and fengari; room types and tiers are hard-coded |
| `generate_balanced_map`, `evaluate_map_balance` (retry seeds until the damage is in a band) | pick each map's fixed seed with a turn and risk test | health tables are Dissonance's |
| `select_branch`, `advance_node`, `mark_node_resolved` | the same state machine in `run.lua` | tied to its run fields and log text |
| `rooms.lua`: `resolve_rest_or_attachment`, `generate_fixed_reward` | repair stop, cache with up to three choices | its own `lcg` wraps on 32-bit integers |
| `discovery.lua`: `record_discovery` | part unlocks in the saved profile | Dissonance category keys |
| `enemies.lua`: tiered pools, `generate_enemy` | zone pools and variants | name-based, uses `math.random` |
| `combat.lua`: element matrix, residue | later, not in this demo | |

## 10. Screens on the Miyoo

| Screen | Milestone | Directive | Today |
|---|---|---|---|
| Battle: menu, move and skill grid, targets, events | M1 | 1 | exists on stand-in |
| Inspect one machine | M1 | 1 | exists on stand-in |
| Salvage and refit with comparison; fight result and unlocks | M1 | 1 | partial |
| Learn or skip; tutorial box, arrow, greyed choices | M2 | 3 | missing |
| Title menu; builder with budget meter and skill pick | M3 | 7 | missing |
| Zone select with risk and reason | M3 | 7 | missing |
| Path map with risk per branch; repair stop; cache | M4 | 9 | missing |
| Run end (keep one part, unlocks); save notices | M4 | 9 | missing |

## 11. Decisions for the build

1. **One loader.** Hosts load the game by the four-file contract (as `studio.loader.load_game` does):
   primitives, `engine_systems`, then the game's `lua_files`, then the host's screen script. The
   demo does not use the framework runtime. In M4 the Miyoo host also loads
   `engine/framework/json.lua` and `save.lua` for the screen to pack a save; rules do not depend on
   them. This answers the open loading question from the framework review.
2. **Content stays authored in `data.yaml`.** The hand-copied tables in `logic.lua` are replaced by a
   generated, committed `content.lua` with a drift check.
3. **Old behaviour stays the default.** With no difficulty, zone or map, `new_run`, `generate_foe` and
   `begin_fight` give today's results, so pinned fights and the tutorial do not move.
4. **Damage and repair after M2.** Zone fights keep part damage and start with a full core. Repair
   always costs a salvaged part (owner rule): between fights in M3, only at repair stops in a run.
5. **Host save.** The screen gives the host text; the host writes it atomically to a save folder that
   packaging and copying never delete.
6. **Cross-runtime proof.** A skipped fengari test (no Node) counts as a failure in these directives.

## 12. Directives

| # | File (`docs/directives/`) | Layer | Depends on | Owns |
|---|---|---|---|---|
| 1 | `Scrapyard_Demo_1_Miyoo_Fight_Directive.md` | screen | PR 303, PR 301 | Miyoo screen script, its tests and goldens, package defaults |
| 2 | `Scrapyard_Demo_2_Tutorial_Layer_Directive.md` | rules | nothing | `engine/systems/tutorial.lua`, its test |
| 3 | `Scrapyard_Demo_3_Miyoo_Tutorial_Directive.md` | data, screen | 1, 2 | tutorial script, host overlay |
| 4 | `Scrapyard_Demo_4_Content_And_Parts_Directive.md` | data, rules | 3 | `data.yaml`, generator, `content.lua`, `logic.lua` |
| 5 | `Scrapyard_Demo_5_Zones_And_Variants_Directive.md` | data, rules | 4 | `zones.lua`, zone data |
| 6 | `Scrapyard_Demo_6_Parts_Art_Directive.md` | art | 4 | Miyoo art code and sprites |
| 7 | `Scrapyard_Demo_7_Miyoo_Zones_And_Builder_Directive.md` | screen | 3, 5, 6 | Miyoo screen and host |
| 8 | `Scrapyard_Demo_8_Path_And_Run_Directive.md` | data, rules | 5 | `path_map.lua`, `run.lua`, map data |
| 9 | `Scrapyard_Demo_9_Miyoo_Run_And_Save_Directive.md` | screen | 7, 8, PR 302 | Miyoo screen and host |

Pairs that may run together: 1 with 2; 5 with 6; 7 with 8. Never two builders in `hosts/miyoo` at
once. Directive 3 and 4 both edit data files in order, so they never run together.

Before dispatch the base branch must contain the directive and every file it says to read: merge this
branch and the branches docs/directive-chimera-scrapyard-zones and docs/directive-anim-and-battle
as their dependants come up. Directive 2 needs only this branch.

### Relation to earlier directives

- Stage 1 and Battle Moves: delivered by PR 303.
- Zones and Path: **not dispatched by itself**. Its stage 2 is carried by directive 5, its parts,
  budget and art rules by 4 and 6, its stage 3 by 8. Its screens are 7 and 9.
- Animation, Effects, Framework: unchanged; used as stated in sections 3 and 11.

Where this document differs from Zones and Path, this governs once approved:

1. Stage 3 says the map is authored, not generated; its later owner decision says it comes from a
   fixed seed through a branching generator. The later decision is followed (template plus seed,
   layout pinned by test).
2. Dissonance code is adapted into a new shared module; Dissonance itself is left unchanged instead
   of being moved onto it. Moving it later is a separate task.

## 13. Risks

| Risk | Handling |
|---|---|
| Risk assessment too slow (5.2) | directive 5 optimises first; stops with figures if the budget cannot be met |
| Fights too long for a 30 minute run | open question 1; run turn budget test in directive 8 |
| Host layout changing under the overlay (it changed on November 29: safe margin, four panel lines) | directive 3 reads the current constants; never two builders in `hosts/miyoo` |
| Device speed with 30 parts of sprites | directive 6 reports load size; the controller measures on device |
| Host builds need Docker | the controller confirms Docker and the build image before approving 1, 3, 6, 7, 9 |

## 14. Owner decisions and open questions

Decided November 29, 2026 (owner: "I approve all recommendations and picks"). Where a directive or
an earlier section still says otherwise, these govern:

1. **Fight length.** Tune toward about 10 turns, with more fights in a run (replaces the earlier
   proposal to keep about 22).
2. **Showing others.** A separate "Demo" entry that always starts fresh and never touches saved
   unlocks.
3. **Tutorial.** Skippable from the start and replayable from the title menu.
4. **Zones design.** The two departures above are accepted, and repairs arrive in milestone 3.

Still open: which old game to retire once the demo works. Nothing waits on this.

## 15. Story beats and one beat format (proposal, November 29, 2026)

Status: **Draft proposal**. Requested by the owner on November 29, 2026 (through the laptop overseer);
the recommendations below were applied as proposed decisions and each has a reverse recipe. Nothing
here is approved story text. The directive is
`docs/directives/Scrapyard_Demo_11_Story_Beats_Directive.md`; the full part library for all six
brands is `docs/directives/Scrapyard_Demo_12_Full_Part_Library_Directive.md`.

### 15.1 Shown title and premise

- Shown title: **Chimera Mech Scrap Crawl**. The internal id stays `chimera_scrapyard`. The existing
  game id `scrapcrawl` is a different game and is not touched; the shown title is data in the story
  file and is never used as an id.
- Art direction (owner): "Desert(ed) Trash Heap Battle Planet Vibes". A deserted desert planet buried
  in battle scrap: dunes, half-buried wrecks, rusted cranes, an empty horizon, sunset bands. No
  other people. Speakers: log, shard voice, memory, handler (15.8).
- Lore direction (owner, November 29, 2026), a proposal the owner may change: a central power source
  called **The One Core** once powered every machine and broke. Every mech's core is a splinter of it,
  which is why the battle rules end a fight by exposing and emptying a core. Each brand faction
  guards a larger shard at the top of its ladder. The One Core itself is the long goal, past this
  demo. All names, characters, factions and designs are original to this game; nothing is taken from
  any other work, and none is named in this repository.
- Brand myth themes (section 7) colour each faction's lines and its final foe: Trueflame Greek forge,
  Icevault Norse frost giants, Quicksilver Mercury, Prismworks Horus, Mirefaith Hydra, Tidalcapital
  Tiamat. Themes show in wording and shapes; no god is named on a part.
- No new battle rule. Story is data plus a small pure rule for choosing what to show. Premise, flashbacks, reveal and triggers: 15.8 to 15.15.

### 15.2 One beat format for three uses

Studio gets one beat format, used for story, tutorial captions and the demo attract reel. Only the
shape was adapted from a private video pipeline: an ordered list of beats, each with a line, a
duration and a clip range, plus sequence-level music settings and a sliding window of visible text
lines. Its code, paths, names and data were not copied and nothing from it is in this repository;
every function is rewritten in Lua. The video clip range is replaced by `show`.

File shape (YAML for authoring; a generator emits Lua, as for `data.yaml`):

| Key | Level | Meaning |
|---|---|---|
| `format` | file | `beats/1` |
| `kind` | file | `story`, `tutorial` or `reel` |
| `status` | file | `proposal` until the owner approves the text, then `approved` |
| `title` | file | shown title, story and reel only |
| `speakers` | file | id to shown name, for example `core: "CORE"` |
| `music` | file | optional sequence-level cue id and volume, passed through |
| `stack` | file | optional `max_visible_lines`, default 3 (text stacking: a sliding window of the last lines) |
| `beats` | file | ordered list |
| `id` | beat | unique |
| `when` | beat, **new** | trigger and filters, see 15.3; absent in `tutorial` and `reel`, which run in order |
| `requires` / `forbids` | beat, **new** | flag names that must be set, or must not be |
| `sets` | beat, **new** | flag names set once the beat has been shown |
| `once` | beat, **new** | default true |
| `speaker` | beat | key of `speakers` |
| `lines` | beat | at most 3 lines of 36 characters; the speaker takes the first line, so a spoken beat has at most 2 body lines |
| `advance` | beat | `press` (default), `{choice: {set, id}}` for a locked tutorial step, or `{duration: n}` seconds |
| `show` | beat | `{scene: id}`, or `{replay: {seed, from_turn, to_turn}}` replaying part of a seeded fight (replaces the clip) |
| `point` | beat | tutorial pointer, same meaning as in 8.2 |
| `sound` / `voice` | beat | optional cue ids, passed through untouched; no voice is built here (voice belongs to a separate shared repository later) |

`advance: duration` is honoured only by a host with a clock (a browser, a video export). The Miyoo
host has no timers (section 4), so there a duration beat waits for a press. The existing tutorial
script (8.2) stays as it is; a read-only adapter turns it into this format so one reader serves all
three, with no change to `engine/systems/tutorial.lua`.

### 15.3 Triggers, flags and rules

Triggers, a closed list: `run_start`, `ladder_chosen`, `rung_reached`, `before_final_foe`,
`set_completed`, `win`, `loss`. `when` is a table matched the way tutorial hints already match
(`{trigger = "rung_reached", ladder = "cold_storage", rung = 2}`: every named key must equal).
A set is completed when all six fitted parts share one brand (open question 3).

Flags are plain names in a table inside the story state: the idea of
`archive/rpgCore/src/shared/narrative/state_tracker.py` (set, check) reduced to what beats need. No
conversation graph and no keyword registry: beats are chosen by trigger, not by dialogue choices.

Pure rules (Lua 5.3/5.4 subset, no I/O, no clock, no `math.random`):

- `beats_check(file)` returns problems (unknown trigger, duplicate id, over-long line, unknown
  speaker, a flag required but never set anywhere)
- `story_new(file, seed)`; `story_next(story, trigger, ctx)` returns `{story, shown}`, the beats for
  that trigger in file order; `story_skip(story)`; `beats_stack(shown, n)` for the text window;
  `story_view(beat, speakers)` giving the same view shape the tutorial box already draws

### 15.4 How it must behave

- **Shown with the existing text box.** The tutorial box and arrow (8.5) draw a `say` view. A story
  beat becomes that view; there is no new box. While a tutorial step is active, story waits: tutorial
  first, then story, then hints.
- **Skippable.** One beat takes one press; the whole story can be skipped with one control. Skip
  leaves flags exactly as if every beat had been shown.
- **Never blocks the bot.** Story state is held apart from the run and no rule reads it. The demo bot
  and every simulation get identical results with a story attached or not. No beat is ever required
  to progress.
- **Replayable from the seed.** Which beats show is a pure function of the file, the seed and the
  ordered triggers. Replaying a run's triggers gives the same beats and flags.

### 15.5 PROPOSAL for the owner, not approved story text

Ladder ids `rust_yard`, `cold_storage` and `slag_row` follow the ladder proposal in section 7 (4, 7
and 10 rungs). Every line is at most 36 characters.

```yaml
format: beats/1
kind: story
status: proposal          # PROPOSAL for the owner, not approved story text
title: "Chimera Mech Scrap Crawl"
speakers: {log: "LOG", core: "CORE", frost: "FROST GIANT", forge: "CYCLOPS"}
beats:
  - id: wake
    when: {trigger: run_start}
    speaker: log
    lines: ["Dunes to the horizon. No crew.", "The One Core broke. All went dark."]
    sets: [woke]
  - id: rust_yard
    when: {trigger: ladder_chosen, ladder: rust_yard}
    requires: [woke]
    speaker: core
    lines: ["Rust Yard. A short climb.", "Loose scrap on every rung."]
  - id: cold_storage
    when: {trigger: ladder_chosen, ladder: cold_storage}
    speaker: core
    lines: ["Cold Storage. Frost under sand.", "A shard of me sleeps up top."]
  - id: slag_row
    when: {trigger: ladder_chosen, ladder: slag_row}
    speaker: core
    lines: ["Slag Row. The forges stayed lit.", "Ten rungs. Mind your parts."]
  - id: second_rung
    when: {trigger: rung_reached, rung: 2}
    forbids: [rung_note]
    speaker: core
    lines: ["Take what you win. Refit.", "Every part still holds a spark."]
    sets: [rung_note]
  - id: frost_giant
    when: {trigger: before_final_foe, ladder: cold_storage}
    speaker: frost
    lines: ["This shard is mine to keep.", "Climb no higher."]
  - id: cyclops
    when: {trigger: before_final_foe, ladder: slag_row}
    speaker: forge
    lines: ["One eye on the anvil, one on you.", "The shard stays here."]
  - id: set_ice
    when: {trigger: set_completed, brand: Icevault}
    speaker: core
    lines: ["Six parts, one frost. I run cold.", "Cold is patient."]
    sets: [set_icevault]
  - id: win_one
    when: {trigger: win}
    speaker: log
    lines: ["A shard joins the heap.", "The dunes cover the rest."]
  - id: loss_one
    when: {trigger: loss}
    speaker: core
    lines: ["Scrap again. Sand takes the rest.", "Rebuild. Climb again."]
```

### 15.6 Proposed decisions and reverse recipes

| # | Decision | Reverse |
|---|---|---|
| S1 | One beat format for story, tutorial captions and the attract reel | delete `engine/systems/beats.lua` and its adapter; tutorial and story go back to separate files |
| S2 | Seven fixed triggers; `when` matches like tutorial hints; flags set and required | delete `when`, `requires`, `forbids`, `sets` from the format; beats then run in file order |
| S3 | Shown with the existing tutorial box, speaker as first line | remove the screen hook (a later Miyoo directive); the rules stay unused |
| S4 | Skippable by one control; skip leaves flags as if shown | remove `story_skip` |
| S5 | Story state is separate and never read by rules or the bot | none needed; it is the absence of a dependency |
| S6 | Beat choice is a pure function of file, seed and triggers; no randomness | add an `lcg_mix` variant pick later |
| S7 | `duration` only on hosts with a clock | make every host wait for a press |
| S8 | Premise: The One Core, shards at ladder tops; story stays `status: proposal` until approved | replace the file; the format does not depend on it |
| S9 | Shown title `Chimera Mech Scrap Crawl`, id unchanged | change the `title` value only |

### 15.7 Open questions

1. Are The One Core premise, a shard guarded by each faction, and the `LOG` and `CORE` speakers (no
   people) approved?
2. Skip control: one device button (proposal: X) or a title menu entry only?
3. "Set completed": six fitted parts of one brand (proposal), or all six parts of a brand collected?
4. The rung triggers take their ladder id and rung number from the caller, so the story rules need
   only directive 4. Wiring them to the run waits for directives 5 and 8 with the ladder of section 7
   (4, 7, 10 rungs) folded in, and is a later screen directive.

### 15.8 Owner-approved premise and how it changes 15.1 (proposal text, November 29, 2026)

The owner approved the story recommendations on November 29, 2026 (through the laptop overseer) and
asked the studio to keep building toward a shared and adapted multiverse (`bible/universe/`). The
approved premise is adopted as written, then deepened here. The wording below is still a proposal until
the owner approves each numbered line.

The premise in short:

- You are a **human who crashed** on the scrap planet. There are no other people.
- Dying, you were found by an **old repair rig** that only knows how to fix machines. It rebuilt you
  from scrap and a **shard of The One Core**. There is no villain and nobody asked you.
- Your mind **rejects** the change. To cope it draws a person: a **handler with a remote**. In truth the
  remote is a dead controller from your ship.
- **One flashback per ladder.** Rust Yard shows the crash. Cold Storage shows the rig. Slag Row shows
  your face ceasing to be yours.
- **The reveal**, late on Slag Row: the remote breaks and the mech keeps moving. You were never steered.
- **The Rebellion** is your own choice: you fight so that nothing is converted without a choice.

What changes in 15.1 (the rest of 15.1 stands):

- "No people. Every speaker is a machine or a log" becomes: **no other people**. The speakers are `log`,
  `core` (the shard, speaking inside you), `memory` (flashbacks), `handler` (a picture your mind draws,
  not a person) and the faction foes. Nobody else is alive.
- The shown name for the player is never given. The player is "you" or "I". This keeps one locked
  question open on purpose: what you were before the crash is never listed.

What this story must NOT answer, to stay inside the shared canon (`bible/universe/shared-canon.md`):

- Who or what the rig's maker was, and why the rig was left running.
- What the shard really is, or whether it is the same thing in any other game.
- Whether you can be unmade, or whether the dead are somewhere.
- What lies beyond the empty horizon.

### 15.9 The beats, one flashback per ladder

Each flashback is three beats. Each is two body lines under the speaker. All three come from `memory`
and are told in the second person, so the player can step in. The flashback is a pause, not a scene:
the same text box, no new screen.

| Ladder | Flashback | Where it fires | Beat ids |
|---|---|---|---|
| Rust Yard (4 rungs) | **The crash** | first win on rung 2 | `crash_1`, `crash_2` |
| Cold Storage (7 rungs) | **The rig** | first win on rung 4 | `rig_1`, `rig_2`, `rig_3` |
| Slag Row (10 rungs) | **Your face** | first win on rung 5 | `face_1`, `face_2`, `face_3` |
| Slag Row | **The reveal** (not a flashback) | first win on rung 9, only after `face_3` | `reveal_1` to `reveal_4`, then `rebel_1` |

Also: one **clue** beat per ladder start (`handler_hello` on Rust Yard, `handler_cold` on Cold
Storage, `handler_static` on Slag Row). Each is spoken by the handler and each has a small wrong detail
that the reveal explains afterwards: the remote is cold, the remote hisses with static, the handler
never says what the mech is called.

Why rung 9 and not 10: rung 10 is the last foe (a larger shard is guarded there; 15.5 `cyclops`).
The reveal lands one fight early so that the last fight is fought **after** the player knows. The
story still never requires a win: no beat blocks play (15.4).

### 15.10 Triggers (data in the story file, no new battle rule)

Every trigger below uses the closed list of 15.3. No new trigger is added. The extra detail goes in
`when` keys that tutorial-style matching already supports (every named key must equal the value the
caller passes). The only thing the caller must add is `ladder`, `rung` and `top` (true on the last rung
of a ladder) to the context of the `win` and `loss` triggers.

| Beat | `when` | Also needs |
|---|---|---|
| `wake` | `{trigger: run_start}` | none |
| `handler_hello` | `{trigger: ladder_chosen, ladder: rust_yard}` | `requires: [woke]` |
| `handler_cold` | `{trigger: ladder_chosen, ladder: cold_storage}` | none |
| `handler_static` | `{trigger: ladder_chosen, ladder: slag_row}` | none |
| `crash_1`, `crash_2` | `{trigger: win, ladder: rust_yard, rung: 2}` | `sets: [crash_seen]` on `crash_2` |
| `rig_1` to `rig_3` | `{trigger: win, ladder: cold_storage, rung: 4}` | `sets: [rig_seen]` on `rig_3` |
| `face_1` to `face_3` | `{trigger: win, ladder: slag_row, rung: 5}` | `sets: [face_seen]` on `face_3` |
| `reveal_1` to `reveal_4`, `rebel_1` | `{trigger: win, ladder: slag_row, rung: 9}` | `requires: [face_seen]`, `sets: [revealed]` on `reveal_2` |
| top-rung beats (foes, wins) | `{trigger: win, ladder: <id>, top: true}` | `before_final_foe` stays as in 15.5 |

Notes:

- "First win" is just `once` (default true) on a beat whose `when` names the rung. No counter is needed.
- If the player skips the Slag Row flashback (the beat is spent but never shown) the flag is still set,
  so the reveal still fires (15.4: skip leaves flags as if shown).
- The reveal needs only `face_seen`, not the other two flashbacks, so ladders can be played in any
  order and no beat is locked behind another ladder.
- The player can lose on a rung and win it later. The beat fires on the first win only.

### 15.11 Line budgets for the 320x240 text box

- A line is at most **36 characters** (already tested). A box is at most **3 lines**: the speaker name,
  then **2 body lines**. This holds for every beat, flashback and reveal.
- One beat is one press. A flashback is **3 beats at most** (6 body lines). The reveal is **5 beats at
  most**.
- Beats per trigger moment: at most **5**. Beats shown in one whole run if every ladder is cleared:
  about 27 (17 new and 10 from the 15.5 sample). The player can skip all with one control (15.4).
- Short words, one idea per line, no line that only makes sense with the next one. A beat must read
  alone because the player can skip back.
- Speaker names are at most 11 characters: `LOG`, `CORE`, `MEMORY`, `HANDLER`, `YOU`.
- No sound or voice is required. A `sound` cue may be named but nothing is built (15.2).

### 15.12 What the story needs from the battle view

The laptop overseer is writing the battle-view design (branch `docs/scrapyard-battle-view`). This
section does not duplicate it. The story asks for only one thing:

**A handler foreground sprite with two variants, chosen by a story flag.**

- A small figure in the lower foreground of the battle view, next to or behind the player's mech. About
  one eighth of the screen, never covering the foe or the move list.
- **`handler_clue`** (shown until `revealed` is set): a human-shaped figure drawn in flat shapes, with a
  smooth blank face plate and no eyes, holding a boxy remote with a short aerial. The wrong details are
  the clues: the remote's light is off or flickers with a thin static line, the cord from the remote
  ends in the sand, and the long shadow falls the wrong way. It must not look like a skull or have a red
  eye. It should look tired and ordinary, not scary.
- **`handler_revealed`** (shown once `revealed` is set): the remote lies in two pieces on the sand, the
  figure is gone or is a faint, dim outline that fades, and the mech's own chest glow is a little
  brighter. The mech is still standing and still moving.
- The variant is chosen by the host from the story state. A beat may also name it with
  `show: {handler: "clue"}` or `show: {handler: "revealed"}`. This key is data only and is passed through
  untouched (15.2). Nothing in the battle rules reads it.
- The handler never appears in the battle rules, on a stat, or on a save.

### 15.13 Sample lines (original wording, for the owner to approve line by line)

Every line is at most 36 characters. A beat is: speaker, line A, line B. The line numbers are for
approval: say "L07 yes, L08 change" and only that line moves. The ids match 15.9 and 15.10.

| Beat | Speaker | Lines |
|---|---|---|
| `wake` | LOG | L01 "Sand to the horizon. No one." / L02 "You are alive. Move." |
| `handler_hello` | HANDLER | L03 "Easy now. I have the remote." / L04 "Walk the mech. I steer." |
| `handler_cold` | HANDLER | L31 "The remote is cold. Odd." / L32 "Never mind. Keep climbing." |
| `handler_static` | HANDLER | L33 "Static on the remote. Again." / L34 "It will clear. Keep going." |
| `crash_1` | MEMORY | L05 "Alarms. A hull split open." / L06 "Then the fall. Then the sand." |
| `crash_2` | MEMORY | L07 "You crawl out of the wreck alone." / L08 "The sky is rust. The wind is loud." |
| `rig_1` | MEMORY | L09 "A rig wakes in the wreck. It hums." / L10 "It only knows how to fix machines." |
| `rig_2` | MEMORY | L11 "It cannot tell you from a machine." / L12 "Scrap in. A spark of the Core in." |
| `rig_3` | MEMORY | L13 "Nobody asked you. Nobody could." / L14 "The rig did what it was made for." |
| `face_1` | MEMORY | L15 "You see a cracked plate. A face." / L16 "It is not yours. It is not yours." |
| `face_2` | MEMORY | L17 "Your hand rises. It is metal." / L18 "Your mind says: no. Not me." |
| `face_3` | MEMORY | L19 "So the mind draws a handler." / L20 "A person. A remote. Safe." |
| `reveal_1` | HANDLER | L21 "The remote cracks in my hand." / L22 "Hold on. I still walk." |
| `reveal_2` | LOG | L23 "The remote falls in two pieces." / L24 "The mech keeps moving." |
| `reveal_3` | CORE | L25 "It was a dead part of your ship." / L26 "It never steered you." |
| `reveal_4` | YOU | L27 "I was rebuilt. Nobody asked me." / L28 "That is the whole of it." |
| `rebel_1` | YOU | L29 "Nothing here is changed unasked." / L30 "I fight so that no one is." |

The 15.5 sample stays as the rule-testing sample: `wake`, the three ladder intros, `second_rung`, the
two foes, `set_ice`, `win_one` and `loss_one` keep their text unless the owner changes it. These new
beats are added to it. Only `wake` changes: its two lines become L01 and L02 above.

Shape of two of these beats in the story file (the rest follow the same shape):

```yaml
speakers: {log: "LOG", core: "CORE", memory: "MEMORY", handler: "HANDLER", you: "YOU"}
beats:
  - id: crash_1
    when: {trigger: win, ladder: rust_yard, rung: 2}
    speaker: memory
    lines: ["Alarms. A hull split open.", "Then the fall. Then the sand."]
  - id: reveal_2
    when: {trigger: win, ladder: slag_row, rung: 9}
    requires: [face_seen]
    speaker: log
    lines: ["The remote falls in two pieces.", "The mech keeps moving."]
    show: {handler: "revealed"}
    sets: [revealed]
```

### 15.14 Story decisions and reverse recipes (added)

| # | Decision | Reverse |
|---|---|---|
| S10 | Premise adopted: crashed human, repair rig, shard of The One Core, no villain | replace the story file; the format does not depend on it |
| S11 | One flashback per ladder: Rust Yard crash, Cold Storage rig, Slag Row your face | delete the beats named `crash_*`, `rig_*`, `face_*`; the rest is unaffected |
| S12 | Reveal fires on first win of Slag Row rung 9, only after `face_seen` | change `rung: 9` in the beat's `when`, or remove `requires` |
| S13 | Triggers reuse the closed list; the caller adds `ladder`, `rung`, `top` to `win` and `loss` context | none needed; the keys are data |
| S14 | A handler sprite with clue and revealed variants, chosen by flag | remove `show.handler`; the host then draws no handler |
| S15 | Player is never named or described beyond "you"; what you were stays open | none needed; it is the absence of a line |
| S16 | The story keeps four shared constants (shard, unknowing one, fragments, dark horizon) as echoes only | see `bible/universe/`; delete the folder and nothing else changes |

### 15.15 Open questions with my recommendation

The owner approved all recommendations on November 29, 2026. Each is written as the recommendation, and
how to reverse it.

1. **Flashback on the first win only, or on the first fight of the rung?** Recommendation: first win of
   the rung (a win is a pause; a fight start is not). Reverse: change `trigger: win` to
   `trigger: rung_reached` in the three flashback beats.
2. **Handler sprite: always visible, or only during the clue beats?** Recommendation: always visible in
   battle until `revealed`, so the player has time to wonder. Reverse: show it only when a beat names
   `show.handler`.
3. **Does the reveal wait for rung 9 or the last rung?** Recommendation: rung 9, so the last fight is
   fought knowing. Reverse: set `rung: 10` in the reveal beats.
4. **Is "The Rebellion" a faction with a name on screen?** Recommendation: no. The word appears once in
   `rebel_1`'s intent, not on a part or screen. Reverse: add a speaker `rebel` and a title line.
5. **Is the player allowed to be called anything?** Recommendation: never named. Reverse: add a single
   `name` key to the story file and use it in `rebel_1` only.
6. **Should a Cold Storage or Rust Yard player see the Slag Row reveal?** Recommendation: no. The reveal
   belongs to Slag Row only. Reverse: remove `ladder: slag_row` from the reveal's `when`.
7. **Echoes in other games.** Recommendation: none yet; see `bible/universe/crossover-rules.md`.
   Reverse: add an echo only as an owner-approved numbered line.

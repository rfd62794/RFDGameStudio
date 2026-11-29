# Scrapyard demo 12: the full 48 part library (Size M)

**Draft.** Not queued, approved or dispatched. Milestone: after M4, toward the full game. Data and
rules tests only; no art, no screen.

**Depends on:** `Scrapyard_Demo_4_Content_And_Parts_Directive.md` merged (wave 1: Icevault, Trueflame,
Quicksilver; generator, pools, themed sets, budget) and
`Scrapyard_Demo_5_Zones_And_Variants_Directive.md` merged (so every new brand can be a foe pool).
The balance tool (`studio/balance_check.py`, `studio/balance_formula.py`) must already be on the base.
**Base branch:** `main` after them. If `scripts/scrapyard_content.py`, `zones.lua` or
`studio/balance_check.py` is missing, STOP and write why.

**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`
(sections 7, "Myth set themes, ladder sizes and the balance tool", 11, 14 and 15),
`docs/directives/Scrapyard_Demo_4_Content_And_Parts_Directive.md`,
`docs/directives/Scrapyard_Demo_Balance_Tool_Directive.md`, `games/chimera_scrapyard/`,
`studio/balance_formula.py` (the `BONUS` table), `ts/src/engine/paperDoll/chimeraBrands.ts` (brand
identities; read only).

## 1. Why this exists

The owner approved a library of 48 parts (design section 7, "Full game" column: a full body for all
six brands, scrap pool of at least 12) and myth themes as set themes (section 7). Directive 4 builds
only wave 1, three brands (30 parts). The other three brands, Prismworks, Mirefaith and Tidalcapital,
need parts of their own, and the library as a whole needs one balance pass.

## 2. The numbers (from the design, with every mismatch)

| Item | Design says | Count |
|---|---|---|
| Brands | six: Trueflame, Icevault, Quicksilver, Prismworks, Mirefaith, Tidalcapital (section 7, `chimeraBrands.ts`) | 6 |
| Slots | `head`, `chest`, `left_arm`, `right_arm`, `left_leg`, `right_leg` | 6 |
| Brand parts | a full body per brand: 6 x 6 | 36 |
| Scrap pool | the 12 existing ids, "at least 12" | 12 |
| Library | "48 (approved: a full body for all 6 brands, scrap pool of at least 12)" | 48 |
| Wave 1 (directive 4) | 3 brands x 6, plus scrap | 18 + 12 = 30 |
| This directive | 3 brands x 6 | 18 |
| Moves | at least 49 (13 existing + 36 new, one per new part) | 49 |
| Skills | "to be decided" | not touched |
| Themed sets | 6 | 6 |

Slot counts after this directive: head 9, chest 9, left arm 8, right arm 7, left leg 8, right leg 7
(scrap has 3, 3, 2, 1, 2, 1).

Mismatches found while writing, to be settled by the owner or the controller, not by the builder:

1. The request that led to this directive guessed "8 brands"; the design, the zones directive and
   `chimeraBrands.ts` all say **six**. This directive uses six (48 parts).
2. "At least 12" scrap: the 48 holds only if scrap stays exactly 12. A larger scrap pool makes the
   library larger than 48; this directive keeps 12 and calls 48 the exact figure.
3. Directive 4 gives each part `pool` but not `brand`, `material` or `theme` fields by name. The
   balance tool reads `brand` (set), `material` (link tag) and `theme` (shown theme string), and a
   part without them gets no bonus. Directive 4 must write the same field names; this directive
   fails its tests if they are missing (see 3.1).
4. "30 parts" and "at least 4 in every slot" in directive 4's tests become 48 and at least 7 here;
   those tests are rewritten, not weakened (listed in the report).
5. The `brand_territory` and `stronghold` zone types (directive 5) are defined for three zones. Zones
   for the other three brands (design section 7: six zones in the full game) are not built here;
   this directive only guarantees the parts exist and each brand can be a foe pool.
6. The ladder decision (4, 7 and 10 rungs, design section 7) is not yet folded into directives 5, 7
   and 8; see section 8. It does not change any part count.

## 3. Scope

New files:

1. `tests/test_chimera_scrapyard_library.py` <!-- new: tests/test_chimera_scrapyard_library.py -->

Edited files: `games/chimera_scrapyard/data.yaml` (18 parts, 18 moves, three set bonus entries, theme
strings for all six brands), regenerated `games/chimera_scrapyard/content.lua`,
`tests/test_chimera_scrapyard_parts.py` (counts), `games/chimera_scrapyard/logic.lua` only if a
refusal or bonus lookup needs a brand the data adds (expected: none).

### 3.1 Fields every brand part carries

`id` (`<brand>_<slot>`, brand lower case, for example `prismworks_left_arm`), `name`, `slot`, stats
(`health`, `accuracy`, `endurance`, `power`, `speed`), `pool` (brand id), `brand`, `material` (link
tag, one of a short stated list), `theme` (the myth theme string), `description`, and cost from the
formula of directive 4 with overrides only where the balance run asks. Each part has one move, arms
may have two, with a move id unique across all parts, using only the existing kinds (`strike`,
`utility`, `guard`) and effect names (`lock`, `brace`, `evade`, `repair`, `core_pass`, `hold`,
`stagger`). No new battle rule, kind, effect or event.

### 3.2 Themes and proposed parts

Names, shapes and descriptions below are **PROPOSALS** for the owner. A theme shows in a name and a
silhouette, never by naming a god on a part; our own shapes only, nothing from any other work. The
first three brands are wave 1: directive 4 builds them and its data is authoritative; the names here
are offered to its builder, and this directive may only change a wave 1 `name` or `description`
(never an id or a stat) if the owner approves the names below.

Desert planet read: every set looks salvaged from the same buried heap: a rust base with the brand's
colour as a stripe, a lamp or a plate.

**Trueflame, Greek forge** (power, aggressive; hot, angular, thermal vents)

| Slot | Name | Shape | Move proposal |
|---|---|---|---|
| head | Cyclops Visor | one round lens in a vented helm | Glare Burn, strike |
| chest | Furnace Plate | slag-streaked chest with a bellows grille | Slag Shield, guard (brace, low) |
| left_arm | Anvil Arm | block fist on a hammer wrist | Hammer Fall, strike (stagger) |
| right_arm | Tongs Arm | long pincers, glowing tips | Tong Grip, strike (hold) |
| left_leg | Slag Stride | thick leg with exhaust ducts | Cinder Kick, strike |
| right_leg | Ember Piston | spring piston, hot ankle | Ember Dash, strike (priority 1) |

**Icevault, Norse frost giants** (endurance, mitigation; cool, armoured, thick)

| Slot | Name | Shape | Move proposal |
|---|---|---|---|
| head | Rime Helm | frost-crusted horned helm | Frost Brace, guard (brace) |
| chest | Glacier Chest | stacked ice-blue plates | Glacier Wall, guard (brace, high) |
| left_arm | Longhall Arm | broad slab arm | Slab Smash, strike |
| right_arm | Ice Axe Arm | axe-head forearm | Rime Cleave, strike (core_pass) |
| left_leg | Drift Leg | heavy leg, snow-packed joints | Stomp Down, strike (stagger) |
| right_leg | Frostbite Boot | spiked heavy boot | Rooted Stance, guard (brace) |

**Quicksilver, Mercury the messenger** (agility, evasion; sleek, light, fins)

| Slot | Name | Shape | Move proposal |
|---|---|---|---|
| head | Herald Crest | swept crest with a fin visor | Target Ping, utility (lock) |
| chest | Courier Frame | light cage chest, vented | Slip Step, guard (evade) |
| left_arm | Dispatch Arm | slim arm with a blade fin | Quick Jab, strike |
| right_arm | Relay Arm | long thin arm, spinning wrist | Relay Strike, strike (priority 1) |
| left_leg | Fleet Leg | digitigrade leg, fin calf | Skim Kick, strike |
| right_leg | Winged Heel | blade-fin heel, rocket spur | Wing Dash, strike (priority 1) |

**Prismworks, Horus** (precision, accuracy; faceted, clean, crystals): wave 2

| Slot | Name | Shape | Move proposal |
|---|---|---|---|
| head | Falcon Lens | hooded visor, one faceted eye | Sight Line, utility (lock) |
| chest | Sun Disc Chest | round disc plate, ring rays | Sun Guard, guard (evade) |
| left_arm | Talon Arm | clawed forearm, crystal tips | Talon Strike, strike (high accuracy) |
| right_arm | Wing Lance Arm | folded wing blade | Lance Thrust, strike (core_pass) |
| left_leg | Perch Leg | tall bird-leg, prism knee | Prism Kick, strike |
| right_leg | Sandglass Leg | tapered glass-panel leg | Measured Step, strike (priority 1) |

**Mirefaith, Greek Hydra** (adaptive, hybrid; murky, chitin, spores): wave 2

| Slot | Name | Shape | Move proposal |
|---|---|---|---|
| head | Hydra Hood | hood with three small lamps | Many Eyes, utility (lock) |
| chest | Mire Carapace | chitin chest with spore vents | Regrowth, utility (repair) |
| left_arm | Serpent Arm | coiled segmented arm | Constrict, strike (hold) |
| right_arm | Fang Arm | fanged claw, hose joint | Venom Snap, strike |
| left_leg | Bog Leg | wide, splayed, mud-caked | Mire Step, strike (stagger) |
| right_leg | Tangle Leg | many-jointed leg | Tangle Kick, strike (hold) |

**Tidalcapital, Mesopotamian Tiamat** (momentum, sustain; flowing, turbines): wave 2

| Slot | Name | Shape | Move proposal |
|---|---|---|---|
| head | Tide Crown | ring of small turbines | Swell, utility (repair) |
| chest | Salt Vault Chest | rounded tank chest, brine pipes | Undertow, guard (brace) |
| left_arm | Wave Arm | scalloped sweeping arm | Rolling Swing, strike |
| right_arm | Brine Hammer Arm | fluid-weighted hammer | Surge Blow, strike (stagger) |
| left_leg | Coil Leg | spiral-sprung leg | Coil Kick, strike |
| right_leg | Current Leg | finned turbine leg | Riptide Dash, strike (priority 1) |

### 3.3 Stat guidance from the brand identities

Brand `statAffinity` (power, mitigation, agility, precision, adaptability, momentum) maps onto the
five demo stats as a proposal. Each part starts from the slot baseline of the matching starter part
(head 30 health, chest 45 and endurance 40, arm 40 and power 30, leg 40 and speed 30) and leans:

| Brand | Primary lean | Secondary | Weak side | Identity read |
|---|---|---|---|---|
| Trueflame | power +40 percent | speed +10 | endurance -15 | hits hard, fragile; most `uses`-limited big strikes |
| Icevault | endurance +50 percent | health +10 | speed -20, power -10 | tough, slow; guard moves (brace) |
| Quicksilver | speed +45 percent | accuracy +20 | endurance -20 | fast, evasive; priority, evade |
| Prismworks | accuracy +50 percent | power +10 | speed -10 | precise; lock and core_pass |
| Mirefaith | all five stats +10 percent | repair, hold | no single peak | adaptive; repair and hold effects |
| Tidalcapital | power, speed, endurance +20 percent | more `uses` | accuracy -5 | sustain: more uses, repair, stagger |

`momentum` and `adaptability` are not demo stats; they appear as move shape (priority, `uses`,
repair, hold, stagger), not as a new number. Health stays within 10 percent of the slot baseline for
every brand so no brand wins by health. Numbers are a start: the balance run settles them, and
every change is listed in the report.

### 3.4 Budget and sets

- Costs come from the one formula of directive 4, with overrides in data only where the run needs
  them. Every full brand body costs more than 100 and at most 120 (so it fits Easy and forces mixing
  on Normal and Hard, as directive 4 states).
- Set bonuses at 2, 4 and 6 parts exist for all six brands as data with a plain-words description
  (directive 4's format). The link (`material`) bonus never exceeds 5 percent, the set bonus 15
  percent, both together 20 percent (design section 7).
- The "sets that lose" check must report a ratio for each of the six brands.

## 4. What NOT to do

No art, sprite or contact sheet (the second 18 parts need their own art directive after this one,
under the same visual-check gate). No zone, map, run, ladder or screen change. No change to the 12
scrap ids, names or stats, to the pinned fixtures, to Chimera Wilds, to the tutorial script or to
`engine/`. No new battle kind, effect or rule. No god's name on a part, and nothing taken from or
named after any other work.

## 5. Verification

Python on the PATH here may be only the Windows Store stub: tests start Lua through `sys.executable`,
and the repository's interpreter is `C:\GitHub\RFDGameStudio\.venv\Scripts\python.exe` (or `uv run`).
Do not run the whole suite.

```
uv run python scripts/scrapyard_content.py --check
uv run pytest -q tests/test_chimera_scrapyard_library.py tests/test_chimera_scrapyard_parts.py tests/test_chimera_scrapyard.py tests/test_scrapyard_balance.py
uv run python -m studio.balance_check --seed 1 --sample 200
cd ts && npx vitest run tests/test_chimera_scrapyard_determinism.ts
```

Without `uv`: replace `uv run python` by `C:\GitHub\RFDGameStudio\.venv\Scripts\python.exe` and
`uv run pytest` by `...python.exe -m pytest`.

Expected: tests all pass, 0 failed, nothing skipped. The balance report is read, not gated (the tool
reports), and the **acceptance** is on its output, pasted into the pull request:

- myth themes section lists all six brands with a full body of six parts and a theme string, none missing
- "sets that lose": all six brands PASS (a full set between 0.95 and 1.00 of the best mixed build)
- "builds too strong": none
- "parts never chosen": proposal, at most 8 of 48, each with a stated reason; the owner may change
  the limit
- turns per fight: mean near 10 (reported; a figure outside 8 to 12 is noted, not forced)
- the same command twice gives the same report

Acceptance tests, by name, in `tests/test_chimera_scrapyard_library.py`:
- `test_library_has_48_parts` (12 scrap + 36 brand)
- `test_scrap_pool_is_the_12_existing_ids_unchanged`
- `test_each_of_six_brands_has_one_part_per_slot`
- `test_slot_counts_are_9_9_8_7_8_7`
- `test_brand_part_ids_follow_brand_slot`
- `test_every_brand_part_has_brand_material_theme_pool`
- `test_move_ids_unique_and_only_existing_kinds_and_effects`
- `test_at_least_49_moves`
- `test_full_body_cost_over_100_and_at_most_120_for_all_six`
- `test_set_bonuses_exist_at_2_4_6_for_all_six_brands`
- `test_no_god_name_in_any_part_name_or_description` (a short deny list of deity names)
- `test_every_brand_can_appear_as_a_foe_pool` (uses directive 5's foe generation)
- `test_balance_report_is_deterministic` (calls `studio.balance_check` with `sys.executable`)
- `test_balance_report_lists_six_full_sets` (reads the report, no thresholds beyond the six rows)

Existing tests rewritten, not weakened: the "30 parts" and "at least 4 in every slot" tests in
`tests/test_chimera_scrapyard_parts.py` become 48 and at least 7; list each in the report.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Portable Lua for 5.3 and 5.4; no `math.random`. No new dependency; scratch only in `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test to get a pass. Merging waits for 0 failed.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] 48 parts, 6 brands x 6 slots plus 12 scrap, ids and fields as 3.1
- [ ] 18 new moves, existing kinds and effects only
- [ ] Six themed sets with bonuses as data
- [ ] Balance acceptance of section 5 met, or the figures reported with proposed number changes
- [ ] Pinned fights and tutorial replay unchanged; native and fengari tests pass

## 8. Note: what in directives 5, 7 and 8 still needs the ladder decision folded in

The design (section 7, "Ladder select" and "Myth set themes, ladder sizes and the balance tool")
makes a zone a ladder of 4, 7 and 10 rungs and says directives 5, 7 and 8 need this folded in before
approval. Not edited here; the sections to change:

- **Directive 5** (`Scrapyard_Demo_5_Zones_And_Variants_Directive.md`): section 1 (add the ladder
  quote); section 3 item 1 (zones become ladders with `rungs` 4, 7, 10 and a final foe); item 2
  (`generate_foe` takes a rung, strength rising rung to rung); item 3 (`list_zones`, `assess_zone`,
  `enter_zone` per ladder and rung; the final foe's salvage); section 5 (tests: rung counts,
  strength rising, agrees with the balance tool's ladder check); section 7 (completion criteria
  "Three zones" and "risk labels"); Report.
- **Directive 7** (`Scrapyard_Demo_7_Miyoo_Zones_And_Builder_Directive.md`): section 1; section 3
  item 3 (zone select becomes ladder select: ladders side by side by height, risk, top salvage);
  item 5 (after a won fight: next rung, not zone select); section 5 (scenarios: "all three zones"
  becomes all three ladders, a climb to the top); section 7.
- **Directive 8** (`Scrapyard_Demo_8_Path_And_Run_Directive.md`): section 1 (about 22 turns a fight is
  replaced by about 10, design section 14.1); section 3 item 2 (templates `short` 5 and `long` 7
  layers against ladders of 4, 7 and 10 rungs: state how a ladder forks into a map in M4); item 3
  (`list_branches` and `choose_node` per rung; repair and cache stops are rungs); section 5 (run
  turn budget and map pins); section 7.

The story directive (`Scrapyard_Demo_11_Story_Beats_Directive.md`) needs none of this: its rung and
ladder values arrive from the caller.

## Report

Pull request body: test tails, the 48 part table with brand, slot, cost and stats, the balance report
(both sections of 5), every stat or cost changed from the proposal and why, tests rewritten.

# Chimera Scrapyard, stages 2 and 3: zones with risk, then a splitting path

## Why this exists

Robert, 2026-11-28: "You need to be able to select an Area/Zone, with the Risk Level displayed,
based on your Current Chimera Mech. Eventually, we can make it a Roguelike with a set splitting
path, to try to survive."

**Depends on:** `Chimera_Scrapyard_Stage1_Directive.md` merged. Do not start before that.

## Stage 2: zone select with risk

Scope: `games/chimera_scrapyard/` rules, data and tests only.

1. `data.yaml` gains `zones`: id, name, short description, foe part pool, foe strength modifier,
   salvage pool. Start with three zones of clearly different strength.
2. `assess_zone(state, zone_id)` simulates a fixed number of seeded fights (200) between the
   player's **current** mech, including damaged and destroyed parts, and that zone's foes, using
   the greedy strategy from stage 1. It returns the win percentage, a label and the reason in
   plain words (the weakest slot).
3. Labels: Low (75% and up), Moderate (55 to 74), High (35 to 54), Deadly (below 35).
4. Same state in, same result out. The assessment never changes the run state or its random
   sequence.
5. `list_zones(state)` and `enter_zone(state, zone_id)`.

Done when tests show: risk rises as parts are damaged and falls after a better part is equipped;
the three zones order correctly for the starting mech; the assessment is repeatable and leaves the
state unchanged; assessing all zones takes under one second on a laptop (the Miyoo budget is
measured in the screen directive).

## Stage 3: roguelike on a set splitting path (design, build after stage 2)

- The map is **authored, not generated**: a fixed graph in `data.yaml` that splits and may rejoin,
  from a start node to a final one.
- Each node is a zone fight, a repair stop or a salvage cache. The player chooses a branch; there
  is no going back.
- Damage and destroyed parts carry between nodes. A lost fight ends the run.
- The path screen shows each next branch with its risk for the current mech.
- The run is saved after every node.

## Owner decisions (2026-11-28)

Robert: "I'm drawing from Dissonant Depths, any parts we can reuse would be wise. We can remove
the old game and use this as the Working Demo. 30 minute runs, and we work on the Parts Available
to Build from the Start, being based on the Opponents you defeat, or parts gotten on your
journey."

- A run targets **30 minutes**.
- **Unlocks persist between runs:** the parts you may choose when building your starting mech are
  those from opponents you have defeated or that you found on a journey. A small starter set is
  always available.
- **One saved part carries over:** at the end of a run the player keeps one salvaged part, which
  can be fitted at the start of the next run. Unlocks and this one saved part are the only
  carry-over.
- **Repairs cost a salvaged part** from the run inventory: a repair consumes one part and restores
  health to a chosen fitted part. No repair is free, and a fitted part cannot pay for itself.
- **Gathered components are reused:** every salvaged part can be fitted, spent on a repair, or
  kept as the saved part. Nothing gathered is a separate throwaway currency.
- **Reuse Dissonance Depths' Lua** (`games/dissonance/logic/`), moving what both games need into
  `engine/systems/` under ADR-014 with Dissonance's tests unchanged. Candidates, checked on
  origin/main: `run_state.lua` (generate_branching_map, evaluate_map_balance,
  generate_balanced_map, select_branch, advance_node, mark_node_resolved, lcg_advance),
  `rooms.lua` (rewards, rest or attachment), `discovery.lua` (record and summarise discoveries:
  the base for part unlocks), `enemies.lua` (tiered pools), `combat.lua` (element matrix and
  residue, for a later stage).
- The "set splitting path" is a map produced from a fixed seed by the balanced branching
  generator, so a given run layout never changes underneath the player.
- Retiring an old game is a separate step, taken only after this demo works and Robert has named
  the game. Source is preserved (repository retirement rule).

To settle in the stage 3 build and report: how much health one spent part restores (propose a value from the balance tests), and whether the saved part keeps its damage (default: it keeps it).

## Parts catalogue and the Miyoo demo (owner, 2026-11-28)

Robert: "I meant the Miyoo Demo on the Device, this becomes our Working Demo. I approve all
recommendations, as well as ensuring there's a good set of parts, including random parts, and
Partial Themed Sets, as well as Full Bodies, and look for Sprite Artwork safe to reuse based on
License Types already used."

- **The Miyoo app's demo becomes Chimera Scrapyard** once its screens work. Chimera Wilds stays in
  the repository and the web arcade; only what the device app launches changes.
- **Themes** come from the six brands already in `ts/src/engine/paperDoll/chimeraBrands.ts`:
  Trueflame, Icevault, Quicksilver, Prismworks, Mirefaith, Tidalcapital.
- **Full bodies:** one per brand, all six slots (36 parts).
- **Partial themed sets:** wearing 2 or 4 parts of one brand gives a stated bonus; all 6 gives the
  full-body bonus. Bonuses are data, and the balance test covers mixed and matched builds.
- **Random parts:** an unbranded scrap pool of at least 12, starting from the existing Chimera
  Wilds part ids, with stats rolled inside declared ranges from the run seed.
- **Zones favour themes,** so beating a zone's foes is how its parts are unlocked.
- **Art:** own generated paper-doll art first. Imported art only under licences already used here
  (MIT, Apache-2.0), or CC0 as an approved no-obligation addition, with each asset's source, author
  and licence recorded. Nothing with unclear terms.

## Build budget and art gate (owner, 2026-11-28)

Robert: "There needs to be a Chimera Mech Build Budget, per Difficulty, to prevent OP Builds. OUR
Generated Art needs to be Math/Shapes ONLY. NO AI Generated Art. And they ALL need a Visual Check
first."

- **Build budget:** every part has a point cost in data. Each difficulty has a total cap. A build
  over the cap cannot start or be equipped; set bonuses count toward the cost of the parts that
  grant them. Starting values (to be tuned by the balance tests): Easy 120, Normal 100, Hard 85,
  with part costs scaled so a full branded body fits Easy, and Normal and Hard force mixing.
- Costs are derived from stats by one stated formula, with data overrides, so a new part cannot
  be cheap and strong by accident. A test searches builds and fails if any affordable build beats
  the difficulty's win-rate ceiling.
- The budget limits fitted parts, including repairs and swaps during a run, and the saved part.
- **Studio art is math and shapes only**, drawn by deterministic code. No AI-generated images.
- **Visual check before use:** no sprite enters the game, a device package or a merge until the
  controller has checked it by eye on a labelled contact sheet (owner, 2026-11-28: "It's YOUR Visual Check on the parts"); approvals are recorded with file checksums and a
  changed file needs a new check. Imported art follows the licence rule above and the same check,
  and must not be AI generated.

## What NOT to do

No screen, host or TypeScript changes; no other game; no new dependency; no push to main, merge or
deploy. Public repository: no secrets, private names or machine paths.

## Verification

```
uv run pytest -q tests/test_chimera_scrapyard.py
uv run pytest -q -m "not e2e and not slow"
```

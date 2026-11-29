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

Open questions for Robert before stage 3: how long a run should be, whether anything carries over
between runs, and whether repairs cost salvaged parts.

## What NOT to do

No screen, host or TypeScript changes; no other game; no new dependency; no push to main, merge or
deploy. Public repository: no secrets, private names or machine paths.

## Verification

```
uv run pytest -q tests/test_chimera_scrapyard.py
uv run pytest -q -m "not e2e and not slow"
```

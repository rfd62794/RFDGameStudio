# Chimera Scrapyard, stage 1: one fight with salvage (rules only)

## Why this exists

Approved by Robert on 2026-11-28: a new demo for the Miyoo Mini Plus that reuses studio parts.
Loop: fight a creature, salvage one of its parts, rebuild yours. This stage delivers the rules and
their tests. Screens (Miyoo and web) come in later directives.

**Read first:** `AGENTS.md`, `docs/adr/ADR-025-shared-core-many-hosts.md`,
`docs/adr/ADR-014-shared-engine-modules-default.md`, `games/chimera_wilds/` (all files),
`engine/systems/combat.lua`, `engine/systems/inventory.lua`, `engine/primitives/resolution.lua`,
`studio/loader.py`, `studio/runtime.py`, `tests/test_chimera_wilds.py`.

Facts checked on 2026-11-28 (origin/main): in `engine/systems/combat.lua` only
`is_part_destroyed` and `calculate_bot_effectiveness` are implemented. `calculate_damage`,
`apply_damage`, `resolve_hit` and `simulate_fight` call `error("...not implemented...")`.

**Declared native target (ADR-025):** Miyoo Mini Plus, plus web. This directive names
`games/chimera_scrapyard/`.

## Scope

- New game `games/chimera_scrapyard/`: `data.yaml`, `ui.yaml`, `logic.lua`, `systems.yaml`,
  `VERSION`.
- `engine/systems/combat.lua`: implement `calculate_damage`, `apply_damage`, `resolve_hit` only.
- `tests/test_chimera_scrapyard.py` and tests for the three combat functions.

## The work

1. Parts: reuse the six slots and the part ids, names and stats of
   `games/chimera_wilds/data.yaml`, adding `health` per part. Keep the ids identical so the
   existing paper-doll art maps to them.
2. Combat functions: pure, deterministic for a given seed, no mutation of inputs, matching the
   documented contracts above each stub. `resolve_hit` uses the seed passed in.
3. Game rules in `logic.lua`, pure functions in Lua 5.3 and 5.4 common subset:
   - `new_run(seed)` returns the player's starting creature and an empty salvage bag.
   - `generate_foe(state)` returns an opponent.
   - `preview_attack(state, attacker_slot, target_slot)` returns hit chance and damage.
   - `take_turn(state, attacker_slot, target_slot)` resolves the player's attack and the foe's
     reply; a part at zero health is destroyed and cannot attack; returns the new state and an
     event list for the screen.
   - A fight ends when a side loses its chest or has no limb able to attack.
   - `salvage(state, slot)` after a win moves one undestroyed foe part into the bag
     (use `engine/systems/inventory.lua`); `equip(state, part_id)` swaps it in.
4. The caller supplies all randomness through seeds held in the state; the same state and inputs
   always give the same result.
5. Balance: over 1,000 seeded fights with a simple greedy strategy (attack the chest with the
   strongest limb) the player wins between 40% and 70%. Assert this in a test with fixed seeds.

## What NOT to do

- No screen, host, TypeScript or registry/catalogue changes. Do not edit `games/chimera_wilds`.
- Do not implement `simulate_fight` or change other engine systems.
- No new dependency. No change to unrelated tests. No push to main, no merge, no deploy.
- This repository is public: no secrets, private names or machine paths.

## Verification

```
uv run pytest -q tests/test_chimera_scrapyard.py
uv run pytest -q -m "not e2e and not slow"
```

Expected: the first passes with nothing skipped; the second has no new failures against the base.

## Rules for this run

Commit only on branch `directive/chimera-scrapyard-stage1`. If something described here is
missing or contradicts the repository, stop and describe it in the pull request rather than
working around it. If adding the game breaks a catalogue or inventory test, report it; do not
weaken the test.

## Completion criteria

- [ ] Four-file game plus VERSION loads through `studio.runtime.load_game`
- [ ] Three combat functions implemented with tests
- [ ] A full fight, salvage and equip pass in tests, deterministically
- [ ] Balance test passes
- [ ] No change outside Scope

## Report

Pull request body: what works, the test output tails, the balance figure, and open questions.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | - |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-11-30 00:13 · devin-overseer (delegated) · none → Draft — triage: pre-convention directive, work shipped long ago (games/chimera_scrapyard on main); parked at Draft for queue visibility - close-out as Done is a human call; under delegate.envelope
<!-- queue:end -->

# Chimera Scrapyard stage 1b: moves, skills, part health and core health

## Why this exists

Owner, 2026-11-28: "I also want to make battles feel more like Pokemon, where you select an attack
based on Parts equipped, or Skill, and the Part to hit, and we measure Per-Part & Core Health."

Builds on stage 1 (`games/chimera_scrapyard`, pull request 297) and replaces its
attacker-slot turn.

## The battle

1. Choose a **move** (from an equipped part) or a **skill**.
2. Choose a **target**: any intact part, or the core once exposed.
3. Both sides act. Higher move priority goes first, then leg speed; ties use the seed.

### Health

- **Part health**: each part has its own. At zero it is destroyed and its moves are lost.
- **Core health**: `60 + chest endurance`. The fight is won when the other core reaches zero.
- Damage to a part passes **20 percent** on to the core (**50 percent** for the chest). Damage
  beyond a part's remaining health passes on in full. Destroying a part costs the core **10**.
- A destroyed chest **exposes the core**, which can then be targeted at full damage.

### Moves (in `data.yaml`, one or two per part)

Fields: `id, name, kind (strike, shot, guard, utility), power, accuracy, uses, priority, effect`.

| Part | Moves |
|---|---|
| Cracked Skull | Headbutt |
| Tactical Visor | Target Lock (next hit gains accuracy) |
| Iron Dome | Brace (halve the next hit) |
| Scrap Arm | Rake |
| Pile Driver | Piston Slam (few uses, strong, extra core pass-through) |
| Grapple Claw | Pinch, Hold (target limb cannot act next turn) |
| Salvage Leg | Kick |
| Stomp Boot | Stomp (may stagger) |
| Sprint Coil | Dash (acts first) |
| each chest | one defensive or repair move that suits its description |

`Ram` is always available from the core: weak, unlimited, costs the user 3 core. A fight can
therefore never stall.

### Skills

Chosen before the fight, two slots, limited uses. Start with `Patch` (restore 15 to one damaged,
not destroyed, part) and `Overclock` (more power this turn, costs core). Others unlock by
defeating opponents.

All numbers are starting values: tune them in data until the balance test passes.

## Rules interface (the screen contract; hosts hold no rules)

- `new_run(seed)`, `generate_foe(state)`, `begin_fight(state)`
- `list_moves(state, side)` returns `{id, name, source_slot, kind, uses_left, uses_max, power,
  accuracy, usable, reason}`; `list_skills(state)` likewise
- `list_targets(state, move_id)` returns `{target, hit_chance, part_damage, core_damage, allowed,
  reason}` for every slot and `core`
- `take_turn(state, action_id, target)` returns `{state, events}`
- `status(state, side)` returns core health and maximum, exposed flag, and per part health,
  maximum, destroyed
- `salvage`, `equip` as in stage 1

### Events (also the animation contract)

`turn_start, move {side, id, source_slot, target, kind, clip}, miss, part_damage, core_damage,
part_destroyed, core_exposed, status_applied, skill, fight_over`. `clip` is one of
`attack_melee, attack_ranged, guard, skill`; screens map the other events to `hit`,
`part_destroyed`, `faint` and `victory`.

## Opponent choice

Weighted toward the highest expected core plus part damage, seeded. It uses only what a player
could see.

## Scope

`games/chimera_scrapyard/*`, `engine/systems/combat.lua` where needed, tests.

## What NOT to do

No screens, hosts or TypeScript. No change to `games/chimera_wilds`. Lua stays within the subset
shared by 5.3 and 5.4. No randomness outside the seed in state. No weakened tests. No push to
main, merge or deploy. Public repository: no secrets, private names or machine paths.

## Verification

```
uv run pytest -q tests/test_chimera_scrapyard.py
uv run pytest -q -m "not e2e and not slow"
```

Tests: deterministic replay; pass-through, overflow, destruction and exposure arithmetic; uses run
out; every refusal reason; no state mutation; 1,000 seeded fights end within the turn limit with a
simple strategy winning between 40 and 70 percent, and no single move chosen more than 70 percent
of the time by the best simple strategy.

## Report

Pull request body: test tails, win rate, move usage, numbers changed from this document and why.

## Fix first: findings from the stage 1 review (head 0b6e3ddc, pull request 297)

Blockers:

1. **The web plays different fights.** The browser runs fengari with 32-bit integers, so the
   random-number multiplications in `games/chimera_scrapyard/logic.lua` and
   `engine/systems/combat.lua` wrap. Split the multiplication as `games/shoal/state.lua` does, and
   pin expected values in tests run on both the native runtime and fengari.
2. **Unlimited healing mid-fight.** `equip` has no phase check, so swapping a bagged part restores
   health for free. Refuse `equip`, `salvage` and `begin_fight` outside their phases; a swapped out
   part keeps its damage.
3. `docs/children.json` is stale: regenerate with `uv run python -m studio.demos index`.

Also:

- Purity tests must be able to fail: check for mutation inside Lua, not on copied Python tables.
- The turn limit must not make a full-health side lose arbitrarily: decide by remaining core
  health share, report the reason, and expose the limit.
- The rules, not the screen, answer: legal moves, salvageable slots, phase, glance chance, turn
  limit and fight-over reason. `salvage` and `equip` return an event or a refusal reason, and a
  taken slot is recorded.
- `begin_fight` is part of the interface.
- One further full-suite test, `test_real_repo_problems_are_strings_and_flag_known_gaps`, failed on
  an older base. Merge current `origin/main` first; if it still fails, fix it when small or report.

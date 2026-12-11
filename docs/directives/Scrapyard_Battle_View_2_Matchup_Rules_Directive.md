# Scrapyard battle view 2: the numbers for the comparison card (Size S)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Superseded |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-battle-view-2-matchup-r-7b0e9e |
| Base branch | main |
| Base commit | 4862b24c0c7a6dc376a67b555d7f59bb42261578 |

**Status log**
- 2026-11-29 · claude-laptop · none → Draft — written after the owner's mockup review; not queued
- 2026-12-02 09:11 · robert-claude-laptop · Draft → Queued
- 2026-12-02 09:20 · claude-hometower-overseer (delegated) · Queued → Approved — under delegate.band-normal, delegate.rate-limit
- 2026-12-02 09:20 · dispatcher · Approved → In progress — dispatched devin on hometower in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-battle-view-2-matchup-r-7b0e9e; lane=default; model=swe-2-1-high; perm=accept-edits; persona=steady-builder; agent_id=01M8VJ1TFJMS2C80XEHMVYQ2YP
- 2026-12-02 09:22 · dispatcher · launched pid=3452; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-battle-view-2-matchup-r-7b0e9e; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-12-02 11:00 · agentflow-tick · In progress → Blocked — process gone while the directive still reads In progress; the worktree holds uncommitted files; resume cap reached (2/2); wip/rfdgamestudio-scrapyard-battle-view-2-matchup-r-7b0e9e@2f1cf44 pushed
- 2026-12-02 14:05 · claude-hometower-overseer (delegated) · Blocked → Superseded — superseded_by: commit:73b614d4 (verified: 73b614d4 on origin/main); under delegate.envelope
<!-- queue:end -->

**Base:** a builder branches from `main`, which holds `hosts/core`, `hosts/miyoo`, the screens, the sprite gate and the battle view design spec.

**Depends on:** nothing. Runs before demo directives 3 and 7. Never together with another directive
that edits `games/chimera_scrapyard/logic.lua`.
**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-scrapyard-battle-view-design.md`
(section 9), `games/chimera_scrapyard/logic.lua`, `zones.lua`, `systems.yaml`,
`tests/test_chimera_scrapyard.py`.

## 1. Why this exists

The owner wants a comparison card before each fight, with the rows CORE, BODY, TOP HIT, SPEED and AIM
coming from a rules function. The mockup summed part stats the rules never use:
part `power` plays no part in a fight, only a standing head's accuracy and the standing legs' speed
count, and a hit's power is the move's, changed by set bonus, variant and ladder rung. Speed, aim and
that boosted power are not exposed, and a screen may not work them out (ADR-025).

## 2. Scope

1. `games/chimera_scrapyard/logic.lua`
2. `games/chimera_scrapyard/systems.yaml` (add `fight_card` to the `fight` functions)
3. `tests/test_chimera_scrapyard_matchup.py` <!-- new: tests/test_chimera_scrapyard_matchup.py -->

## 3. The work

One global, `fight_card(state)`, pure: no change to the state, no randomness. With no foe it returns
`{ error = "no fight in progress" }`. Otherwise `{ player = row, foe = row }`:

| Field | Value |
|---|---|
| `core`, `core_max` | the creature's core now and at most |
| `body`, `body_max` | sum over six parts of health now (never below 0) and of max health |
| `speed` | the speed the rules use for turn order: standing legs |
| `aim` | standing head's accuracy plus the creature's `accuracy_bonus` (0 if none) |
| `hardest` | `{ id, name, power }`: the strongest attack move usable on the next turn, Ram only if none other; `power` after the set bonus and `power_bonus_pct`, by the same arithmetic as a real hit; ties go to the first in slot order |
| `variant` | the variant's shown name from content, or nil |

Move the boosted-power arithmetic now inside `attack_numbers` into one local function used by both, with
identical results. The existing choice of the strongest move for Overclock stays as it is.

## 4. What NOT to do

No new event, move, stat or balance change. No edit to `data.yaml`, `content.lua`, `zones.lua`,
`engine/`, `hosts/`, `ts/` or pinned fixtures. No `math.random`. Portable Lua for 5.3 and 5.4.

## 5. Verification

```
uv run pytest -q tests/test_chimera_scrapyard_matchup.py tests/test_chimera_scrapyard.py tests/test_chimera_scrapyard_parts.py tests/test_chimera_scrapyard_zones.py tests/test_miyoo_scrapyard_screen.py
cd ts && npx vitest run tests/test_chimera_scrapyard_determinism.ts
```

Expected: 0 failed, nothing skipped. The parts and zones files are slow (the author ran the screen,
main and parts files on the base: 126 passed in 281 s); allow time and do not narrow the run. The
TypeScript command needs `ts/node_modules`: if missing, STOP and report.

Tests required, on `lupa.lua54` and the default runtime:

- `test_starter_fight_card_values`: `begin_fight(new_run(219))` gives the player core_max 100,
  body_max 235, speed 85, aim 35, hardest `piston_slam` 55; the foe core_max 125, body_max 235,
  speed 90, aim 30, hardest `piston_slam` 55.
- `test_zone_foe_hardest_hit_is_boosted`: `enter_zone(new_run(219), "rust_yard")`: the foe's hardest
  is `piston_slam` with power 24, and its variant name is present.
- `test_hardest_power_matches_a_core_hit`: with the target core exposed and no guard, the
  `core_damage` of `list_targets` for that move equals the card's power.
- `test_destroyed_legs_and_head_lower_speed_and_aim`
- `test_fight_card_does_not_change_the_state`
- `test_fight_card_without_a_foe_is_an_error`

If a pinned number above is not what the unchanged rules produce, STOP and report both values; do not
edit the test to fit.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- No new dependency; scratch only in `.devin-scratch/`. Public repository: no secrets, private names,
  device addresses or machine paths.
- Do not weaken a test. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Starter values pinned <!-- test: tests/test_chimera_scrapyard_matchup.py::test_starter_fight_card_values -->
- [ ] Boosted zone value pinned <!-- test: tests/test_chimera_scrapyard_matchup.py::test_zone_foe_hardest_hit_is_boosted -->
- [ ] Agrees with the rules' own hit <!-- test: tests/test_chimera_scrapyard_matchup.py::test_hardest_power_matches_a_core_hit -->
- [ ] State unchanged <!-- test: tests/test_chimera_scrapyard_matchup.py::test_fight_card_does_not_change_the_state -->
- [ ] Existing Scrapyard and cross-runtime tests pass unchanged

## Report

Test tails, the card rows for seed 219 and for each zone's first rung, anything the rules made
ambiguous. Controller afterwards: independent review, merge.

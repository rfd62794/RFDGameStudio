# Scrapyard stage fight: rules and data for the new left/right fight (Size M)

**Status: approved to build by the owner (Robert, 2026-11-30: the short-story design and its fight).**
Builder: **Devin**. This file holds no story text.

**Base:** `base/scrapyard-stage-fight` (the picture-story head `e16ba345` plus this file).
**Read first:** `docs/design/Scrapyard_Short_Story_MVP_Design.md` section 6, `games/chimera_scrapyard/logic.lua`
(`prepare`, `deal`, `lcg_mix`, the core constants), `games/chimera_scrapyard/data.yaml` (`parts`, `moves`),
`docs/design/scrapyard_mvp/scenes.yaml` (actors and their parts).

## Why this exists

The approved fight (design section 6) is the largest part of the demo still unbuilt. Another builder is adding the
three story fights on today's fight screen on `feature/scrapyard-picture-story` (editing `logic.lua`, the save and
the story screen). This directive builds the new fight's rules **in new files only**, so both can run at once.
Wiring it into the story and drawing it are later directives.

## Scope

Exactly three new files, no other file changed:

1. `games/chimera_scrapyard/stage_fight.yaml` (data)
2. `games/chimera_scrapyard/stage_fight.lua` (pure rules, Lua 5.4)
3. `tests/test_chimera_scrapyard_stage_fight.py`

## The work

### Rules (from design section 6)

| Rule | Detail |
|---|---|
| One choice a turn | One card. No target list |
| Cards | Eight, in four columns: High (Headbutt, Piston Slam), Mid (Rake, Bump), Low (Kick, Dash), Defend (Block, Shore Up). A missing or broken part leaves its card blank, in its place |
| Routing | HIGH strikes the head, then arms; MID the chest; LOW the legs. A height with nothing left routes to MID |
| Stance | Before the player chooses, the foe shows the height it guards. A guarded blow lands on an arm, for less |
| Block | Halves the foe's next blow |
| Core | Opens when the chest breaks; MID blows then strike it. An empty core ends the fight |
| Bump | A plain MID blow that is always available, so no fight can get stuck |
| Pace | About 5 or 6 turns a fight. Foe stances follow a fixed pattern per foe |

### Cards and parts

The player starts with `head_basic`, `chest_basic`, `arm_basic` (left arm), `leg_basic`, `leg_sprint` and **no right
arm**. Against the second and third foe the player also has `arm_pile` as the right arm. Card needs: headbutt =
`head_basic`; rake = `arm_basic`; piston_slam = `arm_pile`; kick = `leg_basic`; dash = `leg_sprint`; shore_up =
`chest_basic`; bump and block need no part. Take power, uses, priority and effects for existing moves from
`data.yaml` `moves` as the starting numbers (shore_up repairs 12 chest, 2 uses; brace is 50 percent).

Foes (part lists in `scenes.yaml` `actors`): `clank`, `zip`, `queen`. Each foe's attacks come from its own parts.

### Data

All numbers and orders live in `stage_fight.yaml`: the cards (id, column, height, needed part, power, uses), the
order limbs are struck in, the guarded-blow percentage (start at 50), block percentage (50), core size, and for each
foe a repeating pattern of `{guard: high|mid|low, card: <attack id>}`. A foe whose pattern card needs a broken part
uses Bump instead. A guarded blow with no arm left lands on the routed slot at the same reduced amount.

### Module shape

Pure functions, no globals beyond the module's own, no `math.random`, no content, names or numbers in Lua. The
caller passes the parsed data in. Suggested calls (state in, state out; a refusal returns the same state and one
`invalid` event, as `logic.lua` does):

- `new_fight(data, part_defs, player_part_ids, foe_id, seed)` returns `{state, events}`
- `cards(state)` returns the eight rows in display order, each with `usable` and a reason when blank
- `foe_stance(state)` returns the height guarded this turn
- `take_card(state, card_id)` returns `{state, events}`

The state must be a plain table that can be saved and restored mid-fight and continue identically. It exposes chest
health and core separately (the two bars) and each of the six parts' broken state. Events name what happened in order
(blow, guarded, blocked, part broken, core opened, core damage, repair, fight over) so a screen can animate them.
There are **no hit or miss rolls** in this version; `seed` is kept in the state for later use.

## What NOT to do

- Do not edit `logic.lua`, `data.yaml`, `content.lua`, `systems.yaml`, `save/`, any screen, `hosts/`, `engine/`,
  `scripts/`, `ts/`, `pyproject.toml`, the lock file or any existing test.
- Do not add story text, names or lines. Do not add a dependency.
- Do not wire the module into the game.

## Verification

`uv run pytest -q tests/test_chimera_scrapyard_stage_fight.py` exits 0 with 0 failed and nothing skipped. Load the
module in the test with `from lupa.lua54 import LuaRuntime` (confirmed importable here) and parse the YAML with
`yaml.safe_load`; read part definitions from `data.yaml`. Mark the file `pytest.mark.chimera_scrapyard`.

The tests cover: every routing rule, including the empty-height fallback; guard reduces and redirects; Block halves
one blow only; the core opens only after the chest breaks and then takes MID blows; Bump is always usable; blank
cards for missing and broken parts, including the missing right arm; a foe falls back to Bump; refusals; save and
restore mid-fight gives the same result; the same choices give the same events; and for each foe, a plain strategy
(strike an unguarded height with the strongest usable card) wins in 4 to 8 turns.

`git status --short` shows only the three new files (plus this directive's status row).

## Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch. Read nothing
  outside the worktree. Do not search for files that are missing; stop and write why in the Status row.
- Commit only on the directive branch. No merge, no deploy, no history rewrite. Create no scratch files.
- If two rules above conflict, or a foe cannot be won within the turn range by tuning data, stop and report.

## Completion criteria

The three files exist, the new test file passes, no existing file changed, work committed on the directive branch,
Status row set to Review.

## Report

Head sha, the test summary line, turns taken per foe by the plain strategy, every number you chose that the design
does not give, and anything the later wiring step must know.

## Fix run (review of 234edbc8: changes needed)

The three files already exist on the directive branch. Fix only these two, tests first (see each new test fail):

1. **A card whose part broke earlier in the same turn still resolves.** Seen: the player's blow broke the foe's right
   arm and the foe then used `piston_slam` (right arm) in that same turn. Check again when each card is about to
   resolve. The foe then uses Bump. The player's card is lost: add an `action_lost` event (side, card, reason), spend
   no use, and change nothing else. Cover both sides, including Shore Up when the chest broke first.
2. **Block resolves after faster blows.** Block has `priority: 0`, so against a priority-1 card (`winged_heel`) the
   blow lands in full and Block waits for the next turn. Today's brace has priority 2: give `block` priority 2 in
   `stage_fight.yaml` and test it against a priority-1 foe card.

Keep the 4 to 8 turn range for each foe and report the new turn counts. No other change. "Three new files" still
holds as the limit of what may differ from the base.

## Sandbox needs

- Exec(uv run pytest)
- Exec(git status)
- Exec(git diff)
- Exec(git log)
- Exec(git add)
- Exec(git commit)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Review |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-stage-fight-rules-directive |
| Base branch | base/scrapyard-stage-fight |
| Base commit | a96aff0b88b5e6c8d94925ac135e07525003c90e |
| Head commit | ceb1ce98ec23293f30714546c07dd77918f95259 |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-12-01 08:05 · robert-claude-laptop · none → Queued
- 2026-12-01 08:06 · robert-claude-laptop · Queued → Approved — lint override: Cited paths checked: the design doc and scenes.yaml exist on base/scrapyard-stage-fight (from e16ba345), not on main; stage_fight.yaml and its test are new files this run creates.
- 2026-12-01 08:06 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-stage-fight-rules-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8RVDH3NH82YH8P5BV3BDT26
- 2026-12-01 08:13 · dispatcher · launched pid=27388; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-stage-fight-rules-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (6 declared need(s), repo-scoped only))
- 2026-12-01 09:03 · devin · In progress → Review — Head sha 234edbc8 (branch pushed). Test summary: 26 passed in 0.31s (uv run pytest -q tests/test_chimera_scrapyard_stage_fight.py, 0 failed, 0 skipped); pre-push hooks ran the affected suites green (Python + vitest, ~2390s). Plain strategy wins: clank 5, zip 7, queen 6 turns (target 4-8). Numbers I chose that the design does not give: bump power 10, uses -1; block 50% on the card effect, uses -1 (unlimited); cores player 50, clank 40, zip 45, queen 30; foe attack heights by part (right arm=high, left arm=mid, legs=low); per-foe 3-4 step guard patterns in stage_fight.yaml; foe cards keep data.yaml uses and fall back to bump when the part is broken OR uses are spent; priority orders the turn (higher first, ties go to the player); no overflow damage - a blow damages only what it lands on, so the chest-breaking hit does not spill into the core. For the wiring step: state.data carries the parsed stage_fight.yaml inside the (plain) state; the two bars are state.<side>.core/core_max plus parts.chest.health, part broken flags on parts.<slot>.broken; a missing slot has no entry (e.g. no right_arm on fight 1); foe_stance(state) returns the guard for the upcoming take_card; events are turn_start, card, blow, guarded, blocked, part_broken, core_opened, core_damage, repair, fight_over, invalid. The module is not wired into the game; nothing outside the three new files was touched. [origin] spent: devin 50 min est. n/a
- 2026-12-01 09:25 · robert-claude-laptop · Review → Blocked — CHANGES-NEEDED at 234edbc8 (claude-laptop review): a card whose part broke earlier in the turn still resolves; Block has priority 0 so priority-1 blows land before it.
- 2026-12-01 09:25 · robert-claude-laptop · Blocked → Queued — Fix run for the two review findings (see the Fix run section).
- 2026-12-01 09:26 · robert-claude-laptop · Queued → Approved — lint override: Cited paths exist on the directive branch (design doc, scenes.yaml and the three new files); they are not on main.
- 2026-12-01 09:26 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-stage-fight-rules-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8RZZNSGFSRDAZPYRV5HGS0K
- 2026-12-01 09:33 · dispatcher · launched pid=35264; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-stage-fight-rules-directive; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (6 declared need(s), repo-scoped only))
- 2026-12-01 10:18 · devin · In progress → Review — Fix run done. Head ceb1ce98, pushed. Test: uv run pytest -q tests/test_chimera_scrapyard_stage_fight.py -> 30 passed in 0.35s (0 failed, 0 skipped). Both fixes verified by new tests that failed first: (1) take_card re-checks usable_now as each card resolves - foe falls back to Bump (card event shows bump, no use spent on the lost pattern card), player's card is lost with an action_lost event {side, card, reason}, no use spent, nothing else changes; covered both sides incl. Shore Up when the chest broke first. (2) block priority 0 -> 2 in stage_fight.yaml, tested vs winged_heel (priority 1): card order [block, winged_heel], blow halved. Plain-strategy turns: clank 5, zip 7, queen 6 (all in 4-8). Numbers chosen beyond the design: none - every change is the fix text itself. Wiring note for later: a lost player card emits action_lost and NO card event; a foe mid-turn fallback emits a card event with id bump and no extra event. [origin] spent: devin 94 min est. n/a
<!-- queue:end -->

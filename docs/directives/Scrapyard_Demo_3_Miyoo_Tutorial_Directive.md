# Scrapyard demo 3: the tutorial fight on the Miyoo, the first demo version (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M2.

**Depends on:** `Scrapyard_Demo_1_Miyoo_Fight_Directive.md` and
`Scrapyard_Demo_2_Tutorial_Layer_Directive.md` merged. **Base branch:** `main` after both.
If `engine/systems/tutorial.lua` is missing, STOP and write why in the Status row.

**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`
(sections 8 and 11), `engine/systems/tutorial.lua`, `games/chimera_scrapyard/`,
`hosts/miyoo/screens/chimera_scrapyard.lua`, `hosts/core/src/contract.rs`, `battle_view.rs`,
`battle.rs`, `render.rs`, `main.rs`, `host.rs`.

## 1. Why this exists

The first demo version is a fight a new player can finish unaided. The owner asked for text boxes,
arrows, pacing and locked button choices. The design gives a 15 step script that fits the real rules:
seed 94 at `9ed7599d` produces a hit on each side, a destroyed chest that exposes the core, a Patch,
and a win on turn 6.

## 2. Scope

1. `games/chimera_scrapyard/tutorial.lua` <!-- new: games/chimera_scrapyard/tutorial.lua -->
2. `games/chimera_scrapyard/systems.yaml`: add `tutorial` to `engine_systems`; set
   `lua_files: [tutorial.lua, logic.lua]`
3. `tests/test_chimera_scrapyard_tutorial.py` <!-- new: tests/test_chimera_scrapyard_tutorial.py -->
   and `tests/test_miyoo_scrapyard_screen.py`
4. `hosts/miyoo/screens/chimera_scrapyard.lua`
5. `hosts/core/src/` (shared runtime; device-only code stays in `hosts/miyoo/src/`: device.rs, keys.rs, main.rs; PC window in `hosts/pc/`): view parsing, layout and drawing of the overlay and greyed buttons
6. Host tests, the Scrapyard scenario and goldens, `hosts/miyoo/README.md`

## 3. The work

### 3.1 Script

One global, `SCRAPYARD_TUTORIAL = { version = 1, seed = 94, steps = {...}, hints = {...} }`, no
`return`. Steps, locks, targets and wording are the table in design section 8.4 (a `/` in the table
is a line break; steps point at `player` or `foe`). Steps 6, 10, 13 and 14 carry `expect`, the
events that turn must produce. Hints:

| id | when (event fields) | Lines |
|---|---|---|
| core_open | `core_exposed`, side `foe` | The core is open. / You can target it. |
| part_lost | `part_destroyed`, side `player` | You lost a part and its moves. |
| held | `status_applied`, status `held`, side `player` | That limb is held for one turn. |
| inspect | `turn_start`, turn 5 | SELECT shows both machines. |
| won | `fight_over`, result `won` | You won. Take one part / from the wreck. |
| fit | `salvage` | Fit it now, or keep yours. |
| lost | `fight_over`, result `lost` | Your core gave out. / Press A to try again. |
| no_uses | `move_spent` | That move is used up. / Ram always works. |

`move_spent` is not a rules event: the screen sends it when the player confirms a move whose
`uses_left` is 0.

### 3.2 Test the script against the real rules

`tutorial_check` returns no problem; on `lupa.lua54` and the default runtime, replay every `choose`
step from the script's seed: each allowed move and target is usable and allowed per `list_moves` and
`list_targets`; each `expect` event happens; the fight is still going after step 14; the greedy
strategy of `tests/test_chimera_scrapyard.py` then wins by turn 12. If the rules changed and seed 94
no longer satisfies this, search seeds from 1 upward for the first that does, change only `seed`, and
report it. If none under 5,000 does, STOP and report.

### 3.3 Screen

Start with the buttons **Learn** and **Skip**. Learn begins a run with the script seed; Skip begins a
normal run with the tutorial off. Before acting on a button, ask `tutorial_permits`; a refused
confirm shows "Choose <name> for now.". Report each rules event and each read as signals. The box is
hidden while a turn's messages are read. While a box is visible, one press does one thing only: on a
`say` or hint box it dismisses the box; it never also activates what is under it. Carry the tutorial
state through `screen.restore` and bump `screen.version`. Greyed choices are marked in the view.

The screen adds to its view:

```
overlay = { lines = {...}, prompt = "A: next" or "",
            point = { what = "button"|"cell"|"core"|"side"|"pips"|"part"|"message",
                      index = n, side = "mine"|"theirs", slot = "chest" } }
panel.locked = { indexes of greyed buttons or cells }
```

### 3.4 Host

Parse the overlay (absent means nothing is drawn, so Chimera Wilds is unchanged). Draw a box across
the width in the figure area, top or bottom, whichever does not cover the pointed target; a line and
filled arrow head from the box to the target; the prompt inside the box. Compute every position from
the layout constants and sprite anchors; the screen sends no pixels. Grey locked buttons and cells.
Add the overlay words to the headless runner's log.

## 4. What NOT to do

No change to `logic.lua`, `data.yaml`, `engine/`, `ts/` or sprites. No timers or auto-advance. No new
art files. No title menu, zones or saving. The host learns no rule and no step id.

## 5. Verification

```
uv run pytest -q tests/test_chimera_scrapyard.py tests/test_chimera_scrapyard_tutorial.py tests/test_miyoo_scrapyard_screen.py
uv run pytest -q -m "not e2e and not slow"
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package -Game chimera_scrapyard
cd ts && npx vitest run tests/test_chimera_scrapyard_determinism.ts
```

Expected: all pass, 0 failed, nothing skipped (a skipped cross-runtime test counts as a failure).
Host tests prove, for every step and hint: the box stays on screen, covers neither the pointed
target, the message line nor the panel; the arrow ends inside the target; the longest lines fit; a
locked confirm changes nothing; START opens the quit menu at every step; a headless script completes
Learn through the salvage hint, and another takes Skip.

The full command needs the TypeScript node_modules folder under `ts/`. Without it, collection fails
in `tests/test_game_metadata.py` with `registry export failed` (seen November 29, 2026); if that
happens, STOP and report. Do not install anything.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
  If the Docker image or the TypeScript node_modules folder is missing, STOP and report.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- No new dependency; no scratch files outside `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken, skip or delete a test. Merging waits for 0 failed. Claim no device.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Script in data, passing the check and the replay test
- [ ] Learn and Skip both play to a finished fight headless
- [ ] Overlay layout tests pass for every step and hint
- [ ] Chimera Wilds goldens unchanged; changed Scrapyard frames listed for the visual check

## Report

Pull request body: test tails, seed used, one golden frame name per step, press count from start to
the end of the first fight. Controller afterwards: visual check of frames, device capture, and one
person who has not seen the game plays it.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 09:11 · agentflow-tick · none → Queued — suggested by heartbeat: Build task for Devin; wait for Demo 1 and 2 merged before dispatch
<!-- queue:end -->

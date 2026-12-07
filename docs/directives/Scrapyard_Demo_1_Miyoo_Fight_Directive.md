# Scrapyard demo 1: one playable fight on the Miyoo, on the real rules (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M1.

**Depends on:** PR 303 (battle rules) and PR 301 (Miyoo host) both merged, and no other builder
working in `hosts/miyoo`. **Base branch:** `main` after those merges, holding this file.
If `games/chimera_scrapyard/logic.lua` or `hosts/miyoo/screens/chimera_scrapyard.lua` is missing,
STOP and write why in the Status row.

**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`
(sections 4, 5.1 and 10), `games/chimera_scrapyard/logic.lua`, `data.yaml`, `systems.yaml`,
`hosts/miyoo/README.md`, `hosts/miyoo/screens/chimera_scrapyard.lua`, `hosts/core/src/battle_view.rs`,
`battle.rs`, `battle_screen_tests.rs`, `hosts/miyoo/tests/`.

## 1. Why this exists

The Scrapyard screen was written against a stand-in. Run on November 29, 2026 against the rules at
`9ed7599d`, with the screen at `d4893278`, the first view fails (`nil` field `parts`); with that
worked round, it fails on `core_health`, then on `damage` while reading a turn, fails when a usable
self move is confirmed, aims Overclock at your own parts, and shows Ram's uses as `-1/-1`. The full
list of 17 differences is section 5.1 of the design. Newer commits may have changed the screen: check
each item at your base, and report any already handled.

## 2. Scope

1. `tests/test_miyoo_scrapyard_screen.py` <!-- new: tests/test_miyoo_scrapyard_screen.py -->
2. `hosts/miyoo/screens/chimera_scrapyard.lua`
3. `hosts/core/src/battle_screen_tests.rs`, `hosts/miyoo/tests/scrapyard.rs`, `golden.rs`,
   `golden_scrapyard/`
4. Remove the stand-in: `hosts/miyoo/tests/fixtures/scrapyard_standin/`,
   `hosts/miyoo/tests/fixtures/standin_root.rs`
5. `hosts/miyoo/scripts/build.ps1` (default `$Game` only),
   `hosts/miyoo/package/App/RFDStudio/config.json` (description), `hosts/miyoo/README.md`

## 3. The work

### 3.1 Python screen test first

Load the game with `studio.loader.load_game_files("chimera_scrapyard")`, run engine source, logic and
then the screen script in one lupa runtime, as `hosts/core/src/contract.rs` does, and call
`screen.new(data, ui)`, `screen.view`, `screen.handle`. Run it on `lupa.lua54` and the default
runtime. Write one failing test per confirmed item, then a walk test: 50 fixed seeds of 400
pseudo-random intents each (`focus_*`, `confirm`, `cancel`, `select`, `tab_prev`, `tab_next`),
asserting no error, every message at most 39 characters, at most 4 panel lines of at most 39 (the
host's limit at `a3a6ed4f`; read `battle.rs` for the current one), and that the
walk reaches a win, a loss, a salvage and a refit at least once across the seeds.

### 3.2 Screen

Follow the real interface; hold no rule.

- Unwrap `{state, events}` from `begin_fight`, `salvage`, `equip`, `take_turn`. A refusal shows the
  `invalid` event's reason and keeps the state.
- Read `status().core`, event `amount`, and `status().effects`; show short tags for braced, locked,
  evading, staggered and held on the target and inspect screens.
- A target row `self` is shown as "yourself", marks your source part, and never indexes
  `parts["self"]`. Aim side comes from the rows and the action: `repair` skill rows are your parts;
  attack kinds (`strike`, `shot`, `overclock`) are the foe; `self` is you.
- Unlimited means `uses_max` below 0: show no count. Skills are labelled "Skill".
- Show glance chance on attack targets and the heal amount on Patch targets.
- Words for every event: `move`, `skill`, `miss`, `part_damage` (say when glancing), `core_damage`,
  `part_destroyed`, `core_exposed`, each `status_applied` status, `action_lost`, `fight_over`
  (with `turn_limit` when that is the reason, then one line per unlocked skill).
- Salvage offers only `fight_status(run).salvageable`. The refit screen shows the offered and the
  fitted part's name and health before the choice.
- Show `turns_left` on the menu when 10 or fewer remain.
- Bump `screen.version`, and update the header comment to the real interface.

### 3.3 Host tests and package

Tests load the repository root, not the stand-in. Layout tests take part ids from
`hosts/miyoo/sprites/layout.json` that the game defines, and sample a bounded set of mixes (each part
on both sides at least once, plus the longest names), not every product. Rewrite the Scrapyard
scenario so it covers: menu, move pages, a target, a covered core, a self move, a skill, a whole
turn, inspect, salvage, refit and the next fight. Package default game becomes `chimera_scrapyard`;
Chimera Wilds still packages with `-Game chimera_wilds` and its goldens stay byte-identical.

## 4. What NOT to do

No change under `games/`, `engine/`, `ts/`, or `hosts/miyoo/sprites/`. No change to
`hosts/core/src/` other than the test file named; if the host needs more, STOP and report. No
tutorial, title menu, zones, skill picker, sound or animation. No rule in the screen.

## 5. Verification

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py
uv run pytest -q -m "not e2e and not slow"
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package -Game chimera_scrapyard
powershell -File hosts/miyoo/scripts/build.ps1 -UpdateGolden
```

Expected: first passes with nothing skipped; second 0 failed; third exits 0. Run
`-UpdateGolden` only after an intended picture change, then run the third again. The two Docker
commands come from the host README at `d4893278` and were not run by the author of this directive;
run them on the untouched base first.

The full command needs the TypeScript node_modules folder under `ts/`. Without it, collection fails
in `tests/test_game_metadata.py` with `registry export failed` (seen November 29, 2026); if that
happens, STOP and report. Do not install anything.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
  If the Docker image is not already available, STOP and report.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- If deleting a file is refused, stop referencing it and list it in the report. No scratch files
  outside `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken, skip or delete a test to get a pass. Merging waits for 0 failed.
- Claim no device. Set the Status row to Review only when every box below is met.

## 7. Completion criteria

- [ ] Python screen test covers every confirmed item and the walk, and passes
- [ ] A headless scripted run goes fight, win, salvage, refit, next fight on the real rules
- [ ] No reference to the stand-in remains
- [ ] Host tests, clippy and packaging exit 0; Chimera Wilds goldens unchanged
- [ ] Changed golden frames listed by file name for the controller's visual check

## Report

Pull request body: the 17 items with fixed, already handled or not done; test tails; golden frame
list; the package size; anything the host cannot show. Controller afterwards: look at the frames,
capture the run on the device, record it under `docs/state/miyoo-host/`.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 04:13 · agentflow-tick · none → Queued — suggested by heartbeat: Self-contained Size M build; Devin first, Claude reviews after. Needs PRs 303 and 301 merged.
<!-- queue:end -->

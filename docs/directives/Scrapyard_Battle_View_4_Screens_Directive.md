# Scrapyard battle view 4: card, wide fight, impact and the foreground figure on screen (Size M)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | feature/scrapyard-picture-story |
| Depends on | Scrapyard_Battle_View_2_Matchup_Rules_Directive.md, Scrapyard_Battle_View_3_Host_Directive.md |

**Status log**
- 2026-11-29 · claude-laptop · none → Draft — written after the owner's mockup review; not queued
<!-- queue:end -->

**Base:** a builder branches from `feature/scrapyard-picture-story`, the branch that holds `hosts/core`, `hosts/miyoo`, the screens and the sprite gate. These documents must be merged into it (or into the branch the controller names) before dispatch.

**Depends on:** directives `Scrapyard_Battle_View_1` (art), `2` (rules) and `3` (host) merged, and no
other builder in `hosts/miyoo`. Runs before demo directives 3 and 7. The test file `tests/test_chimera_scrapyard_matchup.py` comes from directive 2. If `fight_card` is not in `games/chimera_scrapyard/logic.lua`, or the
host has no `shot` field in `hosts/core/src/battle_view.rs`, STOP and write why. If the screen already
has a tutorial layer (demo directive 3 landed first), STOP and report.
**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-scrapyard-battle-view-design.md`
(sections 6 to 9), `hosts/miyoo/screens/chimera_scrapyard.lua`, `games/chimera_scrapyard/ui.yaml`,
`tests/test_miyoo_scrapyard_screen.py`, `hosts/miyoo/tests/golden_scrapyard/scenario.txt`,
`hosts/core/src/battle_view.rs`.

## 1. Why this exists

The art, the numbers and the host support exist after directives 1 to 3; the game still shows the old
screen. The owner chose the wide view, a card before each fight and impact frames, with a foreground
figure chosen by saved run flags.

## 2. Scope

1. `hosts/miyoo/screens/chimera_scrapyard.lua`
2. `games/chimera_scrapyard/ui.yaml` (one new top key, `battle_view`)
3. `tests/test_miyoo_scrapyard_screen.py`
4. `hosts/miyoo/tests/golden_scrapyard/`, `hosts/miyoo/README.md`

## 3. The work

### 3.1 Data (`ui.yaml`)

```yaml
battle_view:
  card_title: "TALE OF THE TAPE"
  stances:
    rest: guard
    braced: guard
    guard_move: guard          # moves of kind guard or utility, and skills
    move: {right_arm: jab, left_arm: cross, right_leg: kick, left_leg: kick, head: ram, chest: ram, core: ram}
    skill_attack: ram
    miss_defender: duck
    impact_defender: struck
    hurt: hit
    won: triumph
    lost: down
  foreground:
    rows:                      # the last row whose flags are all set wins
      - {id: r1, requires: [],              frames: [foreground-a]}
```

The screen reads these from the `ui` it is given; no stance or picture name is written in the script. A
missing block or key is a clear error at start.

### 3.2 Card

After every successful `begin_fight`, mode `card`: buttons **Fight** (to the menu) and **Inspect** (the
full-size view, rival first; L/R switch; B returns to the card). Rows in order, from `fight_card`:
CORE `core_max`, BODY `body`, TOP HIT `hardest.power`, SPEED `speed`, AIM `aim`. Each share is the
value as a percent of the larger of the two; `lead` is the larger, or both. Name plates: owner (with
the variant name after the rival's when present) and the hardest move's name in capitals. All
strings must fit at double size: shorten the variant first.

### 3.3 Wide shot and stances

Every other battle mode sends `shot = "wide"` except impact (3.4). `core.short` is `"82/100"`, or
`"OPEN 82"` when exposed. While events are read: the acting side takes the stance for its move (by
source slot; guard and utility moves and skills take `guard_move`) and keeps it while that action's
events are told; a braced side rests in `braced`; the defender of a miss takes `miss_defender`; the
other side takes `hurt` while later damage of the same attack is told. A skill followed by damage or a
miss on the other side is an attack and uses `skill_attack`. Recoil and skill cost change no stance. At
`fight_over` and on the won and lost screens, the winner takes `won` and the loser `lost`; salvage and
refit use `rest`. Inspect keeps today's view and poses.

### 3.4 Impact

The first `part_damage`, or `core_damage` with source `direct`, that an action does to the other side
is sent with `shot = "impact"`, `impact = {by, from, to, amount = "-N", glancing}`; `from` is the
move's source slot, or `core` for Ram and attacking skills; the attacker keeps its attack stance and the
defender takes `impact_defender`. It adds no press and no message.

### 3.5 Foreground figure and flags

The screen keeps `s.flags` (set of flag names) and `s.told` (messages shown this run) as part of the
run: a new run starts with no flags and a count of 0. Flag names come from data; none are defined here besides test fixtures. The row used is the last whose `requires` are all in `s.flags`; with frames, send
`foreground = frames[(s.told % #frames) + 1]`; with none, send nothing. Only wide shots send it. The
picture changes only on a press; no timer. Nothing here sets a flag. Nothing is saved yet; the run save (demo directive 9) must write `flags` and `told` with the run.
No new text, no new trigger, no rule read.

The screen sends only stances listed for the shot's size in `hosts/miyoo/sprites/battle/used.json`
(`s55` wide, `s75` card and impact).

### 3.5a Cleaner attack menu

The Fight menu is a plain list, one row per move: name, power and cost visible, a greyed row when it
cannot be used, plus **Inspect** and **Back**, and a **Quit** entry. Quit asks to confirm, saves the
run, and returns to the title. All readable battle and event text (messages, hit lines, results) is
drawn in the LOWER panel area, below the "Press A (n of m)" line, and never in the message area above
it. If the Fight-menu move list or Quit already exist from an earlier small fix, keep them and only
add the missing tests; do not duplicate. Layout numbers are the host's constants (directive 3); the
screen only chooses what goes in each panel.

### 3.6 Keeping state, goldens

Bump `screen.version` to 4 and carry `flags`, `told` and any new field in `screen.restore`. Update
`scenario.txt` (one more confirm for each card) so its frames visit the card, inspect from the card, the
menu, both move pages, a target, an impact by each side, a miss, a win, salvage, refit and the next
card. Rewrite frames with `build.ps1 -UpdateGolden` and look at every changed picture.

## 4. What NOT to do

No change to `logic.lua`, `data.yaml`, `engine/`, `hosts/core`, `ts/`, sprites, `approved.json` or
Chimera Wilds frames. No rule in the screen: every number comes from the rules. No timer. No new text.

## 5. Verification

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py tests/test_chimera_scrapyard.py tests/test_chimera_scrapyard_matchup.py
powershell -File hosts/miyoo/scripts/build.ps1 -UpdateGolden
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package -Game chimera_scrapyard
cargo test --locked --manifest-path hosts/pc/Cargo.toml
uv run pytest -q -m "not e2e and not slow"
git status --porcelain -- hosts/core hosts/miyoo/sprites hosts/miyoo/tests/golden engine games/chimera_scrapyard/logic.lua
```

Expected: 0 failed, nothing skipped; the last prints nothing; the PC golden test matches the updated
frames. Existing screen tests are changed only to pass through the card or to read renamed output, and
each change is listed. The full pytest run needs `ts/node_modules`; without it collection fails with
`registry export failed`: STOP and report. Docker missing: STOP and report.

New tests in `tests/test_miyoo_scrapyard_screen.py` (names are the criteria below), on both runtimes.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or
  machine paths. No franchise, film or game name anywhere.
- Do not weaken a test. Claim no device. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Card first <!-- test: tests/test_miyoo_scrapyard_screen.py::test_a_fight_opens_on_the_comparison_card -->
- [ ] Card numbers are the rules' <!-- test: tests/test_miyoo_scrapyard_screen.py::test_card_numbers_come_from_the_rules -->
- [ ] Stance by source slot <!-- test: tests/test_miyoo_scrapyard_screen.py::test_each_move_picks_its_stance_by_source_slot -->
- [ ] Impact on first damage <!-- test: tests/test_miyoo_scrapyard_screen.py::test_the_first_damage_of_an_attack_is_the_impact_shot -->
- [ ] No impact on self damage <!-- test: tests/test_miyoo_scrapyard_screen.py::test_self_inflicted_core_damage_is_never_an_impact -->
- [ ] Miss and end stances <!-- test: tests/test_miyoo_scrapyard_screen.py::test_a_miss_ducks_and_the_loser_goes_down -->
- [ ] First row with no flags <!-- test: tests/test_miyoo_scrapyard_screen.py::test_no_flags_gives_the_first_foreground_row -->
- [ ] Row follows flags <!-- test: tests/test_miyoo_scrapyard_screen.py::test_foreground_row_follows_flags -->
- [ ] Picture choice follows the press count, never a timer <!-- test: tests/test_miyoo_scrapyard_screen.py::test_foreground_picture_choice_by_index -->
- [ ] An empty row sends nothing <!-- test: tests/test_miyoo_scrapyard_screen.py::test_empty_row_sends_nothing -->
- [ ] Flags belong to the run and survive a reload <!-- test: tests/test_miyoo_scrapyard_screen.py::test_flags_belong_to_the_run -->
- [ ] Only packaged stances are sent <!-- test: tests/test_miyoo_scrapyard_screen.py::test_every_sent_stance_is_packaged -->
- [ ] Fight menu has Quit <!-- test: tests/test_miyoo_scrapyard_screen.py::test_fight_menu_quit_confirms_saves_and_returns_to_title -->
- [ ] Text sits below the press line <!-- test: tests/test_miyoo_scrapyard_screen.py::test_battle_text_is_in_the_lower_panel_below_the_press_line -->
- [ ] Golden frames updated, viewed and listed; Chimera Wilds frames unchanged

## Report

Test tails; changed frames; the three `--script` strings that reach a card, a wide menu and an impact
with seed 219 (for the device bench); press count of a first fight before and after; anything cramped
at 640x480. Controller afterwards: visual check, review, merge, package, device measurement and capture.

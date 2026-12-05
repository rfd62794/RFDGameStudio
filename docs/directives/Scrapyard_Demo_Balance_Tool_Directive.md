# Scrapyard demo: balance check tool (Size S)

**Draft.** Not queued, approved or dispatched. Supports milestones M2 to M4; no milestone waits on it.

**Depends on:** `origin/directive/chimera-scrapyard-battle` (battle rules, PR 303) containing
`games/chimera_scrapyard/logic.lua`. **Base branch:** `docs/chimera-scrapyard-demo` (holds the design
doc) plus the rules from `origin/directive/chimera-scrapyard-battle`. Until PR 303 is on `main`, the
builder starts from the first and brings in the second:

```
git fetch origin
git worktree add <path> -b <branch> origin/docs/chimera-scrapyard-demo
git merge --no-ff origin/directive/chimera-scrapyard-battle   # if it conflicts: git merge --abort, STOP
```

If `games/chimera_scrapyard/logic.lua` is still missing after the merge, STOP and write why. Once PR
303 is on `main`, base on `main` and skip the merge. Do not cherry-pick piecemeal.

**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`
(section 7, "Myth set themes, ladder sizes and the balance tool"), `games/chimera_scrapyard/data.yaml`
(`parts`, `battle`, `moves`), `logic.lua` (`new_run`, `generate_foe`, `begin_fight`, `list_moves`,
`list_targets`, `take_turn`), `studio/runtime.py`, `studio/executor.py`, and the `session` fixture and
`_greedy` helper in `tests/test_chimera_scrapyard.py` (reference, read only).

## 1. Why this exists

The owner approved myth set themes for six brands, ladders of 4, 7 and 10 rungs, and "a full matching
set rivals the best mixed build and does not beat it". Nobody can check that by hand across 48 parts.
The design doc asks for a developer tool that reads game data, changes nothing, and reports the same
thing for the same input. Fights are expected to run toward about 10 turns (the earlier measure was
about 22), so that is also checked.

## 2. Scope

New files only. Nothing existing is edited.

1. `studio/balance_formula.py` <!-- new: studio/balance_formula.py -->  pure scoring: no files, no clock
2. `studio/balance_check.py` <!-- new: studio/balance_check.py -->  loading, sampling, fights, report, CLI
3. `tests/test_scrapyard_balance.py` <!-- new: tests/test_scrapyard_balance.py -->

No change to `games/`, `engine/`, `hosts/`, `ts/`, `scripts/`, `pyproject.toml` or fixtures. No game
rule changes: link and set bonuses exist only inside the tool, as a model of what the demo may ship.
If a check shows a rule or a part needs changing, report it; do not change it.

## 3. The work

1. **Data in.** Read `games/chimera_scrapyard/data.yaml` with `yaml.safe_load`. Parts may carry
   `brand` (set theme) and `material` (link tag); a part with neither field gets no link or set
   bonus. Do not require fields the data lacks; a base-only run must still work.
2. **Strength.** `strength = sqrt(avg_damage_per_turn * effective_toughness)`, average damage
   including hit chance, from the same numbers `list_moves` and `list_targets` use (no second copy of
   the damage rules; call the Lua through `studio.runtime.load_game` and `session.executor.call`).
   Layers, each a multiplier on base strength:
   - base: the six parts
   - link: parts sharing a `material`, at most +5 percent
   - set: 2, 4 or 6 parts of one `brand`, at most +15 percent (thresholds 2, 4, 6)
   - link and set together never above +20 percent
   Constants live in one `BONUS` dict at the top of `balance_formula.py`, so the owner can tune them.
3. **Score all legal builds** (one part per slot, from the data) with the formula. Then run seeded
   fights only for the outliers (top and bottom 1 percent by score) and a random sample (default 200),
   drawn with a local `random.Random(seed)`, and report how far formula rank is from fight win rate
   (Spearman rank correlation, and the largest single gaps).
4. **Fights.** Build a state with `new_run(seed)` and equip the build through the public functions,
   take foes from `generate_foe`, play with a greedy policy like `_greedy`. Count turns per fight
   and report mean, median and the share of fights between 8 and 12 turns (target: mean near 10; the
   tool reports, it does not fail the build on this).
5. **Report** (plain text and `--json`), always in this order, sorted with explicit tie breaks:
   - ladder sizes: 4, 7 and 10 rungs for Low, Mid and High with the foe strength each rung implies;
     warn if a ladder is not exactly 4, 7 and 10 rungs, or strength does not rise rung to rung
   - turns per fight (item 4)
   - builds too strong: score above 1.15 times the median of the top 1 percent (threshold in `BONUS`)
   - parts never chosen: parts in none of the top 50 builds
   - sets that lose: for each brand with 6 parts, its full-set score against the best mixed build
     and against the mix median; target "rivals and does not beat": between 0.95 and 1.00 of the
     best mixed build; report the ratio and PASS or FAIL
   - myth themes: the six brands each have a full body of six parts, and a `theme` string if the data
     gives one (Trueflame Greek forge, Icevault Norse frost giants, Quicksilver Mercury, Prismworks
     Horus, Mirefaith Hydra, Tidalcapital Tiamat); list any brand missing or short
   - formula versus fights (item 3)
6. **CLI:** `python -m studio.balance_check [--seed N] [--sample N] [--json] [--game-dir PATH]`. Defaults
   seed 1, sample 200. Reads only; writes nothing to disk unless `--out FILE` is given. Exit 0 always
   unless the data cannot be read (exit 2); checks report, they do not gate.
7. **Determinism.** One seed in, one report out: no `random` module global, no `time`, no set or dict
   iteration order in output. Fight seeds are `lcg_mix`-style derived from the one seed or plain
   integer arithmetic, never the clock.

## 4. What NOT to do

No change to `logic.lua`, `data.yaml`, `content.lua`, tests that exist or fixtures. No second copy of
the battle rules in Python. No network, install or download. No file written outside `.devin-scratch/`
by tests. Names and ideas from Medabots, Front Mission, Armored Core, Teamfight Tactics, Into the
Breach and Slay the Spire are ideas only; nothing of theirs is copied.

## 5. Verification

`python` on this machine's PATH is only the Windows Store stub. Tests must call
`sys.executable -m studio.balance_check` (never the bare word `python`). The Home Tower is a shared
family machine: do NOT run the whole suite. Run only:

```
uv run python -m studio.balance_check --seed 1 --sample 50
uv run pytest -q tests/test_scrapyard_balance.py
uv run pytest -q tests/test_chimera_scrapyard.py
```

Expected: all pass, 0 failed, nothing skipped. Named tests in `tests/test_scrapyard_balance.py`:

- `test_formula_is_sqrt_of_damage_times_toughness`: hand-computed build matches
- `test_link_bonus_capped_at_five_percent`, `test_set_bonus_capped_at_fifteen_percent`,
  `test_combined_bonus_never_above_twenty_percent`: with synthetic parts that would exceed each cap
- `test_set_thresholds_two_four_six`: 1 part gives 0, then rising at 2, 4, 6
- `test_missing_brand_and_material_means_base_only`
- `test_same_seed_same_report_text_and_json`: run twice in one process and once via `sys.executable`
  subprocess; byte equal
- `test_different_seed_changes_sample_not_formula_scores`
- `test_tool_changes_no_files`: hash `games/chimera_scrapyard` before and after
- `test_ladder_size_check_flags_wrong_counts` (synthetic 3, 7, 10 flags; 4, 7, 10 passes)
- `test_turn_stats_reported_for_fixed_seed`: mean, median and 8 to 12 share are present and finite
- `test_never_chosen_parts_listed` and `test_too_strong_builds_listed`: on a small synthetic data set
- `test_full_set_ratio_pass_and_fail`: synthetic set above 1.00 gives FAIL, in band gives PASS
- `test_myth_theme_check_lists_missing_brand`
- `test_cli_exit_2_on_unreadable_data`

Use `sys.path.insert(0, str(Path(__file__).parent.parent))` like the existing tests, and mark with
`pytestmark = pytest.mark.chimera_scrapyard`. Tests build synthetic data in `tmp_path`; only the
fight and report-order tests load the real game.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge to main, no deploy, no history rewrite.
- No new dependency (standard library, `yaml`, `lupa` already present). Scratch only in `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- STOP, report and do not work around it if the damage numbers cannot be read through the public Lua
  functions, or the formula rank and fight results disagree wildly (Spearman below 0.3 on 200 fights):
  give the figures.
- Do not weaken a test. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Three new files only; `git diff --name-status` against the base shows only A lines
- [ ] Named tests above pass with 0 failed, nothing skipped; `tests/test_chimera_scrapyard.py` still passes
- [ ] Report shows all sections on the real data, same output on two runs
- [ ] Link, set and combined caps tested; link and set computed by the tool, not the game

## Report

Pull request body: test tails, one sample report (seed 1), the turn statistics, and any figure that
says a rule or part needs the owner's attention.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | claude |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 19:16 · agentflow-tick · none → Queued — suggested by heartbeat: Do not rebuild: tool files already exist. Verify branch, review and merge state, then close; reassign to devin only if undelivered.
<!-- queue:end -->

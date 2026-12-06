# Directive: speed up the balance test suite by sharing one report per (seed, sample)

**Assignee:** devin. **Size:** S. **Status:** Queued.

**Base branch:** `main`. Facts below were read at `origin/main` commit `cbfb81da`
(2026-12-06). If the named files no longer match these facts in a way that changes the
design, STOP and write what differs.

**Read first:** `tests/test_scrapyard_balance.py` (all of it) and
`studio/balance_check.py` (`run_report` at line 568). Read them; do not edit them
outside what this directive names.

## 1. Why this exists

The full pytest stage's slow spot is `tests/test_scrapyard_balance.py`. The file calls
`bc.run_report` eight times in-process plus once through a subprocess — nine full
reports. Each report scores every legal build (14,400) and plays the sampled fights.
A probe extrapolated one report at about 4.5 minutes, so this file is on the order of
40 minutes of the Python run. Those figures are extrapolations, not measurements: the
before/after `--durations=25` tables required below are the first real numbers.

`bc` is `import studio.balance_check as bc` (line 18); `GAME_DIR` is
`games/chimera_scrapyard` (line 24). `run_report(seed, sample, game_dir)` returns the
`(text, payload)` tuple (signature: `studio/balance_check.py:568`).

The nine report computations today, verified at `cbfb81da`:

| Test | Line(s) | Reports | (seed, sample) |
|---|---|---|---|
| `test_same_seed_same_report_text_and_json` | 105–116 | 2 in-process + 1 subprocess | (1, 8) |
| `test_different_seed_changes_sample_not_formula_scores` | 119–123 | 2 | (1, 8), (2, 8) |
| `test_tool_changes_no_files` | 126–135 | 1 | (3, 5) |
| `test_turn_stats_reported_for_fixed_seed` | 322–331 | 2 | (1, 8) twice |
| `test_report_has_all_sections_in_order` | 334–342 | 1 | (1, 8) |

`run_report` is deterministic for a given (seed, sample, game_dir) — the suite tests
exactly that. Three of the five tests above rebuild the same (1, 8) report the others
already built.

### A premise that was checked and corrected

The original brief also named `tests/test_chimera_scrapyard.py::test_balance_*` as
"building the same expensive report per test". Verified at `cbfb81da`: those tests
(`test_balance_greedy_win_rate_move_use_and_turn_limit` at line 1137,
`test_balance_on_a_second_seed_range` at line 1156) never call `bc.run_report`. They
play real fights through `_play` on the existing module-scope `c` fixture (lines
34–36): seeds 0–999 in the first test, 5000–5299 in the second. The seed ranges are
disjoint on purpose — the second exists to prove the win rate is not an artifact of
one range. There is no shared computation to deduplicate there, and cutting fight
counts is a coverage decision, not a speedup. That file is OUT OF SCOPE here.

### A colliding stale draft

A second, older draft targets this same test file:
`docs/directives/Scrapyard_Balance_Test_Speedup_Directive.md` on origin branch
`docs/balance-test-speedup-directive` (commit `963802a1`, Status: Draft, facts read at
`546b4557`). Its design is materially different and incompatible with this one: it edits
`studio/balance_check.py` production code — adding a `max_builds` parameter to
`score_builds` and `run_report`, a `--max-builds` CLI flag, a `max_builds` payload key
and ` max_builds=<N>` header text — and it monkeypatches `bc.score_builds` in the tests
while shrinking repeat checks to a `SMALL = 64` build subset. Both the production-code
edit and the monkeypatching are Forbidden Actions here (§4–5). Two directives must not
chase the same test file with opposite scopes; the stale draft should be retired/closed
rather than queued.

### Known risk: intermittent bridge segfault (observed once, unproven)

Cloud Build `9b4a646b` (Linux, Studio main, verbose) died exit 139 at ~69% inside
`tests/test_scrapyard_balance.py`: it passed the 5:00 faulthandler timeout around
`test_turn_stats_reported_for_fixed_seed` with the stack in `studio/executor.py`
`_to_lua`/`_to_python`, then segfaulted. The same code finished on an earlier run, so
treat as intermittent; cause not proven. If the builder hits it: rerun once before
investigating; if it reproduces, capture the faulthandler dump and report — do not
paper over it with a retry loop in the test code.

## 2. Scope

One file: `tests/test_scrapyard_balance.py`. Nothing else is edited — no production
code, no other test file, no config.

## 3. The work

Add a module-scoped fixture that computes `bc.run_report` once per (seed, sample) for
the whole module, and route through it the tests whose job is to read a report — not
the ones whose job is to run the tool. Place it just above the
`# ---- determinism and purity` section header (the line right after
`test_missing_brand_and_material_means_base_only`).

```python
@pytest.fixture(scope="module")
def shared_report():
    """One full report per (seed, sample) for the whole module."""
    cache = {}

    def run(seed: int, sample: int):
        key = (seed, sample)
        if key not in cache:
            cache[key] = bc.run_report(seed=seed, sample=sample, game_dir=GAME_DIR)
        return cache[key]

    return run
```

No new imports are needed: `pytest` and `bc` are already imported.

Tests that take `shared_report` as a parameter and call it instead of `bc.run_report`:

- `test_different_seed_changes_sample_not_formula_scores` — `shared_report(seed=1, sample=8)`
  and `shared_report(seed=2, sample=8)`. Each key still computes once.
- `test_turn_stats_reported_for_fixed_seed` — both calls become
  `shared_report(seed=1, sample=8)`; the second is the cache hit.
- `test_report_has_all_sections_in_order` — `shared_report(seed=1, sample=8)`; the cache
  is already warm.

Tests that MUST NOT use the fixture:

- `test_same_seed_same_report_text_and_json` keeps calling `bc.run_report` twice
  in-process plus the subprocess, untouched. This is the determinism property test:
  it exists to catch nondeterminism in the computation itself, so it must keep running
  the computation twice. Sharing the fixture there would compare a cached object to
  itself and prove nothing.
- `test_tool_changes_no_files` keeps calling
  `bc.run_report(seed=3, sample=5, game_dir=GAME_DIR)` directly. Its subject is the
  side-effect run — a cache hit would skip the run it exists to verify. Its (3, 5) key
  is unique anyway, so the fixture would save nothing.

Result: in-process report computations drop from eight to five (one shared (1, 8), one
(2, 8), one (3, 5), the determinism pair), six reports total counting the subprocess,
versus nine today — roughly a third less report time. Every assertion stays
byte-for-byte identical; no test is added, removed, renamed or re-marked.

## 4. What NOT to do

- Do NOT mark the file or any test `slow` or `e2e`. No `skip`, `skipif`, `xfail` or
  deselection — coverage is unchanged.
- Do not change seeds, `sample` values, `GAME_DIR`, or any assertion.
- Do not shrink fights, builds, or the subprocess check. Nothing shrinks without proof
  it still catches the same failures.
- No change to `studio/balance_check.py`, `studio/balance_formula.py`,
  `tests/test_chimera_scrapyard.py`, `games/`, `engine/`, `conftest.py`,
  `pyproject.toml`, `scripts/`, `.githooks/` or `tests/affected_map.json`.
- No monkeypatching of `bc` internals, no parallelism, no `pytest-xdist`, no on-disk
  cache, no new dependency.
- Do not run the whole test suite.

## 5. Forbidden Actions

- Any behaviour change to production code (`studio/`, `engine/`, `games/`, `hosts/`, `ts/`).
- Deleting, renaming or re-marking any test; touching the determinism test's calls at all.
- Adding `slow`, `e2e`, `skip`, `skipif` or `xfail` anywhere.
- `git push`, a merge, `--no-verify`, or a history rewrite.
- Editing any file outside Scope.

## 6. Required from User

Nothing.

## 7. Verification

All commands run from the repository root. `uv run python --version` must print
`Python 3.12.x`; never use bare `python`.

**Long timeouts are required.** The "before" run does nine full reports — allow at
least 90 minutes. The "after" run does six — allow at least 60. A tool timeout is not
a test failure; if the tool cannot wait that long, run the command in the background
with output redirected into `.devin-scratch/` (gitignored) and wait for it. Do not
start a second copy.

Step 1, BEFORE any edit:

```
uv run pytest -q tests/test_scrapyard_balance.py --durations=25
```

Step 2, after the edit: the same command. Expected both times: 22 passed, 0 failed,
0 skipped, 0 deselected, 0 rerun. The estimate is about a third less total time — an
estimate, not a pass condition; report what the table actually says.

Step 3, the merge-gate filter still collects everything:

```
uv run pytest -q -m "not e2e and not slow" --collect-only tests/test_scrapyard_balance.py
```

Expected: all 22 tests collected, nothing deselected.

**Evidence:** paste BOTH `--durations=25` tables (before and after) in the pull request
body, with the pytest summary lines. That is the required proof for this directive.

## 8. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install,
  download or fetch. Read nothing outside the worktree.
- Do not search or hunt for a missing file: STOP and write why in the Status row.
- Commit only on the directive branch. Never push, merge, deploy or rewrite history.
  Never `--no-verify`. Scratch only in `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- New files use CRLF to match the repo.
- If a fact in "Read first" no longer holds, STOP and write what differs.
- Status row: Review only when every box below is met; otherwise Blocked with the reason.

## 9. Completion criteria

- [ ] `git diff --name-only` against the base shows only `tests/test_scrapyard_balance.py` (plus queue bookkeeping)
- [ ] All 22 tests pass before and after; every assertion unchanged; nothing newly marked
- [ ] `test_same_seed_same_report_text_and_json` and `test_tool_changes_no_files` still call `bc.run_report` directly
- [ ] Both `--durations=25` tables pasted in the PR body
- [ ] The `-m "not e2e and not slow"` collect-only run still collects all 22 tests
- [ ] Committed on the directive branch

## Report

Pull request body:

1. The before and after `--durations=25` tables and pytest summary lines (required).
2. `git diff --stat` and the head commit.
3. Anything that made the timing unreliable (for example other runs on the machine).
4. Anything you could not run or confirm.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python --version)
- Exec(git status / diff / add / commit)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | main |

**Status log**
- 2026-12-06 · devin-subagent · none → Queued
<!-- queue:end -->

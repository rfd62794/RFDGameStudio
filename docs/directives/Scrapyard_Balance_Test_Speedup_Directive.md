# Directive: speed up the Scrapyard balance tests without losing coverage

**Assignee:** devin. **Size:** S. **Status:** Draft.

**Base:** a branch that contains this file (`main` once it is merged). Facts below were read at `main`
commit `546b4557`.

**Read first:** `tests/test_scrapyard_balance.py` and `studio/balance_check.py`. If either no longer
matches the facts pasted here in a way that changes the design, STOP and write what differs.

## Why this exists

`tests/test_scrapyard_balance.py` is in the merge gate (not marked slow) and dominates the Python run.

**How good the numbers are:** the timings are extrapolated from a 100 second probe. They are not
measured per test. Your before/after measurement is the first real one.

| Figure | Value | Source |
|---|---|---|
| Legal builds scored per report | 14,400 | counted from `data.yaml`: slot sizes 6, 6, 5, 4, 5, 4 |
| Scoring time per report | about 119 s | extrapolated |
| Fights per report at `sample=8` | 1,480 (296 builds x 5) | counted with `select_fight_indexes(14400, 8, 1)` |
| Time per fight | about 0.1 s | extrapolated |
| One full report | about 4.5 min | extrapolated |
| Full reports in the file | 9 | counted from the test code |
| Share of the Python run | about 40 min of about 61 min | extrapolated |

The nine full reports today:

| Test | Reports |
|---|---|
| `test_same_seed_same_report_text_and_json` | 3 (two in process, one subprocess CLI) |
| `test_different_seed_changes_sample_not_formula_scores` | 2 |
| `test_tool_changes_no_files` | 1 |
| `test_turn_stats_reported_for_fixed_seed` | 2 |
| `test_report_has_all_sections_in_order` | 1 |

A probe with the build set cut to the first 64 builds (by patching `enumerate_builds`, nothing
committed) ran a `sample=8` report in 9 to 10 s: 64 builds scored, 50 fights, seeds 1 and 2 both clean.

## Scope

Exactly two files, plus this directive's status:

1. `studio/balance_check.py`: an explicit, optional limit on the build set.
2. `tests/test_scrapyard_balance.py`: shared scoring, one shared full report, small set for repeat checks.

Capture the "before" evidence (Verification, step 1) BEFORE editing either file.

## The work

The design is settled. Do not change it.

### Current code you are changing (`studio/balance_check.py`)

```python
def score_builds(call, data: dict) -> list[dict]:
    by_id = parts_by_id(data)
    scored = []
    for b in enumerate_builds(data):
        avg, tough = probe_stats(call, data, b["ids"])
        parts = [by_id[i] for i in b["ids"]]
        scored.append({
            **b,
            "avg_damage": avg,
            "toughness": tough,
            "score": bf.score_build(avg, tough, _link_only(parts)),
        })
    scored.sort(key=lambda e: (-e["score"], e["ids"]))
    return scored
```

`enumerate_builds(data)` is a generator over `itertools.product` of the parts per slot, in data order.
`score_builds` takes no seed. The seed only reaches `run_fights`.

```python
def run_report(seed: int = 1, sample: int = 200, game_dir=None) -> tuple[str, dict]:
    game_dir = resolve_game_dir(game_dir if game_dir is not None else DEFAULT_GAME_DIR)
    data = load_data(game_dir)
    session = open_session(game_dir)
    call = session.executor.call

    scored = score_builds(call, data)
    ladders = ladder_entries(call)
    results, all_turns = run_fights(call, data, scored, seed, sample)

    payload = {
        "seed": seed,
        "sample": sample,
        # ... report sections ...
    }
    return render_report(payload), payload
```

In `render_report` the second header line is:

```python
    lines.append(f"seed={p['seed']} sample={p['sample']}")
```

`main` is:

```python
def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="studio.balance_check")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--sample", type=int, default=200)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--game-dir", default=None)
    ap.add_argument("--out", default=None)
    args = ap.parse_args(argv)
    try:
        text, payload = run_report(seed=args.seed, sample=args.sample, game_dir=args.game_dir)
    except Exception as exc:
        print(f"balance_check: {exc}", file=sys.stderr)
        return 2
    ...
```

`itertools` and `json` are already imported. `render_report` is also called by
`test_report_says_wave_2_not_a_failing_zero` with a hand-built payload, so it must not require a new key.

### 1. The build-set limit (`studio/balance_check.py`)

- `score_builds(call, data, max_builds=None)`: iterate
  `itertools.islice(enumerate_builds(data), max_builds)`. `None` means every build. The limit takes
  the first N builds in enumeration order: deterministic, no sampling, no seed.
- `run_report(seed=1, sample=200, game_dir=None, max_builds=None)`: raise
  `ValueError("max_builds must be at least 1")` when `max_builds` is not `None` and is below 1, before
  loading anything. Pass it to `score_builds`.
- Only when `max_builds` is not `None`: set `payload["max_builds"]`, and append ` max_builds=<N>` to
  the `seed=... sample=...` header line (read it with `p.get("max_builds")`). A limited report must
  say it is limited. With no limit, text and payload are unchanged, byte for byte, with no new key.
- CLI: `--max-builds`, `type=int`, `default=None`, passed through to `run_report`. A value below 1
  exits 2 through the existing `except` branch.

Do not change `enumerate_builds`, fight selection, any report section or any default.

### 2. Compute scoring once per module and share it (tests)

Add `import json` and a module-scoped fixture that memoizes `score_builds`:

```python
SMALL = 64   # first N builds: enough for the repeat checks, seconds instead of minutes
_REAL_SCORE_BUILDS = bc.score_builds


@pytest.fixture(scope="module")
def shared_scores():
    """score_builds does not depend on the seed: score each build set once per module."""
    cache = {}

    def cached(call, data, max_builds=None):
        key = (max_builds, json.dumps(data, sort_keys=True, default=str))
        if key not in cache:
            cache[key] = _REAL_SCORE_BUILDS(call, data, max_builds)
        return list(cache[key])

    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(bc, "score_builds", cached)
        yield cache
```

Every test that calls `bc.run_report` in process requests it (directly or through `full_report`).

### 3. One shared full-size report (tests)

```python
@pytest.fixture(scope="module")
def full_report(shared_scores):
    return bc.run_report(seed=1, sample=8, game_dir=GAME_DIR)
```

- `test_turn_stats_reported_for_fixed_seed` and `test_report_has_all_sections_in_order` take
  `full_report` and use its `text` and `payload`. Keep every assertion. The second `run_report` call
  inside the turn-stats test goes: its `text` is the fixture's `text`.
- This is the ONE full-size report on the real game data in the merge gate. In one of these two tests
  also assert that it really is full, so a later change cannot quietly shrink it:
  `len(payload["formula_scores"]) == sum(1 for _ in bc.enumerate_builds(bc.load_data(GAME_DIR)))`,
  `"max_builds" not in payload`, and `"max_builds=" not in text`.

### 4. Repeat checks use the small set (tests)

Current bodies:

```python
def test_same_seed_same_report_text_and_json() -> None:
    text1, payload1 = bc.run_report(seed=1, sample=8, game_dir=GAME_DIR)
    text2, payload2 = bc.run_report(seed=1, sample=8, game_dir=GAME_DIR)
    assert text1 == text2
    assert payload1 == payload2
    proc = subprocess.run(
        [sys.executable, "-m", "studio.balance_check",
         "--seed", "1", "--sample", "8", "--game-dir", str(GAME_DIR)],
        cwd=ROOT, capture_output=True,
    )
    assert proc.returncode == 0, proc.stderr.decode()
    assert proc.stdout.decode("utf-8").replace("\r\n", "\n") == text1


def test_different_seed_changes_sample_not_formula_scores() -> None:
    _, p1 = bc.run_report(seed=1, sample=8, game_dir=GAME_DIR)
    _, p2 = bc.run_report(seed=2, sample=8, game_dir=GAME_DIR)
    assert p1["formula_scores"] == p2["formula_scores"]
    assert p1["seed"] == 1 and p2["seed"] == 2


def test_tool_changes_no_files() -> None:
    def digest():
        return {
            str(p.relative_to(GAME_DIR)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(GAME_DIR.rglob("*")) if p.is_file()
        }

    before = digest()
    bc.run_report(seed=3, sample=5, game_dir=GAME_DIR)
    assert digest() == before
```

- All their `run_report` calls pass `max_builds=SMALL`; the subprocess also passes
  `"--max-builds", str(SMALL)`.
- `test_same_seed...`: call `shared_scores.clear()` before the first run AND between the two
  in-process runs, so both really score. Otherwise the comparison would stop covering scoring
  determinism. Also assert `len(payload1["formula_scores"]) == SMALL` and
  `f"max_builds={SMALL}" in text1`.
- `test_tool_changes_no_files`: call `shared_scores.clear()` before taking the first digest, so the
  real scoring code runs between the two hashes.
- Add `test_max_builds_below_one_is_rejected`: `pytest.raises(ValueError)` on
  `bc.run_report(max_builds=0, game_dir=GAME_DIR)`.

Every other test stays as it is.

## What NOT to do

- Do NOT mark the file or any test `slow` or `e2e`. No `skip`, `skipif`, `xfail` or deselection.
- Do not remove or loosen any existing assertion, and do not lower `sample=8` on the full report.
- Do not change default behaviour: `run_report` defaults, CLI defaults, report content.
- Do not speed up `probe_stats`, the fights or the Lua. No parallelism, no `pytest-xdist`, no cache
  on disk, no new dependency.
- No change to `studio/balance_formula.py`, `games/`, `engine/`, `conftest.py`, `pyproject.toml`,
  `scripts/`, `.githooks/` or `tests/affected_map.json`.
- Do not run the whole test suite.
- `studio/balance_check.py` is already a little over 600 lines. Do not split or reorganise it here.

## Forbidden Actions

- Adding `slow`, `e2e`, `skip`, `skipif` or `xfail` to anything.
- `git push`, a merge, `--no-verify`, or a history rewrite.
- Editing any file outside Scope.

## Required from User

Nothing.

## Verification

All commands run from the repository root. `uv run python --version` must print `Python 3.12.x`
(3.12.12 when this was written). Never use bare `python`.

**Long timeouts are required.** One full report takes about 4.5 min. The "before" test run does nine
of them, about 40 min. Give each long command a timeout of at least 90 minutes for the "before" test
run and 20 minutes for the rest. A tool timeout is not a test failure. If your tool cannot wait that
long, run the command in the background with its output redirected into `.devin-scratch/` and wait for
it to finish. Do not start a second copy.

**Step 1, before any edit.** `.devin-scratch/` is gitignored. Create it first by writing a one-line
note file named notes.txt inside it with your file tool (`--out` does not create directories).

```
uv run python -m studio.balance_check --seed 1 --sample 8 --out .devin-scratch/before.txt
uv run python -m studio.balance_check --seed 1 --sample 8 --json --out .devin-scratch/before.json
uv run pytest -q -p pytest_rerunfailures tests/test_scrapyard_balance.py --durations=0
```

Each of the first two takes about 4.5 min. They also print to stdout (the JSON is very large); ignore
that, the file is the evidence. Record the pytest summary line (expected: 22 passed) and the durations
table.

**Step 2, after the edit:** the same three commands, with `before` changed to `after`. Then compare
the exact bytes:

```
git hash-object --no-filters .devin-scratch/before.txt .devin-scratch/after.txt
git hash-object --no-filters .devin-scratch/before.json .devin-scratch/after.json
```

Expected: each command prints the same hash twice.

Expected from pytest: 23 passed (the 22 existing plus the new one), 0 failed, 0 skipped, 0 deselected,
0 rerun. The estimate for the new duration is about 6 min. It is an estimate, not a pass condition:
report what you measure, and if it is above 10 min say which tests the durations table blames.

**Step 3, the merge-gate filter still collects everything** (nothing deselected):

```
uv run pytest -q -p pytest_rerunfailures -m "not e2e and not slow" --collect-only tests/test_scrapyard_balance.py
```

Checked when this was written, at `546b4557`: `--collect-only` on this file with
`uv run --no-sync pytest -q -p pytest_rerunfailures` collected 22 tests. The timed test run and the
report commands were not run in full by the author.

## Rules for this run

- The run is NON-INTERACTIVE: a tool call that needs confirmation is rejected and ends the run. No
  install, download or fetch. Read nothing outside the worktree.
- Do not search or hunt for a missing file: STOP and write why in the Status row.
- Never commit to `main` or `master`, never push, never merge, never deploy, never rewrite history.
  Work stays on the `directive/<slug>` branch. Never use `--no-verify`.
- No scratch or debug files outside `.devin-scratch/`, and do not delete the ones there.
- Public repository: no secrets, private names, device addresses or machine paths.
- If a tool call is blocked, stop and write why in the Status row; do not try another way around it.
- If the default report is not byte-identical, or any existing assertion fails on the small set, STOP
  and report the exact output. Do not weaken the test.
- Status row: Review only when every box below is met; otherwise Blocked with the reason.

## Completion criteria

- [ ] `git diff --name-only` against the base shows only the two files in Scope (plus queue bookkeeping)
- [ ] Every existing assertion is still there; 23 passed, 0 failed, 0 skipped, nothing newly marked <!-- test: tests/test_scrapyard_balance.py::test_max_builds_below_one_is_rejected -->
- [ ] Default report text and JSON for `seed=1 sample=8` are byte-identical before and after
- [ ] Exactly one full-size real-data report runs in the file's in-process and subprocess calls
- [ ] Before and after durations measured on the same machine and reported
- [ ] Committed on the directive branch

## Report

1. Before and after: pytest summary lines and the `--durations=0` entries above 1 s.
2. The four hashes from the byte comparison.
3. `git diff --stat` and the head commit.
4. Anything that made the timing unreliable (for example other test runs on the machine).
5. Anything you could not run or confirm.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python --version)
- Exec(uv run python -m studio.balance_check)
- Exec(git hash-object)
- Exec(git status)
- Exec(git diff)
- Exec(git add)
- Exec(git commit)

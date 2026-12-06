# Balance test speedup: test_scrapyard_balance.py must run in minutes, not an hour

**Assignee:** any builder (self-contained; runnable by the free/OpenCode lane). **Depends on:** none. Size: S-M.

## 1. Why this exists

`tests/test_scrapyard_balance.py` is the dominant cost of the Studio Python stage. Owner measurement
(mail #861443 + #861500): `test_same_seed_same_report_text_and_json` alone exceeds 60 minutes — it
ran past 25 minutes under a 1500 s cap and still had not finished — while the other 108 test files
together take about 28 minutes. This one test is roughly two-thirds of the suite.

Cause, confirmed by reading the code on main `cbfb81da`:

- `studio/balance_check.py::score_builds` (line 156) calls `enumerate_builds` (line 88), an
  `itertools.product` over every part per slot. On the shipped `games/chimera_scrapyard/data.yaml`
  that is 6 head x 6 chest x 5 left_arm x 4 right_arm x 5 left_leg x 4 right_leg = **14,400 legal
  builds**.
- Every build is scored through `probe_stats` (line 122), which goes through the real Lua sim:
  `new_run` + equip + `begin_fight`, then `list_moves`, `list_targets`, `status`.
- `run_report` (line 568) additionally runs `run_fights` (line 252): seeded greedy fights for the
  score outliers plus a random sample, `FIGHTS_PER_BUILD = 5` fights each; `bonus_cap_entries`
  (line 347) probes every set tier twice more (with and without brand).
- The target test (`tests/test_scrapyard_balance.py` line 105) runs the whole report THREE times:
  two in-process `bc.run_report(seed=1, sample=8, game_dir=GAME_DIR)` calls plus one subprocess
  `python -m studio.balance_check --seed 1 --sample 8`.
- The rest of the file repeats it: `run_report` is invoked eight times in-process across the module
  (seed=1 x6 at lines 106-107, 120-121, 323, 329, 335; seed=2 x1 at line 121; seed=3/sample=5 x1 at
  line 134) plus the one subprocess.
- Probable multiplier: the themed set bonuses added in the #358/#359 era enlarged the per-slot part
  lists, so the product space grew after this test was written.

## 2. Scope

1. Make `uv run pytest tests/test_scrapyard_balance.py` finish in a few minutes (target: under
   5 minutes wall clock) while keeping every assert meaningful.
2. Record the test in the slow-test ledger (section 3, step 3).

Candidate files — edit only what the chosen option needs:

- `tests/test_scrapyard_balance.py`
- `studio/balance_check.py`
- `docs/state/slow-tests.md` (create it; the ledger does not exist yet)

## 3. The work

1. Pick the minimal honest fix from these accepted options (combining (a) with (b) is allowed if
   both stay small):

   **(a) Score a seeded sample of builds in the test path, keep full enumeration for the CLI.**
   `score_builds`/`run_report` gain a deterministic way to restrict the build space (e.g. a seeded
   `random.Random(seed)` subset of `enumerate_builds`, or a cap parameter). The test path uses it;
   the CLI default keeps the full 14,400-build enumeration so the human-facing report stays
   exhaustive. Selection must be fully deterministic: same seed, same subset, same report.

   **(b) Compute the report once per module via a fixture and reuse it across asserts.**
   The file computes `run_report(seed=1, sample=8)` six separate times today. A module-scoped
   pytest fixture (or a keyed memo) collapses that to one. Care: `test_same_seed_same_report`
   exists to prove determinism — if the two in-process calls share one cached result, that half of
   the check becomes trivially true. Keep the check honest: either let that one test compute a
   second real report, or keep the subprocess comparison as the independent production (the
   subprocess already is a genuinely separate run). State which you chose in the report.

   **(c) Cache report output keyed by a data hash.**
   e.g. sha256 over `data.yaml` + the Lua sources, cached under a temp/scratch dir. Most machinery;
   only pick it if (a) and (b) do not fit.

2. Whichever option lands, the assertion surface must not shrink: the determinism assert still
   compares independently produced reports, `test_different_seed_changes_sample_not_formula_scores`
   still proves scores are seed-independent, the turn-stats and section-order tests still see a
   real report.

3. Slow-test ledger. `docs/state/slow-tests.md` does not exist — create it with the ledger
   convention from AgentFlow #1305 Phase 0: one row per test id with seconds, file, first seen,
   sha. First row is this test:

   | Test id | Seconds | File | First seen | SHA |
   |---|---|---|---|---|
   | tests/test_scrapyard_balance.py::test_same_seed_same_report_text_and_json | >1500 (timed out at cap; est. >3600) | tests/test_scrapyard_balance.py | 2026-12-05 | <base sha you branched from> |

   Add a short header explaining the convention so later rows can be appended. Record the
   post-fix measured seconds too (a second row or a note column is fine — keep it honest).

## 4. What NOT to do

- Do NOT delete, skip, or xfail `test_same_seed_same_report_text_and_json` or any other test in the
  file. Do not mark it `slow`/`e2e` to hide the cost.
- Do NOT weaken the determinism guarantee: same seed must still produce identical report text and
  JSON payload, and the subprocess CLI output must still match the in-process text.
- Do NOT change the CLI default behavior: `python -m studio.balance_check` with no new flags must
  still produce the full exhaustive report. Speedups belong behind explicit parameters or in the
  test path only.
- Do NOT branch from release #394 — branch from `main`. The release only needs the verify record.
- Do NOT add dependencies; stdlib only.
- Do NOT touch game data, Lua sources, or other test files.
- A weaker report for the CLI is not acceptable; a smaller sampled *test* report is, because the
  asserts only check determinism and shape, not completeness of the build space.

## 5. Verification

From the worktree, on the directive branch (branched from `main`):

```
uv run pytest tests/test_scrapyard_balance.py -x
```

- Report the real wall-clock time; target under ~5 minutes for the file.
- All tests in the file pass, including the determinism assert.
- CLI still works and stays deterministic:
  `uv run python -m studio.balance_check --seed 1 --sample 8 --game-dir games/chimera_scrapyard`
  exits 0; run twice, outputs identical. (If the sandbox cannot spawn the module command, run the
  equivalent through `uv run pytest` and say so honestly.)
- `git diff --stat` shows only the candidate files changed.

## Sandbox needs

- Exec(uv run pytest tests/test_scrapyard_balance.py -x)
- Exec(uv run pytest tests/test_scrapyard_balance.py)
- Exec(uv run python -m studio.balance_check --seed 1 --sample 8 --game-dir games/chimera_scrapyard)
- Exec(git diff --stat)
- Exec(git status -sb)

## Required from User

none. Review and merge are Robert's or an overseer's after the run.

## Rules for this run

- This run is NON-INTERACTIVE. A tool call that needs a confirmation is rejected and the run ends
  mid-task.
- ONE simple command per tool call; no `;`, `&&`, `||`, `|` chains and no redirects, except the
  verification commands as written.
- Work on a branch cut from `main`; never commit to main, never push main, never deploy.
- Do not install, download or fetch anything. Do not read outside the worktree. Scratch goes in
  `.devin-scratch/`.
- Keep the change surgical. If the real constraint turns out different from section 1 (e.g. the
  build count no longer matches), say so in the report rather than forcing the fix.
- Status row meanings: when every completion box is checked and the verification tails are in the
  report, set the row to **Review**. If you stop partway, set it to Blocked and write why.

## Completion criteria

- [ ] `uv run pytest tests/test_scrapyard_balance.py -x` passes with the real tail pasted and a
      reported wall-clock time under ~5 minutes.
- [ ] The determinism assert still compares independently produced report outputs (in-process vs
      subprocess at minimum) — say plainly how it stayed meaningful.
- [ ] `python -m studio.balance_check` default CLI still enumerates the full build space and is
      deterministic per seed.
- [ ] `docs/state/slow-tests.md` exists with the convention header and this test as the first row.
- [ ] Only `tests/test_scrapyard_balance.py`, `studio/balance_check.py`, and
      `docs/state/slow-tests.md` changed.
- [ ] Branch was cut from `main`, not from release #394.

## Report

Findings first: which option was chosen and why it is the minimal honest one; the real before/after
timings. Evidence second: real tails of the pytest run and the CLI determinism check, plus
`git diff --stat`. State plainly how the determinism check stayed meaningful and what the test no
longer covers (if anything). Recommended action: review and merge.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | any builder |
| Branch | - |
| Base branch | main |

**Status log**
- 2026-12-06 · dispatched-builder · none → Draft — filed from owner work order (mail #861443 + #861500): `test_same_seed_same_report_text_and_json` is ~2/3 of the Studio Python-stage cost (>60 min, DNF at a 1500 s cap vs ~28 min for the other 108 files); self-contained speedup, branch from main
<!-- queue:end -->

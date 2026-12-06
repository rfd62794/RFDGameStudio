# RFDGameStudio: make tests/test_scrapyard_balance.py fast - the same-seed report test costs ~60 min of a ~93 min suite

**Assignee:** devin. **Size:** S. **Depends on:** none. **Base: `main`** — NOT `release/scrapyard-playtest-fixes-1205` (#394 needs only its verify record, not this fix; if #399/main moves before merge, do not rebase).

## 1. Why this exists

Owner, 2026-12-06: "How do we make this not take as long?" Measured during the staged release-394 run (evidence in `C:\Users\cheat\Archive\2026-12-06\release-394-evidence`):

- The whole Studio Python stage: 108 files in 1677 s total — except `tests/test_scrapyard_balance.py`, which took 4319 s alone (~72 min for 22 tests, ~60% of the old single-run cost of ~93 min).
- Dominant single unit: `test_same_seed_same_report_text_and_json` — did not finish in a 1500 s cap (>25 min alone). It calls `bc.run_report(seed=1, sample=8, ...)` **twice in-process** plus a subprocess `python -m studio.balance_check --seed 1 --sample 8`.
- Cause (confirmed by reading `studio/balance_check.py`): the report scores **every legal build** (`itertools` product over the part space) and runs seeded greedy fights through the Lua sim per build. The new themed set bonuses (#358/#359 area) enlarged the legal-build space, so the enumeration grew.
- First slow-test-ledger entry under the owner's 12-06 rule (tests >5 s, files >30 s get ledgered).

Also worth a look while inside (secondary, non-blocking): a Linux Cloud Build (9b4a646b) hit exit 139 after passing a 5:00 faulthandler timeout inside `test_turn_stats_reported_for_fixed_seed`, stack in `studio/executor.py _to_lua/_to_python` — an earlier run of the same code finished, so it is intermittent. If your faster path makes the long Lua bridge runs shorter, the window shrinks; do NOT chase the segfault itself in this directive.

## 2. Scope

Speed up `tests/test_scrapyard_balance.py` (and only it — other balance tests are already seconds each) so the file completes in a small fraction of its current time, without losing the behaviour the suite guards:

- The determinism contract `same seed -> same report text and json` must still be exercised — that is the point of the test. Do not delete it, do not weaken it to a mock.
- `studio/balance_check.py`'s **full-enumeration CLI behaviour stays intact** for real use (`python -m studio.balance_check` keeps its current output and semantics; a caller may opt into sampling, but the default report must not silently change).
- Coverage of the scoring/fight path must still catch real regressions: the test path must still run real seeded fights through the real report code.

Pick from these levers (or better ones you find — justify the choice):

1. **Seeded sample in the test path.** Let `run_report` accept a `max_builds`/`build_sample` parameter that scores a seeded subset of the legal-build space instead of enumerating all of it. The test then uses a small sample (e.g. 64-256 builds, seeded) — still deterministic, still real fights, still same-seed-same-text. The CLI keeps full enumeration by default.
2. **Module-scoped fixture.** Run the report once per module (pytest fixture) and share it across the asserts that need it, instead of calling `run_report` twice in-process. Keep at least one second run somewhere so "same seed twice" is still checked — it can be the cheap sampled run.
3. **Data-hash cache.** Cache the report keyed by a hash of the input data (parts/set definitions) + params; identical inputs return the cached report. Only if it stays honest — no caching across different seeds or params.
4. **Subprocess coverage.** The subprocess CLI call currently costs a third full run; keep it (it tests the real CLI entry point) but point it at the sampled path or a smaller `--sample`.

Measure, don't guess: profile one `run_report(seed=1, sample=8)` first (cProfile or manual timing around the enumeration vs the fight loop) and put the numbers in your report. If the enumeration is not actually the hot spot, fix what is.

## 3. What NOT to do

- Do not rebase onto `release/scrapyard-playtest-fixes-1205` or touch that branch.
- Do not change `bc.run_report`'s default semantics, the CLI's default output, or any game data (parts, sets, bonuses).
- Do not mark the test `slow`/skip it, reduce the fight-count below what still exercises the scoring code, or weaken the determinism assertion.
- Do not touch `hosts/`, `games/chimera_scrapyard`, or goldens.
- Do not refactor `balance_check.py` beyond what the speedup needs — it is 622 lines at main (>= the 600-line architecture ratchet). Put any new logic in a new module (e.g. `studio/balance_sample.py`) and import it, or append exactly `size: studio/balance_check.py` to `docs/architecture/violations-baseline.txt`.
- Do not work around a sandbox refusal — name the command in the report.

## 4. Verification

- `uv run python --version` first (3.12 via uv).
- Before/after: `uv run pytest tests/test_scrapyard_balance.py --durations=10` — paste both tables into the report.
- The full file must pass with 0 failed and no new skips.
- Target: the file's total wall time down by at least ~80% (roughly under ~15 min for the whole file; the single big test under ~2-3 min). If a larger cut is safely possible, take it and say why.
- Pre-push hook will decide scope from your changed files; do not use `--no-verify`.

## 5. Rules for this run

- Work in the dispatched worktree on your branch; never the live checkout; Devin trailer on commits; push when done.
- `uv run` for everything Python.
- No force-push, no protected repos, no secrets, no personal paths.

## 6. Completion criteria

- `tests/test_scrapyard_balance.py` passes faster by the target cut with the determinism check intact.
- `python -m studio.balance_check` still produces the full report unchanged on default invocation.
- Report carries the before/after `--durations` tables and the profiling note.

## 7. Report

Include: the hot-spot measurement, the lever(s) chosen and why, before/after durations, the new file wall time, and whether the exit-139 intermittent segfault window plausibly shrank.

## Forbidden Actions

- force-push, history rewrite, deleting files, touching protected repos, secrets, editing live config, dispatching further agents, merging anything, touching the release branch.

## Required from User

- none

## Sandbox needs

- Exec(uv run python --version)
- Exec(uv run pytest)
- Exec(uv run python -m studio.balance_check)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | In progress |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-balance-test-speedup-directive |
| Base branch | main |
| Base commit | e8fda9cdec6177bb25e7598bbe113ccfa8b7a1bd |
| Head remote | rfd62794/rfdgamestudio |
| Model | swe-2-1-high |
| Kind | fix |

**Status log**
- 2026-12-06 · devin-laptop-overseer · none → Draft — slow-test ledger entry #1 (owner rule 12-06, mails #861443/#861500): test_scrapyard_balance.py = 4319 s of a ~93 min suite; dominant unit test_same_seed_same_report_text_and_json ~60 min (full legal-build enumeration via Lua sim, run 3x). Priority HIGH - cuts Studio full-suite time ~2/3.
- 2026-12-06 12:12 · devin-overseer (delegated) · Draft → Queued — under delegate.envelope
- 2026-12-06 12:12 · devin-overseer (delegated) · Queued → Approved — under delegate.band-normal, delegate.rate-limit
- 2026-12-06 12:30 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-balance-test-speedup-directive; lane=explicit; model=swe-2-1-high; perm=smart; persona=steady-builder; agent_id=01M966FJ8AVFCRCA2ZXJW6EKME
- 2026-12-06 12:31 · dispatcher · launched pid=12584; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-balance-test-speedup-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (3 declared need(s), repo-scoped only))
<!-- queue:end -->

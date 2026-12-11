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
| Status | Done |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-balance-test-speedup-directive |
| Base branch | main |
| Base commit | e8fda9cdec6177bb25e7598bbe113ccfa8b7a1bd |
| Head commit | 951a4a8f3d37e5b9615a66944e181de46208bd10 |
| Head remote | rfd62794/rfdgamestudio |
| Model | swe-2-1-high |
| Kind | fix |

**Status log**
- 2026-12-06 · devin-laptop-overseer · none → Draft — slow-test ledger entry #1 (owner rule 12-06, mails #861443/#861500): test_scrapyard_balance.py = 4319 s of a ~93 min suite; dominant unit test_same_seed_same_report_text_and_json ~60 min (full legal-build enumeration via Lua sim, run 3x). Priority HIGH - cuts Studio full-suite time ~2/3.
- 2026-12-06 12:12 · devin-overseer (delegated) · Draft → Queued — under delegate.envelope
- 2026-12-06 12:12 · devin-overseer (delegated) · Queued → Approved — under delegate.band-normal, delegate.rate-limit
- 2026-12-06 12:30 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-balance-test-speedup-directive; lane=explicit; model=swe-2-1-high; perm=smart; persona=steady-builder; agent_id=01M966FJ8AVFCRCA2ZXJW6EKME
- 2026-12-06 12:31 · dispatcher · launched pid=12584; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-balance-test-speedup-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (3 declared need(s), repo-scoped only))
- 2026-12-06 13:55 · devin · In progress → Review — Commit 295fc777 pushed. Lever: new studio/balance_sample.py provides a stable seeded 128-build subset for opt-in use; full six-part sets are pinned as report anchors. run_report/CLI accept build_sample/--build-sample, default None, so full enumeration remains the default. The subset seed is fixed independently of the report seed, preserving the existing guard that changing --seed changes fights but not formula_scores. tests/test_scrapyard_balance.py uses the sampled real report path plus a module-scoped seed-1 fixture; same-seed determinism still compares two in-process reports and the real subprocess CLI output. No game data/goldens/hosts changed; no skips or markers added. Hot spot measured before editing with a manual timing wrapper around one real run_report(seed=1, sample=8): total 388.64 s; run_fights 264.69 s across 1,480 fights (play_fight 264.66 s); score_builds 123.12 s, of which probe_stats was 122.60 s across 14,418 calls. So the fight loop was the larger cost, with build probing substantial; reducing the scored population cuts both because top/bottom fight selection scales with population size. Before: uv run pytest tests/test_scrapyard_balance.py --durations=10 1167.06s call test_same_seed_same_report_text_and_json 712.38s call test_different_seed_changes_sample_not_formula_scores 694.60s call test_turn_stats_reported_for_fixed_seed 421.36s call test_tool_changes_no_files 346.23s call test_report_has_all_sections_in_order 0.89s call test_raising_the_set_cap_in_data_fails_the_cap_check 0.70s call test_cli_exit_2_on_unreadable_data 0.55s call test_shipped_set_bonuses_are_inside_the_owner_caps 0.21s call test_ladders_read_the_shipped_zone_ladders 0.03s teardown test_same_seed_same_report_text_and_json 22 passed in 3345.67s (0:55:45) After: uv run pytest tests/test_scrapyard_balance.py --durations=10 77.37s call test_same_seed_same_report_text_and_json 11.12s setup test_same_seed_same_report_text_and_json 8.78s call test_tool_changes_no_files 8.64s call test_different_seed_changes_sample_not_formula_scores 0.74s call test_raising_the_set_cap_in_data_fails_the_cap_check 0.47s call test_cli_exit_2_on_unreadable_data 0.33s call test_shipped_set_bonuses_are_inside_the_owner_caps 0.12s setup test_raising_the_set_cap_in_data_fails_the_cap_check 0.11s call test_ladders_read_the_shipped_zone_ladders 0.11s setup test_formula_is_sqrt_of_damage_times_toughness 22 passed in 113.51s (0:01:53); same collected count (22), 0 failed, no skips. This is a 96.6% wall-time cut versus baseline. A prior post-change run of the same command finished in 54.15s and the pre-push affected-test hook passed 22/22 in 36.47s; laptop timing is variable, but every observed result is far below the ~15 minute target. Default CLI verification: uv run python -m studio.balance_check exited 0 without --build-sample and produced the full report (seed=1 sample=200; too-strong top_k=144, consistent with all 14,400 legal builds; formula-vs-fights builds=485 fights=2425). Sampling is only active when the new opt-in flag is passed, so default CLI semantics/output shape were not changed. Exit-139 window: plausibly shrank. The intermittent failure was inside Lua bridge conversion during long report runs; the test path now performs roughly 128 scored-build probes and at most about 60 sampled fights per report instead of 14,400 probes and 1,480 fights for sample=8, and the module fixture also reduces repeated report construction. The segfault itself was not chased, per scope. [origin] spent: devin 73 min est. n/a
- 2026-12-09 01:10 · devin-overseer (delegated) · Review → Blocked — head restamp bounce: branch advanced to 951a4a8 after the recorded head 295fc77; restamp-head verb is not on main yet, so Review->Blocked->Review re-records Head commit from the remote tip (robert-claude-laptop #868529); under delegate.envelope
- 2026-12-09 01:11 · devin-overseer (delegated) · Blocked → Review — restamped: Head commit re-recorded from remote tip 951a4a8f; GCP SAFE vr-01m9chwej3 + robert/grok APPROVEs are on this head; under delegate.envelope [origin] spent: devin 84 min est. n/a
- 2026-12-09 03:12 · agentflow-core · Review → Done — note: merge-gate: pr=#403 head=951a4a8f3d37e5b9615a66944e181de46208bd10 merge=786085cf57ff4d15bb32e3fb28454b1a0a0bb2fb evidence=C:/Users/cheat/AppData/Local/AgentFlow/personal-laptop/merge_log.jsonl@2026-12-09T03:11:41-05:00; path=merge; closed by agentflow-core
<!-- queue:end -->

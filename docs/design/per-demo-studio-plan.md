# Per-demo work in RFDGameStudio: plan

Date: 2026-12-20. Status: **proposal** (design and directives only; no code, test, config or ADR changed).
Owner decision (approved): ElderIchor is the name of the 3D engine/framework; the town is one demo among several; tests,
deploys, jobs and work are done **per demo** where possible. Sibling page in ElderIchor: `docs/design/per-demo-engine-plan.md`
(branch `docs/per-demo-engine-plan`), which also holds the AgentFlow follow-up. One owner, part time: reuse what exists.

Base read: `main` @ `89e7a68`. Every number below was measured on that checkout on 2026-12-20 unless marked "not verified".

## 1. What is already per demo (evidence)

| Piece | Where | Per demo? |
|---|---|---|
| Registry | `ts/src/games/<folder>/config.ts` (38 files: `gameId`, `order`, `status`, `arcadeSection`, `tags`; the glob collects 35 after its negative patterns), collected by a glob; `studio_mcp/demos/registry_files.py` mirrors it for Python | Yes, one file per demo; no second list |
| Build | `ts/vite.<id>.config.ts` (24) and `build:<id>` scripts in `ts/package.json` | Yes for the 24 that have one |
| Docs | `docs/demos/<id>/` (43 folders, e.g. `shoal`: DIRECTION, ROADMAP, SCOPE, SIM_EXPORT) | Yes |
| Publish | `publishing/games.yaml` (11 rows: slug, channel, `build_dir`, `source_dir`, `version_file`); `scripts/publish.py <game_id>` is a dry run unless `--execute` | Yes |
| Test selection on a feature branch | `scripts/affected_tests.py` + `tests/affected_map.json` (`game_dirs`: `games/*`, `ts/src/games/*`); import graphs for Python and TypeScript (`py_graph`, `ts_graph`) | Yes. Measured: `ts/src/games/shoal/App.tsx` selects 14 pytest + 85 vitest files, not the suite (128 `test_*.py` files matched by the map's `python_test_globs`, one more outside them, and 356 `test_*.ts` files) |
| Python markers | `pyproject.toml` per-game markers; `uv run pytest -m shoal` (AGENTS.md line 115) | Yes |
| Shared-code use | computed, not declared: `affected_tests.py` follows imports | Yes (principle 2 already holds) |

## 2. The gaps (evidence)

1. **Engine code is always FULL.** `full_triggers` in `tests/affected_map.json` holds `ts/src/engine/**`, `engine/**`,
   `ts/src/foundation/**`. Measured by running the selector with that one trigger removed (`--map`): `ts/src/engine/kit/shoalCore/genome.ts`
   would select **3** vitest files, `kit/plots.ts` **1**, `shared/persistence.ts` **78**, `shared/seededRandom.ts` **127**,
   `engine/types.ts` **117**; today each is FULL. The kit folder is the part that is ElderIchor engine code crossing into the studio (ADR-025,
   `docs/ENGINE_KIT_PROVENANCE_SHOAL_CORE.md`), and it is small and tested.
2. **One hidden test.** `ts/tests/test_kit_private_terms.ts` reads the whole `ts/src/engine/kit/` folder, so no import edge
   leads to it. Narrowing the trigger without a map row would silently skip it.
3. **Merge verification is always FULL** (`docs/AFFECTED_TESTS.md` lines 45-47 and 104-115; `scripts/check.ps1 -MergeCheck`). A one-demo change
   waits for the whole suite before merge. The owner's 2026-12-19 rule, as quoted in ElderIchor PR #432, is that scoped merges are approved
   for all repos with the full suite moved to after the merge; this repo has no such mode.
4. **Per-demo version is declared but empty.** All 10 in-repo rows of `publishing/games.yaml` name `ts/src/games/<id>/VERSION`; **none exists** (the 11th row,
   `voiddrift`, points at `C:\Github\VoidDrift`). One `VERSION` exists in the whole games tree (`ts/src/games/voiddrift/VERSION`, referenced by no row). Only 5 of 38 games have a
   `CHANGELOG.md`.
5. **Publish rows and the registry disagree.** Two of the 11 rows (`brewfield`, `chimera_wilds`) name games the registry no longer collects (measured with `registry_files.registry_games`); `docs/demos/` has a folder for all 11. A join check would have shown both.
6. **No rollback story.** `docs/PUBLISHING.md` and `docs/PUBLISHING_CONTRACT.md` contain no mention of rollback; `scripts/publish.py` (45 lines) pushes whatever is built.
7. **Targets are not declared.** ADR-032 says each game declares its targets; `grep targets: ts/src/games/*/config.ts` finds none. (Left alone here: it is ADR-032's job, not this plan's.)
8. **No work scope in the harness** (see the ElderIchor page, section 6): claims and verify requests are per repo.

Principle check: principles 1 to 5 hold as written. No principle is wrong for this repo. Principle 1 is **already met**
by `config.ts` plus `publishing/games.yaml`; the plan adds no manifest file, only a join check (step S2).

## 3. Target

- **Manifest = what exists.** A demo is its `config.ts` (identity, status), its `publishing/games.yaml` row (where it ships), its `VERSION` and
  `CHANGELOG.md` (version), and its `docs/demos/<id>/` folder. A read-only check joins them by game id and reports what is missing. No new source of truth.
- **Shared code is computed.** The selector's import graph decides which demos an engine change reaches. The hand-kept lists stay as short as today
  (`game_always_tests`, `full_triggers`).
- **Test scope.** Inside one demo: that demo's tests (today's rule). Engine kit file: the tests that import it, plus the folder-level guard.
  Unknown, config, dependency, selector: FULL (unchanged). Main after merge: FULL (unchanged).
- **Ship is per demo, with a version gate.** `scripts/publish.py <id> --execute` refuses without a version, a new version, and a changelog entry; rollback is
  "rebuild the previous tag and push it again", written down.
- **Merge check (later, needs owner yes).** A scoped merge check for a one-demo diff, labelled as scoped, with the full suite after the merge.

## 4. Steps, smallest useful first

| # | Directive | What | Depends on |
|---|---|---|---|
| S1 | `Engine_Kit_Selected_By_Imports_Directive.md` | `ts/src/engine/kit/**` leaves the FULL triggers; a map row keeps the folder guard. **Shortens the wait** for every kit change | none |
| S2 | `Demo_Manifest_Join_Check_Directive.md` | One read-only check joining config, publish row, version, changelog, docs; known gaps frozen in a baseline so only new gaps fail | none (S3 uses it) |
| S3 | `Per_Demo_Version_Publish_Gate_Directive.md` | Version file, changelog entry and new-version rule enforced in `scripts/publish.py`; rollback written down; pilot demo `shoal` | S2 |
| S4 | `Scoped_Merge_Check_Directive.md` | `check.ps1 -ScopedMerge`: selector-sized merge check, never labelled as full; full suite after merge on `main` | owner confirmation of the 2026-12-19 rule for this repo; AgentFlow follow-up (ElderIchor page, section 6) to be accepted by the merge command |

Not dependent on ElderIchor's lane PRs or AgentFlow #1651: the studio already has its own selector and publish script.
Related, not blocking: S4 is the studio counterpart of ElderIchor's landed demo fast lane (`docs/process/demo-fast-lane.md`, which also moved the full suite after the merge) and its merge acceptance needs the AgentFlow work from #1651's family. #1651 is a
directive PR (docs only), so that code does not exist yet.

## 5. What stays shared, and why

- `engine/**` (Lua), `ts/src/engine/*.ts` top level (`types.ts`, `loader.ts`, `runtime.ts`, `executor.ts`, `ui_*`), `ts/src/foundation/**`: contracts every demo loads; one
  edit can break all, so FULL stays until a measured, reviewed widening (S1's report lists the numbers for `shared/**`).
- `ts/vite.*.config.*`, `package.json`, lockfiles, `pyproject.toml`, `conftest.py`, the selector and map, hooks: test and build config; FULL stays.
- `docs/adr/`: permanent (ADR-016). Nothing here edits an ADR.
- Hosts (`hosts/`), `packages/itch_publisher`, `studio_mcp/`: tooling shared by all demos.
- The `publishing/games.yaml` file itself is shared (one file, 11 rows); two agents can still work on two demos at once because a row edit is a few lines. No split is proposed.

## 6. Names

New things say ElderIchor; prose next; folders later; live names (domains, server, database, queue key) last, behind aliases. In this repo, nothing needs a
rename for this plan. **Open conflict, not settled here:** ADR-025 (crossing checklist item 7) says code crosses from ElderIchor into `ts/src/engine/kit/` and `packages/kit3d/` and ElderIchor
then imports the studio's copy; ADR-034 says ElderIchor stays private and the studio public. The owner's decision names ElderIchor as the engine. Where the 3D kit physically lives
(`packages/kit3d/` does not exist on `main`) is the owner's call; every step above works either way because the selector only needs the engine's path globs.

## 7. Order and risk notes

S1 first (no dependency, shortest wait). S2 and S3 are small and independent of S1. S4 last because it changes merge policy. Each directive is one PR. If S1's selector change
under-selects (a test reads a kit file by a route the graph cannot see), the fix is a map row, never a wider skip; the S1 report must list every kit consumer it found by text.

## 8. Not verified

- Not run: the full pytest or vitest suites, `check.ps1` (no PowerShell in this sandbox), any publish, any build.
- Selected-test counts came from `scripts/affected_tests.py --stdin --json` with a temporary map in the scratchpad; the numbers are file counts, not test counts.
- The 2026-12-19 owner rule is quoted from ElderIchor PR #432 and AgentFlow's directive text, not read from the owner's own message.

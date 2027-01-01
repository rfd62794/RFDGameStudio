# Directive: Engine kit files are selected by imports, not by the FULL trigger (per-demo plan S1)

**Assignee:** devin. **Size:** S. **Status:** Draft. Not queued, not dispatched.

Plan: `docs/design/per-demo-studio-plan.md` (section 2 gap 1 and 2, section 4 step S1). Owner decision (approved, 2026-12-20): ElderIchor is the 3D engine and the demos are
tested and shipped per demo where possible. Depends on: nothing (no ElderIchor PR, no AgentFlow change).

## Why this exists

`tests/affected_map.json` `full_triggers` holds `ts/src/engine/**`, so any edit to the engine kit folder (`ts/src/engine/kit/`, the part that crossed from ElderIchor under ADR-025:
`plots.ts` and `shoalCore/`) runs the full suite on a feature-branch push. Measured on `main` @ `89e7a68` with that single trigger removed (`python scripts/affected_tests.py --stdin --json --map <copy>`):
`ts/src/engine/kit/shoalCore/genome.ts` selects 3 vitest files (`test_kit_shoalCore_core.ts`, `_bundle.ts`, `_golden.ts`) and `ts/src/engine/kit/plots.ts` selects 1 (`test_kit_plots.ts`); 0 pytest. The selector's import graph already finds them.
One test has no import edge: `ts/tests/test_kit_private_terms.ts` reads the whole kit folder, so dropping the trigger alone would skip it.

## Scope

In: `tests/affected_map.json`, `tests/test_affected_tests.py`, `docs/AFFECTED_TESTS.md`. Out: everything else, including `scripts/affected_tests.py` (no selector code change is needed or allowed).

## The work

1. In `tests/affected_map.json` `full_triggers`, replace the one entry `ts/src/engine/**` with the entries for everything under it except `kit`: `ts/src/engine/*.ts`, `ts/src/engine/*.tsx`,
   and `ts/src/engine/<dir>/**` for each existing sibling folder (`artGen`, `creatureArt`, `diagnostics`, `paperDoll`, `playtest`, `schemas`, `shared`, `tuning`; re-list the folders with `ls ts/src/engine` first). A new
   top-level engine folder added later must still be FULL, so also add a test (step 3) that fails when a folder under `ts/src/engine` other than `kit` is matched by no trigger.
2. Add a map row `{"match": "ts/src/engine/kit/**", "vitest": ["ts/tests/test_kit_private_terms.ts"]}` so every kit edit also runs the folder guard.
3. Tests in `tests/test_affected_tests.py` (use its existing fixture style): `ts/src/engine/kit/shoalCore/genome.ts` is selective and its vitest list contains the three shoalCore tests and `test_kit_private_terms.ts`; `ts/src/engine/kit/plots.ts` is selective and contains `test_kit_plots.ts` and `test_kit_private_terms.ts`;
   `ts/src/engine/types.ts`, `ts/src/engine/shared/seededRandom.ts` and `ts/src/engine/runtime.ts` stay FULL; a made-up `ts/src/engine/newfolder/x.ts` is FULL; a kit file deleted is FULL (existing rule, assert it still holds).
4. `docs/AFFECTED_TESTS.md`: one short paragraph under "When it runs everything" saying the kit folder is selected by imports plus the folder guard, and why.
5. In the report, list for each kit file the vitest files selected, and every test whose text names a kit path (`grep -rn "engine/kit" ts/tests tests ts/vite*.ts`); if one is not in the selection, add a map row for it rather than widening.

## What NOT to do

- Do not remove or narrow any other trigger (`engine/**` Lua, `ts/src/foundation/**`, `ts/vite.*.config.*`, `package.json`, lockfiles, the selector, the map's own path). Do not touch `ts/src/engine/shared/**` here: its selection (78 to 127 files) is a later, separate decision.
- Never run fewer tests on doubt: a kit file the graph cannot place stays FULL through the existing "unmapped" rule. No test is skipped or deleted. Do not change merge-to-main or `-MergeCheck` behaviour.
- Do not rename anything to ElderIchor in this PR.

## Verification and reporting

- `uv run pytest tests/test_affected_tests.py -q` green, plus `uv run pytest tests/test_registry_files.py -q`.
- `cd ts && npx vitest run tests/test_kit_private_terms.ts tests/test_kit_plots.ts tests/test_kit_shoalCore_core.ts tests/test_kit_shoalCore_bundle.ts tests/test_kit_shoalCore_golden.ts` green (the commands `scripts/check.ps1` itself runs for a selective set, from inside `ts/`).
- Provoke the case and paste the output tail: `echo ts/src/engine/kit/shoalCore/genome.ts | uv run python scripts/affected_tests.py --stdin --json` shows `selective` with the four files; the same for `ts/src/engine/types.ts` shows `full`.
- Completion: the tests above pass with 0 failed and no new skips; the report lists the files changed, the kit-consumer search result, and what was not run (the full suite, `check.ps1`).

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/affected_tests.py)
- Exec(cd ts && npx vitest run)

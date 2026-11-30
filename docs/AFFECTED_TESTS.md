# Affected tests

The rule: pushing a feature branch runs only the tests your change can affect.
The full suite still runs on pushes to `main` and before any merge. Nothing
here ever runs fewer tests than it should: when it is unsure, it runs everything.

## How it works

`scripts/affected_tests.py` looks at the files your branch changed
(`git diff` from where it left `origin/main`) and picks tests:

- A changed test file runs itself.
- A changed Python module runs every test that imports it, directly or through
  other modules. Same for TypeScript files and the tests under `ts/tests`.
- A file under `games/<name>/` or `ts/src/games/<name>/` runs every test whose
  filename or text mentions `<name>`.
- A row in `tests/affected_map.json` can name tests for a file by hand.
- A test that names a changed file's path in its text also counts.
- Docs-only changes run nothing, as before.

`scripts/check.ps1 -Affected` does the run, and `.githooks/pre-push` turns it on
for feature branches. Pushes to `main`, multi-branch pushes, `-Full`,
`-MergeCheck` and `CHECK_FULL=1` always run the full suite. `--no-verify` is never used.

## When it runs everything

- A changed file nothing can place ("unmapped").
- Shared engine code (`engine/`, `ts/src/engine/`, `ts/src/foundation/`).
- Test config: `pytest.ini`, `conftest.py`, `pyproject.toml`, vitest/vite config, `tsconfig`.
- Dependencies: `uv.lock`, `package.json`, `package-lock.json`, `Cargo.toml`, `Cargo.lock`.
- The selector, the map, `check.ps1` and the hooks themselves.
- Zero tests selected while code changed, a deleted code file, or a broken map.

Failures work as before: any non-zero exit blocks the push, 0 failed, no new skips.

## See what it will do

    python scripts/affected_tests.py --explain      # reason per changed file
    python scripts/affected_tests.py --json         # machine output
    python scripts/affected_tests.py --working-tree # include uncommitted files
    python scripts/affected_tests.py --diff A B     # any two revisions

Exit codes: 0 selective, 10 full, 20 nothing to run, 1 error (treated as full).

## Add a map row

If a file keeps landing in "unmapped" (so every push runs full), add a row to
`tests/affected_map.json`:

    {"match": "data/prices.csv", "pytest": ["tests/test_prices.py"]}
    {"match": "ts/tests/golden/creature/**", "vitest": ["ts/tests/test_creature_golden_snapshots.ts"]}
    {"match": "tools/risky/**", "full": true}

`match` is a path pattern (`*` inside a folder, `**` across folders). `pytest`
and `vitest` take file patterns, `cargo` takes package names. Changing the map
runs the full suite once, on purpose.

## Force full

    .\scripts\check.ps1 -Full        # or -MergeCheck
    $env:CHECK_FULL = "1"            # makes the hook run full
    python scripts/affected_tests.py --full

## Files loaded by pattern, not by import

Vite code often loads files with `import.meta.glob('./*/config.ts')` or
`import x from './data.yaml?raw'`. The selector follows both. It expands each
glob to the real files, so a change to `ts/src/games/ledger/config.ts` selects
every test that imports `registry.ts` (the arcade manifest tests, for one). A
`?raw` import counts as a normal import. If a loader's glob is built at run time
and cannot be read, every file under that loader's folder runs the full suite.

Changing anything under `games/<name>/` or `ts/src/games/<name>/` also runs the
all-games scanner tests listed under `game_always_tests` in the map.
Per-game `ts/vite.*.config.ts` files count as test config (full).
Renames count both the old and the new path.

## Where full really runs

"Full before merge" is enforced only where a script runs it:

- A push to `main` runs the full suite (pre-push hook).
- A local merge commit made while on `main` runs `scripts/check.ps1 -MergeCheck`
  (`.githooks/pre-merge-commit`).
- `$env:CHECK_FULL = "1"` makes any push run full.
- `scripts/check.ps1 -MergeCheck` is the documented merge-verification command.

A server-side merge (the GitHub button, `gh pr merge`) runs no local hook. It is
covered only if whoever merges runs `scripts/check.ps1 -MergeCheck` first.
Recommended: the laptop overseer and any merge actor run `-MergeCheck` on the
branch (or on the merge result) before merging.

If the selector fails, prints something unreadable, or picks no Python or
TypeScript test, `check.ps1` runs the full suite.

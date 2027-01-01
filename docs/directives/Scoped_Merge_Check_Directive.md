# Directive: A scoped merge check for a one-demo diff, with the full suite after the merge (per-demo plan S4)

**Assignee:** devin. **Size:** M. **Status:** Draft. **Needs the owner's yes in this row before it is queued.** Not queued, not dispatched.

Plan: `docs/design/per-demo-studio-plan.md` (section 2 gap 3, step S4). Depends on: owner confirmation that the 2026-12-19 rule (scoped merges approved for all repos, full suite after the merge; quoted in ElderIchor PR #432 and not read by this author from the owner) applies to this repo;
S1 merged is helpful, not required. The merge command that would accept the result is AgentFlow's (follow-up in the ElderIchor plan page, section 6); until that exists nothing consumes this output.

## Why this exists

`docs/AFFECTED_TESTS.md` (lines 45-47, 104-115): `-MergeCheck` always runs the full suite, so a one-demo diff (for example only `ts/src/games/shoal/**`, measured: 14 pytest and 85 vitest files from a 129 plus 356 file suite) waits for everything before merge.
The selector (`scripts/affected_tests.py`) already says when a diff is small and safe: exit 0 selective, 10 full, 20 none, anything else full.

## Scope

In: `scripts/check.ps1`, `tests/test_affected_tests.py` (text assertions about the script, as the existing hook test does at line 650), `docs/AFFECTED_TESTS.md`. Out: the selector, the map, the hooks (`.githooks/*`), every game.

## The work

1. `scripts/check.ps1`: new switch `-ScopedMerge`. It runs the same selection as `-Affected` (own-base resolution included) against the merge result's base. Selective: run only the selected pytest and vitest files and finish with the line `SCOPED PASS (not a full pass): <n> pytest, <m> vitest file(s)` (the selector's `--json` carries no base field); never the line `All checks passed`. Full, none-with-code-changes, selector error, unparseable output, zero selected files: run the full suite exactly as `-MergeCheck` does (fail closed). Docs-only (exit 20): exit 0 with `SCOPED PASS (docs only)`.
2. `-ScopedMerge` combined with `-Full`, `-MergeCheck` or `CHECK_FULL=1` means full (the stronger flag wins). `-MergeCheck` itself is unchanged.
3. Only a diff whose every changed path is under one `games/<name>/` or `ts/src/games/<name>/` (plus docs) may be scoped; a second demo, any shared path or a kit file (S1) makes it full. Implement it in the script by reading the selector's `--json` output (`--explain` reasons list the game rule) rather than re-implementing the rule; if the JSON does not carry enough to tell, stop and write what is missing in the report.
4. `docs/AFFECTED_TESTS.md`: the new mode, the exact last lines, and "the full suite still runs on every push to `main`" (unchanged hook).
5. Tests: the script text contains the switch and both last lines and never prints the full-pass line on the scoped path; the precedence rule; docs say the same.

## What NOT to do

- Do not change what a push to `main` or `-MergeCheck` runs; do not make `-ScopedMerge` the default anywhere; do not edit the hooks; do not weaken the selector.
- A scoped result must never be printable as a full one: no shared last line, no shared exit text.
- Do not claim it works: PowerShell is not available in the authoring sandbox, so say in the report whether `check.ps1` was run, and on what.

## Verification and reporting

- `uv run pytest tests/test_affected_tests.py -q` green. On a machine with PowerShell: `.\scripts\check.ps1 -ScopedMerge` on a branch touching only one demo, and on one touching `ts/src/engine/types.ts` (must run full); paste both output tails.
- Report: files changed, the two outputs or the statement that they were not run, and the open question of who calls `-ScopedMerge` (the merge command, not this repo).

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/affected_tests.py)

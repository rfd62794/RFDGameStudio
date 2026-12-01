# Directive: check.ps1 fails when a stage's tool does not run

## Why this exists

2026-11-30, observed live on the selector push `50d2817a` (robert-claude-laptop
#831837): the pre-push hook ran orphaned with no console attached. The Python
stage passed (2090 passed, 12 skipped), then `npx.ps1` threw
`SetConsoleWindowTitle` inside the shim — the TypeScript type check **never
ran** — and `scripts/check.ps1` still printed `All checks passed` and exited 0.
A hook that can report green while a stage's tool did not execute is a false
pass: the exact failure mode the harness exists to prevent.

## The defect

`Invoke-Step` (scripts/check.ps1) runs `& $Command` then checks
`$LASTEXITCODE`. When the command is a PowerShell shim (`npx.ps1`,
`uvx.ps1`, …) that **throws** inside the script rather than exiting, no process
exit code is produced — `$LASTEXITCODE` stays unset or retains the previous
step's 0 — so the throw is invisible to the check and the stage is marked
passed. Same hole: a missing executable or a wrapper that dies before spawning
the tool.

## The work

Make `Invoke-Step` fail closed whenever the step's command did not produce a
clean exit code:

- A thrown script error / non-zero-terminating exception inside the step counts
  as that step FAILING (catch it, print the error, exit non-zero) — never a
  pass. Ensure `$Error`/exceptions inside `& $Command` cannot be swallowed;
  force terminating behaviour for the step body (e.g. run the scriptblock with
  `$ErrorActionPreference = 'Stop'` semantics, or detect
  `$LASTEXITCODE -eq $null` after the call and treat it as failure).
- A missing tool (command not found / shim failed to spawn the process) counts
  as FAILED, not skipped.
- A step that produced no exit code at all is FAILED — silence is never green.
- Keep today's behaviour for real exit codes: 0 passes, non-zero fails at the
  first failing stage with the existing `FAILED: <name> (exit N)` shape.
- The selector/fail-closed logic above Invoke-Step is untouched — this slice is
  the Invoke-Step boundary only.

## Tests

`tests/test_check_ps1.py` (or the existing hook/check test file — extend it):
- a step whose script throws mid-run (simulate the npx.ps1 console-throw shape)
  → check.ps1 exits non-zero and does not print `All checks passed`;
- a step whose command is missing → non-zero;
- a normal failing step → non-zero at the first failure (existing behaviour
  pinned);
- all steps clean → exit 0 with the passed line.
If driving check.ps1 from pytest is impractical, a PowerShell-side test script
asserting the same four cases is acceptable — say which and why.

## What NOT to do

- No changes to `affected_tests.py`, `hook_scope.py`, the stage list, or which
  stages run when — Invoke-Step/exit semantics only.
- No swallowing of real tool output; the failure print must still show what
  died.
- No widening of `## Sandbox needs`.

## Verification and reporting

- `uv run pytest <the test file>` green.
- Prove the real case once by hand if you can: invoke `Invoke-Step` semantics
  with a shim that throws (or describe the equivalent test harness you added).
- Report: files changed, test counts, and the before/after behaviour of a
  throwing step.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python)
- Exec(powershell -NoProfile -File scripts/check.ps1)
- Exec(git status)
- Exec(git diff)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | main |

**Status log**
- 2026-11-30 21:38 · devin-laptop-overseer (delegated) · Draft → Queued — devin-laptop-overseer · queued per robert-claude-laptop #831837: check.ps1 false-passed when npx.ps1 threw without a console (Invoke-Step reads which stays unset on a shim throw). Scoped to the Invoke-Step boundary + tests; grants declared (uv + powershell -File + git).; under delegate.envelope; under delegate.envelope
<!-- queue:end -->

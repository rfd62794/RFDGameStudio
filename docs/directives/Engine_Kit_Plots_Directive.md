# Engine kit, step 1: hex plot geometry with a vitest test and a private-terms guard (Size S)

**Depends on:** the commit that adds `ts/src/engine/kit/plots.ts` and `ts/tests/_kit_source/plots.node.txt`. It is on branch `kit/step1-source`, not on main, so this run must be dispatched with `kit/step1-source` as its base branch. If either file is missing when you start, STOP and write why in the Status row. Do not search for it and do not recreate it.

**Read first:** `ts/src/engine/kit/plots.ts`, `ts/tests/_kit_source/plots.node.txt`, `ts/tests/test_engine_systems_doc.ts` (the repo shape for a file-reading test), `ts/vite.config.ts` (the `test` block).

## 1. Why this exists

The owner approved (2026-11-28) moving engine files into this repo as a small shared kit under `ts/src/engine/kit/`. The first file is `plots.ts` (hex plot geometry, ported from the author's own private project). Its source and its original test are already committed:

- `ts/src/engine/kit/plots.ts` (74 lines) exports `Off`, `PlotShape`, `hexPlot` and `openGates`. It has no imports.
- `ts/tests/_kit_source/plots.node.txt` (114 lines) is the original test in `node:test` style: 8 tests, 43 `assert.*` call sites. The `.txt` name keeps every runner and `tsc` from picking it up. On 2026-11-28 it passed 8 of 8 under Node 22 against the committed source.

So the kit has no test the repo runs, and nothing stops a private-project term from entering the folder later.

## 2. Scope

In order:

1. New `ts/tests/test_kit_plots.ts` <!-- new: ts/tests/test_kit_plots.ts -->: the original test converted to vitest.
2. New `ts/tests/test_kit_private_terms.ts` <!-- new: ts/tests/test_kit_private_terms.ts -->: the guard.
3. `ts/tests/_kit_source/plots.node.txt` stays where it is (see 3.3).

## 3. The work

### 3.1 Convert the test

Copy the whole of `ts/tests/_kit_source/plots.node.txt` into `ts/tests/test_kit_plots.ts` and change only the runner and assertion syntax:

- Replace the two `node:` imports with `import { describe, it, expect } from 'vitest';`.
- Import from `'../src/engine/kit/plots'`.
- Put `// @vitest-environment node` on the first line.
- Wrap the 8 tests in one `describe('engine kit: plots', () => { ... })`. Keep all 8 test names word for word. Keep the helpers `parity`, `dist`, `key` and `setOf` unchanged. Keep every loop and every fixture value.
- Map each assertion one to one, keeping the message string where there is one:

| Original | vitest |
|---|---|
| `assert.equal(a, b, msg)` | `expect(a, msg).toBe(b)` |
| `assert.deepEqual(a, b, msg)` | `expect(a, msg).toStrictEqual(b)` |
| `assert.notEqual(a, b, msg)` | `expect(a, msg).not.toBe(b)` |
| `assert.ok(x, msg)` | `expect(x, msg).toBeTruthy()` |
| `assert.throws(fn, RangeError, msg)` | `expect(fn, msg).toThrow(RangeError)` |

The result has exactly 43 `expect(` call sites. If an assertion fails against the committed source, the conversion is wrong or the source differs: do not change an expected value and do not change `plots.ts`. STOP and report.

### 3.2 The guard test

`ts/tests/test_kit_private_terms.ts` holds a short list of private-project terms. They are stored base64 encoded so this public repo does not spell them out. Do not decode them into any file, comment, test name, commit message or report. Use exactly these values:

```ts
// @vitest-environment node
//
// Engine kit boundary: no file under ts/src/engine/kit/ may mention a term
// from a private project. The patterns are base64 encoded so that this file
// does not spell them out.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const KIT_DIR = resolve(__dirname, '..', 'src', 'engine', 'kit');

const decode = (value: string): string => Buffer.from(value, 'base64').toString('utf8');

// [encoded regular expression, flags]
const PATTERNS: ReadonlyArray<readonly [string, string]> = [
  ['Yml0W1xzXy1dP2NyYWZ0', 'i'],
  ['c3BhY2V0aW1l', 'i'],
  ['c3RkYg==', 'i'],
  ['bGFuZHNbXHNfLV0/b2ZbXHNfLV0/aG9wZQ==', 'i'],
  ['XGJsb2hcYg==', 'i'],
  ['KD88IVthLXpdKWJjbA==', 'i'],
  ['KD88PVthLXowLTlfXSlCY2w=', ''],
];

// encoded strings the patterns must catch
const MUST_MATCH: readonly string[] = [
  'Qml0Q3JhZnQ=',
  'Yml0X2NyYWZ0',
  'U3BhY2V0aW1lREI=',
  'dGhlIHN0ZGIgbW9kdWxl',
  'TGFuZHMgb2YgSG9wZQ==',
  'YSBMb0ggaXRlbQ==',
  'QmNsVGhpbmc=',
  'Y29uc3QgQkNMX1ggPSAx',
  'bXlCY2xUaGluZw==',
];

// ordinary words the patterns must leave alone
const MUST_NOT_MATCH: readonly string[] = ['subclass', 'tabCls', 'SubClass', 'aloha', 'hexPlot', 'odd-r offset'];
```

Then add:

- A recursive file walk of `KIT_DIR` (`readdirSync` with `withFileTypes`), returning every file of any extension.
- `matches(text)`: returns the indexes of the patterns that match `text`, building each with `new RegExp(decode(source), flags)`.
- Test 1: the file list, as forward-slash paths relative to `KIT_DIR`, contains `plots.ts` (so the guard can never pass on an empty folder).
- Test 2: collect one string per offence, `"<relative path>:<line number> pattern <index>"`, scanning each line of each file and also the relative path itself (line number 0). `expect(offences).toStrictEqual([])`. Never print the matched text.
- Test 3: every `MUST_MATCH` entry, decoded, gives at least one match.
- Test 4: every `MUST_NOT_MATCH` entry gives no match.

If Test 2 fails on the committed `plots.ts`, STOP and report the offence string. Do not edit a pattern to make it pass.

### 3.3 Leave the source copy

The sandbox denies file deletion, and a denied call ends the run. Do not delete, move, rename or empty `ts/tests/_kit_source/plots.node.txt`, and do not try. Say in the report that it remains and can be removed after review.

## 4. What NOT to do

- Do not change `ts/src/engine/kit/plots.ts`: not behaviour, names, comments or formatting.
- Do not add other files to the kit, and do not add an `index.ts`.
- Do not wire the kit into any game, registry or arcade page.
- Do not add dependencies. Do not edit `ts/package.json`, the lockfile, `ts/tsconfig.json`, `ts/vite.config.ts`, `scripts/check.ps1`, `scripts/hook_scope.py` or `.githooks/*`.
- Do not edit `docs/ENGINE_SYSTEMS.md`; it covers `ts/src/engine/shared/` only.
- Do not skip, delete or loosen any existing test.

## 5. Verification

These are the TypeScript stage of `scripts/check.ps1` (what the pre-push hook runs for a change under `ts/` and `docs/`; `scripts/hook_scope.py` classifies it as `python=0 typescript=1`). `ts/src/games/game-metadata.json` is a gitignored generated file that the dispatcher copies into the worktree. If the arcade tests fail because it is missing, STOP and say so; do not generate or hand-write it.

Run before changing anything (baseline), and again after the change:

```text
cd ts && npx tsc --noEmit
cd ts && npx vitest run --retry=2 --exclude tests/test_shoal_y8_integration.ts
cd ts && npx vitest run --retry=2 tests/test_shoal_y8_integration.ts
```

The build test runs on its own because it rebuilds a dist folder that other tests read.

Measured on the base branch on 2026-11-28 (through the pre-push hook): `tsc` clean; first vitest command `Test Files  311 passed | 1 skipped (312)` and `Tests  2980 passed | 30 skipped (3010)`; build test `Test Files  1 passed (1)` and `Tests  16 passed (16)`. With the two new files the first command should report 313 passed files and 2992 passed tests.

Focused run, after the change:

```text
cd ts && npx vitest run test_kit_plots.ts test_kit_private_terms.ts
```

Expected: `tsc` exits 0. The focused run reports 2 files and 12 tests passed (8 plot tests, 4 guard tests). Both full commands report zero failed tests, and the after-change totals are the baseline plus 2 files and 12 tests. Zero failures is required: if the baseline already has a failure, set the Status row to Blocked and paste it.

## Sandbox needs

- Exec(cd ts && npx tsc --noEmit)
- Exec(cd ts && npx vitest run --retry=2 --exclude tests/test_shoal_y8_integration.ts)
- Exec(cd ts && npx vitest run --retry=2 tests/test_shoal_y8_integration.ts)
- Exec(cd ts && npx vitest run test_kit_plots.ts test_kit_private_terms.ts)
- Exec(git status -sb)
- Exec(git diff --stat)

## Forbidden Actions

- Committing to or pushing main; deploying; installing or fetching anything; reading outside the worktree; touching protected repos; editing `archive/`, `docs/children.json` or the snapshot fixtures under `tests/fixtures/`; naming a private repository, private path or private project history in any file or commit message.

## Required from User

none.

## 6. Rules for this run

- This run is NON-INTERACTIVE. A tool call that needs a confirmation is rejected and the run ends mid-task.
- ONE simple command per tool call. No `;`, `&&`, `||`, `|` chains and no redirects, with the single exception of the verification lines exactly as written above. Use Read, Glob and Grep, not `ls` or `cat`.
- Never use `git -C`, `git -c`, `git --git-dir` or `git --work-tree`. Run git with the worktree as the working directory.
- Do not install, download or fetch anything. Do not read outside this worktree. Do not search or hunt for a missing file: STOP and write why in the Status row.
- Work stays on your `directive/<slug>` branch; commit there. Do not run `git merge origin/main`. Never commit to main, never merge, never deploy.
- Do not create scratch or debug files in the repo; use `.devin-scratch/` if you need one. Do not delete any file.
- No absolute paths in any file you write. New files use CRLF line endings.
- If a tool call is genuinely blocked, stop and write why in the Status row. Do not try another way around it.
- When every Completion criteria box is checked and the verification tails are in the log line, set the Status row to **Review**. Never set it to Done. If you stop partway, set it to Blocked and write why.

## 7. Completion criteria

- [ ] `ts/tests/test_kit_plots.ts` exists with the same 8 test names and 43 `expect(` call sites, and passes.
- [ ] `ts/tests/test_kit_private_terms.ts` exists, its 4 tests pass, and no private term is spelled out in it.
- [ ] `cd ts && npx tsc --noEmit` exits 0.
- [ ] Both full vitest commands report zero failures (real tails pasted).
- [ ] `ts/src/engine/kit/plots.ts` is unchanged from the base branch.
- [ ] The source copy under `ts/tests/_kit_source/` is untouched and the report says it remains.
- [ ] `git diff --stat` shows only the two new test files.
- [ ] Status row set to Review with a one-line log entry.

## 8. Report

Findings first: whether both tests were added, whether any assertion or guard check failed, and that the source copy under `ts/tests/_kit_source/` remains (deletion is not allowed in the sandbox). Evidence second: the baseline and after-change totals, and the real tails of `tsc`, the focused run and both full commands. Say plainly that the Python stage of `scripts/check.ps1` was not run by this directive. Recommended action: review, then merge.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Superseded |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-engine-kit-plots-directive |
| Base branch | kit/step1-source |
| Base commit | f3fa94a9b96f9e5502c5edf6b50793d6660eda9a |
| Head commit | 2dcb1f53bdd217f89975e4bf148415dd0060a7ab |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-28 12:49 · robert-claude-laptop · none → Queued — Robert 11-28: approve all recommendations (kit step 1)
- 2026-11-28 12:50 · robert-claude-laptop · Queued → Approved
- 2026-11-28 12:53 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-engine-kit-plots-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8HMKZ4D9WR91ZMK6X7PKNTH
- 2026-11-28 13:01 · robert-claude-laptop · In progress → Blocked — Setup was cut off by the overseer's 400s command limit before Devin launched; no run process existed. Requeue.
- 2026-11-28 13:01 · robert-claude-laptop · Blocked → Queued — Requeue after cut-off setup
- 2026-11-28 13:02 · robert-claude-laptop · Queued → Approved
- 2026-11-28 13:03 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-engine-kit-plots-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8HN6J9JWGRJ0F71NNRMKEVN
- 2026-11-28 13:09 · robert-claude-laptop · In progress → Blocked — 11-28 13:08: setup stopped by the session for low laptop memory before Devin launched; no run process. Requeue when memory allows.
- 2026-11-28 14:00 · robert-claude-laptop · Blocked → Queued — Requeue: slow resume after cleanup
- 2026-11-28 14:00 · robert-claude-laptop · Queued → Approved
- 2026-11-28 14:00 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-engine-kit-plots-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8HRFY73V12ETNCS0VBSZVFJ
- 2026-11-28 14:07 · dispatcher · launched pid=1036; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-engine-kit-plots-directive; resynced: merged kit/step1-source into directive/rfdgamestudio-engine-kit-plots-directive (3 commit(s), clean); provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (6 declared need(s); 4 external))
- 2026-11-28 14:26 · devin · In progress → Review — Added ts/tests/test_kit_plots.ts (8 tests, 43 expect() sites) and ts/tests/test_kit_private_terms.ts (4 tests); zero failures; tsc clean; vitest 313 files/2999 passed (baseline +2 files/+12 tests); shoal y8 16/16; plots.ts untouched; _kit_source/plots.node.txt remains (deletion not allowed in sandbox). Python stage of check.ps1 not run by this directive. [origin] spent: devin 18 min est. n/a
- 2026-12-31 22:21 · devin-overseer (delegated) · Review → Superseded — superseded_by: commit:bd3700a86bc062242cd7dfbbff64830bd5921dd1 (verified: bd3700a86bc062242cd7dfbbff64830bd5921dd1 on origin/main); under delegate.envelope - note: PR #439 closed 2027-01-01: head bd3700a8 is ancestor of main; all deliverables on main via later merge
<!-- queue:end -->

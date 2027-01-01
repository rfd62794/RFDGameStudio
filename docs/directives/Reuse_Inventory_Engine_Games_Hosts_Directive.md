# Reuse inventory: engine, games, hosts (read-only) → docs/reuse/INVENTORY-ENGINE-GAMES-HOSTS-2026-12-05.md (Size M)

**Depends on:** none. Read-only inventory; it changes no source file.

**Read first:** `docs/reuse/FINDINGS-2026-12-03.md` (first-pass duplication scan, already on this branch), `docs/reuse/EXAMPLES-INVENTORY-2026-12-03.md` (agy's examples/ pass — its table format is the one to copy), `docs/reuse/scan_duplicates.py` (the scanner the first pass used), `docs/adr/ADR-037-reuse-first-studio-standard.md`, `docs/adr/ADR-014-shared-engine-modules-default.md`, `docs/adr/ADR-025-shared-core-many-hosts.md`, `docs/adr/ADR-034-convert-slowly.md`, `docs/ENGINE_KIT_PROVENANCE.md` (the kit records) and `AGENTS.md` §"Two code surfaces".

## 1. Why this exists

ADR-037 makes reuse the studio's default posture and ADR-014 makes the shared engine layer first-class, but nobody has inventoried what is actually shared versus re-implemented across the live surfaces. Two passes already exist: `docs/reuse/FINDINGS-2026-12-03.md` (raw scan + six ordered extraction leads) and `docs/reuse/EXAMPLES-INVENTORY-2026-12-03.md` (the `examples/` surface, complete). The remaining gap is the live code: `engine/`, `games/`, `hosts/`, `ts/src/engine/`, `ts/src/games/`, `ts/src/ui/`, `packages/` — the surfaces a new game actually consumes. Without the combined inventory every new feature re-answers "does this exist already" from scratch.

## 2. Scope

Write ONE new file: `docs/reuse/INVENTORY-ENGINE-GAMES-HOSTS-2026-12-05.md`.

Sections, in this order:

1. **Shared surface as it stands.** A table listing every reusable unit under `engine/` (Lua: `framework/`, `primitives/`, `systems/`, `ui/`), `hosts/` (core Rust modules, miyoo), `ts/src/engine/` (`shared/`, `kit/`, `artGen/`), `ts/src/ui/components/`, and `packages/kit3d/`. One row per module/folder entry, columns: `Unit`, `Kind` (engine primitive / system / kit / host / ui), `Entry point`, `Consumers` (comma-separated game ids under `games/` or `ts/src/games/` found by grepping imports — write `none yet` when zero), `Seeded` (yes/no/n/a), `License note` (studio-authored unless evidence says otherwise).
2. **Duplication candidates.** Table of same-job code re-implemented in 2+ live places, columns: `Candidate`, `Copies found` (paths), `Consumer count`, `Tests?`, `Verdict` (`use shared as is` / `adapt` / `extract` / `leave`). Fold in the six ordered leads from `docs/reuse/FINDINGS-2026-12-03.md` §"Order of work" — verify each against current main and mark `confirmed`, `stale`, or `landed` (some may already be fixed by the merges of 2026-12-03/04 — e.g. the seeded-random single-copy guard `ts/tests/test_seeded_random_single_copy.ts` and harvest PRs #378-#388).
3. **Three best extractions.** Following `EXAMPLES-INVENTORY` §2's format: contract, target home (per ADR-025 layer), and named real consumers. Only candidates with 2+ real current consumers qualify (ADR-014).
4. **Fold-in.** A short section summarizing the examples/ findings (reuse `EXAMPLES-INVENTORY` §2's three best extractions verbatim as the cross-surface top candidates) and noting the ElderIchor surface is another lane's job (do not scan it).
5. **Not read.** Honest list of files you could not read, matching the prior docs' format.

## 3. The work

1. Enumerate the shared units with Glob/Read (`engine/**/*.lua`, `ts/src/engine/**/*`, `ts/src/ui/components/**/*`, `packages/kit3d/**/*`, `hosts/**/*.{rs,lua,py}`). Consumers come from Grep only — `import.*<unit>` in `games/`/`ts/src/games/` — never guessed.
2. For duplication candidates: verify each FINDINGS lead with Read (do not trust the doc), then run targeted greps for the same job under different names (canvas input/resize handlers, audio context init, copy_table/clamp in Lua, formatTime, modal shells). `docs/reuse/scan_duplicates.py` may be run read-only for a fresh scan: `uv run python docs/reuse/scan_duplicates.py` — paste its tail counts into your Status row. Its output is leads, not verdicts.
3. Fill every column from evidence. `none yet` is a valid honest cell.
4. Licenses: mark `studio-authored` only where the file is clearly studio code; anything carrying a copyright/SPDX header gets noted verbatim; AI-Studio lineage (from `EXAMPLES-INVENTORY`'s lineage notes) marked `AI Studio origin - confirm before extraction`.

## 4. What NOT to do

- Do not edit, move, rename or create any file under `engine/`, `games/`, `hosts/`, `ts/`, `packages/`, `studio/`, `studio_mcp/`. The ONLY new file is `docs/reuse/INVENTORY-ENGINE-GAMES-HOSTS-2026-12-05.md`.
- Do not scan `examples/`, `intake/`, `_check/`, `archive/` (already inventoried or dead code), `studio/`, `studio_mcp/` (tooling, out of scope), or any path outside this repo (ElderIchor is another lane's job).
- Do not fix or refactor anything you find — list it. Extraction is later work with its own directives.
- Do not touch the private-terms guard: never decode the patterns in `ts/tests/test_kit_private_terms.ts` into any file, comment, test name, or report.
- Do not run builds, servers, deploy scripts, or `npm install`.

## 5. Verification

- `uv run pytest tests/test_engine_kit_provenance.py -q` (if present; else any tests matching `*kit*`) — docs-only change must not break them; paste the tail.
- Self-check: every repo-relative path cited in the new doc exists (spot-check at least the 10 most load-bearing paths with Read/Glob; cite the checks in the log line).
- `git status --short` shows only `docs/reuse/INVENTORY-ENGINE-GAMES-HOSTS-2026-12-05.md` as your change (the two prior docs and the directive file itself are pre-existing commits on this branch — they are not yours to commit or touch).

## 6. Rules for this run

- This run is NON-INTERACTIVE. A tool call that needs a confirmation is rejected and the run ends mid-task.
- ONE simple command per tool call. No `;`, `&&`, `||`, `|` chains and no redirects. Use Read, Glob and Grep, not `ls`/`cat`. Git commands run in the worktree as the working directory; never use `git -C`.
- Do not install, download or fetch anything. Do not read outside this worktree. If a path is missing or a quoted line differs from the file, STOP and write why in the Status row.
- Do not run `git merge origin/main`. Never commit to main, never push, never deploy. Work stays on your `directive/<slug>` branch; commit there. Only Robert merges.
- Do not create scratch or debug files in the repo; use `.devin-scratch/` if you need one. Deleting files is not permitted.
- No absolute paths inside this repo in any file you write; use repo-relative paths. New files use CRLF to match the repo.
- Do not search, glob, or hunt beyond what this directive names. If something expected is missing, write it in the doc's "Not read" section or the Status row.
- When every Completion criteria box is checked, set the Status row to **Review**. Never set it to Done. If you stop partway, set it to Blocked and write why.

## Completion criteria

- [ ] `docs/reuse/INVENTORY-ENGINE-GAMES-HOSTS-2026-12-05.md` exists with all five sections; every table cell filled from evidence or marked `none yet`.
- [ ] The six FINDINGS leads are each re-verified against current main and marked confirmed/stale/landed.
- [ ] At least three extraction candidates each with 2+ named real consumers.
- [ ] No file outside `docs/reuse/` changed; verification tails in the log line.
- [ ] Status row set to Review with a one-line log entry.

## Report

Findings first: counts of shared units, confirmed duplicates, and the extraction shortlist. Evidence second: the scan tail and your path spot-checks. Recommended action: review, merge.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Review |
| Assigned to | devin |
| Branch | feat/reuse-inventory |
| Base branch | origin/main |
| Base commit | cbfb81dab6eb1a58062ad7a9a59f4105793e020e |
| Head commit | 779743e6 |

**Status log**
- 2026-12-05 19:22 · devin · Queued → Review — docs/reuse/INVENTORY-ENGINE-GAMES-HOSTS-2026-12-05.md landed (5 sections, all cells filled); six FINDINGS leads re-verified (5 confirmed, 1 landed); scoped pytest tail: 8 passed tests/test_shared_lua_primitives.py in 0.38s (tests/test_engine_kit_provenance.py absent on main; `-k kit` collects 0; full collection needs ts/node_modules — npm install forbidden); 40+ cited paths spot-checked OK; git status clean except the new doc
<!-- queue:end -->

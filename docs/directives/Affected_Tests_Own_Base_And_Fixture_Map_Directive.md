# Directive: Affected-tests selection uses the branch's own base, plus save-fixture map rows

**Assignee:** devin. **Size:** M. **Status:** Draft.

Robert's narrow-testing standard (#826903, `docs/NARROW_TESTING.md` on AgentFlow main), slice 1 of 4.
This is the RFDGameStudio half; slices 2–4 are AgentFlow harness work that follows after this lands.

## Why this exists

Measured 2026-11-30: `data/scrapyard-dialogue` @`d44dc4dc` pushed broad — 50 changed files against
`origin/main` (the whole scrapyard chain is not on main), FULL because two save fixtures map to nothing.
Against its real base `integration/scrapyard-demo` the same branch is 3 files → selective. The push ran
the broad set and was stopped when the laptop ran low on memory. Merge-to-main full suite is unchanged
and stays unchanged.

## Scope

In: `scripts/affected_tests.py`, `tests/test_affected_tests.py`, `tests/affected_map.json`,
`.githooks/pre-push`, `scripts/check.ps1`, `docs/AFFECTED_TESTS.md`. Out: everything else — no changes
to permissions, sandbox grants, the merge path, or any other repo's selector. The full suite still runs
on pushes to `main`, `-MergeCheck`, `-Full`, `CHECK_FULL=1`, and whenever the selector fails closed.

## The work

1. **Own-base resolution in `affected_tests.py`.** Today `changed_files()` defaults the base to
   `merge-base(head, origin/main)`. Add a resolution step that runs before that default:
   - Candidates, gathered cheaply: (a) `git config branch.<name>.merge` when it names a remote branch
     (e.g. `data/scrapyard-dialogue` tracks `refs/heads/integration/scrapyard-demo`); (b) the `Base branch`
     field of the queue block whose `Branch` row equals the pushed branch name, read from
     `docs/directives/*.md` at `origin/main`; (c) `origin/main` itself, always.
   - A candidate verifies when it resolves on the remote (`git ls-remote origin <ref>` or the fetched
     `origin/<ref>`) AND `git merge-base <head> <candidate>` succeeds and is not `<head>` itself.
   - Among verified candidates pick the one whose merge-base is NEWEST (closest fork point — the
     tightest honest diff). On a tie prefer a declared candidate (a)/(b) over `origin/main`.
   - `--base`/`--diff` overrides keep working exactly as today. Any resolution error falls back to
     `origin/main`; the selector failing still makes `check.ps1` run FULL (fail closed, never less).
2. **Map rows for the save fixtures** in `tests/affected_map.json` `rows`: the fixture files under
   `tests/fixtures/save/` (today `scrapyard/record/v1.save`, `scrapyard/run/v1.save`, and the v2/v3
   record samples on the integration branch) select `tests/test_chimera_scrapyard_record.py` plus
   `tests/test_framework_core.py` (the save-framework tests). Before writing the row, grep the
   integration branch for which test files actually read `tests/fixtures/save/**` and name those;
   `test_chimera_scrapyard_record.py` is the known consumer of `record/v*.save` — confirm `run/v1.save`'s
   consumer the same way and say what you found in the report.
3. **Call sites.** `.githooks/pre-push` computes its own `merge-base origin/main` for its file
   collection — route it through the same resolution (or document why its narrower remote_sha diff
   already covers the case). `scripts/check.ps1 -Affected` calls the selector with `--head`; make sure
   the new resolution actually reaches that path (the hook env may need the branch name passed).
4. **Tests** in `tests/test_affected_tests.py`: a branch whose `branch.<name>.merge` points at a pushed
   integration ref selects from that base (the dialogue case: 3 files, not 50); a queue-block `Base
   branch` is honoured for a `directive/*` branch; an unresolvable or non-ancestor candidate falls back
   to `origin/main`; `--base` still wins; the save-fixture rows select the named pytest files.
5. **Docs.** Update `docs/AFFECTED_TESTS.md`: the base-resolution order, what "verified" means, and
   that merge-to-main still runs full.

## What NOT to do

- Never run fewer tests than the change can reach; when unsure, FULL (existing rule, unchanged).
- No change to merge-to-main behaviour, `-MergeCheck`, protected paths, or the FULL triggers list.
- No `## Sandbox needs` expansion beyond what is declared below; no auto-granting test commands.
- Do not push `data/scrapyard-dialogue` or merge anything; this is selector + map + docs work on `main`.

## Verification and reporting

- `uv run pytest tests/test_affected_tests.py` green, plus the neighbouring selector tests.
- Provoke the real case: with `data/scrapyard-dialogue` fetched, show the selector picking the
  integration base and listing the game's tests (paste the real output tail).
- Report: files changed, the resolution order as implemented, test counts, and the fixture-consumer
  finding for `run/v1.save`.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/affected_tests.py)
- Exec(cd ts && npx vitest run)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | In progress |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-affected-tests-own-base-and-fixtu-b566de |
| Base branch | main |
| Base commit | 908a1ce2f68cab9dbc67ca7e8e5a764e92038e92 |

**Status log**
- 2026-11-30 12:38 · devin-overseer (delegated) · none → Draft — Narrow-testing slice 1 per Robert #826903: own-base affected selection + save-fixture map rows. Base main.; under delegate.envelope
- 2026-11-30 12:38 · devin-overseer (delegated) · Draft → Queued — Queued per Robert #826903 narrow-testing slice 1 (start when memory allows). Base main.; under delegate.envelope
- 2026-11-30 12:39 · devin-overseer (delegated) · Queued → Approved — lint override: cited-path warnings expected: tests/test_chimera_scrapyard_record.py and the v2/v3 save fixtures live on integration/scrapyard-demo, not main - the directive names them as consumers to verify, which is the point of the map-row work; under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-11-30 12:39 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-affected-tests-own-base-and-fixtu-b566de; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8PRMWKG4Y0T4S8W2TSADFPJ
- 2026-11-30 12:49 · dispatcher · launched pid=27668; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-affected-tests-own-base-and-fixtu-b566de; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (3 declared need(s); 1 external))
<!-- queue:end -->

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

## Findings — fix-run (independent review of `11d55a8b`)

1. **`_candidate_rev` accepts an unpushed local branch as a fetched base (fail-open).**
   `scripts/affected_tests.py` tries `origin/{name}` then bare `name`; a local
   `integration/...` branch that was never pushed (or is ahead of its remote)
   can supply a base that excludes real changes → under-testing. Restrict the
   fallback to remote-tracking revs only (require the configured remote's ref;
   never a bare local name). Relatedly, `_tracking_base` reads
   `branch.<name>.merge` but ignores `branch.<name>.remote` — a branch tracking
   `upstream/x` gets resolved against `origin/x`. Honour the configured remote.
   Add tests: a misleading local branch of the same name; a non-origin remote.
2. **The queue-resolution test does not isolate candidate (b).**
   `tests/test_affected_tests.py` creates `directive/queue-demo` via
   `checkout -qb ... origin/integration/demo`; with `branch.autoSetupMerge`
   (default true) that installs upstream tracking, so candidate (a) can supply
   the same base — the test passes even if queue parsing is broken. Use
   `checkout --no-track` (or unset `branch.*.merge` and assert it is absent)
   before calling `resolve_base`.
3. **"Newest merge-base" is commit timestamp, not ancestry — and declared
   bases should win over `origin/main`.** The slice's point is "the branch's
   own pushed/verified base when it has one"; weighing `_commit_ts` ahead of
   `declared` lets main's merge-base beat a declared base whenever its
   timestamp is newer, which can under-select. Make the policy explicit:
   verified declared candidates (a)/(b) preferred over `origin/main`; pick the
   newest verified candidate within a class; keep fail-closed FULL. Add
   deterministic tests (newer main vs older declared base, newer declared
   base, timestamp inversion, declared/main tie).

Verified by the reviewer/controller: the `tests/fixtures/save/**` map row names
real consumers — `test_chimera_scrapyard_record.py` (integration) reads
`record/v1-v3.save` + `run/v1.save`; `test_miyoo_scrapyard_screen.py`
(pocket-play / save-and-continue bases) reads `run/v1.save`;
`test_framework_core.py` is the save-framework test (names it defensively —
erring wide is the fail-safe direction). 62 selector tests pass at head.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/affected_tests.py)
- Exec(cd ts && npx vitest run)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Done |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-affected-tests-own-base-and-fixtu-b566de |
| Base branch | main |
| Base commit | 908a1ce2f68cab9dbc67ca7e8e5a764e92038e92 |
| Head commit | f171656c674f8d04b36a87bc2304b5574bc5de21 |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-30 12:38 · devin-overseer (delegated) · none → Draft — Narrow-testing slice 1 per Robert #826903: own-base affected selection + save-fixture map rows. Base main.; under delegate.envelope
- 2026-11-30 12:38 · devin-overseer (delegated) · Draft → Queued — Queued per Robert #826903 narrow-testing slice 1 (start when memory allows). Base main.; under delegate.envelope
- 2026-11-30 12:39 · devin-overseer (delegated) · Queued → Approved — lint override: cited-path warnings expected: tests/test_chimera_scrapyard_record.py and the v2/v3 save fixtures live on integration/scrapyard-demo, not main - the directive names them as consumers to verify, which is the point of the map-row work; under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-11-30 12:39 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-affected-tests-own-base-and-fixtu-b566de; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8PRMWKG4Y0T4S8W2TSADFPJ
- 2026-11-30 12:49 · dispatcher · launched pid=27668; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-affected-tests-own-base-and-fixtu-b566de; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (3 declared need(s); 1 external))
- 2026-11-30 13:18 · devin · In progress → Review — Head 11d55a8b on directive/rfdgamestudio-affected-tests-own-base-and-fixtu-b566de (pushed; pre-push ran FULL - changed files are all full triggers). Own-base resolution implemented in affected_tests.py::resolve_base: candidates (a) branch.<name>.merge tracked remote branch, (b) queue-block Base branch row matching the pushed branch read from docs/directives/*.md at origin/main, (c) origin/main always; a candidate verifies when it resolves to a fetched rev AND merge-base succeeds AND is not head itself; newest merge-base wins, declared candidates beat origin/main on ties; any error falls back to merge-base origin/main; --base/--diff/--stdin bypass resolution. New --branch flag; pre-push passes the pushed branch name through new check.ps1 -AffectedBranch -> --branch. Hook's own file collection deliberately left on remote_sha/merge-base-origin/main (it only decides docs-only skip + stage scoping; wider errs toward more) - documented in hook comment. Map row tests/fixtures/save/** -> test_chimera_scrapyard_record.py + test_framework_core.py + test_miyoo_scrapyard_screen.py. Fixture-consumer finding: on integration/scrapyard-demo, test_chimera_scrapyard_record.py reads record/v1+v2+v3.save; NO pytest file on that branch reads run/v1.save - its real consumer is test_miyoo_scrapyard_screen.py's frozen-samples walk (FIXTURES/kind glob) which lives on the save-and-continue / docs-scrapyard-save base, so it is named in the row for when it lands. Caveat found while provoking the real case: in this clone, data/scrapyard-dialogue tracks refs/heads/data/scrapyard-dialogue (itself), not refs/heads/integration/scrapyard-demo as the directive's example assumed - so on this clone candidate (a) self-excludes (merge-base == head) and the branch falls back to origin/main unless a queue block or changed tracking config names the integration base; verified mechanism works by running --head origin/data/scrapyard-dialogue --branch integration/scrapyard-demo: selector diffed the integration base and listed exactly the 3 dialogue-branch files (dialogue.yaml, lore.yaml, test_chimera_scrapyard_dialogue.py). Tests: tests/test_affected_tests.py 62 passed (7 new own-base/rows tests incl. fixture-repo reproduction of the 3-not-50 case), +hook_scope+framework_core 131 total; push full suite: 1197 pytest passed 12 skipped, 2987+16 vitest passed. Refused command during run (probe only, worked around by design): git config --get branch.data/scrapyard-dialogue.merge. [origin] spent: devin 29 min est. n/a
- 2026-11-30 18:43 · devin-laptop-overseer (delegated) · Review → Blocked — devin-laptop-overseer · CHANGES-NEEDED @11d55a8b (independent review): 3 findings written into the directive's Findings section on main - (1) _candidate_rev local-branch fallback is fail-open/under-testing + branch.<name>.remote ignored; (2) queue test does not isolate candidate (b) under autoSetupMerge; (3) timestamp-first ordering lets origin/main beat a declared base - declared must win. Map row verified: record.py+miyoo screen are real fixture consumers. 62 selector tests pass.; under delegate.envelope; under delegate.envelope
- 2026-11-30 18:44 · devin-laptop-overseer (delegated) · Blocked → Queued — devin-laptop-overseer · requeue for fix-run on same branch directive/rfdgamestudio-affected-tests-own-base-and-fixtu-b566de @11d55a8b, base main. Directive carries the 3 findings (remote-only bases + honour branch.<name>.remote; --no-track isolation; declared-bases-win policy + deterministic tests).; under delegate.requeue; under delegate.requeue
- 2026-11-30 18:44 · devin-laptop-overseer (delegated) · Queued → Approved — devin-laptop-overseer · lint override none needed: base main, fix-run on the same branch @11d55a8b; findings section on main carries the spec. Sandbox needs unchanged (3 declared Exec grants); under delegate.band-normal; under delegate.band-normal, delegate.rate-limit
- 2026-11-30 18:45 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-affected-tests-own-base-and-fixtu-b566de; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8QDK28SE8GFFTJAHTZSW5RS
- 2026-11-30 18:58 · dispatcher · launched pid=32140; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-affected-tests-own-base-and-fixtu-b566de; resynced: merged main into directive/rfdgamestudio-affected-tests-own-base-and-fixtu-b566de (27 commit(s), clean); provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (3 declared need(s); 1 external))
- 2026-11-30 19:34 · devin · In progress → Review — Fix-run @f171656c on directive/rfdgamestudio-affected-tests-own-base-and-fixtu-b566de (pushed; pre-push ran FULL: 1203 pytest passed/0 failed, 2994+16 vitest passed/0 failed). All 3 review findings fixed. (1) _candidate_rev now resolves ONLY refs/remotes/<remote>/<name> - never a bare local branch; _tracking_base honours branch.<name>.remote (default origin); queue-declared and main candidates resolve via origin. (2) queue test uses checkout --no-track and asserts branch.*.merge absent, isolating candidate (b). (3) ordering policy explicit: verified declared candidates (a)/(b) always beat origin/main; within a class the newest fork point wins by ancestry depth (descendant beats ancestor via merge-base --is-ancestor), unrelated fork points compare by commit timestamp. New tests: misleading local branch (unpushed local tip force-moved over feature work, remote ref deleted -> falls back to main), non-origin remote (upstream honoured; origin/x not substituted), declared-wins-over-newer-main, newest-declared, timestamp-inversion (ancestry beats newer ts), declared/main tie via merge head. 68 selector tests green (was 62). Real case provoked: head data/scrapyard-dialogue (local tip beb9a609, ahead of pushed d44dc4dc) resolves to its tracked remote d44dc4dc -> 1-file diff vs 47 against origin/main merge-base 63a2d476; head origin/directive/...-ec8622 resolves to queue-declared directive/scrapyard-pocket-play 3be90e56 beating main merge-base 3f608453. data/scrapyard-dialogue@d44dc4dc itself now falls back to main by design: its tip merged into integration/scrapyard-demo so both tracked and integration candidates self-exclude (merge-base==head); queue block names the directive branch, not it. Docs updated for remote-only verification + ordering. [origin] spent: devin 64 min est. n/a
- 2026-12-01 03:17 · agentflow-tick · Review → Blocked — pre-check: no commits beyond main
- 2026-12-01 03:57 · agentflow-tick · Blocked → Review — already merged at f171656c674f8d04b36a87bc2304b5574bc5de21
- 2026-12-01 16:13 · devin-home-overseer (delegated) · Review → Done — note: scout verified exact head f171656c is merged in PR #314 and ancestor of origin/main eaf54acf; under delegate.done_if_merged
<!-- queue:end -->

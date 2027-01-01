# Directive: A demo publishes only with a new version and a changelog entry; rollback written down (per-demo plan S3)

**Assignee:** devin. **Size:** S. **Status:** Draft. Not queued, not dispatched.

Plan: `docs/design/per-demo-studio-plan.md` (section 2 gaps 4 and 6, step S3). Depends on: S2 merged (`Demo_Manifest_Join_Check_Directive.md`: `studio_mcp/demos/manifest.py` and its baseline). Pilot demo: `shoal`.

## Why this exists

`scripts/publish.py` (45 lines) validates `game-metadata.json` and calls `publish_to_itch`; it never looks at a version. `publishing/games.yaml` names `ts/src/games/shoal/VERSION` and the file does not exist; `studio_mcp/game_metadata.py` falls back to `0.1.0`
when there is no `VERSION` (`docs/PUBLISHING_CONTRACT.md`, `version` row). `ts/src/games/shoal/CHANGELOG.md` exists but its headings are dates, not versions. `docs/PUBLISHING.md` has no word on rollback. So a demo can be pushed twice with the same version and nobody can say what to restore.

## Scope

In: `studio/publish_validator.py`, `scripts/publish.py`, `tests/test_publish_validator.py`, `docs/PUBLISHING.md`, NEW `ts/src/games/shoal/VERSION`, `ts/src/games/shoal/CHANGELOG.md` (one version line added to the newest entry), `tests/demo_manifest_baseline.json` (remove the shoal `no-version-file` line). Out: every other game, `packages/itch_publisher`, `studio_mcp/publishing.py`.

## The work

1. `ts/src/games/shoal/VERSION`: the value of `deployed_version` for `shoal` if the generated `ts/src/games/game-metadata.json` records one (generate it as `scripts/check.ps1` does; do not commit it), otherwise `0.1.0`. Say which in the report. Add the version to the newest `CHANGELOG.md` heading as `## <date> - v<version>`; no other changelog edit.
2. `studio/publish_validator.py`: new `validate_publish_version(game_id, games_yaml=None, root=None)` raising `PublishValidationError` when the row's `version_file` (resolved the way the publisher does: `_resolve_entry_paths` in `packages/itch_publisher/src/itch_publisher/config.py`; reuse it, do not copy it) is missing or not `MAJOR.MINOR.PATCH`; when the version equals the recorded `deployed_version` in the generated metadata; or when the game's `CHANGELOG.md` has no heading containing `v<version>`. A row whose `version_file` is outside the repo (`C:\...`) is skipped and says so.
3. `scripts/publish.py`: call it before `publish_to_itch` only when `--execute` is given (dry run still prints the command and also prints the version check result). Exit 1 with the message on failure.
4. `docs/PUBLISHING.md`: the rule, and the rollback in plain words: after a real push, tag the commit as `<game_id>/v<version>`; to roll back, check out the previous tag in a worktree, build with `npm run build:<game_id>` from `ts/`, and publish it with `scripts/publish.py <game_id> --execute`. The old version differs from the recorded one, so the gate passes it; a version lower than the recorded one prints `lower than deployed: rollback?` and still passes. State plainly that this path has not been run.
5. Tests: missing `VERSION`; bad format; equal to `deployed_version`; changelog lacks the heading; all good passes; external path skipped; dry run still returns 0 with a missing version; a lower version passes with the rollback warning.

## What NOT to do

- Do not run `scripts/publish.py --execute`, `butler`, or any network call; do not create a git tag; do not edit another game's files or `games.yaml`; do not bump any version beyond the pilot. Do not touch `ts/src/games/voiddrift/VERSION`.
- The gate must not make a docs-only or non-publish change fail: it runs only inside `publish.py --execute`.

## Verification and reporting

- `uv run pytest tests/test_publish_validator.py tests/test_demo_manifest.py -q` green; `uv run python scripts/publish.py shoal` (dry run, no `--execute`; needs the generated `ts/src/games/game-metadata.json`, made the way stage 1 of `scripts/check.ps1` makes it) prints the command and the version check result: `version unchanged: bump before --execute` when `VERSION` equals the recorded `deployed_version` (expected when step 1 took that value), `version ok` otherwise. If the dry run cannot run here, say so.
- Report: the value chosen for `VERSION` and why, files changed, what was not run (real publish, rollback drill, full suite).

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/publish.py shoal)

# Directive: Studio scene kit, part 2 (speed tools)

**Read first:** `Studio_Scene_Kit_Tools_Directive.md` (part 1, run it first), the short-story design and
`docs/design/scrapyard_mvp/scenes.yaml`, and `hosts/core/src/host.rs` / `app.rs` for developer mode.

## Why this exists

The owner (2026-11-30) approved faster tools ("go"). Today every word or picture change costs a Docker build, story
mistakes show up only on the device, and fight difficulty is guessed. Developer mode (`--dev`) already reloads
content when the reload file changes.

## Scope

New files under `tools/scenekit/` and their tests only (the test file is `tests/test_scenekit_speed.py`, created
by this directive). No change to `hosts/`, `games/` or screen scripts.

## The work

1. **Live sync** (`scenekit sync`): send only changed content files of a developer-mode package to the handheld and
   touch the reload file. Looks first and changes nothing without `--apply`; never deletes. Device address from
   `-DeviceHost` or `RFD_MIYOO_HOST`, module path from `RFD_MIYOO_MODULE` (`MiyooDevice.psm1`:
   `Connect-MiyooShell -DeviceHost x -TelnetPort 23`, `Invoke-MiyooCommand $shell line -TimeoutSec n` returning
   `{Output, Status}`, `Send-MiyooPackage $shell dir` which verifies by md5 and removes nothing). Never print the
   address. Test with a fake shell; the controller tests on the device.
2. **Install** (`scenekit/miyoo_install.ps1`): part 1 already ships this script — verify it against this spec and
   extend it in place for any gap; never write a second install script. It must refuse while the game runs
   (`Test-MiyooAppRunning`); show free space, installed file count and save files (the save folder may not exist:
   say none). With `-Apply`: copy the app and the saves to `/mnt/SDCARD/rfd-backup/<name>-before-<MMdd-HHmm>`,
   `sync`, compare md5 listings, then send the package. `-SavesOut` copies each save to the PC through `base64` and
   checks md5. Same address rules.
3. **Script check** (`scenekit check`): unknown actor, part, prop, backdrop, position, motion or effect; more than 3
   lines or a line over the wrap budget (an argument, default 32 — approved text may run longer, so the budget is
   data, not a hardcoded 32); a fight naming no foe; picture memory (decoded width x height x 4 for what a
   scene needs at once and in total) against a budget argument, default 25 MB at once.
4. **Fight bot** (`scenekit fights`): run the real Lua rules (lupa, as the balance tests do) for each fight named in
   the scene data, many seeds, with the policy "press A on the first suggested move"; report win percent, median and
   longest turns. Rules untouched. If story fights are not defined in the rules yet, take bodies from the scene data
   and say what is missing.

## What NOT to do

- No new dependency in `pyproject.toml` or the lock file (`pillow==11.3.0` is already pinned in the dev
  dependency-group; anything else is refused). No address or personal path in the tree. Delete nothing on
  any device.

## Verification

- `uv run pytest tests/test_scenekit_speed.py -q`: 0 failed, no skips. <!-- new: tests/test_scenekit_speed.py -->

## Rules for this run

- Non-interactive; if a command is refused or something expected is missing, stop and write why in the Status row.
- Commit on the directive branch. Never commit to main, push, merge or deploy. Scratch only under `.devin-scratch/`.

## Completion criteria

- [ ] The four tools work, are documented in the README, and have tests.

## Report

Head sha, test tail, a sample run of check and fights, and what needs the controller's device test.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python -m scenekit)
- Exec(git status)
- Exec(git diff)
- Exec(git log)
- Exec(git add)
- Exec(git commit)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |
| Depends on | Studio_Scene_Kit_Tools_Directive.md |

**Status log**
- 2026-11-30 19:20 · robert-claude-laptop · none → Queued — Owner 2026-11-30 "go": live sync, install, script check, fight bot. After part 1 (scene kit); not before tonight's builds finish.
<!-- queue:end -->

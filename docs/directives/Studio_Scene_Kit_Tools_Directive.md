# Directive: Studio scene kit tools (preview, art, install)

**Read first:** `docs/design/Scrapyard_Short_Story_MVP_Design.md` and `docs/design/scrapyard_mvp/` (`scenes.yaml`,
`storyboard.py`, `animate.py`, `reveal.py`, `export_art.py`, `art/`).

## Why this exists

The owner (2026-11-30): "we need to make the tools you used to build all of these prototypes into reusable tools for
the studio, as well as work on Tools to make this faster." The four prototype scripts proved a fast loop: draw,
show, approve. They are one-off files that share code by running each other, hold the story inside Python, and
render nothing from the scene data the game will read.

## Scope

A new folder `tools/scenekit/` with its tests and a README. Nothing outside it except one test file and the README
links. **Do not touch** `hosts/`, `games/`, or the screen scripts: another run is building there.

## The work

1. **Package** `tools/scenekit/`: small modules for backdrops, props, figure assembly from a `layout.json`, speech
   box and name tag, fight bars and cards, motions, and GIF writing. Colours in one theme file (YAML). No game names
   in shared modules; Scrapyard's props and backdrops live in a `scrapyard` module or data file.
2. **Commands** (`uv run --with pillow==11.3.0 python -m scenekit ...`, run with `tools/` on the path; make the
   README command exact and tested):
   - `storyboard SCENES --sprites DIR --out DIR`: one PNG per text box and a contact sheet, from `scenes.yaml`.
   - `gif SCENES --scene NAME --sprites DIR --out FILE`: walk-ins, typing, effects, as the design describes.
   - `export --sprites DIR --out DIR`: the backdrops, props, `props.json` and `checksums.json`. It must reproduce
     `docs/design/scrapyard_mvp/art/` **byte for byte**; a test compares the checksums.
   - `frames DIR --out FILE`: join a folder of real host frames (`step-NN.png` and `anim-NN-K.png`, as written by
     the hosts' `--headless --frames DIR`) into a GIF, so a preview can come from the real game.
3. **Fast loop in the README**: edit `scenes.yaml`, `storyboard` or `gif` in seconds; then the real host headless
   and `frames`; then package and install.
4. **Install tool** `tools/scenekit/miyoo_install.ps1`, from this working script, generalised:
   - parameters `-Package` (the app folder), `-DeviceHost` (default `$env:RFD_MIYOO_HOST`), `-ModulePath` (default
     `$env:RFD_MIYOO_MODULE`; the Device Deck module `MiyooDevice.psm1`), `-Apply`, `-SavesOut`. No default
     address, no personal path, and never print the address.
   - behaviour, in order: fail if the package has no `launch.sh`; `Connect-MiyooShell -DeviceHost $DeviceHost
     -TelnetPort 23`; refuse if `Test-MiyooAppRunning`; show `df -h /mnt/SDCARD`, the installed file count of
     `/mnt/SDCARD/App/RFDStudio`, and the save files of `/mnt/SDCARD/Saves/RFDStudio` (that folder may not exist:
     say "none", do not fail; test with `Invoke-MiyooCommand ... -AllowFailure` and its `.Status`). Without
     `-Apply` stop here. With it: copy the app, and the saves if present, to
     `/mnt/SDCARD/rfd-backup/<name>-before-<MMdd-HHmm>` (refuse if it exists), `sync`, compare each copy with
     `find . -type f -exec md5sum {} + | sort -k2 | md5sum`, throw on a difference, then
     `Send-MiyooPackage $shell $Package` (it verifies by md5 and removes nothing); `Disconnect-MiyooShell` in
     `finally`. `Invoke-MiyooCommand $shell $line -TimeoutSec N` returns `{Output, Status}`.
   - `-SavesOut`: copy each `*.save` to that PC folder through `base64 <file>` and verify its md5.
   - Never delete anything on the device. The controller tests it on the device; you parse-check only.

## What NOT to do

- No new dependency in `pyproject.toml` or the lock file (`--with pillow==11.3.0`, as the art scripts already do).
- No AI-generated images; shapes and the existing part pictures only.
- Do not change the approved look, and do not delete the prototype scripts under `docs/design/`.
- No personal paths, addresses or private names anywhere.

## Verification

- `uv run --with pillow==11.3.0 pytest tests/test_scenekit.py -q`: 0 failed, no skips. It covers: every box of
  `scenes.yaml` renders; unknown actor, part or prop is a clear error; export matches the checksums; frames to GIF
  keeps frame order.

## Rules for this run

- Non-interactive: no installs or reads outside the worktree beyond the `--with` package above; if a command is
  refused, stop and write why in the Status row.
- Commit on the directive branch in small steps. Never commit to main, push, merge or deploy.
- Create no scratch files outside `.devin-scratch/`.

## Completion criteria

- [ ] The four commands work and are documented; export reproduces the approved art byte for byte.
- [ ] Install script parses; no address or personal path in the tree.
- [ ] Tests green.

## Report

Head sha, test tail, one sample command's output, and anything you could not reproduce.

## Sandbox needs

- Exec(uv run --with pillow==11.3.0 pytest)
- Exec(uv run --with pillow==11.3.0 python -m scenekit)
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

**Status log**
- 2026-11-30 19:07 · robert-claude-laptop · none → Queued — Owner 2026-11-30: make the prototype tools reusable studio tools and faster. Separate folder from slice 1.
<!-- queue:end -->

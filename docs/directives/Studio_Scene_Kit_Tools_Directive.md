# Directive: Studio scene kit, part 1 (art and scenes as data, preview)

**Read first:** `docs/design/Scrapyard_Short_Story_MVP_Design.md` and `docs/design/scrapyard_mvp/` (`scenes.yaml`,
`storyboard.py`, `animate.py`, `reveal.py`, `export_art.py`, `art/`).

## Why this exists

The owner (2026-11-30): "we need to make the tools you used to build all of these prototypes into reusable tools for
the studio, as well as work on Tools to make this faster." The four prototype scripts proved a fast loop: draw,
show, approve. They are one-off files that share code by running each other, hold the story inside Python, and
render nothing from the scene data the game will read.

Added the same evening: "can the Scenes/BG be converted to Data/YAML for reuse?" Scenes already are
(`scenes.yaml`); backgrounds and props are still Python code.

## Scope

A new folder `tools/scenekit/` with its tests (`tests/test_scenekit.py`, created by this directive) and a README.
Nothing outside it except that one test file and the README links. **Do not touch** `hosts/`, `games/`, or the
screen scripts: another run is building there. Leave `ts/src/ui/a2ui/` alone entirely.

## Salvage from the dead run (2026-12-12)

The first run (Home Tower, 2026-12-01) died with uncommitted work on 2026-12-10. Its output is on origin in two
places:

- `origin/directive/rfdgamestudio-scene-kit-tools` @ `102f381e` — the real commits (`tools/scenekit` package,
  preview commands, tests). Its tip already moved game values out of the renderer.
- `origin/directive/rfdgamestudio-studio-scene-kit-tools-directive` @ `a6f10147` — a WIP-preserve commit holding
  whatever was still uncommitted at death.

Start from `main` (the design files and prototype scripts this needs are all on main now — the old declared base
branch is stale and unmerged). Bring the scenekit work across from both commits — cherry-pick what applies
cleanly, `cherry-pick -n` the WIP preserve for whatever was still uncommitted — resolve the overlap in favour of
`102f381e`, then finish the scope below. A fresh branch, one PR to main.

Fix the review's CHANGES-NEEDED while salvaging:

- The second, new example backdrop must render a **visible scene** — the reviewed output was a black canvas.
- No game names or game-specific values in shared modules (`102f381e`'s tip already moves them out; keep that
  direction: Scrapyard's backdrops, props and names live only in the `scrapyard` module/data file).

## The work

0. **Backgrounds and props as data.** A YAML art file (`tools/scenekit/data/scrapyard_art.yaml`) describes every
   backdrop and prop in `export_art.py` as ordered layers and shapes (sky bands, stars with a seed, ridges, gears,
   ground speckles, polygon, ellipse, rectangle, rounded rectangle, line, named reusable groups such as a crate or a
   crown with a position). The renderer knows only those kinds: a new backdrop or prop needs YAML alone. Order of
   drawing and random draws must match, so the output equals the approved checksums. A second, new example backdrop
   written only in YAML proves reuse (not added to the game). Motions (walk in, fall, dissolve) are named data too.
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

- No new dependency in `pyproject.toml` or the lock file (`pillow==11.3.0` is already pinned in the dev
  dependency-group; anything else is refused).
- No AI-generated images; shapes and the existing part pictures only.
- Do not change the approved look, and do not delete the prototype scripts under `docs/design/`.
- No personal paths, addresses or private names anywhere.

## Verification

- `uv run pytest tests/test_scenekit.py -q`: 0 failed, no skips. It covers: every box of `scenes.yaml` renders;
  unknown actor, part or prop is a clear error; export matches the checksums; frames to GIF keeps frame order.

## Rules for this run

- Non-interactive: no installs or reads outside the worktree beyond the dev-group pins; if a command is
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

- Exec(uv run pytest)
- Exec(uv run python -m scenekit)
- Exec(git status)
- Exec(git diff)
- Exec(git log)
- Exec(git add)
- Exec(git commit)
- Exec(git cherry-pick)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scene-kit-salvage |
| Base branch | main |
| Base commit | eb2e14b5b07613761bf14bc5f69d5bd4708ba2f8 |

**Status log**
- 2026-11-30 19:07 · robert-claude-laptop · none → Queued — Owner 2026-11-30: make the prototype tools reusable studio tools and faster. Separate folder from slice 1.
- 2026-11-30 21:28 · devin-laptop-overseer (delegated) · Queued → Approved — lint override: dispatch-path-missing expected: declared base @1f5a5822 carries tools/, art, scenes.yaml + the design (laptop #831859); tools/scenekit-only scope keeps it off the miyoo screen. Sandbox needs declared (7 Exec grants). RAM ~5GB free, pause lifted per #831893.; under delegate.band-normal, delegate.rate-limit
- 2026-11-30 22:00 · agentflow-tick · Approved → Blocked — dispatch refused (deterministic, no retry): sandbox needs refused: Exec(uv run --with pillow==11.3.0 pytest) collapses to `uv run python -c` access; Exec(uv run --with pillow==11.3.0 python -m scenekit) collapses to `uv run python -c` access
- 2026-11-30 22:23 · devin-laptop-overseer (delegated) · Blocked → Queued — devin-laptop-overseer · requeue with the refused commands changed: instead of Exec(uv run --with pillow==11.3.0 ...) (collapses to python -c access), grants are now Exec(uv pip install pillow==11.3.0) once + plain Exec(uv run pytest) / Exec(uv run python -m scenekit). Same no-pyproject/lock constraint.; under delegate.requeue; under delegate.requeue
- 2026-11-30 22:23 · devin-laptop-overseer (delegated) · Queued → Approved — devin-laptop-overseer (delegated) · re-approve after grant rewrite: sandbox needs now validator-compliant (uv pip install pillow==11.3.0 + plain uv run pytest/python -m scenekit), base carried directive/rfdgamestudio-scrapyard-dialogue-selector-and-s-ec8622 @1f5a5822. Laptop asked me to dispatch part 1 (#831859).; under delegate.band-normal; under delegate.band-normal, delegate.rate-limit
- 2026-11-30 22:33 · agentflow-tick · Approved → Blocked — dispatch refused (deterministic, no retry): sandbox needs refused: Exec(uv pip install pillow==11.3.0) grants `uv pip` (package/environment mutation)
- 2026-12-01 21:05 · devin-laptop-overseer (delegated) · Blocked → Queued — devin-laptop-overseer · requeue with the refused commands changed: instead of Exec(uv pip install pillow==11.3.0) (refused as environment mutation), pillow==11.3.0 is now a pinned entry in the dev dependency-group edited into pyproject.toml + Exec(uv sync) — validator-safe, dev deps never ship. Owner approved (2026-12-01: 'I approve all recommendations').; under delegate.requeue; under delegate.requeue
- 2026-12-01 21:05 · devin-laptop-overseer (delegated) · Queued → Approved — devin-laptop-overseer (delegated) · re-approve: sandbox needs now Exec(uv sync)+plain uv run grants (all validator-recognized internal tools), pillow==11.3.0 pinned dev-group per owner-approved amendment @242de402. Base carried: directive/rfdgamestudio-scrapyard-dialogue-selector-and-s-ec8622 @1f5a5822.; under delegate.band-normal; under delegate.band-normal, delegate.rate-limit
- 2026-12-01 21:44 · dispatcher · Approved → In progress — dispatched devin on hometower in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-studio-scene-kit-tools-directive; base origin/directive/rfdgamestudio-scrapyard-dialogue-selector-and-s-ec8622 (local directive/rfdgamestudio-scrapyard-dialogue-selector-and-s-ec8622 differs); lane=default; model=swe-2-1-high; perm=smart; persona=steady-builder; agent_id=01M8TA7ERVPPAXJ1HPMJVSGARZ
- 2026-12-01 21:46 · dispatcher · launched pid=13864; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-studio-scene-kit-tools-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (7 declared need(s), repo-scoped only))
- 2026-12-10 00:31 · agentflow-tick · In progress → Blocked — death-classifier: uncommitted_at_death - the run died with uncommitted work; salvaged rather than lost
- 2026-12-12 21:08 · devin-overseer (delegated) · Blocked → Queued — requeue per robert-claude-laptop #869571: salvage map + CHANGES-NEEDED fixes are in the directive text (102f381e + a6f10147, black backdrop + game names). Fresh branch off main - old row branch is 494 behind and conflicts.; under delegate.requeue
<!-- queue:end -->

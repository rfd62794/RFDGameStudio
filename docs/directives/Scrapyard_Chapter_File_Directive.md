# Scrapyard chapter file: one data file per chapter holding foes, names and words (Size S)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | - |
| Depends on | Studio_Scene_Kit_Tools_Directive.md |

**Status log**
- 2026-12-09 · claude-laptop · none → Draft — owner approved the plan 2026-12-09 (step 2, content tool, slice 1 of 2)
<!-- queue:end -->

**Read first:** `AGENTS.md`, `scripts/scrapyard_story_path.py`, `docs/design/scrapyard_mvp/scenes.yaml`,
`games/chimera_scrapyard/logic.lua` (lines 440-545), `tests/test_miyoo_scrapyard_story.py` (from line 400).

## Why this exists

Owner, 2026-12-09, approved the content tool: one data file per chapter holding foes, names and words, then one
command over it (`Scrapyard_Chapter_Command_Directive.md`, the next slice). Today one story is spread over three
places: words and actors in `docs/design/scrapyard_mvp/scenes.yaml`; each foe's parts and strength in
`STORY_FOES` and `STORY_TUNING` (`logic.lua:441` and `:459`); each foe's shown name again in `STORY_NAMES`
(`hosts/miyoo/screens/chimera_scrapyard.lua:275`). Adding one fight means editing all three.

**Order:** after scene kit part 1, whose renderer and tests read `scenes.yaml`. If `tools/scenekit/` is absent
from your worktree, STOP and write Blocked "waiting on scene kit part 1".

## Scope

1. Move `docs/design/scrapyard_mvp/scenes.yaml` to `games/chimera_scrapyard/chapters/yard.yaml` (`git mv`) and
   add the foes to it. New file to create: `games/chimera_scrapyard/chapters/yard.yaml`.
2. `scripts/scrapyard_story_path.py` reads that file and writes the foes into the generated
   `games/chimera_scrapyard/story_path.lua`.
3. `logic.lua` and the screen read the generated foes and names.
4. Every reference to the old path: `hosts/miyoo/scripts/story_art.py` (`SCRIPT`), the generator's header, the
   screen's comment, the scene kit's README and its test (the scenekit folder under tools, and test_scenekit under
   tests), and `tests/test_miyoo_scrapyard_story.py`.

This is a move of data. The game must play exactly as before.

## The work

- In the chapter file keep today's shape (`version`, `backdrops`, `actors`, `story`) and add one top-level key,
  with the numbers copied exactly from `logic.lua`:

```yaml
chapter: yard
foes:
  clank:
    parts: {head: head_iron, chest: chest_heavy, left_arm: arm_grab, right_arm: arm_pile,
            left_leg: leg_stomp, right_leg: leg_sprint}
    tuning: {health_pct: 45, power_pct: 45, core_pct: 50}
  zip:
    parts: {head: Quicksilver_head, chest: Quicksilver_chest, left_arm: Quicksilver_left_arm,
            right_arm: Quicksilver_right_arm, left_leg: Quicksilver_left_leg,
            right_leg: Quicksilver_right_leg}
    tuning: {health_pct: 65, power_pct: 60, core_pct: 65}
  queen:
    parts: {head: Trueflame_head, chest: Trueflame_chest, left_arm: Trueflame_left_arm,
            right_arm: Trueflame_right_arm, left_leg: Trueflame_left_leg,
            right_leg: Trueflame_right_leg}
    tuning: {health_pct: 60, power_pct: 50, core_pct: 60}
```

- A foe's shown name is `actors.<id>.name` (Clank, Zip, Junk Queen). Do not write it a second time.
- The generator adds `foes = { <id> = { name, parts, tuning } }` to `STORY_PATH`, in a stable order. It fails
  with a named error when: a `fight:` step has no `foes` entry; a foe has no actor; a foe lacks one of the six
  slots or one of the three tuning numbers; a part id is not a key of `parts` in
  `hosts/miyoo/sprites/layout.json`. `known_fights()` (which parses `logic.lua`) is replaced by the file's foes.
- `story_fight` reads `STORY_PATH.foes[foe_id]` inside the function (never at file top:
  `story_path.lua` loads after `logic.lua`, see `systems.yaml`). An unknown id still refuses with
  `unknown story foe`. Delete `STORY_FOES` and `STORY_TUNING`.
- The screen builds `STORY_NAMES` from `STORY_PATH.foes`.
- Regenerate with `uv run python scripts/scrapyard_story_path.py`; never edit `story_path.lua` by hand.

## What NOT to do

- **No new or changed story words, names, foes, parts or numbers.** All story text stays byte for byte. New story
  needs the owner's OK first and is all-ages.
- No picture change: nothing under `hosts/miyoo/sprites/`, no change to `sprites/approved.json`.
- No `beats:`, `requires`, `effects` or fight scripts from the chapters plan. No second chapter.
- No change to the save format, to `data.yaml`, `engine/`, or any rule's outcome. No audio.
- No change to `hosts/miyoo/scripts/build.ps1`, `pyproject.toml` or `uv.lock`.

## Verification

Python 3.12 under `uv` (`uv run python --version` prints `Python 3.12.12`).

```
uv run python scripts/scrapyard_story_path.py --check
uv run pytest -q tests/test_miyoo_scrapyard_story.py
uv run pytest -q tests/test_chimera_scrapyard.py
uv run pytest -q tests/test_miyoo_scrapyard_screen.py
git status --porcelain -- hosts/miyoo/sprites
```

Expected: the check exits 0; 0 failed, no new skips; the last prints nothing. Add tests to
`tests/test_miyoo_scrapyard_story.py` for each generator error above and for the foes matching the numbers in the
block. The scene kit's test needs the pillow package, which this run does not have: update its path only; the
controller runs it, and redraws the pictures to confirm they are unchanged.

## Rules for this run

- Non-interactive: no install, download or fetch; read nothing outside the worktree; do not hunt for something
  missing. If a tool call is blocked or something expected is absent, stop and write why in the Status row.
- Commit only on your directive branch. No push to main, no merge, no deploy, no history rewrite.
- No scratch files outside `.devin-scratch/`. Public repository: no secrets, private names or machine paths.
- Status row: Review only when every completion box is met.

## Completion criteria

- [ ] One file `games/chimera_scrapyard/chapters/yard.yaml` holds words, actors, foes and tuning
- [ ] `STORY_FOES`, `STORY_TUNING` and the hand-written name table are gone <!-- test: tests/test_miyoo_scrapyard_story.py -->
- [ ] The generator's named errors have a test each <!-- test: tests/test_miyoo_scrapyard_story.py -->
- [ ] The story plays the same pages and the same three fights <!-- test: tests/test_miyoo_scrapyard_story.py -->
- [ ] Verification commands end with 0 failed

## Report

Head sha, test tails, the generated `foes` table, and what the controller still has to run (scene kit test,
picture redraw).

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/scrapyard_story_path.py)
- Exec(git mv)
- Exec(git status)
- Exec(git diff)
- Exec(git log)
- Exec(git add)
- Exec(git commit)

# Directive: Scrapyard scene screen (short story, slice 1)

**Read first:** `docs/design/Scrapyard_Short_Story_MVP_Design.md` and `docs/design/scrapyard_mvp/` (script data
`scenes.yaml`, approved pictures in `art/`, the Python that drew them, and the moving mock-ups).

## Why this exists

The owner (2026-11-30): the game's biggest need is visual scenes that show the player, an opening, and a scene
between fights, with characters walking in from off screen. He approved the storyboard, the motion and the reveal
("start building it"). Today a backdrop screen has only a menu and a prompt, draws figures at half size, has no text
box, and motion has no steady beat (a screen that asks for ticks gets them as fast as the device draws).
Target: a scene plays on the handheld by **2026-12-02**.

## Scope

1. Host (shared core): what a backdrop view needs to show a scene.
2. Pictures: copy the approved art into the host sprites and package it.
3. Screen script: a scene player reading the scene data; New Game plays the `opening` scene, then goes on as today.

## The work

1. **Early checks first**, written in the report: (a) do the fight rules accept a body missing `right_arm` (the
   story starts the player with one arm; if not, name the smallest change, do not make it here); (b) headless draw
   time of a frame with a backdrop, two full-size figures, props and a text box.
2. **View contract** (`hosts/core`): optional additions for backdrop views. Names are yours; behaviour is fixed:
   - up to two **full-size** figures (layout canvas, ground line from `layout.json`), centred at x 170 (left),
     320 (centre) or 470 (right), ground y 346, each with an x/y offset so the screen can move it;
   - named **props** loaded from `sprites/props/<name>.png` and `props.json`, drawn at their stored position plus an
     offset, behind or in front of figures; an optional amount dissolved (0 to 100) using a 5-pixel ordered dither,
     as `export_art.py` / `reveal.py` do, and an optional lit-to-dark mix for the hand (or cross-fade of
     `hand_dark` and `hand_lit`);
   - a **speech box** across the bottom (name tag optional, up to 3 lines, press arrow), matching `talk()` in
     `storyboard.py`: box 12,356 to 627,470; the name tag above its left end;
   - a **card** of centred large lines for THE END and credits;
   - a **steady beat**: a view may ask for ticks every N milliseconds (use 50); headless runs stay deterministic
     (one tick, one step).
3. **Pictures**: copy `docs/design/scrapyard_mvp/art/{night,yard,road,throne}/backdrop.png` and `art/props/*` into
   `hosts/miyoo/sprites/`, byte for byte, add the entries from `art/checksums.json` to `approved.json` (the owner
   approved these pictures on 2026-11-30; add no others), and make `build.ps1 -Package` copy these folders.
4. **Scene data**: copy `scenes.yaml` to `games/chimera_scrapyard/scenes.yaml`, generate and load it the way
   `talks.lua` is today, with a new generator `scripts/scrapyard_scenes.py`. A test fails for an unknown actor, part, prop, backdrop, position, motion or effect,
   and for a box with more than 3 lines or a line over 32 characters.
5. **Scene player** (screen script, in its own file if the host allows joined files; keep new code out of the
   2,300-line main body where possible): stage persists from box to box until a box replaces it; `walk_in` slides
   from off screen in 18 beats with a small bounce; `fall` crosses the sky; text types about 5 characters a beat; a
   press first completes the text, the next goes on; held A plays on; START skips the whole scene. Effects:
   `flicker` (two slow dims, never more than 3 flashes a second), `dissolve` (controller dissolves over 16 beats
   while the hand lights; the name tag goes), `flex` (fingers: swap `hand_lit` / `hand_lit_curled`), `take_part`
   (the part moves to the taker's figure; show only). `at: held` draws `hand_dark` then `controller`; shift both
   x +130 when an actor stands left. `wears: [crown]` follows its actor (the stored crown position is for centre).
6. New Game plays `opening`, then continues exactly as today. All other scenes must be playable from tests and from
   a headless harness by name, ready for slice 2; do not wire them into the game flow here.
7. Main menu: add **Quit game** as the last row; it closes the app as the pause menu's Quit does.

## What NOT to do

- No change to fight rules, save shape, dialogue selection, or the `integration` branch.
- No new art, no generated images, no edits to the approved pictures.
- No new dependency. No sound. No device address or personal path anywhere.
- Do not rewrite the screen script or reformat files you do not need.

## Verification

- `uv run pytest tests/test_miyoo_scrapyard_screen.py tests/test_chimera_scrapyard_dialogue.py -q` plus your new
  scene tests: 0 failed, no new skips.
- `cargo test --offline --manifest-path hosts/core/Cargo.toml`, the same for `hosts/miyoo` and `hosts/pc`: green,
  except golden frames that changed only because the menu gained a row and New Game shows the opening. List every
  changed frame with its reason; the controller regenerates and looks at them (`build.ps1` runs in Docker, outside
  your sandbox).
- New headless test: New Game, press through the opening, arrive where New Game arrived before.

## Rules for this run

- Non-interactive: no installs, downloads or reads outside the worktree. If something expected is missing, stop and
  write why in the Status row; do not search for it elsewhere.
- Commit on the directive branch in small steps. Never commit to main, push, merge or deploy. Never `--no-verify`.
- Create no scratch files outside `.devin-scratch/`.

## Completion criteria

- [ ] Early checks answered in the report.
- [ ] A scene plays headless: walk-in, typed text, press, skip, every effect.
- [ ] New Game shows the opening, then today's flow; Quit game works.
- [ ] Pictures copied byte for byte and listed in `approved.json`; package step copies them.
- [ ] Tests above green; changed golden frames listed.

## Report

Head sha, the two early checks, test tails, changed golden frames, and anything in the design you could not match.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/scrapyard_scenes.py)
- Exec(uv run python scripts/scrapyard_dialogue.py)
- Exec(cargo test)
- Exec(cargo build)
- Exec(git status)
- Exec(git diff)
- Exec(git log)
- Exec(git add)
- Exec(git commit)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Superseded |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-scene-screen-directive |
| Base branch | main |
| Base commit | 1f5a58229426fd8711674ea9324854cf94ac78dd |

**Status log**
- 2026-11-30 19:07 · robert-claude-laptop · none → Queued — Owner 2026-11-30: "start building it". Slice 1 of the short story; due 2026-12-02.
- 2026-11-30 19:08 · robert-claude-laptop · Queued → Approved — lint override: Owner 2026-11-30 said "start building it". Missing paths are expected: hosts/, the miyoo screen tests, docs/design and scrapyard_mvp art are committed on the declared base branch (selector, pushed), not on main; scenes.yaml under games/ and art/checksums.json are inputs or outputs on that branch.
- 2026-11-30 19:08 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-scene-screen-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8QEXKEX08Q2SY1W8HZPN5HE
- 2026-11-30 19:16 · robert-claude-laptop · In progress → Blocked — PARKED, do not requeue: owner chose the picture-story build tonight (2026-11-30 19:15), which Claude builds on the same screen script; no builder process had started.
- 2026-12-21 20:40 · devin-overseer (delegated) · Blocked → Superseded — superseded_by: commit:7c04a355 (verified: 7c04a355 on origin/main); under delegate.envelope - note: via devin-laptop-overseer triage: PARKED reason spent - picture-story build landed via PR #327 (story_path.lua + scenes.yaml + Quit Game); literal spec unbuilt but goal delivered
<!-- queue:end -->

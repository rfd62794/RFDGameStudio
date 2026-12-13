# Directive: Scrapyard story path as data, and Quit Game (short story, slice 2 remainder)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Done |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-story-path-slice2-directive |
| Base branch | main |
| Base commit | 084c692a8128892019e6440511e5d45d29b0204b |
| Head commit | b73e25d8f3f436136381b66fcfea2800503765c3 |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-12-02 · claude-hometower-overseer · none → Draft — queue block added so the queue can read the status
- 2026-12-02 11:30 · claude-hometower-overseer (delegated) · Draft → Queued — under delegate.envelope
- 2026-12-02 11:33 · claude-hometower-overseer (delegated) · Queued → Approved — under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-12-02 12:04 · claude-hometower-overseer (delegated) · Approved → Blocked — agy-laptop-overseer is building this on the laptop (claim 842224); one builder per branch. Hold the Tower dispatch.; under delegate.envelope
- 2026-12-02 15:41 · agentflow-tick · Blocked → Review — already merged at 828ab661387cd50b64e1da3cfd9a816fcce0852d [origin] spent: nothing recorded
- 2026-12-02 16:35 · claude-hometower-overseer (delegated) · Review → Done — note: PR #339 (agy, laptop) merged into main as 534e136e; Rust/pytest green on true-LF export; under delegate.done_if_merged
<!-- queue:end -->

**Size:** S to M.

**Read first:** `docs/design/Scrapyard_Short_Story_MVP_Design.md` (sections 7 and 9),
`docs/directives/Scrapyard_Save_And_Continue_Directive.md`, `docs/directives/Scrapyard_Title_Start_Menu_Directive.md`,
`docs/directives/Scrapyard_Scene_Screen_Directive.md` (its item 7 is the same Quit game row; do not do it twice).

## Why this exists

MVP design section 9, slice 2 (due 2026-12-04): scenes as data, New Game to the end, save, Continue, Try again, Quit
Game. A coverage check of `origin/main` (2026-12-02) found most of it already built by the picture-story stack
(#327 and the commits under it). What is left is small and is all this directive covers.

### Already on main (do not rebuild)

| Slice 2 item | Where it lives | Proof |
|---|---|---|
| New Game plays every scene and the three fixed fights, to the end card | `start_story`, `continue_story`, `SCENE_PICTURES` in `hosts/miyoo/screens/chimera_scrapyard.lua` | `tests/test_miyoo_scrapyard_story.py::test_a_goes_through_every_picture_and_the_three_fixed_fights` |
| Save at each fight and at the end; Continue resumes in a scene, a fight, a lost fight, and the done story | `games/chimera_scrapyard/save/shape.lua`, `resume`/`playable` in the screen, host save I/O in `hosts/core/src/host.rs` | `test_continue_resumes_the_story_in_a_scene_and_in_a_fight`, `test_continue_resumes_a_lost_story_fight_for_try_again`, `test_continue_with_the_story_done_shows_the_end_card_and_lets_go`, `test_quitting_a_story_fight_saves_it_and_continue_resumes_clank`, `hosts/core/src/save_tests.rs` |
| Try again at that fight, no scene replay | `STORY_LOST_MENU`, `settle` | `test_a_lost_story_fight_offers_try_again_at_that_fight`, `test_a_story_fight_retried_and_won_gives_the_arm_and_plays_on` |
| Start over? question; damaged and newer saves | title handler, `shape.lua` | `tests/test_miyoo_scrapyard_screen.py` (save cases) |
| Title menu with Continue enabled by a run save | `TITLE_MENU` | `tests/test_miyoo_scrapyard_screen.py` line ~707 |

Note: the Save And Continue directive row still reads Review and the Scene Screen and Title directives read Blocked;
their code is on main. The overseer reconciles those rows, not this run.

### Not built (this directive)

1. **The story path is not data.** The order of scenes and fights is the hand-typed Lua table `SCENE_PICTURES`
   (page counts and fight names), kept in step with `docs/design/scrapyard_mvp/scenes.yaml` only by a test that mirrors
   it (`ENTRIES` in `tests/test_miyoo_scrapyard_story.py`). Editing the script means editing Lua by hand.
2. **No Quit Game.** `TITLE_MENU` is New game, Continue, Gallery, Credits. The screen has no way to close the app; only
   the host pause menu's Quit does.

## Scope

1. Path as data: a new generator, new file `scripts/scrapyard_story_path.py`, reads `docs/design/scrapyard_mvp/scenes.yaml` (reuse
   `pages()` from `hosts/miyoo/scripts/story_art.py`; do not duplicate its counting) and writes
   `games/chimera_scrapyard/story_path.lua`, marked GENERATED like `talks.lua`. It holds the ordered steps (scene with
   first and last picture, or fight with its foe id) and `pages`. The screen loads it instead of `SCENE_PICTURES`, the
   same way it loads `SCRAPYARD_DIALOGUE`; `contract.rs` already loads game `.lua` files in name order, so check that a
   new file needs no host change before touching the host.
2. A test fails when `story_path.lua` is stale against `scenes.yaml` (as the talks generator's check does), and when the
   script holds a fight id the content does not know.
3. Quit Game: a view field (suggest `quit = true`, on the title menu page only) that the host treats like the pause
   menu's Quit, in `hosts/core/src` and the PC host; the title menu gains `Quit Game` as its last row, after Credits.
   Continue stays dim without a run save and keeps its cursor rules. Quit Game never writes or clears a save.
4. README entry for the new view field beside the others in `hosts/core`.

## What NOT to do (not in scope)

- No new pictures, art, scene player, actors, props, text boxes or motion: that is the Scene Screen directive (slice 1)
  and slice 4. The pictures stay the pre-drawn `sprites/story_NN/` set.
- No fight rule, height/routing/stance work (slice 3), no save shape or version change; frozen save samples must still
  walk (`tests/fixtures/save/scrapyard/`). Never edit `approved.json` or a golden image except the frames that change
  only because the title menu gained a row; list each, the controller redraws them.
- No device install, no `build.ps1 -Package`, no deploy, no copying to a handheld. Headless and PC-host tests only.
- No new crates, no `Cargo.toml` or `Cargo.lock` change, no story words changed, no franchise names.

## Verification

Run from the repository root.

```
uv run python scripts/scrapyard_story_path.py --check
uv run pytest -q tests/test_miyoo_scrapyard_story.py tests/test_miyoo_scrapyard_screen.py tests/test_chimera_scrapyard_dialogue.py
cargo test --offline --manifest-path hosts/core/Cargo.toml
cargo build --offline --manifest-path hosts/pc/Cargo.toml
cargo test --offline --manifest-path hosts/miyoo/Cargo.toml
git status --short
```

Test anchors (real paths; new tests beside them): `tests/test_miyoo_scrapyard_story.py` (add: path file matches the
script; a screen built from the generated file plays all pictures and fights as before; editing a scene count in a
temporary script changes the path), `tests/test_miyoo_scrapyard_screen.py` (title menu rows now include Quit Game;
Quit Game raises the quit view field and leaves `save` untouched), `hosts/core/src/host_tests.rs` or
`runner_tests.rs` (the quit field ends the run loop).

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python scripts/scrapyard_story_path.py)
- Exec(cargo test)
- Exec(cargo build)
- Exec(git status)

## Rules for this run

- NON-INTERACTIVE: no installs, downloads or reads outside the worktree; `--offline` for cargo.
- Commit on the directive branch in small steps. Never commit to main, push by hand, merge or deploy.
- Create no scratch files outside `.devin-scratch/`.
- Stop and write why in the Status row if: the loader needs a host change beyond the quit field, a save fixture stops
  walking, or more than the title frames change in the goldens.

## Completion criteria

- [ ] `story_path.lua` is generated from `scenes.yaml`; `SCENE_PICTURES` is gone from the screen.
- [ ] The whole story still plays headless, New Game to the end card, with Continue and Try again unchanged.
- [ ] Title menu ends with Quit Game; it closes the app on the PC host and writes no save.
- [ ] Verification gives 0 failed, no new skips; changed golden frames listed with reasons.

## Report

Head sha, test result lines, files changed, changed golden frames, anything not done.

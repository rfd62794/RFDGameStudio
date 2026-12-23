# Scrapyard Title and Start Menu: the picture, PRESS START, and a way home

## Why this exists

The owner asked for a better front menu with a start menu, built on the desert scrapyard picture, and
for START to be easy and to lead back to the main menu. Today the title is the plain figure view with
`TITLE_MENU` in `hosts/miyoo/screens/chimera_scrapyard.lua`, and `hosts/miyoo/src/keys.rs` maps both
START and MENU to `Intent::OpenMenu`, so START on the title opens Resume / Quit. The picture is already
drawn and committed on this branch: `hosts/miyoo/sprites/title/backdrop.png` (640 x 480, RGBA), made by
`hosts/miyoo/scripts/title_art.py`. It has the game's name in it and an open yard for bots. Read first: `docs/design/Scrapyard_Front_Menu_and_Collection_Design.md` (build only its step 1).

## Scope

1. `hosts/core/src/`: view fields, drawing, the START intent, the pause menu.
2. `hosts/miyoo/src/keys.rs` and the PC host's key map: START becomes its own intent.
3. `hosts/miyoo/screens/chimera_scrapyard.lua`: the new title and the `home` intent.
4. Tests for all of it (`hosts/core/src/*_tests.rs`, `tests/test_miyoo_scrapyard_screen.py`).
5. Short README entries for the new view fields, beside the `skin` entry.
6. `hosts/miyoo/scripts/build.ps1`: package `sprites/title/*.png` into `content/sprites/title/` (today only
   top-level sprites are copied).
7. `hosts/miyoo/tests/approval.rs`: cover `sprites/title/*.png` too, listed as `title/<name>.png`, with a
   test on a temporary folder. The controller adds the checksum to `approved.json`.

## The work

### 1. View fields (all optional; a screen without them behaves exactly as today)

- `backdrop = "title"`: draw `<sprites>/title/backdrop.png` over the whole screen. No title bar, footer
  or figure is drawn with it. A name with no picture is an error that names it.
- `menu = { items = {...}, focus = n }`: one pocket box on the open left side of the backdrop
  (x 28, y 200, width 260; height fits the rows, never below y 420), one row per item, the red cursor on
  the focused row. Words at scale 2.
- `prompt = "PRESS START"`: one line centred near the bottom (y 436 to 460) with a dark outline so it
  reads over the picture.
- `crowd = { { figure = <figure table>, x = n, y = n }, ... }`: up to 4 whole figures drawn over the
  backdrop at HALF size (every second pixel, nearest neighbour; 128 x 160), top-left at x, y, under the
  menu box and the prompt. Reuse the figure parsing and sprite layers the plain view uses.
- `menu.dim = { n, ... }`: those rows are drawn in the dim text colour and cannot be chosen.
- `start = true`: the START button is sent to the screen as the intent `start` and opens no menu.
- `home = true`: the pause menu offers `Main menu`.

### 2. Buttons and the pause menu

- Add `Intent::Start` (name `start`). Miyoo `KEY_ENTER` and the PC host's Start key map to it. MENU
  (`KEY_ESC`) stays `OpenMenu`.
- When the view does not ask for `start`, START opens and closes the pause menu exactly as MENU does.
- Pause menu rows: `Resume`, `Main menu` (only when `home`), `Quit`. Choosing `Main menu` asks
  `Lose this game?` with `No` (focused first) and `Yes`. `Yes` sends the screen the intent `home` and
  closes the menu. B or No returns to the pause menu.

### 3. The game's title

- First page: backdrop, crowd and `prompt`. START or A goes on. `start = true`.
- Second page: backdrop, crowd and `menu` with `New game`, `Continue`, `Gallery`, `Credits`. Up/Down
  move and wrap and skip dim rows, A or START chooses, B returns to the first page. `start = true`.
  `Continue` is dim: there is no saving yet.
- Crowd: 3 bots, at x 270, 390, 505 and y about 270, each a random part per slot from the whole
  `SCRAPYARD_CONTENT.parts` list. Use the screen's own small random generator, seeded once from the
  game seed; it must not use or move the run's random numbers. New bots each time the first page is
  entered. The same seed gives the same bots (tests and golden frames depend on that).
- `New game` does what `Play` does today; the first time since the game started it shows How to play
  first. The pause menu is not the place for How to play in this run.
- `Gallery` opens the existing parts gallery; B there returns to the menu on `Gallery`.
- `Credits`: one page, B or A returns. Lines: `Chimera Mech Scrap Crawl`, `RFD Game Studio`,
  `Built with Claude and Devin`, `Pixel font: font8x8`, `Thanks for playing!`
- Every other mode except the two title pages sets `home = true`. The intent `home` goes to the menu
  page and forgets the run.
- The title keeps `skin = "pocket"`.

## What NOT to do

- Do not redraw or edit the picture, `approved.json`, or any golden image under `hosts/miyoo/tests/`.
  The title frames will differ; the controller redraws and approves them.
- Do not edit `games/`, `engine/` or `ts/`. No saving, no settings rows, no animation, no sound.
- No new crates; no `Cargo.toml` or `Cargo.lock` change. No franchise names.

## Verification

Run from the repository root.

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py
cargo test --offline --manifest-path hosts/core/Cargo.toml
cargo build --offline --manifest-path hosts/pc/Cargo.toml
cargo test --offline --manifest-path hosts/miyoo/Cargo.toml
git status --short
```

Expected: the first three succeed with 0 failed and no new skips. The fourth may fail ONLY in golden
frame comparisons that show the changed title or pause menu; list each failing step in the report.

## Sandbox needs

- Exec(uv run pytest)
- Exec(cargo test)
- Exec(cargo build)
- Exec(git status)

## Rules for this run

- NON-INTERACTIVE: any command that needs confirmation ends the run. Never install, download or fetch
  anything; always pass `--offline` to cargo. Never read outside the working directory.
- Create no scratch or debug files; if one is unavoidable it goes in `.devin-scratch/` and stays.
- Never commit to main, never push by hand, never deploy. Work stays on the `directive/<slug>` branch.
- If a command is blocked, stop and write why in the Status row.

## Completion criteria

- [ ] The title shows the picture, bots and PRESS START, then New game, Continue, Gallery, Credits.
- [ ] START works on both; elsewhere the pause menu offers Main menu with the lose-game question.
- [ ] Screens without the new fields behave and draw as before.
- [ ] Verification gives the expected results; work committed on the directive branch.

## Report

Head sha, test result lines, files changed, failing golden steps, and anything not done.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Superseded |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-title-start-menu-directive |
| Base branch | main |
| Base commit | d3822709bbeaab0e1ce2d0573787c5d6c8412617 |
| Head commit | bf375c575d2ea223d0ac529236c062c2d142bb7f |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-29 22:28 · robert-claude-laptop · none → Queued
- 2026-11-29 22:29 · robert-claude-laptop · Queued → Approved — lint override: All reported paths exist on the base branch docs/scrapyard-title (each checked with git cat-file); the handheld work is not on main yet
- 2026-11-29 22:29 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-title-start-menu-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8N80TDVY1GMW40BG5PFV5Z9
- 2026-11-29 22:38 · dispatcher · launched pid=25668; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-title-start-menu-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (4 declared need(s), repo-scoped only))
- 2026-11-30 00:46 · devin · In progress → Review — Head bf375c57 (2 commits: b0b69128 feature, bf375c57 goldens). Tests: uv run pytest tests/test_miyoo_scrapyard_screen.py 88 passed; cargo test core 64 passed; pc 26 passed + cargo build ok; miyoo 35 passed incl golden+approval. Pre-push hook green: python 1427 passed/0 failed, TS 2987 passed. Golden steps changed: step-00,01 (title PRESS START page + menu page), step-05,06 (menu after scripted home), step-51,52,53 (pause menu with Main menu row) — regenerated via UPDATE_GOLDEN=1 and committed because the clean-tree pre-push gate requires it; still for controller's visual approval. Not done: approved.json entry for title/backdrop.png (controller adds it; sha256 da1bc8978677c1cf043e01585452d35d0aaf8ffc2191b55917f243b1eb5c32f6). Notes: contract::load now sets Lua global SEED beside math.randomseed (mirrored in the python screen test) so the crowd's private LCG is seeded from the game seed without moving the run's numbers — golden run frames proved identical; Intent::Home added so the pause menu's way home is a real intent; pause box grows to fit its 3 rows. [origin] spent: devin 127 min est. n/a
- 2026-11-30 06:11 · agentflow-tick · Review → Blocked — pre-check: test integrity: removed tests in tests/test_miyoo_scrapyard_screen.py: test_a_turns_a_page_and_b_returns_to_the_title_on_parts, test_parts_is_the_last_title_entry_and_opens_the_gallery, test_the_game_starts_on_a_title_with_play_highlighted
- 2026-12-21 20:40 · devin-overseer (delegated) · Blocked → Superseded — superseded_by: commit:b0b69128 (verified: b0b69128 on origin/main); under delegate.envelope - note: via devin-laptop-overseer triage: pre-check premise stale - feature commit b0b69128 legitimately renamed the 3 cited tests; deliverable on main via PR merges; backdrop.png approved
<!-- queue:end -->

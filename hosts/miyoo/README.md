# Miyoo Mini Plus host

Runs `games/chimera_wilds` on a Miyoo Mini Plus. The device is **supported** for that game (ADR-028): it ran on November 28, 2026, with the evidence in `docs/state/miyoo-host/`. Other Miyoo models, firmware and games are not covered. See `docs/directives/Miyoo_Host_Phase1_Directive.md`.

Target: model MY354 on stock firmware 202306282128. SSH, SFTP and Onion are not needed.

The runtime it shares with the other native hosts (the game contract, reload, layout, drawing, the run loop) is the `hosts/core` crate; this folder holds the device's framebuffer and buttons, its screen scripts and sprites, and its packaging. `hosts/pc` runs the same games in a window on a PC.

## Build

Needs Docker. From the repository root:

```
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package
```

The app folder is written to `hosts/miyoo/out/App/RFDStudio/`. It holds one game: Chimera Scrapyard unless `-Game <id>` names another (`-Game chimera_wilds` for the supported one). `-Test` runs the headless tests, then the tests of the frame copy as built for the device's CPU (under an emulator), then clippy for the PC and the device targets with warnings as errors.

## Repeatable runs

An optional harness file holds a seed and an input script:

```
seed 42
script focus_down,confirm
```

`--harness FILE` reads it; `--seed` and `--script` override it; with no file the app plays normally. `launch.sh` passes `--harness harness.txt`, a file in the app folder that is not part of the package. On the device only the seed applies, and the buttons still come from the device. **A harness file left in the app folder fixes the seed for every start, so remove it after a test.**

On a PC, `--headless --frames DIR` writes `step-NN.png` for the start and after each intent, using the device's renderer.

## Dev mode: reload without restarting

`--dev` (a package made with `build.ps1 -Package -Dev`) watches a file named `reload` in the content folder, about five times a second while no button is pressed. When what is in it changes, the host loads data, rules, screen and sprites again beside the running version:

- The new version takes over only if it loads and can describe its screen.
- The screen keeps its state if the old and new screen scripts declare the same `screen.version` and `screen.restore(state, old_state)` exists; otherwise it starts again. Change the version when the meaning of the kept fields changes.
- A refused reload, or an error while playing, is written on the screen with the file and line, and the last good version keeps running.
- `run.log` gets `reload ok state kept|restarted ms N` or `reload refused: ...`.

Copy all changed files first and change `reload` last. A release package does not pass `--dev` and never looks at the file. The visual-check gate still applies to packaging; whatever copies files to a device in dev mode should refuse unapproved sprites too.

## Golden frames

`tests/golden/scenario.txt` is the standard run and `tests/golden/step-NN.png` are its frames. `build.ps1 -Test` fails if any pixel differs and writes diff images (changed pixels in magenta) under `target/tmp/golden-diff/`. After an intended change to the picture, run

```
powershell -File hosts/miyoo/scripts/build.ps1 -UpdateGolden
```

then look at every changed PNG before committing it. A device tool can run the same scenario on the Miyoo and compare its captures with these files.

## The screen

The spacing plan is a set of constants in `../core/src/layout.rs`: a title bar with power, endurance and record; the creature in the middle on a 256 x 320 canvas; each part's name in a column beside it, with a thin line to the part; one result line; two actions side by side; a footer of hints. A test lays out every chimera in every pose with the longest strings and fails if a text box overlaps another or the figure, if anything leaves the screen, or if a line ends anywhere but on its own part.

A view can set `skin` to `pocket` to be drawn like a pocket console's: the message and menu panels become edged boxes, the focused action is highlighted with a pixel cursor beside it, and the quit menu and the plain screen's notice and actions are drawn the same way. Absent or nil keeps the plain look; any other name is refused as a contract error.

A view can set `backdrop` to a name under `sprites/` to draw that folder's `backdrop.png` over the whole screen instead of the title bar, figure and footer; a name with no picture is a contract error naming it. With it, `menu = { items = {...}, focus = n, dim = {...} }` draws a pocket box on the open left, one row per item, the red cursor on the focused row and the dim rows unselectable; `prompt` writes one outlined line near the bottom; and `crowd = { { figure = <figure table>, x = n, y = n }, ... }` draws up to four figures at half size under both.

A view that sets `start` is sent the intent `start` when START is pressed instead of opening the pause menu; without it START opens the menu exactly as MENU does. A view that sets `home` gives the pause menu a `Main menu` row, which asks `Lose this game?` and sends the screen the intent `home` on `Yes`. A view that sets `quit = true` asks the host to close the app, as the pause menu's `Quit` does; the host ends the run right after the press that raised it. The Scrapyard screen raises it only on the title menu page, from its last row, `Quit Game`, and never writes or clears a save for it.

The screen script also sees the game's seed as the global `SEED` (set beside `math.randomseed`), so a generator of its own — like the title crowd's — can be seeded from it without drawing `math.random` and moving the run's numbers.

## The figure

The rolled chimera is drawn from the layers in `sprites/` (how they are made, which part gets which art, the visual check and their licence: `sprites/README.md`). The screen script chooses the parts and the pose; the host only composites. A new chimera appears part by part, then settles into a pose: beaten when the player wins, triumphant when the player loses. Moving the focus returns it to standing. The animation always ends, so a settled screen is still.

`run.log` has one `anim` line per reveal step and one `frame` line per settled screen, each with its draw and present time. `--frames` writes the reveal steps as `anim-NN-K.png` beside `step-NN.png`.

`-Package` refuses to build until every sprite is recorded as approved in `sprites/approved.json`.

## Chimera Scrapyard battle screen

`screens/chimera_scrapyard.lua` is a two-creature battle screen: yours on the left, the rival on the right as the front art mirrored. A core health bar and six part pips a side, one message line that tells events one at a time, and a bottom menu: Fight (moves two by two, with uses and source part), Skill and Look. Choosing a target rings that part on its creature (a diamond marks the core) and shows hit chance, part damage and core damage. SELECT opens one creature with its parts named; L and R switch sides. The screen holds no rules.

It runs on the rules in `games/chimera_scrapyard`; the calls and events it uses are listed at the top of the screen script. The game starts on a title over the scrapyard's picture: PRESS START and three bots rolled from the whole parts list, then New game, Continue (dim until a run is saved), Gallery and Credits; the first New game shows How to play first. Then a list of the three ladders with the rules' chance against each boss, worked out a few fights at a time through `tick` (a view that sets `tick = true` is sent `tick` while no button is waiting). Each rung's opponent has a name and says a line as the fight opens and ends, drawn with the run's seed from its own lines and its theme's; each ladder tells a short story at set rungs, each moment once a game (words in the screen script only). Fights follow in order; after a win a part can be salvaged and fitted, and a part fixed or swapped. A loss offers Try again, which restores the robot that began the ladder. Parts without a picture borrow one of the same slot. A run in play is saved as `run.save` under the `--saves` folder (launch.sh passes `/mnt/SDCARD/Saves/RFDStudio`) and Continue takes it back up where it stood, mid-fight or mid-ladder; the lasting record of parts found, rivals met and ladders done lives in `record.save`, which a New game never resets (Start over? asks before a saved run is written over, and the gallery names only the parts the record knows — the rest are ???). A damaged save is said once and set aside as `<kind>.save.bad`; a newer save is left untouched. `tests/test_miyoo_scrapyard_screen.py` drives the screen on the rules from Python. Animation tables are not read yet: each creature carries the name of the clip it should play.

Review frames of every state: `cargo test review_frames -- --ignored`, run in `hosts/core`, writes them to `hosts/miyoo/out/review/battle-states/`.

## Battle shots

A battle view can set `shot` to `wide`, `card` or `impact` and is then drawn from the art in `sprites/battle/` instead of the full-size art; a view without `shot` is drawn exactly as before. The screen supplies every word, number, share and choice; the host places them and learns no rule, event, stance meaning or flag. All new fields are optional:

```
battle = {
  shot       = "wide" | "card" | "impact",
  mine, theirs,                      -- as before; figure.pose names a stance; core.short is the header text
  message, panel,                    -- as before
  foreground = "<scene layer name>", -- wide only
  impact = { by = "mine"|"theirs", from = slot|"core", to = slot|"core", amount = "-12", glancing = false },
  card   = { title, rows = { { label, mine, theirs, mine_share, theirs_share, lead } },
             mine = { name, line }, theirs = { name, line } },   -- lead is "mine", "theirs" or "both"
}
```

- **wide** draws `s55` on `backdrop-wide` (with the named foreground layer composed onto it, once per change of name): a core bar 22 rows high at y 8 and the pips at y 32, figures at (300, 362) and mirrored (480, 362), a compact panel (x 260 to 632) for up to three buttons or one line of at most 23 characters under a message of at most two lines, otherwise the full panel.
- **card** draws `s75` on the dimmed `backdrop-pit`: a title plate, five rows with two bars growing from the middle, name plates and two buttons. Figures at (98, 356) and mirrored (542, 356).
- **impact** draws `s75` on the pit: the attacker at (178, 398), or mirrored at (462, 398) when `by` is `theirs`; the defender moved sideways only, so the struck part lands 18 pixels past the strike point (`hand` of an arm, `foot` of a leg, `middle` of a head or chest, `core` is the chest), at least 120 pixels from the attacker and no further right than 560 (left than 80). The burst is centred on the struck part, the amount drawn at scale 4 above it.

Figures may start off the screen and are clipped on all four sides. `sprites/battle/used.json` lists the stances each size uses; nothing else is ever read. Only the parts the two creatures wear are decoded, when a view with a `shot` first needs them, and parts nobody wears any more are dropped. A stance a size does not list, or a part with no picture, is reported and left out; a `shot` with no battle folder, or an unknown foreground layer, is a view error shown like the others. A dev reload builds the picture store again.

Each load logs `battle_load files N bytes B ms T` (decoded pictures), then `battle_mem held_bytes B rss_kb K` (`K` from the process status on Linux, `-` elsewhere). The tests are in `hosts/core/src/battle_view_tests.rs`; the golden frames are `tests/golden_battle_view/*.png`, rewritten only by `UPDATE_GOLDEN=1 cargo test battle_view_tests` run in `hosts/core`. Look at every frame before committing a change.

## Install

Copy that folder to `/mnt/SDCARD/App/RFDStudio/` on the device, with a card reader or a device tool of your choice. Device tooling is not part of this repository. If `RFD Studio` is not listed under Apps afterwards, restart the device.

Security: the stock firmware's network access is not protected. If you transfer files over the network, keep the device's Wi-Fi off the rest of the time, never use a shared or public network, and never write the device address into a file in this repository.

## In the app

D-pad moves focus (left and right between the two actions), A confirms, B cancels, MENU opens the pause menu (with `Main menu` where a view offers the way home), and START answers a screen that asks for it — like PRESS START — or opens the pause menu where none does.

`launch.sh` always returns 0 to the stock menu. The app's real exit code is the last line of `run.log`.

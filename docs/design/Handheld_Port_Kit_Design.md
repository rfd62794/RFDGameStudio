# Handheld port kit: boxes, harness, Start menu and settings

Plan, 2026-11-29. The handheld work below is on branches; none of it is on `main` yet.

## What can be reused today

| Piece | Where | Used by |
|---|---|---|
| Shared engine | `hosts/core` | Chimera Scrapyard and Chimera Wilds screens |
| Handheld and PC window harnesses | `hosts/miyoo`, `hosts/pc` | the same two |
| Scripted headless play and reference frames | `hosts/miyoo/tests` | the same two |
| Tutorial layer | `engine/systems/tutorial.lua` | built to be shared; no second user yet |

## Text boxes as a component

The blue boxes and red cursor are a look inside `hosts/core`. A screen asks for it with one view field,
`skin = "pocket"`, and gets it in menus, dialogue and the pause menu with no drawing code of its own.
Next: one module that owns the box and cursor drawing, and a colour set a game may choose.

## Porting a game

1. Rules: pure Lua under `games/<id>/`.
2. Screen: `hosts/miyoo/screens/<id>.lua`, which turns rules into views and button presses into calls.
3. Art: shapes drawn in code (`ts/tools/miyoo-art`), looked at by a person before it ships.
4. Proof: a button script with reference frames, then a package.

Still missing: a written screen contract, a starter screen to copy, one app folder per game (today
there is one), and a second finished port to prove the kit.

## Candidates

| Game | Fit |
|---|---|
| ScrapCrawl | First choice: small Lua rules, menu play, shares the scrapyard theme |
| Wire & Rust | Small turn-based rules that already use the shared inventory system |
| Derby Sim (horse racing) | Pick-and-watch play, uses the shared odds system |
| Brewfield, Mutant Battle Ball | Fit the model, larger screens to build |
| Slither Rogue, Shoal, SlimeCoin | Need a steady frame loop first |
| Web-only games | Not translated to Lua (ADR-010, ADR-013); a remake is a new native design with its own directive |

Lua rules can lag the web versions. Check that before porting one.

## Start button and pause menu

- START and MENU become separate buttons to the engine.
- On a title screen, START begins the game.
- Elsewhere, START opens: **Resume, Main menu, Settings, Quit**.
- A screen opts in with view fields; a screen that does not keeps today's behaviour.
- Until saving exists, Main menu asks first, because progress is lost.

## Settings

A row appears only when it works. The engine owns the rows every game shares; a screen declares its own.

| Step | Rows | Needs |
|---|---|---|
| 1 | Text boxes: Classic or Plain | pause menu |
| 2 | Settings are remembered; Difficulty; Erase save (asks twice) | saving |
| 3 | Animations on or off; Text speed | animation timer |
| 4 | Music and Effects volume | sound |

## Order

Boxes, then Start and pause menu, saving, remembered settings, title screen, animation, sound.

# Chimera Scrapyard: roadmap to a full game

Draft 1, 2026-11-30. Owner direction: build a roadmap and finish line that match the average scope and scale of Game Boy
Advance (GBA) games, and make it feel like a genuine one. No fixed date. Every stage ends in a build that plays on the
handheld.

This document sets order and targets. The older design documents still describe the features; where this file settles
a conflict between them, it says so in section 7. Calls marked **proposed** were approved by the owner on 2026-11-30
("I approve all recommendations") and can still be changed. The size of the finish line in section 1 is under review.

## 1. The finish line

Medians from a sample of 54 GBA titles. "Closest" means 27 creature-collecting, tactics and dungeon games. Range is
the middle half (25th to 75th percentile) unless the evidence is thin. Playtimes come from a third-party copy of a
public playtime database (crawled 2025-07-31), and the sample was hand-picked, not random.

| Measure | Finish line | Range seen | Evidence | Today |
|---|---|---|---|---|
| First finish | **24 hours** | 19 to 29 | good (n=27) | about 1.5 to 3 hours, estimated |
| Everything collected | **47 hours** | 36 to 108 | medium (n=29, all turn-based; the closest group's 64 is inflated by trading) | no collection end |
| Battle areas | **45** | 30 to 46 | thin (n=5) | 9 names, 0 drawn |
| Map regions | **9** (3 per act) | 6 to 9 | weak, judgement | 3 ladders in a list |
| Gallery entries | **200** | 180 to 440 | thin (n=4) | 30 parts |
| Named cast | **20**, of them 4 to 6 leads | 4 to 44 | weak (n=4) | 18 voices written, 15 appear |
| Enemy entries | **110** from about 30 families | 27 to 113 | very weak | 19 named opponents |
| Music, jingles included | **36** (about 28 loops, 8 jingles) | 28 to 53 | good (n=16) | 2 songs on a branch, handheld silent |
| Endings | **3** | 3 to 5 | thin (n=3) | none |
| Save slots | **3** and one suspend | 1 to 3 | judgement | 1 autosave |

**Proposed:** the 200 gallery entries are about 120 parts, 20 bodies, 20 characters and 40 lore pieces and lost things.
Counting 200 parts instead would need about 600 part pictures at today's three poses each.

### What 24 hours means here

This is a run-based game, so "first finish" counts failed runs. At an estimated 5 minutes a fight, 24 hours is close
to 290 fights, or about 35 runs of 40 minutes. 45 areas alone cannot fill that: rotating cast, events, hidden places
and new story beats must make repeat runs worth playing. The earlier run design (first ending near run 15) is about
half this length. **Proposed:** aim the first ending near run 30 to 35, and measure real minutes in stage 2 before
building the other eight regions.

## 2. Where it stands

| Working in some form (not on the main branch) | Designed only |
|---|---|
| Title and menu, how-to pages, credits | World map, roads, hidden places, gates |
| Fights with parts, breaking, salvage, equip | Events between fights |
| Autosave and continue | Rotating cast, the home yard, lost things |
| Parts gallery | Frames and spare frame, Scrap economy |
| Talk screen and three chapters of lines (acts 2 and 3 are old drafts) | Story turns, finale, endings, after-game |
| PC window version run from source | Animation, backgrounds, portraits, settings, web and mobile |

Hard facts that shape the order:

- The handheld build and the newer rules are on **separate branches** with merge conflicts and **different save
  shapes**.
- The handheld player **has no audio code**. Music and sound effects exist as unmerged work with nothing to play them.
- The screen redraws on button presses and holds; **there is no animation timer**.
- Animation and effects work exists in TypeScript only.

## 3. Stages

Each act is about a third of the finish line.

| Stage | Name | Adds | Done when |
|---|---|---|---|
| 0 | **One game** | Join the branches and saves; act 2 and 3 text; settle section 7; clean test of New Game | One branch on main; a copy of a real handheld save loads with nothing lost; installed and played |
| 1 | **It feels right** | Frame timer, proven device audio, sound effects, first music, hit flash, shake, damage numbers, transitions, text speed, settings, pause, 3 slots and suspend | Feel checks A in section 5 pass on the handheld |
| 2 | **One region, finished** | One region at final quality: map screen, 5 areas with art, events, one hidden place, portraits, its music, opening 15 minutes | A new player reaches the checks in section 5 B; minutes per area and effort per content piece are measured; finish line re-checked |
| 3 | **Act 1** (first release) | 3 regions, 15 areas, about 67 gallery entries, about 7 cast, 12 music files, home yard, lost things, rotating cast, act 1 story turn | About 8 hours of play; handheld and PC builds; release checks pass |
| 4 | **Act 2** | 3 more regions, brands, frames and workshop, the loss and the optional return | About 16 hours; a stage 3 save carries forward |
| 5 | **Act 3 and the finale** | Last 3 regions, the Arranger, 3 endings | About 24 hours to a first ending |
| 6 | **Complete** | After-game, full gallery, harder route, balance, web, then mobile and tablet | About 47 hours to collect everything; each platform proven on a real device |

## 4. Order inside the early stages

**Stage 0**

1. Save join first: one upgrade path from the handheld's record to the newer one, keeping heard lines, tested with a
   copy of a real save.
2. Merge rules and screen; redo reference pictures.
3. Add the act 2 and 3 rewrite; keep the four new loss talks off until the loss exists.
4. Split the large screen script (about 2,200 lines) before more screens go into it.
5. Fix open review notes: chapter 2 and 3 talk faults, once-only lines lost when quitting mid-talk.

**Stage 1**

1. Frame timer (needed by every moving thing).
2. Audio proof on the device, then playback, then sound effects, then music.
3. Pixel grid and fighter size decision **before** any bulk art. **Proposed:** try art drawn at 320x240 and doubled
   against today's 640x480 on the device, and pick one.
4. Hit feedback, measured on the device (drawing already uses much of each frame).
5. Save slots and suspend, with a test that saves, loads and compares everything.

**Tools that must exist before content scales (during stages 1 and 2)**

- Map checker: unknown places, dead links, unreachable areas.
- A separate random stream per named place, so adding content does not reshuffle old runs.
- Shared "when" conditions for tutorial, lost things, secrets and events (the studio rule language).
- A play bot that proves every offered action can succeed.
- Background and portrait art scripts with the visual approval step.

## 5. Feel checks

**A. Handheld (stage 1, then every release)**

1. Art sits on one pixel grid; scaling is a whole number.
2. 99 of 100 frames drawn within the chosen frame budget over a 10-minute run.
3. A button press shows a response within 3 frames in menus, always under 100 ms.
4. No dropped presses in a 100-press script.
5. Cursor move, confirm, cancel and invalid action each have a sound.
6. A hit shows recoil or flash within 4 frames, with its sound on the same frame.
7. Nothing flashes more than three times a second.
8. Text waits for the player; three speeds including instant.
9. Battle animation can be full, short or off.
10. Loads and transitions under 1 second.
11. Suspend at any map screen or battle turn restores the same state.
12. A power cut during a save never loses the previous good save.
13. Music and effect volumes are separate and remembered.

**B. First hour (stage 2)**

1. Control within 60 seconds of New Game (opening can be skipped).
2. First fight by minute 5; first part swap, done by the player, by minute 10.
3. First map choice and a visible long goal by minute 15.
4. Teaching prompts of 8 words or fewer, shown once, replayable from help.
5. After a failed run, a new run starts in 3 presses and brings at least one new line or unlock.
6. The collection screen shows seen, owned and total.

**Every release:** fully playable offline from a cold start; a save from every earlier release loads.

## 6. Ideas to bring in from the old project

From the concept library (`docs/research/`, pull request 317). Candidates, not yet designed in.

| Stage | Idea |
|---|---|
| 1 | Show likely results before a choice; the target flashes before an opponent moves |
| 2 | Places known as unknown, rumoured, seen or cleared; events planned into the gaps between fights; a room that brightens with closeness |
| 3 | Characters who warm up over visits; how each companion joined; a yard where habits show who residents are; cues for stage-play scenes |
| 4 to 6 | Words that unlock replies; a keepsake after each run; marks left by earlier runs |

## 7. Conflicts settled (proposed unless marked)

| Question | Call |
|---|---|
| Finale | The Arranger, asked to play a new part (owner's direction); older switch ending is retired. Needs one finale outline in stage 3 |
| Story voice | The all-ages rework wins; difficulty stays gentle as a separate choice |
| Handler and controller | The all-ages rework wins; rewrite older drafts to match |
| Map | The branching web map with three gates; stage 2 builds one region of it |
| Opening roads | A road opens by clearing the one before; gates open by number of bots freed |
| Fights per clear | The map design's count is a starting point; stage 2 measurement sets it |
| Fight length | Accept about 13 turns; shorten messages and speed animation before changing rules |
| Spare frame | Built from saved parts (owner's direction); other body shapes arrive later as patterns |
| Saves | Story and run per slot; collection and discovery shared across slots (owner's direction on lasting discovery) |
| Frame rate | 60 where measured, never below 30 with effects |
| Makers | Give each its own habit before adding more makers |
| Ask or take choice | Changes ending lines, never locks an ending |
| Missing designs | Short notes needed: settings and help, portraits, PC and web layout, touch, after-game, packaging per platform |

## 8. Who does what

| Who | Work |
|---|---|
| Devin | Builds from one directive per slice, queued in stage order; never two builders in one area |
| Claude | Designs, story and dialogue, review, checks, packaging and install |
| Owner | Plays each build on the handheld; decides what feels wrong; may change any proposed call |

## 9. Risks

1. **Scale.** The finish line is roughly ten times today's play time. Stage 2 exists to measure the real cost before
   committing to eight more regions.
2. **Art volume** is the largest load: parts, 45 backgrounds, portraits, bodies. No AI art; shapes drawn by code.
3. **Sound on the device** is unproven.
4. **Frame time** is tight for effects.
5. **Saves** must survive every stage.
6. **Weak numbers:** area, cast, enemy and ending targets rest on few data points.

## Sources for the numbers

- Playtimes: third-party snapshot of a public playtime database, crawled 2025-07-31
  (https://github.com/Ayyankhan101/An-Analysis-of-Video-Game-Playtime-Trends).
- Music file counts: public GBA music-set listings, which include jingles.
- Areas, cast, enemy and ending counts: public encyclopaedia and wiki pages; several seen only as search summaries.
- The per-title table is kept outside this public repository, which does not name other games.
- Checks A and B draw on public accessibility, response-time and tutorial guidance and on judgement.
- Today's counts and play time: a read of the project branches on 2026-11-30; nothing was timed with a player.

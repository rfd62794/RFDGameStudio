# Chimera Scrapyard: roadmap, finish line and timeline

**Current plan:** [the long-term roadmap](Scrapyard_Long_Term_Roadmap.md) (generated from `docs/roadmap/scrapyard.yaml`).

**Paused 2026-11-30.** The owner chose a short story first: `Scrapyard_Short_Story_MVP_Design.md`.

Draft 2, 2026-11-30. Owner direction: a complete game of about **8 to 10 hours** that feels like a genuine Game Boy
Advance (GBA) game. The purpose is to **finish a project and build a frame** the studio can reuse. Draft 1 matched GBA
averages (24 hours); that is now only a possible later expansion. Every stage ends in a build that plays on the
handheld.

This document sets order and targets. Older design documents still describe the features; where this file settles a
conflict between them, it says so in section 8. The owner approved the calls here on 2026-11-30 ("I approve all
recommendations") and can still change any of them.

## 1. The finish line

| Measure | Finish line | Today |
|---|---|---|
| First finish | **8 to 10 hours** (about 12 to 15 runs of 40 minutes) | about 1.5 to 3 hours, estimated |
| Everything collected | about 20 hours | no collection end |
| Roads | 5, on the branching web map | 3 ladders in a list |
| Battle areas | 21: 15 main (3 per road) and 6 hidden | 9 names, 0 drawn |
| Gallery entries | 100: 60 parts, 40 characters, lore pieces and lost things | 30 parts |
| Named characters | 18 | 18 voices written, 15 appear |
| Enemy entries | 40 | 19 named opponents |
| Music, jingles included | 20 | 2 songs on a branch; handheld silent |
| Endings | 3 | none |
| Save slots | 3 and one suspend | 1 autosave |

For scale, from a hand-picked sample of 54 GBA titles: turn-based games typically run 19 to 29 hours to a first
finish, action-adventures about 8. Playtimes come from a third-party copy of a public playtime database (crawled
2025-07-31, https://github.com/Ayyankhan101/An-Analysis-of-Video-Game-Playtime-Trends). The per-title table is kept
outside this public repository, which does not name other games.

## 2. The frame

The second goal: a **second game can start from these parts** by writing data and art, not new engine code.

| Frame part | Built in stage |
|---|---|
| Save upgrade path and a save, load and compare test | 0 |
| Text boxes, menus, paging, split out of the game screen | 0 |
| Animation timer, hit feedback, transitions | 1 |
| Sound and music playback on the handheld, from data files | 1 |
| Settings, pause, slots, suspend | 1 |
| Map data and checker, a random stream per named place, shared "when" rules | 2 |
| Art scripts for backgrounds and portraits, with visual approval | 2 |
| Story state, dialogue chooser, gallery and collection | 3 |
| Play bot, release checklist, packaging | 3 |
| Web player | 6 |

A part moves into shared studio code only when a second user is real or clearly coming. **Frame done:** a tiny second
game runs on the handheld using these parts with no engine changes.

**Test of the frame:** from stage 4 on, new content should need mostly data and art. If it keeps needing engine code,
fix the frame before adding more content.

## 3. Where it stands

| Working in some form (not on the main branch) | Designed only |
|---|---|
| Title and menu, how-to pages, credits | World map, roads, hidden places |
| Fights with parts, breaking, salvage, equip | Events between fights |
| Autosave and continue | Rotating cast, home yard, lost things |
| Parts gallery | Frames and spare frame, Scrap economy |
| Talk screen and lines for three chapters (2 and 3 are old drafts) | Story turns, finale, endings, after-game |
| PC window version run from source | Animation, backgrounds, portraits, settings, web and mobile |

Facts that shape the order: the handheld build and the newer rules are on **separate branches** with conflicts and
**different save shapes**; the handheld player **has no audio code**; there is **no animation timer**; animation and
effects work exists in TypeScript only.

## 4. Stages and timeline

Dates are **estimates with low confidence**. They assume part-time owner testing, agent building, and about 45 build
slices (one directive each). The only measured pace is a two-day burst of intense work, none of it yet on the main
branch, so it is not a sustained rate. Re-date after stage 1 and again after stage 2.

| Stage | Name | Slices | Target | If slower | Done when |
|---|---|---|---|---|---|
| 0 | One game | 5 | Dec 6 | Dec 13 | One branch on main; a copy of a real handheld save loads with nothing lost |
| 1 | It feels right | 10 | Dec 20 | Jan 10 | Feel checks A pass on the handheld |
| 2 | One road, finished | 10 | Jan 3 | Feb 7 | Feel checks B pass; cost per area and per art piece measured; timeline re-dated |
| 3 | Act 1 (first release) | 6 | Jan 17 | Mar 7 | About 3 hours of play; handheld and PC builds |
| 4 | Act 2 | 5 | Jan 31 | Mar 28 | About 6 hours; a stage 3 save carries forward |
| 5 | Act 3 and finale | 4 | Feb 14 | Apr 11 | 8 to 10 hours to a first ending |
| 6 | Complete | 5 | Feb 28 | Apr 25 | After-game, full gallery, web build, frame test with a tiny second game |

### Content by stage (running totals)

| Stage | Roads | Areas | Gallery | Music | Playable |
|---|---|---|---|---|---|
| 1 | 3 (as today) | 9 names | 30 | 4 | as today |
| 2 | 1 finished | 4 (3 main, 1 hidden) | 40 | 6 | about 1.5 hours finished quality |
| 3 | 2 | 8 | 55 | 10 | about 3 hours |
| 4 | 4 | 16 | 80 | 15 | about 6 hours |
| 5 | 5 | 21 | 90 | 20 | 8 to 10 hours |
| 6 | 5 | 21 | 100 | 20 | about 20 hours to collect all |

### Order inside the early stages

**Stage 0:** (1) one save upgrade path from the handheld record to the newer one, keeping heard lines, tested with a
copy of a real save; (2) merge rules and screen, redo reference pictures; (3) add the act 2 and 3 text, with the four
loss talks off until the loss exists; (4) split the large screen script (about 2,200 lines); (5) fix open review notes:
later-chapter talk faults, once-only lines lost on quitting mid-talk, New Game not replaying the story in a test.

**Stage 1:** (1) animation timer; (2) audio proof on the device, then playback, sound effects, first music; (3) pixel
grid and fighter size decision before any bulk art (try 320x240 doubled against today's 640x480 on the device);
(4) hit feedback, measured on the device; (5) settings, pause, 3 slots and suspend.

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

## 6. Cut lines

If a stage runs past its "if slower" date, cut in this order and keep the date moving: hidden areas (6 down to 3),
gallery entries (100 down to 80), enemy entries, web and mobile (move after completion), frames and Scrap depth.
Never cut: save safety, sound, hit feedback, the three acts, an ending.

## 7. Ideas to bring in from the old project

From the concept library (`docs/research/`, pull request 317). Candidates, not yet designed in.

| Stage | Idea |
|---|---|
| 1 | Show likely results before a choice; the target flashes before an opponent moves |
| 2 | Places known as unknown, rumoured, seen or cleared; events planned into the gaps between fights; a room that brightens with closeness |
| 3 | Characters who warm up over visits; how each companion joined; a yard where habits show who residents are; cues for stage-play scenes |
| 4 to 6 | Words that unlock replies; a keepsake after each run; marks left by earlier runs |

## 8. Conflicts settled

| Question | Call |
|---|---|
| Finale | The Arranger, asked to play a new part (owner's direction); the older switch ending is retired. Needs one finale outline in stage 3 |
| Story voice | The all-ages rework wins; difficulty stays gentle as a separate choice |
| Handler and controller | The all-ages rework wins; rewrite older drafts to match |
| Map | The branching web map: 5 roads; stage 2 finishes one |
| Opening roads | A road opens by clearing the one before; gates open by number of bots freed |
| Fight length | Accept about 13 turns; shorten messages and speed animation before changing rules |
| Spare frame | Built from saved parts (owner's direction); other body shapes arrive later as patterns |
| Saves | Story and run per slot; collection and discovery shared across slots (owner's direction on lasting discovery) |
| Frame rate | 60 where measured, never below 30 with effects |
| Makers | Give each its own habit before adding more makers |
| Ask or take choice | Changes ending lines, never locks an ending |
| Missing designs | Short notes needed: settings and help, portraits, PC and web layout, touch, after-game, packaging per platform |

## 9. Who does what

| Who | Work |
|---|---|
| Devin | Builds from one directive per slice, queued in stage order; never two builders in one area |
| Claude | Designs, story and dialogue, review, checks, packaging and install |
| Owner | Plays each stage build on the handheld (about one evening per stage); decides what feels wrong |

## 10. Risks

1. **Review and merge, not building, is the bottleneck:** much finished work is still off the main branch.
2. **Art volume** is the largest load: parts, 21 backgrounds, portraits. No AI art; shapes drawn by code.
3. **Sound on the device** is unproven.
4. **Frame time** is tight for effects.
5. **Saves** must survive every stage.
6. **Pace** depends on free-model limits, laptop memory and long test runs.

# Chimera Scrapyard: the short story (MVP)

2026-11-30. Owner direction: boil it down; the biggest need is **visual scenes that show the player**, an opening set
of story beats, and a scene between each fight. It can be very pre-scripted. Approved: "I approve all
recommendations". This file replaces the long roadmap as the current goal; that roadmap is paused, not deleted.

## 1. What the player gets

New Game, five opening scenes, three fixed fights with scenes around them, an ending, credits. About 15 minutes
(estimate). One path, no choices outside the fights.

## 2. Storyboard

Mock-ups drawn by `scrapyard_mvp/storyboard.py` from the game's own part pictures and shapes (no generated art).
They set composition and tone; pixel polish comes in the build. Section 3 is the script of record where a picture
shows a shorter or older line.

![Opening and first fights](scrapyard_mvp/storyboard-1-intro-and-fights.png)
![Queen and ending](scrapyard_mvp/storyboard-2-queen-and-ending.png)

## 3. Script

One row is one text box. "new" marks a line written for this version; the rest already exist.

| Step | Speaker | Box | Picture |
|---|---|---|---|
| Opening 1 | (none) | Something falls out of the dark. (new) | A bot falls across the night sky |
| Opening 2 | Handler | Easy now. I have the remote. | You lie in the scrap beside an old controller |
| Opening 3 | Handler | You walk. I steer. / I think that is how we did it. | You stand, one arm missing |
| Opening 4 | Wobble | BOO. I am the Scary One. / ...Have you seen a gold bolt? | Wobble comes in |
| Opening 5 | Handler | The Queen keeps all that falls. / Maybe she kept who you were. (new) | Her heap, crown and bolt |
| Before fight 1 | Clank | CLANK SAW THE BOLT. / CLANK TELLS FOR A FIGHT. | You and Clank |
| Before fight 1 | Handler | You could just tell us. | |
| Before fight 1 | Clank | THEN YOU WOULD LEAVE. | |
| **Fight 1** | | Clank | |
| After 1 | Clank | CLANK! Queen took it. CLANK! | Clank sits down |
| After 1 | Handler | Good. Take what you need. / ...Did we ask? | His arm becomes yours |
| Before fight 2 | Zip | Message for you! / No name. Probably you. | Zip and an envelope |
| Before fight 2 | Handler | What does it say? | |
| Before fight 2 | Zip | Catch me and see! (new) | |
| **Fight 2** | | Zip | |
| After 2 | Zip | It's for the Queen. / She never opens these. (new) | You take the letter |
| Before fight 3 | Junk Queen | ALL SHINY THINGS ARE MINE! | Crown, bathtub throne, boxes |
| Before fight 3 | Handler | Even the dull ones? You kept / those too. | |
| Before fight 3 | Junk Queen | Impertinent. / ...They needed somewhere dry. | |
| **Fight 3** | | Junk Queen | |
| Ending 1 | Junk Queen | A letter. Read it. / My eyes are... rusty. | The letter held up |
| Ending 2 | Handler | It says: keep them safe. / We will come back and ask. | |
| Ending 3 | Junk Queen | Nobody came. / ...So I did it right so far. | |
| Ending 4 | Junk Queen | Open the boxes. / Take the bolt to its owner. | Boxes open |
| Ending 5 | Wobble | My bolt. Somebody painted it. / Their brush went over the edge. | Wobble holds it |
| Ending 6 | Wobble | They said, so I'll know you. / They knew me. | |
| Ending 7 | Junk Queen | Little walker, who steers you? | The Queen looks at you |
| Ending 8 | Handler | I do. I have the remote. | |
| Ending 9 | Junk Queen | I see no one beside you. | |
| Ending 10 | Handler | Look at your hand. / Where did the remote go? | Your hand, large; the controller dark |
| Ending 11 | Handler | I can't see it. / I can't see any of me. | |
| End | | THE END, credits | You and Wobble |

## 4. Rules

- A press goes to the next box; held A plays on; START skips to the next fight.
- Fights use today's rules. Foes and their bodies are fixed. Difficulty is gentle: a player pressing A should usually
  win.
- A lost fight offers **Try again** at that fight, without replaying its scene.
- The game saves at each fight and at the end. Continue resumes there. New Game replays every scene.
- The first fight shows one short hint in place of the help pages.
- Menu: New Game, Continue, Credits.

## 5. Left out

Ladder list, camp screen (fix and swap), choosing a part after a win, the other two ladders, random foes and events,
the gallery, the world map, frames, currency, sound, web and mobile. The code stays; the new path does not use it.

## 6. Build

Start from the talk-screen build (branch `directive/rfdgamestudio-scrapyard-dialogue-selector-and-s-ec8622`,
`50d2817a`). Do not merge the integration branch for this: no save joining is needed. Each slice ends in a build that
plays.

| Slice | Work | Done when |
|---|---|---|
| 1 Scene screen | A view with a backdrop, up to two full-size figures, a name box and three lines | A scene shows on the handheld |
| 2 Story path | Scenes as data; New Game to the end in order; save and Continue; Try again | The whole story plays from a clean card |
| 3 Pictures | Backdrops, controller, bolt, crown, bath, boxes, letter, from the storyboard script; art approval | Matches the storyboard on the device |
| 4 Polish | Hit flash and shake; fixes from the owner's play | The owner plays it through without a snag |

Check early: today's backdrop screens have no text box and draw figures at half size; the rules may require all six
parts (the player starts without a right arm; if so, say so and propose the smallest change); frame time with two
full-size figures.

Target (estimate): whole story playable 2026-12-03, finished 2026-12-06.

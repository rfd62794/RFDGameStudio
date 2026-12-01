# Chimera Scrapyard: the short story (MVP)

**Current plan:** [the long-term roadmap](Scrapyard_Long_Term_Roadmap.md) (generated from `docs/roadmap/scrapyard.yaml`).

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
| Ending 10 | Handler | Look at your hand. | The controller in your hand flickers |
| Ending 11 | Handler | Where did the remote go? | It fades away; the hand stays, and it is metal |
| Ending 12 | (no name) | I can't see it. / I can't see any of me. | Your hand alone; the fingers move |
| End | | THE END, credits | You and Wobble |

### The reveal (owner's direction, 2026-11-30)

![Held, fading, your hand](scrapyard_mvp/reveal-strip.png)

![Moving reveal](scrapyard_mvp/reveal-mockup.gif)

The controller **literally fades from view** and leaves the robot hand underneath: yours, which you thought was being
held or guided. Until then every Handler scene shows the controller resting in a hand kept in deep shadow. At the end
it flickers twice (slowly), dissolves pixel by pixel as the hand lights up, and the Handler's name box goes with it.
This replaces the twist panel in the storyboard.

## 4. The look (approved)

The owner approved the storyboard's story beats and its look on 2026-11-30: "that needs to become reusable, as it
feels good". Build it as a **scene and fight kit** that a second game can use by supplying data and pictures: actors,
backgrounds, name and text boxes, health bars, part tags, move cards, banners, motions, and one colour file. Drawing
belongs to the host, order and words to data; no game rules in the kit. Shared engine code by default (ADR-014).

Three backgrounds are reused across the story: yard, road, throne.

## 5. Motion

![Moving mock-up](scrapyard_mvp/fight-mockup.gif)

All motion moves whole part pictures; no new drawings.

| Motion | How |
|---|---|
| Walk in | Slides from off screen with a small bounce |
| Talk | Text types out; a press finishes the box, the next press goes on |
| Fight opens | A FIGHT! banner slides across, then bars and cards appear |
| Attack | The fighter steps in and the attacking part flies out and back |
| Hit | White flash, screen shake, burst, number, bar drains with a white trail |
| Block | Shield and a small number |
| Part breaks | The part turns grey and throws sparks |
| Knock out | K.O. banner, the loser takes the beaten pose |

Motion runs on a steady beat from the host (today ticks run as fast as the device draws). Nothing flashes more than
three times a second. A press skips any motion.

## 6. Fights

![Fight screen](scrapyard_mvp/fight-screen.png)

Turn based, shown like a side-on fighting game: two fighters, one bar each, six small part tags, every card in one view.

| Rule | Detail |
|---|---|
| One choice a turn | One card. No target list |
| Cards | Eight small cards in one view, no scrolling: columns High, Mid, Low, then Block and mend. A coloured edge and a word name the height; no bar diagrams. A missing or broken part leaves its card blank, in place |
| Height | High: Headbutt, Piston Slam. Mid: Rake, Bump. Low: Kick, Dash. Defend: Block, Shore Up |
| Routing | HIGH strikes the head, then arms; MID the chest; LOW the legs. A height with nothing left routes to MID |
| Stance | Before you choose, the foe shows the height it guards. A guarded blow lands on an arm for less |
| Block | Halves the foe's next blow (today's brace) |
| Core | Opens when the chest breaks; MID blows then strike it. An empty core ends the fight |
| The bar | The long part is chest armour, the short inner part is the core |
| Parts | A broken part greys out and its card goes. A plain MID Bump is always there, so no fight can get stuck |
| Pace | About 5 or 6 turns a fight (to be tuned). Foe stances follow a fixed pattern per foe |

## 7. Other rules

- START skips a scene; held A plays on.
- A lost fight offers **Try again** at that fight, without replaying its scene.
- The game saves at each fight and at the end. Continue resumes there. New Game replays every scene.
- The first fight shows one short hint in place of the help pages.
- Menu: New Game, Continue, Credits, **Quit Game**.

## 8. Left out

Ladder list, camp screen (fix and swap), choosing a part after a win, choosing a target, the other two ladders,
random foes and events, the gallery, the world map, frames, currency, sound, web and mobile. The code stays; the new
path does not use it.

## 9. Build

Start from the talk-screen build (branch `directive/rfdgamestudio-scrapyard-dialogue-selector-and-s-ec8622`,
`50d2817a`). Do not merge the integration branch for this: no save joining is needed. Each slice ends in a build that
plays, so work can stop after any of them. Rules and screen stay in separate changes (ADR-025).

| Slice | Work | Done when | Target (estimate) |
|---|---|---|---|
| 1 Scenes that move | Scene view: backdrop, two full-size actors, name box, text; walk in; steady beat | A scene plays on the handheld | 2026-12-02 |
| 2 Story path | Scenes as data, New Game to the end, save, Continue, Try again, Quit Game; today's fight screen | The whole story plays | 2026-12-04 |
| 3 New fight | Height, routing, stance and Bump in rules; then bars, tags and cards | All three fights use it | 2026-12-08 |
| 4 Impact | Attack, hit, block, break and knock-out motions; pictures and props; fixes from the owner's play | The owner plays it through without a snag | 2026-12-13 |

Check early: today's backdrop screens have no text box and draw figures at half size; the rules may require all six
parts (the player starts without a right arm; if so, say so and propose the smallest change); frame time with two
full-size figures in motion (the last device run averaged about 42 ms a frame).

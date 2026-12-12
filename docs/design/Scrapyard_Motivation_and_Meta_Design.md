# Why we fight, and what the runs build

Draft, 2026-11-29. This is the spine: where it differs from the story or earlier designs, this wins.
Names are working names.

## 1. In one breath

You fell through the black hole and woke rebuilt. So did everyone here. **The Arranger** collects what
falls, has it remade, and casts each one in a part: the Hero, the Queen, the Giant, the Villain. The
yard is a stage and the fights are its show. You are going to **give everyone back the right to
choose**, yourself included.

## 2. Who and what

| Thing | What it is |
|---|---|
| The black hole | How things arrive. The three-note signal drew you near; who sends it comes late. |
| The rig | Mends and remakes whatever lands, without asking. |
| The Arranger | A fussy showman who wants every piece in its place. Not a monster; certain it is being kind. |
| A role | A script laid over a bot: its look, its habits, its catchphrase. |
| Memory | What is left of who someone was. Parts carry it. |
| Those who ask first | Bots who have slipped their script: the start of the Rebellion. |

### The three house rules, written into every bot

1. Play your part.
2. Keep your shape.
3. Do not ask.

Breaking the third is the whole game.

## 3. What each part of play now means

| Play | Story |
|---|---|
| A run | One performance. Falling ends the show and the Arranger resets the stage. |
| The lasting record | What the shard remembers when the stage forgets. |
| Giving a part back | Returning a memory; the owner's script cracks. |
| Returning a Lost Thing | The moment a character remembers why it mattered. |
| Dialogue | Scripted catchphrases first. As a character wakes, plain speech in their own voice. |
| Catalogues and marks | The Arranger's labels. Keepers file them, until they start asking whose. |
| Alpha bots, dusk places | First drafts the Arranger shelved. |
| Your remote | A prop. You were cast as the Hero who steers. |

> Junk Queen, scripted: "ALL SHINY THINGS ARE MINE!"
> Junk Queen, waking: "I was keeping them for somebody."

## 4. Three motives, near to far

| Reach | You want | You get |
|---|---|---|
| This run | Get through the road; find one thing | Scrap, a part, a hint |
| Across runs | Remember who you and others were | Bodies, patterns, stories, free characters |
| The whole game | Break the script for everyone | The gates, the Arranger, an ending |

## 5. The Rebellion grows at the Yard

A character who is freed moves to **the Yard** and helps. The Yard visibly fills.

| Freed | The Yard gains |
|---|---|
| Wobble | A friend at the gate, and rumours |
| Sprocket | Trading |
| Mitten | Mending |
| Clank | A bell that rings in a spare frame |
| A keeper | Their catalogue and its patterns |
| Junk Queen | The Lost and Found |
| Frost Giant | A fire: rest and talk between runs |
| One-Eye Smith | The workshop at full strength |

| Rebellion size | Opens |
|---|---|
| 3 free | The second frame's best bench; the first hidden places |
| 6 free | Frost Road's gate and the dusk places |
| 9 free | All three top gates |
| Enough at every gate | The Arranger's stage |

## 6. Acts

1. **The Part You Play** (Rust): you steer as the Hero, until your hand is empty.
2. **The Script** (Frost): the rig, the house rules, and those who ask first.
3. **Taking the Stage** (Forge and the gates): recruit, climb, and meet the Arranger. The Smith has kept
   the rig running because the role says nothing may be lost.

## 7. The ending

You break the Arranger's stage, then **ask the Arranger** too. (Approved.) The story's question stays
last: **do you ask?** The Arranger has never been asked anything either. The earlier endings (Stay, Walk, Answer) then follow for
you. The optional boss in the sky, The Last Shift, remains apart.

## It is a musical

A stage play told with music. The Arranger wrote the script and the score; roles are parts to speak and
to sing. The game uses the theatre's words:

| In play | In the show |
|---|---|
| Title | Overture |
| Act | Act |
| Area | Scene |
| Between fights, events | Intermission |
| A run | A performance |
| Falling | The curtain falls |
| Rotating cast | Understudies step in |
| Boss | The big number |
| Dusk places, Alpha bots | The cut scenes: drafts he removed |
| The Yard | Backstage, where the freed gather |
| The ending | A curtain call where everyone chooses a part |

## The score

The Arranger arranges music too. The world is a pre-written piece and every role is a **part** in it;
the Arranger wants **his** story played as written. Approved ending: we ask him to **play a new part**,
as one player in an orchestra that no longer has a single conductor.

| Idea | In sound |
|---|---|
| The signal | Three notes, a pause, three notes. The game's main motif. |
| A role | A stiff, looping tune, the same every time |
| Waking | The tune loosens and gains phrases of its own |
| The Yard | One theme that gains a player for each character freed |
| The Arranger | A tidy march; at the end it joins the Yard's theme |
| Dusk places | The same tunes, slower and lower. Moody, never frightening. |
| Alpha bots | A bare first draft of that character's tune |

| Character | Voice in the music |
|---|---|
| Wobble | A square wave that wobbles |
| Clank | A bell |
| Junk Queen | Low reedy brass |
| Frost Giant | A slow deep pad |
| One-Eye Smith | Hammered rhythm |

Music is data (notes and voices), synthesised, so parts can be layered by who is free and no samples
are needed. The shared tool is `studio/music/` (branch `feat/studio-music`). Start from the Studio's shared sound module (`ts/src/engine/shared/sfx/`) for names and
events; the handheld needs playback. First sketch: `hosts/miyoo/scripts/music_sketch.py`.

## 8. Still open on purpose

Who built the Arranger, or the rig; who sends the three notes; whether any memory is wholly true;
whether anyone at home still listens.

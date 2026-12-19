# Combat that hits, a tutorial that teaches, and talk between two

Plan, 2026-11-29, approved direction. Adds to `Scrapyard_Characters_and_Dialogue_Design.md`.

## 1. Combat feel

### Reuse first
| Already built | Where | Use |
|---|---|---|
| Effects and particles, with entries for this game's moves | PR #299, `ts/src/engine/fx` | Effect data and its pure `evaluate`; bake to draw lists for the handheld |
| Animation skeleton with handheld frame tables | PR #298, `ts/src/engine/anim` | Body clips, baked |
| Each side's clip name on every battle view | screen `clip(...)`, `hosts/core` | The hook that starts an animation |
| Part pivots and anchors | `sprites/layout.json` | Move one limb, aim at one part |

### Releases
1. **Timer.** A steady frame tick (today's tick only does background work).
2. **Hits.** The attacking limb travels to the targeted part; a short freeze on contact; the part
   flashes; the body recoils; a small shake; a damage number; health drains.
3. **Effects.** Sparks, rings, shields and beams from the effect data, baked once, not written twice.
4. **Bodies.** Idle bob, wind-up, block, stagger, victory, faint.
5. **Breaking.** A broken part drops off and lands.

Budget: a still screen draws in about 9 ms on the handheld; aim for 30 frames a second, measure every
release, use the effect tiers, keep the flash limit, and offer animations off.

### Long range: a 2D fighter
Not planned work. To leave the door open, move data carries wind-up, contact and recovery times, a
reach point and which parts can be hit. Moves keep coming from equipped parts.

### Holding A

Holding A plays on through talk and fights: after a short pause it repeats, a few times a second. In a
fight it takes the highlighted move and target. It stops by itself at any choice that matters (taking
or giving back a part, a reply, a new game, a menu) and stays stopped until A is let go.

## 2. Tutorial

Rules: one idea at a time; the player does it before being told more; first use locks the choices;
always skippable; replayable from the pause menu; learned lessons are kept in the lasting record; a
hint shows once, when it first matters. Built on `engine/systems/tutorial.lua` (steps, locked
choices, one-time hints). The game has no tutorial script yet.

| # | Teacher | Lesson | Passed by |
|---|---|---|---|
| 1 | Wobble | Fight, pick a move, pick a part | One hit |
| 2 | Wobble | A broken part loses its move | Breaking an arm |
| 3 | Clank | Blocking and skills | Blocking a hit |
| 4 | Sprocket | Take a part and wear it | One swap |
| 5 | Zip | Hit chance, and choosing a target | Picking with the odds shown |
| 6 | Junk Queen | Break the chest, then hit the core | Winning the boss fight |
| 7 | Snowplow | Armour and repair | One repair |
| 8 | Skater Sue, Mitten | Aim and healing | One heal |
| 9 | Frost Giant | Moves run out; plan a long fight | A win with a move spent |
| 10 | Kettle, Bellows | Brand sets and set skills (when built) | Wearing a set |
| 11 | Anvil | Reading what a rival is likely to do | A block at the right time |
| 12 | One-Eye Smith | Asking before taking | The final choice |

Taught when it unlocks, wherever the player is: the workshop, the second frame, the spare frame,
secret ladders and the Gallery.

## 3. Every character has a purpose

A character states a story purpose and a play purpose before getting lines. Each purpose has one
main character now; later characters may share a purpose and rotate in.

| Character | Story purpose | Play purpose |
|---|---|---|
| Handler | The memory you lean on | Guide voice |
| Wobble | What was lost can be returned | First steps |
| Clank | Noise hides loneliness | Defence |
| Sprocket | Keeping is not having | Parts |
| Zip | Carries the three-note signal | Targets and odds |
| Junk Queen | First to see no one steers you | Core exam |
| Shiver | Hope seen from far off | Leads into act 2 |
| Snowplow | Trying alone is not enough | Repair |
| Skater Sue | Truth told gently | Aim |
| Mitten | Care for the guard too | Healing |
| Frost Giant | Stopped wondering, can start again | Long fights |
| Kettle, Bellows | A fire kept by taking turns | Sets |
| Tongs | Owning up | A second chance |
| Anvil | Trust has to be earned | Reading rivals |
| Old Ladle | Tired is not cruel | Leads to the Smith |
| One-Eye Smith | Taking so as never to lose | The choice |

## 4. Exchanges

Talk goes both ways: pages alternate between their name box and ours. Our voice follows the story.

| Act | Who answers for us |
|---|---|
| 1 | Handler (the walker is silent) |
| 2 | Handler, fading, and You, finding words |
| 3 | You |

An exchange is picked as one piece, so a reply always fits what was said. At a few story moments the
player picks between two replies, one that asks and one that takes. At first the pick changes what is
said and is remembered; endings may use it later.

### Drafts (`/` is a new line)

Meeting Wobble, act 1
- Wobble: "Have you seen a golden bolt? / It was mine."
- Handler: "Not yet. / We will keep our eyes open."
- Wobble: "You have more eyes than me. / That is good."

You wear Wobble's part
- Wobble: "That used to wave at people."
- Handler: "Then we will wave with it."
- Wobble: "Oh. / Nobody said that before."

Clank, long fight
- Clank: "STILL HERE?"
- Handler: "Still here. Are you tired?"
- Clank: "...CLANK was never asked."

Junk Queen, end of act 1
- Junk Queen: "Little walker, who is steering?"
- Handler: "I am. I have the remote."
- Junk Queen: "I see no one beside you."

Wobble again, act 2
- Wobble: "You sound different."
- You: "I think this voice is mine."
- Wobble: "I like it. It wobbles."

The Smith, act 3 (player chooses)
- Smith: "If it asks first, some say no. / Then they break. Then they are gone."
- Ask: "Then I will sit with them / and ask again tomorrow."
- Take: "Then I take your switch. / I will answer for it."

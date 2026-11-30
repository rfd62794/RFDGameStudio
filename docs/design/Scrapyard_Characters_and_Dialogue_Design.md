# Characters, dialogue and clear menus

Plan, 2026-11-29, approved direction. Lines here are first drafts. Story source:
`docs/design/Scrapyard_Story.md`. For all ages; voice and tone are set by
`docs/design/Scrapyard_All_Ages_Story_Rework_Design.md`.

## 1. The thread every character pulls

The story asks one question: **do you ask before you take?** Each character answers it differently, and
each has something from before that they are holding on to. Winning a part is a moment between two
characters, not a pickup.

## 2. Cast by chapter

| Area | Character | Holds on to | Wants | How they change |
|---|---|---|---|---|
| All | The Handler (a calm voice) | A remote | To keep you whole | Solid, then flickering, then you |
| 1 Crane Dock | Wobble | A golden bolt, now lost | A friend | Nervous to brave |
| 1 Crane Dock | Clank | A broken bell | Someone to hear it | Shouting to listening |
| 2 Scrap Market | Sprocket | Everything | One more thing | Grabbing to trading |
| 2 Scrap Market | Zip | A message with no name | Never to stop | Running to remembering three notes |
| 3 Junk Throne | **Junk Queen** | Things nobody came back for | Someone to come back | Keeping to returning |
| 4 Freezer Dock | Shiver, Snowplow | A warm light seen once | To reach it | Alone to together |
| 5 Icicle Vault | Skater Sue, Mitten | The Giant's secret | To be believed | Whispering to speaking up |
| 6 Frost Hall | **Frost Giant** | The last warm thing | To stop wondering | Guarding to sharing |
| 7 Foundry Floor | Kettle, Bellows | A fire going out | Help | Worrying to taking turns |
| 8 Molten Bridge | Tongs, Anvil, Old Ladle | A borrowed coal | Forgiveness | Hiding to owning up |
| 9 The Big Forge | **One-Eye Smith** | The rig that never asks | Not to lose anyone | Taking to asking |

## 3. How lines are chosen

Every exchange is drawn from one pool, most specific first:

1. **Story beat**: said once, in order, at its place in a chapter.
2. **Situation**: something that just happened in this fight.
3. **Moment**: arriving, hello, winning, losing, rematch, taking a part.
4. **Character**: their own small talk.
5. **Theme**: shared by their area, only when nothing above fits.

- Each pool is a shuffled bag: no line repeats until the rest are used. What has been heard is kept in
  the lasting record, so variety carries across runs.
- At most one mid-fight remark every three turns, so talk never gets in the way.
- A speech page is a name box and up to **three lines of 36 characters**. An exchange is 1 to 3 pages.
- Dialogue is data (`games/chimera_scrapyard/dialogue.yaml`): `id, who, area, kind, when, pages, once`.
  A pure Lua selector picks, so handheld, PC and web say the same things. Tests check line lengths,
  that every character has every moment, and that every situation has a line.

### Situations

You wear their part. You wear a full brand set. You broke their arm, leg or head. They broke yours.
Their core is open. Yours is open. Your core is low. You healed. You blocked. You repeated one move.
A long fight. A win with nothing broken. A comeback win. A rematch after they beat you. Your first time
in the spare frame. You offer their part back.

## 4. Chapter 1 draft: the Rust Yard

A `/` is a new line on the same page.

### The Handler
- Wake: "Easy now. I have the remote. / You walk. I steer." 
- First win: "Good. Take only what you need. / ...Did we ask?"
- Your core is low: "Stay with me. / We have been broken before."
- Act end: "Look at your hand. / Where did the remote go?"

### Wobble
- Beat: "Have you seen a golden bolt? / It was mine before I was... / before I was this."
- Hello: "I practised being scary. / How did I do?"
- Hello: "My knees are new to me. / They argue."
- You broke their arm: "Oh! That one was borrowed. / I think."
- You wear their part: "That used to wave at people. / Please wave with it."
- They win: "I won? I won! / Are you all right?"
- They lose: "Take it gently. / It likes to be held."
- Rematch: "I fixed my wobble. / I found a new one."

### Clank
- Beat: "CLANK saw the bolt. / CLANK tells nobody... for free."
- Hello: "RING THE BELL! / Bell is broke. CLANK is bell."
- Long fight: "STILL HERE? Good. / Nobody stays this long."
- You block: "CLANK hit and you stayed. / Rude. Nice. Rude."
- You offer their part back: "...For CLANK? / CLANK does not have words."
- They lose: "Quiet now. / CLANK can hear the crane sing."

### Junk Queen
- Beat: "Everything here was left behind. / I am the one who stayed / to look after it."
- Hello: "Mind the throne. It is a bath. / A very royal bath."
- Hello: "Is that for me? / Nothing is ever for me."
- You broke their head: "My crown! Fine. / It was pinching."
- Their core is open: "You see it? Every scrap I am / has a name on it. Not mine."
- They win: "I will keep you somewhere dry / until somebody asks for you."
- They lose: "Take the bolt. Take it to them. / Tell them I polished it."
- Chapter end: "Little walker... who is steering? / I see no one beside you."

Chapters 2 and 3 are written in the same shape, one release each.

## 5. Menus that show there is more

| Where | Shows |
|---|---|
| Moves and any paged grid | Red arrows on the left and right edges when pages lie that way, and `1/2` |
| Long lists (bag, salvage, equip, gallery, characters) | One row at a time up and down, arrows above and below when more rows lie there |
| Speech | A small down arrow where `Press A` is now, for the next page |

- The cursor moving past the edge scrolls: sideways turns a page, up or down moves the window one row.
- An arrow is shown only when pressing that way does something. Arrows blink once the animation timer
  exists; until then they stay lit.

## 6. Order

1. Arrows, page count and vertical lists.
2. Three-line speech pages, the selector, Chapter 1 lines and situations.
3. Chapters 2 and 3 with their areas.
4. Portraits and expressions in the name box.

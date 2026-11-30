# Chimera Scrapyard: the new battle presentation

Status: **Draft**. Documents only; nothing here is queued, approved or dispatched.
Date: November 29, 2026. Base read: `directive/pc-harness` at `6dd8e9e5`.

This changes how a fight looks. It adds no battle rule. It extends sections 8.5 and 10 of
`docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`.

## 1. Intent

Owner, November 29, 2026, after reviewing mockups (quotation shortened):

> "I love C, D, and E, from the mock-ups, smaller main view, [a figure] in view."

| Mockup | Settled as |
|---|---|
| C, wide shot | The main fight view: fighters at about 55%, wide low shot, a figure holding a remote in the foreground |
| D, comparison card | Shown before each fight |
| E, impact frame | Shown on hits, punched in at about 75% |

Earlier owner requests that apply: multiple size variants of every sprite, and more stances.

The foreground figure has three states, **A, B and C**, chosen by story flags. What they mean belongs to
the story draft and is deliberately not repeated here. No story line, name or event is written by this
work. The decisions taken on these designs are in section 14.

## 2. Goals and non-goals

| # | Goal | How we know |
|---|---|---|
| B1 | The fight plays in the wide view with the foreground figure | host frames, screen tests |
| B2 | Every fight opens on a comparison card whose numbers are the rules' own | rules test pins the numbers |
| B3 | A landed hit is shown punched in, the striking limb brought up to the foe and a burst on the struck part | host layout test, golden frames |
| B4 | Every part has every fighting stance at three sizes | art test on the sprite layouts |
| B5 | Parts stay readable at 55% | size rules, contact sheets, the visual check |
| B6 | Memory and drawing stay inside stated budgets | PC counts in tests; device figures from the log |
| B7 | The foreground figure changes by data and story flags, never by new code per state | screen tests |

Non-goals: new battle rules, moves or events; story beats, triggers or text; animation between
stances; timers that drive the game; sound; browser screens; brand part art (demo directive 6); any
other camera; any change to Chimera Wilds.

## 3. Constraints

- Art is shapes and maths drawn by code. No AI-generated image, nothing imported or traced. No
  franchise, film or game name in any file, comment, test, commit or report.
- ADR-025: rules never import a host; a host holds no game rule. The screen chooses stance, shot and
  foreground picture; the host composites. Rules, art, host and screen are separate directives.
- Miyoo: 640x480, software drawn, 8x8 font at double size, an 8 pixel safe margin. The game moves on
  button presses.
- Public repository: no secrets, private names, device addresses or machine paths.
- A PC run is not device proof (ADR-028).

## 4. What exists today

| Item | State at `6dd8e9e5` |
|---|---|
| Battle screen | two figures at 256 x 320 canvas, name over core bar, pips under the figures, bottom panel |
| Poses | `idle`, `beaten`, `triumph`; one size; 36 part files plus 3 shadows |
| Draw order | one list for all poses in `layout.json` |
| Sprite loading | every file decoded at start (`hosts/core/src/sprites.rs`) |
| Drawing | screen cleared and filled pixel by pixel, each layer alpha blended; no background picture |
| Positions | unsigned: a layer cannot start left of the screen |
| Approval gate | top level of `hosts/miyoo/sprites/` only |
| Rules | 30 parts, zones and variants (demo directives 4, 5) |
| Art for brand parts | none yet (demo directive 6); those parts are left out of a figure and logged |

A throwaway spike (local branch `spike/scrapyard-sizes-stances`, `f0a29dce`) drew the mockups, eight
stances plus a `struck` instant, and three sizes. It found: per-size generation with its own line
width; a wider design canvas; per-stance draw order; host loading by size and stance; an opaque
row-copy background (blending a background costs about 20 ms more); the foreground figure baked or
cheap; per-size approval and golden frames; about 288 files and 8 MB decoded; the knocked-down and
heavy-cross stances need redrawing. Its times are PC timings scaled, **not device measurements**.

## 5. Approaches considered

| Question | Options | Pick and reason |
|---|---|---|
| Smaller fighters | (a) scale the full sprites on the device; (b) render each size from the vector art | **(b)**: line width and detail can differ by size; no scaling cost per frame |
| Background | (a) blended layers each frame; (b) one baked file per background and foreground state; (c) opaque background plus figure layer, composed when the figure changes, copied row by row each frame | **(c)**: costs one copy per frame; the figure stays a data swap without a full picture per variant |
| Loading | (a) decode everything at start; (b) decode what the two fighters wear, when the card opens | **(b)**: held memory does not grow with the part library |
| Who picks shot and stance | (a) the host reads events; (b) the screen sends them | **(b)**: the host holds no game rule |
| Card numbers | (a) sums over part stats, as mocked; (b) computed in the screen; (c) a pure rules function | **(c)**: (a) shows numbers the rules never use; (b) copies rules into a screen |
| State B motion | (a) a running animation; (b) a short timed burst on entry; (c) a new frame on each press, with art that reads as broken when still | **(c)**, decided: no timer, deterministic, testable |

## 6. Screens

Pixel values are the plan; the host holds them as constants and its layout tests decide. A builder who
must move one reports it.

### 6.1 Wide shot (mockup C), 55%

```text
   8 [YOU                  82/100] [54/90                RIVAL 1]
  32 [HD][CH][LA][RA][LL][RL]      [HD][CH][RA][LA][RL][LL]
  50
         evening sky, scrap heaps, ring posts, spotlights, watchers
                            yours                  rival
                             \o/                    \o/
                             / \                    / \
 362 ----------------------- 300 ------------------ 480 ---------
        .--.          |
       ( () )  o      |
      /|    |\_|__    |   [        What will you do?         ] 392
     / |    |  [__]   |   [ Fight ]  [ Skill ]  [ Inspect ]    436
 472 ------------------------------------------------------------
       foreground figure          compact panel: x 260 to 632
```

The compact panel is used for three buttons, and for a one-line panel of at most 23 characters. Its
message wraps to two lines of 23. A move grid, a target panel, a longer line, or a message that needs
a third line uses the full panel, drawn over the figure's lower half; the head stays in view:

```text
 370 [             message, one line, full width                ]
 388 [ Rake              12/12 ][ Piston Slam              3/3 ]
     [ Left arm                ][ Right arm                    ]
     [ Kick              12/12 ][ Dash                     8/8 ]
 472 [ Left leg                ][ Right leg                    ]
```

The core bar holds the owner and a short core text (`82/100`; `OPEN 82` once the core is exposed).

### 6.2 Comparison card (mockup D), 75%, before each fight

```text
   8              [      TALE OF THE TAPE      ]
  62           [ 100        CORE         125 ]
       yours   [ ==========|===========       ]   rival
        75%    [ 235        BODY         235 ]     75%
       guard   [  55       TOP HIT        55 ]   guard
               [  85        SPEED         90 ]
 356   x 98    [  35         AIM          30 ]   x 542
 374   [ YOU            ]          [ RIVAL 1         ]
       [ PISTON SLAM    ]          [ PISTON SLAM     ]
 436           [   Fight    ]     [  Inspect   ]
```

The title is data. The line under a name is the move behind TOP HIT; a foe with a variant shows the
variant's name beside its owner label. Inspect opens the full-size view of either side and returns to
the card.

### 6.3 Impact frame (mockup E), 75%

```text
   8 [YOU                  82/100] [48/90                RIVAL 1]
  32 [pips]                         [pips]
                                 -12
                   o===========\*/ o
                  /|                \
                  / \               / \
 398 ----------- 178 ------------- (placed by the strike) -------
 414        [ Pile Driver! Foe HEAD takes 12. ]
 446                 [ A: next  (2 of 4) ]
```

Shown on the first damage an attack does to the other side: `part_damage`, or `core_damage` with
source `direct`. Recoil and a skill's cost are never an impact. The attacker stands at a fixed place
(mirrored when it is the rival); the defender is placed so the struck part is just past the fist, foot,
head or chest that hit it. Only the sideways position moves: stance heights are fixed, so a kick aimed
at a head leaves a gap in height. A code-drawn burst marks the struck part, smaller for a glancing
blow. No foreground figure in this frame. It lasts until the next press, so no press is added.

### 6.4 Unchanged

Inspect keeps the full-size view (one creature, parts named, health beside each). Title, salvage and
refit keep their words; salvage and refit are drawn on the wide shot.

## 7. Sizes and stances

### 7.1 Sizes

All sizes are drawn on one design canvas wider than today's: x from -112 to 368, y from -40 to 320,
floor point (128, 302). It is centred on the floor point, so a mirrored layer still lines up.

| Size | Canvas | Floor point | Outline | Ink strokes | Surface markings | Used by |
|---|---|---|---|---|---|---|
| `s55` | 264 x 198 | 132, 188 | 1.6 px | 1.45 times | dropped | wide shot |
| `s75` | 360 x 270 | 180, 257 | 2.0 px | 1.2 times | kept | impact, card |
| `s100` | 480 x 360 | 240, 342 | 2.5 px | 1.0 | kept | no screen yet |

The existing 256 x 320 art stays byte for byte; inspect and Chimera Wilds keep using it.

### 7.2 Stances

| Stance | Source in the spike | Shown when |
|---|---|---|
| `guard` | yes | rest, guard and utility moves, braced, card |
| `jab` | yes | a move from the right (lead) arm |
| `cross` | **redraw** | a move from the left arm |
| `kick` | **new** | a move from a leg |
| `ram` | yes | Ram, a head or chest move, a skill that attacks |
| `duck` | yes | defender of a miss |
| `struck` | yes | defender in the impact frame |
| `hit` | yes | defender while the rest of that attack's damage is told |
| `down` | **redraw** | loser at the end |
| `triumph` | from today's pose | winner at the end |

The mapping is data in `games/chimera_scrapyard/ui.yaml`, read by the screen. Each stance carries its
own draw order. The right arm is the lead arm for both sides, because the rival is the same art
mirrored.

### 7.3 Readability at 55%

Detail is lost at 55%, so the design does not rely on it:

1. Heavier lines and less surface detail, drawn from the vector art (7.1). Never a shrunken bitmap.
2. A part is told apart by silhouette and colour block, not by markings; contact sheets show every
   part in every stance at screen size.
3. Facts are words and pips, not pixels: the header pips, the ring round a chosen part, the target
   panel's part name, grey for a broken part.
4. The punch-in to 75% shows the moment that matters.
5. Inspect shows either machine at full size at any time in a fight.

## 8. The foreground figure

One code-drawn figure seen from behind, holding a remote, in the lower left of the wide shot. It never
shares a pixel with a fighter in any packaged stance (art test).

| State | Flags | Art |
|---|---|---|
| A | neither flag below | one picture |
| B | `act1_done`, without `handler_gone` | three pictures taken in turn, one per press: state A, a thin version, a near gap |
| C | `handler_gone` | none; the same wide shot without the figure |

Data, in `ui.yaml`:

```yaml
battle_view:
  foreground:
    states:   # the last row whose flags are all set wins
      - {id: a, requires: [],             frames: [foreground-a]}
      - {id: b, requires: [act1_done],    frames: [foreground-a, foreground-b-thin, foreground-b-gap]}
      - {id: c, requires: [handler_gone], frames: []}
```

The state B picture is chosen by a count of messages shown, so it changes on a press, never on a timer,
and replays the same. Any further picture is another row of data; no other figure is drawn.

**Story flags.** The flags are the ones named in the story draft (section 15 of the demo design on
branch `docs/scrapyard-story-and-library`, and demo directive 11; both Draft, not on this base):
`act1_done`, `act2_done`, `handler_gone`, `answer_seen`. The story advances by them; this view reads only
`act1_done` and `handler_gone`. The flags are saved with the run: the screen keeps them with its run
state, a new run starts with none, and the run save (demo directive 9, not built) must write them. Today
nothing sets them, so the figure is in state A. A later story screen directive fills them from the story
state. No trigger is added. Rules and the demo bot never read these flags.

**People.** No people are placed in the world's art: the watchers around the ring are machines, and the
foreground figure is a layer of the picture, not a creature in the game. It gives no speech here.

**Left to the story screen directive.** The story draft also lets one beat choose the figure's state
while it is shown, and asks for extra props and a lighting change in state C. Neither is built here:
this view reads flags only, and state C is the same view without the figure (decision 4).

## 9. The comparison card against the real rules

The mockup summed five stats over the six parts. Checked against `logic.lua` at `6dd8e9e5`:

| Mockup row | What the rules do | On the card |
|---|---|---|
| CORE (100) | `core_base` plus chest endurance | **CORE**, kept; `status().core_max` |
| POWER (101) | part `power` is never used in a fight (only in build cost); a hit's power is the move's, changed by set bonus, variant and ladder rung | **TOP HIT**: strongest usable move after bonuses |
| SPEED (98) | only standing legs count (turn order and hit chance) | **SPEED**: leg speed; 85 for the starter, not 98 |
| ENDURANCE (68) | per part armour, and the chest's feeds the core | replaced by **BODY**: total part health |
| ACCURACY (52) | only a standing head's accuracy is added to a move's, plus a variant bonus | **AIM**: that sum; 35 for the starter, not 52 |

Only CORE is available from today's calls as it should be shown (BODY can be added up from
`status`). Speed, aim and the boosted top hit are not exposed, so directive 2 adds one pure function,
`fight_card(state)`. Seed 219, first fight, computed from the rules' values:

| | CORE | BODY | TOP HIT | SPEED | AIM |
|---|---|---|---|---|---|
| Starter | 100 | 235 | 55 | 85 | 35 |
| Rival | 125 | 235 | 55 | 90 | 30 |

TOP HIT matters because of the bonuses: on rung 1 of Rust Yard with the same seed, the foe's Piston
Slam is 24, not 55. It is a maximum, not a forecast: no hit chance, armour or guard is in it.

## 10. Memory and draw budgets

All "estimate" figures come from pixel counts made by the spike on a PC. All limits are proposals.

### 10.1 Files and memory

| Item | Estimate | Limit |
|---|---|---|
| Generated, kept in the repository: 12 parts x 10 stances x 3 sizes, plus 30 shadows | 390 files | |
| Packaged: 12 parts x (9 stances at `s55` + 6 at `s75`), plus 15 shadows | 195 files | |
| All generated part layers decoded at once (PC only) | 9.4 MB | 12 MiB |
| Held part layers in a fight: 12 worn x the 15 packaged pictures | 3.2 MB | 4.5 MiB |
| Existing full-size art, loaded as today | about 2.3 MB | |
| Full-screen pictures held (wide clean, wide composed, pit, card) | 4.9 MB | |
| Foreground layers | under 1 MB | |
| Everything decoded and held in a fight | about 11.3 MB | 16 MiB |
| New files in the package, on disk | about 2.5 MB (guess from today's 0.8 MB for 39) | 5 MB |
| Process resident memory on the device | unknown | 48 MB |

With the 30 parts of demo directive 4 drawn, the generated files rise to about 930 and 23 MB if all were
decoded, and the packaged ones to 465; held part layers in a fight do not rise. The existing full-size art would, since it is all
loaded at start; measure then.

### 10.2 Drawing

Today: about 10 ms of drawing on the device for the Chimera Wilds screen (`hosts/miyoo/PERFORMANCE.md`,
measured). The spike estimated the current battle screen at 32 ms and a solid-background mid shot at
17 ms (scaled from the PC, not measured).

| Shot | Blended fighter pixels, limit (PC test) | Device `draw_us` average, limit | Slowest frame |
|---|---|---|---|
| Wide | 70,000 | 20,000 | 40,000 |
| Card | 110,000 | 24,000 | 40,000 |
| Impact | 120,000, plus 45,000 burst | 28,000 | 40,000 |

Loading when a card opens: 500 ms at most on the device (unknown; 180 small pictures to decode).

### 10.3 How it is measured

On the PC, in tests: pixel counts from the picture sizes, held bytes from the host's own count, both
deterministic. On the device, by the controller after merge, recorded under `docs/state/miyoo-host/`:

1. From the app folder, once for each shot, with the script that reaches it (directive 4 reports the
   three):
   `./miyoo-host --root content --screens content/screens --sprites content/sprites --game chimera_scrapyard --seed 219 --script <script> --bench 600`
   and take `draw_us avg/max` from the `moving` and `still` lines of the variant the app uses.
2. Play a fight and read `run.log`: `frame` lines (`draw_us`, `copy_us`), `battle_load files bytes ms`
   and `battle_mem held_bytes rss_kb` (added by directive 3).
3. A figure over a limit is reported, not hidden by raising the limit.

## 11. Art gate and packaging

- Every new file is under `hosts/miyoo/sprites/battle/` with the same provenance record
  (`method: code`, `ai_image_model: false`).
- The art code can draw every stance at every size. `battle/used.json` lists the stances the game uses
  at each size, and only those are packaged and loaded:

| Size | Used stances |
|---|---|
| `s55` | guard, jab, cross, kick, ram, duck, hit, down, triumph |
| `s75` | guard, jab, cross, kick, ram, struck |
| `s100` | none (inspect keeps today's art) |

- Approval is by contact sheet, one per size and one for the scene pictures, not picture by picture. A
  sheet shows every packaged picture of its group and carries a digest of those files. Only the
  controller writes the digest into `approved.json`, after looking. `-Package` refuses a group whose
  files no longer give the approved digest. Today's per-file approval of the full-size art is unchanged.
- Judged by eye: parts readable at 55%; knocked down reads as lying on the floor; the cross reads as a
  punch; the kick as a kick; the state B pictures read as broken up when still.
- Golden frames: one set for the three shots and three foreground states (directive 3), and the
  scenario frames of the whole fight (directive 4).

## 12. Directives and order

| # | File (`docs/directives/`) | Layer | Depends on |
|---|---|---|---|
| 1 | `Scrapyard_Battle_View_1_Art_Directive.md` | art | nothing |
| 2 | `Scrapyard_Battle_View_2_Matchup_Rules_Directive.md` | rules | nothing |
| 3 | `Scrapyard_Battle_View_3_Host_Directive.md` | host | 1, approved art |
| 4 | `Scrapyard_Battle_View_4_Screens_Directive.md` | screen, data | 1, 2, 3 |

All four run **before demo directives 3 and 7** (decision 6), so the tutorial box and the zone screens are
laid out once. 1 and 2 may run together. Never two builders in `hosts/miyoo` or `hosts/core` at once, so
demo directives 3, 6, 7 and 9 do not run beside 1, 3 or 4. Before dispatch this branch (and the local
spike branch directive 1 reads) must be visible to the builder.

## 13. Risks

| Risk | Handling |
|---|---|
| Device time and memory are estimates | limits in section 10; controller measures; fall back by dropping watchers or surface detail |
| A poor picture slips through a crowded sheet | sheets at screen size, labelled, one per size; a rejected stance goes back with the reason |
| Brand parts have no art, so many zone foes are incomplete | demo directive 6 first for zone play; it must register parts where the new generator finds them |
| 55% loses detail | section 7.3; the owner judges on the device |
| A hit on a part far above or below the striking limb reads as a miss | burst on the struck part; add height variants only if the owner sees it |
| Redrawn stances may still read poorly | visual gate; a rejected stance goes back with the reason |
| Demo directives 3 and 7 assume today's layout | they run after these (section 12); their text is not yet updated |
| Mockups and spike exist on one machine only | the numbers needed to build are copied into the directives |
| Story flags or wording change | the view knows only flag names and picture names, all data |
| The repository is public and the story direction must not go out | nothing is pushed; an earlier local commit of these documents holds wording since removed, so the branch history must be cleaned before any push; two flag names are still story identifiers |
| The run save does not exist yet, so flags are lost when the app closes | demo directive 9 must save them |

## 14. Decisions

The owner approved all recommendations on November 29, 2026 (relayed by the controller).

| # | Decision | How to reverse |
|---|---|---|
| 1 | No people on the planet: the watchers are machines, and the foreground figure is a picture layer, not a person in the world | redraw the watchers in the scene art and approve its sheet again; the figure is data |
| 2 | The story advances by `act1_done`, `act2_done`, `handler_gone`, `answer_seen`, saved with the run; this view reads the first and third | change the `requires` lists in `ui.yaml`; to keep flags across runs, move them from the run state to the profile in the save |
| 3 | State B changes picture on each press; no timers | add a host-timed burst that ends, like the figure reveal; the pictures stay |
| 4 | State C is the same view without the figure; no other figure is drawn | add a picture and a row in `ui.yaml`; a different camera would need new art and a new shot |
| 5 | Card rows CORE, BODY, TOP HIT, SPEED, AIM, from a pure rules function | change the row list in the screen and `fight_card`; the host draws any rows |
| 6 | These four directives run before demo directives 3 and 7 | run demo 3 or 7 first and reconcile the layout constants in whichever runs second |
| 7 | Every stance can be generated at every size; only used stances are packaged; approval is by contact sheet per size | add a stance to `used.json` to package it (its sheet needs approval again); to approve file by file, list battle files in the per-file map |

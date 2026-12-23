# Shoal Core survival pass: simulation report

Seeds 1, 2, 3, 4, 5; a bot, 1/30 s steps, at most 900 s per run. Counters run up to the ascend (or apex) size; classic runs stop there. Rates are per minute of that journey. The bot knows where everything is and never hesitates: real play is slower.

## careful bot (avoids hunters, runs to a sanctuary, dashes when chased)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old defaults | 0.4 | 0.6 | 0.3% | 0.0 | 38.5 | 64% -> 31% | 34 | no cap | 0 | 59 |
| pond SURVIVAL | 0.0 | - | 0.0% | 0.0 | 43.0 | 63% -> 27% | 199 | 328 | 0 | 156 |
| reef old defaults | 0.8 | 129.0 | 65.0% | 0.0 | 14.4 | 76% -> 43% | 110 | no cap | 0 | 52 |
| reef SURVIVAL | 0.0 | - | 0.0% | 0.0 | 39.1 | 24% -> 9% | 202 | 345 | 0 | 174 |
| ocean old defaults | 0.3 | 2.7 | 1.4% | 0.0 | 50.7 | 75% -> 62% | 38 | no cap | 0 | 49 |
| ocean SURVIVAL | 0.0 | - | 0.0% | 0.0 | 35.2 | 10% -> 7% | 324 | 458 | 0 | 181 |

## careless bot (forages the rich grounds, ignores hunters)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old defaults | 4.1 | 5.9 | 24.8% | 2.4 | 40.8 | 63% -> 35% | 35 | no cap | 0 | 59 |
| pond SURVIVAL | 0.8 | 1.2 | 1.7% | 0.0 | 34.5 | 51% -> 9% | 114 | 204 | 0 | 156 |
| reef old defaults | 2.2 | 5.2 | 14.7% | 2.9 | 41.5 | 72% -> 44% | 38 | no cap | 1 | 52 |
| reef SURVIVAL | 0.9 | 3.0 | 3.8% | 0.2 | 29.1 | 20% -> 4% | 167 | 213 | 0 | 174 |
| ocean old defaults | 1.7 | 2.8 | 7.8% | 2.4 | 53.9 | 79% -> 43% | 34 | no cap | 0 | 49 |
| ocean SURVIVAL | 0.3 | 4.3 | 1.8% | 0.5 | 27.1 | 12% -> 2% | 236 | 391 | 0 | 181 |

## the Bioluminescent Lure (careful bot, with and without the trait from the start)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old no lure | 0.4 | 0.6 | 0.3% | 0.0 | 38.5 | 64% -> 31% | 34 | no cap | 0 | 59 |
| pond old with lure | 0.0 | - | 0.0% | 0.0 | 76.1 | 34% -> 16% | 15 | no cap | 0 | 59 |
| pond SURVIVAL no lure | 0.0 | - | 0.0% | 0.0 | 43.0 | 63% -> 27% | 199 | 328 | 0 | 156 |
| pond SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 43.7 | 63% -> 18% | 153 | 243 | 0 | 156 |
| reef old no lure | 0.8 | 129.0 | 65.0% | 0.0 | 14.4 | 76% -> 43% | 110 | no cap | 0 | 52 |
| reef old with lure | 0.0 | - | 0.0% | 0.0 | 76.1 | 25% -> 26% | 18 | no cap | 0 | 52 |
| reef SURVIVAL no lure | 0.0 | - | 0.0% | 0.0 | 39.1 | 24% -> 9% | 202 | 345 | 0 | 174 |
| reef SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 36.1 | 25% -> 10% | 213 | 326 | 0 | 174 |
| ocean old no lure | 0.3 | 2.7 | 1.4% | 0.0 | 50.7 | 75% -> 62% | 38 | no cap | 0 | 49 |
| ocean old with lure | 0.0 | - | 0.0% | 0.0 | 94.2 | 26% -> 27% | 16 | no cap | 0 | 49 |
| ocean SURVIVAL no lure | 0.0 | - | 0.0% | 0.0 | 35.2 | 10% -> 7% | 324 | 458 | 0 | 181 |
| ocean SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 38.3 | 10% -> 7% | 304 | 509 | 0 | 181 |


## Playtest pass 2026-12-20: calmer prey, more and better spread food (SURVIVAL preset, before -> after)

Seeds 1, 2, 3, 4, 5. Food spread is measured in the first frame of a level over a 3-unit grid of spots in top view (x, z), pellets only: "farthest from a pellet" is the largest distance from any spot to the nearest pellet (worst of the seeds); "pellets within 12" is the mean count within 12 units of a spot. Catch time: one prey of the level's small kind starts 9 units away (just outside its flee range) in an empty level, a bot swims at full throttle, no dash, aimed straight at it; mean seconds to eat it over 5 seeds x 8 angles, once with perfect steering and once with the turn limited to 1.6 rad/s (a gentle thumb). The bot with the hunters and the full journey is the careful bot above.

| level | pellets | farthest from a pellet (units) | pellets within 12 | catch one prey (s), perfect steering | catch one prey (s), 1.6 rad/s | caught within 40 s (of 80) | s to ascend (careful bot) | deaths | bites/min |
|---|---|---|---|---|---|---|---|---|---|
| pond before | 72 | 38.1 | 2.2 | 3.5 | 4.4 | 80/80 | 159 | 0 | 0.0 |
| pond after | 108 | 13.2 | 3.2 | 2.6 | 3.3 | 80/80 | 192 | 0 | 0.0 |
| reef before | 84 | 52.2 | 1.6 | 3.2 | 4.1 | 80/80 | 198 | 0 | 0.0 |
| reef after | 126 | 15.6 | 2.2 | 2.4 | 3.1 | 80/80 | 255 | 0 | 0.0 |
| ocean before | 92 | 73.8 | 1.2 | 3.0 | 3.9 | 80/80 | 227 | 0 | 0.0 |
| ocean after | 138 | 20.8 | 1.6 | 2.1 | 3.0 | 80/80 | 231 | 0 | 0.0 |

## Playtest pass 2 (2026-12-20): food magnet, easier prey, Spiny Shell that bites back (before -> after)

"before" is the SURVIVAL preset of the pass above (magnet `{ reach: 1.5, maxSpeed: 1.6 }`, prey speed x0.72 only, no bite-back); "after" is the SURVIVAL preset now. Everything is measured with the real rules.

### Food magnet: share of passes that pick the pellet up (%), before / after

A player swims straight past one pellet along its own heading, at the side offset in body sizes (the player size) shown, 1/60 s steps, in an empty level, pellet in its own depth band. Slow = throttle 0.25, normal 0.6, full 1, dash = full throttle with a dash running. Sizes: the level's start, the middle of start and maximum, and the maximum. Pooled over the three levels, 4 seeds, left and right. "near miss" = today's bite range plus half a body size (about one body width): offset (1.25 s + 0.8 pellet + 0.5 s) / s.

| speed | size | near miss | 0 | 0.5 | 1 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| slow | start | 83 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 33 / 100 | 17 / 100 | 0 / 100 | 0 / 50 |
| slow | middle | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 17 / 100 | 0 / 100 | 0 / 100 | 0 / 33 |
| slow | largest | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 17 / 100 | 0 / 100 | 0 / 100 | 0 / 17 |
| normal | start | 50 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 50 / 100 | 17 / 100 | 0 / 100 | 0 / 50 | 0 / 17 |
| normal | middle | 50 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 33 / 100 | 0 / 100 | 0 / 100 | 0 / 50 | 0 / 0 |
| normal | largest | 33 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 17 / 100 | 0 / 100 | 0 / 100 | 0 / 33 | 0 / 0 |
| full | start | 33 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 83 / 100 | 33 / 100 | 0 / 100 | 0 / 50 | 0 / 17 | 0 / 0 |
| full | middle | 17 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 83 / 100 | 17 / 100 | 0 / 100 | 0 / 50 | 0 / 0 | 0 / 0 |
| full | largest | 0 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 0 / 100 | 0 / 100 | 0 / 33 | 0 / 0 | 0 / 0 |
| dash | start | 0 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 50 / 100 | 17 / 100 | 0 / 83 | 0 / 17 | 0 / 0 | 0 / 0 |
| dash | middle | 0 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 50 / 100 | 0 / 100 | 0 / 67 | 0 / 0 | 0 / 0 | 0 / 0 |
| dash | largest | 0 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 33 / 100 | 0 / 100 | 0 / 33 | 0 / 0 | 0 / 0 | 0 / 0 |

Pellet above or below the track (vertical offset, same passes, pooled over sizes and levels), before / after:

| speed | 0 | 0.5 | 1 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 |
|---|---|---|---|---|---|---|---|---|---|
| slow | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 33 / 100 | 22 / 100 | 17 / 50 | 11 / 33 |
| normal | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 28 / 100 | 6 / 100 | 6 / 39 | 6 / 17 | 6 / 17 |
| full | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 11 / 100 | 6 / 67 | 6 / 17 | 6 / 11 | 6 / 11 |
| dash | 100 / 100 | 100 / 100 | 100 / 100 | 61 / 100 | 0 / 100 | 0 / 11 | 0 / 6 | 0 / 6 | 0 / 6 |

### Prey: time to catch and share caught within 10 s, before / after

One prey starts 1.5 units outside its flee range (6 + 2 x size) in an empty level, the player faces sideways to it. The steering is a phone: the heading turns at most 1.9 rad/s toward the prey and the throttle rises from 0 to the held value over 0.35 s. No dash. 5 seeds x 8 angles. Small prey: the level's smallest swimming prey with the player at the level's start size; large prey: the largest prey kind of the level with the player at the middle size (pond frog, reef clownfish, ocean glow jelly). Mean seconds (a catch that did not happen counts as 10 s) / share caught within 10 s.

| level | prey | player size | throttle 1.0 | throttle 0.8 | throttle 0.65 | throttle 0.5 |
|---|---|---|---|---|---|---|
| pond | minnow (small) | 0.48 | 3.0 s / 100% -> 2.6 s / 100% | 4.2 s / 100% -> 3.3 s / 100% | 6.4 s / 100% -> 4.2 s / 100% | 10.0 s / 0% -> 6.0 s / 100% |
| pond | frog (large) | 0.86 | 2.9 s / 100% -> 2.5 s / 100% | 4.0 s / 100% -> 3.1 s / 100% | 6.3 s / 100% -> 3.9 s / 100% | 10.0 s / 0% -> 5.6 s / 100% |
| reef | reef_minnow (small) | 0.95 | 2.9 s / 100% -> 2.5 s / 100% | 4.0 s / 100% -> 3.1 s / 100% | 6.2 s / 100% -> 3.9 s / 100% | 10.0 s / 0% -> 5.6 s / 100% |
| reef | clownfish (large) | 1.50 | 2.8 s / 100% -> 2.3 s / 100% | 3.9 s / 100% -> 2.9 s / 100% | 6.0 s / 100% -> 3.7 s / 100% | 10.0 s / 0% -> 5.2 s / 100% |
| ocean | lantern_prey (small) | 1.60 | 2.8 s / 100% -> 2.3 s / 100% | 3.9 s / 100% -> 2.9 s / 100% | 6.0 s / 100% -> 3.7 s / 100% | 10.0 s / 0% -> 5.1 s / 100% |
| ocean | glow_jelly (large) | 2.33 | 2.7 s / 100% -> 2.1 s / 100% | 3.8 s / 100% -> 2.6 s / 100% | 5.8 s / 100% -> 3.2 s / 100% | 10.0 s / 0% -> 4.4 s / 100% |

At throttle 0.8 the mean catch time over the six rows went from 4.0 s to 3.0 s (25% less).

What each lever does alone (mean catch time over the six rows above, throttle 0.8, steering 1.9 rad/s; the old prey is speed x0.72 only):

| change to the old prey | mean catch time (s) |
|---|---|
| none (before) | 4.0 |
| flee speed x0.6 instead of x0.72 | 3.4 |
| notices at 75% of the range | 3.5 |
| bite grace 1.3 ahead, 1.6 to the sides | 3.7 |
| tires after 0.9 s to 50%, fresh after 5 s | 3.3 |
| all of the three fair ones (the SURVIVAL preset) | 3.0 |

### Growth, deaths and hunter pressure per level, before / after

The bots of the first table, 5 seeds, up to the ascend (apex) size. "shell" = the Spiny Shell from the start (the trait costs 7 DNA in play; this shows what it does once you have it). Before: the pass-2 preset; after: the preset now. Per cell: s to ascend, eaten/min, deaths, chases/min, time chased, bites/min, hunters hurt (spiny hits) and beaten.

| level | bot | trait | before | after |
|---|---|---|---|---|
| pond | careful | none | 192 s, 37.8 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten | 199 s, 43.0 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten |
| pond | careful | shell | 192 s, 37.8 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten | 199 s, 43.0 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten |
| pond | careless | none | 163 s, 28.5 eaten/min, 0 deaths, 0.5 chases/min, 1.3% chased, 0.1 bites/min, 0 hurt / 0 beaten | 114 s, 34.5 eaten/min, 0 deaths, 0.8 chases/min, 1.7% chased, 0.0 bites/min, 0 hurt / 0 beaten |
| pond | careless | shell | 163 s, 28.5 eaten/min, 0 deaths, 0.5 chases/min, 1.3% chased, 0.1 bites/min, 0 hurt / 0 beaten | 114 s, 34.5 eaten/min, 0 deaths, 0.8 chases/min, 1.7% chased, 0.0 bites/min, 0 hurt / 0 beaten |
| reef | careful | none | 255 s, 34.2 eaten/min, 0 deaths, 0.0 chases/min, 0.2% chased, 0.0 bites/min, 0 hurt / 0 beaten | 202 s, 39.1 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten |
| reef | careful | shell | 255 s, 34.2 eaten/min, 0 deaths, 0.0 chases/min, 0.2% chased, 0.0 bites/min, 0 hurt / 0 beaten | 202 s, 39.1 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten |
| reef | careless | none | 174 s, 27.1 eaten/min, 0 deaths, 0.7 chases/min, 5.2% chased, 0.7 bites/min, 0 hurt / 0 beaten | 167 s, 29.1 eaten/min, 0 deaths, 0.9 chases/min, 3.8% chased, 0.2 bites/min, 0 hurt / 0 beaten |
| reef | careless | shell | 174 s, 27.1 eaten/min, 0 deaths, 0.7 chases/min, 5.2% chased, 0.7 bites/min, 0 hurt / 0 beaten | 157 s, 29.8 eaten/min, 0 deaths, 1.1 chases/min, 3.7% chased, 0.3 bites/min, 4 hurt / 0 beaten |
| ocean | careful | none | 231 s, 32.5 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten | 324 s, 35.2 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten |
| ocean | careful | shell | 231 s, 32.5 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten | 324 s, 35.2 eaten/min, 0 deaths, 0.0 chases/min, 0.0% chased, 0.0 bites/min, 0 hurt / 0 beaten |
| ocean | careless | none | 333 s, 22.7 eaten/min, 0 deaths, 0.5 chases/min, 3.2% chased, 0.6 bites/min, 0 hurt / 0 beaten | 236 s, 27.1 eaten/min, 0 deaths, 0.3 chases/min, 1.8% chased, 0.5 bites/min, 0 hurt / 0 beaten |
| ocean | careless | shell | 333 s, 22.7 eaten/min, 0 deaths, 0.5 chases/min, 3.2% chased, 0.6 bites/min, 0 hurt / 0 beaten | 273 s, 24.9 eaten/min, 0 deaths, 0.3 chases/min, 0.7% chased, 0.2 bites/min, 4 hurt / 0 beaten |

### Hunter stress: a swimmer that keeps close to the nearest hunter for 120 s, before / after

The bot swims toward the nearest hunter until it is 4 units away, then circles it at full throttle (no dash, no hiding), 120 s, 5 seeds, respawning after a death. It is a worst case, not play. "shell" = the Spiny Shell from the start. Per cell: bites, deaths, hunters hurt / beaten, and the longest quiet spell without a bite (s).

| level | trait | before | after |
|---|---|---|---|
| pond | none | 4 bites, 0 deaths, 0 hurt / 0 beaten, longest quiet 120 s | 9 bites, 2 deaths, 0 hurt / 0 beaten, longest quiet 120 s |
| pond | shell | 4 bites, 0 deaths, 0 hurt / 0 beaten, longest quiet 120 s | 7 bites, 0 deaths, 7 hurt / 0 beaten, longest quiet 120 s |
| reef | none | 31 bites, 8 deaths, 0 hurt / 0 beaten, longest quiet 120 s | 32 bites, 7 deaths, 0 hurt / 0 beaten, longest quiet 120 s |
| reef | shell | 38 bites, 0 deaths, 0 hurt / 0 beaten, longest quiet 120 s | 37 bites, 0 deaths, 37 hurt / 0 beaten, longest quiet 120 s |
| ocean | none | 55 bites, 14 deaths, 0 hurt / 0 beaten, longest quiet 35 s | 55 bites, 14 deaths, 0 hurt / 0 beaten, longest quiet 43 s |
| ocean | shell | 50 bites, 2 deaths, 0 hurt / 0 beaten, longest quiet 37 s | 63 bites, 3 deaths, 63 hurt / 0 beaten, longest quiet 43 s |

Reading it: this bot follows the nearest hunter on purpose, so it cannot use the break to leave (a hunter that backs off is the nearest one, and the bot swims after it). A hurt hunter now may not bite by contact until its calm is over and it has shown the notice again, and a beaten one leaves the player alone for its full time (tests: player beside it, player following it). Before that fix a hurt hunter bit again by contact as soon as its 1.2 s deter ended, with no notice (ocean, same bot: 103 bites and 8 deaths in 5 x 120 s). Now the ocean is 63 bites and 3 deaths against 50 bites and 2 deaths with the old shell that did nothing; the pond and reef are about the same as before. What is left comes from three hunters taking turns (a deterred hunter gives its chase slot to the next one) while the bot keeps following them. `calmRatio` 0.75 and 1.0 (measured with the fix: 60 bites / 3 deaths and 53 bites / 2 deaths) barely change it, so the calm of 0.5 is kept. A player that swims away after the bite is not bitten again (tested, 15 s, every level). Only a phone playtest can say if the ocean feels too harsh.


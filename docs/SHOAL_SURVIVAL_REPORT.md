# Shoal Core survival pass: simulation report

Seeds 1, 2, 3, 4, 5; a bot, 1/30 s steps, at most 900 s per run. Counters run up to the ascend (or apex) size; classic runs stop there. Rates are per minute of that journey. The bot knows where everything is and never hesitates: real play is slower.

## careful bot (avoids hunters, runs to a sanctuary, dashes when chased)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old defaults | 0.4 | 0.6 | 0.3% | 0.0 | 38.5 | 64% -> 31% | 34 | no cap | 0 | 59 |
| pond SURVIVAL | 0.0 | - | 0.0% | 0.0 | 37.8 | 63% -> 16% | 192 | 323 | 0 | 156 |
| reef old defaults | 0.8 | 129.0 | 65.0% | 0.0 | 14.4 | 76% -> 43% | 110 | no cap | 0 | 52 |
| reef SURVIVAL | 0.0 | 2.8 | 0.2% | 0.0 | 34.2 | 26% -> 11% | 255 | 360 | 0 | 174 |
| ocean old defaults | 0.3 | 2.7 | 1.4% | 0.0 | 50.7 | 75% -> 62% | 38 | no cap | 0 | 49 |
| ocean SURVIVAL | 0.0 | - | 0.0% | 0.0 | 32.5 | 11% -> 3% | 231 | 404 | 0 | 181 |

## careless bot (forages the rich grounds, ignores hunters)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old defaults | 4.1 | 5.9 | 24.8% | 2.4 | 40.8 | 63% -> 35% | 35 | no cap | 0 | 59 |
| pond SURVIVAL | 0.5 | 1.5 | 1.3% | 0.1 | 28.5 | 51% -> 16% | 163 | 243 | 0 | 156 |
| reef old defaults | 2.2 | 5.2 | 14.7% | 2.9 | 41.5 | 72% -> 44% | 38 | no cap | 1 | 52 |
| reef SURVIVAL | 0.7 | 4.5 | 5.2% | 0.7 | 27.1 | 27% -> 4% | 174 | 241 | 0 | 174 |
| ocean old defaults | 1.7 | 2.8 | 7.8% | 2.4 | 53.9 | 79% -> 43% | 34 | no cap | 0 | 49 |
| ocean SURVIVAL | 0.5 | 4.1 | 3.2% | 0.6 | 22.7 | 15% -> 3% | 333 | 526 | 0 | 181 |

## the Bioluminescent Lure (careful bot, with and without the trait from the start)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old no lure | 0.4 | 0.6 | 0.3% | 0.0 | 38.5 | 64% -> 31% | 34 | no cap | 0 | 59 |
| pond old with lure | 0.0 | - | 0.0% | 0.0 | 76.1 | 34% -> 16% | 15 | no cap | 0 | 59 |
| pond SURVIVAL no lure | 0.0 | - | 0.0% | 0.0 | 37.8 | 63% -> 16% | 192 | 323 | 0 | 156 |
| pond SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 38.7 | 61% -> 29% | 214 | 313 | 0 | 156 |
| reef old no lure | 0.8 | 129.0 | 65.0% | 0.0 | 14.4 | 76% -> 43% | 110 | no cap | 0 | 52 |
| reef old with lure | 0.0 | - | 0.0% | 0.0 | 76.1 | 25% -> 26% | 18 | no cap | 0 | 52 |
| reef SURVIVAL no lure | 0.0 | 2.8 | 0.2% | 0.0 | 34.2 | 26% -> 11% | 255 | 360 | 0 | 174 |
| reef SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 37.5 | 22% -> 10% | 217 | 393 | 0 | 174 |
| ocean old no lure | 0.3 | 2.7 | 1.4% | 0.0 | 50.7 | 75% -> 62% | 38 | no cap | 0 | 49 |
| ocean old with lure | 0.0 | - | 0.0% | 0.0 | 94.2 | 26% -> 27% | 16 | no cap | 0 | 49 |
| ocean SURVIVAL no lure | 0.0 | - | 0.0% | 0.0 | 32.5 | 11% -> 3% | 231 | 404 | 0 | 181 |
| ocean SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 34.9 | 14% -> 5% | 274 | 545 | 0 | 181 |


## Playtest pass 2026-12-20: calmer prey, more and better spread food (SURVIVAL preset, before -> after)

Seeds 1, 2, 3, 4, 5. Food spread is measured in the first frame of a level over a 3-unit grid of spots in top view (x, z), pellets only: "farthest from a pellet" is the largest distance from any spot to the nearest pellet (worst of the seeds); "pellets within 12" is the mean count within 12 units of a spot. Catch time: one prey of the level's small kind starts 9 units away (just outside its flee range) in an empty level, a bot swims at full throttle, no dash, aimed straight at it; mean seconds to eat it over 5 seeds x 8 angles, once with perfect steering and once with the turn limited to 1.6 rad/s (a gentle thumb). The bot with the hunters and the full journey is the careful bot above.

| level | pellets | farthest from a pellet (units) | pellets within 12 | catch one prey (s), perfect steering | catch one prey (s), 1.6 rad/s | caught within 40 s (of 80) | s to ascend (careful bot) | deaths | bites/min |
|---|---|---|---|---|---|---|---|---|---|
| pond before | 72 | 38.1 | 2.2 | 3.5 | 4.4 | 80/80 | 192 | 0 | 0.0 |
| pond after | 108 | 13.2 | 3.2 | 2.6 | 3.3 | 80/80 | 192 | 0 | 0.0 |
| reef before | 84 | 52.2 | 1.6 | 3.2 | 4.1 | 80/80 | 202 | 0 | 0.0 |
| reef after | 126 | 15.6 | 2.2 | 2.4 | 3.1 | 80/80 | 255 | 0 | 0.0 |
| ocean before | 92 | 73.8 | 1.2 | 3.0 | 3.9 | 80/80 | 213 | 0 | 0.0 |
| ocean after | 138 | 20.8 | 1.6 | 2.1 | 3.0 | 80/80 | 231 | 0 | 0.0 |

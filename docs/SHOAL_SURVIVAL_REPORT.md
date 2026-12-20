# Shoal Core survival pass: simulation report

Seeds 1, 2, 3, 4, 5; a bot, 1/30 s steps, at most 900 s per run. Counters run up to the ascend (or apex) size; classic runs stop there. Rates are per minute of that journey. The bot knows where everything is and never hesitates: real play is slower.

## careful bot (avoids hunters, runs to a sanctuary, dashes when chased)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old defaults | 0.4 | 0.6 | 0.3% | 0.0 | 38.5 | 64% -> 31% | 34 | no cap | 0 | 59 |
| pond SURVIVAL | 0.0 | - | 0.0% | 0.0 | 38.4 | 44% -> 24% | 192 | 286 | 0 | 120 |
| reef old defaults | 0.8 | 129.0 | 65.0% | 0.0 | 14.4 | 76% -> 43% | 110 | no cap | 0 | 52 |
| reef SURVIVAL | 0.1 | 3.0 | 0.3% | 0.0 | 33.8 | 23% -> 4% | 202 | 324 | 0 | 132 |
| ocean old defaults | 0.3 | 2.7 | 1.4% | 0.0 | 50.7 | 75% -> 62% | 38 | no cap | 0 | 49 |
| ocean SURVIVAL | 0.0 | - | 0.0% | 0.0 | 39.9 | 9% -> 2% | 213 | 377 | 0 | 135 |

## careless bot (forages the rich grounds, ignores hunters)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old defaults | 4.1 | 5.9 | 24.8% | 2.4 | 40.8 | 63% -> 35% | 35 | no cap | 0 | 59 |
| pond SURVIVAL | 0.9 | 2.7 | 4.2% | 0.5 | 23.4 | 62% -> 14% | 247 | 391 | 1 | 120 |
| reef old defaults | 2.2 | 5.2 | 14.7% | 2.9 | 41.5 | 72% -> 44% | 38 | no cap | 1 | 52 |
| reef SURVIVAL | 1.4 | 3.4 | 7.4% | 1.0 | 26.5 | 37% -> 8% | 301 | 378 | 0 | 132 |
| ocean old defaults | 1.7 | 2.8 | 7.8% | 2.4 | 53.9 | 79% -> 43% | 34 | no cap | 0 | 49 |
| ocean SURVIVAL | 0.7 | 4.7 | 5.1% | 1.0 | 24.1 | 18% -> 2% | 311 | 429 | 2 | 135 |

## the Bioluminescent Lure (careful bot, with and without the trait from the start)

| run | chases/min | mean chase (s) | time chased | bites/min | eaten/min | pellet share of growth, first 20% -> last 20% | s to ascend size | s to max size | deaths | creatures |
|---|---|---|---|---|---|---|---|---|---|---|
| pond old no lure | 0.4 | 0.6 | 0.3% | 0.0 | 38.5 | 64% -> 31% | 34 | no cap | 0 | 59 |
| pond old with lure | 0.0 | - | 0.0% | 0.0 | 76.1 | 34% -> 16% | 15 | no cap | 0 | 59 |
| pond SURVIVAL no lure | 0.0 | - | 0.0% | 0.0 | 38.4 | 44% -> 24% | 192 | 286 | 0 | 120 |
| pond SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 39.3 | 44% -> 8% | 152 | 215 | 0 | 120 |
| reef old no lure | 0.8 | 129.0 | 65.0% | 0.0 | 14.4 | 76% -> 43% | 110 | no cap | 0 | 52 |
| reef old with lure | 0.0 | - | 0.0% | 0.0 | 76.1 | 25% -> 26% | 18 | no cap | 0 | 52 |
| reef SURVIVAL no lure | 0.1 | 3.0 | 0.3% | 0.0 | 33.8 | 23% -> 4% | 202 | 324 | 0 | 132 |
| reef SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 35.7 | 15% -> 12% | 165 | 282 | 0 | 132 |
| ocean old no lure | 0.3 | 2.7 | 1.4% | 0.0 | 50.7 | 75% -> 62% | 38 | no cap | 0 | 49 |
| ocean old with lure | 0.0 | - | 0.0% | 0.0 | 94.2 | 26% -> 27% | 16 | no cap | 0 | 49 |
| ocean SURVIVAL no lure | 0.0 | - | 0.0% | 0.0 | 39.9 | 9% -> 2% | 213 | 377 | 0 | 135 |
| ocean SURVIVAL with lure | 0.0 | - | 0.0% | 0.0 | 41.6 | 11% -> 5% | 191 | 375 | 0 | 135 |


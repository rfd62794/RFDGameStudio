# Shoal Core dodge: the quarter turn against the half turn

Made by `ts/tools/shoal-dodge-angle-report.ts` (`cd ts && npx vite-node tools/shoal-dodge-angle-report.ts -- --seeds 16 --write ../docs/SHOAL_DODGE_ANGLE_REPORT.md`), on the runs in `ts/tests/_shared/shoalDodgeAngleSim.ts`. **A bot, not a person, and starting values, not play-tested.**

One hunter that is already chasing (SURVIVAL rules, every hunter kind of the level that bites a player standing still 1.5 units away in at least 5% of 40 runs), at 1.5, 2.5 and 4 units, straight behind, 30 degrees either side of that, and from the side (left and right). The player swims at 60 to 100% of its full speed (seed-dependent), dodges in the first step (or never: "none"), and then keeps swimming at full speed. A run counts as caught when the hunter bites within 5 s. 16 seeds (1..16) per cell; the hunter is placed up to 0.9 to the side and 1 up or down by the seed. Columns: **none / half turn / quarter turn**. The half turn is exactly the old numbers (0.35 s, flip 2 times the top speed, push 0.3 s at 1.2 times); the quarter turn is the SURVIVAL preset. Nothing else differs.

"Sensible side" = the dodge is away from a hunter that is at one side (either side for one straight behind or 30 degrees off); "all sides" also counts the player that dodges toward a hunter at the side. "After the dodge": `away` = swims straight away from the hunter, `ahead` = swims the way the fish faces.

## By level (all kinds, all gaps, all bearings)

| level | after the dodge | sensible side (none / half / quarter) | all sides (none / half / quarter) |
|---|---|---|---|
| pond | away | 2% / 0% / 0% | 2% / 17% / 6% |
| pond | ahead | 3% / 0% / 0% | 4% / 17% / 6% |
| reef | away | 29% / 25% / 21% | 30% / 48% / 35% |
| reef | ahead | 34% / 25% / 21% | 36% / 48% / 35% |
| ocean | away | 62% / 78% / 55% | 63% / 87% / 66% |
| ocean | ahead | 69% / 78% / 56% | 71% / 87% / 69% |

## By hunter kind (after = away, sensible side)

| level | kind | 1.5 units | 2.5 units | 4 units | all |
|---|---|---|---|---|---|
| pond | frog | 0% / 0% / 0% | 0% / 0% / 0% | 0% / 0% / 0% | 0% / 0% / 0% |
| pond | bottom_feeder | 0% / 0% / 0% | 0% / 0% / 0% | 0% / 0% / 0% | 0% / 0% / 0% |
| pond | turtle | 5% / 0% / 0% | 0% / 0% / 0% | 0% / 0% / 0% | 2% / 0% / 0% |
| pond | koi | 17% / 0% / 0% | 0% / 0% / 0% | 0% / 0% / 0% | 6% / 0% / 0% |
| reef | reef_turtle | 58% / 22% / 28% | 0% / 0% / 0% | 0% / 4% / 0% | 19% / 9% / 9% |
| reef | reef_shark | 100% / 100% / 100% | 16% / 6% / 0% | 0% / 20% / 0% | 39% / 42% / 33% |
| ocean | abyss_eel | 100% / 100% / 100% | 65% / 77% / 27% | 0% / 33% / 0% | 55% / 70% / 42% |
| ocean | abyss_stalker | 100% / 100% / 100% | 100% / 100% / 100% | 7% / 58% / 0% | 69% / 86% / 67% |

## By bearing and gap (all levels and kinds, after = away, sensible side)

| hunter | 1.5 units | 2.5 units | 4 units | all |
|---|---|---|---|---|
| behind | 41% / 38% / 38% | 17% / 27% / 13% | 0% / 34% / 0% | 20% / 33% / 17% |
| behind+30 | 44% / 38% / 40% | 19% / 22% / 13% | 0% / 9% / 0% | 21% / 23% / 17% |
| behind-30 | 43% / 38% / 39% | 20% / 18% / 13% | 0% / 9% / 0% | 21% / 22% / 17% |
| side right | 57% / 44% / 44% | 30% / 20% / 23% | 3% / 0% / 0% | 30% / 21% / 22% |
| side left | 59% / 47% / 47% | 32% / 23% / 23% | 2% / 0% / 0% | 31% / 23% / 23% |

## By bearing and gap, the player dodges TOWARD a hunter at the side (after = away)

| hunter | 1.5 units | 2.5 units | 4 units |
|---|---|---|---|
| side right | 57% / 52% / 61% | 30% / 93% / 57% | 3% / 92% / 64% |
| side left | 59% / 55% / 64% | 32% / 95% / 58% | 2% / 89% / 67% |

## The exit push angle (quarter turn, after = away, all sides; caught in each level)

| push.angle (rad) | pond | reef | ocean |
|---|---|---|---|
| 0 | 9% | 35% | 70% |
| 0.25 | 7% | 35% | 67% |
| 0.5 (preset) | 6% | 35% | 66% |
| 0.8 | 4% | 34% | 66% |
| 1.1 | 3% | 33% | 65% |
| 1.5 | 3% | 32% | 65% |

## The numbers I changed, and why (quarter turn, after = away, sensible side, plus the 30 s "dodge whenever ready while standing still" row: share of runs with a bite, hunter that gives up as usual / hunter that always comes back, 40 seeds)

| flip numbers | pond | reef | ocean | 30 s spam, pond koi |
|---|---|---|---|---|
| old half turn (0.35 s, flip 2, push 0.3 s at 1.2) | 0% | 25% | 78% | 98% / 100% |
| quarter turn, the old flip and push numbers (0.35 s, flip 2, push 0.3 s at 1.2) | 0% | 20% | 54% | 0% / 98% |
| quarter turn, 0.25 s, the old flip and push | 0% | 20% | 54% | 3% / 100% |
| **preset**: quarter turn, 0.25 s, flip 1.5, push 0.2 s at 0.9 | 0% | 21% | 55% | 90% / 100% |
| no dodge (swim on) | 2% | 29% | 62% | - |

## Turn rate

| dodge | angle | time | average | peak (ease in and out) |
|---|---|---|---|---|
| old half turn | 180 degrees | 0.35 s | 514 degrees/s | 771 degrees/s |
| quarter turn over the old 0.35 s (not used) | 90 degrees | 0.35 s | 257 degrees/s | 386 degrees/s |
| quarter turn (preset) | 90 degrees | 0.25 s | 360 degrees/s | 540 degrees/s |

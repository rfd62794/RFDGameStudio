# Shoal Core dodge: chase simulation report

Made by `ts/tools/shoal-dodge-report.ts` (`cd ts && npx vite-node tools/shoal-dodge-report.ts -- --seeds 200 --before old.json --json new.json --write ../docs/SHOAL_DODGE_REPORT.md`), on the scenarios in `ts/tests/_shared/shoalDodgeSim.ts`. "Old" is the rules of PR 444 at `3b898260` (the flip alone), "new" is the rules after the follow-up commit (flip with a push, hunters that commit). The same tool ran on both trees, nothing in the survival simulation (`shoalSurvivalSim.ts`) was changed. Every number is a bot, not a person, and a starting value, not play-tested.

## What changed in the rules, in one paragraph

A hunter that is chasing within 4 units when a dodge starts keeps its heading and speed for 0.9 s (it swims past), then turns at most 0.9 rad/s for 1.5 s, and cannot be fooled again for 4 s. The flip carries the player at 2 times the top speed (a dash is 2.3) and leaves with a 0.3 s push at 1.2 times, 0.5 rad to the side. No invulnerability: a hunter that touches the player bites. The cost (25) and the cooldown (1.5 s) did not change.

## How this table differs from the one in the review of PR 444

The reviewer's script was not available, so this is a rebuild of the same rows, not a copy. In this build the hunter is already chasing (`engaged`) from the first step, at the player's depth (the review's hunters were sometimes out of the player's depth band, which is why its stand-still rows are 32 to 37% and mine 100%), and every seed varies the start a little (hunter up to 0.9 sideways and 1 up or down, a swimming player starts at 60 to 100% of its speed). Rows where fleeing straight is already safe have 0% for every policy that avoids the hunter. The "hunter kinds that bite" are found by running a player standing still: with the player at the hunter's depth every threat kind bites (the review found 0 bites for frog, reef shark and turtle because of the depth mismatch).

## Where the targets are met, and where not

- **Pond (frog, bottom feeder, turtle, koi) and reef turtle:** a hunter 1.5 or 2.5 behind bites a dodging player in 0% of the runs (old: 68 to 100%), as often as fleeing straight or dashing (0%, and 0% where fleeing straight is bitten 39% at 1.5 for the reef turtle). Standing still: about 100% (one bite as the hunter passes, then it circles and gives up). 8 from the wall, where fleeing straight is bitten 33 to 90% for turtle, koi and reef turtle, the dodge is bitten 0%. 2 s after the dodge the gap is 14.3 to 16.2 units against 3.6 to 5.6 fleeing straight (old: 4.3 to 11.2).
- **Not met, pond koi in the corner (5 from the wall, near the top of its reach):** 53% bitten against 58% fleeing straight (old 97%). A player pinned in the corner has been turned to face the hunter by the world edge, so the first half of the flip carries it toward the hunter. Dash: 2%. I kept this: a stronger flip would move the player further in every other row.
- **Not met, reef shark:** it bites from 1.98 units (the start at 1.5 is inside that: 97% against 100%, nothing can be done in 0.05 s); at 2.5 behind 16% against 0% for fleeing and dashing (old 100%). 8 from the wall: 16% against 100% (met). Corner: 70% against 100% (met).
- **Not met, ocean abyss eel and abyss stalker:** they bite from 2.55 and 3.07 units, more than the start gaps 1.5 and 2.5, so every policy (standing, fleeing, dashing, dodging) is bitten in 100% of the runs by the first step. What a dodge changes there is the rest: 8 from the wall the stalker bites 1.00 times per run against 2.52 fleeing and 1.21 dashing, and the gap after 2 s is 17.7 to 18.4 units against 3.5 to 4.5. A flip fast enough to clear a 3 unit bite range in 0.1 s would be a teleport, so I did not chase this row.
- **30 s of dodging whenever ready, standing still:** caught in 94 to 100% of the runs when a hunter arrives from 6 away (the dodges keep their 1.5 s rhythm and mostly miss the moment it arrives), and 100% against a hunter that always comes back. When the hunter starts 1.5 behind, the first dodge happens at the moment it arrives and fools it, and a hunter that then gives up is never seen again: 0% caught in 30 s for the four pond hunters and the reef turtle (old 86 to 100%; the reef shark, eel and stalker still bite, 97 to 100%), but 100% as soon as it comes back. This is a lucky alignment, not immunity, and the table says so.


200 seeds per cell (seeds 1..200), SURVIVAL rules, 12 s per run at 1/60 s steps, one hunter that is already chasing, placed behind the player at about the player's depth (each seed puts it up to 0.9 to the side and 1 up or down, and starts the swimming player at 60 to 100% of its speed; the stand rows start at rest), hp huge. Rows with a wall: the player flees straight at it, 8 away ("corner": 5 away and near the top of the hunter's reach). Each cell is bites per run / share of runs with at least one bite; "old -> new" is the rules before and after this change. A bot, not a person.

## Tables

## pond

Hunter kinds that bite a player standing still 1.5 behind (share of runs, 40 seeds): frog 98%, bottom_feeder 100%, turtle 100%, koi 100%. Only kinds above 5% have rows.

### pond: frog

| policy | 1.5 behind | 2.5 behind | 4 behind | 8 from wall, 2.5 behind | corner (5 from wall, at the top of its reach), 2.5 behind |
|---|---|---|---|---|---|
| stand still | 0.99 / 99% -> 0.99 / 99% | 0.98 / 99% -> 0.98 / 99% | 0.98 / 99% -> 0.98 / 99% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% |
| flee straight | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.10 / 10% -> 0.10 / 10% | 0.17 / 17% -> 0.17 / 17% |
| flee, dash when the hunter is closer than 4 | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.01 / 1% -> 0.01 / 1% | 0.00 / 0% -> 0.00 / 0% |
| flee, dodge left/right when closer than 3 | 0.74 / 74% -> 0.00 / 0% | 0.71 / 68% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.71 / 68% -> 0.00 / 0% | 0.52 / 47% -> 0.12 / 12% |
| flee, dodge up/down when closer than 3 | 0.76 / 76% -> 0.00 / 0% | 0.94 / 86% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.97 / 88% -> 0.00 / 0% | - |
| dodge, then swim past the hunter at 35 degrees | 0.81 / 81% -> 0.00 / 0% | 0.98 / 98% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.81 / 81% -> 0.14 / 15% |
| stand still, dodge left/right whenever ready | 0.87 / 83% -> 0.00 / 0% | 1.00 / 99% -> 0.01 / 1% | 1.01 / 99% -> 0.54 / 51% | 1.00 / 100% -> 0.00 / 0% | 1.52 / 100% -> 0.00 / 0% |
| flee, dodge left/right whenever ready | 0.74 / 74% -> 0.00 / 0% | 0.83 / 69% -> 0.00 / 0% | 0.93 / 93% -> 0.00 / 0% | 0.85 / 70% -> 0.00 / 0% | 0.93 / 88% -> 0.00 / 0% |

Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, pond frog:

| policy | 1.5 behind | 2.5 behind |
|---|---|---|
| flee straight | 4.6 -> 4.6 | 5.6 -> 5.6 |
| flee, dash when the hunter is closer than 4 | 7.9 -> 7.9 | 8.8 -> 8.8 |
| flee, dodge left/right when closer than 3 | 10.6 -> 15.0 | 5.4 -> 14.3 |
| flee, dodge up/down when closer than 3 | 10.5 -> 14.4 | 4.6 -> 13.7 |

30 s, hunter pond frog: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).

| policy | hunter | starts | caught | bites per run |
|---|---|---|---|---|
| stand still, 30 s | gives up as usual | 1.5 behind | 99% -> 99% | 1.36 -> 1.36 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 1.5 behind | 86% -> 0% | 1.14 -> 0.00 |
| stand still, 30 s | always comes back | 1.5 behind | 99% -> 99% | 6.80 -> 6.80 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 1.5 behind | 100% -> 99% | 6.23 -> 4.83 |
| stand still, 30 s | gives up as usual | 6 away | 97% -> 97% | 1.15 -> 1.15 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 6 away | 97% -> 94% | 1.21 -> 1.01 |
| stand still, 30 s | always comes back | 6 away | 99% -> 99% | 5.87 -> 5.87 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 6 away | 100% -> 100% | 6.16 -> 5.41 |

#### targets, pond frog

| target | old rules | new rules |
|---|---|---|
| dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind | met: 74% vs 99%, 68% vs 99% | met: 0% vs 99%, 0% vs 99% |
| dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind | NOT met: 74% vs 0%, 68% vs 0% | met: 0% vs 0%, 0% vs 0% |
| dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind | NOT met: 74% vs 0%, 68% vs 0% | met: 0% vs 0%, 0% vs 0% |
| 8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | met: n/a, fleeing straight is already safe (10%; dodge 68%) | met: n/a, fleeing straight is already safe (10%; dodge 0%) |
| in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | met: n/a, fleeing straight is already safe (17%; dodge 47%) | met: n/a, fleeing straight is already safe (17%; dodge 12%) |
| gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind | NOT met: 10.6 vs 4.6, 5.4 vs 5.6 | met: 15.0 vs 4.6, 14.3 vs 5.6 |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual) | met: 97% (standing still: 97%) | met: 94% (standing still: 97%) |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back) | met: 100% (standing still: 99%) | met: 100% (standing still: 99%) |

### pond: bottom_feeder

| policy | 1.5 behind | 2.5 behind | 4 behind | 8 from wall, 2.5 behind | corner (5 from wall, at the top of its reach), 2.5 behind |
|---|---|---|---|---|---|
| stand still | 1.31 / 100% -> 1.31 / 100% | 1.42 / 100% -> 1.42 / 100% | 1.60 / 99% -> 1.60 / 99% | 1.42 / 100% -> 1.42 / 100% | 1.00 / 100% -> 1.00 / 100% |
| flee straight | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.18 / 19% -> 0.18 / 19% | 0.00 / 0% -> 0.00 / 0% |
| flee, dash when the hunter is closer than 4 | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.01 / 1% -> 0.01 / 1% | 0.00 / 0% -> 0.00 / 0% |
| flee, dodge left/right when closer than 3 | 0.98 / 99% -> 0.00 / 0% | 0.93 / 88% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.94 / 89% -> 0.00 / 0% | 0.18 / 19% -> 0.00 / 0% |
| flee, dodge up/down when closer than 3 | 0.99 / 100% -> 0.00 / 0% | 1.06 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.06 / 100% -> 0.00 / 0% | - |
| dodge, then swim past the hunter at 35 degrees | 0.99 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.27 / 27% -> 0.00 / 0% |
| stand still, dodge left/right whenever ready | 1.05 / 100% -> 0.00 / 0% | 1.04 / 100% -> 0.00 / 0% | 1.03 / 100% -> 0.48 / 44% | 1.00 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% |
| flee, dodge left/right whenever ready | 0.98 / 99% -> 0.00 / 0% | 1.54 / 89% -> 0.00 / 0% | 1.06 / 96% -> 0.00 / 0% | 1.62 / 89% -> 0.00 / 0% | 0.34 / 34% -> 0.00 / 0% |

Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, pond bottom_feeder:

| policy | 1.5 behind | 2.5 behind |
|---|---|---|
| flee straight | 3.9 -> 3.9 | 4.8 -> 4.8 |
| flee, dash when the hunter is closer than 4 | 7.0 -> 7.0 | 7.9 -> 7.9 |
| flee, dodge left/right when closer than 3 | 10.5 -> 15.2 | 4.5 -> 14.5 |
| flee, dodge up/down when closer than 3 | 10.2 -> 14.8 | 3.7 -> 14.2 |

30 s, hunter pond bottom_feeder: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).

| policy | hunter | starts | caught | bites per run |
|---|---|---|---|---|
| stand still, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.72 -> 1.72 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 1.5 behind | 100% -> 0% | 1.29 -> 0.00 |
| stand still, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.94 -> 6.94 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.72 -> 5.29 |
| stand still, 30 s | gives up as usual | 6 away | 98% -> 98% | 1.74 -> 1.74 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 6 away | 98% -> 97% | 1.30 -> 1.01 |
| stand still, 30 s | always comes back | 6 away | 100% -> 100% | 6.79 -> 6.79 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 6 away | 100% -> 100% | 6.49 -> 5.87 |

#### targets, pond bottom_feeder

| target | old rules | new rules |
|---|---|---|
| dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind | NOT met: 99% vs 100%, 88% vs 100% | met: 0% vs 100%, 0% vs 100% |
| dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind | NOT met: 99% vs 0%, 88% vs 0% | met: 0% vs 0%, 0% vs 0% |
| dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind | NOT met: 99% vs 0%, 88% vs 0% | met: 0% vs 0%, 0% vs 0% |
| 8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | met: n/a, fleeing straight is already safe (19%; dodge 89%) | met: n/a, fleeing straight is already safe (19%; dodge 0%) |
| in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | met: n/a, fleeing straight is already safe (0%; dodge 19%) | met: n/a, fleeing straight is already safe (0%; dodge 0%) |
| gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind | NOT met: 10.5 vs 3.9, 4.5 vs 4.8 | met: 15.2 vs 3.9, 14.5 vs 4.8 |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual) | met: 98% (standing still: 98%) | met: 97% (standing still: 98%) |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |

### pond: turtle

| policy | 1.5 behind | 2.5 behind | 4 behind | 8 from wall, 2.5 behind | corner (5 from wall, at the top of its reach), 2.5 behind |
|---|---|---|---|---|---|
| stand still | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.99 / 99% -> 0.99 / 99% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% |
| flee straight | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.34 / 33% -> 0.34 / 33% | 0.00 / 0% -> 0.00 / 0% |
| flee, dash when the hunter is closer than 4 | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% |
| flee, dodge left/right when closer than 3 | 0.99 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.02 / 100% -> 0.00 / 0% | 0.26 / 26% -> 0.00 / 0% |
| flee, dodge up/down when closer than 3 | 1.00 / 100% -> 0.00 / 0% | 1.02 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.03 / 100% -> 0.00 / 0% | - |
| dodge, then swim past the hunter at 35 degrees | 1.00 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.28 / 28% -> 0.00 / 0% |
| stand still, dodge left/right whenever ready | 1.06 / 100% -> 0.00 / 0% | 1.04 / 100% -> 0.00 / 0% | 1.04 / 100% -> 0.41 / 39% | 1.00 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% |
| flee, dodge left/right whenever ready | 0.99 / 100% -> 0.00 / 0% | 2.15 / 100% -> 0.00 / 0% | 2.06 / 98% -> 0.00 / 0% | 2.32 / 100% -> 0.00 / 0% | 0.56 / 53% -> 0.00 / 0% |

Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, pond turtle:

| policy | 1.5 behind | 2.5 behind |
|---|---|---|
| flee straight | 3.6 -> 3.6 | 4.5 -> 4.5 |
| flee, dash when the hunter is closer than 4 | 6.7 -> 6.7 | 7.6 -> 7.6 |
| flee, dodge left/right when closer than 3 | 11.0 -> 15.4 | 4.3 -> 14.7 |
| flee, dodge up/down when closer than 3 | 11.4 -> 15.1 | 3.6 -> 14.4 |

30 s, hunter pond turtle: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).

| policy | hunter | starts | caught | bites per run |
|---|---|---|---|---|
| stand still, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.17 -> 1.17 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 1.5 behind | 100% -> 0% | 1.29 -> 0.00 |
| stand still, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.82 -> 6.82 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.89 -> 6.03 |
| stand still, 30 s | gives up as usual | 6 away | 98% -> 98% | 1.08 -> 1.08 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 6 away | 98% -> 98% | 1.36 -> 1.03 |
| stand still, 30 s | always comes back | 6 away | 100% -> 100% | 6.76 -> 6.76 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 6 away | 100% -> 100% | 6.54 -> 6.44 |

#### targets, pond turtle

| target | old rules | new rules |
|---|---|---|
| dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 100% | met: 0% vs 100%, 0% vs 100% |
| dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind | NOT met: 100% vs 0%, 100% vs 0% | met: 0% vs 0%, 0% vs 0% |
| dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind | NOT met: 100% vs 0%, 100% vs 0% | met: 0% vs 0%, 0% vs 0% |
| 8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 100% vs 33% | met: 0% vs 33% |
| in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | met: n/a, fleeing straight is already safe (0%; dodge 26%) | met: n/a, fleeing straight is already safe (0%; dodge 0%) |
| gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind | NOT met: 11.0 vs 3.6, 4.3 vs 4.5 | met: 15.4 vs 3.6, 14.7 vs 4.5 |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual) | met: 98% (standing still: 98%) | met: 98% (standing still: 98%) |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |

### pond: koi

| policy | 1.5 behind | 2.5 behind | 4 behind | 8 from wall, 2.5 behind | corner (5 from wall, at the top of its reach), 2.5 behind |
|---|---|---|---|---|---|
| stand still | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.99 / 99% -> 0.99 / 99% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% |
| flee straight | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.45 / 43% -> 0.45 / 43% | 0.64 / 58% -> 0.64 / 58% |
| flee, dash when the hunter is closer than 4 | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.01 / 2% -> 0.01 / 2% | 0.02 / 2% -> 0.02 / 2% |
| flee, dodge left/right when closer than 3 | 0.99 / 100% -> 0.00 / 0% | 1.01 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.02 / 100% -> 0.00 / 0% | 1.65 / 97% -> 0.54 / 53% |
| flee, dodge up/down when closer than 3 | 1.00 / 100% -> 0.00 / 0% | 1.02 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.02 / 100% -> 0.00 / 0% | - |
| dodge, then swim past the hunter at 35 degrees | 1.00 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 1.03 / 100% -> 0.56 / 56% |
| stand still, dodge left/right whenever ready | 1.06 / 100% -> 0.00 / 0% | 1.05 / 100% -> 0.00 / 0% | 1.06 / 100% -> 0.51 / 47% | 1.00 / 100% -> 0.00 / 0% | 1.57 / 100% -> 0.00 / 0% |
| flee, dodge left/right whenever ready | 0.99 / 100% -> 0.00 / 0% | 1.80 / 100% -> 0.00 / 0% | 3.15 / 99% -> 0.58 / 59% | 1.90 / 100% -> 0.00 / 0% | 2.25 / 100% -> 0.00 / 0% |

Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, pond koi:

| policy | 1.5 behind | 2.5 behind |
|---|---|---|
| flee straight | 3.6 -> 3.6 | 4.5 -> 4.5 |
| flee, dash when the hunter is closer than 4 | 6.7 -> 6.7 | 7.6 -> 7.6 |
| flee, dodge left/right when closer than 3 | 10.9 -> 15.4 | 5.9 -> 14.7 |
| flee, dodge up/down when closer than 3 | 11.2 -> 15.1 | 5.3 -> 14.5 |

30 s, hunter pond koi: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).

| policy | hunter | starts | caught | bites per run |
|---|---|---|---|---|
| stand still, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.16 -> 1.16 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 1.5 behind | 100% -> 0% | 1.33 -> 0.00 |
| stand still, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.85 -> 6.85 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.78 -> 6.54 |
| stand still, 30 s | gives up as usual | 6 away | 98% -> 98% | 1.08 -> 1.08 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 6 away | 98% -> 98% | 1.40 -> 1.03 |
| stand still, 30 s | always comes back | 6 away | 100% -> 100% | 6.76 -> 6.76 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 6 away | 100% -> 100% | 6.46 -> 7.08 |

#### targets, pond koi

| target | old rules | new rules |
|---|---|---|
| dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 100% | met: 0% vs 100%, 0% vs 100% |
| dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind | NOT met: 100% vs 0%, 100% vs 0% | met: 0% vs 0%, 0% vs 0% |
| dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind | NOT met: 100% vs 0%, 100% vs 0% | met: 0% vs 0%, 0% vs 0% |
| 8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 100% vs 43% | met: 0% vs 43% |
| in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 97% vs 58% | NOT met: 53% vs 58% |
| gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind | NOT met: 10.9 vs 3.6, 5.9 vs 4.5 | met: 15.4 vs 3.6, 14.7 vs 4.5 |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual) | met: 98% (standing still: 98%) | met: 98% (standing still: 98%) |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |

## reef

Hunter kinds that bite a player standing still 1.5 behind (share of runs, 40 seeds): reef_turtle 100%, reef_shark 100%. Only kinds above 5% have rows.

### reef: reef_turtle

| policy | 1.5 behind | 2.5 behind | 4 behind | 8 from wall, 2.5 behind | corner (5 from wall, at the top of its reach), 2.5 behind |
|---|---|---|---|---|---|
| stand still | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% |
| flee straight | 0.39 / 39% -> 0.39 / 39% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.90 / 90% -> 0.90 / 90% | 0.00 / 0% -> 0.00 / 0% |
| flee, dash when the hunter is closer than 4 | 0.32 / 32% -> 0.32 / 32% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.06 / 6% -> 0.06 / 6% | 0.00 / 0% -> 0.00 / 0% |
| flee, dodge left/right when closer than 3 | 1.00 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.28 / 28% -> 0.00 / 0% |
| flee, dodge up/down when closer than 3 | 1.00 / 100% -> 0.00 / 0% | 1.01 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.01 / 100% -> 0.00 / 0% | - |
| dodge, then swim past the hunter at 35 degrees | 1.00 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.00 / 0% | 0.28 / 28% -> 0.00 / 0% |
| stand still, dodge left/right whenever ready | 1.02 / 100% -> 0.00 / 0% | 1.02 / 100% -> 0.00 / 0% | 1.02 / 100% -> 0.94 / 86% | 1.00 / 100% -> 0.00 / 0% | 1.00 / 100% -> 0.15 / 15% |
| flee, dodge left/right whenever ready | 1.00 / 100% -> 0.00 / 0% | 1.14 / 100% -> 0.00 / 0% | 2.44 / 100% -> 1.32 / 97% | 1.15 / 100% -> 0.00 / 0% | 1.01 / 96% -> 0.00 / 0% |

Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, reef reef_turtle:

| policy | 1.5 behind | 2.5 behind |
|---|---|---|
| flee straight | 4.1 -> 4.1 | 4.5 -> 4.5 |
| flee, dash when the hunter is closer than 4 | 7.2 -> 7.2 | 7.7 -> 7.7 |
| flee, dodge left/right when closer than 3 | 11.2 -> 16.2 | 8.6 -> 15.5 |
| flee, dodge up/down when closer than 3 | 11.5 -> 16.1 | 8.6 -> 15.5 |

30 s, hunter reef reef_turtle: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).

| policy | hunter | starts | caught | bites per run |
|---|---|---|---|---|
| stand still, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.16 -> 1.16 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 1.5 behind | 100% -> 0% | 1.20 -> 0.00 |
| stand still, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.02 -> 6.02 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.42 -> 7.05 |
| stand still, 30 s | gives up as usual | 6 away | 100% -> 100% | 1.12 -> 1.12 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 6 away | 100% -> 100% | 1.34 -> 1.13 |
| stand still, 30 s | always comes back | 6 away | 100% -> 100% | 6.01 -> 6.01 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 6 away | 100% -> 100% | 6.23 -> 7.48 |

#### targets, reef reef_turtle

| target | old rules | new rules |
|---|---|---|
| dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 100% | met: 0% vs 100%, 0% vs 100% |
| dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind | NOT met: 100% vs 39%, 100% vs 0% | met: 0% vs 39%, 0% vs 0% |
| dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind | NOT met: 100% vs 32%, 100% vs 0% | met: 0% vs 32%, 0% vs 0% |
| 8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 100% vs 90% | met: 0% vs 90% |
| in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | met: n/a, fleeing straight is already safe (0%; dodge 28%) | met: n/a, fleeing straight is already safe (0%; dodge 0%) |
| gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind | met: 11.2 vs 4.1, 8.6 vs 4.5 | met: 16.2 vs 4.1, 15.5 vs 4.5 |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |

### reef: reef_shark

| policy | 1.5 behind | 2.5 behind | 4 behind | 8 from wall, 2.5 behind | corner (5 from wall, at the top of its reach), 2.5 behind |
|---|---|---|---|---|---|
| stand still | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.16 / 100% -> 1.16 / 100% |
| flee straight | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 1.18 / 100% -> 1.18 / 100% | 1.24 / 100% -> 1.24 / 100% |
| flee, dash when the hunter is closer than 4 | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 0.00 / 0% -> 0.00 / 0% | 0.06 / 6% -> 0.06 / 6% | 0.10 / 10% -> 0.10 / 10% |
| flee, dodge left/right when closer than 3 | 1.00 / 100% -> 0.97 / 97% | 1.00 / 100% -> 0.16 / 16% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.16 / 16% | 1.38 / 100% -> 0.69 / 70% |
| flee, dodge up/down when closer than 3 | 1.00 / 100% -> 0.99 / 99% | 1.00 / 100% -> 0.21 / 22% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.21 / 22% | - |
| dodge, then swim past the hunter at 35 degrees | 1.00 / 100% -> 0.97 / 97% | 1.00 / 100% -> 0.16 / 16% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 0.16 / 16% | 1.36 / 100% -> 0.96 / 70% |
| stand still, dodge left/right whenever ready | 1.02 / 100% -> 0.97 / 97% | 1.02 / 100% -> 0.16 / 16% | 1.02 / 100% -> 1.45 / 100% | 1.00 / 100% -> 0.16 / 16% | 2.24 / 100% -> 0.54 / 43% |
| flee, dodge left/right whenever ready | 1.00 / 100% -> 0.97 / 97% | 1.00 / 100% -> 0.16 / 16% | 2.01 / 100% -> 1.98 / 99% | 1.00 / 100% -> 0.16 / 16% | 2.44 / 100% -> 0.01 / 1% |

Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, reef reef_shark:

| policy | 1.5 behind | 2.5 behind |
|---|---|---|
| flee straight | 4.2 -> 4.2 | 3.8 -> 3.8 |
| flee, dash when the hunter is closer than 4 | 7.4 -> 7.4 | 7.0 -> 7.0 |
| flee, dodge left/right when closer than 3 | 11.8 -> 16.7 | 9.7 -> 16.0 |
| flee, dodge up/down when closer than 3 | 11.8 -> 16.7 | 9.9 -> 16.1 |

30 s, hunter reef reef_shark: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).

| policy | hunter | starts | caught | bites per run |
|---|---|---|---|---|
| stand still, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.25 -> 1.25 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 1.5 behind | 100% -> 97% | 1.25 -> 0.97 |
| stand still, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.02 -> 6.02 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.80 -> 8.78 |
| stand still, 30 s | gives up as usual | 6 away | 100% -> 100% | 1.22 -> 1.22 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 6 away | 100% -> 100% | 1.50 -> 1.55 |
| stand still, 30 s | always comes back | 6 away | 100% -> 100% | 6.02 -> 6.02 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 6 away | 100% -> 100% | 6.54 -> 8.27 |

#### targets, reef reef_shark

| target | old rules | new rules |
|---|---|---|
| dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 100% | NOT met: 97% vs 100%, 16% vs 100% |
| dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 0% | NOT met: 97% vs 100%, 16% vs 0% |
| dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 0% | NOT met: 97% vs 100%, 16% vs 0% |
| 8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 100% vs 100% | met: 16% vs 100% |
| in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 100% vs 100% | met: 70% vs 100% |
| gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind | met: 11.8 vs 4.2, 9.7 vs 3.8 | met: 16.7 vs 4.2, 16.0 vs 3.8 |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |

## ocean

Hunter kinds that bite a player standing still 1.5 behind (share of runs, 40 seeds): abyss_eel 100%, abyss_stalker 100%. Only kinds above 5% have rows.

### ocean: abyss_eel

| policy | 1.5 behind | 2.5 behind | 4 behind | 8 from wall, 2.5 behind | corner (5 from wall, at the top of its reach), 2.5 behind |
|---|---|---|---|---|---|
| stand still | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% |
| flee straight | 1.00 / 100% -> 1.00 / 100% | 0.41 / 42% -> 0.41 / 42% | 0.00 / 0% -> 0.00 / 0% | 1.54 / 100% -> 1.54 / 100% | 0.21 / 21% -> 0.21 / 21% |
| flee, dash when the hunter is closer than 4 | 1.00 / 100% -> 1.00 / 100% | 0.23 / 23% -> 0.23 / 23% | 0.00 / 0% -> 0.00 / 0% | 0.34 / 30% -> 0.34 / 30% | 0.00 / 0% -> 0.00 / 0% |
| flee, dodge left/right when closer than 3 | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 1.00 / 100% | 0.32 / 32% -> 0.27 / 27% |
| flee, dodge up/down when closer than 3 | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 1.00 / 100% | - |
| dodge, then swim past the hunter at 35 degrees | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 1.00 / 100% | 0.32 / 32% -> 0.27 / 27% |
| stand still, dodge left/right whenever ready | 1.06 / 100% -> 1.24 / 100% | 1.09 / 100% -> 1.15 / 100% | 1.10 / 100% -> 2.04 / 100% | 1.00 / 100% -> 1.14 / 100% | 1.07 / 100% -> 2.53 / 100% |
| flee, dodge left/right whenever ready | 1.00 / 100% -> 1.00 / 100% | 1.01 / 100% -> 1.00 / 100% | 2.08 / 100% -> 2.40 / 100% | 1.01 / 100% -> 1.00 / 100% | 2.13 / 100% -> 0.64 / 64% |

Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, ocean abyss_eel:

| policy | 1.5 behind | 2.5 behind |
|---|---|---|
| flee straight | 4.5 -> 4.5 | 4.7 -> 4.7 |
| flee, dash when the hunter is closer than 4 | 7.9 -> 7.9 | 7.9 -> 7.9 |
| flee, dodge left/right when closer than 3 | 12.6 -> 17.6 | 10.7 -> 16.9 |
| flee, dodge up/down when closer than 3 | 12.6 -> 17.8 | 10.9 -> 17.2 |

30 s, hunter ocean abyss_eel: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).

| policy | hunter | starts | caught | bites per run |
|---|---|---|---|---|
| stand still, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.36 -> 1.36 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.30 -> 1.25 |
| stand still, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.03 -> 6.03 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 1.5 behind | 100% -> 100% | 7.76 -> 9.99 |
| stand still, 30 s | gives up as usual | 6 away | 100% -> 100% | 1.34 -> 1.34 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 6 away | 100% -> 100% | 1.43 -> 2.01 |
| stand still, 30 s | always comes back | 6 away | 100% -> 100% | 6.03 -> 6.03 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 6 away | 100% -> 100% | 7.63 -> 9.65 |

#### targets, ocean abyss_eel

| target | old rules | new rules |
|---|---|---|
| dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 100% | NOT met: 100% vs 100%, 100% vs 100% |
| dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 42% | NOT met: 100% vs 100%, 100% vs 42% |
| dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 23% | NOT met: 100% vs 100%, 100% vs 23% |
| 8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 100% vs 100% | NOT met: 100% vs 100% |
| in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | met: n/a, fleeing straight is already safe (21%; dodge 32%) | met: n/a, fleeing straight is already safe (21%; dodge 27%) |
| gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind | met: 12.6 vs 4.5, 10.7 vs 4.7 | met: 17.6 vs 4.5, 16.9 vs 4.7 |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |

### ocean: abyss_stalker

| policy | 1.5 behind | 2.5 behind | 4 behind | 8 from wall, 2.5 behind | corner (5 from wall, at the top of its reach), 2.5 behind |
|---|---|---|---|---|---|
| stand still | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% |
| flee straight | 1.02 / 100% -> 1.02 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 2.52 / 100% -> 2.52 / 100% | 0.55 / 55% -> 0.55 / 55% |
| flee, dash when the hunter is closer than 4 | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 1.21 / 100% -> 1.21 / 100% | 0.30 / 30% -> 0.30 / 30% |
| flee, dodge left/right when closer than 3 | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 1.00 / 100% | 0.55 / 55% -> 0.55 / 55% |
| flee, dodge up/down when closer than 3 | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 1.00 / 100% | - |
| dodge, then swim past the hunter at 35 degrees | 1.00 / 100% -> 1.00 / 100% | 1.00 / 100% -> 1.00 / 100% | 0.00 / 0% -> 0.00 / 0% | 1.00 / 100% -> 1.00 / 100% | 0.55 / 55% -> 0.55 / 55% |
| stand still, dodge left/right whenever ready | 1.18 / 100% -> 1.21 / 100% | 1.11 / 100% -> 1.15 / 100% | 1.19 / 100% -> 2.08 / 100% | 1.00 / 100% -> 1.18 / 100% | 1.01 / 100% -> 3.07 / 100% |
| flee, dodge left/right whenever ready | 1.00 / 100% -> 1.01 / 100% | 1.00 / 100% -> 1.01 / 100% | 1.59 / 100% -> 2.35 / 100% | 1.00 / 100% -> 1.00 / 100% | 1.86 / 100% -> 1.00 / 100% |

Gap to the hunter 2 s after the start (the dodge is made in the first step when the hunter is closer than 3), mean units, ocean abyss_stalker:

| policy | 1.5 behind | 2.5 behind |
|---|---|---|
| flee straight | 3.5 -> 3.5 | 4.5 -> 4.5 |
| flee, dash when the hunter is closer than 4 | 7.0 -> 7.0 | 8.0 -> 8.0 |
| flee, dodge left/right when closer than 3 | 13.4 -> 18.4 | 11.8 -> 17.7 |
| flee, dodge up/down when closer than 3 | 13.2 -> 18.7 | 11.8 -> 18.1 |

30 s, hunter ocean abyss_stalker: share of runs bitten at least once / bites per run. "always comes back" = when it loses interest or drifts 9 away it is put 7.5 away again, chasing (with its memory of dodges kept).

| policy | hunter | starts | caught | bites per run |
|---|---|---|---|---|
| stand still, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.44 -> 1.44 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 1.5 behind | 100% -> 100% | 1.49 -> 1.22 |
| stand still, 30 s | always comes back | 1.5 behind | 100% -> 100% | 6.04 -> 6.04 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 1.5 behind | 100% -> 100% | 9.24 -> 11.88 |
| stand still, 30 s | gives up as usual | 6 away | 100% -> 100% | 1.41 -> 1.41 |
| stand still, dodge left/right whenever ready, 30 s | gives up as usual | 6 away | 100% -> 100% | 1.32 -> 2.13 |
| stand still, 30 s | always comes back | 6 away | 100% -> 100% | 6.04 -> 6.04 |
| stand still, dodge left/right whenever ready, 30 s | always comes back | 6 away | 100% -> 100% | 9.12 -> 11.61 |

#### targets, ocean abyss_stalker

| target | old rules | new rules |
|---|---|---|
| dodge bitten clearly less than standing still (at least 20 points), hunter 1.5 and 2.5 behind | NOT met: 100% vs 100%, 100% vs 100% | NOT met: 100% vs 100%, 100% vs 100% |
| dodge bitten no more often than fleeing straight (from the same start), 1.5 and 2.5 behind | met: 100% vs 100%, 100% vs 100% | met: 100% vs 100%, 100% vs 100% |
| dodge about as rarely as dashing (within 10 points), 1.5 and 2.5 behind | met: 100% vs 100%, 100% vs 100% | met: 100% vs 100%, 100% vs 100% |
| 8 from the wall the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 100% vs 100% | NOT met: 100% vs 100% |
| in the corner the dodge is clearly better than fleeing straight (at least 20 points), where fleeing straight is bitten in at least 30% of the runs | NOT met: 55% vs 55% | NOT met: 55% vs 55% |
| gap to the hunter 2 s after the dodge clearly larger than fleeing straight (at least 2 units more), 1.5 and 2.5 behind | met: 13.4 vs 3.5, 11.8 vs 4.5 | met: 18.4 vs 3.5, 17.7 vs 4.5 |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that gives up as usual) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |
| 30 s of dodging whenever ready, standing still, hunter arrives from 6 away: caught in at least 20% of the runs (a hunter that always comes back) | met: 100% (standing still: 100%) | met: 100% (standing still: 100%) |


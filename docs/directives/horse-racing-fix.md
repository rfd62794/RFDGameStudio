# Derby Sim (horse_racing) fix: what changed

Status: done, 2026-12-03. Author: Grok (for Robert Floyd Dugger).

## Why it was marked Broken
Nova's playtest (2026-09-20): the Stable tab's "Enter a Race" button did nothing, breeding failed on
valid stallion x mare pairs, and the Betting path crashed to a black screen.

## Root causes (reproduced in headless Chromium on the built arcade app, `?game=horse_racing&embed=1`)
1. Dead "Enter a Race" button. `StableTab` passed `onNewRace` straight to `onClick`, so the click
   event arrived as `horseId`. No horse matched it, the code fell through to `_buildAiOnlyRace()`,
   which set a race without switching tabs. Nothing visible happened.
2. Betting crash and breeding failure. `call()` returns Lua results as an array (since 7eb56d6c,
   the same cause as Slither Rogue's NaN timer, fixed there in 8030afbd). Six horse_racing call sites
   still cast the array to a single value:
   - `BettingTab` `calculate_place_odds` / `calculate_show_odds`: `.toFixed` on an array threw
     `TypeError: ... toFixed is not a function`, which blanked the app (the "crash to black").
   - `BettingTab` `simulate_race`: results were the one-element wrapper, not the result rows.
   - `BreederTab` `breed_horses`: `raw['id']` was undefined, so it showed "Breeding failed - check
     sire/dam genders" for every pair.
   - `App` `update_horse_after_race`, `calculate_horse_price`, `generate_horse`: same wrapper bug.

## What this change does
- `components/StableTab.tsx`: `onClick={() => onNewRace()}`.
- `App.tsx` `_buildAiOnlyRace`: switch to the Betting tab after building the race, so an AI-only
  race (all horses resting) also opens where the player can see it.
- `components/BettingTab.tsx`, `components/BreederTab.tsx`, `App.tsx`: take element `[0]` from
  `call()` at the seven call sites above.
- `config.ts`: status `broken` -> `beta` (its status before #350).

## Verification (headless Chromium)
New Game -> How to Play -> To the Stables -> Enter a Race opens the Betting tab with odds (Win, Place,
Show) -> a $100 Win bet -> Run Race -> Start Race -> race completes with a results table and the
bet settled -> Continue: bank $1,000 -> $900, Races 1 -> Breed tab: Vanguard Spirit x Starlight
Dream -> "Foal Born!" (Vanguard Dream, Gen 2) with Claim Foal. No console errors.

## Follow-ups (not blocking)
- Finish times read 470-700 s for a 1600 m race; check the time scale in `simulate_race`.
- The standalone build (`vite.horse_racing.config.ts`) collapses the game area to zero height,
  because `#root` has only `min-height` and the content is absolutely positioned. The live site
  plays Derby Sim through the arcade app, which is unaffected. Fix before shipping the standalone.

## Reverse
`git revert <merge sha>`

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | claude |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-05 11:38 · agentflow-tick · none → Queued — suggested by heartbeat: Grok-authored fix appears in tree; needs independent review + headless verify + merge-state check
<!-- queue:end -->

# Choke Point (choke_point) fix: what changed

Status: done, 2026-12-03. Author: Grok (for Robert Floyd Dugger).

## Why it was marked Broken
Nova's playtest (2026-09-20): deploying worked, but "Commit Turn" never resolved, so turns never
advanced. Pressing Space reset the deployment.

## Root cause
Already fixed in code on 2026-10-04 by 720e1ae6 ("fix float wave-key lookup, add leaker core damage,
add wave solvability test"): wave keys were looked up with float keys, so waves never advanced and
un-shot enemies never resolved. Waves 3-6 (b77b025b) and the win card (0e403e39) followed. The game
was never re-verified, the live `/arcade/choke_point/` embed was still the old build or 404, and
#350 labeled it Broken from the September playtest. The Space reset is the browser activating the
focused Restart button, not a game bug.

## What this change does
- `ts/src/games/choke_point/config.ts`: status `broken` -> `dev` (its status before #350).
- No game code changes.

## Verification (headless Chromium, standalone build `npm run build:choke_point`)
- Establish Connection -> place a Barricade -> Commit Turn x8: crawlers advance one cell per turn,
  attack the barricade (12 -> 2 HP, then destroyed), one slips past and hits the core (10 -> 9 HP),
  energy grows each turn, Defense Logs update.
- Baseline strategy (an Autocannon at x=2 in every enemy row) played in the browser: waves 1 -> 6,
  "DEFENSE HELD - All waves cleared", 3 stars, in 23 turns. No console errors.
- `tests/test_choke_point_waves.ts` passes (wins through all six waves; doing nothing loses).

## Follow-ups (not blocking)
- Nova noted the accessibility labels disagree with the visual board; not re-checked here.
- The live site needs a deploy (with `/arcade/choke_point/` included) before players see the fix.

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
- 2026-12-05 11:26 · agentflow-tick · none → Queued — suggested by heartbeat: Done report; verify branch/main state, merge on gates, then safe-deploy /arcade/choke_point/
<!-- queue:end -->

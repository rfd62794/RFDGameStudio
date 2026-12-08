# Snake Roguelike (slither_rogue) fix: what changed

Status: done, 2026-12-03. Author: Grok (for Robert Floyd Dugger).

## Why it was marked Broken
Nova's playtest (2026-09-20) found every run launched to a black arena with a "Time NaN" timer.

## Root cause
`LuaExecutor.call()` returns every Lua result as an array (since 7eb56d6c, 2026-07-18). The game
read the array as the single render state, so `time_left` was undefined. Fixed on 2026-10-04 in
8030afbd ("fix the NaN timer so a run starts"), but the game was never re-verified or relabeled.

## What this change does
- `ts/src/games/slither_rogue/components/GameHUD.tsx` `formatTime`: the HUD timer printed the raw
  float (`04:54.91679599999992`). It now shows whole seconds (`04:54`).
- `ts/src/games/slither_rogue/components/MainMenu.tsx`: the subtitle rendered a literal `\u2022`
  (JSX attribute strings do not process escapes). It is now a JS string, so the bullets render.
- `ts/src/games/slither_rogue/config.ts`: status `broken` -> `beta` (its status before #350).

## Verification (headless Chromium, built arcade app at `?game=slither_rogue&embed=1` and the standalone build)
- Launch Run -> First Run Briefing -> Begin the Run: arena draws, snake follows the mouse, NPC snakes and fruit render.
- 2-minute run played to the end: timer counted 01:59 -> 00:00 in whole seconds, the Run Concluded screen and genome rating appeared.
- No console errors other than a missing favicon on the local server.
- `npx vitest run`: no new failures (see PR).

## Follow-ups (not blocking)
- The "Peak length" stat counts body points, so it can read in the thousands. Cosmetic.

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
- 2026-12-05 16:46 · agentflow-tick · none → Queued — suggested by heartbeat: Done record from outside agent; needs independent review + verify record on head sha, then merge/Done
<!-- queue:end -->

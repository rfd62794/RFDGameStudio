# Shoal Core: options contract

`createGame({ seed?, tier?, chase?, world?, growth?, magnet?, lure?, dodge? })` from `ts/src/engine/kit/shoalCore`. Defaults never change: every golden vector replays with no options.

## `chase` (opt-in, added 2026-12-19)

Tuning for how threats chase. All fields optional; an empty record (`CHASE_CLASSIC`) or no option is today's behaviour (instant homing, no speed cap, no give-up).

| field | meaning |
|---|---|
| `turnRate` | max heading change while chasing, rad/s (undefined or Infinity = instant homing) |
| `speedRatio` | cap chase speed at ratio x the player's full-throttle, non-dash top speed; a number, or per tier `{ pond, reef, ocean }` |
| `giveUpS` | seconds of continuous chase without reaching bite range before the creature gives up (state `lost`) |
| `cooldownS` | seconds after giving up before the same creature may chase again (default 0) |

Presets: `CHASE_CLASSIC = {}` and `CHASE_FAIR = { turnRate: 1.5, speedRatio: { pond: 0.9, reef: 0.95, ocean: 1.0 }, giveUpS: 4, cooldownS: 3 }`.
**CHASE_FAIR values are starting values from the Shoal Evolve touch/camera/predator research of 2026-12-19 (ElderIchor docs/research), untested in play.**

Mechanics: the options reach the AI as `AiCtx.chase`; `AiCtx.playerTopSpeed` is the same function the player step uses (no duplicated constants). Opt-in creatures carry extra optional fields `hx,hy,hz` (heading), `chaseT`, `calmT`; they are never set on the default path and are not in snapshots. No random draws are added; a creature that gives up heads directly away from the player for the cooldown. Tests: `ts/tests/test_kit_shoalCore_chase.ts`.

## `world` (opt-in, added 2026-12-19)

`createGame({ ..., world: WORLD_BANDS })`. No option = today's single cylinder (`WORLD`: r 34, floor 0.6, top 13.5) and free placement; goldens unchanged. An empty record `{}` changes nothing except that the snapshot then carries `world`.
`WorldTuning = { size?: per-tier { r, floor, top }, bands?: species -> [lo, hi], zones?: species -> Zone[] }`. **All numbers below are starting values chosen by the controller on 2026-12-19 from the owner's request ("scale the levels up slightly, and force certain predators, prey, or species, to stay within certain depth bands as well as area types"). Untested in play.**

Per-tier size (every use of the world size in the core reads `game.worldDims()`): pond r 38 / top 15; reef r 42 / top 18; ocean r 46 / top 22; floor 0.6. Covers' ring radius, `pushSafe` and the safe radius scale by tier radius / 34. With the option on, `snapshot().world = { r, floor, top }` (absent by default).

Bands are fractions of the water column (0 = floor, 1 = surface); zones: `shallows` = outer 30% of the radius, `open` = middle, `heart` = inner 25%, `cover` = inside a cover's radius.

| tier | species | band | zones |
|---|---|---|---|
| pond | morsel | 0.75-1.0 | any |
| pond | minnow | 0.45-0.95 | any |
| pond | frog | 0.7-1.0 | shallows, cover |
| pond | koi | 0.4-0.85 | open |
| pond | turtle | 0.25-0.8 | any |
| pond | snail | 0-0.12 | shallows, cover |
| pond | bottom_feeder | 0-0.25 | heart, open |
| reef | plankton | 0.5-1.0 | any |
| reef | reef_minnow | 0.35-0.9 | any |
| reef | clownfish | 0.05-0.4 | shallows, cover |
| reef | reef_turtle | 0.3-0.85 | any |
| reef | reef_shark | 0.45-0.95 | open |
| ocean | glow_mote | 0.2-0.9 | any |
| ocean | lantern_prey | 0.3-0.8 | any |
| ocean | glow_jelly | 0.5-1.0 | any |
| ocean | abyss_eel | 0-0.3 | heart, open |
| ocean | abyss_stalker | 0-0.45 | open |

Rules: spawn and respawn inside band and zone; wandering is steered softly back (a vertical and a radial bias, no teleport); fleeing and lured prey stop at their band edge. A chaser follows the player at most 0.1 of the column beyond its band edge, never leaves that margin itself, aims at the margin when the player is beyond it (state `lost`, it cannot bite, and the give-up timer keeps counting), a chaser never enters a cover disc unless `cover` is one of its zones, and leaves a chase in the shallows after 2 s (cooldown `cooldownS`, or 3 s if unset) unless `shallows` is one of its zones. Any option in `world` also routes threats through the fair-chase code path (an empty `chase` there behaves like the classic chase).
Draw order on the opt-in path (all after the creature's own spawn draws, none on the default path): zone pick (only if 2+ zones); for a cover zone cover pick, angle, radius, otherwise one radius draw (angle is kept); then one height draw in the band. Species with neither a band nor zones draw nothing. Tests: `ts/tests/test_kit_shoalCore_bands.ts`.

Renderer follow-ups when turning it on: ground and water-surface meshes sized from `snapshot().world` (r, top) instead of the old 34 / 13.5; fog and camera far plane scaled by r / 34; cover placement already follows the tier radius.

## Survival pass (opt-in, added 2026-12-20)

`createGame({ seed, tier, ...SURVIVAL })` (`SURVIVAL = { chase, world, growth, magnet, lure, dodge }`, in `survival.ts`, the one place to tune; the dodge numbers live in `dodge.ts`). No options = today's game; the golden file is untouched. **All numbers are starting values from the controller, tuned once against the headless simulation (`ts/tests/_shared/shoalSurvivalSim.ts`, report: `docs/SHOAL_SURVIVAL_REPORT.md`), not yet play-tested.**

**chase** (new fields on `ChaseTuning`; `giveUpS`, `cooldownS`, `speedRatio` may be per tier): `noticeS` (pond 1.2, reef 1.0, ocean 0.8), `sightScale` (0.6, 0.7, 0.8 of the old aggro range `8 + 3 x size`), `turnRate` 1.3, `speedRatio` 0.82 / 0.88 / 0.94, `giveUpS` 2.5 / 3 / 3.5, `cooldownS` 7 / 6 / 5, `leash` 1.5 (a chase ends beyond leash x sight and the hunter cools down), `maxChasers` 1 / 2 / 2. A hunter that sees the player turns toward it in state `notice` (it holds still); leaving range, hiding or a sanctuary cancels it. A hunter that loses the player heads away for a while. Contact bites are unchanged. New creature fields (opt-in only): `engaged`, `noticeT`, `wakeT`, `home`.

**world** (new on `WorldTuning`): `pop` (per-tier population), `covers`, `layout` (per tier: sanctuaries `{count, r, ring}`, hunter dens, rich food grounds beside them, meadows beside sanctuaries, `foodShare`, `preyShare`, `sanctuaryFood`). Radius 70 / 90 / 110, height 18 / 24 / 30. 3 / 4 / 5 sanctuaries of radius 7 to 9, the first on the start (0, 0) and the rest on a ring so each is a fair swim from another; hunters (`isPredator`) never enter them, a chase is dropped and bites stop while the player is inside at any depth, and hunters turn away at the edge. Food and prey spawn in clusters (rich grounds weigh 3x per area for food, so the best food is beside the hunters; meadows are the calm food); hunters live in dens and are tethered to them. `game.sanctuaries`, `game.grounds` (`kind`: `meadow`, `rich`, `den`), `game.worldDims()`, `game.sanctuaryAt()` and the snapshot's `world`, `sanctuaries`, `grounds`, `player.safeId` are for renderers. The old rim rule (no chase in the outer 30%) is off when a layout exists.

**growth**: `newSize = cbrt(size^3 + k x foodSize^3)` per meal (the creature's own size), `k` per tier, one meal adds at most `capFrac` (8%) of the size, gain eases off over the last `easeFrac` (10%) of `maxSize` and the size is clamped to it (pond 1.25, reef 2.05, ocean 3.05; goals 1.12, 1.85, apex 2.75). Past the cap meals still give DNA, hearts and stamina. `game.maxSize()`, `game.growthInfo()` (`toGoal`, `toMax`, `goalReached`, `atMax`) and the snapshot's `growth`. A game with the option starts a level at that level's start size.

**magnet**: food (not prey) within `bite + 1.5 x size` drifts toward the player, 0.15 u/s at the edge rising with the square of closeness to 1.6 u/s at bite range (state `drawn`). Drawn food is not steered back into its depth band while it drifts (`steerHome` skips state `drawn`), so it can leave its band by up to the reach: measured at most 0.78 u in the pond, 1.40 u in the reef and 2.20 u in the ocean (4 to 7% of the column). It is always eaten or, if not eaten, pulled back into its band once it is no longer drawn.

**lure** (replaces the old lure rules): radius 5 (6.5 with Lantern Hunter), only prey under 60% of the player's size, drift 0.8, prey within 2.5 units, or any prey when the player dashes, wakes and flees for 2 s; the glow does not light deep water (the old text said so; no rule did), it raises hunters' sight by 15%. Right after `respawnTier()` or a new level no hunter keeps the label `chase` or `notice` (it reads `patrol` until the next step). `game.traitText(id)` and `game.synergyText(id)` return text that matches the active rules.

Tests: `ts/tests/test_kit_shoalCore_survival.ts`.

## Dodge (opt-in, added 2026-12-20)

`createGame({ ..., dodge: DODGE })`, also part of `SURVIVAL`. New optional input `step({ dodge: 'left' | 'right' | 'up' | 'down' })`. No option: the input is ignored, no event, no snapshot field; the golden vectors do not change. **All numbers are starting values from the controller, not play-tested** (in `dodge.ts`, the one place to tune): `cost` 25 stamina, `cooldownS` 1.5, `durationS` 0.35 (a dash costs 30 and lasts 0.42 s).

Purpose: slip away from a slower follower that has to turn around. Left or right: a 180 degree turn to that side (right = increasing yaw). Up or down: a half loop that way (the nose climbs or dives past the vertical), ending level (pitch 0) and facing the opposite way. A turn also ends level. The flip eases in and out, carries the player along its own heading at full speed (twice that during a dash), and ignores steering input until it ends. Position is clamped as always: no flip passes the world radius, the floor or the surface.

Rules: a request with too little stamina (`stamina < cost`), during a running flip or during the cooldown does nothing and costs nothing. The cooldown counts from the start of a flip. A request in a zero-length step (`dt = 0`) or while `mode` is not `play` is ignored; a flip that is running when the mode leaves `play` (death, victory) ends that step. Death, `respawnTier()`, a new level and `restartRun()` clear the flip and the cooldown. **A dodge adds no invulnerability**: bites, hiding and sanctuaries work as before. It works in a dash, in a sanctuary and at the world edge (the edge may not turn a flip's heading inward while it runs).

Reads: `game.dodgeOn`, `game.dodgeInfo()` (`kind`, `t` 0..1, `roll`, `cd`, `cooldownS`, `cost`, `ready`) and `snapshot().player.dodge` (only with the option). `roll` is the roll a renderer adds so a loop ends upright (a half roll in the second half of a loop, a small bank for a turn); during a loop `player.pitch` runs past the vertical, up to a half circle. Event `{ type: 'dodge', kind }` once per started flip. Draws no random numbers. Tests: `ts/tests/test_kit_shoalCore_dodge.ts`.

# Shoal Core: options contract

`createGame({ seed?, tier?, chase? })` from `ts/src/engine/kit/shoalCore`. Defaults never change: every golden vector replays with no options.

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

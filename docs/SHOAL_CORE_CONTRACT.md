# Shoal Core: options contract

`createGame({ seed?, tier?, chase?, world?, growth?, magnet?, lure?, dodge?, prey? })` from `ts/src/engine/kit/shoalCore`. Defaults never change: every golden vector replays with no options.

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

`createGame({ seed, tier, ...SURVIVAL })` (`SURVIVAL = { chase, world, growth, magnet, lure, dodge, prey }`, in `survival.ts`, the one place to tune; the dodge numbers live in `dodge.ts`). No options = today's game; the golden file is untouched. **All numbers are starting values from the controller, tuned once against the headless simulation (`ts/tests/_shared/shoalSurvivalSim.ts`, report: `docs/SHOAL_SURVIVAL_REPORT.md`), not yet play-tested.**

**chase** (new fields on `ChaseTuning`; `giveUpS`, `cooldownS`, `speedRatio` may be per tier): `noticeS` (pond 1.2, reef 1.0, ocean 0.8), `sightScale` (0.6, 0.7, 0.8 of the old aggro range `8 + 3 x size`), `turnRate` 1.3, `speedRatio` 0.82 / 0.88 / 0.94, `giveUpS` 2.5 / 3 / 3.5, `cooldownS` 7 / 6 / 5, `leash` 1.5 (a chase ends beyond leash x sight and the hunter cools down), `maxChasers` 1 / 2 / 2. A hunter that sees the player turns toward it in state `notice` (it holds still); leaving range, hiding or a sanctuary cancels it. A hunter that loses the player heads away for a while. Contact bites are unchanged. New creature fields (opt-in only): `engaged`, `noticeT`, `wakeT`, `home`.

**world** (new on `WorldTuning`): `pop` (per-tier population), `covers`, `layout` (per tier: sanctuaries `{count, r, ring}`, hunter dens, rich food grounds beside them, meadows beside sanctuaries, `foodShare`, `preyShare`, `sanctuaryFood`). Radius 70 / 90 / 110, height 18 / 24 / 30. 3 / 4 / 5 sanctuaries of radius 7 to 9, the first on the start (0, 0) and the rest on a ring so each is a fair swim from another; hunters (`isPredator`) never enter them, a chase is dropped and bites stop while the player is inside at any depth, and hunters turn away at the edge. Food and prey spawn in clusters (rich grounds weigh 3x per area for food, so the best food is beside the hunters; meadows are the calm food); hunters live in dens and are tethered to them. `game.sanctuaries`, `game.grounds` (`kind`: `meadow`, `rich`, `den`), `game.worldDims()`, `game.sanctuaryAt()` and the snapshot's `world`, `sanctuaries`, `grounds`, `player.safeId` are for renderers. The old rim rule (no chase in the outer 30%) is off when a layout exists.

**growth**: `newSize = cbrt(size^3 + k x foodSize^3)` per meal (the creature's own size), `k` per tier, one meal adds at most `capFrac` (8%) of the size, gain eases off over the last `easeFrac` (10%) of `maxSize` and the size is clamped to it (pond 1.25, reef 2.05, ocean 3.05; goals 1.12, 1.85, apex 2.75). Past the cap meals still give DNA, hearts and stamina. `game.maxSize()`, `game.growthInfo()` (`toGoal`, `toMax`, `goalReached`, `atMax`) and the snapshot's `growth`. A game with the option starts a level at that level's start size.

**magnet**: food (not prey) within `bite + 1.5 x size` drifts toward the player, 0.15 u/s at the edge rising with the square of closeness to 1.6 u/s at bite range (state `drawn`). Drawn food is not steered back into its depth band while it drifts (`steerHome` skips state `drawn`), so it can leave its band by up to the reach: measured at most 0.78 u in the pond, 1.40 u in the reef and 2.20 u in the ocean (4 to 7% of the column). It is always eaten or, if not eaten, pulled back into its band once it is no longer drawn.

**lure**: reworked again on 2026-12-20 (see "Lure: still, wide, shy" below); the first rework (radius 5, prey under 60%, wake at 2.5 units) is gone.

Tests: `ts/tests/test_kit_shoalCore_survival.ts`.

## Calmer prey and more, better spread food (opt-in, added 2026-12-20, after the owner's phone playtest)
Both are part of `SURVIVAL` only; no options = today's game, the golden vectors are untouched.
**prey** (`GameOptions.prey = { speedScale }`, `SURVIVAL_PREY`): a creature the player can eat that swims (`prey` or `food` relation, not a pellet) moves at `speedScale` times its old speed while it flees (3.0 + 0.8 x size, a snail 1.6) or wanders (2.6, a slow species 1.1). The preset uses 0.72 (28% slower): flee 2.16 + 0.58 x size, wander 1.87. A prey still notices the player at the same range (6 + 2 x player size) and flees. A lured prey, pellets, hunters and neutral creatures are not changed. `speedScale: 1` plays exactly like leaving the option out.
**pellets** (`world.pop`): 108 / 126 / 138 in the pond / reef / ocean (it was 72 / 84 / 92). The renderer draws up to 200 pellets and 60 of a fish kind; the preset stays inside both.
**spread** (`LayoutTuning.spread`, optional): food outside the grounds takes the best of `spread` candidate spots, the one farthest (top view) from the food already placed, instead of one random spot; an eaten pellet comes back the same way. `foodShare` is 0.35 in the preset (it was 0.85), `spread` 24. Without `spread` (or 1 or less) the draws are exactly as before.
Measured with `ts/tools/shoal-survival-report.ts` (see `docs/SHOAL_SURVIVAL_REPORT.md`). Starting values, not play-tested on a phone.


## Lure: still, wide, shy (opt-in, added 2026-12-20, owner's note: "it should work better when you're still ... draw fish in from a wide area ... idling, or sensing danger and turning away")
Part of `SURVIVAL` (`SURVIVAL_LURE`, the one place to tune; the logic is one file, `ts/src/engine/kit/shoalCore/lure.ts`). No `lure` option = the classic lure and the golden vectors, unchanged. **Every number is a starting value, not play-tested.** The lure must never feed a player who does nothing: a fish idles outside bite range, and only a lunge reaches it.

**The glow** (`0..1`, needs the Bioluminescent Lure trait). Standing still (under `stillFrac` 0.10 of top speed) it builds in `buildS` 2.5 s; swimming (over `moveFrac` 0.25) it fades in `fadeS` 0.5 s; in between (a slow aim) it holds. A dash puts it out at once and keeps it out for `dashOutS` 1.5 s. **The reach** is `reachMin` 5 units at no glow up to `reachMax` 20 at full glow, linear in the glow. Lantern Hunter (Lure + Swift Fins): reach x1.3, builds 30% faster, one more follower.

**The fish** (prey and food that swims and the player can eat, the bigger ones included; not pellets, not hunters). Each has a boldness 0..1 from its id (`boldness(id)`, an integer hash, no random draw). A fish joins the glow when the glow is at least `minGlow` 0.2, it is inside its notice range (`noticeShy` 0.45 of the reach for the shyest, the whole reach for the boldest), fewer than `followers` 3 (+1 Lantern Hunter) already follow, and `joinGapS` 0.8 s has passed since the last one joined. Then:
- `coming`: swims in at `comeSpeed` 1.8 units/s (a fleeing minnow swims about 2.3, the player 5.5);
- `idling`: stops at bite range + a gap (`gapBold` 0.6 for the boldest, `gapShy` 3 for the shyest), circling at `orbitSpeed` 0.45 or hanging in the light; a fish at least `nudgeBold` 0.55 bold comes nearer (to 40% of its gap, never inside the danger gap + 0.15) for 1.4 s every 8 s;
- `startled`: danger within `senseR` 8 units: the player inside bite range + `dangerGap` 0.25, or swimming faster than `fastFrac` 0.35 of top speed, or dashing, or turning more than `turnLimit` 1.3 rad within about 0.5 s; or a fish was eaten (followers within `alarmR` 8 of it). It is held still (turning away) for 0.2 s if shy to 0.5 s if bold, then flees at the ordinary flee speed for `fleeS` 2.5 s;
- `wary`: for `waryS` 14 s it ignores the glow (it swims by the ordinary flee and wander rules); then it can join again.
A fish that is dropped by a shrinking glow (beyond reach x `dropMul` 1.25, and beyond its idle distance + 2) goes back to no state, not to `wary`. A hidden player calls nobody and followers lose interest; safe areas work as before (hunters do not see the player inside one).

**The cost.** Hunters' sight is multiplied by `1 + sightBoost x glow` (`sightBoost` 0.5): a still, fully glowing player is seen from 1.5x as far, a swimming one (glow 0) as before; a weak glow adds less.

**For the renderer** (all live, none allocate per step): `game.lureOn`; `game.lureInfo()` = `{ glow 0..1, reach (units), followers }` (the same object every call, undefined without the option; glow 0 and reach `reachMin` when the player has no trait); each creature has `lure?: 'coming' | 'idling' | 'startled' | 'wary'` (unset when not involved) with its timer `lureT`; `snapshot().player.lure` is `{ glow, reach, followers }` and `snapshot().creatures[i].lure` the state (both only with the option, and the creature's only while it is involved). A coming or idling fish has `state` `lured`, a startled one `flee`; a wary one swims as `flee` or `wander`. Draw suggestions: a soft light on the player with radius and brightness following `glow` (and a faint ring at `reach` while it grows), followers leaning toward the light, a startled fish with a flash or a held tail during its hesitation, a wary fish a little dimmer.

**Measured** (headless, `ts/tests/_shared/shoalLureSim.ts`, no hunters, 4 to 6 seeds): a player who never moves eats no fish in any level, with or without the lure. A bot that waits, aims and lunges eats 0 fish per minute without the lure and 3 to 6 with it; a bot that chases (and keeps out of the dens) gets 5 to 10 with or without it. See the pull request for the table. The goal "clearly faster than chasing" was **not** met in these runs: the waiting bot gathers about 0.6 to 1.1 times the chasing bot's bigger prey per minute and about 0.5 to 0.7 of its prey overall.

Tests: `ts/tests/test_kit_shoalCore_lure.ts`. The tests of the first rework in `test_kit_shoalCore_survival.ts` were replaced by it.

## Dodge (opt-in, added 2026-12-20)

`createGame({ ..., dodge: DODGE })`, also part of `SURVIVAL`. New optional input `step({ dodge: 'left' | 'right' | 'up' | 'down' })`. No option: the input is ignored, no event, no snapshot field; the golden vectors do not change. **All numbers are starting values from the controller, not play-tested** (in `dodge.ts`, the one place to tune, checked once against `ts/tools/shoal-dodge-report.ts`): `cost` 25 stamina, `cooldownS` 1.5, `durationS` 0.35 (a dash costs 30 and lasts 0.42 s). A tuning with a NaN, negative, infinite or missing `cost`, `cooldownS` or `durationS` (or any other number below) makes `createGame` throw a `RangeError` naming the field.

Purpose: slip away from a follower that has to turn around. Left or right: a 180 degree turn to that side (right = increasing yaw). Up or down: a half loop that way (the nose climbs or dives past the vertical), ending level (pitch 0) and facing the opposite way. A turn also ends level. The flip eases in and out, carries the player along its own heading at `flipSpeed` 2 times its top speed (a dash is 2.3 times, and a dash that was already running multiplies that), and ignores steering input until it ends. It then leaves with a push of `push.s` 0.3 s at `push.boost` 1.2 times the top speed along the new heading, turned `push.angle` 0.5 rad to the side of the turn (sideways for a turn, up or down for a loop), so that a hunter that kept its line passes the player instead of meeting it; the body faces straight back (the push changes the swim direction, not the facing). Steering is free again after the push. Position is clamped as always: no flip or push passes the world radius, the floor or the surface, and the edge does not turn the heading or draw a random number while it runs. The path does not depend on the host's step length: the flip and push are integrated in steps of at most `STEP` (1/60 s), reading the heading in the middle of each; a step longer than the rest of the push swims the remainder as ordinary swimming.

**The hunters** (`hunters`, the survival chase only): when a dodge starts, every hunter that is in a chase (`engaged`, state `chase`), is a threat to the player and is within `range` 4 units (centre to centre, whichever way the player faces) *commits*: for `commitS` 0.9 s it keeps its heading and its speed and swims on past, however the player moves. Then for `recoverS` 1.5 s its turn rate is at most `turnRate` 0.9 rad/s (the survival chase alone allows 1.3), so it has to come round. From the start of the commit it is *wary* for `waryS` 4 s: a dodge in that time still flips the player but does not fool it again, so dodging over and over does not make the player impossible to catch (the cooldown alone would allow a dodge every 1.5 s). Hunters that are farther away, only noticing, giving up, calm, cut off from the player by depth, or not hunters at all are not touched, and a dodge with no hunter near changes nothing around the player. Death, `respawnTier()`, a new level and `restartRun()` clear the commit, the recovery and the wariness. With a tuning that has no `hunters` (or no `push`) the dodge is only the flip. In the snapshot a hunter that is swimming past has `skid: 'past'`, one that is coming round `skid: 'turn'` (only with the dodge option). A hunter ahead of the player is fooled as well: the flip turns the player to face away from it.

Rules: a request with too little stamina (`stamina < cost`), during a running flip or push or during the cooldown does nothing and costs nothing. The cooldown counts from the start of a flip (1.5 s after it starts, not after the 0.65 s of flip and push). A dash cannot start during a flip or its push (it would double the flip's speed for 30 more stamina); one that was already running goes on. A request in a zero-length, negative or NaN step is ignored and such a step never winds a flip or the cooldown back; a request while `mode` is not `play` is ignored. When the mode leaves `play` (death, victory) a running flip and the cooldown are cleared in the same step, and `respawnTier()`, a new level and `restartRun()` clear them too. **A dodge adds no invulnerability**: a hunter that really touches the player still bites, and hiding and sanctuaries work as before. It works in a dash, in a sanctuary and at the world edge.

Reads: `game.dodgeOn`, `game.dodgeInfo()` (`kind`, `push` 0..1 through the push, `t` 0..1 through the flip, `roll`, `cd`, `cooldownS`, `cost`, `ready`) and `snapshot().player.dodge` (only with the option). `kind` is null (and `t` and `roll` 0) during the push. `roll` is the roll a renderer adds so a loop ends upright (a half roll in the second half of a loop, a small bank for a turn); during a loop `player.pitch` runs past the vertical, up to a half circle. Event `{ type: 'dodge', kind }` once per started flip. Draws no random numbers. Tests: `ts/tests/test_kit_shoalCore_dodge.ts`; the chase simulation behind the numbers: `ts/tests/_shared/shoalDodgeSim.ts` and `ts/tools/shoal-dodge-report.ts` (report: `docs/SHOAL_DODGE_REPORT.md`).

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

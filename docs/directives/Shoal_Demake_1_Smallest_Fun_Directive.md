# Shoal Demake 1: the smallest fun demake, on today's code

**Status:** Draft. Written, not queued, not dispatched. The owner queues it, after ADR-039 is accepted or changed.

**Repo:** RFDGameStudio. **Branch:** `directive/shoal-demake-1-smallest-fun`, cut from `main`. **Stop and say so in the Status row if:** `ts/src/engine/kit/shoalCore/index.ts` does not export `createGame`, `snapshot` and `SURVIVAL`; `ts/src/games/shoal/App.tsx` has no `drawFish` or `drawDepthTicks`; a game folder `ts/src/games/shoal_demake` already exists; PR #436 or `docs/children.json` already uses the id `shoal_demake` for something else; `cd ts && npx vitest run test_shoal_golden.ts test_shoal_headless.ts test_kit_shoalCore_golden.ts` fails before you change anything.

## Read first

`docs/adr/ADR-039-two-way-2d-3d-shared-framework-bridge.md` (section 3, step D1), `docs/SHOAL_CORE_CONTRACT.md`, `ts/src/engine/kit/shoalCore/{index,game,survival,types}.ts`, `ts/src/games/shoal/App.tsx` (lines 64-80, 537-640), `ts/src/games/shoal/{config.ts,utils/sound.ts,utils/pointerWorld.ts}`, `ts/src/games/registry.ts`, `ts/tests/test_shoal_config.ts`, `ts/tests/test_arcade_registry_directive.ts`.

## 1. Why this exists

Owner, 2026-12-20: the first bridge case is a 2D demake of Shoal Evolve, made from Shoal Origin's look and Evolve's rules. The rules (`shoalCore`, with the `SURVIVAL` preset) are already in this repo and need no renderer. This step proves the shape cheaply: one new game id, Origin's drawing, the real core, nothing vendored, no registry. If it is not fun, nothing later is worth building.

## 2. Scope (exact files)

**Moved, no behaviour change:** `drawFish` and `drawDepthTicks` out of `ts/src/games/shoal/App.tsx` into new `ts/src/games/shoal/render/draw.ts` (exported, same bodies), imported back. `App.tsx` gets shorter. Origin's tests stay green unedited.

**New:** `ts/src/games/shoal_demake/{config.ts,App.tsx,view2d.ts,styles.css}` and `ts/tests/test_shoal_demake_view.ts`, `ts/tests/test_shoal_demake_run.ts`, `ts/tests/test_shoal_origin_unchanged.ts`.

## 3. The work

1. **Record Origin first (commit 1, nothing moved).** `test_shoal_origin_unchanged.ts`: a seeded Origin run for N ticks, hash its draw-call list through a fake canvas context; write the hash in the test. It must pass on commit 1.
2. **Move the two helpers (commit 2).** The Origin hash must be identical.
3. **`view2d.ts`.** A pure function `toDrawList(snapshot, dims)` from `shoalCore`'s `snapshot()` to a list of fish and hunter shapes: x across, y as depth (floor at the bottom), z as scale 0.7 to 1.0 and shade. Origin's `drawFish` draws the shapes. No DOM, no clock.
4. **`App.tsx`.** `createGame({ seed, tier: 0, ...SURVIVAL })`, fixed 1/60 s steps from one animation frame loop. Input: hold the pointer or finger to swim toward it (`input.dir` in world space from `pointerWorld`), release to hover (`throttle` omitted gives the core's own hover); a quick flick sets `dash`. Keyboard arrows as the same input. Draw the Origin reef background, depth ticks, the player, prey and hunters. Show growth and stamina as two plain DOM bars. Eat, bite and growth events (`game.events`) play Origin's `sound` calls that already exist; add none.
5. **End and restart.** On `game.mode` not `play`, show Origin's end-screen style and a "New Reef" button (same text and `id` pattern as Origin: `shoal-demake-new-reef`).
6. **`config.ts`.** `gameId: 'shoal_demake'`, label "Shoal Evolve Demake (working title)", `status: 'development'`, `arcadeSection: 'development'`. One title string only, so the owner can rename.
7. **Tests.** `test_shoal_demake_view.ts`: fixed snapshot to fixed draw list. `test_shoal_demake_run.ts`: a seeded scripted run with no input reaches `mode` game over (hunters find the idle fish) and a seeded run that steers to prey reaches growth; both under 2 s; no NaN.
8. **Look at it.** Run the dev build, take screenshots at 390x844 and 1280x720 (deviceScaleFactor 1) of play, growth and game over, and read them. Report if a hunter chase is unreadable side-on. This is the check for open question 1 in the ADR; do not change the view in this step.

## 4. What NOT to do

- No change to `shoalCore`, `shoalSimulation.ts`, Origin's behaviour, its `config.ts`, `status`, sound module or Y8/itch wiring.
- No vendoring, no registry, no `tools/bridge`: that is Bridge Registry 1.
- No new dependency, sprite, sound file or font. No control schemes beyond the one above (auto swim, speed dial and dodge arrive in Demake 3).
- No save or persistence.
- Do not touch ElderIchor.

## 5. Verification

`cd ts && npx vitest run test_shoal_origin_unchanged.ts test_shoal_golden.ts test_shoal_headless.ts test_shoal_config.ts test_shoal_chrome_polish.ts test_kit_shoalCore_golden.ts test_shoal_demake_view.ts test_shoal_demake_run.ts test_arcade_registry_directive.ts`, then `cd ts && npx tsc --noEmit` and `cd ts && npm run build:shoal`. Paste the real tails. Origin's golden and hash tests must pass with no edit.

## 6. Rules for this run

- NON-INTERACTIVE. A call that needs confirmation ends the run; write why in the Status row.
- One simple command per tool call; the verification lines above are the only exceptions.
- Work only on the directive branch. Never commit to main, never push, never deploy.
- Keep files under 600 lines; `App.tsx` of Origin must not grow.
- Mark each created file with a `<!-- new: ... -->` marker in the report and a `// new:` header in code.
- Free models only if any model config is touched (none expected).
- Move the Status row to `Review`, never Done.

## 7. Completion criteria

(a) `shoal_demake` appears in the registry as `development` and opens from the arcade dev build; (b) a person can swim, eat, grow, be bitten and restart; (c) Origin's drawing is shared through `render/draw.ts` and its hash test is unchanged; (d) section 5 passes; (e) committed on the branch, not pushed.

## 8. Report

Findings first, then the real output tails, then screenshots and a one-line verdict on side-on readability, then one recommended action per open item. State that nothing was pushed or deployed.

## Forbidden Actions

Pushing, deploying, touching main, the site repo, ElderIchor, `examples/`, any `dist*` directory, other demos' files.

## Required from User

Queue the directive. After Review: merging and deploying are separate steps.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | - |
| Branch | directive/shoal-demake-1-smallest-fun |
| Base branch | main |

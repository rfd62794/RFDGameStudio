# Engine kit: Shoal Core sources and move record

Rows for `ts/src/engine/kit/shoalCore/` (step C1, the crossing). `docs/ENGINE_KIT_PROVENANCE.md` exists only on branch
`docs/kit-provenance`, not on `main`, so these rows live in this file; fold them into that file when it lands.
This is a record of the evidence available. It is not a legal opinion.

Authority: the repository owner's in-session order of 2026-12-18 ("these should be built as Shared Components between
RFD Game Studio, and ElderIchor, for the Frameworks and Engines and future/past demos to reuse") names
`ts/src/engine/kit/shoalCore/` and `packages/kit3d/shoal/`; ElderIchor spec `docs/superpowers/specs/2026-12-18-shoal-core-rebuild.md`
(sections 5 and 8, "Step C1") and ADR-025. This change creates only the first folder.

## Moved files

| Path here | Earlier home | First written | Copied | Licence | Copyright holder | Version | Named consumer | Changes on the way in |
|---|---|---|---|---|---|---|---|---|
| `shoalCore/types.ts` | new (types for the shapes the classic scripts passed around) | 2026-12-18 | 2026-12-18 | MIT (root `LICENSE`) | Robert Floyd Dugger (RFD IT Services) | this PR | ElderIchor `games/shoal-evolve` | types only, no runtime code |
| `shoalCore/data.ts` | ElderIchor `agents/lib/shoal-evolve-data.js` (classic script) | 2026-12-17 (split out 2026-12-18) | 2026-12-18 | MIT | same | `e956321e` (ElderIchor) | same | JS to TS with types; values unchanged; the classic global and `module.exports` wrapper dropped |
| `shoalCore/genome.ts` | ElderIchor `agents/lib/shoal-evolve-genome.js` | 2026-12-17 (split out 2026-12-18) | 2026-12-18 | MIT | same | `e956321e` | same | JS to TS; the load-order check for the data sibling is now an import |
| `shoalCore/ai.ts` | ElderIchor `agents/lib/shoal-evolve-ai.js` | 2026-12-17 (split out 2026-12-18) | 2026-12-18 | MIT | same | `e956321e` | same | JS to TS; `create` renamed `createAi`; logic and draw order unchanged. Splits into relations/behaviors/skirmish in a later studio step |
| `shoalCore/game.ts` | ElderIchor `agents/lib/shoal-evolve-core.js` | 2026-12-17 | 2026-12-18 | MIT | same | `e956321e` | same | JS to TS; `sizeOf` loses its always-true `TIERS.length &&` guard (same value); private `makeRng` replaced by `rng.ts` |
| `shoalCore/chase.ts` | new | 2026-12-19 | 2026-12-19 | MIT | same | `f235e3c` | same | opt-in chase tuning and timers; pure maths; default path untouched |
| `shoalCore/world.ts` | new | 2026-12-19 | 2026-12-19 | MIT | same | `cef6eb8` | same | opt-in depth bands, zones, sanctuaries and layout; default path untouched |
| `shoalCore/survival.ts` | new | 2026-12-20 | 2026-12-20 | MIT | same | `540ebb0` | same | the SURVIVAL preset (chase, world, growth, magnet, lure); from 2026-12-20 also `dodge` |
| `shoalCore/dodge.ts` | new | 2026-12-20 | 2026-12-20 | MIT | same | `3b89826` | same | the opt-in dodge numbers (`DODGE`: flip, push and hunter numbers; from 2026-12-20 also `turnAngle`, a quarter turn in the preset, and `DODGE_HALF_TURN`) and its pure helpers (tuning check, ease, roll, turn rate); draws no random numbers |
| `shoalCore/lure.ts` | new | 2026-12-20 | 2026-12-20 | MIT | same | this branch (`feat/shoal-core-lure-still`) | same | the opt-in Bioluminescent Lure: glow that builds when still, followers, idling, startle, wariness (numbers: `SURVIVAL_LURE` in `survival.ts`); draws no random numbers |
| `shoalCore/rng.ts` | the private `hash` and `makeRng` of the same core | 2026-12-17 | 2026-12-18 | MIT | same | this PR | same | `makeRng` now wraps shared `mulberry32`; the golden replay proves the same sequences. `hash` (FNV-1a) stays here: it is not `hashStringToSeed` |
| `shoalCore/index.ts` | new | 2026-12-18 | 2026-12-18 | MIT | same | this PR | same | barrel and bundle entry; adds `SHOAL_CORE_API = 1` |
| `vite.shoal-core.config.ts` | modelled on `vite.shoal-sim.config.ts` | 2026-12-18 | 2026-12-18 | MIT | same | this PR | same | library-mode ES bundle `dist-shoal-core/shoal-core.js` |
| `tests/test_kit_shoalCore_core.ts` | ElderIchor `games/shoal-evolve/test/core.test.mjs` | 2026-12-17 | 2026-12-18 | MIT | same | `e956321e` | same | the 20 tests converted to Vitest, same names and fixtures; the zero-coupling test reads this folder's TypeScript and checks imports |
| `tests/test_kit_shoalCore_golden.ts`, `tests/_shared/shoalCoreGolden.ts`, `tests/golden/shoal_core_golden.json` | ElderIchor `games/shoal-evolve/test/golden/` | 2026-12-18 | 2026-12-18 | MIT | same | recorded from the classic JS core at `e956321e` | same | new in this crossing; the fixture is byte-identical to the ElderIchor copy |
| `tests/test_kit_shoalCore_bundle.ts` | modelled on `tests/test_shoal_bundle_pure.ts` | 2026-12-18 | 2026-12-18 | MIT | same | this PR | same | purity, export superset, golden subset on the built bundle, size budget |

Third-party input: none found (an absence of a finding, not proof). Randomness is the studio's own `shared/seededRandom`.
No AI-generated assets: shapes, maths and colours are code and numbers only. Names of other projects in the files: none
(the private-terms guard `ts/tests/test_kit_private_terms.ts` passes over the folder).

## Move log

| Stage | Date | Evidence |
|---|---|---|
| Classic scripts written in ElderIchor | 2026-12-17 | ElderIchor `517d4733`, `748b34c5` |
| Classic core split into four modules (PR 0) | 2026-12-18 | ElderIchor PR #407, merge `e956321e` |
| Golden vectors recorded from the classic core | 2026-12-18 | ElderIchor branch `feat/shoal-core-ts-crossing` |
| Ported to the kit, golden replay and the 20 ported tests green | 2026-12-18 | this branch |
| ElderIchor switched to the pinned bundle, its four copies deleted (step E1) | 2026-12-18 | ElderIchor branch `feat/shoal-core-ts-crossing` (not merged) |
| **Move away completed** | pending | both PRs merged |

## Crossing checklist (ADR-025), raw evidence in the PR description

| Item | Status |
|---|---|
| 1. Boundary clean | case-insensitive grep for the plain private-project names and the browser globals over the folder: 0 code hits (5 comment hits for "three" in "no three.js" / "three palette colours") |
| 2. Provenance recorded | this file |
| 3. Nothing borrowed | `test_kit_private_terms.ts` passes over the folder |
| 4. Tests travel and pass | 20 ported tests plus the golden replay, in `test_kit_shoalCore_*.ts` |
| 5. Named consumer | ElderIchor `games/shoal-evolve`, on the vendored bundle |
| 6. Fresh history | contents arrive as new commits; no ElderIchor history copied |
| 7. Old copy replaced | the ElderIchor branch deletes `agents/lib/shoal-evolve-*.js` (pending its merge) |

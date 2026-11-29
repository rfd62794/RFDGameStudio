# RFDGameStudio — Status

*Last updated: November 28, 2026*

> **This file is a short summary.** For full history see
> [CHANGELOG.md](../CHANGELOG.md). For future plans see
> [ROADMAP.md](../ROADMAP.md). For architectural decisions see
> [docs/adr/](./adr/). For the generated studio-wide rollup see
> [docs/state/StatusBoard.md](./state/StatusBoard.md).

## Test floor

**Not re-run for this update.** Last recorded:

- TypeScript: 1649/1654 passing, 137 test files. 5 failures in `tests/test_dual_target_deploy.ts` from a `dist-shoal` build race when `tests/test_shoal_y8_integration.ts` rebuilds the standalone directory mid-suite; the same tests pass in isolation. Recorded September 3, 2026.
- Python: 588 passed, 1 failed, 31 deselected. Recorded August 30, 2026.

Both numbers are stale under ADR-016. A fix for a random pygame crash in the Python suite (`fix/verify-python-crash`, switching to `pygame-ce` only) was on its own branch on November 28, 2026. The next directive's stop rule records the real floor.

## Devices (ADR-025)

| Device | Status | Note |
|---|---|---|
| Web | Live | Arcade at games.rfditservices.com, 29 games listed (November 28, 2026) |
| Desktop | Expected | Browser works; installed-app proof not recorded |
| Android | Expected | Reference-device proof not recorded |
| Miyoo | Supported (Chimera Wilds) | Miyoo Mini Plus, MY354, stock firmware 202306282128. Proof: [state/miyoo-host/phase1.md](./state/miyoo-host/phase1.md) (ADR-028, November 28, 2026) |
| Meta Quest 3S | Planned | Headset ordered, not in hand; no XR adapter |

## Hosts

| Host | State |
|---|---|
| Web 2D (React arcade) | Live |
| Web 3D (three.js kit) | In the private ElderIchor repository. Crossing A1 into `packages/kit3d/` drafted, not started |
| XR adapter | Seams directive drafted, waiting for the headset |
| Native | Miyoo host (`hosts/miyoo/`) runs Chimera Wilds, proven November 28, 2026; in review, not on `main`. ADR-026 not written |
| Server (town) | Private repository; invite-only test at play.rfditservices.com |

## Engine kit

| Folder | State (November 28, 2026) |
|---|---|
| `ts/src/engine/kit/` | Step 1 in review: `plots.ts`, a vitest test (8 tests), a private-terms guard. Branch `directive/rfdgamestudio-engine-kit-plots-directive` |
| `packages/kit3d/` | Does not exist yet |
| `docs/ENGINE_KIT_PROVENANCE.md` | Written on branch `docs/kit-provenance`, not merged |

## Catalog

- 38 registered entries (`ts/src/games/game-metadata.json`); 12 Lua games in `games/`; 11 entries in the itch.io registry. Counted November 28, 2026.
- Per-project status is in `docs/state/StatusBoard.md`, generated from `ts/src/status/board.data.ts`. That board is dated August 16, 2026 and was not refreshed here.

## Retired (source preserved)

- **CorpWorld**: removed from registry, source in `examples/corpworld/`
- **KingMaker Squads**: removed from registry, source in `examples/kingmaker-squads/`
- **BrewField**: delisted from arcade, source preserved, enemies ported to Dissonance
- **SlimeBreeder**: removed from registry, source in `ts/src/games/slimebreeder/`
- **SlimeGarden**: removed from registry, source in `ts/src/games/slimegarden/`

*(Carried from the October 11, 2026 version; not re-verified.)*

## In flight

| What | State | Notes |
|---|---|---|
| ADR-025, shared core and many hosts | Accepted November 28, 2026 | Lands with this update |
| Engine kit step 1 | Review | See "Engine kit" above |
| Python test fix | Branch | `fix/verify-python-crash` |
| ADR-024, play loop is the measure | Draft outside the repo | Land or withdraw |
| Play-loop P0 and P1 | Review since about November 17 | Not closed. P2 to P4 not in the repo |
| Per-demo direction and roadmap (M9) | Review | Branch `directive/rfdgamestudio-per-demo-direction-roadmap` |
| Federated Arcade Source Contract | Queued | Relevant to the catalog's target and proof fields |

## Infrastructure

- **Arcade:** Vite, React, TypeScript, Tailwind v4, Vitest.
- **Lua in the browser:** `fengari` 0.1.5, which implements Lua 5.3.
- **Publishing:** Butler-based through `RFD_IT_Publishing`.
- **Local gate:** `scripts/check.ps1`, run by the pre-push hook (no GitHub Actions).
- **ADRs:** ADR-001 through ADR-023, plus ADR-025 and ADR-028. ADR-014 governs shared code; ADR-025 governs layers, hosts, devices, the kit split and crossings; ADR-028 amends its proof rule.
- **SDD:** v0.4 is current and predates ADR-025.

## Open decisions awaiting Robert

1. **ADR-024:** land it or withdraw it.
2. **Android reference phone:** confirm it. (The Miyoo reference device is recorded in ADR-028.)
3. **Direction block:** `purpose`, `done_when` and `hours_per_week` in `docs/DIRECTION.md` predate the five-device plan.
4. **Paper Doll technique winner**, **Bézier curve POC**, **itch.io visibility** (carried over, still open as far as recorded).

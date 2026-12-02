# Direction: RFDGameStudio

> Note on location: this file sits next to the swarm-facing
> `docs/ROADMAP.md`. The studio's prose roadmap of record is
> [`/ROADMAP.md`](../ROADMAP.md) at the repo root, per ADR-017's
> four-document architecture.

## Purpose

The games are the product; the studio is the factory (SDD v0.4 §8).

The factory is one shared core with many hosts. It may employ multiple engines, frameworks and languages, each chosen to fit its job, and shares what it can through six layers: concept, data, rules, contract, proof, screen ([ADR-025](adr/ADR-025-shared-core-many-hosts.md)). It is still not a single game engine.

The earlier wording, "one format, three runtimes," is retired. Two runtimes exist (Python and TypeScript). Two logic languages are in use by design: TypeScript as the default, Lua where a game declares a native target. A Rust host also exists under `hosts/miyoo/` (`mlua`, Lua 5.4): it runs one Lua game on a handheld, and it is a host, not a third runtime.

## Current state

*Each line carries the date it was last checked. Lines dated before November 28, 2026 were carried over and not re-verified in this rewrite.*

- **Code surfaces.** The Python/Lua four-file contract (`studio/`, `studio_mcp/`, `engine/`, `games/<game_id>/`) and the TS-native runtime and arcade (`ts/`), which is the default for new games (ADR-010, ADR-013). Checked November 28, 2026.
- **Lua games.** 12 in `games/`. Seven of them are also wired to run through Lua in the arcade (`chimera_wilds`, `choke_point`, `dissonance`, `mutant_battle_ball`, `scrapcrawl`, `shoal`, `slime_coin`, by source search). Checked November 28, 2026.
- **Catalog.** 38 registered entries in `ts/src/games/game-metadata.json`; the public arcade listed 29. Checked November 28, 2026.
- **Publishing registry.** 11 entries in `publishing/games.yaml`. Checked November 28, 2026.
- **Engine kit.** Step 1 (`ts/src/engine/kit/plots.ts`, its vitest test and a private-terms guard) reached Review on November 28, 2026, with `docs/ENGINE_KIT_PROVENANCE.md` on its own branch. Not yet on `main`.
- **ADRs.** ADR-001 through ADR-023 on `main`; ADR-025 lands with this rewrite. ADR-024 exists only as a draft outside the repository. Checked November 28, 2026.
- **Activity.** Play-loop directives P0 and P1 reached Review around November 17, 2026 and have not been closed. Checked November 28, 2026.
- **RFDStudioMCP.** Certified 28/0/0, port 8025, NSSM-registered (`docs/state/StatusBoard.md` §5; not re-verified).
- **Shared engine modules** are the default in both runtimes: `engine/systems/` (Lua), `ts/src/engine/shared/` and `ts/src/engine/artGen/` (TS), per ADR-014 (August 15, 2026; not re-verified).
- **Test floor.** TypeScript: 1649/1654 passing across 137 files, the 5 failures a known `dist-shoal` build race (`docs/status.md`, September 3, 2026). Python: 588 passed, 1 failed, 31 deselected (August 30, 2026). Neither suite was run for this rewrite. A fix for a random pygame crash in the Python suite was on branch `fix/verify-python-crash` on November 28, 2026.
- **Lua in the browser.** `fengari` 0.1.5, which implements Lua 5.3 (its own README). Checked November 28, 2026.
- **Hosts.** Web 2D is live. The first native host, `hosts/miyoo/` (Rust with embedded Lua), runs Chimera Wilds on the Miyoo Mini Plus, which is supported for that game (ADR-028; proof in `docs/state/miyoo-host/phase1.md`); it is on `main`. No `packages/kit3d/`, no XR adapter. Checked November 28, 2026.

## Shared core (ADR-025)

- **Five supported devices:** web, desktop, Android, Miyoo, Meta Quest 3S. Four are reached by the web hosts; the Miyoo needs a native host.
- **Three host families:** web (2D, 3D, XR), native, server.
- **Boundary rule:** rules never import a host; a host never contains game rules.
- **The engine kit is split by kind.** Renderer-free TypeScript logic in `ts/src/engine/kit/`; the three.js kit and the classic-JS files its static games load in `packages/kit3d/`. One home per file, one provenance record, one private-terms guard over both.
- **Targets are declared per game** in its catalog entry. Not every game runs everywhere.
- **Proof policy:** one reference device per class; device proof owed per host, not per game; three states per game and target.
- **Crossing rules** govern every component entering from the private ElderIchor repository.
- **Lapse guard:** native work needs a device in hand, and the first native host must run one existing Lua game on the Miyoo before a second native target starts. The second condition is satisfied (ADR-028, November 28, 2026).

## Website federation contract (approved 2026-10-11)

RFDGameStudio remains the source of game identity, play paths, publication metadata and explicit
relationships exported to the Arcade. The website repo owns presentation and the Office-Blog-
Arcade federation; the Studio must not copy Hugo or WordPress concerns into the game runtime.

For the unified system, the Arcade stays the playful property while sharing identity,
accessibility and navigation behavior with the Office and Blog. Game-to-story relationships must
be explicit manifest/source data propagated through the existing export pipeline—never inferred
from titles and never hand-edited into the site's generated `data/arcade.json`. Ambient website
chrome, gallery presentation and cross-site navigation stay in `RFD_IT_Services_Site`; per-game
return/exit behavior and source metadata stay here.

The coordination contract is recorded in
`docs/notes/2026-10-11-federated-identity-handoff.md`, roadmap M10 and
`docs/directives/Federated_Arcade_Source_Contract_Directive.md`.

**Addition under ADR-025 (November 28, 2026):** device targets and proof states are source metadata. They travel through this same export. The website shows a device badge only for a verified target. A fourth property, the live town at `play.rfditservices.com`, joins the federation's shared navigation; its server stays in the private repository.

## Next steps

**From ADR-025, in order:**

1. Land the open review work first: the Python test fix (`fix/verify-python-crash`), engine kit step 1, and `docs/ENGINE_KIT_PROVENANCE.md`.
2. Crossing A1: the four classic-JS kit files Lantern Run loads (`logic/rng.js`, `gridpath.js`, `engine-loop.js`, `engine-stage.js`) and Lantern Run itself into `packages/kit3d/`, recorded in the provenance file, with the private-terms guard extended to that folder.
3. Catalog export gains target and proof fields. Read the queued Federated Arcade Source Contract directive first.
4. ADR-026 decides the native family (Rust core, embedded Lua, Bevy and Miyoo front ends).
5. First native host: one existing Lua game on the Miyoo. Proven November 28, 2026 with an automated capture (ADR-028).

**Carried over from the September 22, 2026 version (not re-verified):**

- **Arcade-exit defect.** `gladiator_arena`, `house_of_kings_collab` and `voiddrift_redux` are published without a `GameShell`/arcade exit.
- **Global arcade build.** `cd ts && npm run build` failed on TypeScript errors in `horse_racing`, `mutant_battle_ball`, `slither_rogue`.
- **Status Unconfirmed rows.** VoidDrift, SlimeGarden, Trinity Siege, 7 Days to Fry, TurboShells each need a direct status check.
- **Mutant Battle Ball balance.** Parts-summing against flat stats.
- **Robert-only decisions.** Paper Doll technique winner, Bézier POC verdict, itch.io Draft to Public toggles.

## Definition of done

- Game logic stays pure, with no I/O and no rendering, in `logic.lua` and in TS-native logic alike.
- Verified by the repo's own runners: `.\scripts\check.ps1`, or `cd ts && npx vitest run` and `uv run pytest` separately.
- Dated claims carry a verification method (ADR-016).
- A host is done when one existing game runs on it with no change to that game's files, and its device proof is recorded.
- A crossing is done when the checklist passes, the file is recorded in `docs/ENGINE_KIT_PROVENANCE.md`, and the private copy is replaced.
- Retiring a game means removing it from the registry while preserving source read-only, plus a retirement directive. Never a silent delete.

## Do not

- Do not translate existing TS/React games to Lua (ADR-010, ADR-013). A game takes Lua only when it declares a native target at creation.
- Do not put game rules in a host, or host code in a game's rules.
- Do not put one kit file in both `ts/src/engine/kit/` and `packages/kit3d/`.
- Do not claim a device on any page before its proof is recorded. Use "expected" or "emulated" for the rest, under those words.
- Do not bring a component in from ElderIchor outside the crossing checklist.
- Do not start a second native target before the first has run one Lua game on the Miyoo.
- Do not unify game palettes or visual identity in shared-UI passes, and do not touch log/event-history panels (`docs/directives/Shared_UI_Wave1_Directive.md` §4).
- Do not put game logic in a game's TS layer where the game is YAML-data plus Lua-logic.
- Never delete or rewrite ADRs; never delete a retired game's source (ADR-017).

## Sources of truth

- `docs/adr/`: ADR-014 governs shared code; ADR-025 governs layers, hosts, devices, the kit split and crossings.
- `docs/sdd/RFDGameStudio_SDD_v0_4.md`: current SDD. It predates ADR-025 and needs a v0.5 once ADR-026 is settled.
- `/ROADMAP.md`: prose roadmap of record.
- `/CHANGELOG.md` and per-project changelogs: what changed.
- `docs/status.md`: short current status.
- `docs/ENGINE_KIT_PROVENANCE.md`: where every kit file came from.
- `ts/src/games/registry.ts` and `ts/src/games/game-metadata.json`: the live catalog.
- `AGENTS.md`: build and test commands, conventions.

## Direction block

The block below is Robert's own answers from September 23, 2026 and is left exactly as he gave them. Two of them now sit in tension with ADR-025 and are his to re-answer: `purpose` and `done_when` describe a web arcade factory and do not mention devices, and `hours_per_week: 1-3` is small against a five-device plan.

```yaml direction
version: 1
answered: 2026-09-23 robert-claude
purpose: The factory that turns game ideas and AI Studio drops into finished, playable games published to the arcade and itch.
done_when:
- An AI Studio drop becomes a playable, tested arcade game with one command
- Every published game shares the UI, including a way back to the arcade
- The suite passes with no skips and the untested-module backlog is cleared
- Arcade and itch publishing runs without manual steps
do_not:
- Never publish a game that doesn't load, or break one that is already live
- No paid art or asset generation without approval
audience: players
hours_per_week: 1-3
stakes: medium
```

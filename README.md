# RFD Game Studio

**One shared core. Many hosts. Every claim proven.**

The games are the product. The studio is the factory: a place where a game concept becomes a tested, published, playable build, with AI agents doing the building and raw proof deciding what counts as done.

The studio is not one engine. It uses several engines, frameworks and languages, each picked for its job, and shares what it can between them through layers.

*Status lines in this file carry dates. Anything older than its date may have changed; [`docs/status.md`](docs/status.md) is the current summary.*

---

## The layers

Every game shares down to the deepest layer it can, and stops there.

| # | Layer | What it holds | Shared by |
|---|---|---|---|
| 1 | Concept | Design doc, rules in plain words, intended feel | Every version of a game |
| 2 | Data | Items, numbers, levels and text as files with schemas | Any engine that can read a file |
| 3 | Rules | Lua logic on the four-file contract | Every host that embeds Lua |
| 4 | Contract | `load_game`, `call`, `get_schema`, seeded randomness, saves, input intents, catalog entry | Every host |
| 5 | Proof | Validators, bot balance tests, recorded sessions, verification status | Every host |
| 6 | Screen | The host and its rendering | Never shared |

One rule holds it together: **rules never import a host, and a host never contains game rules.**

See [ADR-025](docs/adr/ADR-025-shared-core-many-hosts.md) for the full decision.

---

## Hosts and devices

A host is a thin adapter for one platform. A device counts as supported only when a host exists, one game runs on it, and the proof is recorded.

*As of November 28, 2026:*

| Device | Reached by | Status |
|---|---|---|
| Web | Web hosts (React 2D today; three.js 3D arriving as the engine kit crosses in) | Live at [games.rfditservices.com](https://games.rfditservices.com/) |
| Desktop | Web hosts in a desktop browser | Expected. Installed-app proof not yet recorded |
| Android | Web hosts in the phone's browser | Expected. Reference-device proof not yet recorded |
| Miyoo | Native host | Planned. No host exists |
| Meta Quest 3S | Web hosts as a flat panel; VR adapter on the 3D host | Planned. Headset not yet in hand |

Not supported: iPhone, iPad and Safari.

"Expected" means the device matches a profile the studio already serves but has not been proven on the reference device. "Planned" means the host is not built.

---

## Two kinds of game

**Lua games** follow the four-file contract. The same files run in any host that embeds Lua.

```
games/{game_id}/
  data.yaml      entities, constants, schemas, lookup tables
  systems.yaml   which shared engine systems the game uses
  ui.yaml        layout intent, not pixels
  logic.lua      pure logic: no I/O, no rendering
```

There are 12 Lua games in `games/` (counted November 28, 2026).

**TS-native games** keep their logic in TypeScript under `ts/src/games/`. This is the default for a new game (ADR-010, ADR-013). They run on the web hosts.

A new game takes Lua only when it declares a native target, such as the Miyoo, at creation. Existing TypeScript games are not translated to Lua.

---

## What is in this repository

| Path | Holds |
|---|---|
| `games/` | Lua games on the four-file contract |
| `engine/` | Shared Lua engine modules (`primitives/`, `systems/`, `ui/`) |
| `studio/` | Python runtime: loader, validator, executor, `load_game` / `call` / `get_schema` |
| `studio_mcp/` | The studio's MCP server and pipeline tools |
| `renderers/pygame/` | A small Python renderer for `ui.yaml` |
| `ts/` | The arcade and TS-native games (Vite, React, TypeScript, Tailwind, Vitest) |
| `ts/src/engine/` | Shared TypeScript engine modules (`shared/`, `artGen/`, and others) |
| `ts/src/engine/kit/` | The engine kit's renderer-free TypeScript logic, crossing in from ElderIchor. First file `plots.ts` in review (November 28, 2026) |
| `packages/` | Shared packages. Holds `itch_publisher` today |
| `packages/kit3d/` | The three.js engine kit and the static games that use it. Planned; does not exist yet |
| `hosts/` | Per-platform hosts. Planned; does not exist yet |
| `publishing/games.yaml` | The itch.io publishing registry (11 entries, November 28, 2026) |
| `examples/`, `intake/` | Source prototypes and incoming drops |
| `docs/` | ADRs, directives, design docs, status |

The catalog had 38 registered entries on November 28, 2026; the arcade listed 29 of them publicly that day.

Every file that crosses into either kit folder is recorded in [`docs/ENGINE_KIT_PROVENANCE.md`](docs/ENGINE_KIT_PROVENANCE.md).

---

## Quick start

**Python and Lua** (Python 3.12, managed with `uv`):

```bash
uv sync
uv run pytest
```

**TypeScript arcade:**

```bash
cd ts
npm install
npm run dev        # the arcade, locally
npx vitest run     # the test suite
```

**Everything the pre-push hook runs:**

```powershell
.\scripts\check.ps1
```

**Load a Lua game from Python:**

```python
from pathlib import Path
from studio.runtime import load_game, call, get_schema

session = load_game("horse_racing", seed=42, games_dir=Path("tests/fixtures"))
result = call(session, "clamp", 5, 0, 10)    # -> 5
schema = get_schema(session, "horse")
```

**Test floor.** This README does not state one, because a number here goes stale. The last recorded floors are in `docs/status.md`, each with its date. Run the commands above for the current one.

---

## The runtime contract

Every host that runs Lua games exposes the same three functions:

| Function | Does |
|---|---|
| `load_game(game_id, seed)` | Loads the game's files, validates them, starts the Lua VM |
| `call(session, fn_name, *args)` | Calls a Lua function and returns plain data |
| `get_schema(session, entity)` | Returns an entity's field definitions from `data.yaml` |

*Runtimes that exist today:* Python (`studio/`, through `lupa`) and TypeScript (`ts/src/engine/`, through `fengari`, which implements Lua 5.3). A Rust runtime was planned in the original roadmap and has not been built; it is the subject of the planned ADR-026. Portable Lua is written to the subset that Lua 5.3 and 5.4 share.

---

## How work gets done

Director, pipeline, agent.

1. A decision that locks architecture is written as an ADR.
2. Work is written as a directive: scope, read-only files, test anchors, completion criteria.
3. A coding agent executes the directive on a branch.
4. Proof is raw: terminal output, screenshots, device photos. An agent's summary is not proof.
5. Robert playtests and decides what stays.

---

## Documentation map

The studio keeps four kinds of document, each answering one question (ADR-017).

| Question | Where |
|---|---|
| What changed? | [`CHANGELOG.md`](CHANGELOG.md), append-only |
| What is next? | [`ROADMAP.md`](ROADMAP.md) |
| Why was it decided? | [`docs/adr/`](docs/adr/), permanent |
| Where do things stand? | [`docs/status.md`](docs/status.md), and this README |

Every document in `docs/` is sorted by what the reader needs (tutorials, how-to guides, reference, explanation, following [Diátaxis](https://diataxis.fr/)) in [`docs/README.md`](docs/README.md), which also lists the documentation standards used.

Also: [`CONTRIBUTING.md`](CONTRIBUTING.md) for how changes are made, [`SECURITY.md`](SECURITY.md) for reporting a security problem, [`docs/DIRECTION.md`](docs/DIRECTION.md) for purpose and limits, [`AGENTS.md`](AGENTS.md) for agent conventions, `docs/sdd/` for the system design document (v0.4 is current and predates ADR-025).

---

## Key decisions

| ADR | Decision |
|---|---|
| ADR-001, ADR-002 | The file-based game contract; Lua as its logic layer |
| ADR-010, ADR-013 | TS-native is the default for new games; Lua is not mandatory |
| ADR-012 | Port, then convert: how a prototype becomes a studio game |
| ADR-014 | Shared engine modules are the default, earned by a second real consumer |
| ADR-016 | Dated claims carry a verification method and go stale |
| ADR-017 | The four-document architecture |
| ADR-018 | Shoal's simulation moved to native TypeScript |
| ADR-023 | Legacy and origin projects as their own catalog type |
| ADR-025 | Shared core, many hosts: six layers, five devices, the kit split, crossing rules. Supersedes one clause of ADR-013 |

---

## Related repositories

- **RFD_IT_Services_Site**: the website. It owns presentation; this repository owns game identity and metadata, exported to it.
- **RFD_IT_Publishing**: itch.io deployment. See [`docs/PUBLISHING.md`](docs/PUBLISHING.md).
- **ElderIchor** (private): the live town experiment, and the source of the engine kit entering this repository under ADR-025's crossing rules.
- **VoidDrift**: a Rust and Bevy game with its own repository, listed in the catalog.

---

## License

The repository's [`LICENSE`](LICENSE) is MIT, with the exceptions below.

**Exception: files marked Apache-2.0, and ports derived from them.** A source file whose header reads `SPDX-License-Identifier: Apache-2.0`, and any port derived from such a file, is under the Apache License 2.0, not MIT, pending confirmation of where those headers came from. See [`LICENSES/Apache-2.0.txt`](LICENSES/Apache-2.0.txt). There were 55 marked files on November 28, 2026:

| Folder | Files |
|---|---|
| `examples/brewfield/` | 11 |
| `examples/coin-pusher-arcade/` | 7 |
| `examples/horse-racing-&-breeding/` | 8 |
| `examples/ledger/` | 10 |
| `examples/mutant-battle-ball/` | 4 |
| `examples/shoal/` | 3 |
| `examples/trinity-siege/` | 7 |
| `examples/voidrift-redux-station-sim/` | 1 |
| `ts/src/games/coin_pusher_arcade/` | 3 |
| `ts/src/games/horse_racing/` | 1 |

A listed folder is not covered as a whole: the exception reaches the marked files and the ports derived from them. A port may not carry the header. This lists the marked files only:

```bash
git grep -I -l "SPDX-License-Identifier: Apache-2.0" -- examples ts/src
```

Third-party code and assets keep their own licences. That includes packages bundled into `ts/src/games/house_of_kings_collab/server/bundle.js` and assets credited beside a game, such as [`examples/kingmaker-squads/CREDITS.md`](examples/kingmaker-squads/CREDITS.md).

---

*RFD IT Services Ltd. | Rewritten November 28, 2026 to match ADR-025.*

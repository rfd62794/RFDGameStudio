# Contributing to RFD Game Studio

RFD Game Studio is a one-person studio. Robert Floyd Dugger directs the work and AI coding agents do most of the building. Outside contributions are not expected, but issues are welcome, and this page also tells agents and future collaborators how work is done here.

## Ways to help

- **Report a bug or a broken game:** open an issue. Say which game, which device and browser, and what you saw.
- **Suggest something:** open an issue and describe it. Please ask before opening a large pull request.
- **Report a security problem:** do not open a public issue. See [`SECURITY.md`](SECURITY.md).

## How a change is made

1. **Decisions that lock architecture are written as an ADR** in [`docs/adr/`](docs/adr/), in [MADR 4.0.0](https://adr.github.io/madr/) form from ADR-025 on. Accepted ADRs are never edited; a change is a new ADR.
2. **Work is written as a directive** in [`docs/directives/`](docs/directives/): context, scope, files that must not be touched, test anchors, completion criteria.
3. **Work happens on a branch**, never on `main` directly.
4. **Run the local gate before pushing:** `.\scripts\check.ps1`. The pre-push hook runs it; there is no hosted CI.
5. **Proof is raw:** paste terminal output, screenshots or device photos. A summary is not proof.
6. **Update the documents ADR-017 names** when the change calls for it: append to [`CHANGELOG.md`](CHANGELOG.md), move items in [`ROADMAP.md`](ROADMAP.md), refresh [`docs/status.md`](docs/status.md).

## Rules that apply to every change

- Game logic stays pure: no I/O and no rendering, in Lua and TypeScript alike.
- Rules never import a host, and a host never contains game rules ([ADR-025](docs/adr/ADR-025-shared-core-many-hosts.md)).
- TypeScript is the default for a new game. Do not translate an existing TypeScript game to Lua.
- Code entering from the author's private projects follows ADR-025's crossing checklist and is recorded in `docs/ENGINE_KIT_PROVENANCE.md`.
- Every dependency and asset has its name, version, licence and source recorded. Code under MIT, Apache-2.0, BSD or ISC; art under CC0, or CC-BY with credit.
- Never delete a game's source when retiring it, and never delete an ADR.

Agents should also read [`AGENTS.md`](AGENTS.md).

## Documentation

The docs follow [Diátaxis](https://diataxis.fr/). [`docs/README.md`](docs/README.md) sorts every document into tutorials, how-to guides, reference and explanation, and lists the standards used.

## Licence

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE) that covers this repository.

**Exception:** a change to a file marked `SPDX-License-Identifier: Apache-2.0`, or to a port derived from such a file, is licensed under the [Apache License 2.0](LICENSES/Apache-2.0.txt), pending confirmation of where those headers came from. See "License" in the [`README.md`](README.md).

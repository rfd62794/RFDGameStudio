# RFD Game Studio documentation

This folder is organised by what the reader needs, following the [Diátaxis](https://diataxis.fr/) framework: tutorials to learn, how-to guides to get a task done, reference to look something up, and explanation to understand why. Files have not been moved into new folders; this page sorts them where they already are.

*Built November 28, 2026. Files were sorted by title and location, not by reading each one. If a file sits in the wrong group, move its line here; do not move the file without a directive.*

The four project-wide documents required by [ADR-017](adr/ADR-017-four-doc-documentation-architecture.md) sit at the top regardless of type: [`CHANGELOG.md`](../CHANGELOG.md) (what changed), [`ROADMAP.md`](../ROADMAP.md) (what is next), [`adr/`](adr/) (why), [`status.md`](status.md) (where things stand).

---

## Tutorials (learning by doing)

None yet. The nearest is the "Quick start" in the root [`README.md`](../README.md).

**Gap:** a first tutorial would take a new reader from a clean checkout to one Lua game running in the arcade, with the tests passing.

## How-to guides (getting a task done)

| Task | Where |
|---|---|
| Build, test and run the gate | [`AGENTS.md`](../AGENTS.md) ("Build / test commands"), `scripts/check.ps1` |
| Contribute a change | [`CONTRIBUTING.md`](../CONTRIBUTING.md) |
| Publish a game to itch.io | [`PUBLISHING.md`](PUBLISHING.md) |
| Run an operational procedure | [`playbooks/`](playbooks/) (2 runbooks) |
| Carry out a specific piece of work | [`directives/`](directives/) (290 directives; each is a task specification for an agent) |
| Report a security problem | [`SECURITY.md`](../SECURITY.md) |

## Reference (looking something up)

| Subject | Where |
|---|---|
| Current status, devices, hosts, engine kit | [`status.md`](status.md) |
| Generated studio status board and per-project state | [`state/`](state/) (`state/StatusBoard.md` is generated) |
| Where every engine kit file came from | `ENGINE_KIT_PROVENANCE.md` (on branch `docs/kit-provenance` until merged) |
| Shared engine systems | [`ENGINE_SYSTEMS.md`](ENGINE_SYSTEMS.md), [`CREATURE_SYSTEM.md`](CREATURE_SYSTEM.md) |
| Graphics and styles | [`GRAPHICS.md`](GRAPHICS.md) |
| Publishing contract between this repo and the publisher | [`PUBLISHING_CONTRACT.md`](PUBLISHING_CONTRACT.md) |
| Game catalogue relationships | [`children.json`](children.json) |
| Glossary schema | [`glossary.schema.json`](glossary.schema.json) |
| Game design documents | [`gdd/`](gdd/) (35 files), [`game_design_reference.md`](game_design_reference.md) |
| Per-demo direction and roadmaps | [`demos/`](demos/) |
| Status pages published to the website | [`site-status-pages/`](site-status-pages/) |
| External tools considered | [`RFDGameStudio_ExternalToolingCatalog.md`](RFDGameStudio_ExternalToolingCatalog.md) |

## Explanation (understanding why)

| Subject | Where |
|---|---|
| Purpose, limits and direction | [`DIRECTION.md`](DIRECTION.md) |
| Architectural decisions | [`adr/`](adr/). ADR-025 onward follow [MADR 4.0.0](https://adr.github.io/madr/) |
| System design | [`sdd/`](sdd/) (v0.4 is current and predates ADR-025) |
| Project bible | [`PROJECT_BIBLE.md`](PROJECT_BIBLE.md) |
| How the engine could grow, and what is missing | [`RFDGameStudio_EngineExpansionMap.md`](RFDGameStudio_EngineExpansionMap.md), [`RFDGameStudio_GapAnalysis.md`](RFDGameStudio_GapAnalysis.md) |
| Publishing to several portals | [`RFDGameStudio_MultiPortalPublishing.md`](RFDGameStudio_MultiPortalPublishing.md) |
| Porting demos into the studio | [`RFDGameStudio_DemoPortingRoadmap.md`](RFDGameStudio_DemoPortingRoadmap.md) |
| Audits and investigations | [`analysis/`](analysis/) (9 files) |
| Design notes, plans and specifications | [`notes/`](notes/), [`plans/`](plans/), [`superpowers/`](superpowers/) |

## Records (dated, not maintained)

Kept as history; they describe their date, not today: [`devlog_2026-09-03.md`](devlog_2026-09-03.md), [`overnight_prototypes_status.md`](overnight_prototypes_status.md), [`slimegarden_recovery_manifest.md`](slimegarden_recovery_manifest.md), [`slimeworld_lifecycle_report.md`](slimeworld_lifecycle_report.md), [`PlanetOfGreed_Design.md`](PlanetOfGreed_Design.md) (the current design is in `gdd/`), [`research/public-boundaries-standards-2026-11-28.md`](research/public-boundaries-standards-2026-11-28.md) (public safety boundaries and documentation standards; superseded in part).

---

## Standards used in these docs

| What | Standard |
|---|---|
| How the docs are organised | [Diátaxis](https://diataxis.fr/) |
| Decision records (ADR-025 onward) | [MADR 4.0.0](https://adr.github.io/madr/), kept in `docs/adr/` with the studio's existing `ADR-NNN-title.md` names |
| Changelog | [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), in the studio's existing "summary entry per directive" layout |
| Community files | GitHub's recommended community health files: README, LICENSE, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY. Issue and pull request templates under `.github/` are not added yet |
| Dated claims | [ADR-016](adr/ADR-016-verification-dated-staleness-claims.md): every status claim carries a date and how it was checked |

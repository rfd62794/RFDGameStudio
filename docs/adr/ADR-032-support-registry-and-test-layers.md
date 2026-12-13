---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-032: Define languages, runtimes and platforms in data, and test in layers

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision, 2026-11-30:** "We may have to build Version-Specific Tests for Lua and the Adapters, and
split them up. I've also accepted not every engine will cover every platform, not every platform will be
compatible with every game or demo, and there will be concepts and components that won't be able to be
shared. We have to Layer and Plan for this in advance, and keep things organized where we can. I also
approve JSON/YAML where necessary, and we can work on an Adapter if necessary. Do we need to define
Engines, Platforms, and Languages now? How do other people do this? I approve all recommendations."

The registry, the capability list and the test layout below are recommendations taken under that
approval and the owner's standing rule; a later ADR can change them.

**Related:** ADR-014, ADR-016, ADR-025, ADR-029, ADR-030, ADR-031.

## Context and Problem Statement

ADR-025 already names five supported devices, three support statuses, host families, languages by role and
a proof policy, and says each game declares its targets. It is prose: nothing reads it. On 2026-11-30 none
of the 38 TypeScript game configs, and no Lua game data, declared targets. There is no one list of
runtimes, and tests are not arranged by the version or adapter they prove.

## How others do this

| Practice | Example | What we take |
|---|---|---|
| Named support tiers with stated promises | Rust: tier 1 is built and tested after each change, tier 2 builds, tier 3 has no guarantee [1] | ADR-025 statuses, each with the test that earns it |
| Features a platform offers, as tags | Godot feature tags for platform, architecture and web, with per-tag overrides [2] | Capabilities in data |
| One declaration file per runtime | libretro core info files record details such as firmware needs [3] (field list only partly confirmed) | One record per runtime |
| Same tests across a version matrix | CI matrix jobs with includes and excludes [4] | A local matrix: version by adapter |
| One contract suite per boundary | Ports and adapters [5] (secondary sources) | Each adapter passes the same cases |

## Decision Outcome

### 1. Terms

| Term | Means | Examples |
|---|---|---|
| Language | What code is written in, with a pinned version | Lua 5.4.9, TypeScript, Rust, Python (tools only) |
| Runtime | What runs or draws it | Native Rust host with `mlua`, `fengari` web runner, React arcade, 3D kit, Python studio runner |
| Platform | A kind of device with a reference device | Web, desktop, Android, Miyoo, Quest 3S |
| Host (adapter) | Binds one runtime to one platform (ADR-025) | The Miyoo host, the PC host |
| Capability | What a platform offers or a game needs | D-pad, pointer, touch, 3D, network, smallest screen |

"Engine" is used only for shared studio code (`engine/`, `ts/src/engine/`), not for runtimes.

### 2. One registry, in data

- Languages, runtimes, platforms and capabilities are listed in data under ADR-029 (YAML or JSON, with a
  `schema:` line and a closed word list).
- Each runtime states its language version (the pin or a declared alternate, ADR-031).
- Each game declares what it **needs** and which platforms it **targets**. A missing capability means
  "not possible", which is a normal answer and needs no apology.
- Each game and platform pair is **declared, verified by tests, or verified on device** (ADR-025), with a
  date and evidence. Not every pair has to exist.

### 3. Tests in layers

| Layer | Proves | Runs on |
|---|---|---|
| Core | Rules and data, independent of runtime | The pin and every declared alternate |
| Version | Behaviour particular to one Lua version | That version only |
| Adapter | The same cases on both sides of an adapter | Both |
| Host | One platform's host | That build |
| Device | The real thing | The reference device, recorded |

Narrow testing chooses layers from what changed. Existing tests move when their area is next worked on.

### 4. Sharing is a choice

A component states which runtimes can use it. A concept that cannot be shared is recorded as such, with the
reason, so that nobody keeps trying.

## Order of work

1. Registry with today's facts and a validator test.
2. Chimera Scrapyard declares needs and targets.
3. Version and adapter test layers for the Lua pin and the web adapter.
4. Other games as each is next worked on.

## Consequences

- Good, because "does it run there" has one answer a tool can read.
- Good, because a missing feature is visible before anyone builds toward it.
- Bad, because the registry must be kept true, which is why a validator and dated evidence are required.

## Confirmation

The validator refuses an unknown word, a runtime without a version and a "verified" entry without evidence.

## Sources (accessed 2026-11-30)

1. <https://doc.rust-lang.org/rustc/platform-support.html>
2. <https://docs.godotengine.org/en/stable/tutorials/export/feature_tags.html>
3. <https://github.com/libretro/docs>
4. <https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations>
5. <https://www.wikipedia.com/wiki/Ports_and_adapters_architecture>

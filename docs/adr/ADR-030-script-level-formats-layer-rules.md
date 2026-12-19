---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-030: A script level above the rules, more formats, and layer rules

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Amends:** ADR-029. Its text stays as it is (ADR-017); this ADR carries the changes.

**Owner decisions, 2026-11-30:** "My goal by the end is something close to Game Maker Language (GML)
where possible." and, on the way of working, "I approve all recommendations, and that's simply my only
mental reference, but I welcome research into industry standard, common use cases, and similar use cases."

**Recommendations taken under the owner's standing rule (reversible):** formats, layer rules, settings
and the consumer order in items 3 to 6, from a review of ElderIchor against ADR-029.

**Related:** ADR-017, ADR-025, ADR-029; `docs/research/studio-language-standards-2026-11-30.md`.

## Context and Problem Statement

ADR-029 decides a small rule language and says rules are not made more powerful. It does not say what
sits above the rules, and a first review found rules an existing consumer already relies on.

## Decision Outcome

### 1. Three levels

| Level | What an author writes | State |
|---|---|---|
| 0 Rules | Objects and `when` / `then` rules in data | Decided in ADR-029 |
| 1 Scripts | Objects with events such as create, step and interact; variables, conditions, loops, functions; acting on other objects | The goal; needs its own ADR before it is built |
| 2 Engine scripting | A sandboxed embedded runtime for trusted engine tweaks | Optional; decided on measurements |

- Level 0 stays free of loops. ADR-029 item 4 holds there: a missing ability is a new hard word in code.
- A script's library is **exactly the level 0 hard words**. Level 1 combines them and adds no abilities.
- Scripts are deterministic, have no file, network or clock access, use seeded randomness, and run under
  step and memory budgets, so a runaway script is stopped and logged.
- No code or names are copied from GameMaker or any game.

### 2. Order of work for level 1

GameMaker's way of working (objects and events) comes first, tried on Lua. The syntax is chosen after
speed tests on the handheld. An own interpreter or an existing runtime is decided by measuring speed,
size and sandbox safety on the slowest supported device.

### 3. Data formats

Data and asset files may be **YAML or JSON**, with the same `schema:` declaration and the same rules.
Hard words must not be `on`, `off`, `yes` or `no`: some YAML loaders read them as true or false.

### 4. Layer rules (added to ADR-029)

- Two layers defining the same hard key is a load error that names both.
- A list states how a layer changes it: `merge: replace`, `append` or `prepend`. Numbers carry ranges.
- The loader checks that each layer's major version matches the core's.
- The core words live in this repository; each consumer has its own namespace with a reserved prefix.

### 5. Settings

- **Hard settings** change behaviour or the save format. They go through the merge gate, are versioned
  and have a restore point.
- **Soft settings** are preferences and tuning. They apply without a restart and cannot change a hard key.

### 6. First consumer outside the studio

ElderIchor only consumes until the first studio runner passes the conformance cases. Its small client
tuning tables move first. Nothing of unknown or upstream origin crosses (ADR-025).

## Consequences

- Good, because the goal is recorded without loosening the rules level.
- Good, because existing layer rules are kept instead of rediscovered.
- Bad, because two data formats mean two loaders to keep strict.
- Bad, because level 1 adds a second thing to keep in step across runtimes.

## Not decided here

The shape of a level 0 object and rule. The first runner's directive settles it, using `when` / `then`
and not `on` as a key.

## Confirmation

A loader is accepted with tests for each rule in items 3 to 5, in both formats it reads.

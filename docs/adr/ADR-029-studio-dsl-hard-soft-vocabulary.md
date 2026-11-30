---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-029: One Studio language, with hard and soft words

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision:** 2026-11-30, in his words: "I approve all recommendations, and the DSL needs to be
Studio-wide, including Elder Ichor, and slowly convert all older demos over."

**Owner goal, same day:** "My goal by the end is something close to Game Maker Language (GML) where
possible." See Direction, below.

**Related:** ADR-006, ADR-010, ADR-013, ADR-014, ADR-025, ADR-027.

## Context and Problem Statement

Games here already keep much of their content in YAML, but each decides for itself which words code
reads and which are only shown. The owner adopted a Hard/Soft standard for ElderIchor on 2026-11-23.
The studio has no copy of it and no shared way to write a rule.

## Decision Drivers

- Write a behaviour once, as data, and use it on every device a game supports.
- Words can be rewritten, tuned or translated without touching code.
- Mistakes are found when data loads, not during play.
- The language stays small enough to run the same way in more than one runtime.
- Older games keep working while they move over.

## Considered Options

1. A small domain-specific language in YAML: bounded rules over a closed vocabulary.
2. A richer language with loops and expressions, built now.
3. No language: each game keeps its own data shapes.

## Decision Outcome

Chosen option: **1**.

### The language

1. **Rules are `when` / `then`**, written in YAML. No loops, no recursion, no free expressions. A rule
   may combine words; a combination used often may be named in data.
2. **Hard words** are a closed, versioned list the code understands: ids, kinds, events, conditions,
   verbs, flags and slots. An unknown hard word is a load error naming the file and line.
3. **Soft values** are text, names, voices, art picks, colours, notes and numbers inside declared
   ranges. Code may use them as values, checked for type and range, but **never matches on them to
   decide what happens**.
4. **When the words cannot say something, a new hard word is added in code.** Rules are not made more
   powerful instead.
5. Every rule and data file under this decision declares `schema: <name>@<major.minor>` and which fields are hard
   and soft. A minor version only adds. Removing or renaming a hard word needs a migration, and saves
   keep their step-by-step crosswalk.

### Direction: toward a script language like GML

This ADR decides level 0. It is built so that level 1 can stand on it.

| Level | What an author writes | State |
|---|---|---|
| 0 Rules | Objects and `when` / `then` rules in YAML | Decided here |
| 1 Scripts | Objects with events such as create, step and interact; variables, conditions, loops, functions; acting on other objects | The goal; needs its own ADR before it is built |
| 2 Engine scripting | A sandboxed embedded runtime for trusted engine tweaks | Optional; decided on measurements |

- A script's library is **exactly the level 0 hard words**. Level 1 combines them; new abilities are still
  added in code, once, for both levels.
- Scripts are deterministic, have no file, network or clock access, use seeded randomness, and run under
  a step and memory budget, so a runaway script is stopped and logged.
- Own interpreter or an existing runtime (Lua already runs the handheld games) is chosen by measuring
  speed, size and sandbox safety on the slowest supported device.
- No code or names are copied from GameMaker or any game.
- ElderIchor's design note of 2026-11-23 describes the same three levels and is an input to that ADR.
- Owner approved, 2026-11-30: GameMaker's way of working (objects and events) comes first, tried on Lua;
  the syntax is chosen after speed tests on the handheld. Comparison with other engines and languages:
  `docs/research/studio-language-standards-2026-11-30.md`.

### Data and asset files

The vocabulary reaches further than the rules. Every data file, assets included (parts, palettes,
shapes, music, sound, stages), follows the same hard and soft split.

| Applies to | Rules | Data and asset files |
|---|---|---|
| `schema:` line, hard and soft declared | yes | yes |
| Unknown hard word refused at load | yes | yes |
| Layers | yes | yes |
| `when` / `then` | yes | **no: an asset holds no logic** |

- Hard in an asset: its id, kind, slot and anchor names, animation roles and parameter names.
- Soft in an asset: colours, sizes within range, notes, wording and picks.
- Files refer to each other by id. A rule may name an asset; a missing one is a load error.
- Existing provenance records stay. An existing file gains the `schema:` line when it is next worked on.

### Layers

Lowest first: core, content pack, region or style, place, person or post, event, player or device.

- A higher layer may **add** hard words under its own namespace. It may not redefine or remove a lower one.
- For soft values the nearest layer wins, field by field.
- Each layer states who may write it. A layer cannot write above its trust.
- Resolution is a pure function that can report which layer supplied each value.

### One language, more than one runner

- A runner is shared engine code (ADR-014): Lua for the Lua games, TypeScript for the TypeScript games
  and for ElderIchor. No game is translated from one language to the other (ADR-010, ADR-013).
- **One set of conformance cases** (rules, signals and expected results, as data) is run by every
  runner. A runner that disagrees fails.
- Rules never import a host, and hosts hold no rules (ADR-025).

### Studio-wide, including a private consumer

- This repository owns the core vocabulary, the runners and the conformance cases.
- ElderIchor consumes them, by pinned import or by a locked generated copy (ADR-027). Its own words live
  in its own namespace and stay private.
- Anything that moves here from ElderIchor follows the ADR-025 crossing checklist.

### Converting older games

- New rule and content files use the language from the start, once its first runner exists.
- Older games convert **slowly, one at a time**, when they are being worked on.
- A conversion keeps behaviour: the same inputs give the same results, shown by tests, before old code
  is removed.
- Retired games are preserved as they are and convert only if revived.

| Order | What | Why |
|---|---|---|
| 1 | Matcher and signals, grown from `engine/systems/tutorial.lua` | A working `when` matcher exists |
| 2 | Chimera Scrapyard: dialogue, tutorial, lost items, secrets | First consumer, in active work |
| 3 | TypeScript runner and conformance cases | Needed before a second runtime |
| 4 | ElderIchor, one data family at a time | Its own lane and pace |
| 5 | Older Lua and TypeScript games | When each is next touched |

## Consequences

- Good, because content edits stop needing code, and bad data is caught at load.
- Good, because a rule means the same thing wherever it runs.
- Bad, because two runners must be kept in step; the conformance cases are the cost of that.
- Bad, because a new idea sometimes waits for a new hard word.
- Neutral: until a game converts, its own data shapes stay valid.

## Confirmation

A runner is accepted with tests for: an unknown hard word is refused; a soft-only edit loads without a
code change; a higher layer cannot redefine a hard word; resolution reports its source; and every
conformance case passes. A converted game also shows its before-and-after behaviour tests.

## Not decided here

The first vocabulary list, the exact YAML shape of a rule, and the order among older games. The first
runner's directive settles the first two.

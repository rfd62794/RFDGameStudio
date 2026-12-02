---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio
---

# ADR-036: Chimera Scrapyard grows from earlier demos, which retire as it matures

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision, 2026-11-30**, in his words: "the goal is to use the concept to build off of existing demos,
and retire them as this one develops into something more polished." Earlier the same week of work he named the
Chimera demo and Scrapcrawl as the ones to retire, with their better parts rolled into this game.

**Related:** ADR-014, ADR-033, ADR-034.

## Context and Problem Statement

Several demos explore the same idea: build a creature or machine from parts, then run and fight. Polishing each
one splits a few hours a week.

## Decision Outcome

Chimera Scrapyard is the game that idea grows into.

- Parts of an earlier demo come in one at a time, inside Scrapyard work (ADR-034).
- Other demos may be added to the list as Scrapyard takes something from them.
- A demo retires when its wanted parts are in Scrapyard, or recorded as not wanted, and Scrapyard is playable
  wherever that demo was.
- The owner confirms each retirement before a public demo is taken down.
- Retired source is kept and listed as retired (ADR-033).

### The list, 2026-11-30

After a survey of the demos, the owner said: "Yes to all 5 demos, keep gladiator and mutant battle ball,
those I'd love to polish and dedicate time to later."

| Demo | Decision |
|---|---|
| Wire & Rust | Folds in first |
| ScrapCrawl | Folds in second; its sounds are saved as data before it retires |
| Chimera Wilds | Folds in third; handheld tests that rely on it move first |
| Gladiator Arena | Kept as its own game, to be polished later |
| Mutant Battle Ball | Kept as its own game, to be polished later |

Scrapyard may borrow ideas or data from a kept demo; borrowing does not retire it.

Nothing retires with this decision.

## Consequences

- Good, because polish goes into one game.
- Good, because earlier work is reused.
- Bad, because the earlier demos receive no new polish while they wait.

## Confirmation

Each retirement records which parts moved, which were left, where Scrapyard is playable, and the owner's
confirmation.

---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-033: Adapt all older projects into the studio

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision, 2026-11-30:** "I approve all recommendations, as well as adapting all older projects in."

**Amends:** ADR-029, "Converting older games". Its text stays as it is (ADR-017).

**Related:** ADR-014, ADR-025, ADR-029, ADR-031, ADR-032.

## Context and Problem Statement

ADR-029 converts older games slowly, when they are worked on, and leaves retired games alone. The owner
now wants every older project brought in. On 2026-11-30 `origin/main` held 38 TypeScript game folders, 13
Lua game folders and 29 entries under `examples/`; some may be the same project more than once.

## Decision Outcome

**Every older game, demo and prototype is brought in, including retired ones.** Bringing one in has three
stages, and a project may rest at any of them.

| Stage | Meaning | Done when |
|---|---|---|
| 1 Listed | A registry entry (ADR-032): runtime, version, needs, targets, state | The validator accepts it |
| 2 Adapted | It runs as it is, through a declared adapter where its version differs (ADR-031) | A recorded check passes |
| 3 Converted | Its data and rules use the studio language | Before-and-after behaviour tests agree |

- Stage 1 covers every project first. It changes no code.
- Stages 2 and 3 are done slowly, one project at a time, without displacing current game work.
- A project that cannot reach a stage records why, so nobody keeps trying.
- Retired source is preserved. A retired project is listed as retired and need not run.
- TypeScript games are not translated to Lua (ADR-010, ADR-013).

### Not covered

Repositories marked protected; employer or client work; anything of unknown or third-party origin unless
it passes the ADR-025 crossing checklist. Private content stays private, and no repository changes
visibility.

## Order of work

1. A read-only inventory that lists each project once, with duplicates joined.
2. Registry entries for all of them.
3. Chimera Scrapyard through stages 2 and 3.
4. Games in active use, then the rest.

## Consequences

- Good, because every project becomes visible in one list with an honest state.
- Good, because old work can be reused without rewriting it first.
- Bad, because adapters are code to keep working.

## Confirmation

Every inventoried project has exactly one registry entry; no entry claims a stage without its evidence.

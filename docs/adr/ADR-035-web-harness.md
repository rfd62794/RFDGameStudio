---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio
---

# ADR-035: A web harness, compatible with the handheld harness

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision, 2026-11-30**, in his words: "I want a Web Harness that allows faster development, with
compatibility with our Miyoo Harness."

**Related:** ADR-025, ADR-031, ADR-032.

**Amends:** ADR-025, which expects web hosts to be written in TypeScript and records that mlua reaches the web
only through emscripten. Its text stays as it is (ADR-017).

## Context and Problem Statement

Handheld games run on a shared native host that the handheld and a PC window both use. The web arcade runs
TypeScript games and cannot draw the handheld screen scripts. A web version written separately would have to
receive every change by hand, and pieces are lost that way (ADR-010).

## Considered Options

1. **The shared native host compiled for the browser**, with a thin web adapter.
2. **A second renderer in TypeScript** that runs the same screen scripts.
3. **A separate web rewrite** of the game.

## Decision Outcome

Chosen: **option 1**, because it needs no copy of the game and no second renderer to keep matching.
Option 2 doubles the drawing code. Option 3 doubles the game.

"Compatible with the handheld harness" means:

| Part | Rule |
|---|---|
| Game files | The same data, rules, screen scripts and sprites, unchanged |
| Drawing | The same seed and script give the same pixels as the PC host |
| Buttons | The same shared intents, from keyboard or touch |
| Saves | The same names and bytes, moved either way |
| Scripts | The same headless script and seed options |
| Developing | Changed game files reload without a native build |

The web harness is for developing and sharing. The handheld stays the proof for the handheld (ADR-025): a
browser does not show its memory or speed limits.

TypeScript remains the default for new web games. This route is for games that declare a native target.

If the trial cannot build the engine for the web, a later ADR records that, and development continues on the PC
host.

## Consequences

- Good, because one change reaches the handheld, the PC and the browser.
- Good, because the web uses the pinned Lua 5.4 (ADR-031).
- Bad, because it adds a build toolkit to pin.
- Neutral, because it is unproven until the first step of the task passes.

## Confirmation

One existing game runs in the browser with no change to its files (ADR-025, adding a platform), and a test
shows its frames match the PC host's.

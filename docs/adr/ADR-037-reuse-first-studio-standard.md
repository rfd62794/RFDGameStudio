---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-037: Reusing safe open source comes first, as a studio standard

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision, 2026-11-30**, in his words: "If there's Open-Source Lua and other Code Languages that are
safe to reuse, we focus on reusing rather than rebuilding the wheel. This is a Studio Standard Rule. I'm a
Solo Indie Dev, I'll take all the free help I can get."

**Related:** ADR-026 (what may be reused and how it is recorded), ADR-031, ADR-034.

**Adds to:** ADR-026. Its licence list, record and test govern every reuse and stay as they are.

## Context and Problem Statement

ADR-026 says to look for an open-source solution first. Nothing makes a build task show that it looked, and
the studio has built things again before.

## Decision Outcome

Reuse before build applies to every language and every project in the studio.

| Step | Rule |
|---|---|
| Look | First in the studio's own code, then in open source |
| Say | A task that builds something new names what was checked and why it was not used |
| Check | The licence is on ADR-026's list, read on the project's own page, file by file where it varies |
| Fit | It works with the pinned versions (ADR-031) and the smallest declared device |
| Record | An entry in `docs/assets/third-party.yaml`, with the version taken |
| Take | The smallest useful piece, kept apart from our code, changes listed |

Small, plain code that is quicker to write than to vet may be written; the task says so.

A new dependency, as opposed to copied files, is still a change that is reviewed as one.

## Consequences

- Good, because a solo studio gets work it does not have to do.
- Good, because every borrowed piece stays traceable.
- Bad, because looking and checking licences costs time on each new part.

## Confirmation

A review rejects a build change that adds a new part without saying what was checked, or reuses a file with no
record.

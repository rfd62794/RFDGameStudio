---
status: accepted
date: 2026-11-28
decision-makers: Robert Floyd Dugger
consulted: Claude (planning session, November 28, 2026)
informed: Agents working in RFDGameStudio
---

# ADR-027: Private consumers may keep a locked generated copy

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Amends:** ADR-025, crossing-checklist item 7 and decision item 9. ADR-025 is accepted and its text stays as it is (ADR-017). This ADR carries the change.

**Owner decision:** 2026-11-28.

**Related:** ADR-017, ADR-025.

## Context and Problem Statement

ADR-025 lets a file cross from a private repository into the studio only when the old copy is deleted and the consumer imports the studio's package at a pinned version (crossing item 7). Decision item 9 says there are no copies: the studio owns a piece once it moves, and other repositories import it.

A pinned package import is not always the practical first step for a private consumer. The owner has decided that a consumer may instead keep a copy, provided that copy cannot drift from this repository.

## Decision Outcome

Chosen option: **a locked generated copy**, because it lets the old private copy be replaced without making a second source of truth, and it leaves the pinned package import available later.

1. **Crossing item 7 is amended.** After a crossing, the old private copy is replaced by a locked copy generated from this repository. A pinned package import, the route ADR-025 first named, remains a later option and is not required.
2. **A locked copy is a build product, never hand edited.** It is produced from this repository by a generator. Any change to it is made in this repository and regenerated.
3. **A hash test guards it.** A test compares the locked copy's hash with the generated output and fails on any mismatch. A crossing records the raw output of that test, as ADR-025 requires for every checklist item.
4. **Decision item 9 is amended.** "One owner, no copies" still holds for ownership: this repository remains the only owner. A locked generated copy is not an independent copy, so it does not break that rule.

Everything else in ADR-025 stands, including the boundary rule, the provenance requirements and the other checklist items.

## Consequences

- Good, because a private consumer can stop carrying the old code without waiting for a package release.
- Good, because the hash test makes a hand edit or a stale copy visible.
- Bad, because a consumer that uses a locked copy must regenerate it whenever this repository changes the file.
- Neutral, because the pinned package import is still open, so this does not close the question of how consumers will import the studio later.

## Confirmation

Item 7 of the crossing record is shown only with the hash test's raw output. Until that output exists, item 7 stays "pending".

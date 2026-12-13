---
status: accepted
date: 2026-11-30
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-034: Projects come into the studio by slow conversion

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision, 2026-11-30.** Asked how to focus on reuse across the studio and bring ElderIchor and the
demos in under RFDGameStudio, in his words: "Not like that, more of a slow conversion into it." Of the
recommendations that followed: "yes, I approve all recommendations".

**Related:** ADR-025, ADR-027, ADR-029, ADR-031, ADR-032, ADR-033.

**Adds to:** ADR-033, which sets the three stages, and ADR-027, which lets a private consumer keep a locked
generated copy of a studio piece. Their text stays as it is (ADR-017).

## Context and Problem Statement

The studio is the one home for shared work (ADR-025), and every older project is to be brought in
(ADR-033). Nothing says what causes a project to move. ADR-027 allows a separate repository to keep a locked
copy of a studio piece, and leaves the shape of that copy open. A large move would stop current work.

## Decision Drivers

- Current game work is not displaced.
- Every project keeps working while it moves.
- One owner for each shared piece.
- ElderIchor stays private and the studio stays public.
- A few hours a week, and a build made today must be repeatable later (ADR-031).

## Considered Options

1. **Slow conversion, with ADR-027's locked copy** for a repository that stays separate.
2. **A planned migration**, moving shared pieces in batches.
3. **One merged repository.**

## Decision Outcome

Chosen: **option 1**. Option 2 moves code before anything needs it. Option 3 would join a private and a
public repository, and is the large move the owner turned down.

### 1. When a project converts

| Rule | Meaning |
|---|---|
| No move on its own schedule | A project converts only inside work already being done on it |
| One piece per job | At most one shared piece moves or is adopted in a job |
| A second project needs it | That is when a piece becomes shared; both then use the one owner |
| The old copy goes | It is removed once nothing uses it |
| Resting is fine | A project may stay at any ADR-033 stage |

Listing projects (ADR-033, stage 1) changes no code and goes ahead as decided. A private project is listed
in its own repository, in the same format; the public list holds nothing about it.

### 2. How a separate repository uses a studio piece

It takes ADR-027's **locked generated copy**. This ADR gives that copy its shape:

- A pin file with a `schema:` line names one studio commit and the pieces taken from it.
- One command copies exactly those files from that commit into one vendor folder and records a checksum for
  each.
- A test in the consuming repository fails when a copied file differs or is missing.
- A change is made in the studio first, then the pin is moved in its own change.

The command and its test are built with the first piece that needs them, not before.

### 3. Crossing into the studio

Unchanged: the ADR-025 checklist, every item. Only code recorded as written for this studio's projects
crosses; derived, third-party or unknown code does not. No repository changes visibility.

## Order of work

1. Merge ADR-027 with the kit's crossing record, then ADR-031, ADR-032 and ADR-033, once they pass the merge
   checks.
2. Bring the handheld host to the main branch after the current Chimera Scrapyard story build passes its
   checks.
3. The next job on ElderIchor or a demo picks the first shared piece. The order approved for extraction
   stays the guide: menus and text boxes, the rule runner, saves and migration, seeded randomness.

## Consequences

- Good, because nothing stops while projects come in.
- Good, because each shared piece has a real second user when it moves.
- Good, because the consuming repository chooses when to update.
- Bad, because duplicates remain for a long time, and some may never be removed.
- Bad, because updating a pinned copy is a manual step.

## Confirmation

A change that converts a piece names the work it was part of and the second project that needs the piece.
In a consuming repository, the locked-copy test passes.

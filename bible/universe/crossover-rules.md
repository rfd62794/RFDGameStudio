---
title: "Crossover rules and adding a game"
type: "universe_rules"
status: "proposal"
last_updated: "2026-11-29"
---

# Crossover rules

## What an echo is

An echo is a **motif**: a picture, a sound or a short phrase of at most one line. It points at a shared
constant (see `shared-canon.md`). It never makes a claim.

## The rules

1. **Own canon first.** Check the game's locked file (`game-locks.md`). If it forbids the echo, the echo
   is not made.
2. **Allowed constants only.** A game may echo only the constants its row allows.
3. **No names across games.** An echo never uses another game's name, character, faction or place.
4. **No claims.** Never "the same", "once", "before", "later", "that world". Never a cause.
5. **Removable.** Cut the echo and the game's own story loses nothing. A player who never met the other
   game misses nothing.
6. **Small.** At most one echo per scene, and at most three echoes in a whole game.
7. **Data, not rules.** An echo lives in story or text data. It never changes a battle, an economy or a
   save.
8. **Owner approves the line.** Each echo is a numbered line in a proposal. It ships only when the owner
   approves that line.
9. **No backward edits.** Adding an echo to game B never edits game A's locked file.
10. **Answers stay shut.** Never answer a question a game locked as unanswerable.
11. **Rhyme, never depend.** Worlds are separate Middles. A world may rhyme with another but never
    states or depends on another world's facts. No game is placed before or after a Warp unless its
    own locked canon says so.
12. **Blanks stay blank.** Pre-Warp and Post-Warp are the owner's to write. Nobody fills them.

## Echo test (four questions)

Say yes to all four, or do not ship it. (An echo that depends on another world's fact fails question 3.)

1. Is it a picture or a short phrase, not a fact?
2. Would the game still make sense with it cut?
3. Does it avoid every name, place and claim from another game?
4. Does it leave every locked question open?

## Examples (original wording)

| Constant | Good echo | Bad echo |
|---|---|---|
| Shard | "A small warmth hums in the case." | "This is the same shard as in the other game." |
| Unknowing One | "The face in the plate is not yours." | "You were a pilot, as you were before." |
| Memory Fragments | "A half-heard song. It stops." | "You remember the station." |
| Dark Horizon | "The sky goes dark past the last dune." | "Beyond the edge is the black hole." |

## Adding a new game

1. Give it a folder under `bible/games/<id>/` with a locked canon file (a story or design file the
   owner can point at). No locked file, no echoes: the game is listed as **sealed**.
2. In that file, list any question the game locks as unanswerable.
3. Add one row to `game-locks.md`: id, shown name, locked canon file, locked-open questions, allowed
   constants, own form for each.
4. Default to **no echoes**. Allow a constant only when the owner says so.
5. If the game wants an echo, write it as numbered proposal lines and send them to the owner.
6. Run the echo test on each line.
7. Never edit another game's file to make room. If a clash appears, this folder yields.

## Changing or removing a constant

Retiring a constant is allowed: mark it `retired` in `shared-canon.md`. Games that already echoed it keep
their line, because their own canon owns it. Adding a fifth constant needs the owner's approval, in
writing, in this folder.

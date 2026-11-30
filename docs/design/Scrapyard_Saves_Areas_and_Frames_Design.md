# Saves that walk forward, nine areas, and a second frame

Plan, 2026-11-29, approved direction. Numbers for pacing and balance are proposals until the balance
tool has measured them.

## 1. What the Studio already has

| Piece | Where | Reuse |
|---|---|---|
| `rfdsave` envelope: magic, version, checksum, step-by-step migrations, refusal of newer saves | `engine/framework/save.lua` | The save format. Use as is. |
| JSON, random numbers, view and scene helpers | `engine/framework/` | Already shared Lua |
| Never-throwing read and write | `ts/src/engine/shared/persistence.ts` | Web storage |
| Ordered migration registry, never half-migrates | `ts/src/engine/shared/saveMigrations.ts` | Web side of the same walk |
| Save key names `rfd:<game>:<slot>:save` | `ts/src/engine/shared/saveNamespace.ts` | Slot names everywhere |
| Four-method storage contract, layers, parity fixtures | branch `docs/shared-save-framework` (design and step 1 draft) | Build it, do not redesign it |
| Data schemas per game, shared pieces | `ts/src/engine/schemas/`, `studio/validator.py` | Validate a save's contents after the walk |

Found on 2026-11-29: the web games with their own save code all go through the shared module, and none
of them, nor any other game, uses the migration registry. Several mark a version without an upgrade
step, so raising that version would drop the older save. The walk below closes that.

## 2. Walking any save forward

1. **Version 1 ships with the walk.** No unversioned save is ever written.
2. **Separate files, separate versions:** `record` (lasting collection), `run` (Continue), `workshop`
   (frames and stored parts), `settings`.
3. **One crosswalk per version step,** `crosswalk/<kind>/v<N>_to_v<N+1>`, written against version N only.
4. **One frozen sample per version,** `fixtures/save/<kind>/v<N>.save`. A release that changes a shape
   adds one crosswalk and one sample. A test walks every sample to the current version.
5. **Released crosswalks and samples never change.** Their checksums are pinned in the test.
6. **Compact form.** A step is a short table of operations (rename, add with default, remove, map ids,
   move), run by one small engine; a hand-written function only where no operation fits.
7. **Squashing is allowed, deleting history is not.** A combined jump may be added for speed if a test
   shows it equals the step-by-step walk on every sample. The steps stay.
8. **Saves hold ids and choices, never part stats.** Rebalancing needs no crosswalk. A renamed part gets
   an alias entry; an unknown id is kept aside, never thrown away.
9. **Safety:** keep a copy before the first upgrade; a failed step writes nothing; a newer save is read
   only; the same samples must give the same result in Lua and TypeScript.

## 3. Nine areas

Today: Rust Yard 4 fights, Cold Storage 7, Slag Row 10 (21 fights). Long ladders ask a young player to
sit through up to ten fights with no new place. Proposal: nine shorter areas, one per stage, in three
acts, opening in order.

| Act | Area and fights |
|---|---|
| 1 Rust | Crane Dock 3, Scrap Market 4, Junk Throne 5 |
| 2 Cold | Freezer Dock 4, Icicle Vault 4, Frost Hall 5 |
| 3 Forge | Foundry Floor 4, Molten Bridge 5, The Big Forge 5 |

39 fights, each area a short sitting. Targets for the balance tool: a fight lasts 8 to 12 turns (the
latest measure at the top rungs was 14 to 20); a typical bot beats area 1's boss at least 85 times in
100, easing down to about 60 at the last. Bosses of areas 3, 6 and 9 are the three big characters.

### Deeper stages

- Each stage has dawn, day and night looks made by colour changes, so 9 stages give 27 looks.
- Each act has one secret stage for its secret ladder.
- Later, with the animation timer: sparks, snow, swinging hooks, a watching crowd.

## 4. Frames

- **First frame: given.** You wake already built.
- **Second frame: built by you, from stored parts.** It is the first body you choose.
- **Workshop:** keep parts between runs. Room for 12, two more for each area cleared.
- **Unlocks** after the first area is cleared or the first defeat, whichever comes first.
- **Spare frame:** once per area run, between fights, drop into the spare. Broken parts stay broken on
  the frame left behind until repaired. No change to the rules inside a fight.
- Any part fits any frame. Colour themes are looks only.

## Order

1. Save foundation with the walk (envelope, storage adapters, sample tests).
2. Continue and the lasting collection.
3. Nine areas and rebalance.
4. Workshop and stored parts, then the second and spare frame.

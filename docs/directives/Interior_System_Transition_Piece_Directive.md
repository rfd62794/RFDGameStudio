# Interior System: the measured door and room rules as one shared kit module, for both towns (Size L)

**Draft.** Not queued, approved or dispatched. The owner's idea, in session on 2026-12-18 ("Could we attempt to rebuild our own Building Interior System as a Transition Piece?"); the controller queues it and the owner promotes it. The owner has also ordered the live town stabilized using the same shared components, so this piece serves both tracks.

**Works in:** this repository (`ts/src/engine/kit/interiors/`, its tests, a bundle config, provenance rows). Phases B and C are separate pull requests in the sibling repository ElderIchor (phase B, the old town) and in its `games/town` (phase C, the new town), each on its own branch.

**Depends on:** ADR-014 and ADR-025; `ts/src/engine/kit/` and `ts/tests/test_kit_private_terms.ts` on `main`; the Shoal Core crossing (branch `feat/shoal-core-ts-crossing`, commit `4d2457e3`) merged or at least reviewable, because it is the in-flight pattern this directive copies. If the shoal crossing changes the pattern (provenance file, bundle config, pin test), follow the merged version, not this text.

**Read first:** `AGENTS.md` ("Crossings from ElderIchor", "Layers, hosts and crossings"), `docs/ENGINE_KIT_PROVENANCE.md` (branch `docs/kit-provenance` until it lands; the shoal crossing used a side file, `docs/ENGINE_KIT_PROVENANCE_SHOAL_CORE.md`), `docs/adr/ADR-014-shared-engine-modules-default.md`, `docs/adr/ADR-037-reuse-first-studio-standard.md`, and in ElderIchor at `origin/integrate/next`: `agents/lib/interiors.ts` (551 lines), `agents/lib/floors.js`, `agents/test/interiors.test.ts`, `interiors_i3.test.ts`, `floors.test.ts`, `interiors_fixture.ts`, `docs/findings/interiors-i2-smoke.md`, `docs/design/town-multiplayer-crossover.md`, `docs/decisions/2026-12-12-town-repivot.md`.

## 1. Why this exists: queue once, serve both

ElderIchor's `agents/lib/interiors.ts` holds the interior rules the old town learned the hard way. They are measured, not guessed. The I0 probe and the I2 smoke against a real server found that the server's "within 2 tiles" door rule is really a distance of at most 1.5 in layout units (x in tiles, rows 0.866 apart, odd rows +0.5): 1.5 along a row and 1.0 one row away were accepted, 1.73 and 2.5 refused, over a scan of 49 positions. The file encodes that as `RH = 0.866`, `DOOR_REACH = 1.6`, `ROOM_MAX = 96` and the offset-hex tile and position maths, and its tests replay the scan table.

Those rules are pure TypeScript over plain rows. Today they sit inside the old town's host (`brain.ts` and `host.ts` import the whole file) and the new town (`games/town`) has nothing equivalent, so it would either rebuild them or drift from them. This directive makes the measured rules one kit module, `ts/src/engine/kit/interiors/`, that both towns consume at a pinned version:

- the old town swaps its import to the pinned bundle (the shared-components rule of the live-town stabilization lane), keeping its glue local;
- the new town builds its interior gameplay on the same module;
- the duplicated seam (the old file, and whatever the new town would have written) is deleted at the end.

This is ADR-014's default posture in a realized case, with ADR-037's thin-adapter rule: the module names no server, no store and no renderer. The only code that knows a server's row shapes is an adapter that stays in the town that has the server.

## 2. What crosses and what stays (the first decision, made in phase A step 1)

The file is three things in one. The crossing checklist asks for a named consumer per file and no upstream names, so the split follows from the rules, and phase A step 1 writes it down as a table (file, lines, crosses or stays, reason) before any port.

| Part of `interiors.ts` | Crosses? | Why |
|---|---|---|
| Geometry and reach: `RH`, `DOOR_REACH`, `OVERWORLD`, `ROOM_MAX`, `posOfTile`, `tileOfPos`, `doorDistance`, `doorRangeError`, `doorSpots`, `HEX_MOVES` | Yes | The measured rules. Both towns need them. |
| Rooms: `shapeTiles`, `planRoom`, `buildInside`, `furnitureBlocks`, the `Use` helpers | Yes | Pure, both towns need a room view and a walk plan. |
| The verbs: `enterRequest`, `leaveRequest`, `throughRequest`, `roomHasOutsideDoor`, `portalVerb`, `portalCall` | Yes | Pure rules with effects injected. |
| Never strand an avatar: `occupied`, `strandedInside`, `escapeSpot`, `rescueWith`, `besideSpot` | Yes, if step 1 finds a new-town consumer; otherwise it stays | Generic, but the second consumer must be named. |
| Floors the file imports (`floorOf`, `portalKind`, `portalOn`, `floorLabel` from the classic script `floors.js`) | The pure functions only | See 5.2: the module cannot exist without them. The page half of that script (door intent, dwell, torch flicker, vignette) is browser code and stays. |
| Old-town host policy: `rebuildTavernGate`, `tavernExempt`, the whole retrofit family (`retrofitPlan`, `retrofitRun`, `resumeRetrofit`, the journal), `visitorRule` and the household access config, `indoorStore`, `sleepsInside`, `stayIndoors`, `bedSpot`, `stationOccupants`, `remapEntity`, `saveWhenOpen`, `stableSync`, `packLocked`, `beginPortal`, `endPortal`, `loopMode` | No | One consumer (the old host). They carry builders, mayors, households and world flags. They stay in ElderIchor and import the kit for the pieces they share. |

## 3. Phases

### Phase A: the crossing (this repository)

1. **Inventory first.** Produce the table in section 2 from the live file at the pinned ElderIchor sha, and run the checklist sweeps below over every file that would cross. Record raw output. Do not port anything before the stdb-mention check (section 5.1) is written down.
2. **Port** the crossing part to `ts/src/engine/kit/interiors/`, the house naming of `kit/shoalCore/`: small TypeScript files by layer (for example `geometry.ts`, `rooms.ts`, `verbs.ts`, `floors.ts`, `strand.ts`), a barrel `index.ts` that adds `INTERIORS_API = 1`, no imports outside the folder except the studio's shared modules. The classic-global load of the floors script becomes a plain import. Row types keep their plain-row shape (`DimRow`, `BuildingRow`, `PortalRow`, `Shape`); naming that came from the server's table vocabulary is renamed only if step 1 shows it as an upstream name, and then the adapter maps it.
3. **Provenance rows** for every file: source path and sha, dates, licence, holder, named consumers (the old town now, the new town in phase C), and what changed on the way in. Use `docs/ENGINE_KIT_PROVENANCE.md` if it has landed, else a side file `docs/ENGINE_KIT_PROVENANCE_INTERIORS.md` as the shoal crossing did, with the same note to fold it in later.
4. **The parity proof** (section 4). Convert the pure ElderIchor unit tests, record the golden, build the bundle.
5. **The pinned bundle**: `build:interiors` (a `vite.interiors.config.ts` modelled on `vite.shoal-core.config.ts`) emits one ES module, and a bundle test checks purity (no DOM, no clock, no storage, no leftover imports), the export set, the golden subset on the built file and a size budget. The pin ElderIchor adopts is the Studio commit sha plus the bundle's `INTERIORS_API`.

Phase A's exit: the module and its tests are on a branch, the private-terms guard passes over the kit folder, the parity proof is green, and the PR names ElderIchor's old town as the consumer.

### Phase B: the old town's adoption (a separate ElderIchor PR)

The thin swap. `brain.ts`, `host.ts`, `lib/contract/fakeworld.ts` and the tests that import `lib/interiors.ts` take the kit names from the pinned bundle, and `lib/interiors.ts` shrinks to the old-town policy of section 2 plus the adapter that maps server rows to the kit's plain rows. No behaviour change: the point of the phase is that the old town's own behaviour is the same before and after.

- Owner of the lane: the live-town stabilization lane, whose shared-components rule this is. This directive does not schedule Phase B inside that lane; it hands the stabilization owner a ready, proven module and a one-file swap list, and the owner sequences it.
- Evidence: ElderIchor's full gate green at the exact head sha; the two integration tests that boot a whole local host and a fake world (`hostinterior.test.ts`, `interiorworld.test.ts`) pass unchanged. They stay in ElderIchor because they test the host, not the rules (see 4.3).
- Rollback: the previous `lib/interiors.ts` is one revert away; no data or save format changes.

### Phase C: the new town's adoption (`games/town`)

The new town's interior gameplay is built on the kit module. What exists today is small (section 5.2), so this phase is an addition, not a swap: a door and reach rule the player walks up to, an interior room view for each building, enter and leave through the injected-effects verbs, and the unstranding rule. The save format change, if any, goes through `snapshot.js` `check()` and the existing round-trip tests.

- Owner and order: the repivot's slice order decides when. Phase C rides the repivot and the multiplayer crossover slices (S1 to S5 of `docs/design/town-multiplayer-crossover.md`); it does not add a parallel track and must not touch `sim.js` while the multi-body sim work holds it (one builder per file).
- Evidence: a scripted run (enter, move inside, leave, a refused far-door, a stranded rescue) on the kit module with the town's own adapter, and the town's existing tests unchanged.

### Phase D: the exit evidence

- Both towns import the interior rules from one pinned Studio sha; a test in each repository fails if the pin and the bundle's `INTERIORS_API` disagree.
- The duplicated seam is deleted: the ported functions are gone from `agents/lib/interiors.ts`, and nothing in `games/town` re-implements door reach or the hex tile maths. A grep of both repositories for the old constants outside the kit and its adapters returns nothing; paste the output.
- The private copy is replaced afterwards, per the checklist: the old source file is the thin policy-plus-adapter file, not a second copy of the rules.
- A short note in `docs/` records which sha both towns were on and the gates that passed.

## 4. Gates

1. **The Studio's kit conventions.** `ts/tests/test_kit_private_terms.ts` passes over the kit folder (never decode its patterns into any file); every kit file has a provenance row filled in; `cd ts && npx tsc --noEmit` is clean; vitest for the new files, then the full suite before merge, 0 failed, no new skips (CORE RULE of 2026-11-29: pushes run the affected tests, merge runs everything). Merge commit, a verify record for the pinned head sha, independent review.
2. **ElderIchor's full gate** on the Phase B and Phase C PRs, at the exact head sha, with a verify record and independent review, merge commit.
3. **The parity proof is the core evidence of the crossing.** The measured rules must not drift. Three parts:
   - **Pin the numbers.** A test replays the I2 smoke's accepted and refused table around a building at tile (232, 241) (`docs/findings/interiors-i2-smoke.md`: accepted at 1.5 along a row and 1.0 one row away, refused at 1.73 and 2.5) against the ported `doorRangeError`, and asserts `RH`, `DOOR_REACH` and `ROOM_MAX` by value, citing the finding by path and date in the test. That test exists in ElderIchor already (`interiors.test.ts`); convert it with its table intact.
   - **Convert the pure unit tests**, same names and fixtures, per the shoal pattern (a table of assertion mappings, the same count of `expect(` sites as `assert.` sites, no expected value changed to make a test pass): `interiors.test.ts` (14 tests at `origin/integrate/next`), the parts of `interiors_i3.test.ts` (29) and `floors.test.ts` (13) that exercise code that crosses. A converted test that fails is a stop, not an edit.
   - **A golden replay.** Record, from the ElderIchor TypeScript at the pinned sha before the port exists, a JSON golden: seeded sequences of enter, leave, through, plan-room and stranded-rescue calls over the fixture rows, with a hash of every result. The ported module must reproduce it byte for byte, in vitest and again on the built bundle.
4. **The two named host tests do not convert.** `hostinterior.test.ts` boots a whole local host and `interiorworld.test.ts` drives the old town's fake world; they test the host and the fake world, not the pure rules, and they depend on the old town's content pack. They remain ElderIchor-local and become Phase B's behaviour-unchanged check.

## 5. The checklist sweeps, and the first check

Every crossing item gets raw output pasted in the PR: no references to the database the upstream server runs on; no names or numbers from the upstream server's content; no personal paths; `Bcl`-prefixed globals renamed; fresh history; tests included; a named consumer; the private copy replaced afterwards.

### 5.1 The one database mention (read already, nature known)

`agents/lib/interiors.ts` has exactly one mention of the server's database, on line 1, in the header comment ("so tests run without ..."). It is a comment, not code and not an import. It must still be removed or reworded on the way in because the checklist bans the reference outright, not only live use. The sweep in phase A step 1 re-confirms that nothing else in the crossing files names it, because the same read found the real coupling elsewhere:

- The file's only runtime dependency outside itself is `import "./floors.js"` plus a read of a `Bcl`-prefixed global set by that script. That is a renamed-global item on the checklist and a classic-script load to replace with an import (5.2).
- `floors.js` exports its own `DOOR_REACH = 1.25` (walking into a door) which is a different number from `interiors.ts`'s `DOOR_REACH = 1.6` (the server's measured enter reach). Both are real; the kit must not let them share a name.

If the sweep finds a mention in code in a file that was meant to cross, the rule is: that part is an adapter, it stays ElderIchor-local, and the kit module takes a port for it instead.

### 5.2 Other sweep targets already visible

- Names of building kinds and stations in comments and function names (the tavern, cottage, brick house and village square, plus the stations the migration function lists). Whether these are the upstream server's content or ElderIchor's own village pack is not settled by reading the file; the sweep decides each, and every upstream one is renamed or stays local. The old-town policy functions that carry them stay local in any case.
- Fixture ids and recipe numbers in `interiors_fixture.ts` and the host-level tests (kind 15 and 19, entity ids) are numbers from a content pack. The crossing fixture is rewritten with neutral ids, which the golden then pins.
- The server's table field names in the row types (`dimensionNetworkEntityId`, `interiorInstanceId`, `footprint_type`, a `Hitbox` key). If they are upstream names, they are renamed in the kit and the adapter maps.

## 6. Honest unknowns

1. **The database mention is known** (a header comment, 5.1). What is not known is whether any other file that would cross has one; the sweep says.
2. **How much interior gameplay `games/town` has today.** A read of `origin/integrate/next` finds none of the mechanics: `snapshot.js` mentions "interior" only for the inside of a save (its checker validates nested fields), not rooms. `data/microtown.json` gives each building a `door` side and an `inside` text card ("A warm room with a bench and a chest..."), and a "Walk out through the door" line. So the demo has a door direction and an inside description, not enterable rooms, a reach rule or a room map. Phase C is therefore a build on a thin base, and its size is not known until the repivot's building slices (4 to 7) say what a building is as sim state.
3. **How ElderIchor consumes a pinned Studio bundle.** The shoal crossing's adoption step defines the mechanism (vendored bundle plus a pin test). This directive follows whatever that step settles; it does not invent a second one. If the shoal adoption has not settled it when Phase B is due, Phase B waits.
4. **What a "room" is in the new town.** The kit's room view takes a shape with a footprint and portal rows. The new town's buildings are presets of a building kit, not server shapes. Whether the new town authors room shapes as data or derives them is a design choice for the repivot owner, not settled here. If it needs a shape the kit's input type cannot express, the kit's type changes in the Studio, never in a consumer.
5. **Coordination with the two in-flight lanes.** The live-town stabilization lane and the repivot's slice order both want this module and both are owned by others. This piece rides both and is sequenced by their owners. The risk is two lanes editing `agents/lib/interiors.ts` while Phase A reads it: Phase A pins to a sha and records it, and Phase B rebases onto whatever changed in the file since.
6. **File size.** The kernel is roughly half of the 551 lines, but the repository's per-file limits for the kit folder are not restated here; check the current limits when planning the file split.

## 7. What NOT to do

- Do not edit ElderIchor in phase A, and do not touch the protected live-dialer repositories.
- Do not port the retrofit, visitor, sleep, household or Tavern-rebuild policy into the kit: it has one consumer.
- Do not change a measured number, or an expected test value, to make a port pass. Stop and report.
- Do not add dependencies, change `ts/package.json`, or skip a test.
- Do not create `packages/kit3d/` or `hosts/`; they need their own directives.

## Report

Findings first (the inventory table, the sweep outputs, whether the unknowns in section 6 resolved), then evidence (raw test and bundle output tails, the golden's size, the private-terms guard output), then a recommended action per phase. Controller afterwards: hand the Phase B swap list to the stabilization owner and the Phase C scope to the repivot owner.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | - |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-18 - claude-subagent - none -> Draft - written for the controller to queue; the owner's idea in session on 2026-12-18 ("Could we attempt to rebuild our own Building Interior System as a Transition Piece?"); serves the live-town stabilization lane and the new town through one shared module.
<!-- queue:end -->

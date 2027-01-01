# Plan: Shoal and the be-a-fish demake on the Miyoo, in 2D

**Status:** plan only. Nothing here is built, queued or dispatched. The owner approved this planning on 2026-12-19 and has the Miyoo device in hand.
**Words used:** "expected" and "emulated" until a device run is recorded; "supported" only after it (ADR-025, ADR-028).

## 1. Two games, one order

| # | Game | What it is on the handheld | Where its plan lives |
|---|---|---|---|
| 1 | **Shoal** (the aquarium) | The existing Lua rules, a D-pad cursor, cull and feed tools | `docs/directives/Miyoo_Shoal_Port_Directive.md` (five steps, written 2026-12-18, queued 2026-12-19, not yet dispatched) |
| 2 | **The demake** (be one fish, eat, grow) | The be-a-fish sequel rebuilt as a new 2D side-on game on top of the same Lua reef | This file |

The demake cannot start before the Shoal port has answered two things the port's directive already asks: whether the handheld's processor can run the reef at a playable speed (its step 2 and step 5), and whether the host can draw many small sprites at world positions (its step 3). Both are open today. Until they are answered, every slice below from E2 on is conditional.

## 2. Why 2D is the right shape here

- The Lua reef is two axes already: across (`x`, which wraps) and `depth`, in a 1200 by 800 world (`games/shoal/data.yaml`). There is no third axis to control.
- The handheld has a D-pad and buttons, no touch and no stick. A D-pad maps exactly onto across and rise/dive. This is the digital adapter described in the 3D game's control plan (ElderIchor repository, `docs/shoal3d-pond-evolve-spec.md`, "Control schemes by device"), with nothing left over.
- The depth bands that make the 3D pond readable (floor, mid-water, surface) are simply the top, middle and bottom of a side-on screen.

## 3. The name (working titles) and who designs it

This game is a **demake**: the be-a-fish sequel (Shoal: Evolve, the 3D pond game and the 2D TypeScript roadmap) rebuilt small and 2D for the handheld. The sequel keeps its name. Only the demake's name is open, and the owner is rethinking it (2026-12-19).

| Working title | Note |
|---|---|
| Shoal Devolve | the owner's original cheeky name: Evolve, made smaller |
| Shoal Eco | the owner's later suggestion |
| Shoal: Small Fry | suggestion: a young fish, and a small version |
| Shoal: Little Fish | suggestion: who you are at the start |
| Shoal Pocket | suggestion: plain and says what it is |

Nothing is decided. So the name can change freely, this plan calls the game "the demake", its internal id is chosen once in slice E0's directive and is not derived from any title, and the title a player sees is one string in the game's data.

**Design ownership.** The owner had intended Grok to design the demake. No separate design from Grok was found in this repository, the ElderIchor repository or the mailbox when this plan was written. The owner then confirmed (2026-12-19) that this Miyoo plan is the same concept, so this file is the demake's design of record. Any agent may revise it through a pull request.

## 4. Controls on the handheld

| Button | Demake (be a fish) | Shoal (aquarium), per its directive |
|---|---|---|
| D-pad | Swim: left/right across, up rises, down dives. Eased in and out so the fish does not snap | Move the cursor over the reef |
| A | Dash, once a growth stage unlocks it | Use the chosen tool |
| B | Back, in menus | Cancel |
| START / MENU | Pause menu | Pause menu |
| Others | Unassigned. Kept free on purpose | Unassigned |

Letting go of the D-pad leaves the fish drifting calmly; it does not sink or stall. There is no camera control: the view follows the fish.

## 5. What has to be decided before building (one decided, two open)

1. **Where the be-a-fish rules live. DECIDED 2026-12-19 (owner): one shared growth stage table, read by every version. See section 6.** No be-a-fish rule exists in any language yet. Three places could hold them: the TypeScript roadmap in this folder (`ROADMAP.md`, M1 to M3, all pending), the 3D pond game in the ElderIchor repository (its own JavaScript sim), and Lua for the handheld. ADR-010 and ADR-013 forbid translating working TypeScript into Lua, so the order matters. **Recommendation:** write the growth and tier rules as a data table first (stage thresholds, food per stage, speeds, what eats what), shared word for word by every version, and keep each version's code down to "read the table, apply it". For the handheld, the rules are written in Lua from the start as a new game with a native target, which ADR-025 allows.
2. **How the player's fish gets into the reef.** Today the Lua rules take one kind of input: a tool and a tap position (`handle_input` in `games/shoal/logic.lua`). Steering one fish needs a small optional steering input. That is a change to shared Shoal rules, so it needs its own directive, must leave the aquarium's behaviour identical when no player exists, and is gated by the existing Shoal tests. The Shoal port's directive forbids any change under `games/`; this seam is therefore explicitly not part of the port.
3. **How much of the reef fits on a 640 by 480 screen.** Showing the whole 1200 by 800 world makes a fish a few pixels long. **Recommendation:** a view that follows the player's fish at roughly one screen-pixel per world unit, scrolling across (the world already wraps) and up and down, with a thin depth gauge at the edge.

## 6. The shared growth stage table (approved 2026-12-19)

One table says what the stages are. Every version of the game reads it and none of them restates it in code.

**Home.** This repository, as data beside the demake's Lua rules (the four-file contract already puts a game's numbers in `data.yaml`). The exact path is fixed by slice E0's directive. The TypeScript version and the 3D pond game each get a generated copy, locked to one commit of this repository with a recorded hash, the way the 3D game already vendors the Shoal sim (ADR-027).

**What a row holds.** Words and numbers only, no behaviour:

| Field | Meaning |
|---|---|
| `id` | the stage's fixed name, never shown to a player, never reused |
| `title` | the name a player sees (data, so it can change) |
| `band` | where in the water this stage lives: `floor`, `mid`, `surface` or `all` |
| `eats` | the food kinds this stage can eat |
| `eaten_by` | what hunts it |
| `meals_to_grow` | meals needed to reach the next stage; empty on the last stage |
| `size`, `speed` | multipliers on the base fish |
| `unlocks` | named abilities switched on at this stage, from a closed list (`dash`, `school_bonus`) |
| `setback` | the stage you drop to when eaten |

**One file, several climbs.** The file holds named climbs, each an ordered list of stages. Two are planned; all numbers below are first drafts to be tuned in play, not decisions:

| Climb | Stage | Band | Eats | Meals to grow | Unlocks |
|---|---|---|---|---|---|
| `reef` (what the Lua reef has today) | fry | all | algae | 10 | none |
| | fish | all | algae | 15 | dash |
| | elder | all | algae | none | school_bonus |
| `pond` (the 3D game's reverse food chain) | bottom feeder | floor | detritus, algae | 10 | none |
| | minnow | mid | pondweed, plankton | 15 | dash, school_bonus |
| | frog | surface | insects, minnows | 15 | dash |
| | bass | all | minnows, frogs, bass | none | none |

The `pond` rows restate the tiers in the 3D game's spec (ElderIchor repository, `docs/shoal3d-pond-evolve-spec.md`, section 3). The `reef` rows are new and use only the creatures the Lua reef has. The handheld starts with `reef`.

**Rules that keep the versions together:**
1. A version may ignore a field it cannot use yet. It may not invent a stage, a threshold or an ability that is not in the table.
2. Food kinds, bands and abilities are closed lists in the same file. An unknown word is refused at load, in every version.
3. The file carries a version number. A copy records the version and hash it was made from, and a test in each consuming version fails when its copy does not match its recorded hash.
4. Changing a number is a data change with no code change. Adding a field or a new ability word is a directive.
5. Saves store the stage `id` and the table version, never a position in the list, so reordering or inserting a stage does not corrupt a save.

## 7. Slices, smallest first

Each is its own directive and pull request. E1 can run with no device.

| Slice | What ships | Needs first | Done when |
|---|---|---|---|
| E0 | The shared stage table (section 6) with its loader and refusal tests, and the steering seam in the Lua rules (question 2) | A directive of its own | Shoal's existing tests unchanged and passing; a headless test steers one fish with a fixed seed |
| E1 | Harness cartridge: one fish steered by the D-pad in the web harness, placeholder shapes | E0; Shoal port step 1 | Same seed and buttons give the same frames on the PC host and the web harness |
| E2 | Eat, compete with the other fish, grow one visible stage; being eaten sets you back one stage, never ends the game | E1 | Headless test of grow and setback |
| E3 | The follow view and depth gauge (question 3); the player's fish drawn in each stage | E2; Shoal port steps 3 and 4 (drawing many sprites, the sprite bake) | Golden frames; sprites approved through the checker |
| E4 | The climb: stages as data, with the pond's bottom-to-top order as the first table | E3 | A full climb plays headless from first stage to last |
| E5 | Save on the device | E4 | Progress survives a power-off in the harness, then on the device |
| E6 | The device run, the owner's hands | E5; Shoal port step 5 | Capture, run log and record under `docs/state/miyoo-host/` |

## 8. Honest unknowns

- **Processor speed.** The reef's rules were the slow part in Shoal's own history. PC numbers in the port directive (about 3.6 ms a frame at 60 fish) say nothing certain about the handheld. Only the device run does. If the reef has to shrink to hold speed, the sequel's design shrinks with it.
- **Drawing.** The host cannot yet draw tens of small sprites at world positions. A scrolling view adds to that work.
- **Three versions of one idea.** A 2D TypeScript roadmap, a 3D pond game and this handheld plan all describe "be a fish and grow". The shared stage table (section 6) is what keeps them together; until each version reads it, they can still drift.
- **The pond creatures** (frogs, minnows, bass, bottom feeders) exist only in the 3D game's own sim. The Lua reef has fish, sharks and algae. The first handheld climb should use what the Lua reef has; pond creatures are a later table, not a first slice.

## 9. Not in this plan

3D on the handheld, a second native device, multiplayer, accounts, new habitats, trait trees, and any change to the Shoal port's directive.

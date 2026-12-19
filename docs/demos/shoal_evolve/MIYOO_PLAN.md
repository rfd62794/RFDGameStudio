# Plan: Shoal and the be-a-fish sequel on the Miyoo, in 2D

**Status:** plan only. Nothing here is built, queued or dispatched. The owner approved this planning on 2026-12-19 and has the Miyoo device in hand.
**Words used:** "expected" and "emulated" until a device run is recorded; "supported" only after it (ADR-025, ADR-028).

## 1. Two games, one order

| # | Game | What it is on the handheld | Where its plan lives |
|---|---|---|---|
| 1 | **Shoal** (the aquarium) | The existing Lua rules, a D-pad cursor, cull and feed tools | `docs/directives/Miyoo_Shoal_Port_Directive.md` (Draft, five steps, written 2026-12-18) |
| 2 | **The sequel** (be one fish, eat, grow) | A new 2D side-on game on top of the same Lua reef | This file |

The sequel cannot start before the Shoal port has answered two things the port's directive already asks: whether the handheld's processor can run the reef at a playable speed (its step 2 and step 5), and whether the host can draw many small sprites at world positions (its step 3). Both are open today. Until they are answered, every slice below from E2 on is conditional.

## 2. Why 2D is the right shape here

- The Lua reef is two axes already: across (`x`, which wraps) and `depth`, in a 1200 by 800 world (`games/shoal/data.yaml`). There is no third axis to control.
- The handheld has a D-pad and buttons, no touch and no stick. A D-pad maps exactly onto across and rise/dive. This is the digital adapter described in the 3D game's control plan (ElderIchor repository, `docs/shoal3d-pond-evolve-spec.md`, "Control schemes by device"), with nothing left over.
- The depth bands that make the 3D pond readable (floor, mid-water, surface) are simply the top, middle and bottom of a side-on screen.

## 3. The name (working titles)

The sequel's name is open. The owner's current working title is **Shoal Eco**. Candidates kept on the list, none decided:

| Working title | What it says |
|---|---|
| Shoal Eco | the living system; the owner's pick for now |
| Shoal: Big Pond | small fish, big pond; fits the pond setting and the climb |
| Shoal: Little Fish | who you are at the start |
| Shoal: Food Chain | what you climb |
| Shoal: Evolve | the name in the existing direction and roadmap |

Rule so the name can change freely: the internal id stays `shoal_evolve` everywhere (folders, tests, save keys, this roadmap). The title a player sees is one string in the game's data. A rename is then a one-line data change and never a code or save migration.

## 4. Controls on the handheld

| Button | Sequel (be a fish) | Shoal (aquarium), per its directive |
|---|---|---|
| D-pad | Swim: left/right across, up rises, down dives. Eased in and out so the fish does not snap | Move the cursor over the reef |
| A | Dash, once a growth stage unlocks it | Use the chosen tool |
| B | Back, in menus | Cancel |
| START / MENU | Pause menu | Pause menu |
| Others | Unassigned. Kept free on purpose | Unassigned |

Letting go of the D-pad leaves the fish drifting calmly; it does not sink or stall. There is no camera control: the view follows the fish.

## 5. What has to be decided before building (three open questions)

1. **Where the sequel's rules live.** No be-a-fish rule exists in any language yet. Three places could hold them: the TypeScript roadmap in this folder (`ROADMAP.md`, M1 to M3, all pending), the 3D pond game in the ElderIchor repository (its own JavaScript sim), and Lua for the handheld. ADR-010 and ADR-013 forbid translating working TypeScript into Lua, so the order matters. **Recommendation:** write the growth and tier rules as a data table first (stage thresholds, food per stage, speeds, what eats what), shared word for word by every version, and keep each version's code down to "read the table, apply it". For the handheld, the rules are written in Lua from the start as a new game with a native target, which ADR-025 allows.
2. **How the player's fish gets into the reef.** Today the Lua rules take one kind of input: a tool and a tap position (`handle_input` in `games/shoal/logic.lua`). Steering one fish needs a small optional steering input. That is a change to shared Shoal rules, so it needs its own directive, must leave the aquarium's behaviour identical when no player exists, and is gated by the existing Shoal tests. The Shoal port's directive forbids any change under `games/`; this seam is therefore explicitly not part of the port.
3. **How much of the reef fits on a 640 by 480 screen.** Showing the whole 1200 by 800 world makes a fish a few pixels long. **Recommendation:** a view that follows the player's fish at roughly one screen-pixel per world unit, scrolling across (the world already wraps) and up and down, with a thin depth gauge at the edge.

## 6. Slices, smallest first

Each is its own directive and pull request. E1 can run with no device.

| Slice | What ships | Needs first | Done when |
|---|---|---|---|
| E0 | The tier table as data, and the steering seam in the Lua rules (question 2) | A directive of its own | Shoal's existing tests unchanged and passing; a headless test steers one fish with a fixed seed |
| E1 | Harness cartridge: one fish steered by the D-pad in the web harness, placeholder shapes | E0; Shoal port step 1 | Same seed and buttons give the same frames on the PC host and the web harness |
| E2 | Eat, compete with the other fish, grow one visible stage; being eaten sets you back one stage, never ends the game | E1 | Headless test of grow and setback |
| E3 | The follow view and depth gauge (question 3); the player's fish drawn in each stage | E2; Shoal port steps 3 and 4 (drawing many sprites, the sprite bake) | Golden frames; sprites approved through the checker |
| E4 | The climb: stages as data, with the pond's bottom-to-top order as the first table | E3 | A full climb plays headless from first stage to last |
| E5 | Save on the device | E4 | Progress survives a power-off in the harness, then on the device |
| E6 | The device run, the owner's hands | E5; Shoal port step 5 | Capture, run log and record under `docs/state/miyoo-host/` |

## 7. Honest unknowns

- **Processor speed.** The reef's rules were the slow part in Shoal's own history. PC numbers in the port directive (about 3.6 ms a frame at 60 fish) say nothing certain about the handheld. Only the device run does. If the reef has to shrink to hold speed, the sequel's design shrinks with it.
- **Drawing.** The host cannot yet draw tens of small sprites at world positions. A scrolling view adds to that work.
- **Three versions of one idea.** A 2D TypeScript roadmap, a 3D pond game and this handheld plan all describe "be a fish and grow". Without the shared tier table (question 1) they will drift apart.
- **The pond creatures** (frogs, minnows, bass, bottom feeders) exist only in the 3D game's own sim. The Lua reef has fish, sharks and algae. The first handheld climb should use what the Lua reef has; pond creatures are a later table, not a first slice.

## 8. Not in this plan

3D on the handheld, a second native device, multiplayer, accounts, new habitats, trait trees, and any change to the Shoal port's directive.

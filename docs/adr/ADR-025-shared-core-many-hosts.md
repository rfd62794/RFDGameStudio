---
status: accepted
date: 2026-11-28
decision-makers: Robert Floyd Dugger
consulted: Claude (planning session, November 28, 2026)
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-025: Shared core, many hosts

*Format: MADR 4.0.0 (Markdown Architectural Decision Records). Earlier studio ADRs use the older Status / Context / Decision / Consequences layout; from this ADR on, the studio follows MADR.*

**Revision history.** Accepted November 28, 2026 by Robert ("I approve all recommendations") after being shown that this decision reverses one clause of ADR-013. Revision 7, the same day, records his choice to split the engine kit by kind between `ts/src/engine/kit/` and `packages/kit3d/`, after a parallel session had already begun moving kit files to the first of those. Revision 8 puts the text in MADR form without changing the decision. Under ADR-017 this text is immutable once it lands in `docs/adr/`; any later change is a new ADR.

**Supersedes in part:** ADR-013 (only the clause that future portability is never a reason to choose Lua).
**Related:** ADR-002, ADR-010, ADR-012, ADR-014, ADR-016, ADR-017, ADR-018, ADR-023, ADR-024 (drafted, not in `docs/adr/`), the website federation contract approved 2026-10-11.

## Context and Problem Statement


By November 2026 the work sits in two repositories that grew apart:

- **RFDGameStudio** (public, MIT): 12 Lua games on the four-file contract (`data.yaml`, `systems.yaml`, `ui.yaml`, `logic.lua`), a Python runtime, a TypeScript/React arcade, and TS-native games (ADR-018 records a 151.7x speedup for Shoal).
- **BitCraftLab / ElderIchor** (private): a three.js kit (`engine-*.js`, box models, grid pathfinding, seeded RNG), a proof harness (data validators, scripted-bot balance tests, headless browser runs), three solo 3D prototypes, and a multiplayer town host behind one interface (`lib/worldport.ts`).

Robert has set five supported devices: web, desktop, Android, Miyoo and Meta Quest 3S, and a direction toward custom desktop and Android clients in Rust and Bevy. He has also set the principle: the studio may employ multiple engines, frameworks and languages, and shares what it can through layers.

Three facts constrain the answer:

1. **No single runtime reaches every device.** TypeScript and three.js need a browser. The Miyoo has none.
2. **The README's "three runtimes" is not true today.** Python and TypeScript exist. There is no Rust runtime in the repository.
3. **The studio has been here before.** ADR-013 (August 2026) retired Lua's portability role because its only two cases, the Rust cores of VoidDrift and TurboShells, had lapsed, and because reaching for portability "later" had already cost Shoal real interpreter overhead for a need that never arrived.

## Decision Drivers

- Five devices Robert owns or has ordered: web, desktop, Android, Miyoo, Meta Quest 3S.
- Two repositories (the studio and ElderIchor) that hold overlapping engine work and are drifting apart.
- Work done once should serve as many devices as it honestly can, without promising more.
- ADR-013's lesson: portability bets lapsed twice in this studio and cost real performance.
- ADR-010's lesson: translating working logic into a second language loses pieces silently.
- Robert's proof standard: a claim counts only with raw evidence.
- $0 budget and a few hours a week.

## Considered Options

1. **Shared core, many hosts.** Share layers (concept, data, rules, contract, proof); write a thin host per platform; use several engines and languages by role.
2. **One engine everywhere.** Rewrite on Bevy and compile it to WebAssembly for the web, desktop and Android.
3. **Web only, as ADR-013 left it.** TypeScript everywhere; reach every device through a browser; no native host.
4. **Keep the repositories separate.** Leave the three.js kit in ElderIchor and the arcade in the studio, each with its own engine.

## Decision Outcome

Chosen option: **"Shared core, many hosts"**, because it is the only option that reaches all five devices (the Miyoo has no browser and no GPU, so options 2 and 3 cannot reach it) while keeping the 300,000 lines of working TypeScript and the three.js kit, and it limits the portability bet to games that declare a native target.

### Relationship to earlier decisions


- **ADR-013 stands in everything except one clause.** TS-native remains the default for new games. Existing TS-native games are not translated to Lua. Existing Lua games stay as they are. What changes: ADR-013 said Lua is never chosen "for any reason, including claimed future portability needs." This ADR allows Lua for a new game when, and only when, that game declares a native target at creation.
- **ADR-010's finding is kept.** Re-expressing working logic in a second language loses pieces of it silently. That is why this ADR forbids translating existing TypeScript games and treats a remake as a new work sharing concept and data, not code.
- **ADR-002 is partly revived.** It chose Lua because it embeds in TypeScript (`fengari`), Python (`lupa`) and Rust (`mlua`). That reasoning applies again for games that target a native host.
- **ADR-014 is extended.** Shared modules as the default now reaches across repositories through the crossing rules below.
- **The federation contract is unchanged.** The studio remains the source of game identity and metadata through the existing export pipeline. "The manifest" in this ADR means that export, extended, not a new file.

### The decision


1. **RFDGameStudio is the one home.** It may employ multiple engines, frameworks and languages, each chosen to fit its job.

2. **Sharing happens through six layers.** Each project shares down to the deepest layer it can, and stops there.

   | # | Layer | What it holds | Shared by |
   |---|---|---|---|
   | 1 | Concept | Design doc, rules in plain words, intended feel | Every version of a game, in any language |
   | 2 | Data | Items, numbers, levels, text as files with schemas and validators | Any engine that can read a file |
   | 3 | Rules | Lua logic on the four-file contract | Every host that embeds Lua |
   | 4 | Contract | `load_game`, `call`, `get_schema`, seeded randomness, save envelope, input intents, catalog entry and targets | Every host |
   | 5 | Proof | Validators, bot balance tests, recorded sessions, verification status | Every host |
   | 6 | Screen | The host and its rendering | Never shared |

3. **A host is a thin, per-platform adapter.** Three families: **web** (2D React; 3D three.js kit, with XR as an extension of it), **native** (Lua-running clients; language and structure decided in ADR-026), **server** (the town host behind the world port).

4. **The boundary rule.** Rules never import a host; a host never contains game rules. A test enforces it, as `engineboundary.test.ts` does in the kit today.

5. **Language by role.**
   - TypeScript: web hosts and TS-native games. Still the default for a new game (ADR-013).
   - Lua: portable rules, chosen for a new game only when it declares a native target at creation. The 12 existing Lua games are the first cartridges for native hosts.
   - Rust: native clients and heavy simulation.
   - Python: tools, pipeline and tests. Not shipped inside a client.

   Portable Lua is written to the subset that Lua 5.3 and 5.4 share. The browser runtime is `fengari` 0.1.5, whose own README states it implements Lua 5.3 semantics (checked in `ts/node_modules/fengari` on November 28, 2026). The Python runtime (`lupa`) and a Rust runtime (`mlua`) can each be built against 5.3 or 5.4, so the shared subset is the safe target.

6. **Each game declares its targets** in its catalog entry. Not every game runs everywhere.

7. **A platform is added by adding a host.** It is done when one existing game runs on it with no change to that game's files.

8. **Hosts translate device input into shared intents** (move to a place, move focus, select, confirm, cancel, switch tab, open menu). Games never read a mouse, a touch, a button or a controller.

9. **One owner, no copies.** When a piece moves into the studio, the studio owns it and other repositories import it.

10. **Custom native clients are a second, additive route.** A device earns "supported" through the web hosts first where a browser exists. Bevy work inherits the chassis conventions without exception: Bevy 0.15.3 and bevy_egui 0.33 pinned, the `painter + ui.interact()` click pattern, tuning in config files, the Mali-G57 MC2 as the budget, Moto G 2025 screenshots for mobile claims.

11. **The lapse guard.** Portability has lapsed twice in this studio. So: native host work is justified only by a device in hand; the first native host must run one existing Lua game on the Miyoo, with a photo, before any second native target is started; and if that host has no certified progress for 60 days, its row in the device table is changed to "paused" by a status refresh, not left standing.


### Consequences


**Good, because it locks in**
- The six layers and the boundary rule.
- Five supported devices, their reference devices, and iPhone, iPad and Safari as unsupported.
- TS-native as the default; Lua only with a declared native target; no translation of existing games.
- Input intents in the contract.
- The proof policy, the three statuses and the cross-device replay test.
- The crossing checklist as the only way in from the private repository.
- The kit split: TypeScript logic in `ts/src/engine/kit/`, the three.js kit in `packages/kit3d/`, one home per file, one provenance record, one guard over both.
- The lapse guard.

**Corrects**
- The README's runtime claim and its "three-file" wording (the contract has four files).

**Defers**
- **ADR-026, native clients.** Recommendation recorded, not locked: one Rust core crate embedding Lua through `mlua` (MIT; it can build Lua from source for cross-compiling), with Bevy for desktop and Android and a software renderer for the Miyoo. Open risks: three.js views do not carry into Bevy; the kit's sims are JavaScript; `mlua`'s WebAssembly support is through the emscripten target, which may not match Bevy's web build.
- Store packaging (Android store, Quest store, desktop installer). Browser and home-screen installs come first at no cost.
- The exact intent list, the catalog fields for targets and proof, and how ElderIchor consumes studio packages.
- The XR adapter, the town queue and spectator view, the local world adapter.

**Bad, because it accepts these costs**
- Three host families and two logic languages to maintain.
- Two devices whose final proof needs a person holding them.
- Crossing is slower than copying.
- This ADR bets again on portability, which ADR-013 judged a mistake in August. The lapse guard is the hedge. If the Miyoo host stalls, ADR-013's judgment was right and this ADR's native family should be withdrawn by a new ADR.

### Confirmation

- A studio boundary test fails when rules import a host or a host holds game rules.
- The private-terms guard (`ts/tests/test_kit_private_terms.ts`) passes over both kit folders.
- Every crossed file has a section in `docs/ENGINE_KIT_PROVENANCE.md`.
- A device appears as "supported" only with recorded proof on its reference device.
- The lapse guard is checked at each status refresh: the first native host either shows certified progress within 60 days or its row reads "paused".

## Pros and Cons of the Options

### Shared core, many hosts

- Good, because it reaches all five devices, including the Miyoo.
- Good, because existing TypeScript games and the three.js kit stay as they are.
- Good, because each layer can be shared or skipped per game, so no game is forced into a format that does not fit it.
- Bad, because it means three host families and two logic languages to maintain.
- Bad, because it bets on portability again, which ADR-013 judged a mistake. The lapse guard is the hedge.

### One engine everywhere (Bevy to WebAssembly)

- Good, because one codebase serves web, desktop and Android. VoidDrift already ships this way.
- Bad, because it cannot reach a Miyoo without a GPU.
- Bad, because it throws away the TypeScript arcade and the three.js kit.
- Bad, because it would be the fourth engine restart since June 2026.

### Web only (ADR-013 unchanged)

- Good, because it needs nothing new: one language, the hosts that exist.
- Good, because four of the five devices have a browser.
- Bad, because the Miyoo cannot be reached at all.
- Bad, because the Rust and Bevy clients Robert wants have no place in it.

### Keep the repositories separate

- Good, because nothing moves and nothing breaks.
- Bad, because the same engine pieces keep diverging in two places.
- Bad, because the studio's public repository never shows the kit, which is the stronger portfolio work.

## More Information

### Devices

#### Supported list (locked; changing it takes a new ADR)

| Device | Reached by | Input | Reference device |
|---|---|---|---|
| Web | Web hosts, 2D and 3D | Pointer, keyboard, touch | Chrome on Windows, current version, on Robert's laptop |
| Desktop | Web hosts installed as an app; later a native client | Pointer, keyboard | Robert's laptop and Home Tower (both Windows) |
| Android | Web hosts in the browser and on the home screen; later a native client | Touch | Robert's Android phone (Moto G 2025 is the Bevy chassis test device; confirm it is the same phone) and his Android tablet as the large-screen check; models to be recorded |
| Miyoo | Native host | D-pad and buttons | Robert's Miyoo, in hand; model and firmware to be recorded |
| Meta Quest 3S | Web hosts as a flat panel; XR adapter on the 3D host | Controller ray and trigger | Quest 3S, built-in browser. Ordered, not yet in hand on November 28, 2026; under the lapse guard, XR work waits for it |

**Not supported:** iPhone, iPad and Safari. No page should claim they work.

**Device harnesses.** Robert reports that he has built a test harness for each device. A device-lab tool exists in the private repository (`tools/device/devlab.mjs`, with budgets and thresholds). Harnesses for the Miyoo and the Quest were not located during the November 28 survey of the laptop and have not been reviewed. A shared device-harness package belongs to layer 5 and may be extracted under ADR-014's rule, once two existing harnesses are shown to share real code. Its job: put a build on a device, replay a recorded session, collect the evidence, and write the proof record.

#### What runs where

| Kind of game | Web | Desktop | Android | Miyoo | Quest 3S |
|---|---|---|---|---|---|
| Lua rules, turn-based or menu | Yes | Yes | Yes | Yes | Yes (flat panel) |
| TS-native, real-time 2D | Yes | Yes | Yes | No | Yes (flat panel) |
| 3D kit games | Yes | Yes | Yes | No | Yes (flat panel, then immersive) |
| The town (needs the server) | Yes | Yes | Yes | No | Yes (flat panel; immersive later) |

#### Extending cheaply: profiles and three statuses

A device is four facts: how it runs things (browser or native), how it is controlled, its smallest screen, whether it has a GPU. A device that matches a profile already served costs a check, not a build.

| Status | Meaning | May be listed for |
|---|---|---|
| Supported | Proven on the reference device | The five devices above only |
| Emulated | Passes in an emulator or simulator profile | Any device |
| Expected | Matches a served profile, untested | Any device |

"Emulated" and "Expected" sit outside the locked list and may grow without an ADR. They are always shown under their own label.


### Proof policy

Coarse on devices, fine on hosts, light on games. The boundary rule makes this safe: a game on a device is covered by the host's proof on that device plus the game's proof against the contract.

| Level | Granularity | Proof | Redone when |
|---|---|---|---|
| Device | One reference device per class | Named model and software | The device is replaced |
| Host | Per host, per device | Conformance tests, one reference game, and a photo or recording on the reference device | The host changes |
| Engine | Not a proof axis | Pinned version recorded | The pin moves |
| Game | Per declared target | Its automated tests; one device check the first time it claims Miyoo or Quest 3S | The game adds a target |

- **Three states per game and target:** declared, verified by tests, verified on device. Each has a date and a link to evidence, and goes stale under ADR-016.
- **The cross-device test:** one recorded session (same seed, same inputs) replayed on every host a game targets, with the resulting state compared.
- **Where it lives:** in the catalog export, beside each game's targets. A shelf of the website shows a device badge only for a verified target.


### Bringing existing projects in: three levels

1. **Listed.** The project keeps its own repository and build; the catalog lists it with the targets it really has (ADR-023 covers origin projects). VoidDrift is here today.
2. **Wrapped.** The studio's pipeline builds and publishes it, with proofs recorded.
3. **Remade.** A new version is built in the medium that fits, sharing layers 1 and 2 with the original, and deeper layers where it can. Extracting the original's data into files is the first step. This is the route for the Python concepts. It is a remake, not a translation.


### Crossing rules (ElderIchor to RFDGameStudio)

A crossing is one component moving from the private repository into the studio.

**Where things land:**

| Kind | Location |
|---|---|
| Renderer-free TypeScript logic used by the arcade | `ts/src/engine/kit/`. Opened November 28, 2026 by "Engine kit step 1" (`plots.ts`, in review). Run by the existing vitest gate |
| The three.js kit, and the classic-JS files its static games load without a build step | `packages/kit3d/` (new) |
| Other shared code and tooling | `packages/` (existing convention) |
| Per-platform hosts | `hosts/<platform>/` (new) |
| Games | The studio's game folders, each with a catalog entry naming its targets |

Two rules keep the split from becoming two copies:

- **One home per file.** A kit file lives in exactly one of the two kit folders. If a classic-JS file in `packages/kit3d/` gains a TypeScript consumer, it moves to `ts/src/engine/kit/` as a port with its tests unchanged, under a directive, and `packages/kit3d/` then uses the built output.
- **One record and one guard.** Every crossed file, in either folder, is recorded in `docs/ENGINE_KIT_PROVENANCE.md` (the record step 1 began). The private-terms guard begun in step 1 (`ts/tests/test_kit_private_terms.ts`) is extended to cover `packages/kit3d/` as well.

**The checklist, each item shown by raw output:**

1. Boundary clean: no reference to SpacetimeDB bindings, `worldport`, `stdb-adapter` or the town page's state.
2. Provenance recorded in `docs/ENGINE_KIT_PROVENANCE.md`: name, version, licence and source for every file, dependency and asset, with the private commit it was copied from. Code MIT, Apache-2.0, BSD or ISC; art CC0, or CC-BY with credit.
3. Nothing borrowed: no BitCraft-derived names or numbers, no personal paths, clean secret scan, and the private-terms guard passes over the file.
4. Tests travel and pass in the studio from a clean checkout.
5. A named consumer uses it on arrival (ADR-014's second-consumer discipline).
6. Fresh history: files arrive as new commits.
7. The old copy is deleted and ElderIchor imports the studio's package at a pinned version, or the old copy is replaced by a locked copy generated from this repository (amended November 28, 2026: owner decision 2026-11-28).

**Inventory from the November 28 survey** (a starting classification; the checklist decides):

| Group | Components |
|---|---|
| A. Crosses first | Into `ts/src/engine/kit/`: `plots.ts` (step 1, in review November 28, 2026), then further TypeScript logic files as the private repo's reuse ledger clears them. Into `packages/kit3d/`: `engine-grid.js`, `engine-stage.js`, `engine-pools.js`, `engine-loop.js`, `engine-gfxres.js`; `logic/rng.js`; `gridpath.js`; `boxmodels.js` and its models; `framework/`; `tools/framework`; the engine boundary test |
| B. Crosses with A, as its consumers | Lantern Run, Herding, Ready Hands |
| C. After rewiring | Proof harness pieces in `agents/test`; `tools/publish`; the front-page data format, to be merged into the catalog export |
| D. After decoupling | The world renderer under `agents/page/render`; generic client pieces (action queue, prediction, walker separation, delta stream) |
| E. Private until its gate clears | Town host, world port and SpacetimeDB adapter, villager brain, content pack, operations. Gate: a local adapter replaces SpacetimeDB and that repo's content audit is closed |

Order: A, B, C. D and E follow their own gates.


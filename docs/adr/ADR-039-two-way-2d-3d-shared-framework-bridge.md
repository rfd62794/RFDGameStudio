---
status: proposed (draft, not accepted)
date: 2026-12-20
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio and ElderIchor
---

# ADR-039: A two-way bridge between the 2D studio and the 3D engine, with the Shoal Evolve demake first

*Format: MADR 4.0.0. Draft for the owner to accept, change or reject. Nothing here is built.*

**Owner, 2026-12-20, in his words:** "Are we continuing to work toward a shared 3D Framework, Engine, and/or Components, as continuing to extending the Share to/from RFD Game Studio as a 2D/3D Shared Framework?" Then: "yes, start the two-way bridge plan, shoal could be the first base, and polish onto the 2D Variant is a great example portfolio case." Newest: "That's closer to using Shoal Evolve, and Shoal (Origin) to make Shoal Evolve Demake."

**Related:** ADR-018 (Shoal in TypeScript), ADR-025 (shared core, many hosts), ADR-027 (private consumers get a locked generated copy; on `docs/kit-provenance`, PR #319), ADR-031/032 (pins, registry in data), ADR-037 (reuse first), ADR-038 (A2UI). Plans in ElderIchor, all open drafts: #448 (automatic sharing across 3D games), #453 (shared HUD, A2UI-shaped), #456 (shared control adapter), #433 (engine per demo), #449 (animals as data), #455 (levels, maps, stages, body paths). Studio: #436 (Miyoo and handheld demake plan), #441 (per-demo work).

## 1. Where we are

The bridge is one piece and one way. Studio's `ts/src/engine/kit/shoalCore` (2,559 lines of TypeScript, no renderer) is built by `npm run build:shoal-core` and vendored into ElderIchor `games/shoal-evolve/src/vendor` with `PROVENANCE.json` (commit, hashes, golden file) by `games/shoal-evolve/tools/vendor-core.mjs`. Nothing flows back. Meanwhile ElderIchor has built things Studio lacks: auto swim and the speed dial, hold to swim, dodge, a phone HUD, animal data, and (planned) levels, maps and body paths. Two lists describe shared parts and neither knows the other: ElderIchor `content/arch/engine-kit.json` (files, tests, provenance, checked by `tools/reuse/kit-check.mjs`) and Studio's game registry (`ts/src/games/registry.ts`, `docs/children.json`).

## 2. Decision (proposed)

Both repos read **one parts registry**, move parts by **one method in both directions**, and prove the bridge by a **2D demake of Shoal Evolve** made from Shoal Origin plus parts that cross.

### 2.1 One registry, no third copy

- The file is `docs/reuse/shared-parts.json` in **Studio**. Studio is public; ElderIchor is private (ADR-027), so Studio's CI can never read ElderIchor and ElderIchor can read Studio. Each repo checks only what it holds.
- It lists **bridge parts only**. File lists stay where they are: `engine-kit.json` keeps the 3D files, tests and provenance; Studio keeps its kit folders. A part row points at them. Nothing is retyped.
- An ElderIchor file that is a bridge part gets one added field in `engine-kit.json`: `"bridge": "<part id>"`. `kit-check` fails if the id is not in the registry (the registry is vendored into ElderIchor as a hashed copy, like any pinned part).

Row shape (one per part):

| field | meaning |
|---|---|
| `id`, `kind` | e.g. `shoal-core`, `ctl-swim`; kind is one of core, control, hud, data, tuning, story |
| `home` | `studio` or `elderichor`: the only place the part is edited |
| `path`, `entry` | where it lives at home (a file, a folder, or a build entry) |
| `version`, `api` | semver plus a small integer that bumps on a breaking rename (as `SHOAL_CORE_API` does) |
| `contract` | the doc that states its options and limits (e.g. `docs/SHOAL_CORE_CONTRACT.md`) |
| `golden` | the recorded vectors that replay on both sides, with their sha256 |
| `shape` | `ts-module`, `classic-script` or `json` (what crosses) |
| `adapters` | per renderer: the thin file that binds it (`2d`, `3d`) |
| `users` | `{ "2d": [game ids], "3d": [game ids] }`, each with the pinned commit |

`users` is the answer to "who is affected if I change this". A check fails when a game imports a part its row does not list, or lists one it does not import.

### 2.2 What can cross (render-free) and what stays per renderer

| Shared, both ways | Form on the wire | Home |
|---|---|---|
| Simulation cores (`shoal-core`: rules, AI, growth, survival, dodge numbers) | one built ES module + golden | Studio |
| Control types and schemas (swim, hold, dodge, dash, auto swim, speed dial: `ctl-swim`, `ctl-taps`) | classic script or module + golden input recordings | ElderIchor today (PR #456), moved to a registry part |
| HUD screen data in A2UI form (PR #453) | JSON screens + a catalog | one home per catalog; draft says Studio, open |
| Creature and animal data (PR #449) | JSON files + the checker | ElderIchor |
| Tuning (survival numbers, chase, world bands) | inside the core, or JSON | Studio |
| Story and progression: levels, maps, stages, body paths (PR #455) | JSON tables with one layout checker | ElderIchor (draft) |

| Stays per renderer | Why |
|---|---|
| three.js scenes, models, cameras (`orbitcam`, `viewbox`), box models | no 2D meaning |
| 2D canvas drawing, sprites, paper doll, particles | no 3D meaning |
| DOM layout, CSS, touch overlays | each renderer owns its pixels; only the screen **data** crosses |
| Sounds and music | art direction differs; the 2D game keeps Origin's sounds |
| Save and persistence | the arcade and the 3D host each own theirs |
| Page-budget and bundling rules | ElderIchor-only (`pagebudget`); Studio has its own build limits |

Each side writes a thin adapter per part (about 30 to 150 lines): it turns the part's plain data into that renderer's calls and turns that renderer's input into the part's input. The adapter is not shared.

### 2.3 The mechanism, the same both ways

1. **Build.** The home repo turns the part into one file: Studio `npm run build:<part>` (an ES bundle); ElderIchor a concatenated classic script or JSON, built by a script it already runs in `kit-check`. A part with no build is a file copy.
2. **Vendor.** One tool, `tools/bridge/vendor.mjs`, in each repo (same file, same flags, byte-identical; the ElderIchor copy is itself a registry part). It writes the file with a two-line header and a record beside it. It generalises `vendor-core.mjs` and keeps its record shape: source repo, commit, PR, reason, build command, entry, bundle sha256, vendored sha256, golden file and sha256, refresh note.
3. **Provenance.** Every vendored part has that record and a row in the repo's provenance doc (Studio `docs/ENGINE_KIT_PROVENANCE_*.md`; ElderIchor `content/provenance-register.yaml`). The vendored file is generated: never edited by hand.
4. **Pin.** The record's commit is the pin. A pin moves only by running the tool with a written reason (ADR-031 style). Two pins of one part may differ between games; the registry shows it.
5. **Checks that fail on drift.** Both repos, in their normal test run: (a) the vendored file's sha256 equals the record's; (b) the golden replays on the vendored file; (c) every registry `users` entry matches real imports; (d) the pin's commit and version equal what the registry says is current, **or** the game's row carries a dated `behind` note with a reason. (a) to (c) run offline. (d) in the home repo checks its own rows; in the other repo it reads the registry copy. A weekly job in the home repo (it has the token for its own side) opens an issue listing every user pinned behind.
6. **How polish reaches the others.** Polish a game, and the change is either game-only (stays) or part-level (a registry part). A part-level change is made at the part's home, with a golden diff reviewed, then `vendor.mjs` is run in each repo that uses it. The merge gate for a part change is the user list: the PR says which games are affected and which need a pin bump. A game that cannot take the change yet writes `behind` with a date. Unrecorded drift fails the check; recorded drift is allowed and visible.
7. **Direction.** A part is edited only at its home. A 2D fix to a 3D-home part goes as a PR at the home (or a note in the home's issue list). Both repos therefore never edit the same bytes.

## 3. The worked example: the Shoal Evolve demake

**What it is.** A 2D game that plays like Shoal Evolve (be one small fish, eat, grow, avoid hunters, evolve), drawn with Shoal Origin's 2D look. It is **its own game id** (working id `shoal_demake`; the title is open, as #436 says, and is one string in data). Shoal Origin (`ts/src/games/shoal`) is not changed in behaviour and stays playable. It has no player; its own simulation is `shoalSimulation.ts`. The demake does not use it, so Origin's rules cannot move by accident.

**What it takes from Origin:** the canvas drawing (`drawFish`, `drawDepthTicks`, `drawGame` style), colours and art look, `utils/sound.ts` sounds, `pointerWorld.ts`, the title and rotate-hint screens, the Tier A and B chrome (restart, mute). Origin draws side-on: across and depth. **The demake is side-on too** (see open question 1).

**What it takes from Evolve through the bridge:**

| Part | Source | 2D mapping |
|---|---|---|
| Core + SURVIVAL (chase fair, world bands, growth, magnet, lure, spiny, prey) | `shoal-core`, already in Studio | `createGame({ ...SURVIVAL })`; draw `snapshot()`: x across, y as depth; z becomes size and shade |
| Controls: auto swim, speed dial, hold to swim, dodge | `ctl-swim`, `ctl-taps` (3D home, PR #456) | pointer or finger direction in, `{dir, throttle, dodge}` out; swipe or tap for dodge; dial is a slider |
| HUD screen data | A2UI JSON (#453) | the 2D adapter draws the same screens (hunger, growth, dodge cooldown) in DOM over the canvas |
| Food magnet, spiny shell, lure | inside the core | plain draw effects: pulse, spikes, glow |
| Creatures | animal data (#449) | each creature gets a 2D look keyed by species id; unknown id draws a labelled blob and fails a test |
| Levels, maps, body paths (later) | story tables (#455) | maps are **top-down** areas joined at their edges, so 2D shows a map screen and swims within one area (open question 1) |

**Steps. Each is playable and visible on its own; each is one PR with its own directive.**

| # | Step | Visible result | Bridge parts used |
|---|---|---|---|
| D1 | **Smallest fun demake on today's code** | Title, then swim a fish in Origin's reef look, eat prey, grow through the pond tier, get bitten, restart | `shoal-core` from source (same repo), Origin drawing moved to a shared file |
| D2 | Registry and pull check (no game change) | `shared-parts.json`, `vendor.mjs`, the four checks, Shoal Core as row 1 in both directions' shape | the registry itself |
| D3 | Controls pulled from 3D | auto swim, speed dial, dodge and hold feel like Evolve on a phone | `ctl-swim`, `ctl-taps` |
| D4 | HUD screens | Evolve's hunger and growth bars, same JSON | HUD catalog |
| D5 | Creatures as data | pond and reef species, 2D looks, one checker | animal data |
| D6 | Evolution choices | pick Swift Fins, Wide Jaws, Spiny Shell; the fish changes | core traits, body paths |
| D7 | Areas joined at edges | swim off one map into the next; pond, reef, ocean | map tables |
| D8 | Back-flow: a 2D-born part goes to 3D | the first part with Studio as home that Evolve 3D takes, e.g. a polished speed-dial HUD screen or a tuning pass | any |

**Step D1 (the smallest fun demake), exact.** Needs no registry. (1) Move `drawFish` and `drawDepthTicks` out of `App.tsx` into `ts/src/games/shoal/render/draw.ts` unchanged and import them back (existing Shoal tests must stay green; `App.tsx` gets shorter). (2) New game folder `ts/src/games/shoal_demake/` with `config.ts` (status `development`), `App.tsx` and a small `view2d.ts` that calls Origin's drawing and `shoalCore`. (3) Controls: hold the pointer to swim toward it, release to hover (what the core already does without input); one tap-and-flick for dash. (4) Eat, grow, bitten, game over, "New Reef" button as Origin has. (5) Origin's sounds on eat and bite. (6) A headless test for the view-model (snapshot to draw list) and a seeded run that reaches both game over and growth. It uses SURVIVAL as it stands in `main`. It ships as `development` in the arcade, hidden from the front list until D3.

**Where it is published.** First the Studio arcade as a `development` game (the arcade already builds each game by id; Shoal ships to arcade, itch and Y8 from one source, but the demake ships to the arcade only until the owner decides). Then the site as a portfolio page when D4 is done. Miyoo and handheld (#436) is a later target that reads the same growth table; it is not this plan.

## 4. Phases

| Phase | Steps | Done when |
|---|---|---|
| P0 | ADR accepted or changed | owner says so |
| P1 | D1, D2 in parallel (different files) | demake playable at its arcade URL; registry and checks green in Studio |
| P2 | D2 mirrored in ElderIchor (a pointer-only edit: `bridge` field, `kit-check` rule, vendored registry) | ElderIchor `npm test` and `kit-check` green with one real row |
| P3 | D3 to D5 | demake plays like Evolve on a phone |
| P4 | D6 to D8 | levels and a back-flow part |

Directives for D1 and D2 are written now: `docs/directives/Shoal_Demake_1_Smallest_Fun_Directive.md` and `docs/directives/Bridge_Registry_1_Shared_Parts_Directive.md`, both Draft, not queued. Later ones are written when the step before has merged, so they use real file names.

## 5. Not shared, and why

Rendering, sprites, three.js, models, sounds, save formats, DOM layout and page-budget rules (table above). Origin's simulation (`shoalSimulation.ts`) stays Origin's: it has no player and a different world, and merging it with the core would risk the stable demo. Multiplayer host code (`worldport`) and the town stay in ElderIchor: private and not part of this. Anything with licence or provenance doubt stays out until ADR-026 and ADR-037 are satisfied.

## 6. Risks

| Risk | What reduces it |
|---|---|
| Two repos drift | hash checks, `users` list, `behind` notes, a weekly report; edit only at home |
| Test cost grows with every part and user | a part's golden runs in its home on every change; a user repo runs only replay and hash checks (seconds) |
| ElderIchor's page budget (ceilings per file and per page) blocks a big part | parts stay small, each its own file; a ceiling raise is a dated entry in `engine-kit.json`, as today |
| Two copies of the control types (Evolve folder and `agents/lib`) while PR #456 is open | D3 waits for #456; D1 and D2 do not touch controls |
| A 3D chase looks wrong when drawn side-on | D1 includes a seeded visual check; fall back to a top-down view; the core is unchanged either way |
| Private repo leaks into the public one | only built, generic parts cross; the private-terms guard (`test_kit_private_terms.ts`) runs on every vendored file |
| Plans in ElderIchor are unmerged and may change | the registry rows are added only when a part is merged at its home |
| Name and id clash with #436's handheld demake | this plan uses the working id `shoal_demake`; D1 rechecks the id against #436 before it merges |

## 7. Portfolio write-up

A page and a post, made when D4 is done: the same moment in both games side by side (3D Evolve and the 2D demake), with the same seed so the same fish is eaten at the same tick; then numbers read from the registry by a script, not typed: parts shared, lines shared (`shoal-core` 2,559 lines today), games per part, tests that replay on both sides, how many pins are current. Plus one short "I polished one, the other improved" story using a real commit pair (D8). Written with the content frame skill; the numbers are generated into the page from `shared-parts.json`.

## 8. Open questions (recommendation first)

1. **Side-on or top-down for the demake?** Recommend side-on for D1 to D6 (matches Origin, matches depth bands, and is what Miyoo plan #436 chose), top-down only for the joined-map screen in D7. Check at D1 by a seeded visual run.
2. **Where does each part live: edit at home, or one shared monorepo?** Recommend home-only edits (this ADR); a monorepo is not possible while ElderIchor is private.

## Consequences

Good: one list, one method, polish reaches every game that lists the part, a real portfolio case. Bad: a registry and four checks to keep true; the control types must be moved out of the 3D game first; the weekly job is one more thing to read. Neutral: Origin does not change.

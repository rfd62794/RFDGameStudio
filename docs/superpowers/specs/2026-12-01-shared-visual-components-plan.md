# Shared visual components: one plan for rigs, tracks, effects, derived layers, bake and compositors

Status: **Draft**. Documents only; nothing here is queued, approved or dispatched.
Date: December 1, 2026. Prompted by the owner: "build a comprehensive plan to build these as Shared
Components ... I want these systems to be reusable, and we have a lot from both that could cross."
Extends: `docs/superpowers/specs/2026-12-01-studio-bake-tool-design.md` and
`docs/superpowers/specs/2026-11-29-scrapyard-battle-view-design.md` (both on branch
`docs/scrapyard-battle-view-final`, not yet on main). Governed by ADR-014, ADR-019, ADR-025 (shared core,
crossing rules), ADR-032 (registry, pins), ADR-037 (reuse first).

## 1. Intent and rules

Make the visual systems designed for the Chimera Scrapyard battle view into **shared components** that
any game, host or project in the studio family can use. Scrapyard is the first named consumer; it does not
own them.

| Rule | Source |
|---|---|
| Art is shapes and code only. No AI-generated image, nothing traced or imported | owner, 2026-11-28 |
| A visual check (contact sheet) comes before any device build | owner, 2026-11-28 |
| Reuse before build; keep working code; a rewrite is a last resort | ADR-037, owner |
| Shared cores are folders in this repository; no new repository | owner, 2026-11-29 |
| Rules never import a host; a host holds no game rule | ADR-025 |
| Same input gives the same bytes | ADR-029 direction, bake tool design |

## 2. Layer model

Each layer reads only the one above it, so any layer can be reused or replaced alone. Cross-cutting: the
**bake tool** (cache, host profiles) and the **widgets** (health bars, menus), which are built from the
layers and draw lists, never from a host.

```mermaid
flowchart TD
    L0[L0 Shape recipe: code that draws one form] --> L1[L1 Part: slot + anchors + sizes]
    L1 --> L2[L2 Rig: joints, sockets, draw order]
    L2 --> L3[L3 Pose and Track: poses, keyframes, events]
    L3 --> L4[L4 Derived layers: silhouette, tint, outline, shadow, dissolve, decal, afterimage]
    L3 --> L5[L5 FX: particles, rings, slashes, flash, shake]
    L4 --> L6[L6 Compositor + host profile: web, pc, miyoo]
    L5 --> L6
    W[Widgets: health bar, menu kit] --> L6
    B[Bake tool: content-hash cache + profiles] -.bakes.-> L4
    B -.bakes.-> L5
    B -.rotation atlas.-> L1
```

```text
 recipe -> part -> rig -> track ->+-> derived ---+
                                  |              +-> compositor(host profile) -> screen
                                  +-> fx --------+
 widgets (draw lists) ------------------------------^
 bake tool: recipe/part/derived/fx  -> keyed cache -> packaged tables (per host profile)
```

## 3. Component catalog

| # | Component | What it does | Exists today | State |
|---|---|---|---|---|
| C1 | Shape recipes | draw one form from numbers | `ts/src/engine/artGen/`; recipe code of the handheld art tool on branch `directive/pc-harness` (`ts/tools/miyoo-art/`); library on branch `directive/shape-kit-library` | keep; add a stable recipe interface |
| C2 | Part manifest | slot, anchors, origin, sizes, z slot | `ts/src/engine/paperDoll` socket and part types; handheld `layout.json` | extract to one schema |
| C3 | Rig | joint hierarchy, sockets, draw order | `chimeraTypes.ts`, `chimeraSockets.ts`, `attachmentGraph.ts`, body plans | keep; define the rig data contract |
| C4 | Pose and track | named poses; keyframe tracks of part transforms; events | `chimeraAnimationEngine.ts` (`calculatePose`) | add track data and a pure evaluator |
| C5 | Derived layers | silhouette, tint, outline, shadow, dissolve, damage decal, afterimage | none shared | new, pure, deterministic |
| C6 | Screen effects | shake, flash, tint overlay as draw ops | layer types inside the fx module | land fx, expose as ops |
| C7 | FX | particles, rings, slashes, beams, shields, flashes | `ts/src/engine/fx` on unmerged `origin/directive/battle-effects` (`72e9f013`, 20 tests) | **land first, do not rewrite** |
| C8 | Bake tool | content-hash cache, host profiles, rotation atlas, budget report | design only; rasteriser and script on `directive/pc-harness` | build in slices |
| C9 | Health bars | bar state, chip trail, round and KO markers, name plates | none | new widget |
| C10 | Menu kit | focus list, panels, move list, tab and back rules | `ts/src/engine/ui_interpreter.tsx`, `ui_resolver.ts`; handheld layout code on `directive/pc-harness` | new widget; reuse resolver |
| C11 | Compositor | draws layers with offsets, steps, angles for one host | `hosts/core` (Rust, on `directive/pc-harness`); web paper doll renderer | per-host profile |
| C12 | Seeded random | one RNG for all of the above | `artGen/seededRandom.ts`, `engine/shared/seededRandom.ts` | pick one (decision D1, section 10) |
| C13 | Input (movement) | stick, tap-to-move, intents | handheld `Intent` enum only; per-game code | cross from another project (section 8) |

## 4. Shared-core folder layout

ADR-025 puts renderer-free TypeScript logic in `ts/src/engine/kit/`, three.js and classic-JS in
`packages/kit3d/`, native hosts in `hosts/<platform>/`. Working code stays where it is until a directive
moves it with its tests unchanged ("keep working code"); `kit/` re-exports it so consumers use one path.
The shared core owns visual data, bake tools and the web/PC canvas compositor. SC-04/05 touch shared
bake tooling, SC-08 touches the web/PC compositor, and SC-13 alone touches the handheld host's Rust
compositor and table reader.

```text
ts/src/engine/kit/visual/
  index.ts                  public API, re-exports paperDoll and fx entries
  schemas/                  *.schema.json (the public API as data), one per contract in section 5
  types.ts                  TS types generated from or checked against the schemas
  shape/ part/ rig/         recipe interface, part manifest, rig data helpers
  track/                    keyframe evaluator, events, easing
  derive/                   silhouette, tint, outline, shadow, dissolve, decal, afterimage
  bake/                     cache, key, profile loader, atlas, budget report
  compositor/               draw-list types, canvas compositor (web, pc); not the handheld Rust compositor
  widgets/                  healthbar, menu
  data/profiles/            web.yaml, pc.yaml, miyoo.yaml (host profiles)
  README.md                 how to add a part, track, effect, profile
ts/src/engine/fx/           stays; landed by slice SC-01
ts/src/engine/paperDoll/    stays; adapters added beside it
ts/tools/bake/              command line (`bake`, `bake --part`, `bake --changed`)
ts/tests/test_visual_*.ts   vitest files, one per folder above
ts/tests/golden/visual/     golden pictures and tables, with checksums
hosts/core/                 handheld host's Rust compositor reads exported tables (slice SC-13)
docs/ENGINE_KIT_PROVENANCE.md   origin record (name, version, licence, source) for every crossed or reused file
```

Naming: folders and files lower camel or lower snake as already used; schema ids
`rfd.visual.<name>/<major>`, for example `rfd.visual.part/1`. A schema change that breaks a consumer
bumps the major and ships an adapter (ADR-031, pinned versions; on branch `docs/adr-031-pinned-versions`, not yet on main).

## 5. Interface contracts between layers

Every contract is a JSON Schema in `schemas/`, loaded from YAML or JSON data (ADR-029: closed word lists,
a `schema:` line). Examples are the shapes the schemas must accept; field names are proposals until SC-02
pins them.

### Cross-cutting contracts (SC-02, SC-06, SC-07, SC-13)

- Recipe API: stable recipe id and version; validated parameters in, deterministic RGBA pixels plus pivot
  and named anchors out; no host dependencies.
- Coordinates and transforms: pixel units; origin is the top-left, x increases right and y down; pivot is
  part-local; positive rotation is clockwise; translations are pixels.
- Interpolation and events: linear unless an easing is named; evaluate purely at the requested time;
  emit an event once when advancing across its timestamp, ordered by time then declaration order.
- Packaged tables: versioned manifest plus row-major pixel payload; each asset records id, dimensions,
  pivot, pixel format and payload offset/length; profile declares pixel encoding and alpha handling.

### 5.1 Part manifest (L1 to L2)

```yaml
schema: rfd.visual.part/1
id: arm_basic
slot: arm_left
recipe: {id: arm_basic, version: 3, params: {length: 62, palette: iron}}
sizes: {s55: {w: 64, h: 90, origin: [32, 8]}, s75: {w: 88, h: 124, origin: [44, 10]}}
anchors:                 # named points in part pixels, per size or scaled from s100
  shoulder: [32, 8]
  hand: [30, 84]
  hit_point: [30, 86]
z: {slot: arm_back, order: 3}
```

### 5.2 Rig (L2)

```yaml
schema: rfd.visual.rig/1
id: biped_six
joints: [{id: chest, parent: null}, {id: head, parent: chest, socket: neck}, {id: arm_left, parent: chest, socket: shoulder_left}]
draw_order: {guard: [leg_right, arm_right, chest, head, arm_left]}   # per stance
```

### 5.3 Track (L3)

```yaml
schema: rfd.visual.track/1
id: attack_jab
duration_ms: 520          # budget: at most 700 (battle view design, section 15)
skip: {input_ignored_ms: 150, any_button_skips: true}
keys:                     # per joint; times in ms; values are transforms
  arm_right: [{t: 0, rot: 0}, {t: 120, rot: -35, ease: out}, {t: 220, rot: 70, dx: 40}, {t: 520, rot: 0}]
events: [{t: 220, id: hit, fx: move/jab_impact, anchor: target.hit_point}]
```

The evaluator is a pure function `(track, t_ms) -> {joint: transform}`; it never reads a clock.

### 5.4 Derivation recipe (L4), with cost class

```yaml
schema: rfd.visual.derive/1
id: hit_flash
from: part            # a part picture
op: silhouette        # silhouette | tint | outline | shadow | dissolve | decal | afterimage
params: {color: "#ffffff", alpha: keep}
cost: bake-only       # free | cheap | bake-only
```

| Cost class | Meaning | Where it runs |
|---|---|---|
| `free` | a draw argument (offset, flip, alpha multiply) | live on every host |
| `cheap` | a palette swap or colour-key draw; at most one extra pass | live on web and pc; on the handheld only if measured inside the 20 ms blend budget |
| `bake-only` | needs pixel work (silhouette, outline, dissolve masks, decals) | baked per part; the handheld never computes it |

### 5.5 FX manifest (L5)

```yaml
schema: rfd.visual.fx/1
id: move/jab_impact
source: ts/src/engine/fx        # the module's own effect id
anchors: [target.hit_point]
bake: {frames: 8, max_size: [128, 128], seeds: 3, layer: fx_front}
tier_caps: {q0: 12, q1: 40}     # same caps the module already tests
```

### 5.6 Host profile (L6 and the bake tool)

```yaml
schema: rfd.visual.host/1
id: miyoo
screen: {w: 640, h: 480, safe_margin: 8}
bake: {rotation_angles: 16, rows_ready: true, packed_sets: [s55, s75]}
draw: {blend_budget_us: 20000, alpha: colour_key}     # true alpha only where measured
budgets: {files: 5000000, held_bytes: 4718592}
allow_cost: [free, cheap]      # derivations the host may run live
```

`web` and `pc` profiles say `bake: none` and `allow_cost: [free, cheap]` plus canvas alpha. A profile
covers host settings and formats; each host still needs its own renderer and reader.

### 5.7 Widgets

Health bar and menu are data plus a pure step function that returns a **draw list** (rectangles, lines,
text, picture refs). The compositor draws the list; widgets never touch a host.

## 6. Build order: slices for one directive each

Each slice fits one Devin directive. All tests run through the existing
vitest gate unless stated. "Determinism" means the same input gives the same bytes, checked twice in one
test and against a stored checksum.

| ID | Slice | Scope | Inputs | Outputs | Tests | Depends | Size |
|---|---|---|---|---|---|---|---|
| SC-01 | Land the fx module | rebase `directive/battle-effects` onto main, fix drift only, merge on the gates | branch `72e9f013` | `ts/src/engine/fx` on main, preview page | its 20 tests incl. tier caps, flash limit, pure `evaluate` same seed same list | none | S |
| SC-02 | Skeleton and guards | folder, empty `index.ts`, schema loader, provenance file, private-terms guard test | this plan | `kit/visual/`, `ENGINE_KIT_PROVENANCE.md`, `test_kit_private_terms.ts` | guard fails on a planted term; schemas load; boundary test (no host import) | none | S |
| SC-03 | Derived layers v1 | silhouette, tint, outline over RGBA buffers; cost classes in data | three synthetic parts drawn by recipe | `derive/` + golden pictures | golden bytes; determinism; alpha edge cases; budget of CPU time for a 360x270 part | SC-02 | M |
| SC-04 | Bake cache skeleton | content-hash key (recipe, params, rasteriser/tool/dependency versions, host profile, output format), cache folder, `bake --part`, `--changed`, profile loader, report | SC-03 outputs | `bake/`, `ts/tools/bake/` | same recipe same key; changed recipe rebakes only dependants; clean rebuild equals cached bytes; any key input change invalidates | SC-03 | M |
| SC-05 | Rotation atlas | For each part and pose, bake N discrete rotation angles about the part pivot (default 16), output one strip per part and pose; rows-ready output; budget report | SC-04, existing rasteriser; human-approved contact sheet | atlas + manifest per part and pose | determinism; file and byte budget report; contact-sheet digest fed to the approval gate (controller writes `approved.json`, never the tool) | SC-04 | M |
| SC-06 | Part manifest and rig adapter | extract anchors and sizes from the paper doll and handheld layout into `rfd.visual.part/1` and `rfd.visual.rig/1`; validators | existing types and layout | schemas, adapter, validator | every existing part validates; round trip adapter keeps positions; no renderer change | SC-02 | S |
| SC-07 | Track evaluator and first attack | track schema, pure evaluator, events, easing; the jab as data on top of `calculatePose` | SC-06 | `track/`, `attack_jab` data | golden transform table; determinism; duration at most 700 ms; skip rules constants | SC-06 | M |
| SC-08 | Draw list and canvas compositor | shared draw-list types and web/PC canvas compositor, stance draw order | SC-06, SC-07 | `compositor/` | golden frames (png) for three poses; layer order; mirror equals flipped | SC-07 | M |
| SC-09 | Health bar widget | bar state, delayed chip trail, round and KO markers, name plate; draw list | SC-08 | `widgets/healthbar` | pure step table; golden draw lists; no per-frame blend on the handheld profile | SC-08 | S |
| SC-10 | Menu kit widget | focus list, panel, move list with cost, Inspect/Back/Quit rules; reuse resolver | SC-08 | `widgets/menu` | focus walk table; text fits 23 chars per line; golden draw lists | SC-08 | M |
| SC-11 | FX anchors and fx bake profile | anchors from part manifest; simulate, render strip, atlas, manifest | SC-01, SC-04, SC-06 | `fx` profile output | determinism over seeds; strip at most 128x128; cost is effects x frames | SC-01, 04, 06 | M |
| SC-12 | Derived layers v2 | dissolve, damage decals, afterimage, shadow; screen shake and flash ops | SC-03, SC-08 | `derive/` additions | golden; flash at most 3 per second; reduced option removes flash and shake | SC-03, 08 | M |
| SC-13 | Handheld tables and compositor | export tracks, widgets and atlases as small tables; handheld host's Rust reader and compositor consume them (one builder in `hosts/`) | SC-05, 07, 09, 10, 11; human-approved contact sheet | `hosts/core` reader, tables | host golden frames; draw time on device by the controller; held-bytes limit | SC-05..11 | L |
| SC-14 | Movement input (cross) | intent and gesture logic from another project through the crossing checklist | checklist | `kit/input/` | sanitised gesture tests, after the owner statement and sanitisation pass, pass in this repository | SC-02 | M |
| SC-15 | Second rig adapter | map the other project's rig data to `rfd.visual.rig/1` | SC-06 | adapter + parity test | same pose in, same joint positions out within a stated tolerance | SC-06 | M |
| SC-16 | Retire a duplicate | delete the old copy after both consumers pass | SC-14 or SC-15 | removal in the other project | its suite passes on the pinned shared version | SC-14/15 | S |

**First slice with visible value fastest: SC-01.** The preview page and filmstrips show hits, misses,
faints and move effects the same day, with no new design. **Then SC-03 plus SC-04** (a white hit flash
and tint on any part, cached), **SC-05** (handheld rotation), **SC-07** (the first attack animation on
screen), **SC-09** (health bars), **SC-10** (menu). SC-01 and SC-02 can run together; no two builders in
`hosts/` or in one folder at once.

Mapping to the battle view directives: directive 5 (attack animations) takes SC-04 to SC-07 behind the
existing interface; directive 6 (health bars) takes SC-08 and SC-09; directive 4 (screens) takes SC-10.
Those directives are not rewritten; each slice lands first and the directive consumes it.

## 7. Test strategy

| Test | What it proves | How |
|---|---|---|
| Determinism | same input, same bytes | every pure function and every bake is run twice and hashed; seeds are explicit |
| Golden pictures and tables | nothing drifted | stored under `ts/tests/golden/visual/` with a checksum list; an update needs a stated reason |
| Clean rebuild | the cache is not stale | rebuild from empty cache must equal the cached output (kept from the bake design) |
| Schema | contracts hold | every data file validates; a bad file names its problem |
| Boundary | layers stay apart | a test fails if a lower layer imports a higher one, or if `kit` imports a host |
| Budget | device limits | file count, bytes and held memory counted in tests; draw time measured on the device by the controller, recorded under `docs/state/`; a breach is reported, never raised |
| Approval gate | a human looked | contact sheets per size; digest written into `approved.json` only by the controller; packaging refuses a changed group |
| Narrow runs | speed | uploads run the affected tests only; the full suite runs before a merge (core rule) |

## 8. Cross-project plan (stated generically)

Another project in the studio family has an **independent rig and an independent movement control**. The
plan is to unify them into the shared core by **adapter first, then retire the duplicate**.

| Step | Action | Gate |
|---|---|---|
| 1 | Read-only comparison of the two rigs and the two movement controls; list overlap and gaps | report |
| 2 | Define the shared contract (SC-06 for rigs, SC-14 for input) from what both need | schema accepted by both |
| 3 | Adapter: the other project's data maps into the shared contract; a parity test proves the same output | SC-15 |
| 4 | Both projects consume the shared version at a **pin** (ADR-032); the other project keeps its own renderer | pin file, passing suites |
| 5 | Retire the duplicate copy in whichever project is not the winner (SC-16) | both suites green on the pin |

Rules for anything that crosses into this repository (ADR-025 checklist): the boundary is clean. A sanitisation pass (names, paths, ids, test counts and internal module names removed) runs on every crossing file and its tests before it lands; a file without both the owner's statement and the pass does not cross. Also: the
origin is recorded with the source commit; the owner has signed a licence statement for each file (owner,
permission to publish it in this repository, source commit), and the file uses a code licence allowed in
section 9; no borrowed names or numbers, no personal paths, a clean secret scan, and the
private-terms guard passes; sanitised tests pass from a clean checkout; a named consumer uses it on
arrival; files arrive as new commits; the old copy is deleted and the other project imports the shared
version at a pin. Content data (models, presets, names) never crosses with the code; only the format does,
and only after its own record.

Consumption by a private project is by a **vendor sync of a pinned folder** with a record (commit, version,
hashes), a test that re-hashes it, and a pin file; a git subtree is the fallback. Not a submodule, not an
npm git dependency (neither can take one subfolder).

## 9. Governance

| Asset | Allowed licences |
|---|---|
| Code | MIT, Apache-2.0, BSD or ISC |
| Art | CC0 or CC-BY with credit |

No share-alike, GPL or non-commercial licences.

| Topic | Rule |
|---|---|
| Who builds | Devin free models by directive, one builder per area at a time; Claude designs, reviews, decides |
| Review | a fresh subagent (Sonnet or Haiku, named) reviews work it did not build; the controller records it and applies the other gates |
| Merge | merge commit, full suite 0 failed, a verify record for the pinned head sha, no open hold |
| Origin ledger | every reused or crossed file gets a row in `docs/ENGINE_KIT_PROVENANCE.md`: name, version, licence, source, change list, source commit; third-party entries also in `docs/assets/third-party.yaml` (to create; ADR-037 names it) |
| Art rule | shapes and code only; human contact-sheet approval is required before atlas generation and any device work |
| One RNG | one seeded generator for the visual core, picked in SC-02 (candidates: `artGen/seededRandom.ts`, `engine/shared/seededRandom.ts`); goldens depend on it |
| Pins | every contract and tool version is pinned (ADR-032; ADR-031 is on its docs branch, not yet on main); a change is its own commit with the full suite |
| Protected repos | out of scope; no agents dispatched there |

## 10. Risks and decisions for the owner

| # | Risk | Handling |
|---|---|---|
| R1 | Two rigs differ in kind (2D layered pictures against a 3D figure); a forced merge breaks one | unify the data contract, not the renderer; keep each renderer |
| R2 | Rotation atlas grows with parts x poses x angles | packaged set limited to used entries; N tunable; report figures |
| R3 | Device time and memory are estimates | limits proposed; controller measures; fall back to fewer angles or hardware rotate |
| R4 | A crossed file carries an unrecorded origin | the checklist and the private-terms guard stop it; the source record is checked before copying |
| R5 | Golden bytes break when the RNG or rasteriser changes | one pinned RNG; every cache key includes rasteriser/tool/dependency versions, host profile and output format |
| R6 | Slices stall behind the unmerged fx branch | SC-01 first; its tests already exist |
| R7 | Too many builders in `hosts/` | SC-13 is the only slice there; one builder |

| # | Decision for the owner | Recommendation |
|---|---|---|
| D1 | Which RNG is the one | the `artGen` mulberry32, already tested and used by the paper doll (ADR-019) |
| D2 | Rig winner for 2D hosts | the paper doll rig; the other project keeps its 3D renderer and adopts only the data contract |
| D3 | Particle winner for the shared core | the fx module (pure, bakeable, tested); the other project keeps its own 3D particle path |
| D4 | Rotation default for the handheld | atlas, 16 angles |
| D5 | Where the movement input crosses | a small `kit/input/` folder after the checklist |
| D6 | Consumption mechanism for the private project | vendor sync with a pin record |

## 11. What we deliberately do not build

| Not built | Why |
|---|---|
| A new repository for any of this | owner rule; folders in this repository |
| A general scene graph or game engine | out of scope; hosts and rules stay as ADR-025 says |
| Per-attack art | an attack is data; art is baked per part |
| Skeletal mesh or 3D character animation in the 2D core | the 3D kit has its own folder |
| AI-generated or imported art, or a cloud bake service | owner rule; local and deterministic |
| Runtime CPU effects on the handheld beyond the measured budget | bake or leave it out |
| A visual editor in the first release | data files and a preview page are enough |
| Network movement prediction in this plan | a different problem; separate design if multiplayer needs it |
| Merging every older demo's renderer | ADR-033 stages apply; one project at a time, slowly |
| Story or character content of any game | this plan is mechanism only |

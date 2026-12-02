# Studio bake tool: one reusable pipeline from shape recipes to host-ready art

Status: **Draft**. Documents only; nothing here is queued or built.
Date: December 1, 2026. Prompted by the owner's question about attack animation art: "So we need frames
of every attack for every possible part to use that attack? How do we make pre-baking faster and
cheaper, and plan a reusable Tool for needs like this?"

## 1. Answer

No. An attack is data (keyframe tracks of part transforms plus fx events). Art is baked per part, not
per attack, so cost is parts x poses x angles and does not grow with the number of attacks. The same
tool serves any later need (sizes, stances, atlases, other hosts). It is a folder in the Studio shared
core (ADR-014), not a new repository.

## 2. The layers

| Layer | What it holds | Exists today |
|---|---|---|
| Shape recipe | code that draws one shape or part, with parameters | `ts/tools/miyoo-art/` (shapes, parts, poses) |
| Part | a slot plus anchors (joints, origin) | `ts/src/engine/paperDoll` part and socket types |
| Rig | slots plus a joint hierarchy | `chimeraTypes.ts` and body plans; a second character rig exists in another project and should be unified into the shared core later |
| Pose and track data | named poses; keyframe tracks of part transforms | `chimeraAnimationEngine.ts` (pose angles, anticipation and snap per brand) |
| FX | particles, rings, slashes, flashes, shake as draw lists | `ts/src/engine/fx` on the unmerged branch `origin/directive/battle-effects` (`72e9f013`); land it first, do not rewrite it |
| Compositor | shared web/PC canvas draws layers; handheld keeps its Rust compositor | web paper doll renderer (`SC-08`); `hosts/core` reader/compositor (`SC-13`) |

Each layer reads only the one above it, so any layer can be replaced or reused alone.

| Asset | Allowed licences |
|---|---|
| Code | MIT, Apache-2.0, BSD or ISC |
| Art | CC0 or CC-BY with credit |

No share-alike, GPL or non-commercial licences.

## 3. What the bake tool does

1. **Content-hash cache.** Output key = hash of source recipe, parameters, rasteriser/tool/dependency
   versions, host profile and output format. An unchanged part is never baked again; a changed input
   rebakes only its dependants. The cache is a folder of keyed files, safe to delete.
2. **Approval gate stays.** A human must review the contact sheet before atlas generation and any device
   work. The existing `hosts/miyoo/sprites/approved.json` checksums remain the gate for anything packaged;
   the tool never writes them. Procedural shapes only: no AI-generated art.
3. **Host profiles.** A profile says what a host needs: `web` and `pc` = no bake, live transforms;
    `miyoo` = rotation atlas at N angles plus a rows-ready format (opaque rows for row copy). A profile
    covers host settings and formats; each host still needs its own renderer and reader.
4. **Incremental and on demand.** `bake --part head_iron` bakes only that part and its dependants;
   `bake --changed` uses the cache to find them.
5. **Parallel.** Independent parts bake in parallel runs of the existing docker rasterizer
   (`hosts/miyoo/tools/rasterize`, driven by `hosts/miyoo/scripts/sprites.ps1`), one batch per part.
6. **Report, not hide.** A budget breach (files, bytes) is reported, never silently raised.

## 4. Rotation choice for the Miyoo profile

For each part and pose, bake N discrete rotation angles about the part's pivot and output one strip per
part and pose. The same definition applies to every host profile that requests an atlas.

| Option | Cost | Status |
|---|---|---|
| (a) atlas, default N = 16 | parts x poses x N pictures, linear and independent of attack count | default |
| (b) hardware blit and rotate (`/dev/mi_gfx`, `hosts/miyoo/PERFORMANCE.md`) | none in art; dynamic build, unverified | fallback |
| (c) runtime CPU transform | measured against the 20 ms blend budget | fallback |

With 13 layers and 3 poses (39 files) and N = 16, a full atlas is about 624 pictures before the battle
sizes; the packaged set is limited to what the game uses (design section 11), and N is lowered if the
size limit in design 10.1 would be passed.

## 4a. Effects as baked overlays (`fx` profile)

Effects and particles are baked overlay layers placed above a part or figure at per-part anchors (hit
point, hand, weapon tip), in z slots `fx_back` and `fx_front`. The `fx` profile does: simulate (the
seeded fx module, 3 to 4 seeds per effect) -> render a short frame strip (at most 128x128) -> atlas
plus manifest (anchor offsets, frame counts, timings), keyed by the content-hash cache. Cost is effect
types x frames, never parts x attacks. Web and PC simulate live from the same module and seed. On the
device, binary transparency uses colour-key row copies; true alpha only where soft edges need it,
measured against the 20 ms blend budget. Recolour by palette tables per element, not baked variants;
mirror by row-reverse; direction by a few baked angles. A hit flash is a baked white silhouette of each
part's own alpha (12 parts x 3 poses), or a palette swap at draw if size bites. All of this depends on
landing the unmerged battle-effects module first.

## 5. Build order

Follow the plan's slice order: SC-01 land fx; SC-02 skeleton and guards; SC-03 derived layers v1; SC-04
bake cache; SC-05 rotation atlas; SC-06 part manifest and rig adapter; SC-07 track evaluator and first
attack; SC-08 shared draw lists and web/PC canvas compositor; SC-09 health bar; SC-10 menu; SC-11 FX
anchors and bake profile; SC-12 derived layers v2; SC-13 handheld tables and its Rust compositor/reader;
SC-14 movement input; SC-15 second rig adapter; SC-16 retire a duplicate.

The shared core owns visual data and tools plus the web/PC canvas compositor. The handheld host keeps its
own Rust compositor and reader: SC-08 touches web/PC; SC-13 touches the handheld host.

Contracts used by those slices:

- Recipe API: stable recipe id and version; validated parameters in, deterministic RGBA pixels plus pivot
  and named anchors out; no host dependencies.
- Coordinates and transforms: pixel units; top-left origin, x right and y down; part-local pivot; positive
  rotation clockwise; translations in pixels.
- Interpolation and events: linear unless easing is named; pure evaluation at requested time; emit once
  when advancing across an event timestamp, ordered by time then declaration order.
- Packaged tables: versioned manifest plus row-major pixel payload; each asset records id, dimensions,
  pivot, pixel format and payload offset/length; profile declares encoding and alpha handling.

## 6. Risks

| Risk | Handling |
|---|---|
| Atlas files grow with parts and poses | packaged set limited to used entries; N tunable; report figures |
| Cache gives a stale picture | key includes rasteriser/tool/dependency versions, host profile and output format; a clean rebuild check stays in the tests |
| Another rig differs in shape | unify later behind the Rig layer; nothing is merged until it earns its place |

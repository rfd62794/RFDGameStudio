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
| Compositor | draws layers with offsets, steps and angles for one host | `hosts/core` (rows copied) and the web paper doll renderer |

Each layer reads only the one above it, so any layer can be replaced or reused alone.

## 3. What the bake tool does

1. **Content-hash cache.** Output key = hash of (source recipe, parameters, tool version). An unchanged
   part is never baked again; a changed recipe rebakes only its own outputs. The cache is a folder of
   keyed files, safe to delete.
2. **Approval gate stays.** The existing `hosts/miyoo/sprites/approved.json` checksums remain the gate
   for anything packaged; the tool never writes them. Procedural shapes only: no AI-generated art, so no
   generation cost and nothing to license.
3. **Host profiles.** A profile says what a host needs: `web` and `pc` = no bake, live transforms;
   `miyoo` = rotation atlas at N angles plus a rows-ready format (opaque rows for row copy); a future
   host is another profile file, not new code.
4. **Incremental and on demand.** `bake --part head_iron` bakes only that part and its dependants;
   `bake --changed` uses the cache to find them.
5. **Parallel.** Independent parts bake in parallel runs of the existing docker rasterizer
   (`hosts/miyoo/tools/rasterize`, driven by `hosts/miyoo/scripts/sprites.ps1`), one batch per part.
6. **Report, not hide.** A budget breach (files, bytes) is reported, never silently raised.

## 4. Rotation choice for the Miyoo profile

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

1. Land the fx branch. 2. Directive 5 (attack data and tables) with the atlas step behind the interface
above. 3. Move the interface into the shared core folder and add the cache. 4. Add the web profile.
5. Unify other rigs later, one at a time, without changing any host.

## 6. Risks

| Risk | Handling |
|---|---|
| Atlas files grow with parts and poses | packaged set limited to used entries; N tunable; report figures |
| Cache gives a stale picture | key includes tool version; a clean rebuild check stays in the tests |
| Another rig differs in shape | unify later behind the Rig layer; nothing is merged until it earns its place |

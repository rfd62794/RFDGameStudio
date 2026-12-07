# rpgCore: map of its rendering methods

Read-only study of the full history of the retired project rpgCore (3630 commits, 2026-02-05 to 2026-09-13; final
`main` is `829c0989`). Dated 2026-11-30. Nothing was checked out, run, imported, built or installed. Every "state" below
is a judgement from reading source. See "Limits" at the end.

## 1. Short answer

- rpgCore went through five rendering eras: terminal text, text-cell "pixels", 160x144 Tkinter "handheld" renderers,
  a short spell of particles, scaling layers and a Godot bridge, then pygame apps that mostly draw shapes directly.
- No shared render protocol ever won. At least eight were written. The apps in the last era largely bypass them.
- Very little is worth porting as code. The useful material is a handful of small ideas for hit feedback, floating text,
  text reveal, location backdrops and face and part variety.
- The studio is already ahead on sprites, paper dolls, effects and animation. Effects (`ts/src/engine/fx`) and animation
  (`ts/src/engine/anim`) are on feature branches, not on `main`, and I found no Rust player for their baked output in the
  handheld host.
- Two things to know before reusing or publishing the old history: a third-party art pack is still in it (section 7), and
  several final-snapshot render paths are broken even where they look finished.

## 2. How to read the references

- `ref:path` works with `git show ref:path` in the rpgCore history. `main` means `829c0989`.
- Most old files were copied through `src/` then `src/rpg_core/` then `src/dgt_engine/`. The `4cdffa8a` references are
  the last commit before that move, where the old import paths still match the folder layout. This does not show they ran.
- Dates are first appearance and last substantive period. Pure folder moves are noted where they matter.
- State: **complete** (reads as a whole working path), **partial**, **stub** (shape only, draws nothing or placeholder),
  **broken** (the source shows a certain or near-certain failure).
- `studio:` paths are in the current studio repository.

## 3. How the families relate

```
ERA 1  Terminal text (02-05 to 02-07)
  Rich REPL --> dashboard panels --> StaticCanvas (fixed grid, Rich Live)
                    |                        |
          ASCII raycaster, isometric         +--> RenderPassRegistry
          shape avatars, billboards                 |- pixel viewport --------+
                                                    |- braille radar          |
                                                    |- vitals bars            |
                                                    '- geometric profile      |
                                                          ^                   |
ERA 2  Text-cell pixels (02-07)                           |                   v
  PixelRenderer (half-block chars) <-- sprite registry, composite sprite factory
        ^
        '-- VirtualPPU <-- TileBank, Metasprite, animator, palettes
                              '--> Tkinter adapters

ERA 3  160x144 on Tkinter (02-07 to 02-13)
  GraphicsEngine (layers) --> native Tk PPU --> dithered / two-layer PPU + clutter
  SimplePPU (vector lines), vector ships, ship compositor
  RenderPacket --> Dispatcher --> Terminal body | Cockpit body | PPU body
  UnifiedPPU (five strategies) --> side panels (CRT terminal, gauges)

ERA 4  Effects, scaling, outside engines (02-12 to 02-21)
  particle systems | logical viewport, scale buckets, pygame shim (draw calls -> packets)
  bridges: pygame | terminal | Godot (TCP + JSON --> C#)

ERA 5  pygame apps (02-21 to 03-03)
  shared/rendering: RenderAdapter --> PyGameRenderer --> LayerCompositor, sprite cache, fonts   (used by tests only)
  SovereignSurface (virtual resolution, used by tests only)    RenderPipeline (one scene)
  apps draw directly: slime renderer, garden renderer, race, tower defense, dialogue, dice
```

Protocols that existed side by side: `RenderPassRegistry`, `RenderPacket` with `DisplayBody`, `RenderingStrategy`,
the side-panel `RenderProtocol`, `RenderAdapter` (lists of entity dictionaries), `RenderPipeline` (draw callbacks),
the pygame shim's packet dictionaries and the Godot data objects. `main:docs/world/PHASES/RENDERING_AUDIT.md` is the
project's own survey (02-21) and counts five ways of rendering at that date.

## 4. Catalogue

### A. Terminal text

**A1. Rich console game loop and panels**
- Drew: story text, status tables and panels. A Sense, Input, Resolve, Update loop printing through Rich.
- Files: `4cdffa8a:src/game_loop.py`, `4cdffa8a:src/views/terminal_view.py`,
  `main:archive/rendering_donors/terminal/terminal.py`.
- Dates: 02-05 (`05035a70`) to 02-13; donor copy filed 02-21. Needs: rich, loguru.
- State: partial. The donor reads as a whole adapter; the final `dgt_engine` copies keep older import paths.
- Used by: the first text RPG. Studio: none found.

**A2. StaticCanvas and zone dashboard**
- Drew: a fixed-layout terminal screen (viewport, vitals, inventory, goals, dialogue) refreshed in place to stop flicker.
- Files: `4cdffa8a:src/ui/static_canvas.py`, `4cdffa8a:src/ui/components/dashboard_ui.py`.
- Dates: 02-06 (`b4315c07`) to 02-13. Needs: rich Live, the A3 passes.
- State: partial. Starts with hard-coded vital values; depends on passes with faults.
- Used by: the same RPG (`run_game.py`). Studio: none found.

**A3. Render passes: pixel viewport, braille radar, ANSI vitals, geometric profile**
- Drew: one technique per screen zone. Coloured half-block map, a Unicode braille minimap, block-character bars, and
  line-art shapes or a character silhouette. A registry orders and runs them and replaces a failed pass with an error tag.
- Files: `4cdffa8a:src/ui/render_passes/` (`__init__.py`, `pixel_viewport.py`, `braille_radar.py`, `ansi_vitals.py`,
  `geometric_profile.py`).
- Dates: 02-07 (`ec41abb6`, `cca774cc`). Needs: Unicode, ANSI colour, world data.
- State: partial; radar broken. A braille cell is 2 dots wide by 4 tall, but the code uses 4 by 2 with a mismatched dot
  table, so dots land in the wrong places. Its guards are hard-coded positions.
- Studio: none found. A pass registry with per-zone error fallback is a sound idea, nothing more.

**A4. "ASCII Doom" raycaster**
- Drew: a first-person view in characters, one ray per column, stepping until a wall, with distance shade characters and
  threat marks.
- Files: `4cdffa8a:src/ui/renderer_3d.py`, `raycasting_engine.py`, `raycasting_types.py`, `character_renderer.py`,
  `raycasting_profiler.py`.
- Dates: 02-06 (`fb5d9aba`) to 02-13. Needs: world chunk database.
- State: broken as 3D. Wall height never depends on distance, so there is no perspective (also true at `4b561d0a`). The
  final version also adds a field of view in radians to a heading in degrees, giving about one degree of view. Entity and
  item lookups return nothing.
- Used by: the text RPG's "doom" view mode. Studio: none found. Leave.

**A5. Isometric text view, shape avatars, billboards**
- Drew: a diamond tile map in characters (screen x = (wx - wy) * 2, screen y = wx + wy), depth sorted. Character stats
  chose circle, square, triangle, diamond, cross or star avatars, with less detail further away.
- Files: `4cdffa8a:src/ui/iso_renderer.py`, `shape_avatar.py`, `sprite_billboard.py`.
- Dates: 02-06 (`158cd937`, `ec3c42da`) to 02-13.
- State: broken. The buffer is built columns-first and written rows-first; out-of-range writes are swallowed, so part of
  the view is dropped. Multi-line avatar text goes into a single cell.
- Studio: none found. The "stats choose the silhouette" table is a small design idea.

### B. Text-cell pixels and the virtual PPU

**B1. Half-block pixel renderer and sprite registry**
- Drew: an 80x48 pixel grid into 80x24 characters using upper and lower half blocks, 6-level ANSI colour, line and
  rectangle drawing, timed sprite frames, small 3x3 and 5x5 character patterns coloured by faction.
- Files: `4cdffa8a:src/engines/graphics/pixel_renderer.py`, `4cdffa8a:src/ui/sprite_registry.py`,
  `main:src/game_engine/systems/graphics/pixel_renderer.py` (rewrite).
- Dates: 02-07 (`0179908b`) to 02-21.
- State: partial. The grid and sprites read as complete, but when the two halves of a cell differ only the upper colour is
  written, so the lower pixel's colour is lost.
- Used by: A3, B3, terminal bridge. Studio: not needed.

**B2. Composite sprite factory ("paper doll" in text)**
- Drew: a character from head, body, feet, held-item and accessory layers with anchor points, a one-row breathing frame,
  drop shadow and a stealth dither.
- Files: `4cdffa8a:src/ui/sprite_factory.py`; shown by `geometric_profile.py`.
- Dates: 02-07 (`ad0eb6c0`) to 02-13.
- State: partial. Templates give 0-255 colours to a pixel type that clamps at 5, so colour output turns white; the profile
  pass shows only shade characters.
- Studio: `studio:hosts/core/src/sprites.rs` (branch `directive/scrapyard-pocket-play`), `studio:ts/src/engine/paperDoll/`.
  Both are well ahead.

**B3. Virtual PPU: tile bank, metasprites, animator, palettes**
- Drew: a Game Boy-like frame in three layers (tile background, up to 40 sprites, text window) with 8x8 tiles, 16x16
  characters built from four tiles, frame-offset animation per state, mood palettes and offset shadows.
- Files: `f8e33bae:src/ui/virtual_ppu.py` (last version whose methods match), `4cdffa8a:src/engines/graphics/tile_bank.py`,
  `4cdffa8a:src/models/metasprite.py`, `4cdffa8a:src/logic/animator.py`, `4cdffa8a:src/ui/palette_manager.py`,
  `main:src/game_engine/systems/graphics/tile_bank.py` (cleaner RGB rewrite with animated tiles).
- Dates: 02-07 (`df7782bf`, `3bb4308f`) to 02-13; rewrite 02-21.
- State: broken at `main`. `render_frame` calls two methods that no longer exist (since `dac8701e`/`68a678fb`). The
  character tile keys the metasprite asks for are not in the tile bank, so characters come out blank. Tiles use 0-255
  colour against the 0-5 pixel type. The palette manager is created but the render path does not apply it.
- Used by: pixel viewport pass, a "Game Boy parity" demo. Studio: no tile PPU; none needed.

**B4. Tkinter adapters for B3**
- Drew: the metasprites and tiles as scaled rectangles in a desktop window, with dialogue and vitals.
- Files: `4cdffa8a:src/ui/adapters/tk_metasprite.py`, `gameboy_parity.py`.
- Dates: 02-07 (`4f06214c`, `866b159e`). State: partial (outline read only). Studio: not needed.

### C. 160x144 renderers on Tkinter

**C1. GraphicsEngine, 160x144 layered frame**
- Drew: background, terrain, entity, effect and UI layers of palette indexes, composited per pixel to four shades.
- Files: `main:archive/superseded_v1/ppu_variants/graphics_ppu.py`.
- Dates: 02-07 to 02-10. State: partial; tile banks are generated placeholders and layers draw test patterns.
- Studio: not needed.

**C2. Native Tkinter PPU**
- Drew: procedural 8x8 PhotoImage sprites zoomed 4x as canvas items moved by coordinates; overworld and side-view combat
  modes with HP bars, a lunge offset table (0, 2, 5, 2, 0 pixels) and a flash colour sequence between modes.
- Files: `9f288683:src/graphics/ppu_tk_native.py` (has the combat methods),
  `main:archive/superseded_v1/ppu_variants/ppu_tk_native.py` (final copy, combat methods gone),
  `.../ppu_modes.py` (lunge, flash and layout data), `.../ppu_tk.py` (layer-buffer variant),
  procedural effect sprites `e5c45207:src/utils/asset_loader.py`.
- Dates: 02-07 (`c3e50369`) to 02-08; filed 02-10. Needs: tkinter, sometimes Pillow.
- State: partial. Used by: forest gate battle, autonomous "movie" viewer, 60-second survival game.
- Studio: `studio:ts/src/engine/anim` and `fx` cover lunge and flash better.

**C3. Dithered two-layer PPU, clutter, character sprites, story scroll**
- Drew: 4x4 two-colour dither tables per material, shadows, sway, a separate HUD layer, scattered grass, rocks, pebbles,
  leaves and petals, 16x16 animated characters, fading story messages.
- Files: `.../ppu_variants/ppu_tk_native_enhanced.py`, `enhanced_ppu_dual_layer.py`,
  `4cdffa8a:src/graphics/environmental_polish.py`, `character_sprites.py`, `4cdffa8a:src/ui/narrative_scroll.py`.
- Dates: 02-07 (`cc1873cb`, `197c9b1d`, `31195d32`, `41b2da08`).
- State: partial. The comments say Bayer dithering but the tables are hand-made patterns. Dither is one canvas rectangle
  per cell. The message fade returns the colour unchanged.
- Used by: "Glade of Trials" demos. Studio: `studio:hosts/miyoo/scripts/title_art.py` already does its own dithered art.

**C4. SimplePPU and survival game**
- Drew: a vector ship, asteroids, portal and HUD straight to a 160x144 canvas, ghost copies across wrapped edges, trails.
- Files: `main:archive/superseded_v1/ppu_variants/simple_ppu.py`, `.../survival_variants/survival_game_simple.py`,
  `main:archive/legacy_root_2026/scripts/launch_miyoo.py`.
- Dates: 02-08 (`c807286f`). State: partial. The handheld launcher builds on Tkinter; I found no evidence it ran on a device.
- Studio: `studio:hosts/` is a different and real handheld host.

**C5. Asteroids software framebuffer**
- Drew: into a byte array: Bresenham lines, midpoint circles, alpha mixing, wrap ghosts, energy dimming; frame-timed
  sprite animation (idle, damage flicker, fade).
- Files: `main:src/apps/space/asteroids_strategy.py`, `4cdffa8a:src/engines/body/animation.py`.
- Dates: 02-08 (`59645599`, `300fcfb7`) to 02-13.
- State: partial. Line and circle code read correctly; the ghost sprite copy writes every byte on one row.
- Studio: the Rust canvas has lines and blending but, in the file read, no circle fill or polygon fill. Port nothing;
  these are textbook algorithms.

**C6. Tri-modal display: packets, dispatcher, CRT terminal, cockpit**
- Drew: one data packet to a Rich terminal, a Tk gauge dashboard or a PPU; the "phosphor" view added scanlines,
  afterglow, typewriter text and low-energy flicker.
- Files: `4cdffa8a:src/body/` and `src/engines/body/` (dispatcher, terminal, cockpit),
  `4cdffa8a:src/ui/phosphor_terminal.py`, `font_manager.py`, `4cdffa8a:src/interface/renderers/glass_cockpit.py`,
  `main:archive/superseded_v1/body_legacy/`.
- Dates: 02-08 (`1979af63`, `6a70b7bb`) to 02-13.
- State: partial. The CRT view draws Courier canvas text items; the bitmap font atlases are managed separately.
- Studio: none found. Typewriter timing is covered by candidate 3.

**C7. UnifiedPPU with five strategies**
- Meant to draw: handheld, CRT, Game Boy, two-layer and "burn-in" modes behind one interface, centred with side panels.
- Files: `4cdffa8a:src/engines/body/unified_ppu.py`.
- Dates: 02-08 to 02-13. State: stub. Most strategy draw methods report success without drawing; scaling and compositing
  return their input. Treat the "consolidation" and device claims in commit messages as unproven.

**C8. Viewport and cinematic helpers**
- Camera that eases toward a focus and zoom, a playback HUD, a movie event sequencer, a pygame "hardware burn" shake.
- Files: `4cdffa8a:src/ui/cinematic_camera.py`, `director_hud.py`,
  `main:src/dgt_engine/systems/body/cinematics/movie_engine.py`,
  `f1f17e1b:src/dgt_core/view/graphics/ppu/hardware_burn_ppu.py` (deleted 02-08).
- Dates: 02-07 to 02-13. State: partial (outlines read). Easing a camera by a fraction per frame is the only keepable idea.

### D. Vector ships and modular layers

**D1. Vector ship renderer**
- Drew: ship classes as rotating triangle sets and polygons, shot tracers, exhaust dots, on a Tk canvas.
- Files: `4cdffa8a:src/engines/body/ppu_vector.py`, `ship_renderer.py`.
- Dates: 02-07 (`711cdbe6`) to 02-13. State: partial, plausible. Used by: fleet skirmish and space battle demos.
- Studio: `studio:ts/src/engine/artGen/shapes.ts`.

**D2. Ship compositor and component renderer**
- Built: frame, engine and weapon layers with position, tint, scale, rotation and damage alpha from a genome; effect layers.
- Files: `4cdffa8a:src/engines/body/ship_compositor.py`, `component_renderer.py`.
- Dates: 02-07 (`995e861c`) to 02-13. State: stub for drawing. The compositor produces data; the sprite draw method
  only contains empty branches. Studio: paper doll covers it.

### E. Effects

**E1. PPU extensions: particles, shake, flash, fade**
- Files: `main:archive/superseded_v1/ppu_variants/ppu_extensions.py`. Dates: 02-07 to 02-08.
- State: stub for output. Particles move but are not drawn; shake offsets are computed and dropped; flash and fade are
  empty.

**E2. Pooled particle system, presets, exhaust trails**
- Pooled particles with emitters, colour fade over life, gravity; presets for explosion, smoke, spark, fire, dust, frost,
  rain and others.
- Files: `main:src/game_engine/systems/graphics/fx/` (`fx_system.py`, `particle_effects.py`, `exhaust_system.py`);
  earlier `4cdffa8a:src/engines/graphics/fx/`.
- Dates: 02-07 to 02-21 (rewrite `4c68c735`, 02-13).
- State: partial. Data only, no drawing. The update applies gravity from whatever emitter the previous loop left behind,
  and fails if particles remain after the last emitter is removed.
- Studio: `studio:ts/src/engine/fx` (branch `directive/battle-effects`) is better: pure function of time, seeded, capped
  per tier, flash limits, reduced-motion option, baked integer frames. Leave E2.

**E3. Small pygame effects inside apps** (the useful ones)
- Full-screen flash whose alpha falls over 0.2 s: `main:src/shared/engine/scene_templates/combat_scene.py`.
- Screen shake by re-blitting the frame at a random offset, speed lines, jump shadow, squash and stretch:
  `main:src/apps/slime_breeder/scenes/race_scene.py` (shake is only triggered at the race countdown).
- Floating "+2 gold" text that rises and fades with a text shadow:
  `main:src/apps/slime_breeder/ui/scene_garden.py`.
- Expanding impact ring: `Explosion` in `main:src/apps/space/tournament_mode.py`.
- Dates: 02-12 to 03-03. State: see I-entries; the combat and garden scenes that host the first and third are broken at
  `main`, though the effect code itself is short and clear.

### F. Asset and image pipeline

**F1. Sprite sheet cutter, ingestors, processors, exporter, palette extractor**
- Cut sheets on a grid in a Tk window, guessed object types from colour, wrote PNG plus YAML, extracted 4-colour palettes.
- Files: `f1f17e1b:src/dgt_core/utils/sheet_cutter.py`, `main:src/dgt_engine/tools/` (`asset_exporter.py`,
  `palette_extractor.py`, `image_processor.py`),
  `main:src/dgt_engine/systems/body/pipeline/sprite_sheet_importer.py`.
- Dates: 02-07 (`6a2166e1`) to 02-13. Needs: tkinter, Pillow, numpy. State: partial (outlines read). Tied to the
  third-party pack in section 7.

**F2. Rust sprite scanner**
- Analysed RGBA sprites (bounds, colour classes, material guess) as a Python extension.
- Files: `855df05c:dgt_harvest_rust/src/lib.rs`, `main:archive/legacy_refactor_2026/dgt_harvest_rust/src/`.
- Dates: 02-07. State: partial; one measure is a fixed placeholder. Not a renderer.

**F3. Design lab, dithering engine, fabricator, map editor, binary baker**
- Made 8x8 dither and template tiles, procedural sprites from material data, previewed and edited maps.
- Files: `main:src/dgt_engine/tools/` (`design_lab.py`, `dithering_engine.py`, `cartographer.py`),
  `main:src/dgt_engine/assets/fabricator_tkinter.py`.
- Dates: 02-07 (`e7cb4e5a`, `79069938`). State: partial. The dither engine is a small pure function (2x2 patterns,
  lighten and darken).

**F4. UI review screenshots**
- Rendered a named scene with mock data and saved a PNG.
- Files: `main:src/tools/ui_reviewer/`. Dates: 02-27 (`cdfce453`) to 03-03. State: partial (depends on scene APIs that
  later changed). Studio: `to_png` in `studio:hosts/core/src/render.rs` and `studio:hosts/pc/tests/golden.rs`.

### G. Resolution scaling

**G1. SovereignSurface**: draw at a fixed low size, scale to the window (non-integer, aspect not preserved).
`main:src/shared/rendering/sovereign_surface.py`, 02-21. Complete; only tests use it. Studio: the PC host's scale option.

**G2. Logical viewport, adaptive renderer, level of detail, scale buckets**: 1000x1000 logical coordinates, "retro" and
"HD" profiles, fields hidden at small sizes. `main:src/dgt_engine/dgt_core/engines/viewport/`,
`.../dgt_core/rendering/lod_manager.py`, `main:src/dgt_engine/systems/kernel/viewport_manager.py`, 02-08 to 02-13.
Partial. Idea only: choose what to show by screen size.

**G3. pygame shim**: imitated `pygame.draw` and recorded packets. `main:archive/rendering_donors/pygame_shim/pygame_shim.py`,
02-13 to 02-21. Partial; its test is archived. The studio already separates screen data from hosts.

**G4. Turtle viewport**: text frame and placeholder sprite data.
`main:src/apps/tycoon/rendering/turtle_renderer.py`, 02-13. Stub-like, and the app's imports do not resolve.

### H. Outside engines and bridges

**H1. Godot 4 C# front end**: Python sent entities, particles and HUD as JSON over TCP (port 9001) to a C# server that drew
circles, polygons, lines and text. `main:archive/rendering_donors/godot/` (bridge and C# project),
`main:src/game_engine/systems/graphics/godot_render_system.py`. 02-14 (`ca79f603`) to 02-21. Partial; reads as a whole
design, build not verified. Used by: an evolving-AI asteroids demo. Leave.

**H2. pygame and terminal bridges**: same entity list drawn as pygame shapes or half-block text.
`main:src/game_engine/engines/pygame_bridge.py`, `main:archive/rendering_donors/terminal/terminal_bridge.py`.
02-14 to 03-03. Partial.

### I. pygame era

**I1. Arcade space apps**: rotating shapes on a low-resolution surface scaled up, AI debug lines, explosions.
`main:src/apps/space/`, `main:src/apps/asteroids/`, `main:src/apps/interface/`. 02-12 to 03-03. The newer asteroids app
has its own loop; the earlier survey found many unresolved imports in `apps/space`.

**I2. Shared rendering stack**: `RenderAdapter`, `PyGameRenderer` (circle, triangle, rect, line, arc, ellipse, text,
sprite by dictionary), four-layer `LayerCompositor`, cached `SpriteLoader`, `FontManager`.
`main:src/shared/rendering/`. 02-21 (`e3e314b4`) to 03-03. Complete but, apart from the font manager, used only by tests.
It swaps behaviour when it detects a test run. Studio: copied to `studio:renderers/pygame/shared/`.

**I3. RenderPipeline**: scenes submit draw callbacks with a layer and order; execution sorts them.
`main:src/shared/engine/render_pipeline.py`; last scene manager that defines the host attribute:
`ff8d4255:src/shared/engine/scene_manager.py`. 03-01 to 03-03.
Broken at `main`: `266e90b6` removed the `pipeline` attribute, but the garden scene still reads it, so by static reading
its first draw raises an error. This is stricter than the earlier snapshot survey, which treated the garden as reachable.

**I4. Slime renderer (procedural creature)**: five body shapes, four patterns, accessories, eyes, breathing pulse,
culture-driven wobble, tier colour effects, team ring, stage dot.
`main:src/shared/rendering/slime_renderer.py`. 02-23 (`00527bed`) to 03-01. Partial: the "inner gradient" is painted over by
the body shape; the faded "dispatched" copy draws at screen coordinates onto a small temporary surface; the race scene's
radius override has no effect. Used by: garden, dungeon, race, breeding, main menu. Design source:
`main:docs/world/GDD/VISUAL_EXPRESSION_SPECIFICATION.md` (also covers expressions, which I did not find in this renderer).

**I5. Garden renderer (procedural location)**: nested zones with soft edges, seeded rocks and plants, swaying plants,
shimmering water, a wrecked ship with steam. `main:src/shared/rendering/garden_renderer.py`. 03-01 (`9df35d6b`). Partial:
the seed uses Python's string hash, which normally differs between runs; cached rocks are offset twice; water position
jitters randomly every frame.

**I6. Widgets and scene screens**: theme and spec tokens, hub, selection, arena and overlay layouts, wrapped labels,
typewriter text windows, staggered fading cards, profile and stats panels, carousel, combat template, tower defense grid.
`main:src/shared/ui/`, `main:src/apps/last_appointment/ui/`, `main:src/shared/engine/scene_templates/`. 02-22 to 03-03.
Mixed. At `main` the combat template lacks the required `tick` method, so the dungeon combat scene cannot be created. The
dialogue scene's input handler is an empty method (real input is in one the manager never calls), its timer expects
milliseconds but receives seconds, and its enter method does not accept what the manager passes. Its vignette writes the
whole screen pixel by pixel in Python on each brightness change.

**I7. Slime Clan drawing**: territory grid, node map with label collision nudging, 3v3 battle screens, a one-function
scalable slime face; shape and hat shown as text tags. `main:src/apps/slime_clan/`. 02-21 to 03-03. Partial: some files
run their own loops; the packaged app uses a removed API.

**I8. Race camera, minimap, HUD**: camera that eases to frame the pack, horizontal zoom, terrain blocks, lap lines.
`main:src/shared/racing/` (`race_camera.py`, `minimap.py`, `race_hud.py`), race scene. 02-27 to 03-03. Camera maths complete;
the scene's enter method does not match the final manager.

**I9. Animated dice**: seven die shapes as polygons, states fast, decelerate (four decoy faces), land with bounce, settle
with glow; shake, squash, shadow, critical and fumble labels. `main:src/shared/ui/dice_visualizer.py`, prototype
`main:demos/dice_roller_v2.py`, spec `main:docs/engine/SDD/DICE_VISUALIZER.md`. 03-03 (`e449e467`). Complete and the cleanest
visual unit found; only its test imports the shared version. Hover highlight never shows (reset on every tick).
Studio: no dice animation found in the folders searched.

**I10. Standalone demos**: cellular territory games and slime soccer drawn with grid cells, polygons and circles.
`main:demos/`. 03-03. Complete-looking, self-contained.

### Not found anywhere

No web page, HTML canvas, web dashboard, shader, SVG art (one engine icon aside), animated image export, matplotlib,
sprite parallax layers or a Rust game renderer. Image output was PNG only (screenshots, sprite tools).

## 5. Studio comparison

| Need | Studio today | Gap |
|---|---|---|
| Paper-doll parts | `hosts/core/src/sprites.rs` (layers, mirror, broken grey), `ts/src/engine/paperDoll/` | None from rpgCore |
| Hit effects, particles | `ts/src/engine/fx` on `directive/battle-effects` (ring, slash, beam, emitter, flash, shake, tint, baking) | Not merged; no Rust player found |
| Character animation | `ts/src/engine/anim` on `directive/animation-skeleton-framework` (rigs, keyframes, baking) | Not merged; same |
| Backdrops | Full-screen backdrop in `hosts/core/src/layout.rs`; art scripts in `hosts/miyoo/scripts/` | Per-location recipes |
| Text | `wrap` and `n/m` page counts in `layout.rs`; 8x8 font crate | No character reveal found; no floating text layer found in `fx` |
| Timed drawing | Host draws on button presses, part reveal (70 ms steps) and screen ticks (`runner.rs`) | A frame-timed playback loop for combat |
| Capture | `to_png`, golden tests | None |

## 6. Ranked candidates (at most seven)

Effort: S is about a day or less, M a few days. These are rough estimates.

Handheld background: 640x480, software drawn, weak ARM CPU. The studio's own note
(`hosts/miyoo/PERFORMANCE.md`, branch `directive/scrapyard-pocket-play`) records about 10 ms drawing and 54 to 56 frames
per second on a measured screen, against a 16.7 ms frame. Little room remains; measure every effect on the device.

| # | Candidate (source) | Code or idea | Effort | Handheld risk | Licence or assets |
|---|---|---|---|---|---|
| 1 | Combat hit recipe: flash decay, short shake, lunge table, impact ring (E3, C2) | Idea and a few numbers, written as `fx` and `anim` data | S for data; M for the missing Rust player and timed loop | Full-screen flash and whole-frame shake are the costly parts | Project's own code |
| 2 | Floating damage and reward text (garden scene) | Idea; add a text primitive to `fx` and its baked format | S | Low if drawn as solid 8x8 glyphs; skip alpha, blink out instead | Own code; use the studio font |
| 3 | Text reveal, skip, then advance; choices appear one after another (I6) | Idea | S | Low if only new glyphs are drawn; per-card alpha fades are costlier | Own code |
| 4 | Per-location backdrops: zones, seeded clutter, mood brightness, palette per place, a few moving items (I5, C3, B3) | Idea; bake in the existing art scripts | S to M | Low when baked to one picture; keep moving items few and small | Own code; no old art |
| 5 | Part and face variety: patterns, accessories, expression table, one-function face (I4, I7, visual spec) | Idea | M | Low if baked into sprites | Own work; check names fit the target game |
| 6 | Animated dice roll (I9), only if a game shows rolls | Code to adapt: state machine and timings port directly | M | Moderate: needs filled polygons or pre-drawn faces; use opaque shapes | Own code; shapes only |
| 7 | Dither and palette-swap helpers for art scripts (C3, F3, B3) | Idea, or a very small function | S | None at run time | Own code |

Notes on the order:
- Candidates 1 and 2 depend on merging the `fx` and `anim` branches (or choosing not to). The old repository does not
  replace that work. The baked format uses circles, polygons, arcs and rotated rectangles, so the Rust canvas needs those
  drawing routines first.
- For candidate 3, wrap and paginate the full line first and reveal afterwards. The old dialogue window wraps only the
  revealed part, so words can jump lines.
- For candidate 4, seed from a stable value and avoid per-frame randomness: both faults appear in the old garden.
- On web and PC the same data should serve through the TypeScript renderers and the Rust PC host.

### What to leave

- All Tkinter renderers and PPU variants (C1 to C7), including the five-strategy "unified" PPU.
- Raycaster, isometric text view, braille radar, half-block terminal output (A, B1).
- Old particle systems and PPU effect extensions (E1, E2): the studio effects module is stronger.
- Vector ship and compositor code (D): paper doll covers it.
- Godot bridge, pygame shim, viewport and level-of-detail managers.
- The shared pygame stack (already copied into the studio) and its four full-screen alpha layers on the handheld.
- Asset harvesting tools, harvested images, bundled fonts.

## 7. Licence, assets and publishing cautions

- **Third-party art pack in history.** 15 images under `assets/tiny_farm/` were added in `1a62a41d` (02-07), and 432 PNG
  files existed under `assets/harvested/` (added from `6a2166e1`/`da52af33`), many named or described as cut from that pack.
  Both were removed from the tree at `06355e2d` but remain in history. I saw no licence or attribution file for the pack.
  Do not reuse them, and check the pack's redistribution terms before publishing this history.
- **Font.** Public Pixel TTF, OTF and sheets are tracked under `assets/shared/fonts/public_pixel/` with no licence file;
  a README describes it as public domain. Verify at the source, or use the studio's existing font.
- **Project licence.** The root `LICENSE` is MIT. Confirm its holder line matches the studio's before moving code.
- I did not scan the history for secrets and did not review third-party package licences.

## 8. Limits: what was not read, and what nothing here proves

- Nothing was run, built, imported or tested. No behaviour, frame rate or device claim is verified. Performance and
  completion claims in commit messages and documents were not relied on.
- Method: a text scan of historical blobs for imports, class names and technique words; commit subjects filtered by
  rendering keywords (about 840 matched; a large part read, not all); then reading of selected files.
- Many files were read only in part or only as outlines (imports, class and method names): the Tkinter adapters, sheet and
  asset tools, map editor, cinematic and cockpit files, viewport managers, the C# files, most of `apps/space`,
  `apps/interface` and `apps/tycoon`, several app scenes and the standalone demos. Their states are weaker judgements.
- Not read: committed virtual environment, Rust build output, session and agent logs, most tests and design documents,
  binary files. Intermediate versions of files were not compared one by one.
- Text search can miss rendering code that uses none of the searched words.
- Studio: read parts of the handheld canvas, sprite, layout and run-loop files, the effects and animation READMEs and the
  effects bake format, and listed other folders. "None found" means not found in those searches. Branch contents may
  change before merge.

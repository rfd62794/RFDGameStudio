# A2UI for Studio menus and panels, with a canvas adapter

Status: **plan for review** (Dec 10, 2026). Nothing here is decided until Robert answers §10 and an ADR records it.
Author: Claude (Duet overseer lane). Builds on the Studio UI framework (#365, #377, #386) and ADR-025.

Owner's words, Dec 10, 2026:
- "I'm wondering how to incorporate A2UI framework into my RFD game studio, especially for the cross compatibility of UI design"
- "Yes draft the plan but how do we also plan a canvas compatible adapter?"
- "Yes we've been working on cross device compatible already as well as scoped views per device type and screen size."

## 1. Summary

A2UI (Google's Agent-to-UI spec, v1.0, Apache 2.0) describes a screen as JSON: a flat list of components and a
data model they bind to. Each platform draws the same JSON with its own widgets. That is the same idea the studio
already has in `ui.yaml` (`layout_tree`, regions, bindings) and in `engine/ui/resolver.lua` (a flex layout pass),
so A2UI is a standard version of something we already do, not a new direction.

The plan in one paragraph:
- **Menus, panels, shops, settings, pause and end cards** are written once as A2UI screens in a GameStudio
  component catalog. The game world (the canvas, the board, the 3D scene) stays game code.
- **On the web**, screens mount into the Studio UI framework's HUD zones (#377) and are drawn as DOM by a thin
  Lit-based renderer on Google's framework-agnostic core, `@a2ui/web_core`.
- **Inside a game view**, a new **canvas adapter** draws the same screens with Canvas 2D. It reuses
  `@a2ui/web_core` for messages, data binding and validation, and owns only layout, text, drawing, input, focus
  and accessibility.
- **Per-device views** come from the existing device classes (`mk-phone`, `mk-tablet`, `mk-desktop`) and input
  intents (ADR-025 §8), not from a second scheme.
- **Pilot:** one shared Settings panel, shown in Shoal, drawn both ways at the three verification sizes.

## 2. What exists today (checked in the repo, Dec 10)

| Piece | Where | What it gives A2UI |
|---|---|---|
| Four-file contract `ui.yaml` | `games/<id>/ui.yaml` (13 Lua-backed games) | `layout_tree` with row/column/flex, `regions` with `bindings` to game state, `screens`. About 40 component type words in use (`label`, `text`, `stat_bar`, `action_button`, `row`, `column`, `panel`, `list`, `badge`, `modal`, `tabbed`, `data_table`, `card_grid`…) |
| Flex resolver | `engine/ui/resolver.lua`, used by `renderers/pygame/engine.py` | "Constraints go down, sizes go up" layout to a flat `{id,x,y,w,h}` list. Fractions and flex only, no text measuring, no justify/align |
| Shared React UI | `ts/src/ui/components/` (ADR-008) | Button, Badge, Card, Panel, StatBar, Modal, TabBar, TitleScreen, EndStateScreen, ProgressIndicator, FactionTheme |
| Mobile kit (#365, draft) | `ts/src/mobile/` | Touch auto-on rule, move pad, action buttons, safe areas, `--mk-vv-gap`, device class (`mk-phone` when the short side is under 600) |
| Studio UI framework core (#377, stacked on #365) | `ts/src/mobile/{input,hud,enroll,react}.ts`, `docs/design/studio-ui-framework.md` | Input layer with declared actions (keys, gamepad, touch), HUD Manager with nine named zones and one z-index ladder, `hud.modal`, `hud.toast`, `soundToggle`, per-game `StudioUiManifest` |
| Manifest discovery (#386) | `ts/src/mobile/manifests.ts`, `GameShell.tsx` | Each game's `studio-ui.ts` is found by glob; GameShell enrolls it |
| Devices and intents (ADR-025) | `docs/adr/ADR-025-shared-core-many-hosts.md` | Five devices (web, desktop, Android, Miyoo, Quest 3S), layer 6 "Screen" is never shared, hosts turn input into intents (move focus, select, confirm, cancel, switch tab, open menu) |
| Hard/soft vocabulary (ADR-029) | `docs/adr/ADR-029-…` | Closed list of words code understands, load errors naming file and line, `schema: name@major.minor` |
| Reuse rules (ADR-026, ADR-037, ADR-031) | `docs/adr/` | Permissive licences only, entry in `docs/assets/third-party.yaml`, pinned versions |

What does not exist: anything named A2UI in the repo, open PRs or branches (searched Dec 10).

**ADR-027 (#319, on hold) does not overlap.** It covers the engine kit crossing record and ElderIchor's locked
generated copy. The only touch point: if ElderIchor later wants the GameStudio catalog or canvas adapter, it takes
them as an ADR-027 locked copy, like any other studio piece. This plan does not need #319 decided.

## 3. A2UI 1.0 in brief (what the plan relies on)

Sources: a2ui.org specification v1.0, its basic catalog guide, the evolution guide, the SDK page and the
`@a2ui/web_core` README. The spec repository has moved from `google/A2UI` to `a2ui-project/a2ui`.

- **Messages** (each has `"version": "1.0"`): `createSurface`, `updateComponents`, `updateDataModel`
  (JSON Pointer `path` and `value`), `deleteSurface`, plus function calls. The renderer sends back `action`
  (name, surfaceId, sourceComponentId, resolved `context`), function results and `error`.
- **Components** are a flat list with `id` and `component`; one has `id: "root"`. Children are a list of ids or a
  template `{componentId, path}` repeated over an array. Envelope keys: `@accessibility` (label, description,
  live, hidden), `@catalogId`, `@checks`, `@metadata`.
- **Binding:** a literal, `{"@path": "/pointer"}`, `{"@call": …}`, or `formatString` with `${/path}`.
  Inputs write to the local data model at once.
- **Basic catalog, 18 components:** Text, Image, Icon, Video, AudioPlayer, Row, Column, List, Card, Tabs, Modal,
  Divider, Button, TextField, CheckBox, ChoicePicker, Slider, DateTimeInput. There is no Heading component;
  headings are Markdown inside Text.
- **Layout** is flexbox-like: Row and Column `justify` (start, center, end, spaceBetween, spaceAround,
  spaceEvenly, stretch) and `align` (start, center, end, stretch); `weight` acts like `flex-grow`; List scrolls.
  The protocol has no sizes or gaps; spacing is the renderer's job.
- **Catalogs** are JSON Schema documents with a URI-shaped `catalogId` that is never fetched. The renderer
  advertises the catalogs it supports; the sender can only use registered component types (no raw HTML or script).
- **Theming was removed in 1.0.** Styling is entirely the renderer's native theme.
- **Renderers:** official Lit, React, Angular (0.8, 0.9.1, 1.0), Flutter and SwiftUI (0.9.1, 1.0), Jetpack Compose
  (0.9.1 only, 1.0 announced). Community: Vue, Svelte, Compose Multiplatform, React Native, terminal ones, and an
  experimental Three.js renderer. **No canvas renderer and no game-engine renderer exist.**
- **`@a2ui/web_core`** is the framework-agnostic TypeScript core the web renderers sit on: `MessageProcessor`,
  surface and data model state with `@preact/signals-core`, binding and template evaluation, Zod validation,
  capability metadata. A renderer subscribes to node props and draws. This is what the canvas adapter reuses.
- **Changes from 0.8/0.9:** 0.9 renamed the messages (`beginRendering`/`surfaceUpdate`/`dataModelUpdate`/
  `userAction` became today's names) and renamed "Standard" to "Basic". 1.0 moved to `@path`/`@call`, put `@` on
  envelope keys, dropped `theme`, allowed several catalogs on one surface, added `allowedChildren`, and removed
  h1 to h5 from Text. v0.9 catalogs do not load in 1.0 runtimes, so we target 1.0 only.

Things I could not confirm and the plan treats as risks: `web_core`'s internal API beyond the names above (it is
published as 0.x package versions even for spec 1.0), whether `basicCatalog` can be used without its DOM parts,
and the contents of the spec's conformance suites.

## 4. Where A2UI fits, and where it does not

**A2UI fits** (structured, mostly static, same on every device):
- Title, pause, settings, options, credits and end/share cards.
- Shops, inventories, codex and collection pages, character and breed sheets.
- Dialogs and confirmations (two-press confirm, #381), tutorials and coach panels.
- HUD readouts that are numbers and bars (`stat_bar`, `stat_display`, `currency`).
- Studio tools (catalog viewers, debug panels), which also get generated forms for free.

**A2UI does not fit:**
- The game world: Shoal's reef, Slither Rogue's arena, board cells, three.js scenes. These are layer 6 and stay
  game code (ADR-025).
- Anything per-frame or animated at game speed (particles, screen shake, hit numbers). A2UI updates are cheap
  but not a 60 fps scene graph.
- Live generation of UI by a language model at runtime. Lane agents may **write** screens at build time; games do
  not call a model to invent screens while a player is playing.

**Who is the "agent" here?** In A2UI the agent sends messages and the renderer draws. In GameStudio the agent is
the game itself, in the same process: it creates a surface from a checked-in screen file and pushes
`updateDataModel` as game state changes. Actions come back to the game as input intents or named game actions.
There is no network transport.

## 5. The GameStudio catalog

One catalog, `rfd-studio`, with id `https://rfditservices.com/a2ui/catalogs/studio/v1/catalog.json` (a name only;
A2UI never fetches it). It sets `protocolVersion: "1.0"`.

**From the basic catalog** (same names and props, so stock renderers can draw them):
Text, Image, Icon, Row, Column, List, Card, Tabs, Modal, Divider, Button, CheckBox, ChoicePicker, Slider.
TextField is included but marked web-only (see §7.6). Video, AudioPlayer and DateTimeInput are left out.

**Studio components** (mapped from the words `ui.yaml` and `ts/src/ui` already use):

| Studio component | Replaces or wraps | Key props |
|---|---|---|
| `StatBar` | `stat_bar`, `ui/components/StatBar` | `label`, `value`, `max`, `tone` |
| `StatDisplay` | `stat_display`, `stat_row` | `label`, `value`, `icon` |
| `Currency` | `currency` | `amount`, `currencyId` |
| `Badge` | `badge`, `ui/components/Badge` | `text`, `tone` |
| `Panel` | `panel`, `section` | `title`, `child` |
| `CardGrid` | `card_grid`, `horse_card_grid` | template children, `columns` hint |
| `DataTable` | `data_table`, `results_table` | `columns`, template rows |
| `ProgressTrack` | `progress_track` | `steps`, `current` |
| `HistoryList` | `history_list`, `race_history_list` | template children, newest-first flag |
| `GameView` | `canvas`, `custom` | `viewId`: a slot where game code draws; A2UI never draws inside it |

Rules for the catalog:
- Component names and enum values are **hard words** (ADR-029); labels and text are soft. An unknown component is a
  load error naming the file and line.
- Studio components must degrade: each one documents a fallback in basic components (StatBar falls back to a Row
  of Text), so a stock renderer can still show the screen.
- `allowedParents`/`allowedChildren` keep `GameView` out of Modals and Lists.
- Look and spacing come from one token file (§7.5), not from the JSON.

## 6. How A2UI lives in a game's definition

- **New optional folder per game:** `ui/a2ui/<screen>.yaml` beside `ui.yaml` for Lua-backed games, and
  `ts/src/games/<id>/a2ui/<screen>.yaml` for TS-native games.
- **Authored in YAML, shipped as JSON.** A build step converts each file to A2UI 1.0 JSON
  (`createSurface` with inline `components` and a starting `dataModel`), validates it against the catalog, and
  writes a generated JSON file. YAML keeps it in the same family as `ui.yaml` and ADR-029 data; JSON is what every
  renderer reads.
- **The game's `studio-ui.ts` manifest (#386) lists its screens and where they mount:**

```ts
export const STUDIO_UI: StudioUiManifest = {
  gameId: 'shoal',
  controls: 'tap',
  screens: {
    settings: { file: 'a2ui/settings.json', mount: { web: 'center', phone: 'bottom-sheet' }, renderer: 'dom' },
    reefStats: { file: 'a2ui/reef-stats.json', mount: { web: 'top-left' }, renderer: 'canvas' },
  },
};
```

- **`ui.yaml` stays** for the game-area layout (`layout_tree` with regions such as `game_area: canvas`).
  A region can now name an A2UI screen as its component. Over time, panel regions move to A2UI files; the
  `layout_tree` keeps placing the world. This is decision 1 in §10.
- **Saves are untouched.** Screens bind to game state through the data model; they never own saved data.

## 7. The canvas adapter

### 7.1 Shape

```
 screen.json ──► @a2ui/web_core MessageProcessor (parse, validate, data model, bindings, signals)
                        │  node props (signals)
                        ▼
              ┌──────── canvas adapter (ts/src/ui/a2ui/canvas/) ────────┐
              │ measure ─► layout ─► paint ─► hit map ─► focus ring       │
              │ input: pointer, touch, intents ─► actions back to core     │
              │ a11y: hidden DOM mirror     text entry: DOM overlay        │
              └──────────────────────────────────────────────────────────┘
                        │
                        ▼
              host canvas (game's own canvas, or an overlay canvas, or an offscreen canvas for three.js)
```

The adapter is a renderer for the `rfd-studio` catalog. It is renderer-free logic plus one paint backend, so the
layout and hit-testing parts are pure functions tested in vitest without a browser (logic purity rule).

**Wrap `web_core` behind our own small interface** (`A2uiCore`: `load(screen)`, `setData(path, value)`,
`onAction(fn)`, `nodes()` as a signal). Only that file imports `@a2ui/web_core`. If its API changes, or we have to
replace it, one file changes. This also keeps the door open to a pure-Lua core for the native host (§7.8).

### 7.2 Layout engine

A2UI layout is a small flex subset: Row, Column, List, `justify`, `align`, `weight`, plus intrinsic sizes from text
and images. Options checked (ADR-037: look in the studio, then open source):

| Option | For | Against |
|---|---|---|
| **Hand-rolled TS flex subset, ported from `engine/ui/resolver.lua`** (recommended) | Same algorithm as the Lua resolver, so a native host can match it; synchronous; tiny; easy to make deterministic; covers exactly A2UI's enums | We own its bugs; needs intrinsic-size pass added (resolver.lua has none) |
| Yoga (`yoga-layout`, MIT, WebAssembly) | Complete, battle-tested flexbox | WebAssembly loads asynchronously, adds size to every standalone itch build, cannot run on the Miyoo, more than A2UI needs |
| Taffy (Rust, MIT) | Good fit for a future Bevy client | Would need a WebAssembly build for the web; same Miyoo issue for now |

Recommended: hand-rolled, two passes (measure intrinsic sizes bottom-up, then place top-down), with spacing from
the token file. Yoga stays as the named fallback if parity tests (§7.9) show the subset cannot match the DOM
renderer. This is decision 2 in §10.

### 7.3 Text measuring and wrapping
- `ctx.measureText` with a per-font width cache keyed by `font + string`.
- Greedy line breaking on spaces, then by character for words longer than the line; ellipsis when a `maxLines`
  hint is reached.
- A small Markdown subset only: `#`/`##` headings (A2UI's replacement for h1 to h5), bold, italic, line breaks.
  Anything else is drawn as plain text.
- Fonts come from the token file; the adapter waits for `document.fonts.ready` before the first layout so widths
  do not change after the first frame.
- Device pixel ratio: the canvas backing store is scaled by `devicePixelRatio`; layout is in CSS pixels.

### 7.4 Hit-testing, input and focus
- **Pointer and touch:** after layout, the adapter keeps a hit list (`{id, rect, z}`); a pointer event goes to the
  top-most interactive rect. Touch targets get a minimum size from the tokens (44 px on `mk-phone`), padded around
  the drawn rect when the visible control is smaller.
- **Intents, not devices** (ADR-025 §8): the adapter listens to the Studio UI input layer (#377), not to raw keys
  or gamepads. `move focus` moves between focusable components in reading order with a spatial nearest-neighbour
  rule inside Rows; `select`/`confirm` activates; `cancel` closes a Modal or backs out; `switch tab` drives Tabs.
  The same map serves the keyboard, a gamepad, the Miyoo d-pad and the Quest controller ray.
- **Focus ring** is drawn by the adapter, shown only after a non-pointer intent (like `:focus-visible`).
- **Sliders and pickers** take drag on pointer and left/right intents on focus.
- **Pass-through:** pointer events that hit no A2UI rect fall through to the game, so an overlay does not steal
  the world's input.

### 7.5 Theming
- One token file for both renderers: `ts/src/ui/a2ui/tokens.ts` (colours, radii, spacing scale, font stack, sizes
  per device class). The DOM renderer turns it into `--a2ui-*` and studio CSS variables; the canvas adapter reads
  the object directly.
- Starts from the basic catalog guide's defaults (16 px body, 8 px leaf margin, 8 to 12 px card radius, 16 px card
  padding, 24 px icons) and the studio's existing look (`FactionTheme`, site-kit tokens #342), so a canvas panel and
  a DOM panel look like the same product.
- A game may override tokens in its manifest. A2UI JSON never carries colours (1.0 removed `theme`).

### 7.6 Text entry
Canvas cannot host a text caret, IME or mobile keyboard. On the web, a focused TextField puts a real `<input>`
over its rect (the standard canvas-game approach), syncs the value to the data model, and removes it on blur.
On the Miyoo there is no keyboard, so TextField is **web-only** in the catalog; a screen that needs text on a
native target must offer ChoicePicker instead. The validator enforces this per target.

### 7.7 Accessibility trade-offs
- DOM renderer: full screen-reader support from the browser, through `@accessibility`.
- Canvas adapter on the web: a **hidden DOM mirror** built from the same nodes (buttons, checkboxes, labels,
  `aria-live` for `@accessibility.live`), positioned over the canvas rects so screen readers and switch access can
  find and press them. Costs a little extra code; recommended because the mirror also gives the e2e tests stable
  selectors.
- Native host: none for now, stated plainly. Large text and contrast come from tokens.
- Rule of thumb for screen authors: if a screen must be fully accessible, mount it with the DOM renderer.

### 7.8 How it plugs into each existing renderer

| Host (ADR-025) | Path | Notes |
|---|---|---|
| Web, React games (GameShell) | DOM renderer into HUD zones via `hud.mount` / `hud.modal` | Lit web components work inside React 18 pages and in vanilla pages; avoids a dependency on `@a2ui/react`'s React version |
| Web, canvas games (Shoal, Slither Rogue, Coin Pusher) | Canvas adapter, on the game canvas after the world is drawn, or on an overlay canvas in the HUD `world`/`hud` layer | Overlay canvas preferred: the game's draw loop is untouched |
| Web, three.js kit | DOM renderer for flat panels; canvas adapter to an offscreen canvas used as a texture for in-world panels | In-world panels wait for the Quest (lapse guard) |
| Meta Quest 3S | Flat panel: same as web. Immersive: offscreen canvas texture, controller ray mapped to pointer, trigger to `select` | After the device is in hand |
| Android | Same as web (browser and home screen) | Covered by the phone and tablet sizes |
| Desktop | Same as web (installed app) | |
| Miyoo (native host) | Later: a Lua renderer for a catalog subset, using `engine/ui/resolver.lua` and the screen scripts' drawing calls | Decision 3; no browser and no GPU, so `web_core` cannot run there |
| pygame renderer (Python tools) | Not planned | Tools only |

**Native A2UI renderers for a mobile build.** Flutter and SwiftUI renderers support 1.0 and Compose supports
0.9.1 with 1.0 announced. They would each mean a new app stack that ADR-025 and ADR-026 do not include: the
studio's native route is Rust with Bevy for desktop and Android, and iPhone and iPad are not supported. So:
Android is served now through the web hosts; a future Bevy client would need its own A2UI renderer
(`bevy_egui` painter, under the chassis conventions), which could port this adapter's layout pass. Flutter or
Compose would only make sense if Robert chooses a different native stack in a new ADR.

### 7.9 Parity tests against the reference web renderer
The DOM renderer (Lit on `web_core`) is the reference. Parity is about **layout and behaviour**, not pixels,
because fonts and anti-aliasing differ.

1. **Fixtures:** `ts/tests/fixtures/a2ui/*.json`, one per component and one per pilot screen, plus edge cases
   (long words, empty lists, every `justify`/`align` value, `weight` mixes, templates over arrays).
2. **Layout parity:** headless Chromium (Playwright is already a dev dependency) renders each fixture with the
   DOM renderer and records every component's bounding box by id; the canvas adapter's layout pass runs on the
   same fixture and viewport and exports its rect list. Boxes must match within 2 px or 2 percent, at 390x844,
   820x1180 and 1280x800, the Studio UI framework's three verification sizes.
3. **Behaviour parity:** the same scripted inputs (click, tap, `move focus` ×3, `confirm`) must produce the same
   `action` messages (name, sourceComponentId, context) and the same data model from both renderers.
4. **Spec conformance:** run whatever applies from the spec repository's `conformance/core` suites against our
   `A2uiCore` wrapper, once their format is checked.
5. **Screenshots** for review only, saved beside `verify/hud.mjs` output, never as the pass/fail.

## 8. Cross-device: using the scoped views that already exist

A2UI has no media queries. Device scoping stays where it already lives:

- **Device class** from `ts/src/mobile/viewport.ts` (`mk-phone`, `mk-tablet`, `mk-desktop`) is pushed into each
  surface's data model at `/device/class`, with `/device/touch` from the kit's auto-on rule. Screens may read it
  (for example, to choose a shorter label), but layout rules mostly live in the renderers.
- **Renderer rules per class** (same rules in DOM and canvas, from the token file):
  - `mk-phone`: Modal becomes a bottom sheet in the `bottom-center` zone (the basic catalog guide's own advice);
    Rows wider than the screen wrap to Columns when marked `@metadata.wrapOnPhone`; touch targets at least 44 px;
    bottom zones lift above the move pad (`--mk-lift`); safe areas from `--mk-safe-*`.
  - `mk-tablet`: centered dialog, two-column CardGrid where the screen allows.
  - `mk-desktop`: centered dialog, hover states, keyboard focus ring.
- **Mount points per class** come from the manifest (`mount: { web: 'center', phone: 'bottom-sheet' }`), so a
  game picks HUD zones, not pixel positions.
- **Screen variants** only when a layout really differs: `settings.phone.yaml` beside `settings.yaml`, chosen by
  device class at load. Expected to be rare; the validator warns when a variant drifts from its base's actions.
- **Input** always arrives as intents from the input layer (#377), so touch, mouse, keyboard, gamepad, d-pad and
  controller ray need no per-screen code.

## 9. Pilot, phases and test anchors

### Pilot: one shared Settings panel, shown in Shoal

Why this screen: every game needs one; the HUD already has the pieces (`soundToggle`, the `?touch` override);
it uses CheckBox, ChoicePicker, Slider and Button, which exercise focus and input; and Shoal is a stable canvas
game on the enrollment list, so it can show the same JSON drawn by the DOM renderer **and** by the canvas adapter
over its reef. Contents: sound on/off, volume, controls (auto, touch, mouse), reduced motion, close.

### Phases

Each phase becomes one directive under `docs/directives/` in the RFD Method format once §10 is answered.
Floors are written at directive time from a real run, not here.

| Phase | Delivers | Test anchors (vitest unless noted) |
|---|---|---|
| **P0 Decide and vet** | ADR-038 records §10's answers. `@a2ui/web_core` and `@a2ui/lit` vetted under ADR-026/037 (licence on the project page, entry in `third-party.yaml`) and pinned under ADR-031. Check its Zod and signals versions against `ts/` (Zod 4.6 is in use) | `test_a2ui_dependency_record`: third-party entry exists with version and licence |
| **P1 Catalog and format** | `rfd-studio` catalog JSON, YAML to JSON build step, validator with hard-word errors, `A2uiCore` wrapper | `test_a2ui_catalog_schema` (catalog parses, every component has a fallback), `test_a2ui_yaml_to_json` (round trip), `test_a2ui_unknown_component_error` (names file and line), `test_a2ui_core_wrapper` (load, setData, action callback with a mocked core) |
| **P2 DOM path and pilot screen** | Lit renderer mounted through `hud.mount`/`hud.modal`; Settings panel in Shoal behind its manifest; device-class data and phone bottom sheet | `test_a2ui_mount_zones`, `test_a2ui_device_class_data`; e2e (pytest `-m e2e`, Playwright): Settings opens, toggles sound, closes, at 390x844 touch, 820x1180 touch, 1280x800 mouse; no overflow per `verify/hud.mjs` |
| **P3 Canvas layout and paint** | Canvas adapter: measure, layout, paint for read-only components (Text, Row, Column, List, Card, Divider, Icon, StatBar, StatDisplay, Badge) | `test_a2ui_canvas_layout_justify_align` (every enum), `test_a2ui_canvas_layout_weight`, `test_a2ui_text_wrap` (mocked `measureText`), `test_a2ui_canvas_parity_layout` (e2e: boxes within 2 px or 2% of DOM at three sizes) |
| **P4 Canvas input, focus, a11y** | Hit map, intents, focus ring, Button/CheckBox/Slider/ChoicePicker, TextField DOM overlay, hidden DOM mirror; Settings panel drawn by canvas in Shoal | `test_a2ui_hit_test`, `test_a2ui_focus_order`, `test_a2ui_intent_map`, `test_a2ui_canvas_parity_actions` (same action messages as DOM), e2e at three sizes |
| **P5 Roll-out** | Pause and end/share cards (with the component harvest, #384), one shop or collection screen, one Lua game's `ui.yaml` panel region moved to A2UI | One parity fixture per new screen; existing game tests unchanged |
| **P6 Native (deferred, lapse guard)** | Lua renderer for a catalog subset on the native host, if decision 3 says so | Same fixtures, rect lists compared with the TS layout pass; Miyoo photo before any "supported" claim |

Out of scope for all phases: runtime UI generation by a model, Flutter/Compose/SwiftUI apps, `chimera_wilds`,
restyling screens that already work.

## 10. Decisions for Robert

1. **Format home.** Recommended: A2UI becomes the studio format for menus and panels, and `ui.yaml`'s
   `layout_tree` keeps placing the game area, with panel regions moving to A2UI over time. Alternative: replace
   `ui.yaml` screens with A2UI entirely, which is a bigger migration across 13 Lua games.
2. **Canvas layout engine.** Recommended: a hand-rolled TypeScript flex subset ported from
   `engine/ui/resolver.lua`, with Yoga as the fallback if parity fails. Alternative: Yoga from the start (more
   complete, but WebAssembly in every standalone build and no Miyoo path).
3. **Native scope.** Recommended: defer the Miyoo Lua renderer until the web and canvas pilot passes, under
   ADR-025's lapse guard. Alternative: plan the Lua renderer now so Scrapyard's front menu can use A2UI on the
   handheld.

## 11. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| `@a2ui/web_core` API is thinly documented and published as 0.x | Breaking changes on update | Pin it; only `A2uiCore` imports it; replaceable |
| Dependency versions (Zod, signals) clash with `ts/` | Build or type errors | P0 checks before any code |
| Spec keeps moving (1.1 is in requirements gathering) | Catalog churn | Target 1.0 only; catalog declares `protocolVersion` |
| Two UI formats during migration (`ui.yaml` and A2UI) | Confusion about which wins | ADR-038 states the rule; validator rejects a region defined in both |
| Canvas text entry and IME | Poor typing on canvas | DOM overlay; TextField web-only |
| Weaker accessibility on canvas | Screen readers miss panels | Hidden DOM mirror; DOM renderer for screens that must be accessible |
| Bundle size in standalone itch builds | Slower loads | Measure in P2; canvas-only games skip Lit |
| Stacked base: the Studio UI framework PRs (#365, #377, #386) are still open | P2 cannot merge first | P1 needs none of them; P2 waits for #377 |
| Devices without proof | Over-claiming | ADR-025 statuses: "expected" or "emulated" until proven on the reference device |

## 12. Sources
- https://developers.googleblog.com/en/a2ui-1-0-generative-ui
- https://a2ui.org/specification/v1.0-a2ui/
- https://a2ui.org/specification/v1.0-basic-catalog-implementation-guide/
- https://a2ui.org/specification/v1.0-evolution-guide/
- https://a2ui.org/concepts/catalogs/
- https://a2ui.org/concepts/sdks/
- https://a2ui.org/ecosystem/renderers/
- https://a2ui.org/guides/client-integration/
- https://cdn.jsdelivr.net/npm/@a2ui/web_core@0.10.3/README.md
- Repo: `engine/ui/resolver.lua`, `games/*/ui.yaml`, `ts/src/ui/components/`, ADR-008, ADR-025, ADR-026,
  ADR-029, ADR-031, ADR-035, ADR-037; branch `grok/studio-ui-framework` (`docs/design/studio-ui-framework.md`,
  `ts/src/mobile/`), PRs #365, #377, #386, #319.

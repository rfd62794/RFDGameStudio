# A2UI as the Studio UI framework, with a canvas adapter

Status: **accepted plan, revision 2** (Dec 10, 2026). The decisions are recorded in ADR-038 (accepted Dec 10):
decision 1 is Robert's own; decisions 2 and 3 use the recommended answers until he rules otherwise (§12). The pilot
(wave 0, Shoal Settings on DOM and canvas) merged in #407; ADR-038 lists what it built and where it differs.
Author: Claude (Duet overseer lane). Builds on the Studio UI framework (#365, #377, #386), the native framework
contract (`studio/contract.py`, `engine/framework/`, `hosts/core`) and ADR-025.

Owner's words, Dec 10, 2026:
- "I'm wondering how to incorporate A2UI framework into my RFD game studio, especially for the cross compatibility of UI design"
- "Yes draft the plan but how do we also plan a canvas compatible adapter?"
- "Yes we've been working on cross device compatible already as well as scoped views per device type and screen size."
- **Decision 1:** "If the AI2 UI framework helps replace what I was trying to do with the YAML files, I fully approve
  that because it looks like a much more seamless framework. If there are not components, then we build our own to
  adapt into it or note them as non-compatible. There's going to be some that aren't compatible, obviously, like
  sprites and such. But we want to look to make it as compatible and use it as a framework because it looks a lot
  more seamless across devices."

**What changed in revision 2:** A2UI is no longer a format "beside" `ui.yaml` for menus. It **replaces `ui.yaml`
wherever it can** and becomes the studio's UI framework. New: the component inventory (§5: standard A2UI,
studio-built, non-compatible), the migration path off `ui.yaml` (§7), the native framework games and the Miyoo
host in the picture (§2, §7.3), and the phases rebuilt around the migration (§11).

## 1. Summary

A2UI (Google's Agent-to-UI spec, v1.0, Apache 2.0) describes a screen as JSON: a flat list of components and a
data model they bind to. Each platform draws the same JSON with its own widgets. That is what `ui.yaml` and the
native `view.lua` slots were already reaching for, so the studio adopts the standard instead of growing its own.

- **One UI framework.** Every screen, panel and HUD readout a game has is written as A2UI 1.0 in the `rfd-studio`
  catalog. `ui.yaml` is retired game by game.
- **Missing components are built** as studio components in that catalog, each with a fallback made of standard
  ones, so stock A2UI renderers can still show the screen.
- **Non-compatible parts** (sprites, the game world, animated figures, real-time views) stay game code. A2UI only
  reserves their place with a `GameView` component and passes them data; it never draws inside them.
- **Cross-device base stays as planned:** the DOM renderer in the Studio UI framework's HUD zones, the canvas
  adapter inside game views, device classes and input intents for scoped views.
- **Native hosts are bridged, not broken.** Until the Rust host core can read A2UI, a build step generates the old
  `ui.yaml` layouts from the A2UI screens, so the Miyoo keeps running with one source of truth.
- **Pilot:** one shared Settings panel in Shoal, drawn by both the DOM renderer and the canvas adapter.

## 2. What exists today (checked in the repo, Dec 10)

| Piece | Where | Role in the migration |
|---|---|---|
| `ui.yaml`, older shape | `games/<id>/ui.yaml` (13 games) | `layout_tree` with row/column/flex, `regions` with `bindings`, `screens`, game-specific blocks. About 50 type words (§5). **Replaced by A2UI** |
| `ui.yaml`, framework shape | `studio/game_templates/{menu,collection,run,battle}/ui.yaml`, checked by `studio/contract.py` | `layouts` with `tree` and `portrait_tree`; every screen checked at 640x480 and phone portrait 360x800. **This is the native side's scoped views**; replaced by A2UI screens plus device variants |
| Native screen descriptions | `engine/framework/view.lua` | Rules return `{layout, slots}` with nine slot types: text, button, list, grid, tabs, modal, bar, image, panel. **Becomes data model updates** to an A2UI screen |
| Native focus model | `engine/framework/focus.lua` | One cursor model for d-pad and touch (list, grid, tabs, modal). **Kept**; it is the reference for the adapters' focus rules |
| Native hosts | `hosts/core` (Rust: `layout.rs`, `render.rs`, 640x480, 8x8 bitmap font), `hosts/miyoo`, `hosts/pc` with device profiles | Miyoo is **supported** for `chimera_wilds` (ADR-028). Reads `ui.yaml` and screen scripts today |
| Layout resolvers | `engine/ui/resolver.lua` (and its Python twin used by `studio/contract.py` and `renderers/pygame`) | Flex by fractions. Basis for the canvas adapter's layout pass |
| Readers of `ui.yaml` | `studio/loader.py`, `studio/contract.py`, `studio/new_game.py`, `studio_mcp/scaffold.py` and `tools.py`, `renderers/pygame/` (engine, `shared/ui_reconciler.py`, `shared/ui_hit_targets.py`), `ts/tests/test_loader.ts`, `horse_racing/App.tsx` | Each moves to A2UI in §7 |
| Shared React UI | `ts/src/ui/components/` (ADR-008) | Button, Badge, Card, Panel, StatBar, Modal, TabBar, TitleScreen, EndStateScreen, ProgressIndicator, FactionTheme. **Become the DOM renderer's studio components** |
| Studio UI framework (#365 merged; #377, #386 open) | `ts/src/mobile/` | Device classes (`mk-phone` when the short side is under 600), safe areas, input layer with declared actions, HUD Manager with nine zones, per-game `studio-ui.ts` manifests found by glob |
| Rules | ADR-025 (devices, intents, layer 6 never shared), ADR-029 (hard/soft words), ADR-026/037/031 (reuse, records, pins) | Govern the catalog and the new dependency |

Nothing named A2UI existed in the repo, open PRs or branches before PR #405.

**ADR-027 (#319, on hold) does not overlap.** It covers the engine kit crossing record and ElderIchor's locked
generated copy. If ElderIchor later wants the `rfd-studio` catalog or an adapter, it takes them as an ADR-027
locked copy. This plan does not need #319 decided.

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
  Divider, Button, TextField, CheckBox, ChoicePicker, Slider, DateTimeInput. No Heading component; headings are
  Markdown inside Text.
- **Layout** is flexbox-like: Row and Column `justify` (start, center, end, spaceBetween, spaceAround,
  spaceEvenly, stretch) and `align` (start, center, end, stretch); `weight` acts like `flex-grow`; List scrolls.
  No sizes or gaps in the protocol; spacing is the renderer's job.
- **Catalogs** are JSON Schema documents with a URI-shaped `catalogId` that is never fetched. A renderer can only
  draw component types it registered (no raw HTML or script).
- **Theming was removed in 1.0.** Styling is the renderer's native theme.
- **Renderers:** official Lit, React, Angular (0.8, 0.9.1, 1.0), Flutter and SwiftUI (0.9.1, 1.0), Jetpack Compose
  (0.9.1, 1.0 announced). Community: Vue, Svelte, Compose Multiplatform, React Native, terminal ones, an
  experimental Three.js renderer. **No canvas renderer and no game-engine renderer exist.**
- **`@a2ui/web_core`** is the framework-agnostic TypeScript core under the web renderers: `MessageProcessor`,
  surface and data model state on `@preact/signals-core`, binding and template evaluation, Zod validation.
- **Changes from 0.8/0.9:** 0.9 renamed the messages and "Standard" to "Basic"; 1.0 moved to `@path`/`@call`, put
  `@` on envelope keys, dropped `theme`, allowed several catalogs per surface, added `allowedChildren`, removed
  h1 to h5. v0.9 catalogs do not load in 1.0 runtimes, so the studio targets 1.0 only.

Not confirmed, carried as risks: `web_core`'s internal API beyond those names (published as 0.x versions),
whether `basicCatalog` works without its DOM parts, and the contents of the spec's conformance suites.

## 4. The compatibility rule

A part of a game's UI is **A2UI** when it can be described as components and data: words, numbers, bars, lists,
grids, tabs, buttons, choices, cards, tables, dialogs, maps of nodes. It is **studio-built** when A2UI's basic
catalog lacks the component but the part is still components and data. It is **non-compatible** when it is
drawn per frame or from sprites: the world, animated figures, paper dolls, particles, wheels and boards, sprite
sheets.

Non-compatible parts coexist this way:
- The A2UI screen places a `GameView` component (`viewId`, optional `aspect`, `minSize`). Layout gives it a rect;
  game code draws inside that rect, on its own canvas, three.js scene or native framebuffer.
- Data still flows through the data model (the game writes `/race/participants`; both its `GameView` code and the
  A2UI panels read it), so there is one state, not two.
- Pointer input inside a `GameView` rect goes to the game; everything else goes to A2UI (§8.4 pass-through).
- Static pictures (portraits, icons, item art) are **not** non-compatible: they are `Image` or `Icon` with an
  asset id checked against `assets.yaml`. Only sprite animation, compositing and per-frame drawing are.

## 5. Component inventory

Every type word found in `games/*/ui.yaml` (count of uses), every native slot type in `view.lua`, and the shared
React components. Studio components live in the `rfd-studio` catalog (§6).

### 5.1 Standard A2UI (basic catalog)

| A2UI component | Replaces | Notes |
|---|---|---|
| Text | `label` (54), `text` (21), slot `text`, `timestamp` (1) | `variant` caption/body; headings as `#` Markdown; timestamp via `formatString` |
| Row, Column | `row` (15), `column` (11), `layout_tree` and `layouts.tree` nodes | `weight` replaces `flex`; fixed fractions move to `@metadata.rfd.size` (§7.2) |
| List | `list` (8), slot `list` | Template children over a data array |
| Button | `button` (6), `action_button` (16), slot `button` | `variant: primary` for action buttons; `action.event.name` replaces `event:` |
| Tabs | `tabbed` (3), `tab_bar` + `tab_content` (4 each), `codex_tabs` (1), slot `tabs` | |
| Modal | `modal` (2), `slime_coin` modals, slot `modal` | Bottom sheet on phones (§9) |
| ChoicePicker | `choice_list` (1), `selectable_row` (1) | Single or multi choice |
| CheckBox, Slider | (new) | Settings pilot |
| Image, Icon | slot `image`, static item art and portraits | Asset ids checked against `assets.yaml` |
| Card, Divider | `section` (1) as Column + Text heading | |
| Button `borderless` + `openUrl` | `link` (2) | `openUrl` needs a user tap and allows http(s) only |

### 5.2 Studio-built (custom components in `rfd-studio`)

| Studio component | Replaces | Fallback in basic components |
|---|---|---|
| `StatBar` | `stat_bar` (16), slot `bar`, `ui/components/StatBar` | Row of Text "label value/max" |
| `StatDisplay` | `stat_display` (14), `stat_row` (2) | Row of Text |
| `Badge` | `badge` (6), `ui/components/Badge` | Text |
| `Currency` | `currency` (2) | Text with `formatString` (built in P5) |
| `Panel` | `panel` (9), slot `panel`, `hud` (4), `ui/components/Panel` | Card with Column |
| `AppHeader`, `AppFooter` | `app_header`, `app_footer` (6 each) | Row of Text and Buttons |
| `CardGrid` | `card_grid` (3), `horse_card_grid` (1), slot `grid` | List of Rows |
| `CardRow` | `card_row` (1), `hand` (1), `slime_coin` card choices | Row of Cards |
| `SlotRow` | `selectable_slot` (2), `reward_slots` (1) | Row of Buttons |
| `DataTable` | `data_table` (3), `results_table` (1) | List of Rows |
| `HistoryList` | `history_list` (2), `race_history_list` (1), `boon_list` (1) | List of Text |
| `ProgressTrack` | `progress_track` (1) | Row of Text |
| `NodeMap` | `graph` (1, Dissonance route map) | List of Buttons, one per node |
| `TitleCard`, `EndCard` | `ui/components/TitleScreen`, `EndStateScreen`, share card (`ts/src/ui/hud/share.ts`) | Column of Text and Buttons |
| `GameView` | `canvas` (4), `custom` (12, the world parts), regions named `game_area` | Text "view not available here" |

Screen-level pieces (`race_info_card`, `intent_panel`, `betting_panel`, `breed_selector` (4)) are **not**
components: they become A2UI screens or sub-trees built from the rows above, written once per game.

### 5.3 Non-compatible (stay game code inside a `GameView`)

| Part | Where | Why |
|---|---|---|
| Game worlds and boards | Shoal reef, Slither Rogue arena, `slime_coin` `spin_wheel` and `board_area`, Wire Rust, Choke Point | Drawn per frame |
| `race_track` (`SVGRacer`) | Horse Racing | Animated race |
| `breed_preview` | Horse Racing | Drawn creature with inherited colours (static portrait art can still be an Image) |
| Battle view and its skin block | Chimera Scrapyard `battle_view`, `hosts/core/src/battle_view.rs`, `battle_art.rs` | Sprite figures, poses and lines; the skin moves from `ui.yaml` to a data file for the native host |
| Sprites, paper dolls, box models | ADR-019, `hosts/miyoo/sprites`, the planned 3D kit | Sprite compositing and animation |
| Particles, shake, hit numbers | `ts/src/ui/hud/shake.ts` (#380) | Per-frame effects |
| three.js scenes and XR | 3D kit | Its own scene graph |

When a non-compatible part sits in a screen, the screen still gets A2UI for everything around it.

## 6. The `rfd-studio` catalog

- Id `https://rfditservices.com/a2ui/catalogs/studio/v1/catalog.json` (a name only; never fetched),
  `protocolVersion: "1.0"`. It includes the basic components in §5.1 by their own names and props, so any stock
  renderer draws them, plus the studio components in §5.2.
- Component names and enum values are **hard words** (ADR-029); labels and text are soft. An unknown component is
  a load error naming the file and line.
- Every studio component declares its fallback (§5.2) and a **target list** (web DOM, canvas, native). TextField is
  web-only; `NodeMap` starts web and canvas only. The validator checks a game's screens against the targets the
  game declares in its catalog entry (ADR-025 §6).
- `allowedParents`/`allowedChildren` keep `GameView` out of Modals and Lists.
- Look and spacing come from one token file (§8.5), never from the JSON.

## 7. Migration off `ui.yaml`

### 7.1 Where A2UI lives in a game

- **The four-file contract becomes `data.yaml`, `ui/`, `logic.lua`, `systems.yaml`** for Lua games, and
  `ts/src/games/<id>/ui/` for TS games (this amends ADR-006 and the four-file list in AGENTS.md; both are updated
  before P5 scaffolds write `ui/` only). `ui/` holds one file per screen: `ui/<screen>.yaml`, authored in YAML (same
  family as ADR-029 data), compiled at build to A2UI 1.0 JSON (`createSurface` with inline `components` and a
  starting `dataModel`) and validated against the catalog.
- **Device variants** are `ui/<screen>.phone.yaml` beside the base file, only where layout really differs
  (replacing `portrait_tree`). Most screens need none (§9).
- **The game's `studio-ui.ts` manifest (#386)** lists its screens and their mount points per device class:

```ts
export const STUDIO_UI: StudioUiManifest = {
  gameId: 'shoal',
  controls: 'tap',
  screens: {
    play: { file: 'ui/play.json', mount: 'full', renderer: 'dom' },          // HUD + GameView for the reef
    settings: { file: 'ui/settings.json', mount: { web: 'center', phone: 'bottom-sheet' }, renderer: 'dom' },
    reefStats: { file: 'ui/reef-stats.json', mount: { web: 'top-left' }, renderer: 'canvas' },
  },
};
```

- **Saves are untouched.** Screens bind to state through the data model; they never own saved data.

### 7.2 How each `ui.yaml` part converts

| `ui.yaml` part | Becomes |
|---|---|
| `layout_tree` / `layouts.<id>.tree` | The screen's root Column or Row tree |
| `flex: n` | `weight: n` |
| `height: 0.12` / `width: 0.3` (fractions) | `@metadata.rfd.size: 0.12` on the child; the studio renderers honour it, stock renderers ignore it and fall back to natural size |
| `portrait_tree` | `ui/<screen>.phone.yaml`, or renderer phone rules when only wrapping differs |
| `regions.<id>.component` + `bindings` | The component at that id, with `@path` bindings into the data model |
| `screens:` and per-screen blocks (Dissonance `title_screen`, `map`, `combat`…) | One `ui/<screen>.yaml` each |
| `tabs:`, `header:`, `footer:` | Tabs, `AppHeader`, `AppFooter` |
| `event:` on buttons | `action.event.name` |
| Game-specific config blocks (`battle_view` skin, stances) | Move to `data.yaml` or a host data file; not UI |
| Native `view.lua` `{layout, slots}` | `layout` picks the screen; each slot's fields become `updateDataModel` values at `/slots/<id>/…`; the screen binds to them. `view.lua` keeps its validation, now against the catalog |

In the JSON, the studio hints written here as `@metadata.rfd.*` live under `"@metadata": {"extensions": {"rfd": {…}}}`, because `@a2ui/web_core` 1.0 rejects other `@metadata` keys (ADR-038). `@metadata.rfd.size` is shorthand for that path.

### 7.3 Keeping the native hosts working (the bridge)

The Rust host core (`hosts/core`) and the Miyoo cannot read A2UI yet, and the Miyoo is a supported device for
`chimera_wilds` (ADR-028). So:
1. **A2UI is the only source.** For a game with a native target, the build compiles its A2UI screens **down** to the
   framework `ui.yaml` shape (`layouts` with `tree` and `portrait_tree`, fractions from `@metadata.rfd.size`,
   weights to `flex`). The generated file is marked generated and is never edited by hand.
2. `studio/contract.py`'s screen check keeps running on the generated layouts at 640x480 and 360x800, so the native
   proof does not lapse during the migration.
3. Later (decision 3), a native A2UI renderer in `hosts/core` (Rust, using `layout.rs`'s `wrap`/`fit`/`width_of` and
   a flex pass ported from the same algorithm as the canvas adapter) reads the screens directly and the bridge is
   deleted. Until then only catalog components marked `native` may appear on a native game's screens.

### 7.4 Readers to move, in order

1. Build step and validator (new): YAML to A2UI JSON, catalog check, generated native layouts.
2. `studio/loader.py` loads `ui/`; falls back to `ui.yaml` while a game is unmigrated.
3. `studio/contract.py` validates A2UI screens and generated layouts; `validate_ui` accepts both during migration.
4. `studio/new_game.py`, `studio/game_templates/*`, `studio_mcp/scaffold.py`, `studio_mcp/tools.py`: new games are
   scaffolded with `ui/` only, from the first migration phase on.
5. TS loaders (`ts/tests/test_loader.ts`, `horse_racing/App.tsx`) read the compiled JSON.
6. `renderers/pygame` (Python tools): reads the generated layouts only; no A2UI renderer planned.

### 7.5 Migration order and the end state

| Wave | Games | Why this order |
|---|---|---|
| 0 Pilot | Shoal settings (new screen) | Smallest real use, both renderers |
| 1 Simple screens | Shoal, Slither Rogue, Choke Point, Wire Rust, Scrapcrawl | Mostly HUD plus `GameView` |
| 2 Panel-heavy | Brewfield, Mutant Battle Ball, SlimeWorld, Slime Coin | Many studio components; proves the inventory |
| 3 Multi-screen | Dissonance (incl. `NodeMap`), Horse Racing | Screen sets, tabs, mixed `GameView` |
| 4 Native-target | Chimera Wilds, Chimera Scrapyard, framework templates | Need the bridge (§7.3); Miyoo proof re-run after each |

End state: no hand-written `ui.yaml` in the repo. Native games carry a generated one only until the native renderer
lands. Retired games keep their `ui.yaml` read-only (retirement pattern).

## 8. The canvas adapter

### 8.1 Shape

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
              host canvas (game's own canvas, an overlay canvas, or an offscreen canvas for three.js)
```

The layout and hit-testing parts are pure functions, tested in vitest without a browser (logic purity rule).
**Only one file imports `@a2ui/web_core`**: an `A2uiCore` wrapper (`load(screen)`, `setData(path, value)`,
`onAction(fn)`, `nodes()` as a signal). If the package changes or has to be replaced, one file changes.

### 8.2 Layout engine

A2UI layout is a small flex subset: Row, Column, List, `justify`, `align`, `weight`, the studio size hint, and
intrinsic sizes from text and images. Options checked (ADR-037):

| Option | For | Against |
|---|---|---|
| **Hand-rolled TS flex subset, ported from `engine/ui/resolver.lua`** (recommended) | Same algorithm the native side already trusts, so the Rust port can match it; synchronous; tiny; deterministic; covers exactly A2UI's enums | We own its bugs; needs an intrinsic-size pass (the resolver has none) |
| Yoga (`yoga-layout`, MIT, WebAssembly) | Complete flexbox | WebAssembly in every standalone itch build, asynchronous load, cannot run on the native host |
| Taffy (Rust, MIT) | Could serve the Rust host | Needs a WebAssembly build for the web; two engines to keep matching |

Two passes: measure intrinsic sizes bottom-up, then place top-down, spacing from tokens. Yoga is the fallback if
parity tests (§8.9) show the subset cannot match the DOM renderer.

### 8.3 Text measuring and wrapping
- `ctx.measureText` with a per-font width cache; greedy line breaking on spaces, then by character; ellipsis at a
  `maxLines` hint.
- Markdown subset: `#`/`##` headings, bold, italic, line breaks. Anything else draws as plain text.
- Fonts from the token file; first layout waits for `document.fonts.ready`. Backing store scaled by
  `devicePixelRatio`; layout in CSS pixels.

### 8.4 Hit-testing, input and focus
- **Pointer and touch:** a hit list (`{id, rect, z}`) after layout; the top-most interactive rect wins. Touch
  targets at least 44 px on `mk-phone`, padded around small controls.
- **Intents, not devices** (ADR-025 §8): the adapter listens to the Studio UI input layer (#377). `move focus`
  walks focusable components in reading order with a nearest-neighbour rule inside Rows; `select`/`confirm`
  activates; `cancel` closes a Modal; `switch tab` drives Tabs. List, grid, tabs and modal focus follow
  `engine/framework/focus.lua`'s rules, so web, canvas and native move the same way.
- **Focus ring** drawn only after a non-pointer intent. Sliders and pickers take drag and left/right intents.
- **Pass-through:** pointer events that hit no A2UI rect, or land in a `GameView` rect, go to the game.

### 8.5 Theming
- One token file, `ts/src/ui/a2ui/tokens.ts` (colours, radii, spacing, font stack, sizes per device class). The DOM
  renderer turns it into CSS variables; the canvas adapter reads the object; a generated copy feeds the native
  host's palette.
- Starts from the basic catalog guide's defaults (16 px body, 8 px leaf margin, 8 to 12 px card radius, 16 px
  padding, 24 px icons) and the studio look (`FactionTheme`, site-kit tokens #342). A game may override tokens in
  its manifest. A2UI JSON never carries colours.

### 8.6 Text entry
A focused TextField on canvas puts a real `<input>` over its rect, syncs to the data model and goes away on blur.
TextField is web-only in the catalog; native screens use ChoicePicker.

### 8.7 Accessibility trade-offs
- DOM renderer: full screen-reader support through `@accessibility`.
- Canvas adapter on the web: a **hidden DOM mirror** of the interactive nodes over the canvas rects, with
  `aria-live` for `@accessibility.live`. It also gives e2e tests stable selectors.
- Native host: none for now; large text and contrast come from tokens.
- A screen that must be fully accessible mounts with the DOM renderer.

### 8.8 How it plugs into each host

| Host (ADR-025) | Path | Notes |
|---|---|---|
| Web, React games (GameShell) | The studio's own small DOM renderer on `web_core` (ADR-038, in place of Lit) into HUD zones via `hud.mount`/`hud.modal` | Plain DOM works in React 18 and vanilla pages; avoids depending on `@a2ui/react`'s React version |
| Web, canvas games | Canvas adapter on an overlay canvas in the HUD stack, or after the world on the game canvas | Overlay preferred: the game loop is untouched |
| Web, three.js kit | DOM for flat panels; canvas adapter to an offscreen canvas as a texture for in-world panels | In-world panels wait for the Quest (lapse guard) |
| Meta Quest 3S | Flat panel as web; immersive via texture, ray to pointer, trigger to `select` | After the device is in hand |
| Android, Desktop | Same as web | Phone and tablet sizes cover Android |
| Miyoo and PC native hosts | Generated layouts now (§7.3); native A2UI renderer in `hosts/core` later | Decision 3 |
| `renderers/pygame` | Generated layouts only | Tools |

**Native A2UI renderers for a mobile build.** Flutter and SwiftUI support 1.0; Compose supports 0.9.1 with 1.0
announced. Each would be a new app stack that ADR-025 and ADR-026 do not include (the native route is Rust, and
iPhone and iPad are unsupported). Android is served now through the web hosts. A future Bevy client would get its
own renderer under the chassis conventions, porting the same layout pass as `hosts/core`.

### 8.9 Parity tests against the reference web renderer
The DOM renderer is the reference. Parity is layout and behaviour, not pixels.
1. **Fixtures:** `ts/tests/fixtures/a2ui/*.json`, one per component, one per migrated screen, plus edge cases.
2. **Layout parity:** headless Chromium (Playwright is already a dev dependency) records each component's box by
   id from the DOM renderer; the canvas adapter's layout pass exports its rects for the same fixture and viewport.
   Match within 2 px or 2 percent at 390x844, 820x1180 and 1280x800.
3. **Native parity:** the generated layouts (§7.3) are resolved at 640x480 and 360x800 by the existing resolver and
   compared with the canvas adapter's rects at the same sizes, so web and native stay in step during migration.
4. **Behaviour parity:** the same scripted inputs give the same `action` messages and data model from both web
   renderers.
5. **Spec conformance:** the applicable `conformance/core` suites run against `A2uiCore`, once their format is checked.
6. **Migration parity:** for each migrated game, its old `ui.yaml` and its new A2UI screen resolve to the same
   region rects (within tolerance) at the contract's viewports, before the `ui.yaml` is deleted.

## 9. Cross-device: the scoped views that already exist

A2UI has no media queries. Device scoping stays where it already lives:
- **Device class** (`mk-phone`, `mk-tablet`, `mk-desktop`) and `/device/touch` go into each surface's data model;
  on native hosts, the device profile sets them.
- **Renderer rules per class**, the same in DOM, canvas and (later) native:
  - `mk-phone`: Modal becomes a bottom sheet in `bottom-center`; Rows marked `@metadata.rfd.wrapOnPhone` wrap to
    Columns; 44 px touch targets; bottom zones lift above the move pad (`--mk-lift`); safe areas from `--mk-safe-*`.
  - `mk-tablet`: centered dialog; two-column CardGrid where it fits.
  - `mk-desktop`: centered dialog, hover states, keyboard focus ring.
- **Mount points per class** come from the manifest, so a game picks HUD zones, not pixel positions.
- **Screen variants** (`ui/<screen>.phone.yaml`) only when a layout truly differs; the validator warns when a
  variant drifts from its base's actions.
- **Input** always arrives as intents, so touch, mouse, keyboard, gamepad, d-pad and controller ray need no
  per-screen code.

## 10. Pilot: one shared Settings panel, shown in Shoal

Every game needs one; the HUD already has the pieces (`soundToggle`, the `?touch` override); it exercises
CheckBox, ChoicePicker, Slider and Button with focus; and Shoal is a stable canvas game on the enrollment list, so
the same JSON is drawn by the DOM renderer **and** the canvas adapter over the reef. Contents: sound on/off,
volume, controls (auto, touch, mouse), reduced motion, close.

## 11. Phases and test anchors

Each phase becomes one directive under `docs/directives/` in the RFD Method format. Floors are written at directive
time from a real run.

| Phase | Delivers | Test anchors (vitest unless noted) |
|---|---|---|
| **P0 Decide and vet** | ADR-038 records decision 1 (Robert's words) and the verdicts on 2 and 3. `@a2ui/web_core` vetted (ADR-026/037), pinned (ADR-031), Zod and signals versions checked against `ts/` (Zod 4.6 in use) | `test_a2ui_dependency_record` |
| **P1 Catalog, format, build** | `rfd-studio` catalog with §5.1 and the first studio components (StatBar, StatDisplay, Badge, Panel, GameView); YAML to JSON build; validator with hard-word errors and targets; `A2uiCore` wrapper; native layout generator | `test_a2ui_catalog_schema`, `test_a2ui_yaml_to_json`, `test_a2ui_unknown_component_error`, `test_a2ui_target_check`, `test_a2ui_core_wrapper` (mocked core), pytest `test_a2ui_generated_layouts` (generated layouts pass `studio/contract.py`) |
| **P2 DOM path and pilot** | DOM renderer in HUD zones (the pilot built its own small one in place of Lit; ADR-038); Settings panel in Shoal; device-class data and phone bottom sheet | `test_a2ui_mount_zones`, `test_a2ui_device_class_data`; e2e (pytest `-m e2e`): Settings opens, toggles, closes at 390x844 touch, 820x1180 touch, 1280x800 mouse; no overflow in any HUD zone |
| **P3 Canvas layout and paint** | Measure, layout, paint for read-only components | `test_a2ui_canvas_layout_justify_align`, `test_a2ui_canvas_layout_weight`, `test_a2ui_size_hint`, `test_a2ui_text_wrap` (mocked `measureText`), e2e `test_a2ui_canvas_parity_layout` |
| **P4 Canvas input, focus, a11y** | Hit map, intents, focus ring, inputs, TextField overlay, DOM mirror; Settings drawn on canvas in Shoal | `test_a2ui_hit_test`, `test_a2ui_focus_order` (matches `focus.lua` cases), `test_a2ui_intent_map`, `test_a2ui_gameview_passthrough`, e2e `test_a2ui_canvas_parity_actions` |
| **P5 Migration waves 1 to 3** | Loader and contract read `ui/`; scaffolds write `ui/` only; remaining studio components (CardGrid, CardRow, SlotRow, DataTable, HistoryList, ProgressTrack, Currency, AppHeader/Footer, TitleCard/EndCard, NodeMap); one PR per game, its `ui.yaml` deleted after migration parity passes | Per game: `test_a2ui_migration_parity_<game>`, that game's existing tests unchanged; `test_scaffold_writes_ui_dir` |
| **P6 Native wave 4** | Chimera Wilds, Chimera Scrapyard and templates on A2UI through generated layouts | `studio/contract.py` passes on generated layouts; Miyoo run re-recorded for `chimera_wilds` (ADR-028 evidence) |
| **P7 Native renderer (decision 3)** | A2UI renderer in `hosts/core` for `native`-target components; bridge deleted | Rust tests on the shared fixtures, rects compared with the TS layout pass; Miyoo photo before any "supported" claim |

Out of scope: runtime UI generation by a model, Flutter/Compose/SwiftUI apps, `chimera_wilds` web work,
restyling screens that already work.

## 12. Decisions

1. **Format home: decided by Robert (Dec 10).** A2UI replaces `ui.yaml` wherever it can; missing components are
   built; non-compatible parts are listed and coexist through `GameView`.
2. **Canvas layout engine** (recommended answer in use): a hand-rolled TypeScript flex subset ported from
   `engine/ui/resolver.lua`, with Yoga as the fallback. Alternative: Yoga from the start.
3. **Native renderer timing** (recommended answer in use): keep the Miyoo on generated layouts until the web and
   canvas work passes, then build the `hosts/core` renderer (P7), under ADR-025's lapse guard. Alternative: start
   the native renderer alongside P3 so Scrapyard's front menu uses A2UI on the handheld sooner.

Smaller choices made inside this plan, logged for reversal: fractions as `@metadata.rfd.size` (stored under `@metadata.extensions.rfd`); YAML authoring
compiled to JSON; screen-level pieces written as screens rather than components; TextField web-only.

## 13. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| `@a2ui/web_core` API thinly documented, published as 0.x | Breaking changes on update | Pin it; only `A2uiCore` imports it |
| Dependency versions (Zod, signals) clash with `ts/` | Build or type errors | P0 checks first |
| Spec moves (1.1 in requirements gathering) | Catalog churn | Target 1.0 only; `protocolVersion` declared |
| Two formats during migration | Confusion over which wins | Loader prefers `ui/`; validator rejects a game with both hand-written; migration parity before deletion |
| Native proof lapses during migration | Miyoo "supported" status at risk | Bridge keeps `studio/contract.py` and the Miyoo build on the same layouts; re-run proof after wave 4 |
| Size hints ignored by stock renderers | Screens look different in a stock A2UI viewer | Acceptable: studio renderers are the product; fallbacks keep screens usable |
| Canvas text entry and accessibility | Weaker than DOM | DOM overlay, hidden mirror, DOM renderer for screens that must be accessible |
| Bundle size in standalone itch builds | Slower loads | Measure in P2; canvas-only games skip the DOM renderer |
| Stacked base: #377 and #386 still open | P2 cannot merge first | P1 needs none of them; P2 waits for #377 |
| Devices without proof | Over-claiming | ADR-025 statuses: "expected" or "emulated" until proven |

## 14. Sources
- https://developers.googleblog.com/en/a2ui-1-0-generative-ui
- https://a2ui.org/specification/v1.0-a2ui/
- https://a2ui.org/specification/v1.0-basic-catalog-implementation-guide/
- https://a2ui.org/specification/v1.0-evolution-guide/
- https://a2ui.org/concepts/catalogs/
- https://a2ui.org/concepts/sdks/
- https://a2ui.org/ecosystem/renderers/
- https://a2ui.org/guides/client-integration/
- https://cdn.jsdelivr.net/npm/@a2ui/web_core@0.17.0/README.md (the pilot pins 0.17.0)
- Repo: `games/*/ui.yaml`, `studio/game_templates/*/ui.yaml`, `studio/contract.py`, `studio/loader.py`,
  `engine/framework/view.lua` and `focus.lua`, `engine/ui/resolver.lua`, `hosts/core/src/layout.rs`,
  `hosts/miyoo/README.md`, `hosts/pc/README.md`, `renderers/pygame/`, `studio_mcp/`, `ts/src/ui/components/`,
  ADR-008, ADR-025, ADR-026, ADR-028, ADR-029, ADR-031, ADR-035, ADR-037; branch `grok/studio-ui-framework`
  (`docs/design/studio-ui-framework.md`, `ts/src/mobile/`); PRs #365, #377, #386, #319.

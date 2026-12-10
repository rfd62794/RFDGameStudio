---
status: accepted
date: 2026-12-10
decision-makers: Robert Floyd Dugger
consulted: Claude
informed: Agents working in RFDGameStudio
---

# ADR-038: A2UI is the studio UI framework, with a canvas adapter

*Format: MADR 4.0.0 (Markdown Architectural Decision Records).*

**Owner decision, 2026-12-10**, in his words: "If the AI2 UI framework helps replace what I was trying to do with
the YAML files, I fully approve that because it looks like a much more seamless framework. If there are not
components, then we build our own to adapt into it or note them as non-compatible. There's going to be some that
aren't compatible, obviously, like sprites and such. But we want to look to make it as compatible and use it as a
framework because it looks a lot more seamless across devices."

Same day: "Can you put some sub-agents to actually design this, set it up for a demo to see if it actually works?
Carry it to full completion and deployment."

**Plan:** `docs/design/a2ui-studio-ui-plan.md` (PR #405, revision 2).
**Related:** ADR-008 (shared UI), ADR-025 (devices, intents, hosts), ADR-026 and ADR-037 (reuse and records),
ADR-029 (hard and soft words), ADR-031 (pins). ADR-027 (#319) is not touched by this record.

## Context and Problem Statement

Games describe their screens in `ui.yaml` (two shapes) and native `view.lua` slots. Each renderer reads them its
own way, and device variants live in `portrait_tree`. A2UI 1.0 (Google, Apache-2.0) describes a screen as a flat
list of components plus a data model, drawn by each platform with its own widgets. No canvas or game-engine A2UI
renderer exists.

## Decision Outcome

1. **Format home (Robert's decision).** A2UI 1.0 replaces `ui.yaml` wherever a screen is components and data.
   Missing components are built in the `rfd-studio` catalog. Parts drawn per frame or from sprites stay game code
   inside a `GameView` component.
2. **Canvas layout engine (recommended answer, in use until Robert rules otherwise).** A hand-written TypeScript
   flex subset, one box model shared with the DOM renderer through `ts/src/ui/a2ui/tokens.ts`. Yoga is the fallback
   if browser parity cannot be met.
3. **Native renderer timing (recommended answer, in use).** The Miyoo and PC hosts keep their current layouts until
   the web and canvas renderers pass; the `hosts/core` renderer comes later under ADR-025's lapse guard.

### What the pilot (wave 0) built

| Piece | Where |
|---|---|
| Core wrapper, the only importer of `@a2ui/web_core` 0.17.0 | `ts/src/ui/a2ui/core.ts` |
| `rfd-studio` catalog (10 basic components copied from web_core's v1 basic catalog, plus Panel, StatBar, Badge, GameView) | `ts/src/ui/a2ui/catalog/rfd-studio.catalog.json` |
| YAML screen build and validator (`npm run a2ui:build`, `--check`) | `ts/src/ui/a2ui/build.ts`, `ts/tools/a2ui-build.ts` |
| Tokens and device classes | `ts/src/ui/a2ui/tokens.ts` |
| DOM renderer | `ts/src/ui/a2ui/dom/` |
| Canvas adapter (layout, text, paint, hit map, focus, adapter, hidden DOM mirror) | `ts/src/ui/a2ui/canvas/` |
| Shoal Settings screen (Sound, Volume), drawn by DOM or (`?a2ui=canvas`) canvas | `ts/src/games/shoal/ui/settings.yaml`, `components/ShoalSettings.tsx` |
| Tech demo, both renderers side by side from one JSON (Shoal's screen plus Controls and Reduced motion, which only show the data model) | `ts/src/standalone/a2ui_demo/` (screen in `ui/settings.yaml`), `npm run build:a2ui_demo`, deploys to `/arcade/a2ui_demo/` |

The Settings chunk Shoal loads on first use (the A2UI core and both renderers) is about 133 kB gzipped.

### Choices made inside the pilot (reversible; this table is the record)

| Question | Choice | How to reverse |
|---|---|---|
| Official Lit renderer or our own DOM renderer | Our own small vanilla DOM renderer. `@a2ui/lit` 0.17.0 supports 1.0 but only through its own `SurfaceModel` and themed elements, which would bypass the core wrapper, break the one-importer rule, and need overrides for `data-a2ui-id`, tokens and the phone bottom sheet | Add `@a2ui/lit` 0.17.0 and `@a2ui/markdown-it`, expose the `SurfaceModel` from `core.ts` |
| Where studio hints go | `'@metadata': {extensions: {rfd: {...}}}`, because web_core 1.0 rejects any other `@metadata` key (the plan said `@metadata.rfd`) | Change when the spec allows it |
| How renderers find an input's data path | Optional `A2uiNode.bindings` (prop to JSON Pointer) set by the core | Replace with a `core.bindingOf(id, prop)` method |
| Device classes | The rule from the Studio UI framework branch (#365): short side under 600 phone, up to 1024 tablet, else desktop. Copied, because #365, #377 and #386 are still open | Import from `ts/src/mobile/` once #365 merges |
| Mounting | Pilot mounts directly in Shoal and the demo, not in #377's HUD zones, so it can merge before the open stack | Move to `hud.mount` when #377 merges |
| Modal close | 1.0's Modal has no close action, so `@metadata.extensions.rfd.dismiss` names the dismiss Button; Escape, scrim and that Button close it in both renderers | Pick another convention in `dom/mount.ts` and `canvas/focus.ts` |
| Touch targets | 44 px on phone and tablet, 32 px on desktop | `A2UI_TOKENS` |
| `justify: stretch` | Packs like `start`, as the official Lit renderer does | `canvas/layout.ts`, `dom/styles.ts` |
| `native` targets in the catalog | Declared and checked by the validator only. No native layout generator or native renderer exists yet; the Shoal screen targets web and canvas | Built in phases P1 (generator) and P7 (renderer) of the plan |
| Shoal volume | A new master volume on Shoal's sound engine, not saved between sessions | `ts/src/games/shoal/utils/sound.ts` |
| Shoal's Controls and Reduced motion | Not on Shoal's screen: Shoal has no input mode to switch and no decorative motion to reduce, and a setting that changes nothing is not shown. They stay on the demo's screen to exercise ChoicePicker and a second CheckBox | Add them to `ts/src/games/shoal/ui/settings.yaml` once Shoal reads them |
| Pointer input under a canvas overlay | The adapter leaves events it does not hit alone (no `preventDefault`), but an overlay canvas does not hand DOM events to the elements beneath it. The host forwards them itself (`hitAt` says whether a point is the surface's) or keeps the overlay no larger than the surface needs, as Shoal's Settings layer does while closed | Mount the surface on the game's own canvas with `rect` |

### Proof

- Vitest: catalog, YAML build, unknown component and target errors, real web_core wrapper, device-class data, DOM
  renderer, the canvas layout, text, hit, focus and intent tests, behaviour parity through the real core at 390x844,
  820x1180 and 1280x800, the dependency record (`test_a2ui_dependency_record`).
- Browser layout and action parity: `tests/e2e/test_a2ui_canvas_parity.py` (pytest `-m e2e`). It needs Playwright's
  Chromium and skips without it. **It has not run yet**: the pilot was built where no Chromium is installed. It must
  pass on a machine with Chromium before this ADR's PR merges, and its result is recorded in that PR.
- No device is claimed. Phone and tablet sizes are emulated (ADR-025).

## Consequences

- New screens are written as A2UI in `ui/<screen>.yaml`; `ui.yaml` is retired game by game (plan §7.5).
- One direct runtime dependency (`@a2ui/web_core`, pinned exactly, imported by one file) plus the 10 packages it
  pulls in, all recorded with their versions in `docs/assets/third-party.yaml` (checked against the installed
  versions by `test_a2ui_dependency_record`).
- The canvas adapter has weaker accessibility than the DOM renderer; a screen that must be fully accessible mounts
  with the DOM renderer.

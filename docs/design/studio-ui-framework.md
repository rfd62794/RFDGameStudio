# Studio UI framework: input, viewport, HUD manager, shared components, enrollment

Status: core in progress (Dec 3, 2026). Owner: grok (mobile revamp). Approved by Robert on Dec 3, 2026 at 10:20 PM ET:
"make a reusable framework for this for the RFD Game Studio, and continue enrolling ALL Demos into it, as well as a
Shared UI/HUD Manager/Layer/Components."

## Goal

Every arcade demo works on phone (390x844, touch), tablet (820x1180) and desktop (1280x800). Enrolling a demo should
be a small, declarative change: one manifest object and one call, not a rewrite. This builds on what already
ships, `ts/src/mobile/` (#365), and grows it. It does not replace anything.

Non-goals:
- A new game engine.
- A React-only design. Canvas, vanilla and React games must all be able to use it.
- Restyling games that already work.
- Touching `chimera_wilds`.

## Layers

```
 game code ──► actions ◄── Input layer (keyboard · mouse/touch · move pad · action buttons · gamepad)
     │
     ▼
 HUD Manager (named zones + one z-index ladder) ◄── shared components (ts/src/ui, ts/src/mobile/hud)
     │
     ▼
 Viewport layer (viewport-fit, safe areas, --mk-vv-gap, device class, arcade pill reserve)
```

### 1. Viewport layer (exists: `viewport.ts`, `arcadeBack.ts`)
- Sets `viewport-fit=cover` and the `mk-phone` / `mk-tablet` / `mk-desktop` classes.
- `--mk-vv-gap` tracks how much of the page the browser's own bars cover.
- `--mk-top-reserve` is set when the site's arcade return pill is present. GameShell pages hide the pill (`mk-own-back`) because they have their own back button.
- `--mk-hud-scale` scales HUD chips/text (`0.9..1.3` on touch-size screens, `1` on desktop), and `hudZones.ts` exposes `applyZones()` for `--mk-z-<zone>-*` and `--mk-hud-lift`.

### 2. Input layer (new: `input.ts`)
Games declare **actions**, not keys (movement via `WASD`/arrows, move pad, and left stick is always wired to `vector()` / `onVector`):

```ts
const actions: InputAction[] = [
  { id: 'fire', keys: [' '], pad: [0], touch: 'button', label: 'FIRE' },
  { id: 'pause', keys: ['Escape', 'p'], pad: [9] },
];
```

- `createInput({ actions, onAction, onVector })` listens to the keyboard and polls the Gamepad API only while a pad is connected (and the window is focused/visible), so idle cost is zero. It emits `'down'` and `'up'` (`ActionPhase`) per action with source `'key' | 'pad'`, plus the move vector, and clears held state on `blur`, `visibilitychange`, or gamepad disconnect.
- Touch reuses the kit's move pad and action buttons. They already dispatch synthetic key events, so a game that only listens to keys keeps working unchanged. That's the backward-compatible path.
- Mouse/touch scheme switching stays in `touch.ts` (auto-on rule, `?touch=1|0`).

### 3. HUD Manager (new: `hud.ts`)
- One non-stacking, pointer-transparent root `#studio-hud` holding `position: fixed` **named zones**. Each zone is a flex container placed with the safe-area and top-reserve variables so zone `z-index` values participate directly in the document stacking context. Zones:
  - `top-bar`, `top-left`, `top-right`
  - `banner` (under the top bar)
  - `center` (start/end cards, at `LADDER.modals` = `50`)
  - `bottom-left`, `bottom-center`, `bottom-right` (controls)
  - `toast` (at `LADDER.toasts` = `30`)
- **One z-index ladder**, from ElderIchor `content/ui/layers.json`: world 0, hud 10, popovers 20, toasts 30, nav 36, sheets 40, modals 50, debug 90. `.mk-pad` and `.mk-actions` (`styles.ts`) sit at `z-index: 35` (below `sheets: 40` and `modals: 50`, above `hud: 10`).
- API:
  - `hud.mount(zone, el, { order })`
  - `hud.toast(text, ms)`
  - `hud.banner(text | null)`
  - `hud.coach(id, text)`: shown once per browser, dismissed by tap
  - `hud.modal(el)`
  - `hud.soundToggle({ muted, set, zone })`
  - `hud.clear()`
  - `hud.destroy()`
- Phone rules: the bottom zones and toasts lift above the move pad (`--mk-lift`), and the top bar never sits under the arcade pill.

### 4. Shared components
Shared pure HUD helpers and React wrappers live in `ts/src/ui/hud/` (harvested via `docs/design/studio-component-harvest.md`) alongside `ts/src/ui/components/` (`Button`, `Badge`, `StatBar`, `Modal`, `TitleScreen`, `EndStateScreen`…); `ts/src/mobile/hud.ts` owns the DOM zone manager (`createHud`) so canvas, vanilla, and React games share one non-conflicting surface.

| Component | Source to reuse | Lives in | Status |
| --- | --- | --- | --- |
| Move pad, action buttons | ElderIchor movepad/touchctl (already in kit) | `ts/src/mobile/movePad.ts` | done (#365) |
| Toast, banner, coach hint (DOM zones) | ElderIchor `toasts` layer; Ready Hands `coach.js` | `ts/src/mobile/hud.ts` | core PR |
| Sound toggle (DOM zone) | Ready Hands `sound.js` mute | `ts/src/mobile/hud.ts` (`soundToggle`) | core PR |
| Harvested HUD helpers (`bestRecord`, `shake`, `confirm`, `soundPrefs`, `SoundToggle`, `share`, `coach`) | Studio component harvest | `ts/src/ui/hud/` | on `main` |
| Chips, bars, buttons, start/end cards | `ui/components/Badge`, `StatBar`, `Button`, `TitleScreen`, `EndStateScreen` | `ts/src/ui/components/` | exists |

**Alignment with the component harvest:**
- This framework owns `ts/src/mobile/{input,hud,enroll,react}.ts` and the zone/layer contract (`createHud`, `LADDER`, `HUD_ZONES`, `enrollGame`).
- `ts/src/ui/hud/` owns pure/React helpers (`createBestRecord`, `createShake`, `createConfirm`, `createSoundPrefs`, `SoundToggle`, `summarizeRun`/`shareRun`, `createCoach`/`createOnceHint`). None of those symbol names overlap `ts/src/mobile/`.

### 5. Enrollment (new: `enroll.ts`)
Each game gets one declarative manifest, next to its entry point (`studio-ui.ts`):

```ts
export const STUDIO_UI: StudioUiManifest = {
  gameId: 'facility_escape',
  controls: 'tap',            // 'none' | 'tap' | 'pad' | 'pad+actions'
  actions: [],                // for 'pad+actions'
  hud: { coach: 'Tap a highlighted cell to move.' },
  layout: { boardFirstOnPhone: true },   // hints a game's CSS can read via html classes
};
```

`enrollGame(STUDIO_UI)` does three things:
- Mounts the viewport shell, the input layer (with the kit pad and buttons when touch is on) and the HUD.
- Sets `html[data-studio-game]` and `html.su-controls-<kind>` so a game's CSS can respond.
- Returns `{ manifest, scheme, input, hud, destroy }`.

React games call `useStudioUi(STUDIO_UI)` (imported from `ts/src/mobile/react.ts`) instead. Calling it twice is safe: GameShell already mounts the shell, and enrolment reuses that.

**Backward compatible:**
- `mountMobileKit` and `mountMobileShell` stay as they are and become thin wrappers.
- A game that never enrolls behaves exactly as today.
- Migration is one PR per game, with no big-bang change.

## Verification standard (every PR)
- Headless Chrome on the box at the three sizes, with touch at phone size.
- `verify/hud.mjs` checks for no horizontal overflow, no clipped controls and no pill over the title, then runs a game-specific step proving the core action works by touch or click.
- Screenshots are kept under `/workspace/mobile-kit-work/verify/<game>/`.
- Unit tests for every pure piece (`ts/tests/test_studio_ui.ts`).

## Enrollment tracker

Kit PRs are the HUD fixes. The framework column is the move onto `enrollGame`. Framework core: #377.

| Game | Kind | Phone today | Kit PR | Framework PR | Notes |
| --- | --- | --- | --- | --- | --- |
| systemic_extract | external | fixed | #365 | #382 (open) | pad + CHARGE/BUILD/USE; verified identical to #365 at 3 sizes |
| slither_rogue | studio | fixed | #365 | next | uses `detectFromWindow` only; needs a manifest plus GameShell hook |
| factory_idle | external | fixed | #367 | after #367 merges | `main.tsx` calls `mountMobileShell`, so `controls: 'tap'` |
| grainworks | studio | fixed | #368 | next | GameShell mounts the shell; add manifest |
| facility_escape | external | fixed | #371 | after #371 merges | same as factory_idle |
| house_of_kings_collab | studio | fixed | #372 | next | GameShell; add manifest |
| dissonance, slimeworld, shoal | studio | no overflow, 1 small tap target each | | enroll | live audit Dec 3 ~10:45 PM ET; no page errors. Shoal's canvas is 390 wide and 987 tall (page scrolls) |
| horse_racing, mutant_battle_ball, slime_coin, scrapcrawl, wire_rust, choke_point, bpo_sim, ledger, trinity_siege, 7_days_to_fry, antsim_redux, coin_pusher_arcade, planetofgreed, planetforge, gladiator_arena, succession, dissonance_prototype, slimegarden, slimebreeder, corpworld, kingmaker_squads | | not audited yet | | enroll | the audit run (`verify/live-audit.mjs`) was killed by box overload after 3 games; rerun one game at a time |
| voiddrift, voiddrift_redux | | | | last | only when everything else is done |
| character_viewer, technique_showcase, role_symbol_viewer | tool | n/a | | skip | tools, not demos |
| chimera_wilds | | | | never | out of scope |

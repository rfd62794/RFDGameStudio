# Studio component harvest

A catalog of reusable UI, HUD, input, audio and feel pieces found across every RFD demo, plus a ranked list of what to lift into the shared Studio framework.

Written 3 Dec 2026, ~11:30 PM America/New_York, as the harvest half of Robert's 10:20–10:21 PM ask: a reusable RFD Game Studio framework with a shared UI / HUD manager, layers and components, with **all** demos enrolled, *and* a pass through every demo for pieces we can adapt.

The framework worker owns the design doc `docs/design/studio-ui-framework.md` (not on `main` or `grok/mobile-kit` at the time of this writing) and the input kit at `ts/src/mobile/` (Studio PR #365). This harvest does not edit those open branches. Shared display, audio and feel helpers land in `ts/src/ui/hud/` (new) or next to the existing `ts/src/ui/components/` and `ts/src/engine/shared/` modules, and they stay free of the mobile-kit tree until #365 is on `main`.

## Scope

Surveyed at these tips (all MIT unless noted; Robert is the author / copyright holder):

| Repo | Tip | What was read |
|---|---|---|
| rfd62794/RFDGameStudio | `d733ab45` (`main`) | `ts/src/games/*` (40 demos), `ts/src/ui`, `ts/src/engine/shared`, `ts/src/hooks`, `ts/src/components`, `examples/*` (29), `games/*`, arcade manifest |
| rfd62794/RFDGameStudio `grok/mobile-kit` | PR #365, not merged | `ts/src/mobile/*`, `docs/MOBILE_KIT.md` |
| rfd62794/elderichor | `f0efa80` (`main`); Ready Hands demo at `595e3ca` (PR #367, not merged) | `games/ready-hands`, `games/lantern-run`, `games/herding`; `agents/lib` touchctl, movepad, viewport, hudzones, sound, soundbeds, particles, guidedhud, hotbar, inspectcard, meetpause, menumodes, followcam |
| rfd62794/RFD_IT_Services_Site | arcade `data/arcade.json` | Game list on the Arcade and Games pages. External GitHub links: VoidDrift, AntSim. Every other cabinet is a Studio / examples demo. |
| rfd62794/VoidDrift | `b645fa7` | `web/src/hud.ts`, `web/src/save.ts` (Rust/Bevy core is out of scope for the web kit) |
| rfd62794/TurboShells | `3d60191` | `web/src/components/hud/RaceHUD.tsx` |
| rfd62794/orblingConquest-master | `e04a9f0` | shadcn-style toast (do not copy wholesale) |
| rfd62794/OperatorGame, PyPongAI | MIT tips | Engine / research code; no portable web HUD |

Not surveyed, by standing rule: TeleseroAdminSuite2026, DialerListPulse, anything Consumr Buzz. PhantomTrader is not a game demo. Forks with a non-MIT or third-party license (RogueAsteroid, anyCreature, ai-shop, BrowserQuest, LandsOfHope.Data) were left alone.

## Placement (for the framework worker)

| Layer | Path | Owns |
|---|---|---|
| Input / viewport / safe area | `ts/src/mobile/` (PR #365) | Auto-on rule, move pad, action buttons, viewport meta, HUD *zones*, arcade back pill |
| Chrome already on `main` | `ts/src/ui/components/` | Button, Panel, Badge, StatBar, Card, Modal, TabBar, TitleScreen, EndStateScreen, OnboardingGate, ProgressIndicator, ErrorBoundary, FactionTheme, MoreGamesByMe |
| Audio / save already on `main` | `ts/src/engine/shared/sfx`, `persistence.ts`, `saveNamespace.ts` | Procedural SFX engine, localStorage load/write/clear with optional versions, `rfd:<game>:<slot>:save` keys |
| **Harvested HUD helpers (this work)** | `ts/src/ui/hud/` | Best-score / best-run, screen shake, share card, sound-pref toggle, coach / first-run hint, two-press confirm, toast / banner. Pure logic where possible; React wrappers use existing `ui/components` and `--space-*` / `--font-size-*` tokens so they fit phone, tablet and desktop. |

A new demo should register once: mount the mobile kit for input, use `ui/components` for chrome, `ui/hud` for feel, and `engine/shared` for save and sound. Adding a game should not mean copying another game's `utils/sound.ts`.

## Already shared (enrol demos; do not re-adapt)

These already live in the Studio shared layer. The gap is adoption, not invention.

| Piece | Where | Used by (on `main`) | Still rolling their own |
|---|---|---|---|
| Title screen | `ts/src/ui/components/TitleScreen.tsx` | brewfield, chimera_wilds, choke_point, dissonance, gladiator_arena, grainworks, horse_racing, mutant_battle_ball, planetofgreed, scrapcrawl, shoal, slime_coin, succession, voiddrift_redux, wire_rust | factory_idle, systemic_extract, facility_escape, 7_days_to_fry, Ready Hands (own start card), House of Kings |
| End / result screen | `ts/src/ui/components/EndStateScreen.tsx` | brewfield, coin_pusher_arcade, dissonance, horse_racing, scrapcrawl, shoal, slime_coin | slither_rogue, grainworks, Ready Hands (own end + share card), systemic_extract |
| Onboarding / first-run gate | `ts/src/ui/components/OnboardingGate.tsx` | chimera_wilds, gladiator_arena, horse_racing, planetofgreed, scrapcrawl, shoal, slime_coin, slither_rogue, succession, voiddrift_redux | dissonance (`FirstCombatHint` is a close cousin), Ready Hands coach |
| Stat bar | `ts/src/ui/components/StatBar.tsx` | chimera_wilds, dissonance, slime_coin, slimeworld | VoidDrift web HUD resource bars, TurboShells RaceHUD, almost every canvas HUD |
| Procedural SFX engine | `ts/src/engine/shared/sfx` | chimera_wilds, choke_point, dissonance, mutant_battle_ball, planetofgreed, scrapcrawl, shoal, slime_coin, slimeworld, slither_rogue, succession, voiddrift_redux, wire_rust | coin_pusher, horse_racing, early_learning_buddy, gladiator_arena (`soundEffects.ts` was the source), Ready Hands `sound.js`, factory-idle / kingmaker / bpo-sim / armory example audio.ts, systemic-extract `game/audio.ts` |
| Persistence + namespaced keys | `engine/shared/persistence.ts`, `saveNamespace.ts` | chimera_wilds, coin_pusher, dissonance, early_learning_buddy, gladiator_arena, grainworks, horse_racing, mutant_battle_ball, planetofgreed, scrapcrawl, shoal, slime_coin, slimeworld, slither_rogue, succession, voiddrift_redux | Ready Hands `save.js` / `best.js`, slime_coin `bestScore.ts` (uses persistence but its own key), many examples |
| Game loop hook | `ts/src/hooks/useGameLoop.ts` | mutant_battle_ball, shoal, slime_coin, slither_rogue | canvas games that still drive `requestAnimationFrame` by hand (grainworks, systemic_extract, coin_pusher, voiddrift_redux) |
| Mobile kit (PR #365) | `ts/src/mobile/` | Systemic Extract, Slither Rogue (on that branch) | Every other demo still on keyboard-only or a one-off touch path |

## Catalog

Quality: **A** = small, tested or obviously pure, few dependencies, ready to lift. **B** = good idea, needs a thin rewrite to drop game-specific shape or a heavy dependency. **C** = useful reference, too tied to one engine or art style to copy.

| ID | Component | Category | Source (repo @ commit, path) | Quality | Dependencies | License | How to adapt |
|---|---|---|---|---|---|---|---|
| H1 | Best score / best run | save / HUD | elderichor @ `595e3ca` `games/ready-hands/src/best.js`; Studio @ `d733ab45` `ts/src/games/slime_coin/utils/bestScore.ts` | A | `engine/shared/persistence` only | MIT, same author | One `createBestScore(key)` and one `createBestRecord` / `createRoundsRecord` in `ts/src/ui/hud/bestRecord.ts`. Sanitize, never throw, cap counters. New games use `saveKey(id, 'best')`. |
| H2 | Share card (canvas + Web Share + clipboard + download) | start/end/share | elderichor @ `595e3ca` `games/ready-hands/src/share.js` (`summarize`, `drawCard`, `shareRun`, `saveCard`) | A | Canvas 2D, `navigator.share` / `clipboard` (all feature-detected) | MIT, same author | Lift the *transport* (`shareRun` / `saveCard`) and a generic `summarize({ headline, rows, text })`. Keep Ready Hands' painted fire as a *theme plugin*, not the default. 4:5 PNG, never throws, returns `shared` / `copied` / `saved` / `cancelled` / `failed`. |
| H3 | First-minutes coach / hint target | tutorial | elderichor @ `595e3ca` `games/ready-hands/src/coach.js`; also lantern-run / herding `src/hints.js`; Studio `dissonance/components/FirstCombatHint.tsx` | A | None (pure). Display can be a `Panel` banner | MIT, same author | `createCoach({ steps })` that returns a line key and optional hint target from a small memory of what the player has already done. One-shot hints use `OnboardingGate` or the same store. |
| H4 | Screen shake | camera / feel | Studio @ `d733ab45` `ts/src/games/coin_pusher_arcade/components/render.ts` + `logic/physics.ts` (impulse 6/10/18, decay `* 0.88` per tick, floor 0.2) | A | None. Honour `prefers-reduced-motion` | MIT, same author | `ts/src/ui/hud/shake.ts`: `impulse`, `tick` (dt or per-frame factor), `offset(amount, rng)`, `prefersReducedMotion`. Coin pusher and canvas games call `offset` inside `ctx.save`. |
| H5 | Two-press restart confirm | menus / safety | Studio `examples/systemic-extract/src/game/restart-confirm.ts` | A | None, already pure | MIT, same author | Move to `ts/src/ui/hud/confirm.ts` unchanged in spirit: first press arms, second before timeout restarts, timeout returns to idle. Wire EndStateScreen / "New run" buttons through it. |
| H6 | Sound mute pref + header toggle | settings / audio | Studio `games/dissonance/utils/soundPrefs.ts` + `components/SoundToggle.tsx`; Ready Hands `sound.js` (`setMuted`, storage key); ElderIchor `agents/lib/sound.js` (master / effects / ambience / footsteps, gesture Gate) | A | `persistence` + existing `SfxEngine.setMuted` / `unlock` | MIT, same author | `ts/src/ui/hud/soundPrefs.ts` + a token-styled `SoundToggle` with a 44px min hit target. Persist mute (and later volume) under `rfd:<game>:prefs:save`. Do not fork another `AudioContext` wrapper; talk to `engine/shared/sfx`. |
| H7 | Toast / phase banner | HUD | ElderIchor Ready Hands day / dusk / night / dawn banners in `view.js` + `style.css`; Studio `engine/shared/components/AlertQueue.tsx` (Planet of Greed ops queue, too branded); orbling `src/shared/components/ui/toast.tsx` (shadcn, **do not copy**) | B | React, `ui/components/Panel` | MIT (write our own) | A tiny `Toast` / `Banner`: message, tone (`info` / `warn` / `good` / `night`), optional timeout, stacks in a HUD zone (top-center, below the arcade pill). No Radix / shadcn. |
| H8 | Code-made SFX recipes (Ready Hands table) | audio | elderichor @ `595e3ca` `games/ready-hands/src/sound.js` (`RECIPES`, per-name gap, seeded noise buffer, unlock on Play) | A | Web Audio; `SfxEngine` already covers the same primitives (`SfxTone` / `SfxNoise`) | MIT, same author | Port the *recipe table* (start, pick, chop, hit, feed, dawn, win, lose, …) onto `SfxEngine` event defs. Drop the second Web Audio stack. Gesture unlock and mute already exist on `SfxEngine`. |
| H9 | Procedural SFX engine (already shared) | audio | Studio `ts/src/engine/shared/sfx/{engine,events,types}.ts` (from gladiator_arena + slither_rogue) | A | Web Audio only | MIT, same author | Enrol remaining games; add a persisted mute (H6) and the Ready Hands recipes (H8). |
| H10 | Start card (goal + steps + Play) | start/end | elderichor Ready Hands `#intro` / `#introCard` in `main.js` + `style.css` (phone / short-height media queries, 58px Play button) | B | DOM or React `TitleScreen` | MIT, same author | Extend `TitleScreen` with optional `goal`, `steps[]` (`head` + `text`), `best` line, and a large primary Play. Do not keep Ready Hands' page-local CSS ids. |
| H11 | Touch / move pad / viewport / HUD zones | input / layout | elderichor `agents/lib/{touchctl,movepad,viewport,hudzones}.js`; already ported as Studio PR #365 `ts/src/mobile/*` | A | DOM, no UA sniffing | MIT, same author | Already the framework. After #365 merges, enrol every remaining demo. Do not fork a second pad. |
| H12 | Settings persistence | settings | elderichor Ready Hands `src/save.js`; ElderIchor `sound.js` `configure` + `bcl-sound`; Studio `dissonance` sound prefs | B | `persistence` | MIT, same author | One `prefs` slot per game (`saveKey(id, 'prefs')`) for mute, volume, reduced-motion override, touch override. |
| H13 | Pause overlay | pause | ElderIchor `agents/lib/meetpause.js` (47 lines, meeting-pause); Play page pause / settings screens; examples `7-days-to-fry`, grainworks, slither_rogue each have a one-off pause | B | DOM / React Modal | MIT, same author | A `PauseOverlay` on top of `Modal`: paused flag, resume, mute, back to arcade. Honour visibility-change to auto-pause on backgrounded phones. |
| H14 | Canvas flow particles | particles | Studio `ts/src/games/grainworks/simulation/flowParticles.ts` (85 lines, pipe-local). ElderIchor `agents/lib/particles.js` is THREE.Points + a shader ring buffer — too 3D-specific. | B | Canvas 2D or a tiny particle list | MIT, same author | A generic `ParticlePool` (spawn, age, wrap, budget) later. Grainworks' material colours stay in the game. |
| H15 | Resource / timer chips | HUD | VoidDrift `web/src/hud.ts` (resource strip + refinery / forge bars); TurboShells `RaceHUD.tsx` (money, bet, speed 1/2/4) | B | DOM / React | MIT, same author | A `HudChip` / `HudStrip` in `ui/hud`: icon, label, value, optional bar. VoidDrift and RaceHUD are good references, not copy sources (they are game-shaped). |
| H16 | Hotbar | HUD | elderichor `agents/lib/hotbar.js` (236 lines) | B | Town catalog / input | MIT, same author | Later, for inventory demos (Scrapcrawl, Factory Idle). Needs the HUD-zone layout from the mobile kit. |
| H17 | Inspect card | menus | elderichor `agents/lib/inspectcard.js` (pure catalog lookup) | B | Game catalog shape | MIT, same author | Later, for data-driven games (Scrapyard, town). Keep the pure `find` / `kindOf` idea. |
| H18 | Follow / orbit / shake camera | camera | elderichor `followcam.js`, `orbitcam.js`, `spiritcam.js` | C | THREE / town page | MIT, same author | Leave with the town. 2D canvas games should use H4 only. |
| H19 | Guided HUD / perf HUD | HUD | elderichor `guidedhud.js`, `perfhud.js` | C | Town page | MIT, same author | Dev-only; not a player-facing Studio component. |
| H20 | Sound beds / positional audio | audio | elderichor `sound.js` (attenuation, pan, mixGain, Gate), `soundbeds.js` | B | Web Audio, camera yaw | MIT, same author | The Gate / mix math is worth a later `SfxEngine` extension for 2D positional beeps. Beds stay with the town. |
| H21 | Gamepad mapping | input | **None found** in Studio `ts/` or ElderIchor games | — | `navigator.getGamepads` | — | A gap. After the mobile kit lands, add a thin gamepad → same key events the pad already emits. |
| H22 | Haptics | input | **None found** (`navigator.vibrate` unused) | — | Vibration API | — | Optional, behind a pref, never required. |
| H23 | Alert queue / daily event modal | HUD | Studio `engine/shared/components/AlertQueue.tsx`, `DailyEventModal.tsx` | C | lucide + Planet of Greed colours | MIT, same author | Too branded. Use H7 toasts instead. |
| H24 | Confetti | particles | Studio depends on `canvas-confetti` | C | third-party package | its own MIT | Keep as a game-level treat (slime_coin etc.). Do not make it a framework default. Prefer CSS / canvas if a shared "celebrate" is needed. |
| H25 | Lua framework HUD (bars, focus) | engine | Studio `engine/framework/*`, `docs/GAME_FRAMEWORK.md` templates (`battle` bars, `menu` toggles) | B | Lua runtime | MIT, same author | Already the data-first path for *new* Lua games. Web TS demos should keep using `ui/components` + `ui/hud`. No change this pass. |

## Ranked adoption list

Do these next, as small PRs, each with tests, each usable on phone, tablet and desktop (pure helpers are device-agnostic; React / CSS pieces use tokens, a 44px minimum hit target, and short-height / narrow media queries). Provenance (source repo + commit) lives in the file header.

| Rank | ID | PR theme | Why first | First demos to enrol after the helper lands |
|---|---|---|---|---|
| 1 | H1 | `ui/hud/bestRecord` | Three copies already, tiny, unblocks end screens | slime_coin (replace `bestScore.ts`), Ready Hands (when #367 / Studio port lands), slither_rogue, coin_pusher |
| 2 | H4 | `ui/hud/shake` | Ten-line idea used in one game, wanted by every impact / hit / coin drop | coin_pusher_arcade (switch over), slither_rogue, mutant_battle_ball, systemic_extract |
| 3 | H5 | `ui/hud/confirm` | Already a pure 40-line module in an example; stops accidental new-run on phones | systemic_extract (move), grainworks, factory_idle, facility_escape, Ready Hands |
| 4 | H6 | `ui/hud/soundPrefs` + `SoundToggle` | Mute is re-rolled per game; `SfxEngine` already plays | dissonance (replace), every game already on `SfxEngine`, then coin_pusher / horse_racing |
| 5 | H2 | `ui/hud/share` | Ready Hands just built a careful share stack; every end screen should offer it | Ready Hands, slime_coin, slither_rogue, shoal, scrapcrawl |
| 6 | H3 | `ui/hud/coach` | Ready Hands + Dissonance + lantern-run all invented a first-minutes hint | Ready Hands, dissonance (replace FirstCombatHint), lantern-run, grainworks HelpModal |
| 7 | H7 | `ui/hud/toast` | Day/night banners and "new best" flashes are copied per game | Ready Hands phase banners, slime_coin new-best, systemic_extract alerts |
| 8 | H8 | Ready Hands recipes on `SfxEngine` | Stops a second Web Audio stack when Ready Hands joins the Studio host | Ready Hands, then any gather / hit / win / lose demo still on a local `audio.ts` |

### Next after those eight

9. H10 — extend `TitleScreen` with goal / steps / best (enrol factory_idle, facility_escape, House of Kings guest, Ready Hands).
10. H12 — one prefs slot (mute, volumes, reduced motion, `?touch=` override).
11. H13 — shared pause overlay + auto-pause on `visibilitychange`.
12. H15 — `HudChip` / `HudStrip` (VoidDrift web, TurboShells, Factory Idle resources).
13. Enrol every remaining demo onto PR #365's mobile kit and onto `TitleScreen` / `EndStateScreen` / `SfxEngine` / `persistence`.
14. H14 particle pool, H16 hotbar, H20 positional mix, H21 gamepad → keys.

### Do not lift

- Orbling / shadcn toast (rewrite, don't vendor).
- ElderIchor THREE particle system, follow cameras, perf HUD.
- Planet of Greed `AlertQueue` styling.
- `canvas-confetti` as a framework default.
- Anything from non-MIT or third-party-licensed forks.
- A second move pad or a second `AudioContext` engine.

## Provenance convention

Every lifted file starts with a short header:

```
// <name>. Generalized from:
//   - <repo> <path>  (@sha, PR if any; MIT, same author)
// See docs/design/studio-component-harvest.md.
```

Tests live in `ts/tests/test_hud_<name>.ts`. No push to `main`, no force-push, no self-merge.

## Checkpoint

At the time this document was opened as a PR, no helpers had been merged yet. The first adaptation PRs follow on `grok/hud-*` branches, based on `main`, without editing `grok/mobile-kit` or other open framework branches.

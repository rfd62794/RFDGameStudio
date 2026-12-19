# Studio mobile kit (`ts/src/mobile`)

One module that makes an existing keyboard / mouse game playable on a phone or tablet without changing its input code.

- **Auto-on rule** (`detect`, `detectFromWindow`): touch when the primary pointer is a finger (coarse and no hover, or
  coarse / no-hover with touch points). A touchscreen laptop stays mouse. `?touch=1` / `?touch=0` override it, and a
  hybrid device switches live on the last real pointer.
- **Move pad** (`createMovePad`): a thumb stick, bottom-left in the safe area, that holds the same W/A/S/D keys the
  keyboard does (eight-way, dead zone) and releases them on lift or blur. `onVector` gives the analog vector instead.
- **Action buttons** (`createActionButtons`): big buttons, bottom-right, that press an existing key on tap and an
  optional other key on long-press.
- **Viewport** (`mountViewport`): adds `viewport-fit=cover`, sets `html.mk-phone|mk-tablet|mk-desktop` and
  `--mk-vv-gap` (the part the browser's bars cover) so bottom controls stay visible.
- **HUD zones** (`zoneRects`, `pickPreset`, `controlSize`): named screen zones below the arcade pill and inside the
  safe area, for games that lay out a HUD in code.
- **Arcade back control** (`adoptArcadeReturn`): the site injects "← RFD Arcade" at top-left. The kit moves it into the
  safe area, shrinks it to its arrow on phones, and sets `--mk-top-reserve` so a game's top bar can sit below it. On a
  page that has its own back button (the Studio `GameShell` "← Arcade", or any `[data-arcade-back]`) the duplicate
  pill is hidden.

## Use

```ts
import { mountMobileKit } from '<path>/ts/src/mobile';
const kit = mountMobileKit({
  actions: [
    { id: 'fire', label: 'FIRE', key: ' ' },
    { id: 'build', label: 'BUILD', key: 'b' },
  ],
});
// on unmount
kit.destroy();
```

Every `GameShell` page already gets `mountMobileShell()` (viewport, classes, pill rule) with no pad.
Lift the bottom controls over a game's own bottom bar with `--mk-lift` (and `--mk-pad-left` / `--mk-actions-right`).

Wired so far: Systemic Extract (pad = WASD, CHARGE = SPACE, BUILD = B, USE = E) and Slither Rogue (Touch Follow,
default on touch devices). Provenance: `docs/MOBILE_KIT_PROVENANCE.md`.

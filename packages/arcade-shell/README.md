# Arcade shell

Shared frame for 2D web demos. Title, pause, settings, HUD, input, saves, palette, optional offline.

Vendored ElderIchor packages live in `vendor/elderichor/`, copied by `node tools/kit-sync/sync.mjs` at the pin in `tools/kit-sync/elderichor.pin.json`. Do not edit those files by hand.

```ts
import { wrapWithArcadeShell } from '../../../packages/arcade-shell/src/wrap';
```

If the shell throws, `wrapWithArcadeShell` renders the original game.

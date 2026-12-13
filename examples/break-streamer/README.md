# Break Streamer — MVP

In-repo implementation of the archived `break-streamer-mvp` pitch
(`docs/directives/archive/break-streamer-mvp_Directive.md`). AI-Studio-origin
track: lives in `examples/`, not in `ts/src/games/registry.ts` — it is not a
registered arcade game.

What it implements, per the directive's three points:

1. HTML/CSS scaffolding with both `#off-stream-ui` (back office) and
   `#on-stream-ui` (stream overlay), toggled by the `.hidden` class.
2. A TypeScript FSM controller (`src/main.ts`): clicking **GO LIVE** hides the
   back office, starts a 60-second countdown, and reveals the stream overlay.
   The stream ends when the timer expires or **END STREAM** is clicked.
3. Card-composite CSS (`.card-composite` / `.card-layer--base` /
   `.card-layer--frame`): a relative container `div` holding two absolutely
   positioned `img`s — Base Creature (Layer 1) under Variant Frame (Layer 2) —
   stacked exactly on top of each other.

Vanilla TypeScript + Vite, no framework — the directive asks for scaffolding
and a controller, not components.

```
npm install
npm run dev    # local dev server
npm run build  # production build (base: /arcade/break_streamer/)
npm run lint   # tsc --noEmit
```

## Files

| File | Role |
|---|---|
| `index.html` | Both UI surfaces + GO LIVE / END STREAM controls |
| `src/main.ts` | `off-stream` / `on-stream` FSM + 60s countdown |
| `src/style.css` | `.hidden` toggle, layout, card-composite CSS |
| `assets/base-creature.svg` | Layer 1 (base creature) |
| `assets/variant-frame.svg` | Layer 2 (variant frame) |

## Note on the matching verification history

This prompt was originally sent to two outside AI platforms; both zip builds
failed Stage 2 verification (see `docs/state/ZipVerifyReport_break-streamer.md`
and `docs/state/ZipVerifyReport_break-streamer-mvp.md`, both BLOCKED). This
directory is the in-repo implementation of the same spec.

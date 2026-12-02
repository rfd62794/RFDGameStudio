# Site kit: one visual system for the four doors

Location: `shared/site-kit/` (tests: `tests/test_site_kit.py`, preview: `shared/site-kit/preview.html`).

Why this folder: the shared-visual-components plan (`docs/plans`, PR #325) places game visual
components under `ts/src/engine/kit/visual/` (canvas, rigs, bake). The website chrome is plain CSS and
HTML that Hugo, WordPress and a Node server all consume, so it sits in a separate top-level
`shared/` folder, still inside this repo (no new repository, per the owner rule). If a later ADR wants it
under `kit/`, moving the folder is one rename plus the paths below.

Version: `1.0.1` (header comment of each file). This is a public repo (MIT). Names of private repos below (hub, ElderIchor) are context for the reader only; nothing from them is copied here except values the owner already publishes on the live sites.

## Files

| File | Role |
|---|---|
| `tokens.css` | Colour roles for dark (default) and light, 4 door accents, spacing, type, radii, elevations, motion |
| `fonts.css` | OPTIONAL. `@font-face` for Inter, Sora, JetBrains Mono. Binaries are referenced, not committed (`fonts/README.md`). The `--rfd-font-*` stacks live in `tokens.css`, so a door that serves no font files skips this file |
| `doors.css` / `doors.html` | Base, header, the four-doors switcher, footer strip, buttons, cards; page skeleton snippet |
| `theme-toggle.js` | Optional. Reveals the toggle button and stores the choice. Without it the theme follows the system |
| `mark.svg` | Optional brand mark: four arched doors drawn from shapes, `currentColor` |
| `preview.html` | Open in a browser: every door accent in both themes, scales, header, footer |

## Rules

- Theme: dark is the default when the OS has no preference. The OS preference (`prefers-color-scheme`) is followed, so visitors without JS follow the OS. `data-theme="dark|light"` on `<html>` (or any element) wins for that subtree. **The hub changes here:** its no-preference default is light today and becomes dark.
- Door: `data-door="consulting|blog|arcade|play"` goes on `<html>`, or at least on an ancestor of (or the same element as) any `data-theme` element. The door element stores both literal accents (`--rfd-accent-dark`, `--rfd-accent-light`); every theme scope re-resolves `--rfd-accent`, `--rfd-link`, `--rfd-focus`. This is why a `data-theme="light"` panel nested under a dark door gets the light accent (explained in the `tokens.css` header; tested by resolving the cascade in `tests/test_site_kit.py`).
- Per-link `data-door` attributes (on the doors nav links, e.g. `data-door="blog"`): the link's door key, the lower-case door name, matching the hub's `data/nav.yaml`. The CSS does not read them; they are for analytics, tests and hooks, and the hub's partial already emits them.
- Door labels are Consulting, Blog, Arcade, Play (the four-doors contract). The hub is `consulting` here.
- Class names kept from the contract: `rfd-doors`, `rfd-doors-footer`, `rfd-door-here`, `rfd-skip`. The old `--rfd-doors-text/current/line` overrides still work.
- Every accent passes WCAG AA as text (4.5:1) on bg, surface and surface-2 in both themes; the test computes it from the hex values.
- Arcade is violet, not cyan: it is a different door from the blog, so it gets its own hue, close in saturation and lightness to the blog cyan and the hub blue, so the family stays cohesive.

## How each door adopts it

Migration order: hub, blog, arcade, play. One door per PR, before/after screenshots, no deploy by agents.

1. **Hub (Hugo, private repo RFD_IT_Services_Site).** Vendor the three CSS files (and `theme-toggle.js`) into `static/site-kit/` with a `site-kit.lock` file holding the kit version and sha256 of each file; add a test that hashes them against the lock (the hub already copies `doors.css` by hand, this replaces that). Put `data-door="consulting"` on `<html>`, replace `main.css` `:root` colours with the `--rfd-*` tokens (map `--bg/--surface/--text/--muted/--line/--accent/--result` to `--rfd-bg/surface/text/text-dim/border/accent/ok`), swap `doors.html` partial markup for the kit header, serve Inter from `themes/rfd/static/fonts/`. Keep Tailwind for layout if it stays; Tailwind colours read the variables.
2. **Blog (WordPress child theme, RFD_Blog_Engine/theme).** The blog is dark-only today. Adopt the dark tokens first; light mode ships after screenshots and a palette check, not automatically. Copy the files into `rfd-blog/assets/site-kit/`, enqueue `tokens.css`, `fonts.css`, `doors.css` in `functions.php` before `style.css`, set `data-door="blog"` via the `language_attributes` filter, replace the navigation block header with a template part holding the kit markup (doors nav, Primary nav, Contact button; the live header today lists Consulting, Blog, Arcade, Play, About, Contact in one flat list, so About stays in Primary and the four doors move into the Ecosystem nav; the lane pages from the contract, Latest/Automation/Game Building, are a later content decision). Replace the `style.css` palette with token references. Hanken Grotesk goes; Inter replaces it; add `inter-latin-400/600` to `assets/fonts` and update `theme.json` `fontFace`. The owner uploads the zip.
3. **Arcade (second Hugo build, theme `portfolio`).** Same vendoring as the hub; `data-door="arcade"`. Map Tailwind v4 `@theme` colours (`primary`, `surface`, `on-surface`...) to the tokens so `arcade.css` no longer falls back to hub light colours. Replace the glass header with the kit header, keep the mobile icon dock as arcade-specific.
4. **Play (Node, ElderIchor `agents/front.css`, private).** `@import` or link the kit CSS from the same origin; map `--bg/--card/--fg/--dim/--acc/--ok/--bad/--line/--warn` to the `--rfd-*` roles (`--line` to `--rfd-border`, `--warn` to `--rfd-warn`) (keep names as aliases for one release). Set `data-door="play"` (amber accent) and add `data-door` attributes to the doors links. The town keeps its no-font-files stance: do not load `fonts.css`; use the `--rfd-font-*` stacks from `tokens.css`, which fall back to system fonts. Experiment tier applies here only.

## Versioning

Semver in the file headers and this README. Patch: value fix that keeps contrast. Minor: new tokens or components. Major: renamed or removed tokens or classes. Adopting doors vendor a specific version with the hash lock and bump on purpose. A token change must keep `tests/test_site_kit.py` green.

## What stays door-specific

Page layouts and content components (hub case studies, blog post templates, arcade game tiles and per-game pages, town tiles and forms), each door's own Primary nav entries, analytics wiring, imagery, the arcade mobile icon dock, and the game builds themselves.

## Art rules

Shapes and code only. `mark.svg` is four arched rectangles; no image files, no AI art, no franchise looks.

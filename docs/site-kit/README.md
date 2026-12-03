# Site kit v2.0.1: one look across all four doors

Location: `shared/site-kit/` (tests: `tests/test_site_kit.py`, preview: `shared/site-kit/preview.html`).

Why this folder: the shared-visual-components plan (`docs/plans`, PR #325) places game visual components under `ts/src/engine/kit/visual/`. The website chrome is plain CSS and HTML that Hugo, WordPress and a Node server all consume, so it sits in a separate top-level `shared/` folder, still inside this repo (no new repository, per the owner rule).

This is a public repo (MIT). Names of private repos below (hub, ElderIchor) are context for the reader; nothing from them is copied here except values the owner already publishes on the live sites.

## What v2 is, and what changed from 1.0.4

2.0.1 (review fixes on 2.0.0): the prose link rule no longer outranks buttons and tags inside prose; forced-colors and touch-target blocks; shadows are checked like the colour roles; other links in a link card stay clickable and the card ring is keyboard-only; unused `.rfd-section--tight`, `.rfd-stack--sm`, `.rfd-card-grid` and the stray `rfd-base-root` class are gone; the migration guide no longer lists private selectors.

Owner brief: fonts, themes and looks of all four doors must completely match; they still jumped between doors. v2 is a MAJOR release (classes and tokens removed):

| Area | v1.0.4 | v2.0.0 |
|---|---|---|
| Accent | four per-door accents (blue, cyan, violet, amber) picked by `data-door`, `light-dark()` and a 60-rule `@supports` fallback matrix | ONE accent: `#93b4ff` dark, `#1e3a8a` light, for links, buttons, focus, selection on every door. Every colour role is a literal in each theme scope, so no `light-dark()`, no fallback matrix, and old browsers get the same colours |
| `data-door` | set the accent | not read by any CSS. Per-link `data-door` stays as an analytics key. Door identity is the nav state (`aria-current`) |
| Type | tokens only | full scale, weights, line heights, letter spacing; heading, paragraph, list, link, blockquote, code, table styles |
| Components | base, header, buttons, cards | `components.css`: buttons, cards, tags, forms, alerts, tables, code, layout utilities, prose; `doors.css` keeps the chrome |
| Header | brand, doors, own pages, Contact, toggle in one wrapping row | one structure: bar 1 brand lockup, four doors, Contact, toggle; bar 2 the door nav; same heights on every door |
| Brand | per door ("RFD IT Services", "Robert", "Robert Dugger") | one lockup everywhere |
| Toggle | "Dark mode" text pill | icon button (drawn half-disc), same accessible name, same script |

Removed: `--rfd-accent-dark`, `--rfd-accent-light`, the door matrix, `.rfd-primary` (now `.rfd-doornav`), `.rfd-header__row` (now `.rfd-header__bar`), `.rfd-card-grid` (use `.rfd-grid-cards`), `.rfd-btn--ghost` is now borderless (the bordered one is `--secondary`). The `--rfd-doors-text/current/line/skip-*` overrides still work.

## Files

| File | Role |
|---|---|
| `tokens.css` | Colour roles for dark (default) and light, the single accent, spacing, type scale, weights, leading, tracking, radii, elevations, motion, layout |
| `fonts.css` | OPTIONAL `@font-face` for Inter (400/600/800), Sora (700), JetBrains Mono (400). Binaries are referenced, not committed (`fonts/README.md`). Every door SHOULD serve them now (see Play below) |
| `components.css` | `.rfd-base` element defaults, `.rfd-prose`, buttons, cards, tags, forms, alerts, tables, code, layout utilities |
| `doors.css` | Skip link, header, brand lockup, ecosystem nav, door nav, theme toggle, footer |
| `doors.html` | Page skeleton: the header and footer every door copies |
| `theme-toggle.js` | Optional. Reveals the toggle and stores the choice; sets `data-theme` only for an explicit choice and never removes one, so OS changes are followed until a choice is made. Without it the theme follows the OS |
| `mark.svg` | Brand mark: four arched doors drawn from shapes, `currentColor` |
| `preview.html` | Open in a browser: every component in dark and light, and one mock page per door layout (hub home, blog card grid, arcade game cards, play invite card and game list), built only from kit classes |

Load order: `tokens.css`, `fonts.css`, `components.css`, `doors.css`.

## Rules

- Theme: dark is the default when the OS has no preference; the OS preference is followed; `data-theme="dark|light"` on `<html>` (or any element) wins for that subtree. The hub changes here: its no-preference default is light today and becomes dark.
- Cascade: a custom property that uses `var()` is resolved where it is declared and inherited resolved. So every colour role, accent included, is a hex literal in each of the four theme blocks, never a `var()` of another role. A theme scope nested anywhere (door-in-theme, theme-in-theme, OS-light) then replaces the whole set. `tests/test_site_kit.py` checks all 78 nestings of up to three elements under both OS settings.
- Accessibility: every colour pair the components use is derived from the CSS by the tests and must be 4.5:1 for text and 3:1 for UI borders and the focus ring, in both themes. Focus is `:focus-visible`, 3px, never removed.
- Door identity: the door you are in carries `aria-current="true"` in the ecosystem nav and gets a 6px accent dot; the page you are on in the door nav carries `aria-current="page"` and an accent underline; the footer says "Name (you are here)". Door labels are Consulting, Blog, Arcade, Play. Class names kept from the four-doors contract: `rfd-doors`, `rfd-doors-footer`, `rfd-door-here`, `rfd-skip`.
- Components use tokens only: no hex, `rgb()`, or colour functions outside `tokens.css` (tested).

## Type system

Inter for UI and body (400, 600, 800 files), Sora 700 for h1 to h3, the brand name and card titles, JetBrains Mono for code, `kbd`, and small labels only (eyebrow, tag, card meta, the brand's second line). Mono is never used for navigation and nothing is uppercased. Scale `--rfd-text-xs` to `--rfd-text-3xl` (fluid clamps), leading tight 1.2, snug 1.35, body 1.6; weights 400, 600, 700, 800 (only what the font files provide); tracking -0.01em for display, 0.02em for small labels. `h1 3xl, h2 2xl, h3 xl, h4 lg` (h4 to h6 are Inter 600).

## Components

| Component | Classes |
|---|---|
| Buttons | `.rfd-btn` + `--primary`, `--secondary` (bordered), `--ghost` (borderless), `--icon`, `--sm`, `--lg`, `--block`; disabled via `disabled` or `aria-disabled` |
| Cards | `.rfd-card` (+ `--link` whole-card link with hover and focus-within states, `--raised`, `--feature`, `--row`), `__media`, `__body`, `__title`, `__text`, `__meta` (mono row), `__tags`, `__footer` |
| Tags, pills | `.rfd-tag` + `--accent`, `--ok`, `--warn`, `--danger`; works on links (`a.rfd-tag`) for category lists |
| Forms | `.rfd-form`, `.rfd-field`, `.rfd-label` (`--optional`), `.rfd-input`, `.rfd-select`, `.rfd-textarea`, `.rfd-help`, `.rfd-error`, `.rfd-check`; `aria-invalid="true"` styles the error state |
| Alerts | `.rfd-alert` + `--ok`, `--warn`, `--danger`, `__title` |
| Tables, code | `.rfd-table-wrap` > `.rfd-table`; `.rfd-code` blocks; `code`, `kbd`, `pre` defaults |
| Prose | `.rfd-prose` wraps long-form HTML (headings, paragraphs, lists, links, blockquote, figure, table, code) |
| Layout | `.rfd-container` (`--narrow`), `.rfd-section`, `.rfd-stack` (`--sm`, `--lg`), `.rfd-cluster`, `.rfd-grid-cards`, `.rfd-split`, `.rfd-hero`, `.rfd-lead`, `.rfd-eyebrow`, `.rfd-muted`, `.rfd-sr` |
| Chrome | `.rfd-header`, `__bar`, `__subbar`, `__actions`; `.rfd-brand` (`__mark`, `__name`, `__sub`); `.rfd-doors`; `.rfd-doornav`; `.rfd-theme-toggle`; `.rfd-footer` (`__cols`, `__title`, `__list`, `__legal`), `.rfd-doors-footer` |

## The header, one structure on every door

Bar 1 (64px): brand lockup, the four doors, spacer, Contact (`.rfd-btn--primary .rfd-btn--sm`), theme toggle. Bar 2 (44px): the door nav `<nav class="rfd-doornav" aria-label="Primary">`, filled by each door with its own items in the same style: hub Work, Services, Writing, About, Resume; blog Latest, Consulting notes, Building notes, About; arcade Games, Studio, Legacy, About; play Games, Town, About. The WordPress category tags on the blog home are `a.rfd-tag` in the page, not a second nav.

Brand lockup (decided): the drawn mark, "Robert Floyd Dugger" in Sora 700, and "RFD IT Services" as a small mono second line, on all four doors, with the same markup. Reason: the owner is the brand (the blog and arcade already say Robert, the hub says Robert Floyd Dugger), and the business name stays visible on every door without a per-door variant. Below 480px the second line is hidden so row 1 stays on one line.

Phone layout (checked in a true 390px frame; narrower than about 360px is not verified): row 1 brand, Contact, toggle; row 2 the four doors; row 3 the door nav (wraps to a second line if it has five items). No horizontal scroll.

## Migrating each door

Order: hub, blog, arcade, play; one door per PR with before and after screenshots; no deploy by agents (deploys and the blog theme upload are the owner's). Each door vendors the kit files plus a lock file (version and sha256 per file) with a test that hashes them. This repo is public, so the guide describes each migration by role; the door repos hold the exact selector lists.

General recipe for every door:
1. Link `tokens.css`, `fonts.css`, `components.css`, `doors.css` in that order, before the door's own stylesheet; put `rfd-base` on `<body>`.
2. Point the door's colour variables at the `--rfd-*` roles (alias for one release if other code still reads the old names), then delete the door's own palette and its dark-mode block: the kit owns themes.
3. Replace the door's header, nav and footer markup with the `doors.html` structure; fill the door nav with the door's own pages.
4. Replace the door's own button, card, tag, form, alert, table and code styles with the kit classes, then delete the old rules. Keep only genuinely door-specific content layouts, written with tokens.
5. Serve Inter, Sora and JetBrains Mono from the door's origin (`fonts/README.md`).
6. Walk the parity checklist below with screenshots.

Per door:
- **Hub (Hugo, Tailwind built by the site's own script).** Replace the base element rules, container, skip link, header, nav, footer, button, tag, card and card-grid styles in the theme stylesheet with the kit; the old per-door `doors.css` copy is replaced by the kit's. Tailwind stays for layout only and its colours must read `var(--rfd-*)`. The hub's current local patch for buttons inside prose is no longer needed: v2.0.1 scopes the prose link rule to unclassed links, so hub PR #30 can drop its three rules.
- **Arcade (second Hugo build in the same repo, theme `themes/portfolio`, Tailwind v4).** Map the Tailwind theme colours (primary, surface, container levels, on-surface, outline, secondary) to `var(--rfd-*)` in the Tailwind config; delete the door-specific focus and doors-colour overrides and the glass header in `themes/portfolio/assets/css/input.css`; rebuild the game tiles from `.rfd-card--link`, `__media`, `.rfd-tag` and `.rfd-grid-cards` (this also removes the light fallbacks that leaked onto dark tiles). Keep the game player chrome, the side rail and the mobile dock, with token colours.
- **Blog (WordPress block theme).** Enqueue the kit CSS before the theme stylesheet and add `rfd-base` to the body class. In `theme.json` set the palette to `var(--rfd-*)`, the three font families with `fontFace`, the layout widths to the 1080px container, and heading and code element styles; drop Hanken Grotesk. Replace the header template part with the kit header (a Custom HTML block for the ecosystem bar plus a navigation block with class `rfd-doornav`) and the footer part with the kit footer. Remove the theme stylesheet's palette, base elements, button, chip, category pill, tile, lane-colour, code, header, navigation and footer rules; lanes become tags, not colours. Core block styles to neutralise: navigation, button and `wp-element-button`, post title, featured image, excerpt, date, query pagination, quote, code and preformatted (use `.rfd-code`), table (use `.rfd-table`), search and comment-form inputs (use `.rfd-input`). Post bodies go in `.rfd-prose`. Light mode ships once palette screenshots pass; the toggle script is enqueued then. The owner uploads the theme zip.
- **Play (Node front page, one hand-written stylesheet).** Replace the front page stylesheet's palette, its copy of the doors rules, its header rules and its button, pill, tile, form and banner styles with the kit (`.rfd-btn`, `.rfd-tag`, `.rfd-card` with `--feature`, `.rfd-form`, `.rfd-alert`, `.rfd-grid-cards`). Old variable aliases for one release: `--bg` to `--rfd-bg`, `--card` to `--rfd-surface`, `--fg` to `--rfd-text`, `--dim` to `--rfd-text-dim`, `--acc` to `--rfd-accent`, `--ok` to `--rfd-ok`, `--bad` to `--rfd-danger`, `--warn` to `--rfd-warn`, `--line` to `--rfd-border`. Fonts: v1 said play ships no font files; with one type system this must change: serve the three woff2 files and load `fonts.css`, or play will visibly differ (system-ui against Inter and Sora). The play-specific accent and the oversized sign-in button go away; the invite button is `.rfd-btn--primary .rfd-btn--lg .rfd-btn--block`.

## Accessibility and forms

- Contrast: every colour pair the components use is tested (4.5:1 text, 3:1 UI and focus). Use only kit colour roles.
- Focus: `:focus-visible`, 3px, never removed. A link card shows one ring around the whole card when a keyboard user focuses its title (`:has(:focus-visible)`); engines without `:has()` still show the link's own ring. Other links inside a link card (text, meta, tags, footer) stay clickable above the cover.
- Door state is never colour alone: dot plus bold text in the ecosystem nav, underline in the door nav, "(you are here)" in the footer; in Windows high contrast the state is underlined and bold and the dot becomes `CanvasText`, buttons keep a `ButtonText` border and focus uses `Highlight`.
- Touch: on `pointer: coarse` devices controls are 44px (`--rfd-control-h`), small buttons 40px, door links 44px; otherwise 40px, 32px and 36px.
- Forms: one `.rfd-field` per control: a `<label class="rfd-label" for>` above the control, optional `.rfd-help`, and on error `aria-invalid="true"` on the control, `aria-describedby` pointing at the `.rfd-error` paragraph (and at the help text when both exist), and `role="alert"` or an `aria-live` region for the summary `.rfd-alert--danger`. Never rely on the red border alone: the error text is always present. Placeholders are hints, not labels.
- Buttons and tags inside `.rfd-prose` keep their own colours and have no underline; only unclassed links in prose get link styling (tested).

## Parity checklist

Tick each row on a before and after screenshot pair per door, dark and light, at 1280px and at a true 390px frame. A door is done when every row is ticked; "kit" means identical to `preview.html`.

| Row | Pass when | Hub | Blog | Arcade | Play |
|---|---|---|---|---|---|
| Fonts | Body is Inter, h1 to h3 and brand name Sora, code and small labels JetBrains Mono, nothing else; no Hanken Grotesk, no system-ui fallback visible | [ ] | [ ] | [ ] | [ ] |
| Colours | Page, surfaces, text, borders match the dark and light tokens; the only accent anywhere is `#93b4ff` (dark) or `#1e3a8a` (light); no cyan, violet, amber | [ ] | [ ] | [ ] | [ ] |
| Header | Two bars: brand, four doors, Contact, toggle, then door nav; 64px and 44px; same lockup text and mark | [ ] | [ ] | [ ] | [ ] |
| Door state | Current door has the dot and bold text; current page has the underline; footer says "(you are here)" | [ ] | [ ] | [ ] | [ ] |
| Footer | Doors strip, three link columns, legal line; same markup | [ ] | [ ] | [ ] | [ ] |
| Buttons | Primary is accent-filled, secondary bordered, same radius, height and focus ring; Contact is a primary small button | [ ] | [ ] | [ ] | [ ] |
| Cards | Same surface, border, radius, hover (accent border) and focus ring; media on top; mono meta row; tags are pills | [ ] | [ ] | [ ] | [ ] |
| Forms | Inputs 40px, strong border, label above, help and error text colours as kit (contact form on hub, invite code on play) | [ ] | [ ] | [ ] | [ ] |
| Spacing | 1080px container, 16px gutter, section spacing from `--rfd-section-y`, no per-door magic numbers | [ ] | [ ] | [ ] | [ ] |
| Headings | Same sizes and weights for h1 to h6, tight tracking on display, no uppercase labels | [ ] | [ ] | [ ] | [ ] |
| Code | Inline code, `kbd` and blocks use the kit surface, border and mono face | [ ] | [ ] | [ ] | [ ] |
| Theme | Dark by default, light works, same toggle icon and behaviour, choice survives reload | [ ] | [ ] | [ ] | [ ] |
| Mobile | At 390px: no horizontal scroll, row 1 on one line, doors fully visible, targets at least 36px (44px on touch devices) | [ ] | [ ] | [ ] | [ ] |

## What stays door-specific

Page content layouts (hub case-study thread, blog post template parts, arcade game player chrome and side rail, play town tiles), each door's own door-nav entries, analytics wiring, imagery and the game builds. Even those use kit tokens.

## What the tests cover

`tests/test_site_kit.py`: theme blocks agree and every colour role is a literal; every nesting of theme scopes resolves to the nearest theme (cascade model, with mutation checks that each check can fail); contrast for every role pair the components use, derived from the CSS, in both themes (4.5:1 text, 3:1 UI and focus); no per-door accent, `data-door` selector, `light-dark()` or `@supports` leftovers; components use tokens only; focus rules present and never removed; no external URLs; `doors.html` landmarks and order; `preview.html` is static, uses kit classes only, has every component in both themes and one mock page per door and theme with an identical header and footer; the toggle script (Node harness); the mark is plain shapes.
The "no external URLs" test checks the CSS only. `doors.html` links to the other doors by design (the four-doors contract). Fonts are referenced by relative path.

## Versioning

Semver in the file headers and this README. Patch: value fix that keeps contrast. Minor: new tokens or components. Major: renamed or removed tokens or classes (2.0.0). Adopting doors vendor a specific version with the hash lock and bump on purpose.

## Art rules

Shapes and code only. `mark.svg` is four arched rectangles; the preview's card media are drawn shapes; no image files, no AI art, no franchise looks.

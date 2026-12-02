# Site kit v2.0.0: one look across all four doors

Location: `shared/site-kit/` (tests: `tests/test_site_kit.py`, preview: `shared/site-kit/preview.html`).

Why this folder: the shared-visual-components plan (`docs/plans`, PR #325) places game visual components under `ts/src/engine/kit/visual/`. The website chrome is plain CSS and HTML that Hugo, WordPress and a Node server all consume, so it sits in a separate top-level `shared/` folder, still inside this repo (no new repository, per the owner rule).

This is a public repo (MIT). Names of private repos below (hub, ElderIchor) are context for the reader; nothing from them is copied here except values the owner already publishes on the live sites.

## What v2 is, and what changed from 1.0.4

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

Removed: `--rfd-accent-dark`, `--rfd-accent-light`, the door matrix, `.rfd-primary` (now `.rfd-doornav`), `.rfd-header__row` (now `.rfd-header__bar`), `.rfd-card-grid` is kept as an alias of `.rfd-grid-cards`, `.rfd-btn--ghost` is now borderless (the bordered one is `--secondary`). The `--rfd-doors-text/current/line/skip-*` overrides still work.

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

Phone layout (checked in a true 390px frame): row 1 brand, Contact, toggle; row 2 the four doors; row 3 the door nav (wraps to a second line if it has five items). No horizontal scroll.

## Migrating each door

Order: hub, blog, arcade, play; one door per PR with before and after screenshots; no deploy by agents (deploys and the blog theme upload are the owner's). Each door vendors the kit files plus `site-kit.lock` (version and sha256 per file) with a test that hashes them. Lists below come from the live structures read on 2026-12-02.

### Hub (Hugo, private `RFD_IT_Services_Site`, theme `themes/rfd`, Tailwind built by `scripts/site/build_css.py`)

Link the four kit CSS files before `main.css` in `layouts/partials/head.html`; put `.rfd-base` on `<body>`; replace the header, doors and footer partials with `doors.html` markup driven by `data/nav.yaml`; serve the three fonts from `themes/rfd/static/fonts/`.
In `themes/rfd/assets/css/main.css` (13.9 KB) alias then delete:
- `:root` palette (`--bg --surface --text --muted --line --accent --accent-soft --result`): map to `--rfd-bg --rfd-surface --rfd-text --rfd-text-dim --rfd-border --rfd-accent --rfd-accent-soft --rfd-ok`, then delete the `:root` blocks and the dark `prefers-color-scheme` block (the kit owns themes). The print block stays.
- Element defaults: `html`, `body`, `a`, `a:not([class])`, focus rules, `h1 h2 h3`, `p`, `img`, `code`.
- `.skip`, `.skip:focus`, `.container`, `.container-narrow`, `.site-header*`, `.primary-nav`, `.brand`, `.nav`, `.nav a*`, `.nav-icon`, `.site-footer*`.
- `.btn`, `.btn-primary`, `.btn-ghost`, `.tag`, `.card`, `a.card:hover`, `.card-grid`, `.label`, `.eyebrow`, `.lead`, `.muted`, `.small`, `.section`.
Keep (content, rebuild on kit parts where practical): `.stat`, `.proof`, `.note`, `.post-item`, `.related-*`, `.hero-grid`, `.thread*`, `.door-grid`, `.door-primary`, `.door-current`, `.door-services`. Delete `static/css/doors.css` (the kit's `doors.css` replaces it) and `.rfd-doors*` copies. Hugo renames: `.btn-primary` to `.rfd-btn rfd-btn--primary`, `.btn-ghost` to `rfd-btn--secondary`, `.card` to `.rfd-card`, `.card-grid` to `.rfd-grid-cards`. Tailwind stays for layout only; its colours must read `var(--rfd-*)`.

### Arcade (second Hugo build in the same repo, theme `themes/portfolio`, Tailwind v4)

Same vendoring. Tailwind v4 theme: `tailwind.config.js` ("Cyber-Ops Arcade") defines `surface`, `primary #8ed5ff`, `secondary #4edea3`, `tertiary`, `on-surface`, `outline*`: point every one at `var(--rfd-*)` (`primary` to `--rfd-accent`, `on-primary` to `--rfd-accent-ink`, `surface`/`background` to `--rfd-bg`, `surface-container*` to `--rfd-surface`/`--rfd-surface-2`, `on-surface` to `--rfd-text`, `on-surface-variant` to `--rfd-text-dim`, `outline-variant` to `--rfd-border`, `secondary` to `--rfd-ok`). Then delete: the `:root --rfd-doors-*` override and the `a:focus-visible` outline in `assets/css/input.css`, the `.glass-panel` sticky header (use `.rfd-header`), the `glow-primary` utility, `.tech-grid-bg` colour literals (#0b1326), and in `static/css/arcade.css`: `.arcade-card`, `.arcade-card:hover`, `.arcade-card h3`, `.arcade-card p`, `.arcade-card-cover*`, `.arcade-badge`, `.arcade-grid` (become `.rfd-card .rfd-card--link`, `__media`, `.rfd-tag`, `.rfd-grid-cards`; this also removes the hub-light fallbacks that leak onto dark cards). Keep the player chrome (`.cabinet*`) with its colours replaced by tokens, the fixed side rail and the mobile icon dock (arcade-specific, tokens only), and `static/arcade-return.js`.

### Blog (WordPress block theme `rfd-blog`, child of twentytwentyfive, repo `RFD_Blog_Engine/theme/`)

Copy the kit into `assets/site-kit/`; enqueue `tokens.css`, `fonts.css`, `components.css`, `doors.css` in `functions.php` before `style.css`; add `rfd-base` to the body class filter. `theme.json`: set `settings.color.palette` to `var(--rfd-bg)`, `var(--rfd-surface)`, `var(--rfd-text)`, `var(--rfd-accent)` and so on; `settings.typography.fontFamilies` to the three kit stacks with `fontFace` for Inter 400/600/800, Sora 700, JetBrains Mono 400 (drop Hanken Grotesk); `settings.layout.contentSize/wideSize` 1080px; `styles.elements.heading` Sora, `styles.elements.code` mono. `parts/header.html`: replace the Site-Title paragraph and flat `wp:navigation` with a Custom HTML block holding the kit header (ecosystem nav plus Contact plus toggle) and a second `wp:navigation` with class `rfd-doornav` for Latest, Consulting notes, Building notes, About. `parts/footer.html`: the kit footer.
In `style.css` (10.9 KB) delete: `:root` palette, `body`, `h1..h6`, `.container*`, `.btn-primary*`, `.chip*`, `.pill-row*`, `.arcade-card*`, `.lane-consulting/.lane-building` colour variants (lanes become tags, not colours), `.card-grid .wp-block-post*` card styling (add `rfd-card rfd-card--link` via `className` on the Post Template and use `rfd-card__*` classes in patterns), `pre`/`code`, `.site-brand`, `.site-header`, `.wp-block-navigation*`, `.site-footer*`. Keep post-only parts (`.standfirst`, `.dek`, `.byline`, `.author-box`, `.proof/.note`) on tokens. Core block styles to neutralise: `wp-block-navigation` (mobile overlay colours), `wp-element-button`/`wp-block-button` (map to `.rfd-btn`), `wp-block-post-title`, `wp-block-post-featured-image`, `wp-block-post-excerpt`, `wp-block-post-date`, `wp-block-query-pagination`, `wp-block-quote`, `wp-block-code`/`wp-block-preformatted` (to `.rfd-code`), `wp-block-table` (to `.rfd-table`), `wp-block-search`, comment form inputs (to `.rfd-input`). Post bodies go in `.rfd-prose`. Light mode ships once the palette screenshots pass; the toggle script is enqueued then. The owner uploads the zip.

### Play (Node, private ElderIchor `agents/front.css`, one hand-written stylesheet)

Link the kit CSS from the same origin. In `front.css` (6.6 KB) delete: the `:root` palette (`--bg --card --fg --dim --acc --ok --bad --line --warn`; alias for one release: `--card` to `--rfd-surface`, `--fg` to `--rfd-text`, `--dim` to `--rfd-text-dim`, `--acc` to `--rfd-accent`, `--bad` to `--rfd-danger`, `--line` to `--rfd-border`), the whole copy of `.rfd-doors*`, `.rfd-doors-footer*`, `.rfd-door-here`, `.rfd-skip`, the second `:root` door override, `.site-head`, `.site-head .brand`, `.site-head .contact`, `.site *`, `body.site`, `.site h1`, `.site footer`, `.site a`. Replace: `.btn`/`.btn.big` with `.rfd-btn`/`--lg`, `.pill`/`.pill.ok` with `.rfd-tag`/`--ok`, `.card`/`.tile`/`.tile.town` with `.rfd-card`/`--feature`, `.grid` with `.rfd-grid-cards`, `.site form`/`.invite` with `.rfd-form`/`.rfd-field`/`.rfd-input`, `.banner` with `.rfd-alert`. Keep tile art routes (drawn shapes) and `.ownerlink`. Fonts: v1 said play ships no font files; with one type system this must change: serve the three woff2 files from `/front/fonts/` and load `fonts.css`, or play will visibly differ (system-ui against Inter and Sora). The amber accent and the huge amber button go away; the invite button is `.rfd-btn--primary .rfd-btn--lg .rfd-btn--block` in the one accent.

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
| Mobile | At 390px: no horizontal scroll, row 1 on one line, doors fully visible, targets at least 36px | [ ] | [ ] | [ ] | [ ] |

## What stays door-specific

Page content layouts (hub case-study thread, blog post template parts, arcade game player chrome and side rail, play town tiles), each door's own door-nav entries, analytics wiring, imagery and the game builds. Even those use kit tokens.

## What the tests cover

`tests/test_site_kit.py`: theme blocks agree and every colour role is a literal; every nesting of theme scopes resolves to the nearest theme (cascade model, with mutation checks that each check can fail); contrast for every role pair the components use, derived from the CSS, in both themes (4.5:1 text, 3:1 UI and focus); no per-door accent, `data-door` selector, `light-dark()` or `@supports` leftovers; components use tokens only; focus rules present and never removed; no external URLs; `doors.html` landmarks and order; `preview.html` is static, uses kit classes only, has every component in both themes and one mock page per door and theme with an identical header and footer; the toggle script (Node harness); the mark is plain shapes.
The "no external URLs" test checks the CSS only. `doors.html` links to the other doors by design (the four-doors contract). Fonts are referenced by relative path.

## Versioning

Semver in the file headers and this README. Patch: value fix that keeps contrast. Minor: new tokens or components. Major: renamed or removed tokens or classes (2.0.0). Adopting doors vendor a specific version with the hash lock and bump on purpose.

## Art rules

Shapes and code only. `mark.svg` is four arched rectangles; the preview's card media are drawn shapes; no image files, no AI art, no franchise looks.

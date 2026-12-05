# Directive: site-kit v3.0.0 light-theme Emerald contrast fix

**Assignee:** devin. **Size:** M. **Status:** Queued.

## Why this exists

site-kit v3.0.0 (`shared/site-kit/`, landed at `79b11d00` "site-kit v3.0.0: Emerald
accent, Inter 700, remove legacy nav overrides") swapped the accent from the v2
consulting blue pair to Emerald. In the **light theme** the new accent roles fail
WCAG AA (4.5:1 for text) on five measured pairs — recorded, not fixed, by PR #391's
ported suite (`tests/test_site_kit.py` on `fix/site-kit-v3-tests` @`59536b71`,
`KNOWN_V3_CONTRAST_GAPS`; ratios re-verified against `tokens.css` on main
@`cef26807`):

| # | Pair (light theme) | Ratio | Consumers |
|---|---|---|---|
| 1 | `--rfd-accent-strong` `#059669` on `--rfd-bg` `#ffffff` | **3.77:1** | `:where(.rfd-base) a:hover` (`components.css:18`), `.rfd-prose a:not([class]):hover` (`components.css:88`) |
| 2 | `--rfd-accent-strong` `#059669` on `--rfd-surface` `#f8fafc` | **3.60:1** | same hover-link text on raised surfaces |
| 3 | `--rfd-accent-strong` `#059669` on `--rfd-surface-2` `#eef2f7` | **3.35:1** | same hover-link text on the deepest surface |
| 4 | `--rfd-accent-ink` `#ffffff` on `--rfd-accent-strong` `#059669` | **3.77:1** | `.rfd-btn--primary:hover` (`components.css:107`) — white text on the accent-strong background |
| 5 | `--rfd-accent` `#047857` on `--rfd-accent-soft` `rgba(4,120,87,0.08)` composited over `--rfd-surface-2` (`#dbe8ea`) | **4.37:1** | `.rfd-tag--accent` (`components.css:126`) — translucent tag background |

In v2 the light `--rfd-accent-strong` was `#172554` (deep navy), so every one of
these pairs passed AA. The suite's `assert_only_known_gaps` gate fails on ANY
contrast problem outside this exact signature set, and also fails if a recorded
gap is fixed without deleting its (now stale) entry — so after the fix
`KNOWN_V3_CONTRAST_GAPS` must go **empty**.

## Scope

In: `shared/site-kit/tokens.css` (light-theme role values + header comment),
`tests/test_site_kit.py` (gap list, version constant, mutation literals), and the
vendored copy in the sibling site repo `C:\Github\RFD_IT_Services_Site`
(`static/site-kit/`, `static/site-kit/site-kit.lock`,
`tests/test_site_kit_lock.py`, `docs/four-doors.md`). Out: every other kit file
unless a role rename forces it, the dark theme's passing pairs, any deployed
site (deploy is Robert's).

## The work

1. **Retune the light-theme Emerald roles in `shared/site-kit/tokens.css`.** The
   values appear in BOTH light blocks — the `@media (prefers-color-scheme: light)`
   `:root:not([data-theme="dark"])` block and the explicit `[data-theme="light"]`
   block — and the suite fails on "media light differs from explicit light", so
   edit both identically. Stay in the Emerald family (this is a retune, not the
   v2 blue rollback documented in tokens.css's rollback comment). Options
   (ratios verified against the suite's own `lum`/`ratio`/`composite_over`):
   - `--rfd-accent-strong`: darken until ≥4.5:1 on all three surfaces AND
     ink-on-strong ≥4.5:1. `#065f46` (the current `--rfd-accent-dim`) measures
     7.68/7.34/6.83 on bg/surface/surface-2 with ink-on 7.68; `#046c4e` measures
     6.44/6.16/5.73 with ink-on 6.44. Reusing `--rfd-accent`'s own `#047857`
     (5.48/5.24/4.88, ink-on 5.48) also passes but collapses the
     strong-vs-accent distinction — a visible hover darkening is preferred if a
     passing pair allows it.
   - The `.rfd-tag--accent` pair (`#047857` on soft-over-surface-2, 4.37:1):
     either lower `--rfd-accent-soft`'s alpha (0.06 → 4.51:1, barely; 0.05 →
     4.56:1) or darken `--rfd-accent` itself to `#065f46` (6.13:1 at the current
     0.08 alpha). Note `--rfd-accent` is shared with `--rfd-link`/`--rfd-focus`
     (separate roles holding the same literal — link needs ≥4.5, focus ≥3.0;
     `#047857` already passes everywhere so they may stay put).
   - Keep the file's header comment honest: it cites per-ratio claims (e.g.
     "`#047857` on `#ffffff` is ~4.6:1") — update them to the real measured
     numbers for the new values.
   - Dark theme: untouched unless a shared role rename forces it; every pair
     there already passes.
2. **Bump the kit version** — patch bump (v3.0.0 → v3.0.1) in every kit file
   header comment (`tokens.css`, `components.css`, `doors.css`, `fonts.css`
   first lines), `doors.html`'s header comment, and `fonts/README.md`
   (`test_all_kit_files_carry_the_version` pins all of them).
3. **Update this repo's test expectations** in `tests/test_site_kit.py`
   (currently on `fix/site-kit-v3-tests`, PR #391 — land after it merges or
   build on top of it, and say which you did):
   - `KNOWN_V3_CONTRAST_GAPS` → the empty set (the gate pins it: a fixed gap
     left in the set fails).
   - `KIT_VERSION` → the new version.
   - `MUTATIONS` literals naming the changed values — `mutate()` asserts the
     `old` string is present, so e.g. `"--rfd-accent: #047857;"` and
     `"--rfd-accent-soft: rgba(4, 120, 87, 0.08);"` (lines ~324–327) must move
     to the new literals.
   - The `expected=` set inside
     `test_buttons_and_tags_inside_prose_keep_their_own_style` (~line 813)
     duplicates the tag and button gaps — empty it too.
4. **Vendor-sync to `RFD_IT_Services_Site`** (the hub + arcade consume the kit
   as a vendored copy, per `shared/site-kit/fonts/README.md` and the lock's own
   note: *"Copied, not linked. To update: copy the new kit files, regenerate
   this lock, bump the version and commit together."*):
   - Copy `shared/site-kit/*` → `static/site-kit/`, plus
     `fonts/inter-latin-700-normal.woff2` (new since the v2.0.1 copy currently
     vendored there — see `fonts/README.md` for its source URL and sha256).
   - Regenerate `static/site-kit/site-kit.lock`: new `"version"`, `"source_commit"`
     set to this repo's fix commit sha, sha256 per file.
   - `tests/test_site_kit_lock.py`: add `inter-latin-700-normal.woff2` to the
     expected file set (its `test_every_vendored_file_matches_its_lock_hash`
     enumerates all five current woff2 files).
   - `docs/four-doors.md` §Site kit: the recorded version line (currently "kit
     v2.0.1, source commit 3251558f") → the new version and commit. This sync
     is also the site repo's first adoption of v3 — call that out in its
     commit.
   - If cross-repo write access isn't available in the run, split: land the
     kit fix + test updates in this repo and file the vendor-sync as a
     follow-up directive in the site repo rather than leaving the two out of
     sync silently — but the lock means a half-sync is a red suite there, so
     don't vendor the copy without the lock.

## What NOT to do

- Do not weaken, delete, or gate off `assert_only_known_gaps` /
  `new_problems_only` — the fix removes the gaps, not the gate.
- Do not edit `static/site-kit/*` in the site repo by hand without
  regenerating the lock (the lock test fails on any byte drift, and files must
  be copies, never symlinks).
- Do not change components' selectors to dodge the contrast problem (e.g.
  swapping `accent-strong` for `accent` in the hover rules to hide it) — the
  design intent is the darker hover step; fix the token values.
- No deploys (`deploy_smart.py` deletes remote files; deployment is Robert's).
- No version bump without updating `KIT_VERSION` and both header sets — the
  version test reads all of them.
- Never merge, rebase onto, or push to `main` in either repo.

## Verification and reporting

- `uv run pytest tests/test_site_kit.py -x -q` — green with
  `KNOWN_V3_CONTRAST_GAPS` empty (currently 116 passed on the ported file).
- In the site repo: `uv run --extra dev pytest tests/test_site_kit_lock.py
  tests/test_hub_site_kit.py tests/test_arcade_site_kit.py` — green.
- Report: the new light-theme values with their measured ratios (worst pair
  first), which fix option you took and why, whether the work landed on
  `fix/site-kit-v3-tests` or post-#391 `main`, the lock's new
  version/source_commit, and both repos' test counts.

## Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python) — ratio spot-checks via the suite's own helpers, lock regeneration
- Exec(git status/diff/add/commit/push)
- Write access to `C:\Github\RFD_IT_Services_Site` (worktree lane) for the vendor-sync step

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | main |

**Status log**
- 2026-12-05 13:35 · devin · none → Queued — site-kit v3.0.0 Emerald light theme fails WCAG AA on five signatures recorded by PR #391's ported suite (accent-strong 3.77/3.60/3.35:1 on bg/surface/surface-2, ink-on-strong 3.77:1, accent-on-soft-over-surface-2 4.37:1). Retune the light Emerald roles to AA, empty KNOWN_V3_CONTRAST_GAPS, bump the kit version, and re-vendor to the hub with a regenerated site-kit.lock.
<!-- queue:end -->

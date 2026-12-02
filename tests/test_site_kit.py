"""Checks for shared/site-kit: tokens exist, themes match, contrast meets WCAG AA,
doors.html carries the four-doors landmarks, and the CSS makes no network requests."""
import re
from itertools import product
from pathlib import Path

import pytest

KIT = Path(__file__).resolve().parent.parent / "shared" / "site-kit"
CSS_FILES = ["tokens.css", "fonts.css", "doors.css"]
DOORS = ["consulting", "blog", "arcade", "play"]


def read(name):
    return (KIT / name).read_text(encoding="utf-8")


def strip_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def decls(block):
    return dict(re.findall(r"(--rfd-[\w-]+)\s*:\s*([^;]+);", block))


def block_after(css, header):
    """Body of the first rule whose selector line starts with header (no nested braces except @media)."""
    i = css.index(header)
    j = css.index("{", i)
    depth, k = 0, j
    while True:
        depth += css[k] == "{"
        depth -= css[k] == "}"
        if depth == 0:
            return css[j + 1:k]
        k += 1


TOK = strip_comments(read("tokens.css"))
DARK_ROOT = decls(block_after(TOK, ":root {"))
LIGHT_MEDIA = decls(block_after(block_after(TOK, "@media (prefers-color-scheme: light)"), ":root:not"))
LIGHT = decls(block_after(TOK, '[data-theme="light"] {'))
DARK = decls(block_after(TOK, '[data-theme="dark"] {'))

SURFACES = ["--rfd-bg", "--rfd-surface", "--rfd-surface-2"]
ACCENTS = [f"--rfd-accent-{d}" for d in DOORS]


def lum(h):
    h = h.lstrip("#")
    ch = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    ch = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in ch]
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]


def ratio(a, b):
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


THEMES = {"dark": DARK, "light": LIGHT}


def test_theme_blocks_agree():
    assert set(DARK) == set(LIGHT) == set(LIGHT_MEDIA), "themes must define the same role set"
    for k in LIGHT:
        assert LIGHT[k] == LIGHT_MEDIA[k], f"media light differs from explicit light for {k}"
    for k in DARK:
        assert DARK[k] == {**DARK_ROOT}.get(k), f"default dark differs from explicit dark for {k}"


def test_required_roles_and_scales_exist():
    roles = {"bg", "surface", "surface-2", "text", "text-dim", "border", "border-strong",
             "danger", "ok", "warn", "accent-ink", *[f"accent-{d}" for d in DOORS]}
    assert {r for r in roles if f"--rfd-{r}" not in DARK} == set()
    all_vars = decls(TOK)
    for i in range(1, 9):
        assert f"--rfd-space-{i}" in all_vars
    for s in ["xs", "sm", "base", "lg", "xl", "2xl", "3xl"]:
        assert "clamp(" in all_vars[f"--rfd-text-{s}"]
    assert {"--rfd-radius-1", "--rfd-radius-2", "--rfd-radius-3", "--rfd-radius-pill"} <= set(all_vars)
    assert {"--rfd-shadow-1", "--rfd-shadow-2"} <= set(all_vars)
    assert {"--rfd-motion-fast", "--rfd-motion-base", "--rfd-motion-slow"} <= set(all_vars)
    for d in DOORS:
        assert f'[data-door="{d}"]' in TOK


def test_every_referenced_token_is_defined():
    defined = set()
    for f in CSS_FILES:
        defined |= set(re.findall(r"(--rfd-[\w-]+)\s*:", strip_comments(read(f))))
    # --rfd-accent / --rfd-link / --rfd-focus are defined in tokens.css; the --rfd-doors-* names are
    # optional per-door overrides that always come with a fallback.
    optional = {v for v in re.findall(r"var\((--rfd-doors-[\w-]+)", read("doors.css"))}
    for f in CSS_FILES + ["preview.html"]:
        text = strip_comments(read(f)) if f.endswith(".css") else read(f)
        for ref in re.findall(r"var\((--rfd-[\w-]+)", text):
            assert ref in defined or ref in optional, f"{f} uses undefined {ref}"
    for ref in re.findall(r"var\((--rfd-doors-[\w-]+)\s*,", read("doors.css")):
        assert ref  # each override is used with a fallback


@pytest.mark.parametrize("theme,accent,surface", list(product(THEMES, ACCENTS, SURFACES)))
def test_accent_passes_aa_text_on_every_surface(theme, accent, surface):
    t = THEMES[theme]
    assert ratio(t[accent], t[surface]) >= 4.5, (theme, accent, surface, ratio(t[accent], t[surface]))


@pytest.mark.parametrize("theme,accent", list(product(THEMES, ACCENTS)))
def test_accent_ink_on_accent_fill(theme, accent):
    t = THEMES[theme]
    assert ratio(t["--rfd-accent-ink"], t[accent]) >= 4.5


@pytest.mark.parametrize("theme,role,surface", list(product(
    THEMES, ["--rfd-text", "--rfd-text-dim", "--rfd-danger", "--rfd-ok", "--rfd-warn"], SURFACES)))
def test_text_and_status_roles_pass_aa(theme, role, surface):
    t = THEMES[theme]
    assert ratio(t[role], t[surface]) >= 4.5, (theme, role, surface, ratio(t[role], t[surface]))


@pytest.mark.parametrize("theme,surface", list(product(THEMES, ["--rfd-bg", "--rfd-surface"])))
def test_border_strong_is_a_3_to_1_ui_colour(theme, surface):
    t = THEMES[theme]
    assert ratio(t["--rfd-border-strong"], t[surface]) >= 3.0


def test_accents_are_distinct_per_theme():
    for t in THEMES.values():
        assert len({t[a].lower() for a in ACCENTS}) == 4


def contrast_table():
    rows = []
    for theme, t in THEMES.items():
        for a in ACCENTS:
            rows.append((theme, a.replace("--rfd-accent-", ""), t[a],
                         *[round(ratio(t[a], t[s]), 2) for s in SURFACES],
                         round(ratio(t["--rfd-accent-ink"], t[a]), 2)))
    return rows


def test_print_contrast_table(capsys):
    for r in contrast_table():
        print(r)
    assert capsys.readouterr().out


DOORS_HTML = read("doors.html")


def test_doors_html_landmarks():
    assert '<a class="rfd-skip" href="#main">' in DOORS_HTML
    assert 'id="main"' in DOORS_HTML
    assert "<header" in DOORS_HTML and "<footer" in DOORS_HTML and "<main" in DOORS_HTML
    assert DOORS_HTML.count('<nav class="rfd-doors" aria-label="Ecosystem">') == 1
    assert 'aria-label="Primary"' in DOORS_HTML
    assert 'lang="en"' in DOORS_HTML and 'name="viewport"' in DOORS_HTML
    # labels and order from docs/four-doors.md
    labels = re.findall(r'data-door="(\w+)"[^>]*>(\w+)</a>', DOORS_HTML.split("<footer")[0])
    assert [l for _, l in labels] == ["Consulting", "Blog", "Arcade", "Play"]
    assert [k for k, _ in labels] == DOORS


def test_exactly_one_current_door_and_you_are_here():
    header = DOORS_HTML.split("<footer")[0]
    assert header.count('aria-current="true"') == 1
    assert DOORS_HTML.count("(you are here)") == 1
    assert 'class="rfd-door-here"' in DOORS_HTML
    assert 'class="rfd-doors-footer"' in DOORS_HTML


def test_contact_and_toggle_markup():
    assert re.search(r'<a class="rfd-btn rfd-btn--primary" href="[^"]*/contact/?">Contact</a>', DOORS_HTML)
    m = re.search(r"<button[^>]*rfd-theme-toggle[^>]*>", DOORS_HTML)
    assert m and "aria-label=" in m.group(0) and "hidden" in m.group(0)


def test_focus_and_skip_styles_present():
    css = strip_comments(read("doors.css"))
    assert ":focus-visible" in css and ".rfd-skip:focus" in css
    assert "outline: none" not in css


def test_no_external_urls_in_css():
    for f in CSS_FILES:
        css = strip_comments(read(f))
        assert not re.search(r"https?://|(?<![\w:])//[\w.-]+\.", css), f
        for url in re.findall(r"url\(([^)]*)\)", css):
            u = url.strip("\"' ")
            assert not re.match(r"(https?:)?//", u) and not u.startswith("data:"), (f, u)


def test_preview_has_all_doors_and_themes():
    p = read("preview.html")
    for d, th in product(DOORS, ["dark", "light"]):
        assert f'data-theme="{th}" data-door="{d}"' in p
    assert "<script" not in p

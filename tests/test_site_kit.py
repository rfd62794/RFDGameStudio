"""Checks for shared/site-kit: tokens exist, themes match, contrast meets WCAG AA (including nested
theme/door scopes, resolved by a small cascade model), doors.html carries the four-doors landmarks,
and the CSS makes no network requests."""
import re
from itertools import product
from pathlib import Path

import pytest

KIT = Path(__file__).resolve().parent.parent / "shared" / "site-kit"
CSS_FILES = ["tokens.css", "fonts.css", "doors.css"]
DOORS = ["consulting", "blog", "arcade", "play"]
THEME_NAMES = ["dark", "light"]
SURFACES = ["--rfd-bg", "--rfd-surface", "--rfd-surface-2"]


def read(name):
    return (KIT / name).read_text(encoding="utf-8")


def strip_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def decls(block):
    return dict((k, v.strip()) for k, v in re.findall(r"(--rfd-[\w-]+)\s*:\s*([^;]+);", block))


def block_after(css, header):
    i = css.index(header)
    j = css.index("{", i)
    depth, k = 0, j
    while True:
        depth += css[k] == "{"
        depth -= css[k] == "}"
        if depth == 0:
            return css[j + 1:k]
        k += 1


def parse_rules(css, in_light_media=False):
    """Flat rules [(selector, decls, order, in_light_media)] for tokens.css (one nesting level: @media)."""
    out, i = [], 0
    while i < len(css):
        j = css.find("{", i)
        if j < 0:
            break
        head = css[i:j].strip()
        depth, k = 0, j
        while True:
            depth += css[k] == "{"
            depth -= css[k] == "}"
            if depth == 0:
                break
            k += 1
        body = css[j + 1:k]
        if head.startswith("@media"):
            out += parse_rules(body, in_light_media=("prefers-color-scheme: light" in head))
        elif not head.startswith("@"):
            out.append((head, decls(body), None, in_light_media))
        i = k + 1
    return [(s, d, n, m) for n, (s, d, _, m) in enumerate(out)]


TOK = strip_comments(read("tokens.css"))
RULES = parse_rules(TOK)


def sel_matches(sel, attrs, is_root):
    """Compound selectors only: :root, [a="v"], :not([a="v"])."""
    parts = re.findall(r':root|:not\(\[[\w-]+="[\w-]+"\]\)|\[[\w-]+="[\w-]+"\]', sel)
    assert "".join(parts) == sel.strip(), f"selector not modelled: {sel}"
    for p in parts:
        if p == ":root":
            if not is_root:
                return False
            continue
        neg = p.startswith(":not(")
        a, v = re.search(r'\[([\w-]+)="([\w-]+)"\]', p).groups()
        if (attrs.get(a) == v) == neg:
            return False
    return True


def specificity(sel):
    return len(re.findall(r':root|\[[\w-]+="[\w-]+"\]', sel))


def computed(chain, os_light=False):
    """chain = list of attribute dicts, outermost is <html>. Returns resolved custom properties of the
    innermost element. Inheritance carries RESOLVED values, like real custom properties."""
    inherited = {}
    for depth, attrs in enumerate(chain):
        raw = {}
        matched = []
        for sel, d, order, light_media in RULES:
            if light_media and not os_light:
                continue
            for one in sel.split(","):
                if sel_matches(one, attrs, depth == 0):
                    matched.append((specificity(one), order, d))
        for _, _, d in sorted(matched, key=lambda x: (x[0], x[1])):
            raw.update(d)

        def resolve(name, seen=()):
            assert name not in seen, f"cycle at {name}"
            val = raw[name] if name in raw else inherited[name]
            return re.sub(r"var\((--[\w-]+)\)", lambda m: resolve(m.group(1), seen + (name,)), val)

        out = dict(inherited)
        for name in raw:
            out[name] = resolve(name)
        inherited = out
    return inherited


def theme_vars(theme):
    return computed([{"data-theme": theme}])


def lum(h):
    h = h.lstrip("#")
    ch = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    ch = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in ch]
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]


def ratio(a, b):
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def named_block(header):
    return decls(block_after(TOK, header))


DARK_ROOT = named_block(":root {")
LIGHT_MEDIA = decls(block_after(block_after(TOK, "@media (prefers-color-scheme: light)"), ":root:not"))
LIGHT = named_block('[data-theme="light"] {')
DARK = named_block('[data-theme="dark"] {')
DOOR_ACCENTS = {
    d: dict(re.findall(r"--rfd-accent-(dark|light):\s*(#[0-9a-fA-F]{6})", re.search(
        r'\[data-door="%s"\]\s*\{([^}]*)\}' % d, TOK).group(1)))
    for d in DOORS
}


def test_theme_blocks_agree():
    assert set(DARK) == set(LIGHT) == set(LIGHT_MEDIA), "themes must define the same role set"
    for k in LIGHT:
        assert LIGHT[k] == LIGHT_MEDIA[k], f"media light differs from explicit light for {k}"
        assert DARK[k] == DARK_ROOT[k], f"default dark differs from explicit dark for {k}"


def test_required_roles_and_scales_exist():
    roles = {"bg", "surface", "surface-2", "text", "text-dim", "border", "border-strong",
             "danger", "ok", "warn", "accent", "link", "focus", "accent-ink"}
    assert {r for r in roles if f"--rfd-{r}" not in DARK} == set()
    all_vars = decls(TOK)
    for i in range(1, 9):
        assert f"--rfd-space-{i}" in all_vars
    for s in ["xs", "sm", "base", "lg", "xl", "2xl", "3xl"]:
        assert "clamp(" in all_vars[f"--rfd-text-{s}"]
    assert {"--rfd-radius-1", "--rfd-radius-2", "--rfd-radius-3", "--rfd-radius-pill"} <= set(all_vars)
    assert {"--rfd-shadow-1", "--rfd-shadow-2"} <= set(all_vars)
    assert {"--rfd-motion-fast", "--rfd-motion-base", "--rfd-motion-slow"} <= set(all_vars)
    assert {"--rfd-font-body", "--rfd-font-display", "--rfd-font-mono"} <= set(all_vars)
    for d in DOORS:
        assert set(DOOR_ACCENTS[d]) == {"dark", "light"}


def test_every_referenced_token_is_defined():
    defined = set()
    for f in CSS_FILES:
        defined |= set(re.findall(r"(--rfd-[\w-]+)\s*:", strip_comments(read(f))))
    # --rfd-doors-* are optional per-door overrides; they must always be used with a fallback.
    for ref in re.findall(r"var\((--rfd-doors-[\w-]+)\s*(,?)", read("doors.css")):
        assert ref[1] == ",", f"{ref[0]} used without a fallback"
    optional = set(re.findall(r"var\((--rfd-doors-[\w-]+)", read("doors.css")))
    for f in CSS_FILES + ["preview.html"]:
        text = strip_comments(read(f)) if f.endswith(".css") else read(f)
        for ref in re.findall(r"var\((--rfd-[\w-]+)", text):
            assert ref in defined or ref in optional, f"{f} uses undefined {ref}"


# --- contrast, on the RESOLVED cascade (same element and nested scopes) ---

def scopes():
    """(label, chain, os_light, expected_theme, door)"""
    for door, theme in product(DOORS, THEME_NAMES):
        yield (f"same-element {door}/{theme}", [{"data-door": door, "data-theme": theme}], False, theme, door)
        yield (f"nested {door}/{theme}", [{"data-door": door}, {"data-theme": theme}], False, theme, door)
        yield (f"nested-under-os-light {door}/{theme}", [{"data-door": door}, {"data-theme": theme}], True, theme, door)
    for door, light in product(DOORS, [False, True]):
        yield (f"os-only {door}/{'light' if light else 'dark'}", [{"data-door": door}], light,
               "light" if light else "dark", door)


SCOPES = list(scopes())


@pytest.mark.parametrize("label,chain,os_light,theme,door", SCOPES, ids=[s[0] for s in SCOPES])
def test_resolved_accent_matches_theme_and_passes_aa(label, chain, os_light, theme, door):
    v = computed(chain, os_light)
    expected = DOOR_ACCENTS[door][theme]
    assert v["--rfd-accent"].lower() == expected.lower(), label
    assert v["--rfd-link"] == v["--rfd-accent"] == v["--rfd-focus"]
    for s in SURFACES:
        assert ratio(v["--rfd-accent"], v[s]) >= 4.5, (label, s)
    assert ratio(v["--rfd-accent-ink"], v["--rfd-accent"]) >= 4.5, label
    assert ratio(v["--rfd-text"], v["--rfd-bg"]) >= 4.5


def test_nested_light_under_dark_door_is_the_blocker_case():
    v = computed([{"data-door": "blog"}, {"data-theme": "light"}], os_light=False)
    assert v["--rfd-accent"].lower() == "#0369a1"
    assert v["--rfd-bg"].lower() == "#ffffff"
    assert ratio(v["--rfd-accent-ink"], v["--rfd-accent"]) >= 4.5


@pytest.mark.parametrize("theme,role,surface", list(product(
    THEME_NAMES, ["--rfd-text", "--rfd-text-dim", "--rfd-danger", "--rfd-ok", "--rfd-warn"], SURFACES)))
def test_text_and_status_roles_pass_aa(theme, role, surface):
    t = theme_vars(theme)
    assert ratio(t[role], t[surface]) >= 4.5, (theme, role, surface, ratio(t[role], t[surface]))


@pytest.mark.parametrize("theme,surface", list(product(THEME_NAMES, ["--rfd-bg", "--rfd-surface"])))
def test_border_strong_is_a_3_to_1_ui_colour(theme, surface):
    t = theme_vars(theme)
    assert ratio(t["--rfd-border-strong"], t[surface]) >= 3.0


def test_accents_are_distinct_per_theme():
    for th in THEME_NAMES:
        assert len({DOOR_ACCENTS[d][th].lower() for d in DOORS}) == 4


# --- doors.html ---

DOORS_HTML = read("doors.html")
BODY_HTML = DOORS_HTML.split("<body", 1)[1]


def test_doors_html_landmarks():
    assert '<a class="rfd-skip" href="#main">' in DOORS_HTML
    assert 'id="main"' in DOORS_HTML
    assert "<header" in DOORS_HTML and "<footer" in DOORS_HTML and "<main" in DOORS_HTML
    assert BODY_HTML.count('<nav class="rfd-doors" aria-label="Ecosystem">') == 1
    assert 'aria-label="Primary"' in DOORS_HTML
    assert 'lang="en"' in DOORS_HTML and 'name="viewport"' in DOORS_HTML
    labels = re.findall(r'data-door="(\w+)"[^>]*>(\w+)</a>', BODY_HTML.split("<footer")[0])
    assert [l for _, l in labels] == ["Consulting", "Blog", "Arcade", "Play"]
    assert [k for k, _ in labels] == DOORS


def test_exactly_one_current_door_and_you_are_here():
    header = BODY_HTML.split("<footer")[0]
    assert len(re.findall(r'aria-current="true"', header)) == 1
    assert len(re.findall(r"\(you are here\)</span>", BODY_HTML)) == 1
    assert 'class="rfd-door-here"' in BODY_HTML
    assert 'class="rfd-doors-footer"' in BODY_HTML


def test_contact_and_toggle_markup():
    assert re.search(r'<a class="rfd-btn rfd-btn--primary" href="[^"]*/contact/?">Contact</a>', DOORS_HTML)
    m = re.search(r"<button[^>]*rfd-theme-toggle[^>]*>", DOORS_HTML)
    assert m and 'aria-label="Theme"' in m.group(0) and 'aria-pressed="false"' in m.group(0)
    assert "hidden" in m.group(0)


def test_toggle_script_keeps_label_fixed_and_follows_os():
    js = read("theme-toggle.js")
    assert "textContent" not in js and "aria-label" not in js
    assert "aria-pressed" in js and "addEventListener(\"change\"" in js


def test_focus_styles_present_and_never_removed():
    css = strip_comments(read("doors.css"))
    assert not re.search(r"outline\s*:\s*(none|0)\b", css)
    rules = re.findall(r"([^{}]+)\{[^{}]*outline:\s*3px[^{}]*\}", css)
    focus_sel = " ".join(r for r in rules if ":focus-visible" in r)
    for el in ("a", "button", "input"):
        assert re.search(rf"(^|[\s,]){el}:focus-visible", focus_sel), f"no :focus-visible rule for {el}"
    assert ".rfd-skip:focus" in css


def test_no_external_urls_in_css():
    for f in CSS_FILES:
        css = strip_comments(read(f))
        assert not re.search(r"https?://|(?<![\w:])//[\w.-]+\.", css), f
        for url in re.findall(r"url\(([^)]*)\)", css):
            u = url.strip("\"' ")
            assert not re.match(r"(https?:)?//", u) and not u.startswith("data:"), (f, u)


# --- preview, mark, fonts ---

def test_preview_has_every_door_by_theme_panel_with_correct_structure():
    p = read("preview.html")
    assert "<script" not in p
    for d, th in product(DOORS, THEME_NAMES):
        # nested cascade case: a theme-only element directly inside a door-only wrapper
        assert re.search(
            rf'<div data-door="{d}"><section class="panel" data-theme="{th}">.*?</section></div>', p, re.S), (d, th)
    assert len(re.findall(r'<section class="panel" data-theme="(?:dark|light)">', p)) == 8
    assert p.count('class="panel hf"') >= 2


def test_mark_svg_is_plain_shapes():
    svg = read("mark.svg")
    assert svg.lstrip().startswith("<svg")
    for bad in ("<image", "base64", "data:", "href", "<script", "<foreignObject", "http://www.w3.org/1999/xlink"):
        assert bad not in svg, bad
    assert re.search(r"<path ", svg) and 'fill="currentColor"' in svg


def test_fonts_folder_has_no_big_binaries_and_states_the_licence():
    files = [f for f in (KIT / "fonts").rglob("*") if f.is_file()]
    for f in files:
        assert f.stat().st_size <= 100 * 1024, f
    assert not [f for f in files if f.suffix.lower() in {".woff", ".woff2", ".ttf", ".otf"}] or all(
        f.stat().st_size <= 100 * 1024 for f in files)
    text = (KIT / "fonts" / "README.md").read_text(encoding="utf-8")
    assert "SIL Open Font License" in text

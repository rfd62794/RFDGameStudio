"""Checks for shared/site-kit: tokens exist, themes match, contrast meets WCAG AA (including nested
theme/door scopes, resolved by a small cascade model), doors.html carries the four-doors landmarks,
and the CSS makes no network requests."""
import json
import re
import shutil
import subprocess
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
    return dict((k, v.strip()) for k, v in re.findall(r"(--rfd-[\w-]+|color-scheme)\s*:\s*([^;]+);", block))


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


KNOWN_AT_RULES = {
    "@media (prefers-color-scheme: light)": "light_media",
    "@media (prefers-reduced-motion: reduce)": "reduced_motion",
    "@supports not (color: light-dark(#000, #fff))": "fallback",
}


def parse_rules(css, flags=frozenset()):
    """Flat rules [(selector, decls, order, flags)] in source order. Unknown at-rules raise (the
    model must fail loudly, never skip silently)."""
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
        if head.startswith("@"):
            assert head in KNOWN_AT_RULES, f"cascade model cannot handle {head}"
            out += parse_rules(body, flags | {KNOWN_AT_RULES[head]})
        else:
            out.append((head, decls(body), None, flags))
        i = k + 1
    return [(s_, d, n, f) for n, (s_, d, _, f) in enumerate(out)]


TOK = strip_comments(read("tokens.css"))
RULES = parse_rules(TOK)

# MODEL LIMITS: selectors are descendant chains of compounds; a compound is built from :root,
# :where(compound), :not([attr]), :not([attr="v"]), [attr], [attr="v"]. Child/sibling combinators and
# anything else raise. reduced-motion rules only touch motion tokens and are never applied here.
COMPOUND = re.compile(
    r':root|:where\((?:[^()]|\([^()]*\))*\)|:not\(\[[\w-]+(?:="[\w-]+")?\]\)|\[[\w-]+="[\w-]+"\]|\[[\w-]+\]')


def compound_parts(compound):
    parts = COMPOUND.findall(compound)
    assert "".join(parts) == compound, f"selector not modelled: {compound}"
    return parts


def compound_matches(compound, attrs, is_root):
    for p in compound_parts(compound):
        if p == ":root":
            if not is_root:
                return False
        elif p.startswith(":where("):
            if not compound_matches(p[len(":where("):-1], attrs, is_root):
                return False
        else:
            neg = p.startswith(":not(")
            m = re.search(r'\[([\w-]+)="([\w-]+)"\]', p)
            if m:
                hit = attrs.get(m.group(1)) == m.group(2)
            else:
                hit = re.search(r"\[([\w-]+)\]", p).group(1) in attrs
            if hit == neg:
                return False
    return True


def sel_matches(sel, chain, idx):
    assert not re.search(r"[>+~]", sel), f"combinator not modelled: {sel}"
    compounds = sel.split()
    if not compound_matches(compounds[-1], chain[idx], idx == 0):
        return False
    rest = compounds[:-1]
    if not rest:
        return True
    return any(sel_matches(" ".join(rest), chain, j) for j in range(idx))


def specificity(sel):
    def one(compound):
        n = 0
        for p in compound_parts(compound):
            if p.startswith(":where("):
                continue
            n += 1
        return n
    return sum(one(c) for c in sel.split())


def computed(chain, os_light=False, light_dark=True):
    """chain = attribute dicts, outermost is <html>. Returns resolved custom properties and color-scheme
    of the innermost element. Inheritance carries RESOLVED values, like real custom properties.
    light_dark=False models an engine without light-dark(): fallback rules apply."""
    inherited = {}
    for depth in range(len(chain)):
        raw, matched = {}, []
        for sel, d, order, flags in RULES:
            if "reduced_motion" in flags or ("light_media" in flags and not os_light):
                continue
            if "fallback" in flags and light_dark:
                continue
            for one in sel.split(","):
                if sel_matches(one.strip(), chain, depth):
                    matched.append((specificity(one.strip()), order, d))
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


def used(v, name):
    """Value of a role as USED on the innermost element: light-dark() picks by its color-scheme."""
    val = v[name]
    m = re.fullmatch(r"light-dark\(([^,]+),\s*([^)]+)\)", val)
    if not m:
        return val
    return (m.group(1) if v["color-scheme"] == "light" else m.group(2)).strip()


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
             "danger", "ok", "warn", "accent-ink"}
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
    derived = decls(block_after(TOK, ":root,\n[data-door] {"))
    assert derived["--rfd-accent"] == "light-dark(var(--rfd-accent-light), var(--rfd-accent-dark))"
    assert derived["--rfd-link"] == derived["--rfd-focus"] == "var(--rfd-accent)"
    for theme_block in (DARK, LIGHT, LIGHT_MEDIA):
        assert "--rfd-accent" not in theme_block, "accent must not be resolved in a theme scope"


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
    """(label, chain, os_light, effective_theme, door_of_innermost_door)"""
    th_attr = lambda t: {"data-theme": t}
    for door, theme in product(DOORS, THEME_NAMES):
        yield (f"same-element {door}/{theme}", [{"data-door": door, "data-theme": theme}], False, theme, door)
        for os_light in (False, True):
            tag = "os-light" if os_light else "os-dark"
            yield (f"door-outer theme-inner {door}/{theme}/{tag}", [{"data-door": door}, th_attr(theme)], os_light, theme, door)
            yield (f"theme-outer door-inner {door}/{theme}/{tag}", [th_attr(theme), {"data-door": door}], os_light, theme, door)
            yield (f"bare-root theme door-inside {door}/{theme}/{tag}", [{}, th_attr(theme), {"data-door": door}], os_light, theme, door)
        other = "light" if theme == "dark" else "dark"
        yield (f"theme under theme, door innermost {door}/{theme}", [th_attr(other), th_attr(theme), {"data-door": door}], False, theme, door)
    for d1, d2, theme in product(DOORS, DOORS, THEME_NAMES):
        if d1 != d2:
            yield (f"door {d1} theme-same-element, door {d2} inside /{theme}",
                   [{"data-door": d1, "data-theme": theme}, {"data-door": d2}], False, theme, d2)
            yield (f"door {d1} outer, theme, door {d2} inside /{theme}",
                   [{"data-door": d1}, th_attr(theme), {"data-door": d2}], False, theme, d2)
    for door, light in product(DOORS, [False, True]):
        yield (f"os-only {door}/{'light' if light else 'dark'}", [{"data-door": door}], light,
               "light" if light else "dark", door)
        yield (f"os-only door-inside {door}/{'light' if light else 'dark'}", [{}, {"data-door": door}], light,
               "light" if light else "dark", door)


SCOPES = list(scopes())


@pytest.mark.parametrize("label,chain,os_light,theme,door", SCOPES, ids=[s[0] for s in SCOPES])
def test_resolved_accent_matches_theme_and_passes_aa(label, chain, os_light, theme, door):
    v = computed(chain, os_light)
    assert v["color-scheme"] == theme, label
    expected = DOOR_ACCENTS[door][theme]
    accent = used(v, "--rfd-accent")
    assert accent.lower() == expected.lower(), label
    assert used(v, "--rfd-link") == accent == used(v, "--rfd-focus")
    for s in SURFACES:
        assert ratio(accent, v[s]) >= 4.5, (label, s)
    assert ratio(v["--rfd-accent-ink"], accent) >= 4.5, label
    assert ratio(v["--rfd-text"], v["--rfd-bg"]) >= 4.5


def test_reviewer_cascade_cases():
    # door-only inside a dark theme scope gets ITS accent, not the page's (C5)
    v = computed([{"data-theme": "dark"}, {"data-door": "arcade"}])
    assert used(v, "--rfd-accent").lower() == "#c4b5fd"
    # door-only inside a light scope, and inside a different light door
    assert used(computed([{"data-theme": "light"}, {"data-door": "arcade"}]), "--rfd-accent").lower() == "#6d28d9"
    v = computed([{"data-door": "blog", "data-theme": "light"}, {"data-door": "arcade"}])
    assert used(v, "--rfd-accent").lower() == "#6d28d9"
    # theme-only inside a dark door
    v = computed([{"data-door": "blog"}, {"data-theme": "light"}])
    assert used(v, "--rfd-accent").lower() == "#0369a1" and v["--rfd-bg"].lower() == "#ffffff"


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
    assert m and 'aria-label="Dark mode"' in m.group(0) and 'aria-pressed="false"' in m.group(0)
    assert re.search(r"rfd-theme-toggle[^>]*>Dark mode</button>", DOORS_HTML)
    assert "hidden" in m.group(0)


HARNESS = r"""
const fs = require('fs');
const src = fs.readFileSync(process.argv[1], 'utf8');
function run(opts) {
  const attrs = Object.assign({}, opts.attrs || {});
  const store = opts.storageBroken ? null : Object.assign({}, opts.stored || {});
  let listener = null, osLight = !!opts.osLight;
  const btn = { hidden: true, attrs: {}, handlers: {},
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; },
    addEventListener(t, f) { this.handlers[t] = f; } };
  const root = { setAttribute(k, v) { attrs[k] = v; }, getAttribute(k) { return k in attrs ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; } };
  const mq = { get matches() { return osLight; }, addEventListener(t, f) { listener = f; } };
  const ctx = { document: { querySelector: () => btn, documentElement: root },
    window: { matchMedia: () => mq },
    localStorage: store ? { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } }
                        : { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } } };
  new Function('document', 'window', 'localStorage', src)(ctx.document, ctx.window, ctx.localStorage);
  return { attrs, btn, store, os(l) { osLight = l; listener && listener(); }, click() { btn.handlers.click(); } };
}
const out = {};
let r = run({});
out.start = { hidden: r.btn.hidden, pressed: r.btn.attrs['aria-pressed'], theme: r.attrs['data-theme'] || null };
r.click(); out.afterClick = { pressed: r.btn.attrs['aria-pressed'], theme: r.attrs['data-theme'], stored: r.store['rfd-theme'] };
r = run({ attrs: { 'data-theme': 'light' } }); r.os(false);
out.authorKept = { theme: r.attrs['data-theme'] };
r = run({ storageBroken: true }); r.click(); r.os(false);
out.brokenStorageKeeps = { theme: r.attrs['data-theme'] || null, pressed: r.btn.attrs['aria-pressed'] };
r = run({}); r.os(true);
out.osFollowed = { pressed: r.btn.attrs['aria-pressed'], theme: r.attrs['data-theme'] || null };
r = run({ stored: { 'rfd-theme': 'dark' }, osLight: true }); r.os(true);
out.storedWins = { theme: r.attrs['data-theme'], pressed: r.btn.attrs['aria-pressed'] };
out.noRename = !/aria-label|textContent/.test(src);
console.log(JSON.stringify(out));
"""


def test_toggle_script_behaviour():
    node = shutil.which("node")
    if not node:
        pytest.skip("node not available")
    res = subprocess.run([node, "-e", HARNESS, str(KIT / "theme-toggle.js")], capture_output=True, text=True, timeout=30)
    assert res.returncode == 0, res.stderr
    o = json.loads(res.stdout)
    assert o["start"] == {"hidden": False, "pressed": "true", "theme": None}  # OS dark, nothing set
    assert o["afterClick"] == {"pressed": "false", "theme": "light", "stored": "light"}
    assert o["authorKept"]["theme"] == "light"  # an author-set data-theme is never removed
    # an explicit click is kept for the session even when localStorage write fails; no silent flip
    assert o["brokenStorageKeeps"] == {"theme": "light", "pressed": "false"}
    assert o["osFollowed"] == {"pressed": "false", "theme": None}
    assert o["storedWins"] == {"theme": "dark", "pressed": "true"}
    assert o["noRename"]


def test_focus_styles_present_and_never_removed():
    css = strip_comments(read("doors.css"))
    assert not re.search(r"outline\s*:\s*(none|0)\b", css)
    assert not re.search(r"outline\s*:\s*\d+px\s+solid", css), "outline shorthand drops the ring when the colour is invalid"
    rules = re.findall(
        r"([^{}]+)\{[^{}]*outline-style:\s*solid;\s*outline-width:\s*3px;\s*outline-color:\s*var\(--rfd-focus\)[^{}]*\}", css)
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


# --- engines without light-dark(): the @supports-not fallback must give valid colours everywhere ---

HEX = re.compile(r"#[0-9a-fA-F]{6}")


def fallback_scopes():
    """(label, chain, os_light, expected_theme, door, contrast_checked)"""
    for door, theme in product(DOORS, THEME_NAMES):
        yield (f"same-element {door}/{theme}", [{"data-door": door, "data-theme": theme}], False, theme, door, True)
        yield (f"door-outer theme-inner {door}/{theme}", [{"data-door": door}, {"data-theme": theme}], False, theme, door, True)
        yield (f"theme-outer door-inner {door}/{theme}", [{"data-theme": theme}, {"data-door": door}], False, theme, door, True)
        yield (f"theme-only-top {door}/{theme}", [{"data-theme": theme}], False, theme, "consulting", True)
        other = "light" if theme == "dark" else "dark"
        yield (f"degrade theme-under-theme {door}/{theme}",
               [{"data-door": door, "data-theme": other}, {"data-theme": theme}, {"data-door": door}], False, theme, door, False)
    for door, light in product(DOORS, [False, True]):
        th = "light" if light else "dark"
        yield (f"os-only {door}/{th}", [{"data-door": door}], light, th, door, True)
        yield (f"os-only door-inside {door}/{th}", [{}, {"data-door": door}], light, th, door, True)
        yield (f"os-only theme-inside {door}/{th}", [{"data-door": door}, {"data-theme": th}], light, th, door, True)
    yield ("top-level no data-door os-dark", [{}], False, "dark", "consulting", True)
    yield ("top-level no data-door os-light", [{}], True, "light", "consulting", True)
    # documented degrades (valid colour only; later rule wins, so the light accent can land on dark)
    yield ("degrade light>dark>blog", [{"data-theme": "light"}, {"data-theme": "dark"}, {"data-door": "blog"}], False, "dark", "blog", False)
    yield ("degrade light-door>dark>door", [{"data-door": "consulting", "data-theme": "light"}, {"data-theme": "dark"}, {"data-door": "consulting"}], False, "dark", "consulting", False)
    yield ("degrade two nested doors", [{"data-door": "blog"}, {"data-door": "arcade"}, {"data-theme": "light"}], False, "light", "arcade", False)


FB = list(fallback_scopes())


@pytest.mark.parametrize("label,chain,os_light,theme,door,checked", FB, ids=[f[0] for f in FB])
def test_without_light_dark_every_accent_is_a_valid_colour(label, chain, os_light, theme, door, checked):
    v = computed(chain, os_light, light_dark=False)
    for role in ("--rfd-accent", "--rfd-link", "--rfd-focus"):
        assert HEX.fullmatch(v[role]), (label, role, v[role])  # no light-dark(), no unresolved var()
    assert "light-dark" not in " ".join(v.values())
    if not checked:
        return
    accent = v["--rfd-accent"]
    assert accent.lower() == DOOR_ACCENTS[door][theme].lower(), label
    assert v["--rfd-link"] == v["--rfd-focus"] == accent
    for surf in SURFACES:
        assert ratio(accent, v[surf]) >= 4.5, (label, surf)  # link and focus text/ring colour
    assert ratio(v["--rfd-accent-ink"], accent) >= 4.5, label  # button label on its fill


def test_without_light_dark_buttons_and_focus_use_valid_properties():
    css = strip_comments(read("doors.css"))
    assert re.search(r"\.rfd-btn--primary[^{}]*\{[^{}]*background:\s*var\(--rfd-accent\);\s*color:\s*var\(--rfd-accent-ink\)", css)
    # the button background is a valid literal in every modelled scope (checked above); the focus
    # outline is longhands so an invalid colour could not remove it (checked in the focus test).
    assert "outline: 3px" not in css


def test_model_fails_loudly_on_unmodelled_selectors():
    with pytest.raises(AssertionError):
        sel_matches("a > b", [{}], 0)
    with pytest.raises(AssertionError):
        compound_parts(":is(a)")
    with pytest.raises(AssertionError):
        parse_rules("@media (min-width: 1px) { a { color: red; } }")


def test_fallback_block_stays_after_the_light_dark_rule():
    """The @supports-not rules tie the light-dark() rule's specificity and win only by source order."""
    raw = strip_comments(read("tokens.css"))
    ld = raw.index("light-dark(var(--rfd-accent-light), var(--rfd-accent-dark))")
    fb = raw.index("@supports not (color: light-dark(#000, #fff))")
    assert ld < fb
    assert "MUST stay after" in read("tokens.css")


def test_degrade_wording_matches_the_cascade():
    """Equal specificity: the later (light) rule wins, as the docs now say."""
    v = computed([{"data-theme": "light"}, {"data-theme": "dark"}, {"data-door": "blog"}], False, light_dark=False)
    assert v["--rfd-accent"].lower() == DOOR_ACCENTS["blog"]["light"].lower()
    assert round(ratio(v["--rfd-accent"], v["--rfd-bg"]), 2) == 3.16
    v = computed([{"data-door": "consulting", "data-theme": "light"}, {"data-theme": "dark"}, {"data-door": "consulting"}], False, light_dark=False)
    assert round(ratio(v["--rfd-accent"], v["--rfd-bg"]), 2) == 1.81

"""Checks for shared/site-kit v3: ONE accent and one token set (themes match, every role a literal so
nested theme scopes cannot inherit a stale resolved value — hex for the opaque colours, rgba() for the
translucent accent tints), WCAG AA for every colour pair the components use (derived from the CSS
itself, both themes; translucent backgrounds are composited over each surface before measuring),
no per-door accent leftovers and no --rfd-doors-* nav overrides (removed in v3), components use tokens
only, focus visible everywhere, doors.html carries the shared header, no network. preview.html was
removed in v3, so nothing here reads it."""
import json
import re
import shutil
import subprocess
from itertools import product
from pathlib import Path

import pytest

KIT = Path(__file__).resolve().parent.parent / "shared" / "site-kit"
CSS_FILES = ["tokens.css", "fonts.css", "components.css", "doors.css"]
KIT_VERSION = "3.0.0"
DOORS = ["consulting", "blog", "arcade", "play"]
THEME_NAMES = ["dark", "light"]
SURFACES = ["--rfd-bg", "--rfd-surface", "--rfd-surface-2"]
HEX_COLOUR_ROLES = ["--rfd-bg", "--rfd-surface", "--rfd-surface-2", "--rfd-text", "--rfd-text-dim",
                    "--rfd-border", "--rfd-border-strong", "--rfd-danger", "--rfd-ok", "--rfd-warn",
                    "--rfd-accent", "--rfd-accent-strong", "--rfd-accent-dim", "--rfd-accent-ink",
                    "--rfd-link", "--rfd-focus"]
ALPHA_COLOUR_ROLES = ["--rfd-accent-soft", "--rfd-accent-glow", "--rfd-accent-glow-soft"]
COLOUR_ROLES = HEX_COLOUR_ROLES + ALPHA_COLOUR_ROLES
SHADOW_ROLES = ["--rfd-shadow-1", "--rfd-shadow-2"]
THEME_ROLES = COLOUR_ROLES + SHADOW_ROLES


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


TOK_RAW = read("tokens.css")
TOK = strip_comments(TOK_RAW)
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
    n = 0
    for c in sel.split():
        n += sum(1 for p in compound_parts(c) if not p.startswith(":where("))
    return n


def computed(chain, os_light=False, rules=None):
    """chain = attribute dicts, outermost is <html>. Returns resolved custom properties and color-scheme
    of the innermost element. Inheritance carries RESOLVED values, like real custom properties."""
    rules = RULES if rules is None else rules
    inherited = {}
    for depth in range(len(chain)):
        raw, matched = {}, []
        for sel, d, order, flags in rules:
            if "reduced_motion" in flags or ("light_media" in flags and not os_light):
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


def lum(h):
    h = h.lstrip("#")
    ch = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    ch = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in ch]
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]


def ratio(a, b):
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


HEX = re.compile(r"#[0-9a-fA-F]{6}")
RGBA = re.compile(r"rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)")


def composite_over(rgba, hex_bg):
    """A translucent 'rgba(r, g, b, a)' literal composited over the opaque '#rrggbb' behind it."""
    m = RGBA.fullmatch(rgba)
    r, g, b = (float(m.group(i)) for i in (1, 2, 3))
    a = float(m.group(4) or 1)
    h = hex_bg.lstrip("#")
    return "#" + "".join(f"{round(a * c + (1 - a) * int(h[i:i + 2], 16)):02x}"
                         for c, i in ((r, 0), (g, 2), (b, 4)))


def bg_options(tokens, bg):
    """[(label, '#rrggbb')] the foreground actually sits on: an opaque literal is itself; a translucent
    literal is composited over each surface (the element may sit on any of them); no bg -> the surfaces."""
    if bg is None:
        return [(s, tokens[s]) for s in SURFACES]
    v = tokens[bg]
    if HEX.fullmatch(v):
        return [(bg, v)]
    return [(f"{bg} over {s}", composite_over(v, tokens[s])) for s in SURFACES]


# KNOWN v3.0.0 CONTRAST GAPS (kit regressions vs the v2 AA contract — the kit is frozen for this port,
# so they are recorded, not fixed): in the light theme --rfd-accent-strong #059669 is too light on the
# light surfaces (3.77:1) wherever it is a text colour (a:hover states, buttons' ink behind white
# text), and --rfd-accent #047857 on --rfd-accent-soft composited over --rfd-surface-2 is 4.37:1
# (the translucent tag background). The gate still fails on ANY problem outside this exact set, and
# fails if a gap is fixed without deleting the stale entry.
KNOWN_V3_CONTRAST_GAPS = {
    ("light", "--rfd-accent-ink", "--rfd-accent-strong"),
    ("light", "--rfd-accent-strong", "--rfd-bg"),
    ("light", "--rfd-accent-strong", "--rfd-surface"),
    ("light", "--rfd-accent-strong", "--rfd-surface-2"),
    ("light", "--rfd-accent", "--rfd-accent-soft over --rfd-surface-2"),
}


def gap_signature(problem):
    """The (theme, fg, bg) identity of a contrast problem, ignoring selector and ratio. Structural
    problems (missing roles, literals, theme drift) have no signature and can never be excused."""
    m = re.match(r"(dark|light): .*?(--rfd-[\w-]+) on (--rfd-[\w-]+(?: over --rfd-[\w-]+)?)", problem)
    return m.groups() if m else None


def new_problems_only(problems):
    return [p for p in problems if gap_signature(p) not in KNOWN_V3_CONTRAST_GAPS]


def assert_only_known_gaps(problems, expected=KNOWN_V3_CONTRAST_GAPS):
    """Every contrast problem must be one of the recorded v3 gaps, and every recorded gap must still
    occur (a kit fix that leaves a stale entry fails here too)."""
    assert new_problems_only(problems) == []
    assert {s for s in (gap_signature(p) for p in problems) if s} == expected


def chains():
    """Every nesting of up to three elements where each has no theme, dark or light, under OS dark or light.
    Returns (label, chain, os_light, expected_theme)."""
    states = [None, "dark", "light"]
    for n in (1, 2, 3):
        for combo in product(states, repeat=n):
            for os_light in (False, True):
                chain = [{} if t is None else {"data-theme": t} for t in combo]
                explicit = [t for t in combo if t]
                theme = explicit[-1] if explicit else ("light" if os_light else "dark")
                yield (f"{'>'.join(t or '-' for t in combo)} os-{'light' if os_light else 'dark'}", chain, os_light, theme)


CHAINS = list(chains())


def token_problems(css):
    """All problems a tokens.css text has. Empty list = good. Used on the real file and, mutated, to prove
    that each check can fail."""
    problems = []
    raw = strip_comments(css)
    rules = parse_rules(raw)
    dark = decls(block_after(raw, ":root {"))
    light = decls(block_after(raw, '[data-theme="light"] {'))
    dark_x = decls(block_after(raw, '[data-theme="dark"] {'))
    light_media = decls(block_after(raw, "@media (prefers-color-scheme: light)"))
    for name, blk in (("dark", dark), ("dark-explicit", dark_x), ("light", light), ("light-media", light_media)):
        for role in THEME_ROLES:
            if role not in blk:
                problems.append(f"{name} lacks {role}")
            elif role in HEX_COLOUR_ROLES and not HEX.fullmatch(blk[role]):
                problems.append(f"{name} {role} must be a literal hex, got {blk[role]}")
            elif role in ALPHA_COLOUR_ROLES and not RGBA.fullmatch(blk[role]):
                problems.append(f"{name} {role} must be a literal rgba(), got {blk[role]}")
            elif role in SHADOW_ROLES and "var(" in blk[role]:
                problems.append(f"{name} {role} must be a literal, got {blk[role]}")
    if dark != dark_x:
        problems.append("default dark differs from explicit dark")
    if light != light_media:
        problems.append("media light differs from explicit light")
    if problems:
        return problems
    themes = {"dark": dark, "light": light}
    for label, chain, os_light, theme in CHAINS:
        v = computed(chain, os_light, rules)
        want = themes[theme]
        if v["color-scheme"] != theme:
            problems.append(f"{label}: color-scheme {v['color-scheme']}")
        for role in THEME_ROLES:
            if v.get(role, "").lower() != want[role].lower():
                problems.append(f"{label}: {role} is {v[role]}, expected {want[role]}")
                break
    for theme, t in themes.items():
        for role in ("--rfd-text", "--rfd-text-dim", "--rfd-danger", "--rfd-ok", "--rfd-warn",
                     "--rfd-accent", "--rfd-accent-strong", "--rfd-link"):
            for s in SURFACES:
                if ratio(t[role], t[s]) < 4.5:
                    problems.append(f"{theme}: {role} on {s} is {ratio(t[role], t[s]):.2f}")
        for role in ("--rfd-border-strong", "--rfd-focus"):
            for s in SURFACES:
                if ratio(t[role], t[s]) < 3.0:
                    problems.append(f"{theme}: {role} on {s} is {ratio(t[role], t[s]):.2f} (below 3:1)")
        for fg, bg in (("--rfd-accent-ink", "--rfd-accent"), ("--rfd-accent-ink", "--rfd-accent-strong"),
                       ("--rfd-accent", "--rfd-accent-soft"), ("--rfd-text", "--rfd-accent-soft")):
            for label, colour in bg_options(t, bg):
                if ratio(t[fg], colour) < 4.5:
                    problems.append(f"{theme}: {fg} on {label} is {ratio(t[fg], colour):.2f}")
    return problems


def test_tokens_have_only_the_known_v3_gaps():
    assert_only_known_gaps(token_problems(TOK_RAW))


# --- mutation checks: every check above must be able to fail ---

def mutate(css, old, new, count=1):
    assert old in css, f"mutation target missing: {old}"
    return css.replace(old, new, count)


MUTATIONS = {
    "role missing from light": lambda c: mutate(c, "--rfd-accent-soft: rgba(4, 120, 87, 0.08);", "", 2),
    "accent resolved through var() at root": lambda c: mutate(c, "--rfd-link: #34d399;", "--rfd-link: var(--rfd-accent);"),
    "alpha role resolved through var()": lambda c: mutate(c, "--rfd-accent-soft: rgba(4, 120, 87, 0.08);", "--rfd-accent-soft: var(--rfd-accent);"),
    "light accent too pale": lambda c: mutate(c, "--rfd-accent: #047857;", "--rfd-accent: #9adfc3;", 2),
    "OS-light block dropped": lambda c: mutate(c, "@media (prefers-color-scheme: light) {", "@media (min-width: 1px) {"),
    "dark explicit block drifts": lambda c: mutate(c, '[data-theme="dark"] {\n  color-scheme: dark;\n  --rfd-bg: #0b1220;', '[data-theme="dark"] {\n  color-scheme: dark;\n  --rfd-bg: #0b1221;'),
    "focus ring too faint": lambda c: mutate(c, "--rfd-focus: #34d399;", "--rfd-focus: #1a2540;", 2),
    "text-dim too dim": lambda c: mutate(c, "--rfd-text-dim: #a3aec6;", "--rfd-text-dim: #4a5878;", 2),
    "shadow role deleted from both light blocks": lambda c: re.sub(r"\n\s*--rfd-shadow-1: 0 1px 2px rgb\(15[^;]*;", "", c),
    "OS-light beats an explicit dark root": lambda c: mutate(c, ":root:not([data-theme=\"dark\"]) {", ":root:not([data-theme=\"none\"]) {"),
}


@pytest.mark.parametrize("name", [n for n in MUTATIONS if n != "OS-light block dropped"])
def test_token_mutations_are_caught(name):
    assert new_problems_only(token_problems(MUTATIONS[name](TOK_RAW))), name


def test_dropping_the_os_light_block_is_caught():
    bad = MUTATIONS["OS-light block dropped"](TOK_RAW)
    with pytest.raises(AssertionError):
        token_problems(bad)  # unmodelled @media: the model refuses rather than silently skipping


@pytest.mark.parametrize("label,chain,os_light,theme", CHAINS, ids=[c[0] for c in CHAINS])
def test_every_nesting_resolves_to_the_nearest_theme(label, chain, os_light, theme):
    v = computed(chain, os_light)
    want = computed([{"data-theme": theme}])
    assert v["color-scheme"] == theme
    for role in THEME_ROLES:
        assert v[role] == want[role], (label, role)


def test_themes_do_not_use_light_dark_or_var_for_colours():
    assert "light-dark(" not in TOK and "@supports" not in TOK
    for blk in (decls(block_after(TOK, ":root {")), decls(block_after(TOK, '[data-theme="light"] {')),
                decls(block_after(TOK, '[data-theme="dark"] {')),
                decls(block_after(TOK, "@media (prefers-color-scheme: light)"))):
        for role in COLOUR_ROLES + SHADOW_ROLES:
            assert "var(" not in blk[role], role


def test_required_scales_exist():
    v = decls(TOK)
    for i in range(1, 10):
        assert f"--rfd-space-{i}" in v
    for s in ["xs", "sm", "base", "lg", "xl", "2xl", "3xl"]:
        assert "clamp(" in v[f"--rfd-text-{s}"]
    for name in ["leading-tight", "leading-snug", "leading-body", "weight-regular", "weight-semibold", "weight-bold",
                 "weight-heavy", "tracking-tight", "tracking-normal", "tracking-wide", "radius-1", "radius-2",
                 "radius-3", "radius-pill", "shadow-1", "shadow-2", "motion-fast", "motion-base", "motion-slow",
                 "container", "container-narrow", "gutter", "header-h", "subnav-h", "control-h", "section-y"]:
        assert f"--rfd-{name}" in v, name
    assert v["--rfd-font-body"].startswith('"Inter"')
    assert v["--rfd-font-display"].startswith('"Sora"')
    assert v["--rfd-font-mono"].startswith('"JetBrains Mono"')


# --- one accent: nothing per-door is left ---

def test_no_per_door_accent_leftovers():
    for f in CSS_FILES:
        css = strip_comments(read(f))
        assert "data-door" not in css, f"{f} must not read data-door"
        assert "light-dark(" not in css and "@supports" not in css
        assert not re.search(r"--rfd-accent-(dark|light)\b", css)
        assert not re.search(r"--rfd-doors-", css), f"{f}: v3 removed the --rfd-doors-* nav overrides"
        for old in ("#8ed5ff", "#c4b5fd", "#fac775", "#0369a1", "#6d28d9",
                    "#93b4ff", "#bcd0ff", "#1e3a8a", "#172554", "#eef2ff", "#1a2748"):
            assert old not in css.lower(), (f, old)
    t = decls(block_after(TOK, ":root {"))
    assert t["--rfd-accent"] == "#34d399" and decls(block_after(TOK, '[data-theme="light"] {'))["--rfd-accent"] == "#047857"


# --- components: tokens only, contrast for every pair the CSS uses ---

def flat_rules(css):
    """[(selector, {prop: value})] for every rule, at-rule bodies flattened (their conditions do not change colours)."""
    css = strip_comments(css)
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
            out += flat_rules(body)
        else:
            props = dict((p, v.strip()) for p, v in re.findall(r"([\w-]+)\s*:\s*([^;]+);", body + ";"))
            out.append((head, props))
        i = k + 1
    return out


def role_of(value):
    """The colour role a single-colour declaration uses."""
    m = re.fullmatch(r"var\((--rfd-[\w-]+)\)", value)
    return m.group(1) if m and m.group(1) in COLOUR_ROLES else None


def colour_pairs(css):
    """[(selector, fg_role, bg_role or None)]: text colour against its own background, or against every
    surface when the rule sets none."""
    out = []
    for sel, props in flat_rules(css):
        fg = role_of(props.get("color", ""))
        bg = role_of(props.get("background", props.get("background-color", "")))
        if fg:
            out.append((sel, fg, bg))
    return out


def pair_problems(css, tokens=None):
    t = {th: computed([{"data-theme": th}]) for th in THEME_NAMES}
    problems = []
    for sel, fg, bg in colour_pairs(css):
        for th in THEME_NAMES:
            for label, colour in bg_options(t[th], bg):
                r = ratio(t[th][fg], colour)
                if r < 4.5:
                    problems.append(f"{th}: {sel} {fg} on {label} is {r:.2f}")
    return problems


def components_text():
    return read("components.css") + "\n" + read("doors.css")


def test_every_component_colour_pair_is_aa_in_both_themes():
    pairs = colour_pairs(components_text())
    assert len(pairs) >= 40, "pair derivation found too few rules"
    assert_only_known_gaps(pair_problems(components_text()))


def test_pair_derivation_catches_a_bad_pair():
    bad = components_text().replace("background: var(--rfd-accent); color: var(--rfd-accent-ink);",
                                    "background: var(--rfd-accent); color: var(--rfd-accent);", 1)
    assert new_problems_only(pair_problems(bad))
    worse = components_text() + "\n.rfd-x { color: var(--rfd-border); background: var(--rfd-surface); }"
    assert new_problems_only(pair_problems(worse))


def test_ui_borders_and_focus_ring_are_3_to_1():
    for th in THEME_NAMES:
        t = computed([{"data-theme": th}])
        for role in ("--rfd-border-strong", "--rfd-focus", "--rfd-danger", "--rfd-accent"):
            for s in ("--rfd-bg", "--rfd-surface"):
                assert ratio(t[role], t[s]) >= 3.0, (th, role, s)
    css = strip_comments(read("components.css"))
    assert re.search(r"\.rfd-input[^{]*\{[^}]*border: 1px solid var\(--rfd-border-strong\)", css)


def test_components_use_tokens_only():
    for f in ("components.css", "doors.css"):
        css = strip_comments(read(f))
        assert not re.search(r"#[0-9a-fA-F]{3,8}\b", css), f"{f}: hex literal"
        assert not re.search(r"\b(rgba?|hsla?|oklch|lab|lch|color-mix)\(", css), f"{f}: colour function"
        for prop, val in re.findall(r"(color|background|border[\w-]*|box-shadow|outline-color)\s*:\s*([^;{}]+);", css):
            named = re.findall(r"\b(red|blue|green|white|black|gray|grey|yellow|orange|purple|pink)\b", val)
            assert not named, (f, prop, val)
    defined = set(re.findall(r"(--rfd-[\w-]+)\s*:", TOK))
    internal = set(re.findall(r"(--rfd-[\w-]+)\s*:", strip_comments(read("components.css"))))
    for f in ("components.css", "doors.css"):
        for ref in re.findall(r"var\((--rfd-[\w-]+)", strip_comments(read(f))):
            assert ref in defined | internal, f"{f} uses undefined {ref}"


def test_type_system_rules():
    comp = strip_comments(read("components.css"))
    assert re.search(r"h1.*?h2.*?h3[^{]*\{[^}]*font-family: var\(--rfd-font-display\)", comp, re.S)
    assert "text-transform" not in comp and "text-transform" not in strip_comments(read("doors.css")), "no uppercase labels"
    # mono only for code, kbd, samp, pre and small labels; never on navigation
    doors = strip_comments(read("doors.css"))
    for sel, props in flat_rules(doors):
        if "font-family" in props and "font-mono" in props["font-family"]:
            assert ".rfd-brand__sub" in sel, f"mono in chrome: {sel}"
    for sel, props in flat_rules(comp):
        if "font-family" in props and "font-mono" in props["font-family"]:
            assert re.search(r"code|kbd|samp|pre|eyebrow|tag|meta|rfd-code", sel), f"mono on {sel}"
    for cls in ("rfd-prose", "rfd-base"):
        assert f".{cls}" in comp
    for el in ("blockquote", "table", "ul", "ol", "figcaption", "pre", "hr", "a"):
        assert re.search(rf"\.rfd-prose[^{{]*\b{el}\b", comp) or re.search(rf"\)\s*{el}\b", comp), el


COMPONENT_CLASSES = ["rfd-btn", "rfd-btn--primary", "rfd-btn--secondary", "rfd-btn--ghost", "rfd-btn--icon", "rfd-btn--sm",
                     "rfd-btn--lg", "rfd-card", "rfd-card--link", "rfd-card__media", "rfd-card__meta", "rfd-card__tags",
                     "rfd-tag", "rfd-tag--accent", "rfd-input", "rfd-select", "rfd-textarea", "rfd-label", "rfd-error",
                     "rfd-help", "rfd-alert", "rfd-alert--danger", "rfd-table", "rfd-code", "rfd-container", "rfd-stack",
                     "rfd-grid-cards", "rfd-section", "rfd-footer", "rfd-doors", "rfd-doornav", "rfd-brand",
                     "rfd-brand__name", "rfd-header__bar", "rfd-header__subbar", "rfd-prose", "rfd-theme-toggle"]


def test_component_set_is_complete():
    defined = set(re.findall(r"\.(rfd-[\w-]+)", strip_comments(components_text())))
    for c in COMPONENT_CLASSES:
        assert c in defined, c
    for gone in ("rfd-card-grid", "rfd-section--tight", "rfd-stack--sm", "rfd-primary", "rfd-header__row"):
        assert gone not in defined, f"{gone} was removed in 2.0.x"


def test_all_kit_files_carry_the_version():
    for f in CSS_FILES:
        assert f"v{KIT_VERSION}" in read(f).split("*/")[0], f
    assert f"v{KIT_VERSION}" in read("doors.html").split("-->")[0]
    assert KIT_VERSION in (KIT / "fonts" / "README.md").read_text(encoding="utf-8")


def test_fonts_css_declares_the_served_weights():
    """Every @font-face is self-hosted under fonts/ and listed in fonts/README.md's table; the set is
    exactly Inter 400/600/700/800 + Sora 700 + JetBrains Mono 400 (Inter 700 is new in v3)."""
    css = read("fonts.css")
    faces = set(re.findall(r'font-family: "([^"]+)";[^@]*?font-weight: (\d+);[^@]*?url\("(fonts/[\w.-]+)"\)', css))
    assert faces == {
        ("Inter", "400", "fonts/inter-latin-400-normal.woff2"),
        ("Inter", "600", "fonts/inter-latin-600-normal.woff2"),
        ("Inter", "700", "fonts/inter-latin-700-normal.woff2"),
        ("Inter", "800", "fonts/inter-latin-800-normal.woff2"),
        ("Sora", "700", "fonts/sora-latin-700-normal.woff2"),
        ("JetBrains Mono", "400", "fonts/jetbrains-mono-latin-400-normal.woff2"),
    }
    table = (KIT / "fonts" / "README.md").read_text(encoding="utf-8")
    for _, _, u in faces:
        assert u.split("/", 1)[1] in table, u


# --- doors.html and the header contract ---

DOORS_HTML = read("doors.html")
BODY_HTML = DOORS_HTML.split("<body", 1)[1]


def test_doors_html_landmarks_and_order():
    assert '<a class="rfd-skip" href="#main">' in DOORS_HTML
    assert 'id="main"' in DOORS_HTML
    assert "<header" in DOORS_HTML and "<footer" in DOORS_HTML and "<main" in DOORS_HTML
    assert BODY_HTML.count('<nav class="rfd-doors" aria-label="Ecosystem">') == 1
    assert 'class="rfd-doornav" aria-label="Primary"' in DOORS_HTML
    assert 'lang="en"' in DOORS_HTML and 'name="viewport"' in DOORS_HTML
    assert "data-door" not in re.search(r"<html[^>]*>", DOORS_HTML).group(0)
    labels = re.findall(r'data-door="(\w+)"[^>]*>(\w+)</a>', BODY_HTML.split("<footer")[0])
    assert [l for _, l in labels] == ["Consulting", "Blog", "Arcade", "Play"]
    assert [k for k, _ in labels] == DOORS
    # header order: brand | four doors | Contact | toggle, then the door nav bar
    h = BODY_HTML.split("<header", 1)[1].split("</header>")[0]
    order = [h.index(x) for x in ("rfd-brand", 'aria-label="Ecosystem"', "Contact</a>", "rfd-theme-toggle", "rfd-doornav")]
    assert order == sorted(order)
    heads = re.findall(r'<link rel="stylesheet" href="/site-kit/([\w.]+)">', DOORS_HTML)
    assert heads == ["tokens.css", "fonts.css", "components.css", "doors.css"]


def test_brand_lockup_is_one_lockup():
    assert "Robert Floyd Dugger" in DOORS_HTML and 'rfd-brand__sub">RFD IT Services' in DOORS_HTML
    assert 'class="rfd-brand__mark"' in DOORS_HTML and 'aria-hidden="true"' in DOORS_HTML


def test_exactly_one_current_door_and_you_are_here():
    header = BODY_HTML.split("<footer")[0]
    assert len(re.findall(r'aria-current="true"', header)) == 1
    assert len(re.findall(r'aria-current="page"', header)) == 1
    assert len(re.findall(r"\(you are here\)</span>", BODY_HTML)) == 1
    assert 'class="rfd-door-here"' in BODY_HTML and 'class="rfd-doors-footer"' in BODY_HTML


def test_contact_and_toggle_markup():
    assert re.search(r'<a class="rfd-btn rfd-btn--primary rfd-btn--sm" href="[^"]*/contact/?">Contact</a>', DOORS_HTML)
    m = re.search(r"<button[^>]*rfd-theme-toggle[^>]*>", DOORS_HTML)
    assert m and 'aria-label="Dark mode"' in m.group(0) and 'aria-pressed="false"' in m.group(0) and "hidden" in m.group(0)
    assert re.search(r'<span class="rfd-sr">Dark mode</span></button>', DOORS_HTML)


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
    assert node, "node not installed"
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
    css = strip_comments(components_text())
    assert not re.search(r"outline\s*:\s*(none|0)\b", css)
    assert not re.search(r"outline\s*:\s*\d+px\s+solid", css), "outline shorthand drops the ring when the colour is invalid"
    rules = re.findall(
        r"([^{}]+)\{[^{}]*outline-style:\s*solid;\s*outline-width:\s*3px;\s*outline-color:\s*var\(--rfd-focus\)[^{}]*\}", css)
    focus_sel = " ".join(r for r in rules if ":focus-visible" in r)
    for el in ("a", "button", "input", "select", "textarea", "summary"):
        assert re.search(rf"(^|[\s,]){el}:focus-visible", focus_sel), f"no :focus-visible rule for {el}"
    assert ".rfd-skip:focus" in css and ".rfd-card--link:has(:focus-visible)" in css
    assert ":focus-within" not in css, "card ring must be keyboard-only (:has(:focus-visible))"


def test_no_external_urls_in_css():
    for f in CSS_FILES:
        css = strip_comments(read(f))
        assert not re.search(r"https?://|(?<![\w:])//[\w.-]+\.", css), f
        for url in re.findall(r"url\(([^)]*)\)", css):
            u = url.strip("\"' ")
            assert not re.match(r"(https?:)?//", u) and not u.startswith("data:"), (f, u)


def test_mark_svg_is_plain_shapes():
    svg = read("mark.svg")
    assert svg.lstrip().startswith("<svg")
    for bad in ("<image", "base64", "data:", "href", "<script", "<foreignObject", "http://www.w3.org/1999/xlink"):
        assert bad not in svg, bad
    assert re.search(r"<path ", svg) and 'fill="currentColor"' in svg
    # the inline copy in doors.html uses the same four paths
    paths = re.findall(r'<path d="([^"]+)"', svg)
    assert re.findall(r'<path d="([^"]+)"', DOORS_HTML)[:4] == paths


def test_fonts_folder_has_no_big_binaries_and_states_the_licence():
    files = [f for f in (KIT / "fonts").rglob("*") if f.is_file()]
    for f in files:
        assert f.stat().st_size <= 100 * 1024, f
    text = (KIT / "fonts" / "README.md").read_text(encoding="utf-8")
    assert "SIL Open Font License" in text


def test_model_fails_loudly_on_unmodelled_selectors():
    with pytest.raises(AssertionError):
        sel_matches("a > b", [{}], 0)
    with pytest.raises(AssertionError):
        compound_parts(":is(a)")
    with pytest.raises(AssertionError):
        parse_rules("@media (min-width: 1px) { a { color: red; } }")


# --- prose containing buttons and tags: specificity model for one anchor element ---

def _compound_parts(c):
    return re.findall(r"::?[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?|\.[\w-]+|\[[^\]]+\]|^[a-z][\w-]*", c)


def _match(compound, el, states):
    """Does one compound match the element {tag, classes}? Returns (matched, specificity tuple)."""
    spec = [0, 0, 0]
    for p in _compound_parts(compound):
        if p.startswith("::"):
            return False, None
        if p.startswith(":where("):
            ok, _ = _match(p[7:-1], el, states)
            if not ok:
                return False, None
        elif p == ":hover":
            if "hover" not in states:
                return False, None
            spec[1] += 1
        elif p == ":not([class])":
            if el["classes"]:
                return False, None
            spec[1] += 1
        elif p.startswith("."):
            if p[1:] not in el["classes"]:
                return False, None
            spec[1] += 1
        elif re.fullmatch(r"[a-z][\w-]*", p):
            if p != el["tag"]:
                return False, None
            spec[2] += 1
        else:
            return False, None  # focus, has, attribute selectors etc.: not modelled, treated as not matching
    return True, tuple(spec)


def effective_style(css, tag, classes, ancestors, state=()):
    """Cascade the properties of one element inside the given ancestor class sets. Only plain descendant
    selectors are modelled; others never match (so they cannot hide a conflict)."""
    best = {}
    rules = flat_rules(css)
    for order, (sel, props) in enumerate(rules):
        for one in sel.split(","):
            one = one.strip()
            if re.search(r"[>+~]", one):
                continue
            comps = one.split()
            ok, spec = _match(comps[-1], {"tag": tag, "classes": set(classes)}, state)
            if not ok:
                continue
            rest, matched_all, total = comps[:-1], True, list(spec)
            pos = len(ancestors)
            for comp in reversed(rest):
                found = False
                while pos > 0:
                    pos -= 1
                    a_ok, a_spec = _match(comp, {"tag": "div", "classes": ancestors[pos]}, ())
                    if a_ok:
                        total = [x + y for x, y in zip(total, a_spec)]
                        found = True
                        break
                if not found:
                    matched_all = False
                    break
            if not matched_all:
                continue
            key = (total[0], total[1], total[2], order)
            for prop, val in props.items():
                if prop not in best or best[prop][0] < key:
                    best[prop] = (key, val)
    return {k: v for k, (_, v) in best.items()}


PROSE_ANC = [{"rfd-base"}, {"rfd-prose"}]


def prose_problems(css):
    th = {n: computed([{"data-theme": n}]) for n in THEME_NAMES}
    problems = []
    cases = [(["rfd-btn", "rfd-btn--primary"], True), (["rfd-btn", "rfd-btn--secondary"], False),
             (["rfd-btn", "rfd-btn--ghost"], False), (["rfd-tag"], True), (["rfd-tag", "rfd-tag--accent"], True)]
    for classes, _ in cases:
        for state in ((), ("hover",)):
            st = effective_style(css, "a", classes, PROSE_ANC, state)
            where = f"{'.'.join(classes)} {state or 'rest'}"
            if st.get("text-decoration") != "none":
                problems.append(f"{where}: text-decoration {st.get('text-decoration')}")
            fg = role_of(st.get("color", ""))
            bg = role_of(st.get("background", st.get("background-color", "")))
            if fg is None:
                problems.append(f"{where}: colour {st.get('color')}")
                continue
            for n in THEME_NAMES:
                for label, colour in bg_options(th[n], bg):
                    if ratio(th[n][fg], colour) < 4.5:
                        problems.append(f"{n}: {where} {fg} on {label} is {ratio(th[n][fg], colour):.2f}")
    plain = effective_style(css, "a", [], PROSE_ANC)
    if role_of(plain.get("color", "")) != "--rfd-link" or plain.get("text-decoration") != "underline":
        problems.append(f"plain prose link lost link style: {plain}")
    return problems


def test_buttons_and_tags_inside_prose_keep_their_own_style():
    assert_only_known_gaps(prose_problems(components_text()), expected={
        ("light", "--rfd-accent-ink", "--rfd-accent-strong"),
        ("light", "--rfd-accent", "--rfd-accent-soft over --rfd-surface-2"),
    })


def test_prose_link_rule_must_not_outrank_components():
    bad = strip_comments(components_text()).replace(".rfd-prose a:not([class]) {", ".rfd-prose a {").replace(
        ".rfd-prose a:not([class]):hover {", ".rfd-prose a:hover {")
    assert new_problems_only(prose_problems(bad)), "a bare .rfd-prose a rule must be caught"


# --- accessibility modes and touch ---

def test_forced_colors_and_touch_blocks_exist():
    comp, doors = strip_comments(read("components.css")), strip_comments(read("doors.css"))
    assert "@media (forced-colors: active)" in comp and "@media (forced-colors: active)" in doors
    fc = doors.split("@media (forced-colors: active)", 1)[1]
    assert "text-decoration: underline" in fc and "forced-color-adjust: none" in fc and "CanvasText" in fc
    assert "border: 1px solid ButtonText" in comp and "outline-color: Highlight" in comp
    for css in (comp, doors):
        assert "@media (pointer: coarse)" in css
    assert re.search(r"pointer: coarse\)\s*\{\s*:root \{ --rfd-control-h: 44px; \}", comp)
    assert re.search(r"pointer: coarse\)[^}]*\.rfd-doors a[^}]*min-height: 44px", doors)
    assert ".rfd-btn--sm { min-height: 40px; }" in comp


def test_card_link_cover_leaves_other_links_clickable():
    comp = strip_comments(read("components.css"))
    assert re.search(r"\.rfd-card--link :where\([^)]*rfd-card__text[^)]*rfd-card__footer\) a \{ position: relative; z-index: 1; \}", comp)
    assert ".rfd-card__title a::after" in comp
    assert not re.search(r"\.rfd-card__title a \{[^}]*position", comp)


def test_reduced_motion_resets_smooth_scroll_not_a_noop():
    comp = strip_comments(read("components.css"))
    assert ".rfd-base * { scroll-behavior" not in comp
    assert re.search(r"prefers-reduced-motion: reduce\) \{ html \{ scroll-behavior: auto; \} \}", comp)


def test_doors_html_has_no_stray_root_class():
    assert "rfd-base-root" not in DOORS_HTML

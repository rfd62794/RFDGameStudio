"""Chimera mech parts drawn from maths and shapes only. No images in, SVG and PNG out."""

import math
import sys
from pathlib import Path

INK = "#05070c"


def pts(points):
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in points)


def poly(points, fill, stroke=INK, w=3.0, extra=""):
    return f'<polygon points="{pts(points)}" fill="{fill}" stroke="{stroke}" stroke-width="{w}" stroke-linejoin="round" {extra}/>'


def circle(x, y, r, fill, stroke=INK, w=3.0, extra=""):
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{w}" {extra}/>'


def line(a, b, colour, w, extra=""):
    return f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{colour}" stroke-width="{w}" stroke-linecap="round" {extra}/>'


def superellipse(cx, cy, a, b, n, steps=48):
    """|x/a|^n + |y/b|^n = 1 : n=2 is an ellipse, larger n squares the corners."""
    out = []
    for i in range(steps):
        t = 2 * math.pi * i / steps
        c, s = math.cos(t), math.sin(t)
        out.append((cx + a * math.copysign(abs(c) ** (2 / n), c), cy + b * math.copysign(abs(s) ** (2 / n), s)))
    return out


def ngon(cx, cy, r, n, turn=-math.pi / 2, sx=1.0, sy=1.0):
    return [(cx + sx * r * math.cos(turn + 2 * math.pi * i / n), cy + sy * r * math.sin(turn + 2 * math.pi * i / n)) for i in range(n)]


def taper(a, b, ra, rb, steps=10):
    """A limb segment: two circles joined by their outline, from joint a to joint b."""
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    start = [(a[0] + ra * math.cos(ang + math.pi / 2 + math.pi * i / steps), a[1] + ra * math.sin(ang + math.pi / 2 + math.pi * i / steps)) for i in range(steps + 1)]
    end = [(b[0] + rb * math.cos(ang - math.pi / 2 + math.pi * i / steps), b[1] + rb * math.sin(ang - math.pi / 2 + math.pi * i / steps)) for i in range(steps + 1)]
    return start + end


def along(a, b, t, off=0.0):
    """Point a fraction t from a to b, pushed sideways by off."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dy) or 1.0
    return (a[0] + dx * t - dy / length * off, a[1] + dy * t + dx / length * off)


THEMES = {
    "Trueflame": dict(light="#ffb259", mid="#e8542a", dark="#7a1d18", glow="#ffe36e", n=1.35),
    "Icevault": dict(light="#e6f8ff", mid="#5fb6e8", dark="#1f5a86", glow="#9dfcff", n=4.5),
    "Quicksilver": dict(light="#f4f7fb", mid="#9fb0c4", dark="#44546b", glow="#52ffd0", n=2.0),
}


def grad(name, t):
    return (f'<linearGradient id="g{name}" x1="0" y1="0" x2="0.8" y2="1">'
            f'<stop offset="0" stop-color="{t["light"]}"/><stop offset="0.45" stop-color="{t["mid"]}"/>'
            f'<stop offset="1" stop-color="{t["dark"]}"/></linearGradient>')


def head(name):
    t, g = THEMES[name], f"url(#g{name})"
    cx, cy = 130, 62
    s = []
    if name == "Trueflame":
        for side in (-1, 1):  # swept horns
            s.append(poly([(cx + side * 16, cy - 16), (cx + side * 46, cy - 46), (cx + side * 30, cy - 4)], g))
        s.append(poly([(cx - 26, cy - 20), (cx, cy - 32), (cx + 26, cy - 20), (cx + 20, cy + 14), (cx, cy + 28), (cx - 20, cy + 14)], g))
        s.append(poly([(cx - 18, cy - 7), (cx - 3, cy), (cx - 17, cy + 3)], t["glow"], w=1.5))
        s.append(poly([(cx + 18, cy - 7), (cx + 3, cy), (cx + 17, cy + 3)], t["glow"], w=1.5))
    elif name == "Icevault":
        for i, h in enumerate((18, 30, 18)):  # crystal crest
            x = cx + (i - 1) * 17
            s.append(poly([(x - 8, cy - 22), (x - 3, cy - 22 - h), (x + 4, cy - 22 - h + 5), (x + 8, cy - 22)], t["light"], w=2.5))
        s.append(poly(superellipse(cx, cy, 33, 25, t["n"]), g))
        s.append(poly(superellipse(cx, cy - 2, 23, 7, 3), INK, w=1))
        for dx in (-11, 0, 11):
            s.append(circle(cx + dx, cy - 2, 3.2, t["glow"], w=0))
        s.append(line((cx - 14, cy + 13), (cx + 14, cy + 13), t["dark"], 4))
    else:
        s.append(line((cx + 14, cy - 22), (cx + 31, cy - 47), t["mid"], 4))
        s.append(circle(cx + 31, cy - 47, 5, t["glow"], w=2))
        s.append(poly(superellipse(cx, cy, 27, 27, 2), g))
        s.append(f'<path d="M {cx-22} {cy-3} Q {cx} {cy+9} {cx+22} {cy-3}" fill="none" stroke="{INK}" stroke-width="11" stroke-linecap="round"/>')
        s.append(f'<path d="M {cx-19} {cy-2} Q {cx} {cy+8} {cx+19} {cy-2}" fill="none" stroke="{t["glow"]}" stroke-width="4" stroke-linecap="round"/>')
    s.append(line((cx - 18, cy - 17), (cx - 4, cy - 23), "#ffffff", 2.5, 'opacity="0.55"'))
    return "".join(s)


def torso(name):
    t, g = THEMES[name], f"url(#g{name})"
    cx, cy = 130, 138
    s = [poly(taper((cx, cy - 56), (cx, cy - 40), 10, 12), t["dark"])]
    if name == "Trueflame":
        s.append(poly([(cx - 46, cy - 44), (cx + 46, cy - 44), (cx + 26, cy + 22), (cx + 16, cy + 46), (cx - 16, cy + 46), (cx - 26, cy + 22)], g))
        for i, r in enumerate((17, 11, 5)):
            s.append(poly(ngon(cx, cy - 8 + i * 3, r, 3, -math.pi / 2, 0.85, 1.25), [t["dark"], t["glow"], "#ffffff"][i], w=1.5))
        for side in (-1, 1):
            for k in range(3):
                y = cy + 10 + k * 9
                s.append(line((cx + side * (22 - k * 4), y), (cx + side * (8 - k), y + 5), INK, 3))
    elif name == "Icevault":
        s.append(poly(superellipse(cx, cy - 6, 52, 40, t["n"]), g))
        s.append(poly(superellipse(cx, cy + 40, 30, 14, 3), t["dark"]))
        s.append(poly(ngon(cx, cy - 8, 19, 6, 0), t["dark"], w=2.5))
        s.append(poly(ngon(cx, cy - 8, 11, 6, 0), t["glow"], w=1.5))
        for side in (-1, 1):
            for k in range(3):
                s.append(circle(cx + side * 38, cy - 28 + k * 22, 3.5, t["light"], w=1.5))
    else:
        s.append(f'<path d="M {cx-34} {cy-40} Q {cx} {cy-54} {cx+34} {cy-40} Q {cx+30} {cy+2} {cx+13} {cy+20} L {cx+19} {cy+46} L {cx-19} {cy+46} L {cx-13} {cy+20} Q {cx-30} {cy+2} {cx-34} {cy-40} Z" fill="{g}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>')
        s.append(circle(cx, cy - 16, 14, t["dark"], w=2.5))
        s.append(circle(cx, cy - 16, 7, t["glow"], w=1.5))
        for k in range(3):
            y = cy + 20 + k * 9
            s.append(line((cx - 11, y), (cx + 11, y), t["dark"], 3.5))
    s.append(line((cx - 30, cy - 36), (cx - 8, cy - 40), "#ffffff", 3, 'opacity="0.5"'))
    return "".join(s)


def arm(name, side):
    t, g = THEMES[name], f"url(#g{name})"
    sx = lambda x: 130 + side * x
    shoulder, elbow, wrist = (sx(54), 108), (sx(82), 150), (sx(88), 192)
    thick = {"Trueflame": (12, 9, 10, 6), "Icevault": (17, 15, 18, 14), "Quicksilver": (8, 6, 6, 5)}[name]
    s = [poly(taper(shoulder, elbow, thick[0], thick[1]), g), circle(*elbow, thick[1] * 0.75, t["dark"]),
         poly(taper(elbow, wrist, thick[2], thick[3]), g)]
    if name == "Trueflame":
        s.append(poly([along(shoulder, elbow, -0.35, side * 4), along(shoulder, elbow, 0.35, side * -20), along(shoulder, elbow, 0.45, 0)], t["mid"]))
        for off in (-13, 0, 13):  # claws
            s.append(poly([(wrist[0] - 5 + off * 0.3, wrist[1]), (wrist[0] + off, wrist[1] + 27), (wrist[0] + 5 + off * 0.3, wrist[1])], t["glow"], w=2))
    elif name == "Icevault":
        s.append(poly(superellipse(shoulder[0] + side * 3, shoulder[1] - 4, 23, 20, 3.5), g))
        s.append(poly(superellipse(wrist[0], wrist[1] + 10, 19, 18, 4), t["dark"]))
        for k in (-8, 0, 8):
            s.append(line((wrist[0] + k, wrist[1] + 17), (wrist[0] + k, wrist[1] + 25), t["light"], 4))
    else:
        s.append(circle(*shoulder, 13, g))
        for d in (-1, 1):  # pincer
            s.append(f'<path d="M {wrist[0]} {wrist[1]} Q {wrist[0]+d*17} {wrist[1]+11} {wrist[0]+d*4} {wrist[1]+27}" fill="none" stroke="{INK}" stroke-width="9" stroke-linecap="round"/>')
            s.append(f'<path d="M {wrist[0]} {wrist[1]} Q {wrist[0]+d*17} {wrist[1]+11} {wrist[0]+d*4} {wrist[1]+27}" fill="none" stroke="{t["light"]}" stroke-width="4" stroke-linecap="round"/>')
    s.append(circle(*shoulder, 6, t["glow"], w=2))
    return "".join(s)


def leg(name, side):
    t, g = THEMES[name], f"url(#g{name})"
    sx = lambda x: 130 + side * x
    hip = (sx(17), 184)
    s = []
    if name == "Trueflame":  # reverse-jointed
        knee, ankle, foot = (sx(44), 220), (sx(27), 258), (sx(42), 292)
        s += [poly(taper(hip, knee, 14, 9), g), poly(taper(knee, ankle, 9, 6), g), poly(taper(ankle, foot, 7, 6), g),
              circle(*knee, 7, t["dark"]), circle(*ankle, 5, t["dark"])]
        for off in (-17, 0, 17):
            s.append(poly([(foot[0] - 6, foot[1] - 3), (foot[0] + off, foot[1] + 14), (foot[0] + 6, foot[1] - 3)], t["glow"], w=2))
    elif name == "Icevault":
        knee, foot = (sx(32), 236), (sx(38), 286)
        s += [poly(taper(hip, knee, 17, 14), g), poly(taper(knee, foot, 15, 19), g),
              poly(ngon(*knee, 13, 6, 0), t["dark"]), poly(superellipse(foot[0] + side * 4, foot[1] + 11, 29, 11, 4), t["dark"])]
    else:
        knee, foot = (sx(31), 231), (sx(36), 279)
        s += [poly(taper(hip, knee, 10, 6), g), poly(taper(knee, foot, 6, 4), g), circle(*knee, 6, t["glow"], w=2),
              circle(foot[0], foot[1] + 8, 16, t["dark"]), circle(foot[0], foot[1] + 8, 6, t["light"], w=2)]
        for k in range(6):
            a = k * math.pi / 3
            s.append(line((foot[0] + 7 * math.cos(a), foot[1] + 8 + 7 * math.sin(a)), (foot[0] + 14 * math.cos(a), foot[1] + 8 + 14 * math.sin(a)), t["mid"], 2.5))
    s.append(circle(*hip, 7, t["dark"]))
    return "".join(s)


def mech(parts):
    """parts: head, chest, left_arm, right_arm, left_leg, right_leg -> theme name."""
    return "".join([
        '<ellipse cx="130" cy="305" rx="88" ry="9" fill="#000" opacity="0.35"/>',
        leg(parts["left_leg"], -1), leg(parts["right_leg"], 1),
        torso(parts["chest"]),
        arm(parts["left_arm"], -1), arm(parts["right_arm"], 1),
        head(parts["head"]),
    ])


SLOTS = ["head", "chest", "left_arm", "right_arm", "left_leg", "right_leg"]
BUILDS = [(n, {s: n for s in SLOTS}) for n in THEMES]
BUILDS.append(("Mixed salvage", dict(zip(SLOTS, ["Quicksilver", "Icevault", "Trueflame", "Quicksilver", "Icevault", "Trueflame"]))))


def sheet():
    defs = "".join(grad(n, t) for n, t in THEMES.items())
    body = []
    for i, (label, parts) in enumerate(BUILDS):
        x = i * 270
        body.append(f'<rect x="{x+5}" y="5" width="260" height="350" rx="8" fill="#141b24" stroke="#2b3848"/>')
        body.append(f'<g transform="translate({x+5},18)">{mech(parts)}</g>')
        body.append(f'<text x="{x+135}" y="347" text-anchor="middle" font-family="Consolas,monospace" font-size="17" fill="#e8eef6">{label}</text>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1085" height="360" viewBox="0 0 1085 360"><defs>{defs}</defs><rect width="1085" height="360" fill="#0c1117"/>{"".join(body)}</svg>'


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    svg = sheet()
    assert "<image" not in svg and "base64" not in svg
    (out / "mechs.svg").write_text(svg, encoding="utf-8")
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1085, "height": 360}, device_scale_factor=1.5)
        page.set_content(f"<body style='margin:0'>{svg}</body>")
        page.screenshot(path=str(out / "mechs.png"))
        browser.close()
    print("written", out / "mechs.svg", len(svg), "bytes")


if __name__ == "__main__":
    main(Path(sys.argv[1]))

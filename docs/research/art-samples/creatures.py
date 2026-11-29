"""Creatures and props from maths and shapes only, reusing the primitives in mech.py."""

import math
import sys
from pathlib import Path

from mech import INK, circle, line, ngon, poly, superellipse, taper


def g(name, light, mid, dark):
    return (f'<linearGradient id="{name}" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="{light}"/>'
            f'<stop offset="0.5" stop-color="{mid}"/><stop offset="1" stop-color="{dark}"/></linearGradient>')


DEFS = "".join([
    g("fox", "#ffc27a", "#e8702a", "#8a3412"), g("cream", "#ffffff", "#f4e6d0", "#c9b28f"),
    g("fish", "#b9fff0", "#2bc4c9", "#14586f"), g("owl", "#d9b48a", "#98643c", "#4a2c1c"),
    g("slime", "#d6ff9a", "#6fd13a", "#256b1e"), g("bug", "#c7a6ff", "#7a45d6", "#2f1766"),
    g("leaf", "#b8f08a", "#3fa34d", "#14532d"), g("wood", "#d29a62", "#94602f", "#4d2d14"),
    g("gold", "#fff2a8", "#f2b91f", "#8a5a05"), g("gem", "#ffd0f0", "#e0479e", "#6b1250"),
    g("stone", "#d5dbe3", "#8b95a3", "#3d4552"),
])


def path(d, fill, w=3.0, extra="", stroke=INK):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round" {extra}/>'


def spline(points):
    """Closed Catmull-Rom curve through the points, written as cubic beziers."""
    n = len(points)
    d = f"M {points[0][0]:.1f} {points[0][1]:.1f} "
    for i in range(n):
        p0, p1, p2, p3 = (points[(i + k - 1) % n] for k in range(4))
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f"C {c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f} "
    return d + "Z"


def eye(x, y, r, iris="#1b1f2a"):
    return circle(x, y, r, "#ffffff", w=2) + circle(x + r * 0.15, y + r * 0.1, r * 0.62, iris, w=0) + circle(x - r * 0.15, y - r * 0.25, r * 0.22, "#ffffff", w=0)


def shadow(rx=62, y=196):
    return f'<ellipse cx="110" cy="{y}" rx="{rx}" ry="7" fill="#000" opacity="0.35"/>'


def fox():
    s = [shadow()]
    s.append(path(spline([(138, 150), (178, 132), (196, 96), (200, 140), (180, 178), (140, 180)]), "url(#fox)"))
    s.append(path(spline([(186, 108), (196, 96), (200, 124), (189, 128)]), "url(#cream)", 2.5))
    s.append(path(spline([(72, 118), (118, 112), (152, 146), (146, 188), (110, 194), (72, 186), (62, 150)]), "url(#fox)"))
    s.append(path(spline([(84, 130), (108, 132), (112, 166), (98, 186), (82, 164)]), "url(#cream)", 2.5))
    for x in (80, 112):
        s.append(poly(taper((x, 166), (x - 2, 190), 9, 8), "#4a2314"))
    for side in (-1, 1):
        s.append(poly([(88 + side * 22, 66), (88 + side * 42, 22), (88 + side * 6, 52)], "url(#fox)"))
        s.append(poly([(88 + side * 22, 58), (88 + side * 34, 36), (88 + side * 13, 52)], "#4a2314", w=0))
    s.append(poly([(44, 82), (60, 54), (88, 46), (116, 54), (132, 82), (104, 102), (88, 120), (72, 102)], "url(#fox)"))
    s.append(poly([(44, 82), (74, 90), (88, 120), (72, 102)], "url(#cream)", w=2))
    s.append(poly([(132, 82), (102, 90), (88, 120), (104, 102)], "url(#cream)", w=2))
    s += [eye(70, 76, 8, "#7a3b00"), eye(106, 76, 8, "#7a3b00"), poly([(80, 108), (96, 108), (88, 119)], INK)]
    return "".join(s)


def fish():
    s = [shadow(52)]
    s.append(path("M 150 108 L 196 70 Q 182 108 196 146 Z", "url(#fish)"))
    s.append(path("M 82 74 Q 112 30 138 72 Z", "url(#fish)"))
    body = superellipse(100, 108, 66, 44, 2.2)
    s.append(poly(body, "url(#fish)"))
    for row in range(3):
        for col in range(4):
            x, y = 100 + col * 15 + (row % 2) * 7, 90 + row * 17
            if ((x - 100) / 58) ** 2 + ((y - 108) / 36) ** 2 < 1:
                s.append(path(f"M {x} {y-7} Q {x+10} {y} {x} {y+7}", "none", 2, 'opacity="0.55"'))
    s.append(path("M 96 120 Q 104 150 126 138 Q 110 130 108 116 Z", "#7ef2e0", 2.5))
    s += [eye(60, 96, 12), path("M 36 118 Q 46 126 56 120", "none", 3)]
    for x, y, r in ((22, 74, 6), (30, 50, 4), (16, 34, 3)):
        s.append(circle(x, y, r, "none", "#9dfcff", 2))
    return "".join(s)


def owl():
    s = [shadow()]
    s.append(poly(superellipse(110, 124, 58, 66, 2.4), "url(#owl)"))
    for side in (-1, 1):
        s.append(poly([(110 + side * 52, 78), (110 + side * 50, 34), (110 + side * 18, 62)], "url(#owl)"))
        s.append(path(spline([(110 + side * 52, 100), (110 + side * 72, 140), (110 + side * 56, 178), (110 + side * 38, 140)]), "url(#owl)"))
    s.append(poly(superellipse(110, 150, 32, 36, 2), "url(#cream)", w=2.5))
    for row in range(3):
        for col in range(-1 - (row == 1), 2):
            x = 110 + col * 18 + (9 if row == 1 else 0)
            s.append(path(f"M {x-6} {136+row*14} L {x} {142+row*14} L {x+6} {136+row*14}", "none", 2.5, 'opacity="0.6"'))
    for side in (-1, 1):
        s.append(circle(110 + side * 24, 90, 24, "url(#cream)"))
        s.append(eye(110 + side * 24, 90, 15, "#c77700"))
        s.append(circle(110 + side * 24, 91, 6, INK, w=0))
        for k in (-8, 0, 8):
            s.append(line((110 + side * 20 + k, 186), (110 + side * 20 + k * 1.4, 197), "#f2b91f", 4.5))
    s.append(poly([(101, 102), (119, 102), (110, 120)], "url(#gold)", w=2.5))
    return "".join(s)


def slime():
    s = [shadow(76)]
    pts = []
    for i in range(14):
        t = 2 * math.pi * i / 14
        r = 66 + 5 * math.sin(3 * t)
        y = 140 + 0.78 * r * math.sin(t)
        pts.append((110 + r * math.cos(t) * 1.05, min(y, 188 + 5 * math.sin(5 * t))))
    s.append(path(spline(pts), "url(#slime)"))
    s.append(path("M 72 112 Q 86 88 112 90", "none", 8, 'opacity="0.6"', "#ffffff"))
    s += [eye(86, 132, 13), eye(134, 132, 13), path("M 92 160 Q 110 178 128 160 Z", "#143d10", 3)]
    s.append(circle(168, 76, 10, "url(#slime)"))
    s.append(circle(186, 52, 5, "url(#slime)", w=2))
    return "".join(s)


def beetle():
    s = [shadow(70)]
    for side in (-1, 1):
        for k, (y, out) in enumerate(((96, 70), (128, 80), (160, 68))):
            knee = (110 + side * out, y - 6 + k * 8)
            s.append(line((110 + side * 36, y), knee, INK, 9))
            s.append(line(knee, (110 + side * (out + 8), y + 28), INK, 7))
        s.append(path(f"M {110+side*12} 52 Q {110+side*22} 18 {110+side*48} 22", "none", 5))
        s.append(circle(110 + side * 48, 22, 5, "#ffd23f", w=2))
    s.append(poly(superellipse(110, 66, 30, 24, 2.3), "url(#stone)"))
    s.append(poly(superellipse(110, 132, 52, 60, 2.3), "url(#bug)"))
    s.append(line((110, 76), (110, 190), INK, 3))
    for x, y, r in ((88, 108, 9), (134, 108, 9), (82, 146, 7), (140, 146, 7), (96, 170, 5), (124, 170, 5)):
        s.append(poly(ngon(x, y, r, 6), "#ffd23f", w=2))
    s += [eye(96, 62, 8), eye(124, 62, 8)]
    return "".join(s)


def tree():
    s = [shadow(54)]
    s.append(poly([(96, 194), (102, 126), (86, 104), (104, 112), (110, 96), (116, 114), (136, 100), (119, 128), (126, 194)], "url(#wood)"))
    for x, y, r in ((72, 100, 34), (148, 98, 32), (110, 62, 42), (84, 66, 26), (140, 62, 26), (110, 100, 30)):
        s.append(path(spline([(x + (r + 4 * (i % 2)) * math.cos(i * math.pi / 5), y + (r * 0.85 + 4 * (i % 2)) * math.sin(i * math.pi / 5)) for i in range(10)]), "url(#leaf)", 2.5))
    for x, y in ((82, 92), (132, 74), (116, 108), (96, 54), (152, 108)):
        s.append(circle(x, y, 5.5, "#ff5a47", w=2))
    return "".join(s)


def chest():
    s = [shadow(78)]
    s.append(path("M 46 112 Q 46 60 110 60 Q 174 60 174 112 Z", "url(#wood)"))
    s.append(poly([(46, 112), (174, 112), (168, 190), (52, 190)], "url(#wood)"))
    for x in (64, 156):
        s.append(poly([(x - 7, 66), (x + 7, 66), (x + 7, 190), (x - 7, 190)], "url(#gold)", w=2.5))
    s.append(poly([(46, 108), (174, 108), (174, 122), (46, 122)], "url(#gold)", w=2.5))
    s.append(poly(superellipse(110, 130, 17, 20, 3), "url(#gold)"))
    s += [circle(110, 126, 5, INK, w=0), poly([(107, 128), (113, 128), (115, 142), (105, 142)], INK, w=0)]
    return "".join(s)


def crystal():
    s = [shadow(70)]
    for cx, base, h, w, lean in ((70, 190, 78, 18, -14), (152, 190, 92, 20, 16), (110, 192, 150, 28, 0)):
        tip = (cx + lean, base - h)
        left = [(cx - w, base), (cx - w + lean * 0.7, base - h * 0.72), tip]
        right = [tip, (cx + w + lean * 0.7, base - h * 0.72), (cx + w, base)]
        s.append(poly(left + [(cx, base - h * 0.62), (cx, base)], "url(#gem)"))
        s.append(poly([(cx, base), (cx, base - h * 0.62)] + right, "#8e1f68"))
        s.append(line((cx - w * 0.55 + lean * 0.4, base - h * 0.62), (cx - w * 0.55, base - 14), "#ffffff", 3, 'opacity="0.6"'))
    s.append(poly(superellipse(110, 192, 66, 9, 3), "url(#stone)"))
    return "".join(s)


ITEMS = [("Fox", fox), ("Fish", fish), ("Owl", owl), ("Slime", slime),
         ("Beetle", beetle), ("Tree", tree), ("Chest", chest), ("Crystals", crystal)]


def sheet():
    body = []
    for i, (label, fn) in enumerate(ITEMS):
        x, y = (i % 4) * 232, (i // 4) * 244
        body.append(f'<rect x="{x+6}" y="{y+6}" width="220" height="232" rx="8" fill="#141b24" stroke="#2b3848"/>')
        body.append(f'<g transform="translate({x+6},{y+10})">{fn()}</g>')
        body.append(f'<text x="{x+116}" y="{y+229}" text-anchor="middle" font-family="Consolas,monospace" font-size="16" fill="#e8eef6">{label}</text>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="934" height="494" viewBox="0 0 934 494"><defs>{DEFS}</defs><rect width="934" height="494" fill="#0c1117"/>{"".join(body)}</svg>'


def main(out: Path) -> None:
    svg = sheet()
    assert "<image" not in svg and "base64" not in svg
    (out / "creatures.svg").write_text(svg, encoding="utf-8")
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 934, "height": 494}, device_scale_factor=1.5)
        page.set_content(f"<body style='margin:0'>{svg}</body>")
        page.screenshot(path=str(out / "creatures.png"))
        browser.close()
    print("written", len(svg), "bytes")


if __name__ == "__main__":
    main(Path(sys.argv[1]))

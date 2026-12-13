"""The title screen's backdrop: 320x240 pixel art shown at 2x (640x480).

Shapes drawn by this script and the game's own part pictures only. The bots, menu and
PRESS START are drawn by the host, so their places are left calm.

    python title_art.py <sprites folder> <output png>
"""
import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sprites, out = Path(sys.argv[1]), Path(sys.argv[2])
W, H = 320, 240

GLYPHS = {
    "A": "01110 10001 10001 11111 10001 10001 10001", "C": "01111 10000 10000 10000 10000 10000 01111",
    "D": "11110 10001 10001 10001 10001 10001 11110", "E": "11111 10000 10000 11110 10000 10000 11111",
    "G": "01111 10000 10000 10111 10001 10001 01111", "H": "10001 10001 10001 11111 10001 10001 10001",
    "I": "11111 00100 00100 00100 00100 00100 11111", "L": "10000 10000 10000 10000 10000 10000 11111",
    "M": "10001 11011 10101 10101 10001 10001 10001", "N": "10001 11001 10101 10101 10011 10001 10001",
    "O": "01110 10001 10001 10001 10001 10001 01110", "P": "11110 10001 10001 11110 10000 10000 10000",
    "R": "11110 10001 10001 11110 10100 10010 10001", "S": "01111 10000 10000 01110 00001 00001 11110",
    "T": "11111 00100 00100 00100 00100 00100 00100", "U": "10001 10001 10001 10001 10001 10001 01110",
    "W": "10001 10001 10001 10101 10101 11011 10001", "Y": "10001 10001 01010 00100 00100 00100 00100",
    "K": "10001 10010 10100 11000 10100 10010 10001", " ": "00000 00000 00000 00000 00000 00000 00000",
}


def text(draw, x, y, word, colour, scale=1, outline=None, shade=None):
    cells = []
    for i, ch in enumerate(word):
        for row, bits in enumerate(GLYPHS[ch].split()):
            for col, bit in enumerate(bits):
                if bit == "1":
                    cells.append((x + (i * 6 + col) * scale, y + row * scale, row))
    if outline:
        for cx, cy, _ in cells:
            draw.rectangle([cx - 2, cy - 2, cx + scale + 1, cy + scale + 2], fill=outline)
    for cx, cy, row in cells:
        draw.rectangle([cx, cy, cx + scale - 1, cy + scale - 1], fill=shade if shade and row >= 4 else colour)


def width(word, scale):
    return (len(word) * 6 - 1) * scale



rng = random.Random(7)
img = Image.new("RGB", (W, H))
d = ImageDraw.Draw(img)

BAYER = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))


def rgb(code):
    return tuple(int(code[i:i + 2], 16) for i in (1, 3, 5))


# Sky: bands joined by ordered dithering, the way a pocket console would.
SKY = [(0, "#0f0f2e"), (30, "#1c1846"), (58, "#33205c"), (86, "#5c2a66"), (112, "#8c3763"),
       (136, "#bf4b55"), (156, "#e56f45"), (176, "#f9a24d"), (200, "#ffd079")]
px = img.load()
for y in range(H):
    for (y0, c0), (y1, c1) in zip(SKY, SKY[1:]):
        if y0 <= y < y1:
            share = (y - y0) / (y1 - y0)
            for x in range(W):
                px[x, y] = rgb(c1 if share * 16 > BAYER[y % 4][x % 4] + 0.5 else c0)
            break
    else:
        for x in range(W):
            px[x, y] = rgb(SKY[-1][1])

for _ in range(70):
    x, y = rng.randrange(W), rng.randrange(0, 70)
    d.point((x, y), fill=rng.choice(["#cfd8ff", "#8f9ad0", "#fff3c4"]))
for x, y in ((18, 12), (300, 22), (286, 66), (8, 78)):
    d.line([x - 2, y, x + 2, y], fill="#fff3c4")
    d.line([x, y - 2, x, y + 2], fill="#fff3c4")

# The setting sun, cut by thin bands.
for r, c in ((46, "#e9774a"), (40, "#ffb35c"), (33, "#ffdb85"), (22, "#fff0b8")):
    d.ellipse([150 - r, 164 - r, 150 + r, 164 + r], fill=c)
for y, h in ((142, 1), (150, 2), (158, 2), (167, 3)):
    d.rectangle([100, y, 200, y + h - 1], fill="#e56f45")


def ridge(base, colour, light, low, high, step, seed):
    r = random.Random(seed)
    pts = [(0, H)]
    tops = []
    x = 0
    while x <= W + step:
        y = base - r.randrange(low, high)
        tops.append((x, y))
        pts += [(x, y), (x + step // 2, y + r.randrange(-3, 4))]
        x += step
    pts += [(W + step, H)]
    d.polygon(pts, fill=colour)
    for (x, y) in tops:
        d.line([x, y, x + step // 2, y], fill=light)


def gear(cx, cy, r, colour, hole):
    for dx, dy in ((0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1)):
        reach = r + 1 if dx and dy else r + 3
        tx = cx + dx * (reach * 7 // 10 if dx and dy else reach)
        ty = cy + dy * (reach * 7 // 10 if dx and dy else reach)
        d.rectangle([tx - 2, ty - 2, tx + 2, ty + 2], fill=colour)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=colour)
    d.ellipse([cx - r // 3, cy - r // 3, cx + r // 3, cy + r // 3], fill=hole)


def crane(x, top, colour, reach):
    d.rectangle([x, top, x + 3, 186], fill=colour)
    for y in range(top + 6, 182, 8):
        d.line([x, y, x + 3, y + 6], fill="#52244a")
    d.rectangle([min(x, x + reach), top, max(x + 3, x + reach), top + 3], fill=colour)
    d.line([x + 1, top - 10, x + reach, top], fill=colour)
    d.line([x + 1, top - 10, x + 1, top], fill=colour)
    d.line([x + reach, top + 3, x + reach, top + 24], fill=colour)
    d.rectangle([x + reach - 4, top + 24, x + reach + 4, top + 30], fill=colour)


ridge(178, "#7a3560", "#a94a62", 2, 20, 26, 3)
crane(22, 96, "#4a1f44", 36)
crane(292, 90, "#4a1f44", -34)
ridge(188, "#4d2350", "#7a3560", 0, 20, 18, 11)
gear(62, 188, 13, "#3a1a40", "#4d2350")
gear(86, 196, 7, "#3a1a40", "#4d2350")
gear(286, 190, 15, "#3a1a40", "#4d2350")
d.line([108, 196, 128, 174], fill="#3a1a40", width=5)
d.line([128, 174, 140, 178], fill="#3a1a40", width=5)
ridge(204, "#2e1534", "#52285a", 0, 12, 14, 5)
# A half-buried robot head: someone lost this one.
d.rounded_rectangle([34, 193, 62, 214], radius=8, fill="#1f1030", outline="#5a3a6a")
d.rectangle([40, 200, 56, 204], fill="#120a1c")
d.rectangle([43, 201, 46, 203], fill="#7ff2e0")
d.line([48, 193, 52, 184], fill="#5a3a6a")
d.ellipse([50, 181, 55, 186], fill="#ff8a5a")
d.rectangle([0, 208, W, H], fill="#1a0e22")
for y in range(210, H, 6):
    for x in range((y * 7) % 23, W, 29):
        d.line([x, y, x + 9, y], fill="#2c1836")
for _ in range(70):
    x, y = rng.randrange(W), rng.randrange(210, H)
    d.rectangle([x, y, x + rng.randrange(1, 3), y + 1], fill=rng.choice(["#5a3a52", "#7a5a4a", "#3a4a6a"]))
for x, y in ((92, 222), (248, 232), (292, 218)):
    gear(x, y, 4, "#4a3552", "#1a0e22")

for word, y, scale, colour, shade in (("CHIMERA MECH", 16, 4, "#fff0b8", "#ff9d45"),
                                      ("SCRAP CRAWL", 53, 3, "#b8f7ff", "#37a9e0")):
    x = (W - width(word, scale)) // 2
    text(d, x + 2, y + 3, word, "#07040f", scale, outline="#07040f")
    text(d, x, y, word, colour, scale, outline="#12081c", shade=shade)
    for cx in range(x, x + width(word, scale)):
        for cy in range(y, y + scale):
            if px[cx, cy] == rgb(colour):
                px[cx, cy] = rgb("#ffffff")
d.line([62, 82, 258, 82], fill="#ffdb85")
d.line([84, 85, 236, 85], fill="#e56f45")
img.resize((640, 480), Image.Resampling.NEAREST).convert("RGBA").save(out, optimize=True)
print(out)

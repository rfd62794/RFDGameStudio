"""Draft world map: 320x240 pixel art shown at 2x (640x480). Shapes drawn by this script only.

    python world_map_art.py <output png>
"""
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

W, H = 320, 240
out = Path(sys.argv[1])

FONT = {
    "A": "01110 10001 10001 11111 10001 10001 10001", "B": "11110 10001 10001 11110 10001 10001 11110",
    "C": "01111 10000 10000 10000 10000 10000 01111", "D": "11110 10001 10001 10001 10001 10001 11110",
    "E": "11111 10000 10000 11110 10000 10000 11111", "F": "11111 10000 10000 11110 10000 10000 10000",
    "G": "01111 10000 10000 10111 10001 10001 01111", "H": "10001 10001 10001 11111 10001 10001 10001",
    "I": "11111 00100 00100 00100 00100 00100 11111", "J": "00111 00010 00010 00010 00010 10010 01100",
    "K": "10001 10010 10100 11000 10100 10010 10001", "L": "10000 10000 10000 10000 10000 10000 11111",
    "M": "10001 11011 10101 10101 10001 10001 10001", "N": "10001 11001 10101 10101 10011 10001 10001",
    "O": "01110 10001 10001 10001 10001 10001 01110", "P": "11110 10001 10001 11110 10000 10000 10000",
    "R": "11110 10001 10001 11110 10100 10010 10001", "S": "01111 10000 10000 01110 00001 00001 11110",
    "T": "11111 00100 00100 00100 00100 00100 00100", "U": "10001 10001 10001 10001 10001 10001 01110",
    "V": "10001 10001 10001 10001 10001 01010 00100", "W": "10001 10001 10001 10101 10101 11011 10001",
    "Y": "10001 10001 01010 00100 00100 00100 00100", "Z": "11111 00001 00010 00100 01000 10000 11111",
    "?": "01110 10001 00001 00110 00100 00000 00100", " ": "000 000 000 000 000 000 000",
}
INK = "#120a18"

img = Image.new("RGB", (W, H), "#b98a58")
d = ImageDraw.Draw(img)
rng = random.Random(11)


def width(word):
    return sum(len(FONT[c].split()[0]) + 1 for c in word) - 1


def text(cx, y, word, colour="#fff4d2"):
    x = max(2, min(W - width(word) - 2, cx - width(word) // 2))
    cells = []
    for ch in word:
        rows = FONT[ch].split()
        for row, bits in enumerate(rows):
            cells += [(x + col, y + row) for col, bit in enumerate(bits) if bit == "1"]
        x += len(rows[0]) + 1
    for px, py in cells:
        d.rectangle([px - 1, py - 1, px + 1, py + 1], fill=INK)
    for px, py in cells:
        d.point((px, py), fill=colour)


def speckle(box, colours, count):
    for _ in range(count):
        x, y = rng.randrange(box[0], box[2]), rng.randrange(box[1], box[3])
        d.rectangle([x, y, x + rng.randrange(1, 4), y + 1], fill=rng.choice(colours))


# Land: sand in the middle, frost to the north, rust to the west, forge to the east.
speckle((0, 0, W, H), ["#a97a4c", "#c99a66", "#9a6c44"], 900)
d.polygon([(40, 0), (262, 0), (236, 40), (214, 92), (176, 108), (120, 96), (82, 72), (62, 30)], fill="#8fbfd8")
speckle((84, 4, 214, 88), ["#cfeaf6", "#a9d4e8", "#6ea4c4"], 260)
d.polygon([(0, 62), (62, 76), (96, 112), (104, 160), (92, 204), (40, 222), (0, 214)], fill="#a2522f")
speckle((2, 82, 90, 204), ["#c06a38", "#7c3a24", "#d08a4a"], 220)
d.polygon([(320, 22), (262, 30), (226, 84), (212, 142), (234, 180), (282, 188), (320, 172)], fill="#4a2230")
speckle((236, 40, 316, 174), ["#6a2e34", "#e2602c", "#35161f"], 200)
# Rivers: cold water in the north, a molten channel in the east.
d.line([(78, 0), (96, 40), (140, 52), (150, 76), (200, 70), (214, 92)], fill="#3d78a8", width=3)
d.line([(320, 74), (290, 96), (262, 118), (250, 140), (214, 150)], fill="#ff8a30", width=4)
d.line([(320, 74), (290, 96), (262, 118), (250, 140), (214, 150)], fill="#ffd060", width=1)
# The dark band on the horizon.
d.rectangle([0, 0, 38, 14], fill="#0b0716")
speckle((0, 0, 38, 14), ["#cfd8ff", "#241a44"], 24)

PLACES = {
    "wreck": (252, 214), "yard": (160, 206), "crane": (62, 178), "market": (156, 136),
    "throne": (40, 120), "dock": (178, 96), "vault": (112, 66), "hall": (168, 30),
    "foundry": (232, 160), "bridge": (272, 112), "forge": (270, 58), "radio": (32, 46), "deep": (300, 204),
}
ROUTES = (
    ("#ffcf4a", ["yard", "crane", "market", "throne"], 0),
    ("#e8fbff", ["yard", "market", "dock", "vault", "hall"], -3),
    ("#ff6a4a", ["yard", "market", "foundry", "bridge", "forge"], 3),
)
for colour, stops, shift in ROUTES:
    for a, b in zip(stops, stops[1:]):
        (x0, y0), (x1, y1) = PLACES[a], PLACES[b]
        steps = max(abs(x1 - x0), abs(y1 - y0)) // 6
        for i in range(steps + 1):
            x = x0 + (x1 - x0) * i // max(1, steps) + shift
            y = y0 + (y1 - y0) * i // max(1, steps)
            d.rectangle([x - 2, y - 2, x + 1, y + 1], fill=INK)
            d.rectangle([x - 1, y - 1, x, y], fill=colour)


def node(x, y, fill, boss=False):
    d.ellipse([x - 10, y - 7, x + 10, y + 7], fill=INK)
    d.ellipse([x - 8, y - 6, x + 8, y + 5], fill=fill)
    if boss:
        d.polygon([(x - 7, y - 8), (x - 7, y - 15), (x - 3, y - 11), (x, y - 16), (x + 3, y - 11),
                   (x + 7, y - 15), (x + 7, y - 8)], fill="#ffd23f", outline=INK)


def icon(name, x, y):
    if name == "crane":
        d.line([x - 3, y + 3, x - 3, y - 12], fill=INK, width=2)
        d.line([x - 3, y - 12, x + 8, y - 12], fill=INK, width=2)
        d.line([x + 7, y - 12, x + 7, y - 5], fill=INK)
    elif name == "market":
        d.polygon([(x - 9, y - 5), (x, y - 13), (x + 9, y - 5)], fill="#d8484a", outline=INK)
        d.rectangle([x - 6, y - 5, x + 6, y + 1], fill="#ffe2a0", outline=INK)
    elif name == "dock":
        d.rectangle([x - 6, y - 8, x + 6, y + 1], fill="#dff6ff", outline=INK)
        d.line([x - 6, y - 4, x + 6, y - 4], fill="#4a86b0")
    elif name == "vault":
        for dx, h in ((-6, 8), (0, 13), (6, 9)):
            d.polygon([(x + dx - 3, y), (x + dx, y - h), (x + dx + 3, y)], fill="#e9fbff", outline=INK)
    elif name == "foundry":
        d.rectangle([x - 8, y - 5, x + 6, y + 1], fill="#8a8a98", outline=INK)
        d.rectangle([x - 5, y - 12, x - 2, y - 5], fill="#8a8a98", outline=INK)
        d.rectangle([x + 1, y - 1, x + 4, y + 1], fill="#ff9a3a")
    elif name == "bridge":
        d.arc([x - 10, y - 8, x + 10, y + 8], 180, 360, fill=INK, width=3)
        d.line([x - 11, y - 1, x + 11, y - 1], fill=INK, width=2)
    elif name == "yard":
        d.polygon([(x - 11, y), (x - 4, y - 11), (x + 3, y)], fill="#5aa05a", outline=INK)
        d.rectangle([x + 4, y - 5, x + 11, y], fill="#c08a50", outline=INK)


for name, fill in (("yard", "#fff0b8"), ("market", "#ffe2a0"), ("crane", "#e89a52"), ("dock", "#bfe6f6"),
                   ("vault", "#bfe6f6"), ("foundry", "#c86a50"), ("bridge", "#c86a50")):
    node(*PLACES[name], fill)
    icon(name, *PLACES[name])
for name, fill in (("throne", "#e89a52"), ("hall", "#bfe6f6"), ("forge", "#c86a50")):
    node(*PLACES[name], fill, boss=True)
x, y = PLACES["wreck"]
d.polygon([(x - 16, y + 4), (x - 8, y - 8), (x + 12, y - 4), (x + 16, y + 5)], fill="#5a5266", outline=INK)
d.rectangle([x - 4, y - 3, x + 1, y], fill="#7ff2e0")
x, y = PLACES["radio"]
d.line([x - 6, y + 6, x, y - 12], fill=INK, width=2)
d.line([x + 6, y + 6, x, y - 12], fill=INK, width=2)
d.ellipse([x - 2, y - 15, x + 2, y - 11], fill="#ff6a4a")

for name, label, dy in (
    ("yard", "THE YARD", 10), ("crane", "CRANE DOCK", 10), ("market", "SCRAP MARKET", 10),
    ("throne", "JUNK THRONE", 10), ("dock", "FREEZER DOCK", 10), ("vault", "ICICLE VAULT", 10),
    ("hall", "FROST HALL", 10), ("foundry", "FOUNDRY FLOOR", 10), ("bridge", "MOLTEN BRIDGE", 10),
    ("forge", "THE BIG FORGE", 10), ("wreck", "THE WRECK", 10), ("radio", "?????", 10),
):
    text(PLACES[name][0], PLACES[name][1] + dy, label)
text(PLACES["deep"][0], PLACES["deep"][1], "?")
for y, (label, colour) in enumerate((("RUST ROAD", "#ffcf4a"), ("FROST ROAD", "#e8fbff"), ("FORGE ROAD", "#ff6a4a"))):
    text(38, 210 + y * 9, label, colour)
d.rectangle([0, 0, W - 1, H - 1], outline=INK)
img.resize((640, 480), Image.Resampling.NEAREST).save(out, optimize=True)
print(out)

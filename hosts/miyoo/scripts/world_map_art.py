"""Draft world map, web-shaped: 320x240 pixel art shown at 2x (640x480). Shapes drawn by this script only.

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



# Land: one sandy world with a country for each road, and the sky above it.
speckle((0, 0, W, H), ["#a97a4c", "#c99a66", "#9a6c44"], 900)
LANDS = (
    ([(0, 64), (52, 74), (66, 130), (72, 190), (30, 214), (0, 206)], "#a2522f", ["#c06a38", "#7c3a24"]),
    ([(62, 56), (122, 48), (132, 100), (118, 166), (74, 170), (58, 104)], "#8fbfd8", ["#cfeaf6", "#6ea4c4"]),
    ([(190, 52), (248, 60), (262, 120), (246, 176), (196, 170), (186, 110)], "#4a2230", ["#6a2e34", "#e2602c"]),
    ([(268, 66), (320, 60), (320, 206), (272, 196), (260, 130)], "#2f6a78", ["#4a8c96", "#1f4a58"]),
    ([(128, 66), (184, 66), (188, 150), (150, 160), (126, 140)], "#5c6a3a", ["#7a8a4a", "#3c4a28"]),
)
for shape, colour, flecks in LANDS:
    d.polygon(shape, fill=colour)
    xs, ys = [p[0] for p in shape], [p[1] for p in shape]
    speckle((min(xs) + 8, min(ys) + 8, max(xs) - 8, max(ys) - 8), flecks, 90)
d.rectangle([0, 0, W, 30], fill="#0f0b24")
d.rectangle([0, 31, W, 33], fill="#33205c")
speckle((0, 0, W, 29), ["#cfd8ff", "#6a6aa8", "#171236"], 130)

PLACES = {
    "yard": (160, 214), "market": (160, 180), "crane": (38, 184), "throne": (32, 130),
    "dock": (94, 150), "vault": (88, 106), "hall": (98, 76),
    "foundry": (222, 150), "bridge": (232, 112), "forge": (218, 76),
    "tide1": (292, 168), "tide2": (294, 116), "mire1": (154, 134), "mire2": (160, 92),
    "mast": (62, 46), "gate": (162, 46), "horizon": (270, 46), "space": (292, 13),
    "radio": (20, 62), "garden": (128, 62), "under": (216, 198), "wreck": (264, 214), "deep": (100, 198),
}


def path(stops, colour, gap=6):
    for a, b in zip(stops, stops[1:]):
        (x0, y0), (x1, y1) = PLACES[a], PLACES[b]
        steps = max(1, max(abs(x1 - x0), abs(y1 - y0)) // gap)
        for i in range(steps + 1):
            x, y = x0 + (x1 - x0) * i // steps, y0 + (y1 - y0) * i // steps
            d.rectangle([x - 2, y - 2, x + 1, y + 1], fill=INK)
            d.rectangle([x - 1, y - 1, x, y], fill=colour)


# Open roads in colour, later roads in grey, hidden ways faint and wide apart.
for stops in (["yard", "market", "tide1", "tide2", "horizon"], ["market", "mire1", "mire2", "gate"]):
    path(stops, "#8a8a98")
path(["yard", "crane", "throne", "mast"], "#ffcf4a")
path(["yard", "market", "dock", "vault", "hall", "mast"], "#e8fbff")
path(["market", "foundry", "bridge", "forge", "gate"], "#ff6a4a")
path(["hall", "gate"], "#e8fbff")
path(["forge", "horizon"], "#ff6a4a")
for stops in (["throne", "radio", "mast"], ["vault", "garden", "gate"], ["market", "under", "foundry"],
              ["dock", "deep", "market"], ["under", "wreck"]):
    path(stops, "#b8a8c8", 11)
path(["mast", "space"], "#7ff2e0", 12)

for name, fill in (("yard", "#fff0b8"), ("market", "#ffe2a0"), ("crane", "#e89a52"), ("dock", "#bfe6f6"),
                   ("vault", "#bfe6f6"), ("foundry", "#c86a50"), ("bridge", "#c86a50")):
    node(*PLACES[name], fill)
    icon(name, *PLACES[name])
for name, fill in (("throne", "#e89a52"), ("hall", "#bfe6f6"), ("forge", "#c86a50")):
    node(*PLACES[name], fill, boss=True)
for name in ("tide1", "tide2", "mire1", "mire2"):
    node(*PLACES[name], "#8a8a98")
for name in ("mast", "gate", "horizon"):
    x, y = PLACES[name]
    d.polygon([(x - 10, y + 6), (x - 7, y - 9), (x, y - 13), (x + 7, y - 9), (x + 10, y + 6)], fill="#d8c8ff", outline=INK)
    d.rectangle([x - 3, y - 3, x + 3, y + 6], fill=INK)
x, y = PLACES["space"]
d.ellipse([x - 8, y - 8, x + 8, y + 8], fill="#2a1c4a", outline="#7ff2e0")
d.line([x - 14, y + 4, x + 14, y - 4], fill="#7ff2e0")
for name in ("radio", "garden", "under", "deep"):
    x, y = PLACES[name]
    d.ellipse([x - 6, y - 5, x + 6, y + 5], fill="#3a2a44", outline=INK)
    text(x, y - 3, "?")
x, y = PLACES["wreck"]
d.polygon([(x - 16, y + 4), (x - 8, y - 8), (x + 12, y - 4), (x + 16, y + 5)], fill="#5a5266", outline=INK)
d.rectangle([x - 4, y - 3, x + 1, y], fill="#7ff2e0")

# More hidden places: pale question marks are secrets, red eyes are dusk places where Alpha bots wait.
SECRETS = (((14, 172), (30, 118)), ((54, 84), (32, 130)), ((58, 178), (38, 184)), ((142, 112), (154, 134)),
           ((258, 90), (232, 112)), ((262, 148), (222, 150)), ((72, 224), (160, 214)), ((306, 206), (292, 168)))
DUSK = (((14, 96), (32, 130)), ((126, 98), (98, 76)), ((180, 118), (160, 92)), ((256, 68), (218, 76)),
        ((128, 222), (160, 214)), ((310, 88), (294, 116)))
for kind, places in (("secret", SECRETS), ("dusk", DUSK)):
    for (x, y), (tx, ty) in places:
        steps = max(1, max(abs(tx - x), abs(ty - y)) // 7)
        for i in range(1, steps):
            d.point((x + (tx - x) * i // steps, y + (ty - y) * i // steps), fill="#e8d8f0" if kind == "secret" else "#ff7aa8")
        if kind == "secret":
            d.ellipse([x - 6, y - 5, x + 6, y + 5], fill="#3a2a44", outline=INK)
            text(x, y - 3, "?")
        else:
            d.ellipse([x - 7, y - 5, x + 7, y + 5], fill="#1a0a24", outline="#ff7aa8")
            d.rectangle([x - 3, y - 1, x - 2, y], fill="#ff4a6a")
            d.rectangle([x + 2, y - 1, x + 3, y], fill="#ff4a6a")

for name, label, dx, dy in (
    ("yard", "THE YARD", 0, 11), ("market", "SCRAP MARKET", 0, 9), ("crane", "CRANE DOCK", 4, 10),
    ("throne", "JUNK THRONE", 4, 10), ("dock", "FREEZER DOCK", -2, 10), ("vault", "ICICLE VAULT", 0, 9),
    ("hall", "FROST HALL", 0, 10), ("foundry", "FOUNDRY", 0, 10), ("bridge", "MOLTEN BRIDGE", 6, 10),
    ("forge", "BIG FORGE", 0, 10), ("tide1", "?????", 0, 10), ("tide2", "?????", 0, 10),
    ("mire1", "?????", 0, 10), ("mire2", "?????", 0, 10), ("mast", "SIGNAL MAST", 0, 9),
    ("gate", "RIG GATE", 0, 9), ("horizon", "HORIZON", 0, 9), ("space", "?", -18, -9),
    ("wreck", "THE WRECK", 6, 10),
):
    text(PLACES[name][0] + dx, PLACES[name][1] + dy, label)
d.rectangle([0, 0, W - 1, H - 1], outline=INK)
img.resize((640, 480), Image.Resampling.NEAREST).save(out, optimize=True)
print(out)

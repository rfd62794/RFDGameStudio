"""Writes the approved short-story pictures as game files: four backdrops and the props,
each prop cropped with the screen position it was approved at. Shapes only.

    python export_art.py <sprites folder> <output folder>
"""
import hashlib
import json
import runpy
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

sprites, out = Path(sys.argv[1]), Path(sys.argv[2])
here = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as scratch:
    sys.argv = ["storyboard.py", str(sprites), scratch]
    S = runpy.run_path(str(here / "storyboard.py"))
    sys.argv = ["reveal.py", str(sprites), scratch]
    R = runpy.run_path(str(here / "reveal.py"))

yard, INK = S["yard"], S["INK"]
BACKDROPS = {
    "night": yard(("#05050f", "#0f0f2e", "#1c1846", "#27204a", "#33205c"), 47),
    "yard": yard(seed=9),
    "road": yard(("#10243e", "#27507a", "#7a7a9a", "#f9a24d", "#ffd079"), 27),
    "throne": yard(("#1c0f24", "#45204a", "#8c3763", "#bf4b55", "#e56f45"), 33),
}


def layer(draw):
    img = Image.new("RGBA", (640, 480))
    draw(img)
    return img


def bolt_thought(img):
    ImageDraw.Draw(img).ellipse([500, 12, 612, 104], fill="#f8f4e8", outline=INK, width=4)
    S["bolt"](img, 556, 48)


# The Queen on the summit of her heap (owner playtest, 2026-12-03: the plain heap read
# as a mountain). The opening shows it far off; meet_queen shows her on top of it.
SUMMIT = {"cx": 320, "ground": 212, "scale": .55}
SUMMIT_BATH_TOP = SUMMIT["ground"] - int(84 * SUMMIT["scale"])


def heap(img):
    S["junk_heap"](img, [(300, 316), (372, 230), (424, 186), (452, 168), (500, 168), (528, 186),
                         (580, 240), (620, 316)], 41)
    queen = S["bot"](S["QUEEN"], scale=.34)
    S["place"](img, queen, 476, 172)
    S["bath"](img, 476, 172 - int(84 * .34), .34)
    S["crown"](img, 476, 172 - int(254 * .34), .34)
    S["bolt"](img, 476, 52, .45)
    S["sparkle"](img, 506, 44, 11)


def throne_heap(img):
    g = SUMMIT["ground"] + 8
    S["junk_heap"](img, [(0, 480), (0, 318), (70, 300), (150, 266), (214, g + 4), (250, g), (390, g),
                         (426, g + 4), (490, 266), (570, 300), (640, 318), (640, 480)], 77)


def envelope(img):
    d = ImageDraw.Draw(img)
    d.rectangle([286, 150, 352, 192], fill="#f4ecd4", outline=INK, width=3)
    d.line([286, 150, 319, 176, 352, 150], fill=INK, width=3)


def crates(img):
    S["crate"](img, 40, 250)
    S["crate"](img, 500, 262)


def crates_open(img):
    for x, y in ((214, 270), (430, 236), (528, 272)):
        S["crate"](img, x, y, open_=True)


def bolt(img):
    S["bolt"](img, 320, 120)
    S["sparkle"](img, 356, 108, 14)


PROPS = {
    "controller": R["remote"](0),
    "hand_dark": R["hand"](False),
    "hand_lit": R["hand"](True),
    "hand_lit_curled": R["hand"](True, 16),
    "bolt_thought": layer(bolt_thought),
    "bolt": layer(bolt),
    "heap": layer(heap),
    "crown": layer(lambda i: S["crown"](i, 320, 82)),
    "bath": layer(lambda i: S["bath"](i, 320, 252)),
    "throne_heap": layer(throne_heap),
    "bath_summit": layer(lambda i: S["bath"](i, SUMMIT["cx"], SUMMIT_BATH_TOP, SUMMIT["scale"])),
    "crates": layer(crates),
    "crates_open": layer(crates_open),
    "envelope": layer(envelope),
    "letter": layer(lambda i: S["letter"](i, 320, 130)),
}

(out / "props").mkdir(parents=True, exist_ok=True)
places, sums = {}, {}
for name, img in BACKDROPS.items():
    (out / name).mkdir(exist_ok=True)
    img.save(out / name / "backdrop.png", optimize=True)
for name, img in PROPS.items():
    box = img.getbbox()
    img.crop(box).save(out / "props" / f"{name}.png", optimize=True)
    places[name] = {"file": f"{name}.png", "x": box[0], "y": box[1]}
(out / "props" / "props.json").write_bytes((json.dumps(places, indent=1) + "\n").encode())
for path in sorted(out.rglob("*.png")):
    sums[path.relative_to(out).as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
(out / "checksums.json").write_bytes((json.dumps(sums, indent=1) + "\n").encode())

sheet = Image.new("RGB", (1920, 480 * 6), "#303040")
shown = list(BACKDROPS.items()) + list(PROPS.items())
for n, (name, img) in enumerate(shown):
    tile = BACKDROPS["night"].copy() if name.startswith(("hand", "controller")) else Image.new("RGBA", (640, 480), "#404858")
    tile.alpha_composite(img.convert("RGBA"))
    ImageDraw.Draw(tile).text((10, 10), name, font=S["NAME"], fill="#ffffff", stroke_width=3, stroke_fill="#000000")
    sheet.paste(tile.convert("RGB"), ((n % 3) * 640, (n // 3) * 480))
sheet.crop((0, 0, 1920, 480 * ((len(shown) + 2) // 3))).resize((960, 240 * ((len(shown) + 2) // 3))).save(
    Path(tempfile.gettempdir()) / "scrapyard-art-sheet.png")
print(len(BACKDROPS), "backdrops", len(PROPS), "props")

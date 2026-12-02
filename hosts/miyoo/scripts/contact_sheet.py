"""Contact sheets for the visual check of the Miyoo sprites.

Composes the committed layers the way the host does (alpha blending at their
layout positions), so a sheet shows the pixels the screen will show.

    uv run --no-project --with pillow==11.3.0 python hosts/miyoo/scripts/contact_sheet.py OUT
        [--sprites DIR] [--before DIR]

Writes to OUT: parts.png (every part in every pose), bodies.png (each brand's
whole body and a sample of mixed chimeras), checksums.json (what an approval
would record) and, with --before, before-after.png.
"""

import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BACKGROUND = (16, 20, 24, 255)
CELL = (22, 29, 38, 255)
INK = (232, 238, 246, 255)
POSES = ("idle", "beaten", "triumph")
SLOTS = ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")
LABEL = 22
GAP = 8


def font(size=15):
    return ImageFont.load_default(size)


class Sprites:
    def __init__(self, folder: Path):
        self.folder = folder
        self.layout = json.loads((folder / "layout.json").read_text(encoding="utf-8"))
        self.size = (self.layout["canvas"]["width"], self.layout["canvas"]["height"])
        self.parts = self.layout["parts"]
        for part in self.parts.values():
            # Older layouts held one drawing per part, directly under "poses".
            if "views" in part:
                part["poses"] = part["views"]["front"]

    def layer(self, canvas, entry):
        picture = Image.open(self.folder / entry["file"]).convert("RGBA")
        canvas.alpha_composite(picture, (entry["x"], entry["y"]))

    def figure(self, ids, pose, shadow=True):
        canvas = Image.new("RGBA", self.size, CELL)
        if shadow:
            self.layer(canvas, self.layout["shadow"][pose])
        for slot in self.layout["draw_order"]:
            for part in ids:
                if self.parts[part]["slot"] == slot:
                    self.layer(canvas, self.parts[part]["poses"][pose])
        return canvas

    def crop(self, part, pose="idle", margin=4):
        entry = self.parts[part]["poses"][pose]
        picture = Image.open(self.folder / entry["file"]).convert("RGBA")
        out = Image.new("RGBA", (picture.width + 2 * margin, picture.height + 2 * margin), CELL)
        out.alpha_composite(picture, (margin, margin))
        return out

    def ids_by_slot(self):
        return {slot: sorted(i for i, p in self.parts.items() if p["slot"] == slot) for slot in SLOTS}


def grid(cells, columns, title):
    """`cells` are (label, picture) pairs of one size."""
    width, height = cells[0][1].size
    rows = (len(cells) + columns - 1) // columns
    sheet = Image.new(
        "RGBA", (columns * (width + GAP) + GAP, 30 + rows * (height + LABEL + GAP) + GAP), BACKGROUND
    )
    draw = ImageDraw.Draw(sheet)
    draw.text((GAP, 6), title, INK, font(18))
    for i, (label, picture) in enumerate(cells):
        x = GAP + (i % columns) * (width + GAP)
        y = 30 + (i // columns) * (height + LABEL + GAP)
        draw.text((x + 4, y + 2), label, INK, font())
        sheet.alpha_composite(picture, (x, y + LABEL))
    return sheet


def parts_sheet(sprites):
    ordered = [i for slot in SLOTS for i in sprites.ids_by_slot()[slot]]
    cells = [(f"{part}  {pose}", sprites.figure([part], pose)) for part in ordered for pose in POSES]
    return grid(cells, 9, "Every part in every pose, at screen size")


BRANDS = ("Trueflame", "Icevault", "Quicksilver")
MIXES = 24


def short(ids):
    """A few letters for each part, in slot order."""
    return " ".join(
        i.split("_", 1)[0][:2] if i.startswith(BRANDS) else i.split("_", 1)[1][:4] for i in ids
    )


def mixes(sprites):
    """A fixed sample of chimeras in which every part is worn."""
    slots = sprites.ids_by_slot()
    return [
        [slots[s][(n + at * (1 + n // 6)) % len(slots[s])] for at, s in enumerate(SLOTS)]
        for n in range(MIXES)
    ]


def bodies_sheet(sprites):
    slots = sprites.ids_by_slot()
    cells = []
    for brand in BRANDS:
        ids = [f"{brand}_{slot}" for slot in SLOTS]
        if all(i in sprites.parts for i in ids):
            cells += [(f"{brand} {pose}", sprites.figure(ids, pose)) for pose in POSES]
    sample = mixes(sprites)
    missing = {i for ids in slots.values() for i in ids} - {i for ids in sample for i in ids}
    assert not missing, f"never worn on the sheet: {sorted(missing)}"
    cells += [(short(ids), sprites.figure(ids, "idle")) for ids in sample]
    for pose in POSES[1:]:
        cells += [(f"{pose}: {short(ids)}", sprites.figure(ids, pose)) for ids in sample[:6]]
    return grid(cells, 6, "Each brand's whole body, then mixed chimeras")


def before_after(before, after):
    rows = []
    for ids in mixes(before)[:3]:
        for pose in POSES:
            rows.append((pose, before.figure(ids, pose), after.figure(ids, pose)))
    strip_width = GAP + sum(max(b.width, a.width) * 2 + GAP * 4 for _, b, a in rows[:3])
    strip_height = max(max(b.height, a.height) for _, b, a in rows) + LABEL * 2 + GAP

    ordered = [i for slot in SLOTS for i in before.ids_by_slot()[slot]]
    blocks = []
    for part in ordered:
        old, new = before.crop(part), after.crop(part)
        pictures = [old, new] + [p.resize((p.width * 3, p.height * 3), Image.NEAREST) for p in (old, new)]
        width = sum(p.width + GAP for p in pictures) + GAP
        height = max(p.height for p in pictures) + LABEL * 2
        block = Image.new("RGBA", (max(width, 380), height), BACKGROUND)
        draw = ImageDraw.Draw(block)
        draw.text((GAP, 2), f"{part}   before | after at 1x, then before | after at 3x", INK, font())
        x = GAP
        for picture in pictures:
            block.alpha_composite(picture, (x, LABEL + 4))
            x += picture.width + GAP
        blocks.append(block)

    columns = 3
    lines = [blocks[i : i + columns] for i in range(0, len(blocks), columns)]
    column_width = [max(line[c].width for line in lines if c < len(line)) for c in range(columns)]
    body_width = sum(column_width) + GAP * (columns + 1)
    width = max(strip_width, body_width)
    height = 34 + 3 * strip_height + sum(max(b.height for b in line) + GAP for line in lines)
    sheet = Image.new("RGBA", (width, height), BACKGROUND)
    draw = ImageDraw.Draw(sheet)
    draw.text((GAP, 6), "Before (the art on the device) and after. Whole bodies at screen size:", INK, font(18))
    y = 34
    for r in range(3):
        x = GAP
        for pose, old, new in rows[r * 3 : r * 3 + 3]:
            draw.text((x, y), f"before: {pose}", INK, font())
            draw.text((x + old.width + GAP, y), f"after: {pose}", INK, font())
            sheet.alpha_composite(old, (x, y + LABEL))
            sheet.alpha_composite(new, (x + old.width + GAP, y + LABEL))
            x += old.width + new.width + GAP * 4
        y += strip_height
    for line in lines:
        x = GAP
        for c, block in enumerate(line):
            sheet.alpha_composite(block, (x, y))
            x += column_width[c] + GAP
        y += max(b.height for b in line) + GAP
    return sheet


def checksums(folder: Path):
    files = sorted(folder.glob("*.png")) + [folder / "layout.json"]
    return {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in files}


def main():
    here = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--sprites", type=Path, default=here / "sprites")
    parser.add_argument("--before", type=Path)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    sprites = Sprites(args.sprites)
    parts_sheet(sprites).convert("RGB").save(args.out / "parts.png")
    bodies_sheet(sprites).convert("RGB").save(args.out / "bodies.png")
    if args.before:
        before_after(Sprites(args.before), sprites).convert("RGB").save(args.out / "before-after.png")
    (args.out / "checksums.json").write_text(
        json.dumps({"sprites": checksums(args.sprites)}, indent=1) + "\n", encoding="utf-8"
    )
    print("sheets written to", args.out)


if __name__ == "__main__":
    main()

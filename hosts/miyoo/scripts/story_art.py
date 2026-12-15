"""Draws the picture story: one finished 640x480 picture for each page of
docs/design/scrapyard_mvp/scenes.yaml, as sprites/story_NN/backdrop.png. The
figures, text box, props and reveal are the approved ones, drawn by the code and
art beside that script: shapes and the game's own part pictures only.

    uv run --no-project --with pillow==11.3.0 --with pyyaml python story_art.py [--sheet FOLDER]

`pages` needs no drawing library, so tests can hold the pictures and the screen
against the script.
"""
import argparse
import json
import runpy
import shutil
import sys
import tempfile
from pathlib import Path

import yaml

HOST = Path(__file__).resolve().parent.parent
REPO = HOST.parent.parent
DESIGN = REPO / "docs" / "design" / "scrapyard_mvp"
SCRIPT = DESIGN / "scenes.yaml"
SPRITES = HOST / "sprites"

# Where a figure stands, and the ground it stands on.
PLACES = {"left": 170, "center": 320, "right": 470, "summit": 320}
# On top of her heap (owner playtest, 2026-12-03): the Queen smaller and higher, so
# the heap shows under her bath. Matches SUMMIT in docs/design/scrapyard_mvp/export_art.py.
SUMMIT_GROUND, SUMMIT_SCALE = 212, .55
# A little above the storyboard's 346, so the name tag hides no feet.
GROUND = 330
# The Queen sits a little higher, in her bath.
BATH_GROUND = 336
CARD_GROUND = 450
# Full-size figures need room where some props were approved: the letter is held
# smaller above the shoulders, as (percent, left, top), and the open crates stand
# clear of the Queen.
MOVED = {"letter": (78, 248, 8)}
OPEN_CRATES = ((70, 262), (456, 236), (532, 272))
# Props drawn behind the figures; the rest are drawn over them.
BEHIND = ("heap", "crates", "crates_open", "throne_heap")
# The controller's way out of view, as (share dissolved, fingers curled).
DISSOLVE = ((.25, 0), (.5, 0), (.75, 0), (1, 0))
FLEX = ((1, 0), (1, 16))


def folder(number):
    """The picture folder of page `number`, counted from 1."""
    return f"story_{number:02}"


def pages(script):
    """Every page of the story in order. A scene's backdrop and stage carry on
    from box to box until one says otherwise; a part once taken stays taken."""
    parts = {who: list(actor["parts"]) for who, actor in script["actors"].items()}
    found = []
    for step in script["story"]:
        if "scene" not in step:
            continue
        backdrop, stage = step["backdrop"], []
        for box in step["boxes"]:
            backdrop = box.get("backdrop", backdrop)
            stage = box.get("stage", stage)
            effect = box.get("effect")
            taken = None
            if isinstance(effect, dict):
                taken = effect["take_part"]
                parts[taken["from"]].remove(taken["part"])
                parts[taken["to"]].append(taken["part"])
            who = box.get("who")
            page = {
                "scene": step["scene"],
                "backdrop": backdrop,
                "stage": stage,
                "name": script["actors"][who]["name"] if who else None,
                "lines": box.get("lines"),
                "card": box.get("card"),
                "parts": {actor: list(worn) for actor, worn in parts.items()},
                "taken": taken,
                "reveal": None,
            }
            if effect == "flicker":
                found.append({**page, "reveal": (0, 0)})
            elif effect in ("dissolve", "flex"):
                found.extend({**page, "reveal": state} for state in (DISSOLVE if effect == "dissolve" else FLEX))
            else:
                found.append(page)
    return found


class Studio:
    """The approved drawing code, with what a page needs on top of it."""

    def __init__(self, script):
        from PIL import Image

        self.actors = script["actors"]
        self.layout = json.loads((SPRITES / "layout.json").read_text(encoding="utf-8"))
        saved = sys.argv
        with tempfile.TemporaryDirectory() as scratch:
            sys.argv = ["storyboard.py", str(SPRITES), scratch]
            self.board = runpy.run_path(str(DESIGN / "storyboard.py"))
            sys.argv = ["reveal.py", str(SPRITES), scratch]
            self.reveal = runpy.run_path(str(DESIGN / "reveal.py"))
        sys.argv = saved

        def art(*names):
            with Image.open(DESIGN.joinpath("art", *names)) as picture:
                return picture.convert("RGBA")

        self.backdrops = {name: art(name, "backdrop.png") for name in script["backdrops"]}
        places = json.loads((DESIGN / "art" / "props" / "props.json").read_text(encoding="utf-8"))
        self.props = {name: (art("props", at["file"]), (at["x"], at["y"])) for name, at in places.items()}

    def part_box(self, pid, pose, mirror, cx, ground):
        """Where on the screen the part `pid` shows, for a figure standing at cx."""
        from PIL import Image

        worn = self.layout["parts"][pid]["views"]["front"][pose]
        with Image.open(SPRITES / worn["file"]) as picture:
            x0, y0, x1, y1 = picture.convert("RGBA").getchannel("A").point(lambda a: 255 if a > 120 else 0).getbbox()
        x0, x1 = x0 + worn["x"], x1 + worn["x"]
        width = self.layout["canvas"]["width"]
        if mirror:
            x0, x1 = width - x1, width - x0
        left, top = cx - width // 2, ground - self.layout["ground"]
        return left + x0, top + worn["y"] + y0, left + x1, top + worn["y"] + y1

    def crown(self, img, parts, pose, mirror, cx, ground):
        """The crown on a figure's head, as it sat on the Queen's in the storyboard."""
        head = next(pid for pid in parts if self.layout["parts"][pid]["slot"] == "head")
        approved = self.part_box(head, "idle", False, 320, BATH_GROUND)
        now = self.part_box(head, pose, mirror, cx, ground)
        shift = (approved[0] + approved[2]) // 2 - 320
        x = (now[0] + now[2]) // 2 - (-shift if mirror else shift)
        self.board["crown"](img, x, 82 + now[1] - approved[1])

    def prop(self, img, name):
        if name == "crates_open":
            for x, y in OPEN_CRATES:
                self.board["crate"](img, x, y, open_=True)
            return
        picture, at = self.props[name]
        if name in MOVED:
            from PIL import Image

            percent, *at = MOVED[name]
            size = (picture.width * percent // 100, picture.height * percent // 100)
            picture = picture.resize(size, Image.Resampling.NEAREST)
        img.alpha_composite(picture, tuple(at))

    def held(self, img, figures):
        """The controller in the shadowed hand, moved right until clear of the figures."""
        from PIL import Image, ImageChops, ImageFilter

        hand = self.reveal["hand"](False)
        hand.alpha_composite(self.reveal["remote"](0))
        if figures:
            solid = Image.new("L", img.size)
            for figure, at in figures:
                alpha = Image.new("L", img.size)
                alpha.paste(figure.getchannel("A").point(lambda a: 255 if a > 200 else 0), at)
                solid = ImageChops.lighter(solid, alpha)
            # The text box covers everything under it.
            solid.paste(0, (0, 328, 640, 480))
            solid = solid.filter(ImageFilter.MaxFilter(9))
            furthest = 640 - hand.getbbox()[2]
            for dx in [*range(0, furthest, 5), furthest]:
                moved = Image.new("RGBA", img.size)
                moved.paste(hand, (dx, 0))
                if not ImageChops.multiply(moved.getchannel("A"), solid).getbbox():
                    break
            else:
                # No room beside them at full size: a smaller hand on the right, above the text.
                full = hand.crop(hand.getbbox())
                for percent in range(95, 40, -5):
                    small = full.resize((full.width * percent // 100, full.height * percent // 100),
                                        Image.Resampling.NEAREST)
                    moved = Image.new("RGBA", img.size)
                    moved.paste(small, (636 - small.width, 356 - small.height * 330 // 448))
                    if not ImageChops.multiply(moved.getchannel("A"), solid).getbbox():
                        break
                else:
                    raise SystemExit("no room for the held controller")
            hand = moved
        img.alpha_composite(hand)

    def falling(self, img, parts):
        from PIL import Image, ImageDraw

        d = ImageDraw.Draw(img)
        for k, colour in enumerate(("#45204a", "#8c3763", "#e56f45", "#ffd079")):
            d.line([590 - k * 50, 4 + k * 28, 360 - k * 6, 130 + k * 4], fill=colour, width=6 + k * 3)
        figure = self.board["bot"](parts, "beaten", scale=.45)
        img.alpha_composite(figure.rotate(35, Image.Resampling.NEAREST, expand=True), (262, 84))

    def draw(self, page):
        from PIL import ImageDraw

        if page["reveal"] is not None and page["reveal"] != (0, 0):
            gone, curl = page["reveal"]
            return self.reveal["scene"](gone=gone, light=gone, who=page["name"], lines=page["lines"], curl=curl)
        img = self.backdrops[page["backdrop"]].copy()
        stage = page["stage"]
        props = [item["prop"] for item in stage if "prop" in item]
        for name in props:
            if name in BEHIND:
                self.prop(img, name)
        figures, crowned, summit_crowns = [], [], []
        for item in stage:
            if "who" not in item:
                continue
            parts, pose = page["parts"][item["who"]], item.get("pose", "idle")
            if item["at"] == "sky":
                self.falling(img, parts)
                continue
            cx, mirror = PLACES[item["at"]], item["at"] == "right"
            ground = CARD_GROUND if page["card"] else BATH_GROUND if "bath" in props else GROUND
            scale = 1.0
            if item["at"] == "summit":
                ground, scale = SUMMIT_GROUND, SUMMIT_SCALE
            figure = self.board["bot"](parts, pose, mirror=mirror, scale=scale)
            self.board["place"](img, figure, cx, ground)
            foot = int(self.layout["ground"] * figure.height / 320)
            figures.append((figure, (cx - figure.width // 2, ground - foot)))
            if "crown" in self.actors[item["who"]].get("wears", []):
                if scale != 1.0:
                    summit_crowns.append((cx, int(ground - 254 * scale), scale))
                else:
                    crowned.append((parts, pose, mirror, cx, ground))
        for worn in crowned:
            self.crown(img, *worn)
        for name in props:
            if name == "controller":
                self.held(img, figures)
            elif name not in BEHIND:
                self.prop(img, name)
        for x, y, scale in summit_crowns:
            self.board["crown"](img, x, y, scale)
        if page["taken"]:
            self.new_part(img, page)
        if page["card"]:
            d = ImageDraw.Draw(img)
            ink = self.board["INK"]
            d.text((320, 46), page["card"][0], font=self.board["BIG"], fill="#fff0b8", anchor="mm",
                   stroke_width=6, stroke_fill=ink)
            for k, line in enumerate(page["card"][1:]):
                d.text((320, 98 + k * 30), line, font=self.board["NAME"], fill="#b8f7ff", anchor="mm",
                       stroke_width=3, stroke_fill=ink)
        else:
            self.board["talk"](img, page["name"], page["lines"])
        return img

    def new_part(self, img, page):
        """The ring and spark round the part just taken."""
        from PIL import ImageDraw

        taken = page["taken"]
        item = next(item for item in page["stage"] if item.get("who") == taken["to"])
        x0, y0, x1, y1 = self.part_box(taken["part"], item.get("pose", "idle"), item["at"] == "right",
                                       PLACES[item["at"]], GROUND)
        ImageDraw.Draw(img).ellipse([x0 - 16, y0 - 16, x1 + 16, y1 + 16], outline="#7ff2e0", width=5)
        self.board["sparkle"](img, x1 + 12, y0 - 6, 14, "#7ff2e0")


def sheets(pictures, out):
    """Contact sheets for the visual check, six pictures each, at full size."""
    from PIL import Image, ImageDraw

    out.mkdir(parents=True, exist_ok=True)
    for start in range(0, len(pictures), 6):
        page = Image.new("RGB", (1290, 1490), "#00ff00")
        for n, picture in enumerate(pictures[start:start + 6]):
            x, y = (n % 2) * 650, (n // 2) * 500
            page.paste(picture.convert("RGB"), (x, y))
            ImageDraw.Draw(page).text((x + 6, y + 6), folder(start + n + 1), fill="#ffffff", stroke_width=2,
                                      stroke_fill="#000000")
        page.save(out / f"sheet-{start // 6 + 1}.png")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sheet", type=Path, help="also write contact sheets to this folder")
    args = parser.parse_args()
    script = yaml.safe_load(SCRIPT.read_text(encoding="utf-8"))
    studio = Studio(script)
    pictures = [studio.draw(page) for page in pages(script)]
    for old in SPRITES.glob("story_*"):
        shutil.rmtree(old)
    total = 0
    for number, picture in enumerate(pictures, 1):
        path = SPRITES / folder(number) / "backdrop.png"
        path.parent.mkdir()
        picture.save(path, optimize=True)
        total += path.stat().st_size
    if args.sheet:
        sheets(pictures, args.sheet)
    print(len(pictures), "pictures", total, "bytes")


if __name__ == "__main__":
    main()

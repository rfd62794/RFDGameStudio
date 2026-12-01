"""Figure assembly from a host layout.json and its part pictures."""

import json
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw


class FigureError(ValueError):
    """A scene names an actor, part or sprite the figure assembly does not know."""


@lru_cache(maxsize=8)
def load_layout(sprites):
    sprites = Path(sprites)
    try:
        return json.loads((sprites / "layout.json").read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        raise FigureError(f"sprites folder {sprites}: missing layout.json") from error


@lru_cache(maxsize=256)
def _part_image(path):
    return Image.open(path).convert("RGBA")


def bot(parts, layout, sprites, pose="idle", mirror=False, scale=1.0):
    """Assemble one figure in layout draw order."""
    sprites = Path(sprites)
    canvas = Image.new("RGBA", (layout["canvas"]["width"], layout["canvas"]["height"]))
    known = layout.get("parts", {})
    for slot in layout["draw_order"]:
        for pid in parts:
            if pid not in known:
                raise FigureError(f"unknown part {pid!r} in {sprites / 'layout.json'}")
            part = known[pid]
            if part["slot"] != slot:
                continue
            try:
                worn = part["views"]["front"][pose]
            except KeyError as error:
                raise FigureError(f"part {pid!r} has no front pose {pose!r}") from error
            path = sprites / worn["file"]
            if not path.exists():
                raise FigureError(f"part {pid!r} names missing sprite {path}")
            canvas.alpha_composite(_part_image(str(path)), (worn["x"], worn["y"]))
    if mirror:
        canvas = canvas.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if scale != 1.0:
        canvas = canvas.resize((int(256 * scale), int(320 * scale)), Image.Resampling.NEAREST)
    return canvas


def place(img, figure, layout, cx, ground):
    """Put one figure on the ground with the small oval shadow the previews use."""
    foot = int(layout["ground"] * figure.height / 320)
    shade = Image.new("RGBA", img.size)
    w = figure.width * 36 // 100
    ImageDraw.Draw(shade).ellipse([cx - w, ground - 9, cx + w, ground + 9], fill=(10, 5, 16, 130))
    img.alpha_composite(shade)
    img.alpha_composite(figure, (int(cx) - figure.width // 2, int(ground) - foot))

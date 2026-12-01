"""Join real host frames into a GIF in the order the host wrote them."""

import re
from pathlib import Path

from PIL import Image

STEP = re.compile(r"^step-(\d+)\.png$")
ANIM = re.compile(r"^anim-(\d+)-(\d+)\.png$")


class FramesError(ValueError):
    """The frame folder does not hold the host frame shape."""


def host_frame_order(folder):
    """Return step/anim PNGs in write order: reveal frames, then their step."""
    folder = Path(folder)
    keyed = []
    for path in folder.iterdir():
        step = STEP.match(path.name)
        anim = ANIM.match(path.name)
        if step:
            keyed.append((int(step.group(1)), 1, 0, path))
        elif anim:
            keyed.append((int(anim.group(1)), 0, int(anim.group(2)), path))
    if not keyed:
        raise FramesError(f"{folder}: no step-NN.png or anim-NN-K.png frames")
    return [path for _, _, _, path in sorted(keyed)]


def frames_to_gif(folder, out, ms=120):
    paths = host_frame_order(folder)
    frames = [Image.open(path).convert("RGB") for path in paths]
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=[ms] * len(frames), loop=0, optimize=True)
    return len(frames), out

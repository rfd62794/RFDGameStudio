"""Font loading for scene-kit previews."""

from functools import lru_cache
from pathlib import Path

from PIL import ImageFont

CANDIDATES = (
    "C:/Windows/Fonts/consolab.ttf",
    "C:/Windows/Fonts/courbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
    "/usr/share/fonts/truetype/liberation2/LiberationMono-Bold.ttf",
)


@lru_cache(maxsize=16)
def bold(size):
    for name in CANDIDATES:
        if Path(name).exists():
            return ImageFont.truetype(name, size)
    return ImageFont.load_default()

"""The reveal: the controller fades out and leaves the hand that was holding it, yours.
Shapes only, with storyboard.py's backdrop, controller and text box.

    python reveal.py <sprites folder> <output folder>
"""
import runpy
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

sprites, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
here = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as scratch:
    sys.argv = ["storyboard.py", str(sprites), scratch]
    S = runpy.run_path(str(here / "storyboard.py"))

yard, talk, controller, INK = S["yard"], S["talk"], S["controller"], S["INK"]
BACK = yard(("#05050f", "#0f0f2e", "#1c1846", "#27204a", "#33205c"), 47)
BAYER = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
SHADE = "#140a1c"


def limb(d, points, width, fill, edge, joints, plate):
    """A thick jointed length: dark outline, body, then a rivet at each bend."""
    for colour, w in ((edge, width + 10), (fill, width)):
        d.line(points, fill=colour, width=w, joint="curve")
        for x, y in (points[0], points[-1]):
            d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=colour)
    if joints:
        # A light edge on each length, as the part pictures have.
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            d.line([x0 - width * .24, y0 - width * .06, x1 - width * .24, y1 - width * .06], fill="#d69a62",
                   width=max(4, width // 6))
        for x, y in points[1:-1]:
            r = width * .3
            d.ellipse([x - r, y - r, x + r, y + r], fill=plate, outline=edge, width=3)


def hand(lit, curl=0):
    """Your hand, seen from your own eyes: forearm, palm, three fingers and a thumb."""
    img = Image.new("RGBA", (640, 480))
    d = ImageDraw.Draw(img)
    body, dark, plate = ("#a8683c", "#7a4628", "#9a948a") if lit else (SHADE, SHADE, SHADE)
    edge = INK if lit else SHADE
    limb(d, [(404, 470), (366, 380), (338, 300)], 82, dark, edge, lit, plate)
    fingers = (
        [(282, 262), (206, 214), (190, 140 + curl), (214 + curl, 96 + curl * 2)],
        [(318, 244), (296, 150), (300, 86 + curl), (318, 46 + curl * 2)],
        [(364, 250), (420, 170), (432, 112 + curl), (410 - curl, 70 + curl * 2)],
    )
    for points in fingers:
        limb(d, points, 38, body, edge, lit, plate)
    limb(d, [(384, 300), (470, 258), (482 - curl, 198 + curl)], 42, body, edge, lit, plate)
    d.ellipse([248, 212, 414, 336], fill=body, outline=edge, width=6)
    if lit:
        d.rounded_rectangle([292, 244, 372, 304], radius=12, fill=plate, outline=INK, width=4)
        for x, y in ((304, 256), (360, 256), (304, 292), (360, 292)):
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=INK)
        d.ellipse([320, 262, 344, 286], fill="#ff8a5a", outline=INK, width=3)
        tips = [f[-1] for f in fingers] + [(482 - curl, 198 + curl)]
        for (x, y), dx in zip(tips, (16, 4, -14, -10)):
            d.polygon([(x - 14, y - 2), (x + dx * 2, y - 40), (x + 14, y + 4)], fill="#efe0a8", outline=INK)
    return img


def remote(gone):
    """The controller, with `gone` (0 to 1) of its pixels dissolved away."""
    img = Image.new("RGBA", (640, 480))
    controller(img, 320, 218, 1.75)
    if gone:
        alpha = img.getchannel("A")
        px = alpha.load()
        for y in range(480):
            for x in range(640):
                if BAYER[(y // 5) % 4][(x // 5) % 4] < gone * 16:
                    px[x, y] = 0
        img.putalpha(alpha)
    return img


def scene(gone=0.0, light=0.0, who=None, lines=None, curl=0):
    img = BACK.copy()
    under = hand(False, curl)
    if light:
        under = Image.blend(under, hand(True, curl), light)
    img.alpha_composite(under)
    if gone < 1:
        img.alpha_composite(remote(gone))
    if lines is not None:
        talk(img, who, lines)
    return img


frames, times = [], []


def add(img, ms):
    frames.append(img.convert("RGB"))
    times.append(ms)


def say(who, lines, hold, **state):
    full = sum(len(x) for x in lines)
    for shown in range(0, full + 5, 5):
        left, part = shown, []
        for line in lines:
            part.append(line[:max(0, left)])
            left -= len(line)
        add(scene(who=who, lines=part, **state), 60)
    add(scene(who=who, lines=lines, **state), hold)


say("Handler", ["Easy now. I have the remote."], 1600)
add(Image.new("RGB", (640, 480), "#000000"), 900)
say("Handler", ["Look at your hand."], 1300)
for gone, ms in ((.25, 140), (0, 420), (.35, 160), (0, 520)):
    add(scene(gone=gone, who="Handler", lines=["Look at your hand."]), ms)
for k in range(1, 17):
    add(scene(gone=k / 16, light=k / 16, who="Handler", lines=["Where did the remote go?"]), 130)
add(scene(gone=1, light=1, who="Handler", lines=["Where did the remote go?"]), 1600)
# The voice has no body to name any more: the name tag goes too.
say(None, ["I can't see it.", "I can't see any of me."], 1000, gone=1, light=1)
for curl in (4, 8, 12, 16, 16, 12, 8, 4, 0):
    add(scene(gone=1, light=1, lines=["I can't see it.", "I can't see any of me."], curl=curl), 110)
add(frames[-1].convert("RGBA"), 2200)

scene().convert("RGB").save(out / "reveal-held.png", optimize=True)
scene(gone=1, light=1).convert("RGB").save(out / "reveal-hand.png", optimize=True)
three = Image.new("RGB", (1920, 480))
for n, img in enumerate((scene(), scene(gone=.55, light=.55), scene(gone=1, light=1))):
    three.paste(img.convert("RGB"), (n * 640, 0))
three.save(out / "reveal-strip.png", optimize=True)
sample = Image.new("RGB", (640 * 3, 480))
sample.paste(three)
palette = sample.quantize(colors=200, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
gif = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
gif[0].save(out / "reveal-mockup.gif", save_all=True, append_images=gif[1:], duration=times, loop=0, optimize=True)
print(len(frames), "frames", sum(times) / 1000, "seconds",
      round((out / "reveal-mockup.gif").stat().st_size / 1e6, 2), "MB")

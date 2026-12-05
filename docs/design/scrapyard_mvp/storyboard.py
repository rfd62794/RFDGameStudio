"""Storyboard for the Chimera Scrapyard short story: the game's own part pictures
and shapes drawn here, nothing else.

    python storyboard.py <sprites folder> <output folder>
"""
import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sprites, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
layout = json.loads((sprites / "layout.json").read_text())

BOLD = "C:/Windows/Fonts/consolab.ttf"
TEXT, NAME, SMALL = (ImageFont.truetype(BOLD, n) for n in (25, 22, 18))
BIG = ImageFont.truetype(BOLD, 58)
INK = "#1a0e22"

YOU = ["head_basic", "chest_basic", "arm_basic", "leg_basic", "leg_sprint"]
YOU_ARMED = YOU + ["arm_pile"]
WOBBLE = ["head_tactical", "chest_light", "arm_grab", "leg_basic", "leg_sprint"]
CLANK = ["head_iron", "chest_heavy", "arm_grab", "arm_pile", "leg_stomp", "leg_sprint"]
CLANK_LESS = [p for p in CLANK if p != "arm_pile"]


def brand(name):
    return [f"{name}_{s}" for s in ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")]


ZIP, QUEEN = brand("Quicksilver"), brand("Trueflame")


def bot(parts, pose="idle", mirror=False, scale=1.0):
    canvas = Image.new("RGBA", (layout["canvas"]["width"], layout["canvas"]["height"]))
    for slot in layout["draw_order"]:
        for pid in parts:
            part = layout["parts"][pid]
            if part["slot"] != slot:
                continue
            worn = part["views"]["front"][pose]
            canvas.alpha_composite(Image.open(sprites / worn["file"]).convert("RGBA"), (worn["x"], worn["y"]))
    if mirror:
        canvas = canvas.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if scale != 1.0:
        canvas = canvas.resize((int(256 * scale), int(320 * scale)), Image.Resampling.NEAREST)
    return canvas


def place(img, figure, cx, ground):
    foot = int(layout["ground"] * figure.height / 320)
    shade = Image.new("RGBA", img.size)
    w = figure.width * 36 // 100
    ImageDraw.Draw(shade).ellipse([cx - w, ground - 9, cx + w, ground + 9], fill=(10, 5, 16, 130))
    img.alpha_composite(shade)
    img.alpha_composite(figure, (cx - figure.width // 2, ground - foot))


def sky(stops, seed, stars=60):
    small = Image.new("RGB", (320, 240))
    d = ImageDraw.Draw(small)
    for y in range(240):
        t = y / 239 * (len(stops) - 1)
        i = min(int(t), len(stops) - 2)
        a, b = (tuple(int(c[k:k + 2], 16) for k in (1, 3, 5)) for c in stops[i:i + 2])
        d.line([0, y, 319, y], fill=tuple(int((p + (q - p) * (t - i)) // 8 * 8) for p, q in zip(a, b)))
    r = random.Random(seed)
    for _ in range(stars):
        d.point((r.randrange(320), r.randrange(90)), fill=r.choice(["#cfd8ff", "#8f9ad0", "#fff3c4"]))
    return small


def ridge(d, base, colour, light, high, step, seed):
    r = random.Random(seed)
    pts, x = [(0, 240)], 0
    while x <= 340:
        y = base - r.randrange(0, high)
        pts += [(x, y), (x + step // 2, y + r.randrange(-3, 4))]
        d.line([x, y, x + step // 2, y], fill=light)
        x += step
    d.polygon(pts + [(340, 240)], fill=colour)


def gear(d, cx, cy, r, colour, hole):
    for dx, dy in ((0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1)):
        k = 7 if dx and dy else 10
        tx, ty = cx + dx * (r + 3) * k // 10, cy + dy * (r + 3) * k // 10
        d.rectangle([tx - 2, ty - 2, tx + 2, ty + 2], fill=colour)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=colour)
    d.ellipse([cx - r // 3, cy - r // 3, cx + r // 3, cy + r // 3], fill=hole)


def yard(stops=("#0f0f2e", "#33205c", "#8c3763", "#e56f45", "#ffd079"), seed=3):
    s = sky(stops, seed)
    d = ImageDraw.Draw(s)
    ridge(d, 128, "#6a3058", "#a94a62", 24, 26, seed)
    ridge(d, 148, "#45204a", "#7a3560", 20, 18, seed + 8)
    gear(d, 44, 140, 13, "#341838", "#45204a")
    gear(d, 282, 146, 16, "#341838", "#45204a")
    d.rectangle([0, 158, 319, 239], fill="#2a1530")
    r = random.Random(seed)
    for _ in range(110):
        x, y = r.randrange(320), r.randrange(162, 240)
        d.rectangle([x, y, x + r.randrange(1, 4), y + 1], fill=r.choice(["#5a3a52", "#7a5a4a", "#3a4a6a"]))
    return s.resize((640, 480), Image.Resampling.NEAREST).convert("RGBA")


def controller(img, cx, cy, s=1.0, lit=True):
    d = ImageDraw.Draw(img)

    def box(x0, y0, x1, y1):
        return [cx + x0 * s, cy + y0 * s, cx + x1 * s, cy + y1 * s]

    body = "#8a93a8" if lit else "#4a4f5e"
    d.rounded_rectangle(box(-80, -38, 80, 38), radius=int(24 * s), fill=body, outline=INK, width=4)
    for x in (-44, 44):
        d.ellipse(box(x - 18, -20, x + 18, 16), fill="#3a3f52", outline=INK, width=3)
        d.ellipse(box(x - 8, -24, x + 8, -8), fill="#d8dde8", outline=INK, width=2)
    d.ellipse(box(-10, 6, 10, 26), fill="#d0453a", outline=INK, width=2)
    d.line(box(-4, 10, 5, 21), fill="#ffb0a0", width=2)
    shard = "#7ff2e0" if lit else "#33605c"
    d.polygon([(cx - 8 * s, cy - 8 * s), (cx + 3 * s, cy - 27 * s), (cx + 9 * s, cy - 4 * s)], fill=shard, outline=INK)
    if lit:
        for dx, dy in ((-22, -40), (24, -42), (0, -48)):
            d.line([cx + dx * s * .6, cy + dy * s * .9, cx + dx * s, cy + dy * s * 1.2], fill="#7ff2e0", width=3)


def bolt(img, x, y, s=1.0):
    d = ImageDraw.Draw(img)
    d.polygon([(x - 16 * s, y - 14 * s), (x + 16 * s, y - 14 * s), (x + 22 * s, y - 4 * s),
               (x - 22 * s, y - 4 * s)], fill="#ffd23f", outline=INK)
    d.rectangle([x - 8 * s, y - 4 * s, x + 8 * s, y + 24 * s], fill="#e8a91c", outline=INK, width=2)
    for k in range(3):
        d.line([x - 8 * s, y + (2 + 7 * k) * s, x + 8 * s, y + (6 + 7 * k) * s], fill="#fff0b8", width=2)


def sparkle(img, x, y, r=10, colour="#fff3c4"):
    d = ImageDraw.Draw(img)
    d.line([x - r, y, x + r, y], fill=colour, width=3)
    d.line([x, y - r, x, y + r], fill=colour, width=3)


def crown(img, x, y, s=1.0):
    if s != 1.0:
        layer = Image.new("RGBA", (100, 50))
        crown(layer, 50, 46)
        small = layer.resize((max(1, int(100 * s)), max(1, int(50 * s))), Image.Resampling.NEAREST)
        img.alpha_composite(small, (int(x - 50 * s), int(y - 46 * s)))
        return
    d = ImageDraw.Draw(img)
    d.polygon([(x - 44, y), (x - 44, y - 34), (x - 22, y - 16), (x, y - 42), (x + 22, y - 16),
               (x + 44, y - 34), (x + 44, y)], fill="#ffd23f", outline=INK)
    for gx in (-26, 0, 26):
        d.ellipse([x + gx - 5, y - 11, x + gx + 5, y - 1], fill="#d0453a", outline=INK)


def bath(img, cx, top, s=1.0):
    if s != 1.0:
        layer = Image.new("RGBA", (300, 120))
        bath(layer, 150, 8)
        small = layer.resize((int(300 * s), int(120 * s)), Image.Resampling.NEAREST)
        img.alpha_composite(small, (int(cx - 150 * s), int(top - 8 * s)))
        return
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([cx - 130, top, cx + 130, top + 78], radius=36, fill="#d9d4c8", outline=INK, width=5)
    d.rectangle([cx - 140, top - 6, cx + 140, top + 10], fill="#f4f0e4", outline=INK, width=3)
    for x in (-96, 96):
        d.polygon([(cx + x - 14, top + 76), (cx + x + 14, top + 76), (cx + x, top + 104)], fill="#b08a3a", outline=INK)



# The Junk Queen's heap (owner playtest, 2026-12-03: the plain heap "looks like a
# mountain"): a mound clearly made of collected things, every piece a shape.
JUNK = ("#8a4a32", "#a8714a", "#5a6274", "#6e5a78", "#d0453a", "#3a8a8a")


def junk_heap(img, outline, seed, fill="#2e1534", rim="#a94a62"):
    from PIL import ImageChops
    mask = Image.new("L", img.size)
    ImageDraw.Draw(mask).polygon(outline, fill=255)
    pile = Image.new("RGBA", img.size)
    d = ImageDraw.Draw(pile)
    d.polygon(outline, fill=fill)
    x0, y0, x1, y1 = mask.getbbox()
    r = random.Random(seed)
    spots = []
    while len(spots) < (x1 - x0) * (y1 - y0) // 700:
        x, y = r.randrange(x0, x1), r.randrange(y0, y1)
        if mask.getpixel((x, y)):
            spots.append((y, x, r.random(), r.random(), r.choice(JUNK)))
    for y, x, kind, size, colour in sorted(spots):
        if kind < .2:
            k = 9 + int(size * 9)
            d.ellipse([x - k, y - k * 2 // 3, x + k, y + k * 2 // 3], fill="#26222e", outline=INK, width=3)
            d.ellipse([x - k // 2, y - k // 3, x + k // 2, y + k // 3], fill=fill, outline="#4a4458", width=2)
        elif kind < .4:
            k = 20 + int(size * 16)
            d.rectangle([x - k // 2, y - k // 2, x + k // 2, y + k // 2], fill="#8a5a3a", outline=INK, width=3)
            d.line([x - k // 2 + 3, y - k // 2 + 3, x + k // 2 - 3, y + k // 2 - 3], fill="#5a3a26", width=3)
        elif kind < .55:
            k, a = 18 + int(size * 22), r.choice((-1, 1)) * (4 + int(size * 10))
            d.line([x - k, y + a, x + k, y - a], fill=INK, width=11)
            d.line([x - k, y + a, x + k, y - a], fill="#5a6274", width=7)
        elif kind < .7:
            gear(d, x, y, 6 + int(size * 6), "#5a5468", fill)
        elif kind < .82:
            k = 6 + int(size * 4)
            d.rectangle([x - k // 2, y - k, x + k // 2, y + k], fill=colour, outline=INK, width=2)
        elif kind < .92:
            d.line([x - 9, y + 6, x + 3, y - 2], fill="#c9ccd6", width=3)
            d.ellipse([x + 1, y - 8, x + 11, y], fill="#e4e6ee", outline=INK, width=2)
        else:
            k = 5 + int(size * 4)
            d.polygon([(x, y - k), (x + k, y), (x, y + k), (x - k, y)],
                      fill=r.choice(("#ffd23f", "#7ff2e0")), outline=INK)
    pile.putalpha(ImageChops.multiply(pile.getchannel("A"), mask))
    edge = ImageDraw.Draw(pile)
    edge.line(outline, fill=INK, width=5)
    edge.line(outline, fill=rim, width=2)
    img.alpha_composite(pile)
    for y, x, kind, size, colour in spots[::7]:
        if kind >= .92:
            sparkle(img, x + 8, y - 10, 7, "#fff3c4")


def crate(img, x, y, w=96, open_=False):
    d = ImageDraw.Draw(img)
    d.rectangle([x, y, x + w, y + 64], fill="#8a5a3a", outline=INK, width=4)
    d.line([x + 4, y + 4, x + w - 4, y + 60], fill="#5a3a26", width=5)
    if open_:
        d.polygon([(x, y), (x - 16, y - 34), (x + w - 16, y - 34), (x + w, y)], fill="#a8714a", outline=INK)
        sparkle(img, x + w // 3, y - 12)
        sparkle(img, x + w * 2 // 3, y - 30, 7, "#7ff2e0")
    else:
        d.rectangle([x - 6, y - 12, x + w + 6, y], fill="#a8714a", outline=INK, width=3)


def letter(img, cx, cy):
    d = ImageDraw.Draw(img)
    d.rectangle([cx - 92, cy - 62, cx + 92, cy + 62], fill="#f4ecd4", outline=INK, width=4)
    for k, w in enumerate((140, 120, 134, 70)):
        d.line([cx - 70, cy - 36 + k * 22, cx - 70 + w, cy - 36 + k * 22], fill="#7a6a52", width=5)


def talk(img, who, lines):
    d = ImageDraw.Draw(img)
    d.rectangle([12, 356, 627, 470], fill="#f8f4e8", outline=INK, width=6)
    d.rectangle([22, 366, 617, 460], outline="#8a7a9a", width=2)
    if who:
        w = int(d.textlength(who, font=NAME)) + 34
        d.rectangle([26, 328, 26 + w, 364], fill="#2e1c4a", outline="#f8f4e8", width=3)
        d.text((43, 334), who, font=NAME, fill="#ffdb85")
    for k, line in enumerate(lines):
        d.text((40, 374 + k * 29), line, font=TEXT, fill=INK)
    d.polygon([(590, 440), (606, 440), (598, 451)], fill="#d0453a")


def fall():
    img = yard(("#05050f", "#0f0f2e", "#1c1846", "#33205c", "#45204a"), 5)
    d = ImageDraw.Draw(img)
    for k, c in enumerate(("#45204a", "#8c3763", "#e56f45", "#ffd079")):
        d.line([590 - k * 50, 4 + k * 28, 360 - k * 6, 130 + k * 4], fill=c, width=6 + k * 3)
    img.alpha_composite(bot(YOU, "beaten", scale=.45).rotate(35, Image.Resampling.NEAREST, expand=True), (262, 84))
    talk(img, None, ["Something falls out of the dark."])
    return img


def wake():
    img = yard(seed=9)
    place(img, bot(YOU, "beaten"), 200, 348)
    controller(img, 470, 252, 1.25)
    talk(img, "Handler", ["Easy now. I have the remote."])
    return img


def stand():
    img = yard(seed=9)
    place(img, bot(YOU), 220, 346)
    controller(img, 480, 270, .8)
    talk(img, "Handler", ["You walk. I steer.", "I think that is how we did it."])
    return img


def wobble():
    img = yard(seed=12)
    place(img, bot(YOU), 160, 346)
    place(img, bot(WOBBLE, mirror=True), 460, 346)
    d = ImageDraw.Draw(img)
    d.ellipse([500, 12, 612, 104], fill="#f8f4e8", outline=INK, width=4)
    bolt(img, 556, 48)
    talk(img, "Wobble", ["My golden bolt is gone!"])
    return img


def goal():
    img = yard(("#1c1846", "#5c2a66", "#bf4b55", "#f9a24d", "#ffd079"), 15)
    d = ImageDraw.Draw(img)
    d.polygon([(300, 316), (440, 130), (480, 150), (500, 120), (620, 316)], fill="#2e1534", outline="#a94a62")
    crown(img, 492, 112)
    bolt(img, 492, 56, .6)
    sparkle(img, 524, 48, 13)
    place(img, bot(YOU, scale=.6), 110, 340)
    place(img, bot(WOBBLE, scale=.6, mirror=True), 220, 340)
    talk(img, "Handler", ["The Queen keeps all that falls.", "Maybe she kept who you were."])
    return img


def clank_after():
    img = yard(seed=21)
    place(img, bot(YOU, "triumph"), 165, 346)
    place(img, bot(CLANK, "beaten", mirror=True), 465, 346)
    talk(img, "Clank", ["CLANK! Queen took it. CLANK!"])
    return img


def take_arm():
    img = yard(seed=21)
    place(img, bot(YOU_ARMED), 200, 346)
    place(img, bot(CLANK_LESS, "beaten", mirror=True, scale=.65), 505, 340)
    d = ImageDraw.Draw(img)
    d.ellipse([240, 70, 372, 262], outline="#7ff2e0", width=5)
    sparkle(img, 372, 82, 14, "#7ff2e0")
    talk(img, "Handler", ["Good. Take what you need.", "...Did we ask?"])
    return img


def zip_scene():
    img = yard(("#10243e", "#27507a", "#7a7a9a", "#f9a24d", "#ffd079"), 27)
    place(img, bot(YOU_ARMED), 165, 346)
    place(img, bot(ZIP, mirror=True), 465, 346)
    d = ImageDraw.Draw(img)
    d.rectangle([286, 150, 352, 192], fill="#f4ecd4", outline=INK, width=3)
    d.line([286, 150, 319, 176, 352, 150], fill=INK, width=3)
    talk(img, "Zip", ["Message for you!", "No name. Probably you."])
    return img


def queen():
    img = yard(("#1c0f24", "#45204a", "#8c3763", "#bf4b55", "#e56f45"), 33)
    crate(img, 40, 250)
    crate(img, 500, 262)
    place(img, bot(QUEEN), 320, 336)
    crown(img, 320, 82)
    bolt(img, 320, 24, .55)
    bath(img, 320, 252)
    talk(img, "Junk Queen", ["ALL SHINY THINGS ARE MINE!"])
    return img


def letter_scene():
    img = yard(("#10101f", "#27204a", "#45306a", "#6a4a7a", "#8c6a8a"), 33)
    place(img, bot(QUEEN, "beaten", scale=.75), 128, 340)
    place(img, bot(YOU_ARMED, scale=.75, mirror=True), 522, 340)
    letter(img, 320, 130)
    talk(img, "Handler", ["It says: keep them safe.", "We will come back and ask."])
    return img


def boxes():
    img = yard(("#33205c", "#8c3763", "#e56f45", "#f9a24d", "#ffe6a0"), 41)
    for x, y in ((214, 270), (430, 236), (528, 272)):
        crate(img, x, y, open_=True)
    place(img, bot(QUEEN, scale=.7), 340, 330)
    place(img, bot(WOBBLE, "triumph", scale=.7), 110, 344)
    bolt(img, 200, 120)
    sparkle(img, 236, 108, 14)
    talk(img, "Junk Queen", ["Nobody came. ...Open the boxes.", "Take the bolt to its owner."])
    return img


def twist():
    img = yard(("#05050f", "#0f0f2e", "#1c1846", "#27204a", "#33205c"), 47)
    arm = Image.open(sprites / layout["parts"]["arm_basic"]["views"]["front"]["idle"]["file"]).convert("RGBA")
    arm = arm.crop(arm.getchannel("A").point(lambda a: 255 if a > 200 else 0).getbbox())
    k = 310 / arm.height
    arm = arm.resize((int(arm.width * k), 310), Image.Resampling.NEAREST)
    img.alpha_composite(arm, (200 - arm.width // 2, 22))
    controller(img, 490, 292, .75, lit=False)
    talk(img, "Handler", ["Look at your hand.", "Where did the remote go?"])
    return img


def end():
    img = yard(seed=3)
    place(img, bot(YOU_ARMED, "triumph", scale=.75), 130, 440)
    place(img, bot(WOBBLE, "triumph", scale=.75, mirror=True), 510, 440)
    d = ImageDraw.Draw(img)
    d.text((320, 70), "THE END", font=BIG, fill="#fff0b8", anchor="mm", stroke_width=6, stroke_fill=INK)
    for k, line in enumerate(("Designer: Robert Dugger", "Engineers: Claude & Devin")):
        d.text((320, 132 + k * 32), line, font=NAME, fill="#b8f7ff", anchor="mm", stroke_width=3, stroke_fill=INK)
    return img


BOARD = [
    ("INTRO 1", fall), ("INTRO 2", wake), ("INTRO 3", stand), ("INTRO 4", wobble),
    ("INTRO 5  >  then FIGHT 1: Clank", goal), ("AFTER FIGHT 1", clank_after),
    ("AFTER FIGHT 1  (your new arm)", take_arm), ("then FIGHT 2: Zip  >  after", zip_scene),
    ("then FIGHT 3: the Queen  >  before", queen), ("ENDING 1", letter_scene),
    ("ENDING 2", boxes), ("ENDING 3  (the twist)", twist), ("ENDING 4", end),
]

frames = [(label, make()) for label, make in BOARD]
for n, (_, frame) in enumerate(frames, 1):
    frame.convert("RGB").save(out / f"scene-{n:02}.png")


def sheet(name, group):
    page = Image.new("RGB", (1300, ((len(group) + 1) // 2) * 520 + 10), "#101018")
    d = ImageDraw.Draw(page)
    for n, (label, frame) in enumerate(group):
        x, y = 5 + (n % 2) * 650, 10 + (n // 2) * 520
        d.text((x + 4, y), label, font=NAME, fill="#ffdb85")
        page.paste(frame.convert("RGB"), (x, y + 30))
    page.save(out / name, optimize=True)
    print(out / name, page.size)


sheet("storyboard-1-intro-and-fights.png", frames[:8])
sheet("storyboard-2-queen-and-ending.png", frames[8:])

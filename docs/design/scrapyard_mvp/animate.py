"""A moving mock-up of one fight: walk in, talk, fight screen, blows, knock out.
Uses storyboard.py's drawing helpers, the game's part pictures and shapes only.

    python animate.py <sprites folder> <output folder>
"""
import math
import random
import runpy
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sprites, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
here = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as scratch:
    sys.argv = ["storyboard.py", str(sprites), scratch]
    S = runpy.run_path(str(here / "storyboard.py"))

layout, yard, talk, sparkle = S["layout"], S["yard"], S["talk"], S["sparkle"]
YOU, CLANK, INK = S["YOU"], S["CLANK"], S["INK"]
F = lambda n: ImageFont.truetype(S["BOLD"], n)
HUGE, BANNER, MID, TAG, TINY = F(76), F(52), F(23), F(18), F(14)
rng = random.Random(4)
GROUND, LEFT, RIGHT = 336, 170, 470
BACK = yard(seed=21)


def fighter(parts, pose="idle", mirror=False, offsets=None, grey=(), flash=0.0, scale=.92):
    canvas = Image.new("RGBA", (440, 340))
    for slot in layout["draw_order"]:
        for pid in parts:
            if layout["parts"][pid]["slot"] != slot:
                continue
            worn = layout["parts"][pid]["views"]["front"][pose]
            art = Image.open(sprites / worn["file"]).convert("RGBA")
            if pid in grey:
                alpha = art.getchannel("A")
                art = art.convert("L").point(lambda v: v * 45 // 100).convert("RGBA")
                art.putalpha(alpha)
            dx, dy = (offsets or {}).get(pid, (0, 0))
            canvas.alpha_composite(art, (92 + worn["x"] + dx, 10 + worn["y"] + dy))
    if flash:
        white = Image.new("RGBA", canvas.size, (255, 255, 255, 255))
        white.putalpha(canvas.getchannel("A").point(lambda a: 255 if a > 120 else 0))
        canvas = Image.blend(canvas, Image.composite(white, canvas, white.getchannel("A")), flash)
    if mirror:
        canvas = canvas.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return canvas.resize((int(440 * scale), int(340 * scale)), Image.Resampling.NEAREST)


def stand(img, figure, cx, ground=GROUND, lift=0):
    shade = Image.new("RGBA", img.size)
    ImageDraw.Draw(shade).ellipse([cx - 80, ground - 9, cx + 80, ground + 9], fill=(10, 5, 16, 130))
    img.alpha_composite(shade)
    foot = int((layout["ground"] + 10) * figure.height / 340)
    img.alpha_composite(figure, (int(cx) - figure.width // 2, int(ground - foot - lift)))


def bar(d, x, who, hp, ghost, right=False, open_=False, blink=False):
    """One bar: the outer three quarters are armour, the last quarter is the core."""
    w, y = 272, 34
    d.text((x + (w if right else 0), 6), who, font=MID, fill="#fff0b8", anchor="ra" if right else "la",
           stroke_width=3, stroke_fill=INK)
    d.rectangle([x - 4, y - 4, x + w + 4, y + 22], fill="#f8f4e8", outline=INK, width=3)
    d.rectangle([x, y, x + w, y + 18], fill="#2a1530")

    def span(a, b, colour):
        if b <= a:
            return
        x0, x1 = (x + w * (1 - b / 100), x + w * (1 - a / 100)) if not right else (x + w * a / 100, x + w * b / 100)
        if not right:
            x0, x1 = x + w * (a / 100), x + w * (b / 100)
            x0, x1 = x + w - x1 + x, x + w - x0 + x
            x0, x1 = x + (w - w * b / 100), x + (w - w * a / 100)
        d.rectangle([x0, y + 1, x1, y + 17], fill=colour)

    span(0, ghost, "#ffffff")
    span(25, hp, "#ffd23f")
    span(0, min(hp, 25), "#ff5a4a" if (open_ and blink) else "#d0453a")
    mark = x + (w - w * .25 if not right else w * .25)
    d.line([mark, y - 2, mark, y + 20], fill=INK, width=3)


def pips(d, x, broken, right=False):
    for k, label in enumerate(("HD", "CH", "LA", "RA", "LL", "RL")):
        px = x + k * 46 if not right else x + 272 - (6 - k) * 46 + 4
        gone = label in broken
        d.rectangle([px, 62, px + 40, 80], fill="#4a3a4a" if gone else "#2e1c4a", outline="#f8f4e8", width=1)
        d.text((px + 20, 71), label, font=TINY, fill="#8a7a8a" if gone else "#b8f7ff", anchor="mm")
        if gone:
            d.line([px + 3, 65, px + 37, 77], fill="#d0453a", width=3)


# Columns are heights: HIGH, MID, LOW, then the two that protect you. Eight in one view.
CARDS = (("Headbutt", "HIGH"), ("Rake", "MID"), ("Kick", "LOW"), ("Block", "GUARD"),
         ("Piston Slam", "HIGH"), ("Bump", "MID"), ("Dash", "LOW"), ("Shore Up", "MEND"))
TONE = {"HIGH": "#d0453a", "MID": "#e8a91c", "LOW": "#4f9a4a", "GUARD": "#3a86c8", "MEND": "#3a86c8"}
MISSING = {"Piston Slam"}  # no right arm yet in the first fight


def cards(d, focus):
    for k, (name, tag) in enumerate(CARDS):
        x, y = 12 + (k % 4) * 155, 380 + (k // 4) * 48
        on, gone = k == focus, name in MISSING
        d.rectangle([x, y, x + 150, y + 43], fill="#4a3a4a" if gone else "#fff0b8" if on else "#f8f4e8",
                    outline="#d0453a" if on else INK, width=5 if on else 3)
        if gone:
            d.text((x + 75, y + 22), "- - -", font=TAG, fill="#8a7a8a", anchor="mm")
            continue
        d.rectangle([x + 5, y + 5, x + 13, y + 38], fill=TONE[tag])
        d.text((x + 81, y + 16), name, font=TAG, fill=INK, anchor="mm")
        d.text((x + 81, y + 33), tag, font=TINY, fill="#6a5a6a", anchor="mm")


def shield(d, cx, cy, big=False):
    r = 34 if big else 24
    d.polygon([(cx - r, cy - r), (cx + r, cy - r), (cx + r - 4, cy + r // 2), (cx, cy + r + 6),
               (cx - r + 4, cy + r // 2)], fill="#4aa8e0", outline="#f8f4e8")
    d.line([cx, cy - r + 6, cx, cy + r - 4], fill="#f8f4e8", width=4)


def burst(d, cx, cy, size, colour="#fff0b8"):
    pts = []
    for k in range(16):
        r = size if k % 2 == 0 else size * .45
        a = k * math.pi / 8
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    d.polygon(pts, fill=colour, outline="#d0453a")


def sparks(d, cx, cy, t):
    r = random.Random(11)
    for _ in range(18):
        a, v = r.random() * math.tau, 30 + r.random() * 70
        x, y = cx + math.cos(a) * v * t, cy + math.sin(a) * v * t + 60 * t * t
        d.rectangle([x, y, x + 5, y + 5], fill=r.choice(["#fff0b8", "#ffb35c", "#7ff2e0"]))


def banner(img, word, scale, colour="#fff0b8"):
    d = ImageDraw.Draw(img)
    h = int(54 * min(scale, 1))
    d.rectangle([0, 190 - h, 640, 190 + h], fill="#12081c")
    d.line([0, 190 - h, 640, 190 - h], fill="#ffd079", width=5)
    d.line([0, 190 + h, 640, 190 + h], fill="#ffd079", width=5)
    d.text((320 + int((1 - min(scale, 1)) * 500), 190), word, font=HUGE, fill=colour, anchor="mm",
           stroke_width=6, stroke_fill="#d0453a")


frames, times = [], []


def add(img, ms=80, shake=0):
    if shake:
        moved = BACK.copy()
        moved.paste(img, (rng.choice((-shake, shake)), rng.choice((-shake // 2, shake // 2))))
        img = moved
    frames.append(img.convert("RGB"))
    times.append(ms)


def scene(clank_x=RIGHT, walking=None, who=None, lines=None):
    img = BACK.copy()
    stand(img, fighter(YOU), LEFT)
    lift = abs(math.sin(walking * math.pi / 3)) * 14 if walking is not None else 0
    stand(img, fighter(CLANK, mirror=True), clank_x, lift=lift)
    if lines is not None:
        talk(img, who, lines)
    return img


# 1. Walk in from off screen.
add(scene(clank_x=820), 600)
for k in range(1, 19):
    add(scene(clank_x=820 - (820 - RIGHT) * k / 18, walking=k), 75)
add(scene(), 250)


# 2. The exchange, typed out.
def say(who, lines, hold):
    full = sum(len(x) for x in lines)
    for shown in range(0, full + 6, 6):
        left, part = shown, []
        for line in lines:
            part.append(line[:max(0, left)])
            left -= len(line)
        add(scene(who=who, lines=part), 60)
    add(scene(who=who, lines=lines), hold)


say("Clank", ["CLANK SAW THE BOLT.", "CLANK TELLS FOR A FIGHT."], 1400)
say("Handler", ["You could just tell us."], 1000)
say("Clank", ["THEN YOU WOULD LEAVE."], 1300)

# 3. FIGHT!
for k in range(1, 7):
    img = scene()
    banner(img, "FIGHT!", k / 6)
    add(img, 60)
add(frames[-1].convert("RGBA"), 700)


def arena(you=100, foe=100, yg=None, fg=None, focus=0, you_x=LEFT, foe_x=RIGHT, you_kw=None, foe_kw=None,
          foe_broken=(), guard=True, show_cards=True, note=None, open_=False, blink=False, foe_pose="idle"):
    img = BACK.copy()
    stand(img, fighter(YOU, **(you_kw or {})), you_x)
    stand(img, fighter(CLANK, pose=foe_pose, mirror=True, **(foe_kw or {})), foe_x)
    d = ImageDraw.Draw(img)
    bar(d, 14, "YOU", you, yg if yg is not None else you)
    bar(d, 354, "CLANK", foe, fg if fg is not None else foe, right=True, open_=open_, blink=blink)
    pips(d, 14, ())
    pips(d, 354, foe_broken, right=True)
    if guard:
        shield(d, 386, 150)
        d.text((386, 192), "guards HIGH", font=TINY, fill="#f8f4e8", anchor="mm", stroke_width=3, stroke_fill=INK)
    if show_cards:
        cards(d, focus)
    elif note:
        talk(img, None, [note])
    return img


# 4. Choose: the foe guards high, so the cursor moves off it and onto the jab.
for focus, ms in ((0, 900), (4, 350), (5, 350), (1, 900)):
    add(arena(focus=focus), ms)

# 5. Your jab: step in, the arm flies out, flash, shake, bar drains.
for k in (1, 2, 3):
    add(arena(you_x=LEFT + k * 40, you_kw={"offsets": {"arm_basic": (-14 * k, -4 * k)}}, show_cards=False,
              note="Rake!"), 60)
add(arena(you_x=LEFT + 130, you_kw={"offsets": {"arm_basic": (150, -30)}}, show_cards=False, note="Rake!"), 90)
for k in range(5):
    img = arena(foe=58, fg=100, you_x=LEFT + 120, foe_x=RIGHT + 24 - k * 4,
                you_kw={"offsets": {"arm_basic": (150 - 35 * k, -30 + 7 * k)}},
                foe_kw={"flash": .9 if k % 2 == 0 else 0}, show_cards=False, note="Rake!  It lands on the chest.")
    d = ImageDraw.Draw(img)
    burst(d, 430, 210, 56 - k * 8)
    d.text((500, 150 - k * 12), "-42", font=BANNER, fill="#fff0b8", anchor="mm", stroke_width=5, stroke_fill=INK)
    add(img, 80, shake=10 - k * 2 if k < 4 else 0)
for k in range(6):
    add(arena(foe=58, fg=100 - 7 * (k + 1), you_x=LEFT + 120 - 20 * (k + 1), show_cards=False,
              note="Rake!  It lands on the chest."), 60)

# 6. Clank swings; you block.
add(arena(foe=58, focus=3), 800)
for k in (1, 2, 3):
    add(arena(foe=58, foe_x=RIGHT + k * 14, foe_kw={"offsets": {"arm_pile": (k * 10, -14 * k)}}, guard=False,
              show_cards=False, note="Clank winds up..."), 140)
for k in range(5):
    img = arena(you=92, yg=100, foe=58, foe_x=RIGHT - 130 + k * 26,
                foe_kw={"offsets": {"arm_pile": (-110 + 22 * k, 10)}}, guard=False, show_cards=False,
                note="You block it!  Only a scratch.")
    d = ImageDraw.Draw(img)
    shield(d, 238, 190, big=True)
    burst(d, 262, 168, 38 - k * 6, "#b8f7ff")
    d.text((120, 150 - k * 10), "-8", font=MID, fill="#b8f7ff", anchor="mm", stroke_width=4, stroke_fill=INK)
    add(img, 90, shake=4 if k < 2 else 0)
add(arena(you=92, foe=58, guard=False, show_cards=False, note="You block it!  Only a scratch."), 500)

# 7. The chest breaks and the core shows.
add(arena(you=92, foe=58, focus=1), 600)
for k in range(8):
    img = arena(you=92, foe=24, fg=58 - 4 * k, you_x=LEFT + max(0, 120 - 22 * k),
                you_kw={"offsets": {"arm_basic": (max(0, 150 - 40 * k), -20 if k < 3 else 0)}},
                foe_kw={"grey": ("chest_heavy",), "flash": .9 if k in (0, 2) else 0}, foe_broken=("CH",),
                guard=False, show_cards=False, note="Chest broken!  The CORE is open!", open_=True,
                blink=k % 2 == 0)
    sparks(ImageDraw.Draw(img), 462, 190, (k + 1) / 8)
    add(img, 80, shake=8 if k < 3 else 0)
add(frames[-1].convert("RGBA"), 800)

# 8. Finishing blow and knock out.
add(arena(you=92, foe=24, focus=1, foe_kw={"grey": ("chest_heavy",)}, foe_broken=("CH",), guard=False,
          open_=True, blink=True), 700)
for k in range(5):
    img = arena(you=92, foe=0, fg=24 - 5 * k, you_x=LEFT + 130 - k * 20, foe_x=RIGHT + k * 14,
                you_kw={"offsets": {"arm_basic": (150 - 30 * k, -30 + 6 * k)}},
                foe_kw={"grey": ("chest_heavy",), "flash": 1 - k * .22}, foe_broken=("CH",), guard=False,
                show_cards=False, note="Rake!")
    burst(ImageDraw.Draw(img), 440, 200, 90 - k * 14)
    add(img, 90, shake=14 - k * 3 if k < 4 else 0)
for k in range(1, 7):
    img = arena(you=92, foe=0, you_kw={"pose": "triumph"}, foe_pose="beaten", foe_kw={"grey": ("chest_heavy",)},
                foe_broken=("CH",), guard=False, show_cards=False, note="CLANK sits down.")
    banner(img, "K.O.!", k / 6)
    add(img, 70)
add(frames[-1].convert("RGBA"), 2200)

still = arena(focus=1)
still.convert("RGB").save(out / "fight-screen.png", optimize=True)

sample = Image.new("RGB", (640 * 4, 480 * 2))
for n in range(8):
    sample.paste(frames[(len(frames) - 1) * n // 7], ((n % 4) * 640, (n // 4) * 480))
sample.resize((1280, 480)).save(out / "contact.png")
palette = sample.quantize(colors=200, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
gif = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
gif[0].save(out / "fight-mockup.gif", save_all=True, append_images=gif[1:], duration=times, loop=0, optimize=True)
print(len(frames), "frames", sum(times) / 1000, "seconds",
      round((out / "fight-mockup.gif").stat().st_size / 1e6, 2), "MB")

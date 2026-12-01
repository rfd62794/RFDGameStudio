"""Reusable fight-card and fight-motion previews."""

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

from .fonts import bold
from .motion import write_gif
from .scenes import SceneError
from .text import talk

HUGE = bold(76)
BANNER = bold(52)
MID = bold(23)
TAG = bold(18)
TINY = bold(14)
GROUND, LEFT, RIGHT = 336, 170, 470
TONE = {"HIGH": "#d0453a", "MID": "#e8a91c", "LOW": "#4f9a4a", "GUARD": "#3a86c8", "MEND": "#3a86c8"}
DEFAULT_CARDS = (
    ("Headbutt", "HIGH"),
    ("Rake", "MID"),
    ("Kick", "LOW"),
    ("Block", "GUARD"),
    ("Piston Slam", "HIGH"),
    ("Bump", "MID"),
    ("Dash", "LOW"),
    ("Shore Up", "MEND"),
)


def fighter(parts, renderer, pose="idle", mirror=False, offsets=None, grey=(), flash=0.0, scale=0.92):
    """Assemble a fighter with per-part offsets, grey broken parts and hit flash."""
    layout = renderer.layout
    canvas = Image.new("RGBA", (440, 340))
    for slot in layout["draw_order"]:
        for pid in parts:
            if pid not in layout.get("parts", {}):
                raise SceneError(f"unknown part {pid!r} in fight")
            part = layout["parts"][pid]
            if part["slot"] != slot:
                continue
            try:
                worn = part["views"]["front"][pose]
            except KeyError as error:
                raise SceneError(f"part {pid!r} has no front pose {pose!r}") from error
            path = renderer.sprites / worn["file"]
            if not path.exists():
                raise SceneError(f"part {pid!r} names missing sprite {path}")
            art = Image.open(path).convert("RGBA")
            if pid in grey:
                alpha = art.getchannel("A")
                art = art.convert("L").point(lambda value: value * 45 // 100).convert("RGBA")
                art.putalpha(alpha)
            dx, dy = (offsets or {}).get(pid, (0, 0))
            canvas.alpha_composite(art, (92 + worn["x"] + dx, 10 + worn["y"] + dy))
    if flash:
        white = Image.new("RGBA", canvas.size, (255, 255, 255, 255))
        white.putalpha(canvas.getchannel("A").point(lambda alpha: 255 if alpha > 120 else 0))
        canvas = Image.blend(canvas, Image.composite(white, canvas, white.getchannel("A")), flash)
    if mirror:
        canvas = canvas.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return canvas.resize((int(440 * scale), int(340 * scale)), Image.Resampling.NEAREST)


def stand(img, figure, layout, cx, ground=GROUND, lift=0):
    shade = Image.new("RGBA", img.size)
    ImageDraw.Draw(shade).ellipse([cx - 80, ground - 9, cx + 80, ground + 9], fill=(10, 5, 16, 130))
    img.alpha_composite(shade)
    foot = int((layout["ground"] + 10) * figure.height / 340)
    img.alpha_composite(figure, (int(cx) - figure.width // 2, int(ground - foot - lift)))


def bar(draw, x, who, hp, ghost, ink, right=False, open_=False, blink=False):
    """One health bar: armour on the outer three quarters, core on the last quarter."""
    w, y = 272, 34
    draw.text((x + (w if right else 0), 6), who, font=MID, fill="#fff0b8", anchor="ra" if right else "la", stroke_width=3, stroke_fill=ink)
    draw.rectangle([x - 4, y - 4, x + w + 4, y + 22], fill="#f8f4e8", outline=ink, width=3)
    draw.rectangle([x, y, x + w, y + 18], fill="#2a1530")

    def span(a, b, colour):
        if b <= a:
            return
        if right:
            x0, x1 = x + w * a / 100, x + w * b / 100
        else:
            x0, x1 = x + (w - w * b / 100), x + (w - w * a / 100)
        draw.rectangle([x0, y + 1, x1, y + 17], fill=colour)

    span(0, ghost, "#ffffff")
    span(25, hp, "#ffd23f")
    span(0, min(hp, 25), "#ff5a4a" if open_ and blink else "#d0453a")
    mark = x + (w - w * 0.25 if not right else w * 0.25)
    draw.line([mark, y - 2, mark, y + 20], fill=ink, width=3)


def pips(draw, x, broken, right=False):
    for k, label in enumerate(("HD", "CH", "LA", "RA", "LL", "RL")):
        px = x + k * 46 if not right else x + 272 - (6 - k) * 46 + 4
        gone = label in broken
        draw.rectangle([px, 62, px + 40, 80], fill="#4a3a4a" if gone else "#2e1c4a", outline="#f8f4e8", width=1)
        draw.text((px + 20, 71), label, font=TINY, fill="#8a7a8a" if gone else "#b8f7ff", anchor="mm")
        if gone:
            draw.line([px + 3, 65, px + 37, 77], fill="#d0453a", width=3)


def cards(draw, focus, moves=DEFAULT_CARDS, missing=(), ink="#1a0e22"):
    for k, (name, tag) in enumerate(moves):
        x, y = 12 + (k % 4) * 155, 380 + (k // 4) * 48
        on, gone = k == focus, name in missing
        draw.rectangle([x, y, x + 150, y + 43], fill="#4a3a4a" if gone else "#fff0b8" if on else "#f8f4e8", outline="#d0453a" if on else ink, width=5 if on else 3)
        if gone:
            draw.text((x + 75, y + 22), "- - -", font=TAG, fill="#8a7a8a", anchor="mm")
            continue
        draw.rectangle([x + 5, y + 5, x + 13, y + 38], fill=TONE[tag])
        draw.text((x + 81, y + 16), name, font=TAG, fill=ink, anchor="mm")
        draw.text((x + 81, y + 33), tag, font=TINY, fill="#6a5a6a", anchor="mm")


def shield(draw, cx, cy, big=False):
    radius = 34 if big else 24
    draw.polygon([(cx - radius, cy - radius), (cx + radius, cy - radius), (cx + radius - 4, cy + radius // 2), (cx, cy + radius + 6), (cx - radius + 4, cy + radius // 2)], fill="#4aa8e0", outline="#f8f4e8")
    draw.line([cx, cy - radius + 6, cx, cy + radius - 4], fill="#f8f4e8", width=4)


def burst(draw, cx, cy, size, colour="#fff0b8"):
    points = []
    for k in range(16):
        radius = size if k % 2 == 0 else size * 0.45
        angle = k * math.pi / 8
        points.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    draw.polygon(points, fill=colour, outline="#d0453a")


def sparks(draw, cx, cy, t):
    rng = random.Random(11)
    for _ in range(18):
        angle, speed = rng.random() * math.tau, 30 + rng.random() * 70
        x, y = cx + math.cos(angle) * speed * t, cy + math.sin(angle) * speed * t + 60 * t * t
        draw.rectangle([x, y, x + 5, y + 5], fill=rng.choice(["#fff0b8", "#ffb35c", "#7ff2e0"]))


def banner(img, word, scale, colour="#fff0b8", ink="#1a0e22"):
    draw = ImageDraw.Draw(img)
    height = int(54 * min(scale, 1))
    draw.rectangle([0, 190 - height, 640, 190 + height], fill="#12081c")
    draw.line([0, 190 - height, 640, 190 - height], fill="#ffd079", width=5)
    draw.line([0, 190 + height, 640, 190 + height], fill="#ffd079", width=5)
    draw.text((320 + int((1 - min(scale, 1)) * 500), 190), word, font=HUGE, fill=colour, anchor="mm", stroke_width=6, stroke_fill="#d0453a")


def fight_participants(data, fight_name):
    if fight_name not in data.get("actors", {}):
        raise SceneError(f"unknown actor {fight_name!r} in fight step")
    if "you" not in data.get("actors", {}):
        raise SceneError("fight steps need an actor named 'you'")
    return "you", fight_name


def first_slot_part(parts, layout, slot):
    for pid in parts:
        if layout.get("parts", {}).get(pid, {}).get("slot") == slot:
            return pid
    return None


def arena(data, renderer, fight_name, you=100, foe=100, yg=None, fg=None, focus=0, you_x=LEFT, foe_x=RIGHT, you_kw=None, foe_kw=None, foe_broken=(), guard=True, show_cards=True, note=None, open_=False, blink=False, foe_pose="idle"):
    you_name, foe_name = fight_participants(data, fight_name)
    you_parts = data["actors"][you_name].get("parts", [])
    foe_parts = data["actors"][foe_name].get("parts", [])
    backdrop = renderer.backdrop(data.get("_fight_backdrop", "yard"))
    img = backdrop.copy()
    stand(img, fighter(you_parts, renderer, **(you_kw or {})), renderer.layout, you_x)
    stand(img, fighter(foe_parts, renderer, pose=foe_pose, mirror=True, **(foe_kw or {})), renderer.layout, foe_x)
    ink = renderer.theme.get("ink", "#1a0e22")
    draw = ImageDraw.Draw(img)
    you_label = data["actors"][you_name].get("name") or "YOU"
    foe_label = data["actors"][foe_name].get("name") or foe_name.upper()
    bar(draw, 14, you_label, you, yg if yg is not None else you, ink)
    bar(draw, 354, foe_label, foe, fg if fg is not None else foe, ink, right=True, open_=open_, blink=blink)
    pips(draw, 14, ())
    pips(draw, 354, foe_broken, right=True)
    if guard:
        shield(draw, 386, 150)
        draw.text((386, 192), "guards HIGH", font=TINY, fill="#f8f4e8", anchor="mm", stroke_width=3, stroke_fill=ink)
    if show_cards:
        cards(draw, focus, ink=ink)
    elif note:
        talk(img, None, [note])
    return img


def render_fight_card(data, renderer, fight_name, out):
    img = arena(data, renderer, fight_name, focus=1)
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(out, optimize=True)
    return out


def fight_animation(data, renderer, fight_name, out):
    """Render a compact fight motion preview: entrance, choice, blow, block and K.O."""
    data = dict(data)
    step = next((item for item in data.get("story", []) if item.get("fight") == fight_name), None)
    if step is None:
        raise SceneError(f"unknown fight {fight_name!r}")
    data["_fight_backdrop"] = step.get("backdrop", "yard")
    you_name, foe_name = fight_participants(data, fight_name)
    you_parts = data["actors"][you_name].get("parts", [])
    foe_parts = data["actors"][foe_name].get("parts", [])
    you_arm = first_slot_part(you_parts, renderer.layout, "arm")
    foe_arm = first_slot_part(foe_parts, renderer.layout, "arm")
    rng = random.Random(4)
    frames, durations = [], []

    def add(img, ms=80, shake=0):
        if shake:
            moved = renderer.backdrop(data["_fight_backdrop"])
            moved.paste(img.convert("RGBA"), (rng.choice((-shake, shake)), rng.choice((-shake // 2, shake // 2))), img.convert("RGBA"))
            img = moved
        frames.append(img.convert("RGB"))
        durations.append(ms)

    def entrance(foe_x=RIGHT, walking=None):
        img = renderer.backdrop(data["_fight_backdrop"])
        stand(img, fighter(you_parts, renderer), renderer.layout, LEFT)
        lift = abs(math.sin(walking * math.pi / 3)) * 14 if walking is not None else 0
        stand(img, fighter(foe_parts, renderer, mirror=True), renderer.layout, foe_x, lift=lift)
        return img

    add(entrance(820), 350)
    for k in range(1, 13):
        add(entrance(820 - (820 - RIGHT) * k / 12, walking=k), 65)
    add(entrance(), 220)

    for k in range(1, 7):
        img = entrance()
        banner(img, "FIGHT!", k / 6)
        add(img, 60)

    for focus, ms in ((0, 500), (4, 220), (5, 220), (1, 500)):
        add(arena(data, renderer, fight_name, focus=focus), ms)

    for k in (1, 2, 3):
        offsets = {you_arm: (-14 * k, -4 * k)} if you_arm else {}
        add(arena(data, renderer, fight_name, you_x=LEFT + k * 40, you_kw={"offsets": offsets}, show_cards=False, note="Rake!"), 60)
    for k in range(5):
        offsets = {you_arm: (150 - 35 * k, -30 + 7 * k)} if you_arm else {}
        img = arena(data, renderer, fight_name, foe=58, fg=100, you_x=LEFT + 120, foe_x=RIGHT + 24 - k * 4, you_kw={"offsets": offsets}, foe_kw={"flash": 0.9 if k % 2 == 0 else 0}, show_cards=False, note="Rake!  It lands on the chest.")
        draw = ImageDraw.Draw(img)
        burst(draw, 430, 210, 56 - k * 8)
        draw.text((500, 150 - k * 12), "-42", font=BANNER, fill="#fff0b8", anchor="mm", stroke_width=5, stroke_fill=renderer.theme.get("ink", "#1a0e22"))
        add(img, 80, shake=10 - k * 2 if k < 4 else 0)

    add(arena(data, renderer, fight_name, foe=58, focus=3), 450)
    for k in range(5):
        offsets = {foe_arm: (-110 + 22 * k, 10)} if foe_arm else {}
        img = arena(data, renderer, fight_name, you=92, yg=100, foe=58, foe_x=RIGHT - 130 + k * 26, foe_kw={"offsets": offsets}, guard=False, show_cards=False, note="You block it!  Only a scratch.")
        draw = ImageDraw.Draw(img)
        shield(draw, 238, 190, big=True)
        burst(draw, 262, 168, 38 - k * 6, "#b8f7ff")
        add(img, 85, shake=4 if k < 2 else 0)

    for k in range(5):
        offsets = {you_arm: (150 - 30 * k, -30 + 6 * k)} if you_arm else {}
        img = arena(data, renderer, fight_name, you=92, foe=0, fg=24 - 5 * k, you_x=LEFT + 130 - k * 20, foe_x=RIGHT + k * 14, you_kw={"offsets": offsets}, foe_kw={"flash": 1 - k * 0.22}, guard=False, show_cards=False, note="Rake!")
        burst(ImageDraw.Draw(img), 440, 200, 90 - k * 14)
        add(img, 80, shake=14 - k * 3 if k < 4 else 0)
    for k in range(1, 7):
        img = arena(data, renderer, fight_name, you=92, foe=0, you_kw={"pose": "triumph"}, foe_pose="beaten", guard=False, show_cards=False, note=f"{data['actors'][foe_name].get('name', foe_name)} sits down.")
        banner(img, "K.O.!", k / 6)
        add(img, 70)
    add(frames[-1].convert("RGBA"), 1300)
    return write_gif(frames, durations, out)

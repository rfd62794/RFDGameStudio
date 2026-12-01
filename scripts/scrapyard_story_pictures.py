"""Render the Chimera Scrapyard short story as one RGBA backdrop per text box."""
import hashlib
import json
import math
import sys
from pathlib import Path

import yaml
from PIL import Image, ImageDraw, ImageFont

WIDTH, HEIGHT = 640, 480
GROUND = 346
INK = "#1a0e22"


def font(size):
    for path in (Path("C:/Windows/Fonts/consolab.ttf"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf")):
        if path.is_file():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


TEXT, NAME, SMALL, BIG = font(25), font(22), font(18), font(58)


def load_layout(sprites):
    return json.loads((sprites / "layout.json").read_text())


def bot(parts, layout, sprites, pose="idle", mirror=False, scale=1.0):
    canvas = Image.new("RGBA", (layout["canvas"]["width"], layout["canvas"]["height"]))
    for slot in layout["draw_order"]:
        for pid in parts:
            part = layout["parts"].get(pid)
            if not part or part["slot"] != slot:
                continue
            worn = part["views"]["front"].get(pose) or part["views"]["front"]["idle"]
            canvas.alpha_composite(Image.open(sprites / worn["file"]).convert("RGBA"), (worn["x"], worn["y"]))
    if mirror:
        canvas = canvas.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if scale != 1.0:
        canvas = canvas.resize((max(1, int(256 * scale)), max(1, int(320 * scale))), Image.Resampling.NEAREST)
    return canvas


def place(img, figure, cx, ground, layout):
    foot = int(layout["ground"] * figure.height / 320)
    shade = Image.new("RGBA", img.size)
    w = figure.width * 36 // 100
    ImageDraw.Draw(shade).ellipse([cx - w, ground - 9, cx + w, ground + 9], fill=(10, 5, 16, 130))
    img.alpha_composite(shade)
    img.alpha_composite(figure, (cx - figure.width // 2, ground - foot))


def talk(img, who, lines):
    d = ImageDraw.Draw(img)
    d.rectangle([12, 356, 627, 470], fill="#f8f4e8", outline=INK, width=6)
    d.rectangle([22, 366, 617, 460], outline="#8a7a9a", width=2)
    if who:
        w = int(d.textlength(who, font=NAME)) + 34
        d.rectangle([26, 328, 26 + w, 364], fill="#2e1c4a", outline="#f8f4e8", width=3)
        d.text((43, 334), who, font=NAME, fill="#ffdb85")
    for k, line in enumerate(lines[:3]):
        d.text((40, 374 + k * 29), line, font=TEXT, fill=INK)
    d.polygon([(590, 440), (606, 440), (598, 451)], fill="#d0453a")


def card(img, lines):
    d = ImageDraw.Draw(img)
    d.text((320, 70), lines[0], font=BIG, fill="#fff0b8", anchor="mm", stroke_width=6, stroke_fill=INK)
    for k, line in enumerate(lines[1:]):
        d.text((320, 132 + k * 32), line, font=NAME, fill="#b8f7ff", anchor="mm", stroke_width=3, stroke_fill=INK)


def dissolve(img, amount):
    bayer = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
    alpha = img.getchannel("A")
    px = alpha.load()
    for y in range(img.height):
        for x in range(img.width):
            if bayer[(y // 5) % 4][(x // 5) % 4] < amount * 16:
                px[x, y] = 0
    img.putalpha(alpha)
    return img


def prop_image(props_dir, places, name):
    return Image.open(props_dir / places[name]["file"]).convert("RGBA")


def put_prop(img, props_dir, places, name, dx=0, dy=0, dissolved=0.0, alpha=1.0):
    pic = prop_image(props_dir, places, name)
    if dissolved:
        pic = dissolve(pic, dissolved)
    if alpha < 1.0:
        channel = pic.getchannel("A").point(lambda a: int(a * alpha))
        pic.putalpha(channel)
    img.alpha_composite(pic, (int(places[name]["x"] + dx), int(places[name]["y"] + dy)))


def actor_parts(scene_data):
    return {who: list(row.get("parts", [])) for who, row in scene_data["actors"].items()}


def apply_effect(effect, parts):
    if not effect or "take_part" not in effect:
        return
    take = effect["take_part"]
    part, source, target = take["part"], take["from"], take["to"]
    if part in parts.get(source, []):
        parts[source].remove(part)
    if part not in parts.setdefault(target, []):
        parts[target].append(part)


def render_box(scene_data, layout, sprites, art, backdrop, stage, parts, box):
    img = Image.open(art / backdrop / "backdrop.png").convert("RGBA").resize((WIDTH, HEIGHT), Image.Resampling.NEAREST)
    props_dir = art / "props"
    places = json.loads((props_dir / "props.json").read_text())
    effect = box.get("effect")
    if effect == "flicker":
        put_prop(img, props_dir, places, "hand_dark")
        put_prop(img, props_dir, places, "controller", dissolved=0.22, alpha=0.82)
    elif effect == "dissolve":
        put_prop(img, props_dir, places, "hand_lit")
    elif effect == "flex":
        put_prop(img, props_dir, places, "hand_lit_curled")
    for item in stage:
        if "prop" in item:
            name = item["prop"]
            dx = 130 if item.get("at") == "held" and any(x.get("at") == "left" for x in stage if "who" in x) else 0
            if effect and name == "controller":
                continue
            if name == "controller":
                put_prop(img, props_dir, places, "hand_dark", dx=dx)
            put_prop(img, props_dir, places, name, dx=dx)
            continue
        who = item.get("who")
        if not who:
            continue
        cx = {"left": 170, "right": 470, "center": 320, "sky": 360}.get(item.get("at", "center"), 320)
        ground = 120 if item.get("at") == "sky" else GROUND
        pose = item.get("pose", "idle")
        scale = 0.45 if item.get("do") == "fall" else 1.0
        mirror = item.get("at") == "right"
        figure = bot(parts.get(who, []), layout, sprites, pose, mirror, scale)
        if item.get("do") == "fall":
            figure = figure.rotate(35, Image.Resampling.NEAREST, expand=True)
            img.alpha_composite(figure, (cx - figure.width // 2, 70))
        else:
            place(img, figure, cx, ground, layout)
        if "crown" in scene_data["actors"].get(who, {}).get("wears", []):
            put_prop(img, props_dir, places, "crown", dx=cx - 320, dy=45 if pose == "beaten" else 0)
    speaker = box.get("who")
    speaker_name = scene_data["actors"].get(speaker, {}).get("name", speaker) if speaker else None
    if effect in ("dissolve", "flex") and speaker == "handler":
        speaker_name = None
    if "card" in box:
        card(img, box["card"])
    else:
        talk(img, speaker_name, box.get("lines", []))
    return img


def lua_quote(text):
    return json.dumps(text, ensure_ascii=False)


def write_manifest(steps, path):
    lines = ["SCRAPYARD_STORY = {", "  steps = {"]
    for step in steps:
        if step["type"] == "picture":
            lines.append(
                "    { type = \"picture\", backdrop = %s, scene = %s, box = %d },"
                % (lua_quote(step["backdrop"]), lua_quote(step["scene"]), step["box"])
            )
        else:
            lines.append("    { type = \"fight\", fight = %s }," % lua_quote(step["fight"]))
    lines += ["  }", "}", ""]
    path.write_text("\n".join(lines), encoding="utf-8")


def render(scenes_path, sprites_dir, art_dir, out_dir, manifest_path):
    scene_data = yaml.safe_load(scenes_path.read_text(encoding="utf-8"))
    layout = load_layout(sprites_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    parts = actor_parts(scene_data)
    steps = []
    checksums = {}
    serial = 0
    for item in scene_data["story"]:
        if "fight" in item:
            steps.append({"type": "fight", "fight": item["fight"]})
            continue
        scene = item["scene"]
        backdrop = item.get("backdrop", "yard")
        stage = []
        for box in item["boxes"]:
            serial += 1
            if box.get("backdrop"):
                backdrop = box["backdrop"]
            if "stage" in box:
                stage = box["stage"]
            apply_effect(box.get("effect"), parts)
            name = f"story{serial:02d}"
            frame = render_box(scene_data, layout, sprites_dir, art_dir, backdrop, stage, parts, box)
            target_dir = out_dir / name
            target_dir.mkdir(exist_ok=True)
            target = target_dir / "backdrop.png"
            frame.save(target, optimize=True)
            checksums[f"{name}/backdrop.png"] = hashlib.sha256(target.read_bytes()).hexdigest()
            steps.append({"type": "picture", "backdrop": name, "scene": scene, "box": len([s for s in steps if s.get('scene') == scene]) + 1})
    write_manifest(steps, manifest_path)
    return steps, checksums


def main(argv):
    root = Path.cwd()
    scenes = root / "docs/design/scrapyard_mvp/scenes.yaml"
    sprites = root / "hosts/miyoo/sprites"
    art = root / "docs/design/scrapyard_mvp/art"
    out = sprites
    manifest = root / "games/chimera_scrapyard/story.lua"
    steps, checksums = render(scenes, sprites, art, out, manifest)
    sums_path = sprites / "story-checksums.json"
    sums_path.write_text(json.dumps(checksums, indent=1) + "\n", encoding="utf-8")
    print(f"rendered {sum(1 for s in steps if s['type'] == 'picture')} pictures, {sum(1 for s in steps if s['type'] == 'fight')} fights")


if __name__ == "__main__":
    main(sys.argv)

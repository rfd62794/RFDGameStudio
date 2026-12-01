"""Data-driven shape renderer for scene-kit art.

The renderer knows primitive shapes plus a small set of measured drawing
algorithms (sky, ridge, gear, controller and hand). Every value that makes one
backdrop or prop itself lives in YAML.
"""

import ast
import hashlib
import json
import random
from pathlib import Path

import yaml
from PIL import Image, ImageDraw

CANVAS = (640, 480)
LOW = (320, 240)


class ArtError(ValueError):
    """A YAML art file asks for something the renderer does not know."""


_ALLOWED_EXPRESSION = (
    ast.Expression,
    ast.BinOp,
    ast.UnaryOp,
    ast.IfExp,
    ast.Name,
    ast.Load,
    ast.Constant,
    ast.Add,
    ast.Sub,
    ast.Mult,
    ast.Div,
    ast.FloorDiv,
    ast.Mod,
    ast.Pow,
    ast.USub,
    ast.UAdd,
    ast.Compare,
    ast.Eq,
    ast.NotEq,
    ast.Lt,
    ast.LtE,
    ast.Gt,
    ast.GtE,
    ast.BoolOp,
    ast.And,
    ast.Or,
)


def _checked_expression(text, where):
    try:
        tree = ast.parse(text, mode="eval")
    except SyntaxError as error:
        raise ArtError(f"{where}: bad expression {text!r}") from error
    for node in ast.walk(tree):
        if not isinstance(node, _ALLOWED_EXPRESSION):
            raise ArtError(f"{where}: expression {text!r} uses {type(node).__name__}")
    return compile(tree, where, "eval")


def _evaluate(value, params, where):
    if isinstance(value, str):
        if value.startswith("#"):
            return value
        return eval(_checked_expression(value, where), {"__builtins__": {}}, dict(params))
    if isinstance(value, list):
        return [_evaluate(item, params, where) for item in value]
    if isinstance(value, tuple):
        return tuple(_evaluate(item, params, where) for item in value)
    if isinstance(value, dict):
        return {key: _evaluate(item, params, where) for key, item in value.items()}
    return value


def _colour(value, params, theme, where):
    if not isinstance(value, str):
        return value
    if value.startswith("#"):
        return value
    if value in theme:
        return theme[value]
    if value in params:
        return params[value]
    try:
        return eval(_checked_expression(value, where), {"__builtins__": {}}, dict(params))
    except (NameError, ArtError):
        return value


def _pairs(points):
    return [(point[0], point[1]) for point in points]


def _hex_rgb(colour):
    return tuple(int(colour[k:k + 2], 16) for k in (1, 3, 5))


def sky(draw, stops, seed, stars=60):
    """The quantized multi-stop sky and stars at 320x240, in prototype order."""
    for y in range(240):
        t = y / 239 * (len(stops) - 1)
        i = min(int(t), len(stops) - 2)
        a, b = (_hex_rgb(c) for c in stops[i:i + 2])
        draw.line([0, y, 319, y], fill=tuple(int((p + (q - p) * (t - i)) // 8 * 8) for p, q in zip(a, b)))
    r = random.Random(seed)
    for _ in range(stars):
        draw.point((r.randrange(320), r.randrange(90)), fill=r.choice(["#cfd8ff", "#8f9ad0", "#fff3c4"]))


def ridge(draw, base, colour, light, high, step, seed):
    """One jagged scrap ridge, in the same random-call order as the prototype."""
    r = random.Random(seed)
    pts, x = [(0, 240)], 0
    while x <= 340:
        y = base - r.randrange(0, high)
        pts += [(x, y), (x + step // 2, y + r.randrange(-3, 4))]
        draw.line([x, y, x + step // 2, y], fill=light)
        x += step
    draw.polygon(pts + [(340, 240)], fill=colour)


def gear(draw, cx, cy, r, colour, hole):
    for dx, dy in ((0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1)):
        k = 7 if dx and dy else 10
        tx, ty = cx + dx * (r + 3) * k // 10, cy + dy * (r + 3) * k // 10
        draw.rectangle([tx - 2, ty - 2, tx + 2, ty + 2], fill=colour)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=colour)
    draw.ellipse([cx - r // 3, cy - r // 3, cx + r // 3, cy + r // 3], fill=hole)


def speckles(draw, seed, count, y0, y1, colours, width=3):
    r = random.Random(seed)
    for _ in range(count):
        x, y = r.randrange(320), r.randrange(y0, y1)
        draw.rectangle([x, y, x + r.randrange(1, width + 1), y + 1], fill=r.choice(colours))


def controller(draw, cx, cy, s=1.0, lit=True, ink="#1a0e22"):
    """The measured controller shape used by the reveal props."""

    def box(x0, y0, x1, y1):
        return [cx + x0 * s, cy + y0 * s, cx + x1 * s, cy + y1 * s]

    body = "#8a93a8" if lit else "#4a4f5e"
    draw.rounded_rectangle(box(-80, -38, 80, 38), radius=int(24 * s), fill=body, outline=ink, width=4)
    for x in (-44, 44):
        draw.ellipse(box(x - 18, -20, x + 18, 16), fill="#3a3f52", outline=ink, width=3)
        draw.ellipse(box(x - 8, -24, x + 8, -8), fill="#d8dde8", outline=ink, width=2)
    draw.ellipse(box(-10, 6, 10, 26), fill="#d0453a", outline=ink, width=2)
    draw.line(box(-4, 10, 5, 21), fill="#ffb0a0", width=2)
    shard = "#7ff2e0" if lit else "#33605c"
    draw.polygon([(cx - 8 * s, cy - 8 * s), (cx + 3 * s, cy - 27 * s), (cx + 9 * s, cy - 4 * s)], fill=shard, outline=ink)
    if lit:
        for dx, dy in ((-22, -40), (24, -42), (0, -48)):
            draw.line([cx + dx * s * .6, cy + dy * s * .9, cx + dx * s, cy + dy * s * 1.2], fill="#7ff2e0", width=3)


def _limb(draw, points, width, fill, edge, joints, plate):
    for colour, w in ((edge, width + 10), (fill, width)):
        draw.line(points, fill=colour, width=w, joint="curve")
        for x, y in (points[0], points[-1]):
            draw.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=colour)
    if joints:
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            draw.line([x0 - width * .24, y0 - width * .06, x1 - width * .24, y1 - width * .06], fill="#d69a62",
                      width=max(4, width // 6))
        for x, y in points[1:-1]:
            r = width * .3
            draw.ellipse([x - r, y - r, x + r, y + r], fill=plate, outline=edge, width=3)


def hand(draw, lit, curl=0, ink="#1a0e22", shade="#140a1c"):
    """The measured jointed hand shape used by the reveal props."""
    body, dark, plate = ("#a8683c", "#7a4628", "#9a948a") if lit else (shade, shade, shade)
    edge = ink if lit else shade
    _limb(draw, [(404, 470), (366, 380), (338, 300)], 82, dark, edge, lit, plate)
    fingers = (
        [(282, 262), (206, 214), (190, 140 + curl), (214 + curl, 96 + curl * 2)],
        [(318, 244), (296, 150), (300, 86 + curl), (318, 46 + curl * 2)],
        [(364, 250), (420, 170), (432, 112 + curl), (410 - curl, 70 + curl * 2)],
    )
    for points in fingers:
        _limb(draw, points, 38, body, edge, lit, plate)
    _limb(draw, [(384, 300), (470, 258), (482 - curl, 198 + curl)], 42, body, edge, lit, plate)
    draw.ellipse([248, 212, 414, 336], fill=body, outline=edge, width=6)
    if lit:
        draw.rounded_rectangle([292, 244, 372, 304], radius=12, fill=plate, outline=ink, width=4)
        for x, y in ((304, 256), (360, 256), (304, 292), (360, 292)):
            draw.ellipse([x - 5, y - 5, x + 5, y + 5], fill=ink)
        draw.ellipse([320, 262, 344, 286], fill="#ff8a5a", outline=ink, width=3)
        tips = [f[-1] for f in fingers] + [(482 - curl, 198 + curl)]
        for (x, y), dx in zip(tips, (16, 4, -14, -10)):
            draw.polygon([(x - 14, y - 2), (x + dx * 2, y - 40), (x + 14, y + 4)], fill="#efe0a8", outline=ink)


def _draw_one(img, shape, params, groups, theme, where):
    kind = shape.get("type")
    if not kind:
        raise ArtError(f"{where}: shape without a type")
    if "when" in shape and not _evaluate(str(shape["when"]), params, where):
        return
    merged = dict(params)
    structural = {"type", "points", "box", "shapes", "name", "with", "when", "fill", "outline", "width", "radius", "joint"}
    for key, value in shape.items():
        if key not in structural:
            merged[key] = value
    local = dict(merged)
    for key, value in list(local.items()):
        if isinstance(value, str) and not value.startswith("#") and key not in {"fill", "outline", "colour", "light", "hole"}:
            local[key] = _evaluate(value, merged, where)
    draw = ImageDraw.Draw(img)

    if kind == "group":
        name = shape.get("name")
        if name not in groups:
            raise ArtError(f"{where}: unknown group {name!r}")
        group = groups[name]
        inner = dict(group.get("params", {}))
        overrides = {}
        for key, value in shape.get("with", {}).items():
            overrides[key] = _evaluate(value, merged, where) if isinstance(value, str) and not value.startswith("#") else value
        inner.update(overrides)
        for child in group.get("shapes", []):
            _draw_one(img, child, inner, groups, theme, f"{where}.{name}")
        return

    evaluated = {key: _evaluate(value, local, where) for key, value in shape.items() if key in {"points", "box"}}
    fill = _colour(shape.get("fill"), local, theme, where)
    outline = _colour(shape.get("outline"), local, theme, where)
    width = int(_evaluate(shape.get("width", 1), local, where))
    radius = _evaluate(shape.get("radius", 0), local, where)

    if kind == "rectangle":
        draw.rectangle(evaluated["box"], fill=fill, outline=outline, width=width)
    elif kind == "rounded_rectangle":
        draw.rounded_rectangle(evaluated["box"], radius=radius, fill=fill, outline=outline, width=width)
    elif kind == "ellipse":
        draw.ellipse(evaluated["box"], fill=fill, outline=outline, width=width)
    elif kind == "polygon":
        draw.polygon(_pairs(evaluated["points"]), fill=fill, outline=outline)
    elif kind == "line":
        draw.line(_pairs(evaluated["points"]), fill=fill, width=width, joint=shape.get("joint"))
    elif kind == "controller":
        controller(draw, local.get("cx", 320), local.get("cy", 218), local.get("s", 1.0), bool(local.get("lit", True)), theme.get("ink", "#1a0e22"))
    elif kind == "hand":
        hand(draw, bool(local.get("lit", True)), local.get("curl", 0), theme.get("ink", "#1a0e22"), theme.get("shade", "#140a1c"))
    else:
        raise ArtError(f"{where}: unknown shape type {kind!r}")


def render_prop(spec, groups, theme):
    img = Image.new("RGBA", CANVAS)
    for index, shape in enumerate(spec.get("layers", []), 1):
        _draw_one(img, shape, {}, groups, theme, f"prop layer {index}")
    return img


def render_backdrop(spec):
    low_size = tuple(spec.get("size", LOW))
    img = Image.new("RGB", low_size)
    draw = ImageDraw.Draw(img)
    for index, op in enumerate(spec.get("layers", []), 1):
        kind = op.get("type")
        where = f"backdrop layer {index}"
        if kind == "sky":
            sky(draw, op["stops"], op.get("seed", 0), op.get("stars", 60))
        elif kind == "ridge":
            ridge(draw, op["base"], op["colour"], op["light"], op["high"], op["step"], op["seed"])
        elif kind == "gear":
            gear(draw, op["cx"], op["cy"], op["r"], op["colour"], op["hole"])
        elif kind == "rectangle":
            draw.rectangle(op["box"], fill=op["fill"])
        elif kind == "speckles":
            speckles(draw, op["seed"], op["count"], op["y0"], op["y1"], op["colours"], op.get("width", 3))
        else:
            raise ArtError(f"{where}: unknown backdrop layer {kind!r}")
    return img.resize(tuple(spec.get("output", CANVAS)), Image.Resampling.NEAREST).convert("RGBA")


def load_art(path):
    data = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ArtError(f"{path}: expected a mapping")
    return data


def load_theme(path):
    if not path:
        return {}
    data = yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {}
    return data.get("colours", data)


def export_art(art_path, theme_path, out):
    data = load_art(art_path)
    theme = load_theme(theme_path)
    groups = data.get("groups", {})
    out = Path(out)
    (out / "props").mkdir(parents=True, exist_ok=True)

    for name in data.get("backdrops", {}):
        (out / name).mkdir(exist_ok=True)
    places = {}
    for name, spec in data.get("backdrops", {}).items():
        render_backdrop(spec).save(out / name / "backdrop.png", optimize=True)
    for name, spec in data.get("props", {}).items():
        img = render_prop(spec, groups, theme)
        box = img.getbbox()
        if box is None:
            raise ArtError(f"prop {name!r} draws nothing")
        img.crop(box).save(out / "props" / f"{name}.png", optimize=True)
        places[name] = {"file": f"{name}.png", "x": box[0], "y": box[1]}
    (out / "props" / "props.json").write_bytes((json.dumps(places, indent=1) + "\n").encode())

    sums = {}
    for path in sorted(out.rglob("*.png")):
        sums[path.relative_to(out).as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
    (out / "checksums.json").write_bytes((json.dumps(sums, indent=1) + "\n").encode())
    return sums

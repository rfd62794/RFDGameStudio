"""Scene data loading and still-frame rendering."""

import re
from pathlib import Path

import yaml
from PIL import Image, ImageDraw

from .art import load_art, load_theme, render_backdrop, render_prop
from .figures import FigureError, bot, load_layout, place
from .fonts import bold
from .text import talk, title_card


class SceneError(ValueError):
    """Scene data names something the renderer does not know."""


POSITIONS = {
    "left": (200, 346),
    "right": (460, 346),
    "center": (320, 336),
    "sky": (320, 170),
    "held": (470, 252),
}


def load_scenes(path):
    path = Path(path)
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("story"), list):
        raise SceneError(f"{path}: expected a scene file with a story list")
    return data


def _slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "scene"


def normalize_effect(effect):
    if isinstance(effect, str):
        return {effect: True}
    return effect or {}


class SceneRenderer:
    """Renders one scenes.yaml file with a sprites folder and an art YAML file."""

    def __init__(self, sprites, art_path, theme_path=None):
        self.sprites = Path(sprites)
        self.layout = load_layout(self.sprites)
        self.art_path = Path(art_path)
        self.art = load_art(self.art_path)
        self.theme = load_theme(theme_path)
        self.groups = self.art.get("groups", {})
        self._backdrops = {}
        self._props = {}

    def backdrop(self, name):
        if name not in self.art.get("backdrops", {}):
            raise SceneError(f"unknown backdrop {name!r} in {self.art_path}")
        if name not in self._backdrops:
            self._backdrops[name] = render_backdrop(self.art["backdrops"][name])
        return self._backdrops[name].copy()

    def prop(self, name):
        if name not in self.art.get("props", {}):
            raise SceneError(f"unknown prop {name!r} in {self.art_path}")
        if name not in self._props:
            self._props[name] = render_prop(self.art["props"][name], self.groups, self.theme)
        return self._props[name]

    def actor_parts(self, actors, actor):
        if actor not in actors:
            raise SceneError(f"unknown actor {actor!r}")
        return list(actors[actor].get("parts", []))

    def apply_effect(self, actors, effect):
        if not effect or "take_part" not in effect:
            return
        change = effect["take_part"]
        part, source, target = change.get("part"), change.get("from"), change.get("to")
        for actor in (source, target):
            if actor not in actors:
                raise SceneError(f"unknown actor {actor!r} in take_part effect")
        if part not in self.layout.get("parts", {}):
            raise SceneError(f"unknown part {part!r} in take_part effect")
        if part in actors[source].setdefault("parts", []):
            actors[source]["parts"].remove(part)
        if part not in actors[target].setdefault("parts", []):
            actors[target]["parts"].append(part)

    def _actor(self, img, actors, entry, x_offsets=None):
        who = entry.get("who")
        if who not in actors:
            raise SceneError(f"unknown actor {who!r} in a stage entry")
        at = entry.get("at", "center")
        if at not in POSITIONS:
            raise SceneError(f"actor {who!r} uses unknown position {at!r}")
        parts = list(actors[who].get("parts", []))
        pose = entry.get("pose", "idle")
        mirror = at == "right"
        scale = float(entry.get("scale", 1.0))
        try:
            figure = bot(parts, self.layout, self.sprites, pose=pose, mirror=mirror, scale=scale)
        except FigureError as error:
            raise SceneError(str(error)) from error
        cx, ground = POSITIONS[at]
        if x_offsets and who in x_offsets:
            cx += x_offsets[who]
        if at == "sky":
            turned = figure.transpose(Image.Transpose.FLIP_LEFT_RIGHT).rotate(35, Image.Resampling.NEAREST, expand=True)
            img.alpha_composite(turned, (262, 84))
            return
        place(img, figure, self.layout, cx, ground)

    def _prop(self, img, entry):
        name = entry.get("prop")
        at = entry.get("at", "center")
        if at not in POSITIONS:
            raise SceneError(f"prop {name!r} uses unknown position {at!r}")
        if name not in self.art.get("props", {}):
            raise SceneError(f"unknown prop {name!r} in {self.art_path}")
        spec = self.art["props"][name]
        staged = spec.get("stage", {}).get(at)
        if staged is not None:
            img.alpha_composite(render_prop(staged, self.groups, self.theme))
            return
        img.alpha_composite(self.prop(name))

    def effect_config(self, name, inline=None):
        config = dict(self.art.get("effects", {}).get(name, {}) or {})
        if isinstance(inline, dict):
            config.update(inline)
        return config

    def effect_prop(self, name, inline=None):
        return self.effect_config(name, inline).get("prop")

    def flex_props(self, effect):
        return list(self.effect_config("flex", effect).get("props", []))

    def render_box(self, data, step, box, stage, x_offsets=None):
        backdrop_name = box.get("backdrop") or step.get("backdrop") or "yard"
        img = self.backdrop(backdrop_name)
        actors = data.get("actors", {})
        effect = normalize_effect(box.get("effect"))
        self.apply_effect(actors, effect)
        working_stage = list(stage)
        if "flex" in effect:
            prop = self.effect_prop("flex", effect.get("flex"))
            if prop:
                working_stage = [entry for entry in working_stage if entry.get("prop") != prop]
        for entry in working_stage:
            if "who" in entry:
                self._actor(img, actors, entry, x_offsets)
            elif "prop" in entry:
                self._prop(img, entry)
            else:
                raise SceneError("a stage entry needs who or prop")
        if "flex" in effect:
            names = self.flex_props(effect.get("flex"))
            if names:
                img.alpha_composite(self.prop(names[-1]))
        if box.get("lines") is not None:
            speaker_id = box.get("who")
            if speaker_id is not None and speaker_id not in actors:
                raise SceneError(f"unknown actor {speaker_id!r} as speaker")
            speaker = actors[speaker_id].get("name", "") if speaker_id is not None else None
            talk(img, speaker, box.get("lines", []))
        if box.get("card"):
            title_card(img, box["card"])
        return img


def story_boxes(data):
    for step in data.get("story", []):
        if "scene" not in step:
            continue
        stage = []
        for index, box in enumerate(step.get("boxes", []), 1):
            if "stage" in box:
                stage = list(box["stage"])
            yield step, index, box, stage


def write_storyboard(data, renderer, out):
    """Write one PNG per text box and one labelled contact sheet."""
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    frames = []
    count = 0
    for step, index, box, stage in story_boxes(data):
        count += 1
        label = f"{step['scene']} box {index}"
        frame = renderer.render_box(data, step, box, stage)
        frame.convert("RGB").save(out / f"scene-{count:02}-{_slug(step['scene'])}-{index:02}.png", optimize=True)
        frames.append((label, frame))
    if not frames:
        raise SceneError("the story has no scene boxes")

    name_font = bold(22)
    rows = (len(frames) + 1) // 2
    page = Image.new("RGB", (1300, rows * 520 + 10), "#101018")
    draw = ImageDraw.Draw(page)
    for n, (label, frame) in enumerate(frames):
        x, y = 5 + (n % 2) * 650, 10 + (n // 2) * 520
        draw.text((x + 4, y), label, font=name_font, fill="#ffdb85")
        page.paste(frame.convert("RGB"), (x, y + 30))
    page.save(out / "contact-sheet.png", optimize=True)
    return len(frames), out / "contact-sheet.png"

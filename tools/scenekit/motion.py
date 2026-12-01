"""Small reusable motion helpers for scene-preview GIFs."""

from copy import deepcopy
from pathlib import Path

from PIL import Image

from .scenes import SceneError, normalize_effect


class MotionError(ValueError):
    """The scene or motion data cannot be rendered as requested."""


def typed_lines(lines, shown):
    """Return the visible prefix after shown letters, preserving line breaks."""
    left = shown
    out = []
    for line in lines:
        out.append(line[: max(0, left)])
        left -= len(line)
    return out


def write_gif(frames, durations, out):
    """Write RGBA/RGB frames through one shared adaptive palette."""
    if not frames:
        raise MotionError("a GIF needs at least one frame")
    rgb = [frame.convert("RGB") for frame in frames]
    palette = rgb[0].quantize(colors=200, method=Image.Quantize.MEDIANCUT)
    paletted = []
    for frame in rgb:
        paletted.append(frame.quantize(palette=palette, dither=Image.Dither.NONE))
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    paletted[0].save(out, save_all=True, append_images=paletted[1:], duration=durations, loop=0, optimize=True)
    return len(frames), out


def _render_partial(renderer, data, step, box, stage, shown):
    partial = dict(box)
    partial["lines"] = typed_lines(box.get("lines", []), shown)
    return renderer.render_box(data, step, partial, stage)


def _without_prop(stage, name):
    return [entry for entry in stage if entry.get("prop") != name]


def _effect_frames(renderer, data, step, box, stage):
    """Render the small named effects that do not need game-specific art."""
    effect = normalize_effect(box.get("effect"))
    frames, durations = [], []
    if "flicker" in effect:
        name = renderer.effect_prop("flicker", effect["flicker"])
        if name:
            lit = renderer.render_box(data, step, box, stage)
            dark = renderer.render_box(data, step, box, _without_prop(stage, name))
            frames.extend([lit, dark, lit, dark, lit])
            durations.extend([90, 90, 90, 90, 500])
    if "dissolve" in effect:
        name = renderer.effect_prop("dissolve", effect["dissolve"])
        if name:
            solid = renderer.render_box(data, step, box, stage)
            empty = renderer.render_box(data, step, box, _without_prop(stage, name))
            for n in range(8, -1, -1):
                frames.append(Image.blend(empty.convert("RGB"), solid.convert("RGB"), n / 8).convert("RGBA"))
                durations.append(70)
            frames[-1:] = [empty]
    if "flex" in effect:
        spec = effect["flex"]
        names = renderer.flex_props(spec)
        prop = renderer.effect_prop("flex", spec)
        if names:
            effectless = dict(box)
            effectless.pop("effect", None)
            effectless_stage = _without_prop(stage, prop) if prop else stage
            for n in range(6):
                frame = renderer.render_box(data, step, effectless, effectless_stage)
                frame.alpha_composite(renderer.prop(names[n % len(names)]))
                frames.append(frame)
                durations.append(110)
            frames.append(renderer.render_box(data, step, box, stage))
            durations.append(500)
    return frames, durations


def scene_gif(data, renderer, scene_name, out):
    """Render one scene's walk-ins, typed text, hold and simple named effects."""
    chosen = None
    for step in data.get("story", []):
        if step.get("scene") == scene_name:
            chosen = step
            break
    if chosen is None:
        raise SceneError(f"unknown scene {scene_name!r}")

    frames, durations = [], []
    stage = []
    for box in chosen.get("boxes", []):
        if "stage" in box:
            stage = list(box["stage"])
        walkers = [entry["who"] for entry in stage if entry.get("who") and entry.get("do") == "walk_in"]
        if walkers:
            for tick in range(0, 13):
                offsets = {who: int((1 - tick / 12) * 430) for who in walkers}
                moving = dict(box)
                moving["lines"] = []
                frame = renderer.render_box(data, step, moving, stage, x_offsets=offsets)
                frames.append(frame)
                durations.append(60)

        lines = box.get("lines", [])
        total = sum(len(line) for line in lines)
        if lines:
            for shown in range(0, total + 5, 5):
                frames.append(_render_partial(renderer, data, step, box, stage, shown))
                durations.append(60)
            frames.append(renderer.render_box(data, step, box, stage))
            durations.append(850)
        else:
            frames.append(renderer.render_box(data, step, box, stage))
            durations.append(500)

        effect_frames, effect_durations = _effect_frames(renderer, data, step, box, stage)
        frames.extend(effect_frames)
        durations.extend(effect_durations)
    return write_gif(frames, durations, out)

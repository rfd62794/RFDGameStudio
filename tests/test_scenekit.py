"""Tests for tools/scenekit.

Run with Pillow supplied at the command line, for example:
uv run --with pillow==11.3.0 pytest tests/test_scenekit.py
"""

import json
import sys
from copy import deepcopy
from pathlib import Path

import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from scenekit.art import export_art  # noqa: E402
from scenekit.fight import fight_animation, render_fight_card  # noqa: E402
from scenekit.frames import frames_to_gif, host_frame_order  # noqa: E402
from scenekit.motion import scene_gif  # noqa: E402
from scenekit.scenes import SceneError, SceneRenderer, load_scenes, story_boxes, write_storyboard  # noqa: E402

SCENES = ROOT / "docs/design/scrapyard_mvp/scenes.yaml"
SPRITES = ROOT / "hosts/miyoo/sprites"
ART = ROOT / "tools/scenekit/data/scrapyard_art.yaml"
THEME = ROOT / "tools/scenekit/data/theme.yaml"


@pytest.fixture(scope="module")
def renderer():
    return SceneRenderer(SPRITES, ART, THEME)


def scene_data():
    return load_scenes(SCENES)


def test_export_matches_checked_in_checksums(tmp_path):
    sums = export_art(ART, THEME, tmp_path / "art")
    checked_in = json.loads((ROOT / "docs/design/scrapyard_mvp/art/checksums.json").read_text(encoding="utf-8"))
    assert sums == checked_in
    assert (tmp_path / "art/props/props.json").exists()


def test_every_storyboard_box_renders(tmp_path, renderer):
    data = scene_data()
    expected = sum(1 for _ in story_boxes(data))
    count, contact = write_storyboard(data, renderer, tmp_path / "storyboard")
    assert count == expected
    assert count > 0
    assert contact.exists() and contact.stat().st_size > 1000
    frames = sorted((tmp_path / "storyboard").glob("scene-*.png"))
    assert len(frames) == expected
    for path in frames:
        with Image.open(path) as image:
            assert image.size == (640, 480)


def test_fight_card_and_animation_run(tmp_path, renderer):
    data = scene_data()
    card = render_fight_card(data, renderer, "clank", tmp_path / "fight-card.png")
    assert card.exists() and card.stat().st_size > 1000
    count, gif = fight_animation(data, renderer, "clank", tmp_path / "fight.gif")
    assert count >= 40
    assert gif.exists() and gif.stat().st_size > 1000
    with Image.open(gif) as image:
        assert image.size == (640, 480)
        assert image.n_frames > 10


def test_scene_gif_runs_scalar_reveal_effects(tmp_path, renderer):
    data = scene_data()
    count, gif = scene_gif(data, renderer, "reveal", tmp_path / "reveal.gif")
    assert count > 20
    assert gif.exists() and gif.stat().st_size > 1000
    with Image.open(gif) as image:
        assert image.size == (640, 480)
        assert image.n_frames > 10


def test_unknown_actor_part_and_prop_errors_are_clear(tmp_path, renderer):
    data = scene_data()
    step = {"scene": "test", "backdrop": "yard"}

    bad_actor = {"lines": [], "stage": [{"who": "missing", "at": "left"}]}
    with pytest.raises(SceneError, match="unknown actor 'missing'"):
        renderer.render_box(data, step, bad_actor, bad_actor["stage"])

    part_data = deepcopy(data)
    part_data["actors"]["you"]["parts"] = ["missing_part"]
    bad_part = {"lines": [], "stage": [{"who": "you", "at": "left"}]}
    with pytest.raises(SceneError, match="unknown part 'missing_part'"):
        renderer.render_box(part_data, step, bad_part, bad_part["stage"])

    bad_prop = {"lines": [], "stage": [{"prop": "missing_prop", "at": "center"}]}
    with pytest.raises(SceneError, match="unknown prop 'missing_prop'"):
        renderer.render_box(data, step, bad_prop, bad_prop["stage"])


def test_host_frames_are_ordered_with_reveal_frames_before_their_step(tmp_path):
    colours = {
        "step-00.png": (255, 0, 0),
        "anim-00-0.png": (0, 255, 0),
        "anim-00-1.png": (0, 0, 255),
        "step-01.png": (255, 255, 0),
        "anim-01-0.png": (255, 0, 255),
    }
    for name in ("step-00.png", "anim-00-1.png", "step-01.png", "anim-00-0.png", "anim-01-0.png"):
        Image.new("RGB", (8, 8), colours[name]).save(tmp_path / name)
    ordered = [path.name for path in host_frame_order(tmp_path)]
    assert ordered == ["anim-00-0.png", "anim-00-1.png", "step-00.png", "anim-01-0.png", "step-01.png"]
    count, gif = frames_to_gif(tmp_path, tmp_path / "joined.gif", ms=20)
    assert count == 5
    assert gif.exists() and gif.stat().st_size > 0


def test_yaml_only_example_backdrop_exports_without_being_in_a_game(tmp_path):
    example = ROOT / "tools/scenekit/data/example_backdrop.yaml"
    sums = export_art(example, THEME, tmp_path / "example")
    assert list(sums) == ["example_depot/backdrop.png"]
    assert (tmp_path / "example/example_depot/backdrop.png").exists()
    game_text = []
    games = ROOT / "games"
    if games.exists():
        for path in games.rglob("*"):
            if path.suffix in {".yaml", ".yml", ".json", ".lua", ".ts", ".tsx"} and path.is_file():
                game_text.append(path.read_text(encoding="utf-8", errors="ignore"))
    assert not any("example_depot" in text for text in game_text)

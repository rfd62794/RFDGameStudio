"""The picture story: its pictures, the script they are drawn from and the screen
that shows them agree."""

import hashlib
import importlib.util
import itertools
import json
import struct

import pytest
import yaml

from tests.test_miyoo_scrapyard_screen import REPO, Screen

pytestmark = pytest.mark.chimera_scrapyard

HOST = REPO / "hosts" / "miyoo"
SPRITES = HOST / "sprites"


def _art():
    spec = importlib.util.spec_from_file_location("story_art", HOST / "scripts" / "story_art.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


ART = _art()
PAGES = ART.pages(yaml.safe_load(ART.SCRIPT.read_text(encoding="utf-8")))
# How many pictures each scene has, in the script's order.
SCENES = [len(list(group)) for _, group in itertools.groupby(PAGES, key=lambda page: page["scene"])]


def _story(**kwargs):
    s = Screen("lua54", at="title", **kwargs)
    s.press("confirm", "confirm")  # PRESS START, New game
    assert s.mode == "story"
    return s


def test_each_page_has_its_picture_and_there_are_no_others():
    wanted = [ART.folder(n) for n in range(1, len(PAGES) + 1)]
    assert sorted(path.name for path in SPRITES.glob("story_*")) == wanted
    approved = json.loads((SPRITES / "approved.json").read_text(encoding="utf-8"))["sprites"]
    for name in wanted:
        data = (SPRITES / name / "backdrop.png").read_bytes()
        # The header: width, height, 8 bits a channel, colour with alpha.
        assert struct.unpack(">IIBB", data[16:26]) == (640, 480, 8, 6), name
        assert approved[f"{name}/backdrop.png"] == hashlib.sha256(data).hexdigest(), name


@pytest.mark.parametrize("runtime", ["lua54", "default"])
def test_a_goes_through_every_picture_in_order_and_ends_on_the_title(runtime):
    s = Screen(runtime, at="title")
    s.press("confirm", "confirm")
    for number in range(1, len(PAGES) + 1):
        view = s.view()
        assert view.backdrop == ART.folder(number)
        assert view.hold and view.start and view.battle is None
        s.press("confirm")
    assert s.mode == "title" and s.run("return s.page") == 1
    assert s.view().backdrop == "title" and not s.view().hold


def test_start_goes_to_the_end_of_the_scene_and_from_there_to_the_next():
    ends = list(itertools.accumulate(SCENES))
    for first, end, count in zip([1] + [end + 1 for end in ends], ends, SCENES):
        # From anywhere before a scene's last picture, START lands on that one.
        for page in range(first, end):
            s = _story()
            s.run(f"s.page = {page}")
            s.press("start")
            assert s.run("return s.page") == end, (page, count)
        # From the last picture it goes on, and past the story's last to the title.
        s = _story()
        s.run(f"s.page = {end}")
        s.press("start")
        if end == len(PAGES):
            assert s.mode == "title"
        else:
            assert s.mode == "story" and s.run("return s.page") == end + 1


def test_other_buttons_leave_the_picture_where_it_is():
    s = _story()
    s.press("cancel", "select", "focus_left", "focus_right", "focus_up", "focus_down", "tab_prev", "tab_next")
    assert s.mode == "story" and s.run("return s.page") == 1


def test_the_new_arm_changes_sides_once_clank_is_beaten():
    scenes = {}
    for page in PAGES:
        scenes.setdefault(page["scene"], []).append(page)
    before, taking = scenes["after_clank"]
    assert "arm_pile" in before["parts"]["clank"] and "arm_pile" not in before["parts"]["you"]
    for page in [taking, *scenes["meet_zip"], *scenes["ending"]]:
        assert "arm_pile" in page["parts"]["you"] and "arm_pile" not in page["parts"]["clank"]


def test_the_reveal_keeps_the_words_while_the_controller_goes_and_drops_the_name():
    reveal = [page for page in PAGES if page["scene"] == "reveal"]
    assert [page["reveal"] for page in reveal] == [(0, 0), *ART.DISSOLVE, *ART.FLEX]
    assert [page["name"] for page in reveal] == ["Handler"] * 5 + [None] * 2
    assert len({tuple(page["lines"]) for page in reveal[1:5]}) == 1


def test_the_end_card_gives_the_scripts_credits():
    assert PAGES[-1]["card"] == ["THE END", "Designer: Robert Dugger", "Engineers: Claude & Devin"]

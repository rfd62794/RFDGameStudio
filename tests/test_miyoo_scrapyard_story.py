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
SCENE_NAMES = [scene for scene, _ in itertools.groupby(PAGES, key=lambda page: page["scene"])]
FIGHT_AFTER = {"meet_clank": "clank", "meet_zip": "zip", "meet_queen": "queen"}
ENTRIES = []
_page = 1
for _scene, _count in zip(SCENE_NAMES, SCENES):
    ENTRIES.append({"kind": "scene", "scene": _scene, "first": _page, "last": _page + _count - 1})
    _page += _count
    if _scene in FIGHT_AFTER:
        ENTRIES.append({"kind": "fight", "fight": FIGHT_AFTER[_scene]})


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
def test_a_goes_through_every_picture_and_the_three_fixed_fights(runtime):
    s = Screen(runtime, at="title")
    s.press("confirm", "confirm")
    fights = []
    for number in range(1, len(PAGES) + 1):
        while s.mode != "story":
            fights.append((s.run("return s.run.story.fight"), s.view().battle.theirs.owner))
            s.win()
        view = s.view()
        assert view.backdrop == ART.folder(number)
        assert view.hold and view.start and view.battle is None
        assert s.run("return s.run.story.page") == number
        s.press("confirm")
    assert fights == [("clank", "Clank"), ("zip", "Zip"), ("queen", "Junk Queen")]
    assert s.mode == "title" and s.run("return s.page") == 1
    assert s.run("return s.run.story.done")
    assert s.view().backdrop == "title" and not s.view().hold


def test_start_skips_the_rest_of_the_scene():
    scenes = [row for row in ENTRIES if row["kind"] == "scene"]
    for index, row in enumerate(scenes):
        entry = ENTRIES[ENTRIES.index(row) + 1] if ENTRIES.index(row) + 1 < len(ENTRIES) else None
        for page in range(row["first"], row["last"] + 1):
            s = _story()
            s.run(f"s.page = {page}")
            s.press("start")
            if entry is None:
                assert s.mode == "title"
            elif entry["kind"] == "fight":
                assert s.mode in ("talk", "menu"), (page, row["scene"])
                assert s.run("return s.run.story.fight") == entry["fight"]
            else:
                assert s.mode == "story" and s.run("return s.page") == entry["first"], (page, row["scene"])


def test_other_buttons_leave_the_picture_where_it_is():
    s = _story()
    s.press("cancel", "select", "focus_left", "focus_right", "focus_up", "focus_down", "tab_prev", "tab_next")
    assert s.mode == "story" and s.run("return s.page") == 1


def _first_fight():
    s = _story()
    for _ in range(8):
        s.press("confirm")
    assert s.mode in ("talk", "menu")
    assert s.run("return s.run.story.fight") == "clank"
    return s


def test_the_first_fixed_fight_opens_with_one_hint_and_clanks_parts():
    s = _first_fight()
    assert s.mode == "talk" and s.speaker == "Handler"
    assert s.message == "Break CHEST, then hit CORE."
    assert s.view().battle.theirs.owner == "Clank"
    parts = {slot: s.run(f"return s.run.foe.parts.{slot}.id") for slot in
             ("head", "chest", "left_arm", "right_arm", "left_leg", "right_leg")}
    assert parts == {
        "head": "head_iron", "chest": "chest_heavy",
        "left_arm": "arm_grab", "right_arm": "arm_pile",
        "left_leg": "leg_stomp", "right_leg": "leg_sprint",
    }
    assert s.run("return s.run.player.parts.right_arm.is_destroyed")
    assert s.run("return s.record.collected.arm_pile") is None
    assert s.hear() == ["Break CHEST, then hit CORE."]
    assert s.mode == "menu"


def test_beating_clank_gives_the_whole_pile_driver_and_plays_the_next_scene():
    s = _first_fight()
    s.win()
    assert s.mode == "story" and s.run("return s.page") == 9
    assert s.view().backdrop == ART.folder(9)
    assert s.run("return s.run.player.parts.right_arm.id") == "arm_pile"
    assert s.run("return s.run.player.parts.right_arm.health == s.run.player.parts.right_arm.max_health")
    assert not s.run("return s.run.player.parts.right_arm.is_destroyed")
    assert s.run("return s.record.collected.arm_pile") is True


def test_a_lost_story_fight_offers_try_again_at_that_fight():
    s = _first_fight()
    s.hear()
    s.lose()
    assert s.mode == "lost"
    assert s.view().battle.message == "Good try! Try that fight again?"
    assert list(s.view().battle.panel["items"].values()) == ["Try again"]
    s.press("confirm")
    assert s.mode == "menu"
    assert s.run("return s.run.story.fight") == "clank"
    assert s.run("return s.run.phase") == "fight"
    assert s.view().battle.theirs.owner == "Clank"


def _continue(saved_run):
    s = Screen("lua54", at="title", saved={"run": saved_run})
    s.press("confirm", "confirm")
    return s


def test_continue_resumes_the_story_in_a_scene_and_in_a_fight():
    s = _story()
    s.press("confirm", "confirm")
    assert s.run("return s.page") == 3
    continued = _continue(s.view().save.run)
    assert continued.mode == "story" and continued.run("return s.page") == 3
    assert continued.view().backdrop == ART.folder(3)

    fight = _first_fight()
    continued = _continue(fight.view().save.run)
    assert continued.mode == "menu"
    assert continued.run("return s.run.story.fight") == "clank"
    assert continued.run("return s.run.phase") == "fight"
    assert continued.view().battle.theirs.owner == "Clank"


def test_continue_resumes_a_lost_story_fight_for_try_again():
    s = _first_fight()
    s.hear()
    s.lose()
    continued = _continue(s.view().save.run)
    assert continued.mode == "lost"
    assert continued.run("return s.run.story.fight") == "clank"
    continued.press("confirm")
    assert continued.mode == "menu" and continued.run("return s.run.phase") == "fight"
    assert continued.view().battle.theirs.owner == "Clank"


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

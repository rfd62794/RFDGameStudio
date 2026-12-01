"""The fixed picture-story path of Chimera Scrapyard on the Miyoo screen."""

import struct
from pathlib import Path

import pytest
import yaml
from PIL import Image, ImageDraw

from scripts.scrapyard_story_pictures import BIG, NAME, TEXT
from tests.test_miyoo_scrapyard_screen import Screen, SLOTS

pytestmark = pytest.mark.chimera_scrapyard

REPO = Path(__file__).parent.parent
SPRITES = REPO / "hosts" / "miyoo" / "sprites"


def _png_shape(path):
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    width, height, depth, kind = struct.unpack(">IIBB", data[16:26])
    return width, height, depth, kind


def _new_story(seed=7):
    s = Screen(seed=seed, at="title")
    for _ in range(8):
        if s.mode == "story":
            return s
        s.press("confirm")
    raise AssertionError(f"never reached the story: {s.mode}")


def _read_until_story(s, most=300):
    modes = {s.mode}
    for _ in range(most):
        if s.mode == "story":
            return modes
        if s.mode == "lost":
            raise AssertionError("the cheated win was lost")
        s.press("confirm")
        modes.add(s.mode)
    raise AssertionError(f"never returned to the story: {s.mode}")


def test_thirty_rgba_pictures_and_three_fixed_fights_are_generated():
    story = Screen(at="title").run("return SCRAPYARD_STORY.steps")
    steps = list(story.values())
    pictures = [step for step in steps if step.type == "picture"]
    fights = [step.fight for step in steps if step.type == "fight"]
    assert len(pictures) == 30
    assert fights == ["clank", "zip", "queen"]
    assert len({step.backdrop for step in pictures}) == 30
    for step in pictures:
        path = SPRITES / step.backdrop / "backdrop.png"
        assert path.is_file(), step.backdrop
        assert _png_shape(path) == (640, 480, 8, 6)


def test_every_baked_story_line_fits_the_picture_text_box():
    scenes = yaml.safe_load((REPO / "docs/design/scrapyard_mvp/scenes.yaml").read_text(encoding="utf-8"))
    draw = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    for item in scenes["story"]:
        for box in item.get("boxes", []):
            if "card" in box:
                assert all(draw.textlength(line, font=BIG if line == box["card"][0] else NAME) <= 560 for line in box["card"])
                continue
            assert len(box.get("lines", [])) <= 3
            for line in box.get("lines", []):
                assert draw.textlength(line, font=TEXT) <= 520, line


def test_new_game_shows_the_pictures_a_advances_and_start_skips_one_scene():
    s = _new_story()
    assert s.view().backdrop == "story01"
    assert s.view().hold is True
    assert s.view().start is True
    s.press("confirm")
    assert s.mode == "story" and s.view().backdrop == "story02"
    s.press("start")
    assert s.mode == "story" and s.view().backdrop == "story06"
    s.press("start")
    assert s.mode == "menu"
    assert s.run("return s.run.phase") == "fight"
    assert s.run("return s.story.fight") == "clank"


def test_the_first_fixed_fight_is_clank_and_the_right_arm_starts_down():
    s = _new_story()
    s.press("start", "start")
    assert s.run("return s.run.foe.story_fight") == "clank"
    expected = {
        "head": "head_iron",
        "chest": "chest_heavy",
        "left_arm": "arm_grab",
        "right_arm": "arm_pile",
        "left_leg": "leg_stomp",
        "right_leg": "leg_sprint",
    }
    for slot, part in expected.items():
        assert s.run(f"return s.run.foe.parts.{slot}.id") == part
    assert s.run("return s.run.player.parts.right_arm.health") == 0
    assert s.run("return s.run.player.parts.right_arm.is_destroyed") is True
    assert s.run(
        """for _, move in ipairs(list_moves(s.run, 'player')) do
          if move.id == 'piston_slam' then return move.usable end
        end
        return nil"""
    ) is False


def test_zip_and_queen_are_the_named_fixed_fights_in_their_full_sets():
    for which, owner, prefix in (("zip", "Zip 3/4", "Quicksilver_"), ("queen", "Junk Queen 4/4", "Trueflame_")):
        s = _new_story()
        s.run(
            f"""local result = story_fight(s.run, '{which}')
            s.run = result.state
            s.mode = 'menu'"""
        )
        assert s.view().battle.theirs.owner == owner
        for slot in SLOTS:
            assert s.run(f"return s.run.foe.parts.{slot}.id") == prefix + slot


def test_the_fixed_fights_stay_gentle_on_seeds_that_once_were_losses():
    for seed, which, fight_no in ((19, "zip", 2), (30, "zip", 2), (12, "queen", 3), (23, "queen", 3)):
        s = _new_story(seed=seed)
        s.run(
            f"""s.run.fight_no = {fight_no - 1}
            local result = story_fight(s.run, '{which}')
            s.run = result.state
            s.story.fight = '{which}'
            s.mode = 'menu'
            s.cursor, s.chosen, s.pick = 1, 1, 1"""
        )
        for _ in range(500):
            if s.run("return s.run.phase") in ("won", "lost"):
                break
            s.press("confirm")
        assert s.run("return s.run.phase") == "won"


def test_a_story_win_mends_the_arm_and_goes_to_the_next_picture_without_camp():
    s = _new_story()
    s.press("start", "start")
    s.run(
        """s.run.foe.parts.chest.health = 1
        s.run.foe.core = 1"""
    )
    modes = _read_until_story(s)
    assert "camp" not in modes and "salvage" not in modes and "ladders" not in modes
    assert s.view().backdrop == "story09"
    assert s.run("return s.run.player.parts.right_arm.health") > 0
    assert s.run("return s.run.player.parts.right_arm.is_destroyed") is False
    assert s.run("return s.run.phase") == "idle"


def test_continue_on_a_picture_after_a_win_does_not_skip_it():
    s = _new_story()
    s.press("start", "start")
    s.run(
        """s.run.foe.parts.chest.health = 1
        s.run.foe.core = 1"""
    )
    _read_until_story(s)
    assert s.view().backdrop == "story09"
    saved = {"run": s.run("return s.save.run"), "record": s.run("return s.save.record")}
    again = Screen(seed=99, at="title", saved=saved)
    again.press("confirm", "confirm")
    assert again.mode == "story"
    assert again.view().backdrop == "story09"


def test_continue_resumes_a_picture_and_a_fixed_fight_where_they_stood():
    s = _new_story()
    s.press("confirm", "confirm")
    saved = {"run": s.run("return s.save.run"), "record": s.run("return s.save.record")}
    again = Screen(seed=99, at="title", saved=saved)
    again.press("confirm", "confirm")
    assert again.mode == "story"
    assert again.run("return s.story.at") == 3
    assert again.view().backdrop == "story03"

    s.press("start", "start")
    assert s.mode == "menu" and s.run("return s.run.phase") == "fight"
    saved = {"run": s.run("return s.save.run"), "record": s.run("return s.save.record")}
    again = Screen(seed=99, at="title", saved=saved)
    again.press("confirm", "confirm")
    assert again.mode == "menu"
    assert again.run("return s.run.phase") == "fight"
    assert again.run("return s.run.foe.story_fight") == "clank"
    assert again.run("return s.run.player.parts.right_arm.health") == 0


def test_a_new_story_does_not_erase_the_arm_pile_from_the_lasting_record():
    s = _new_story()
    s.run("s.record.collected.arm_pile = true")
    s.press("home", "focus_up", "confirm", "focus_right", "confirm")
    assert s.mode == "story"
    assert s.run("return s.record.collected.arm_pile") is True


def test_pressing_only_a_finishes_the_story_and_shows_the_end():
    s = Screen(seed=17, at="title")
    backdrops = []
    for _ in range(600):
        if s.mode == "title" and s.run("return s.story and s.story.done"):
            break
        if s.mode == "story":
            backdrops.append(s.view().backdrop)
        s.press("confirm")
    assert s.mode == "title"
    assert "story30" in backdrops
    assert s.run("return s.run.wins") == 3
    assert s.run("return s.run.player.parts.right_arm.health") > 0


def test_continue_after_clank_is_won_still_mends_the_arm():
    s = _new_story()
    s.press("start", "start")
    s.run(
        """s.run.foe.parts.chest.health = 1
        s.run.foe.core = 1"""
    )
    for _ in range(200):
        if s.run("return s.run.phase") == "won":
            break
        s.press("confirm")
    assert s.run("return s.run.phase") == "won"
    saved = {"run": s.run("return s.save.run"), "record": s.run("return s.save.record")}
    again = Screen(seed=99, at="title", saved=saved)
    again.press("confirm", "confirm")
    assert again.mode == "story"
    assert again.view().backdrop == "story09"
    assert again.run("return s.run.player.parts.right_arm.health") > 0


def test_a_frozen_old_ladder_save_resumes_on_the_ladder_path():
    fixtures = Path(__file__).parent / "fixtures" / "save" / "scrapyard"
    saved = {
        "run": (fixtures / "run" / "v1.save").read_text(encoding="utf-8"),
        "record": (fixtures / "record" / "v1.save").read_text(encoding="utf-8"),
    }
    s = Screen(seed=99, at="title", saved=saved)
    s.press("confirm", "confirm")
    assert s.run("return s.story") is None
    assert s.run("return s.run.ladder.zone_id") == "rust_yard"
    assert s.mode in ("salvage", "camp")


def test_a_run_save_without_story_fields_still_reads():
    s = _new_story()
    old = s.run(
        """return Framework.save.pack(1, {
          run = s.run, entry = s.entry, cleared = s.cleared,
          said = s.said, last = s.last })"""
    )
    assert s.run(f"return (SCRAPYARD_SAVE.unpack_run([==[{old}]==]))") is True

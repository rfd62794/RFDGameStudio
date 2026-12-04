"""The picture story: its pictures, the script they are drawn from and the screen
that shows them agree."""

import hashlib
import importlib.util
import itertools
import json
import struct

import pytest
import yaml

from tests.test_miyoo_scrapyard_screen import REPO, SLOTS, Screen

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
LABELS = {
    step["scene"]: (step["title"], step["chapter"])
    for step in yaml.safe_load(ART.SCRIPT.read_text(encoding="utf-8"))["story"]
    if "scene" in step
}
ENTRIES = []
_page = 1
for _scene, _count in zip(SCENE_NAMES, SCENES):
    ENTRIES.append({"kind": "scene", "scene": _scene, "title": LABELS[_scene][0], "chapter": LABELS[_scene][1],
                    "first": _page, "last": _page + _count - 1})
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


def _to_fight(foe):
    """Plays the story from its start, winning each fixed fight on the way,
    until `foe`'s fight is open with its opening words still unread."""
    s = _story()
    for _ in range(300):
        if s.mode in ("talk", "menu") and s.run("return s.run.story.fight") == foe:
            return s
        if s.mode == "story":
            s.press("confirm")
        elif s.mode in ("talk", "menu") and s.run("return s.run.phase") == "fight":
            s.win()
        else:
            s.press("confirm")
    raise AssertionError(f"{foe} never opened: {s.mode}")


def _foe_parts(s):
    return {slot: s.run(f"return s.run.foe.parts.{slot}.id") for slot in SLOTS}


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
    s.force_loss()
    assert s.mode == "lost"
    assert s.view().battle.message == "Good try! Try that fight again?"
    assert list(s.view().battle.panel["items"].values()) == ["Try again"]
    s.press("confirm")
    # Every begin of a fight opens on its comparison card.
    assert s.mode == "card"
    s.press("confirm")
    assert s.mode == "menu"
    assert s.run("return s.run.story.fight") == "clank"
    assert s.run("return s.run.phase") == "fight"
    assert s.view().battle.theirs.owner == "Clank"


def test_quitting_a_story_fight_saves_it_and_continue_resumes_clank():
    s = _first_fight()
    s.hear()
    assert s.mode == "menu"
    s.press("focus_right", "focus_right", "focus_right", "confirm", "confirm")
    assert s.mode == "title" and s.run("return s.page") == 2
    saved = {"run": s.run("return s.save.run"), "record": s.run("return s.save.record")}
    again = Screen("lua54", seed=99, at="title", saved=saved)
    again.press("confirm", "confirm")
    assert again.mode == "menu"
    assert again.run("return s.run.story.fight") == "clank"
    assert again.run("return s.run.phase") == "fight"
    assert again.view().battle.theirs.owner == "Clank"


def test_the_missing_right_arm_is_never_drawn_but_clanks_own_is():
    s = _first_fight()
    s.hear()
    assert s.mode == "menu"
    # The broken stand-in the rules keep in the slot is a placeholder, not a
    # part the robot wears: the figure is drawn without it.
    mine = s.view().battle.mine.figure
    ids = list(mine.parts.values())
    assert "arm_pile" not in ids
    assert len(ids) == len(SLOTS) - 1
    assert len(list(mine.names.values())) == len(ids)
    # Clank's own pile driver is a real part of his and is drawn.
    theirs = s.view().battle.theirs.figure
    assert "arm_pile" in list(theirs.parts.values())
    assert len(list(theirs.parts.values())) == len(SLOTS)
    # No pip counts the arm that is not there; Clank's six all show.
    assert [pip.label for pip in s.view().battle.mine.pips.values()] == ["HD", "CH", "LA", "LL", "RL"]
    assert [pip.label for pip in s.view().battle.theirs.pips.values()] == ["HD", "CH", "LA", "RA", "LL", "RL"]
    # The fight list offers nothing of the missing arm: no Piston Slam row,
    # broken or otherwise.
    s.press("confirm")
    assert s.mode == "list"
    cells = list(s.view().battle.panel.cells.values())
    assert all("Piston Slam" != c.title for c in cells)
    assert all("BROKEN" not in (c.detail or "") for c in cells)
    s.press("cancel")
    # Looked at closely, no arm and no pile driver health is listed either,
    # and the health that is listed sits by its own part's name.
    s.press("select")
    names = list(s.view().figure.names.values())
    assert len(names) == len(SLOTS) - 1
    assert all("Pile Driver" not in name for name in names)
    assert any(name.startswith("Scrap Arm ") for name in names)
    s.press("tab_next")
    theirs_names = list(s.view().figure.names.values())
    assert len(theirs_names) == len(SLOTS)
    assert any(name.startswith("Pile Driver ") for name in theirs_names)


def test_beating_clank_draws_the_taken_arm_from_the_next_fight_on():
    s = _to_fight("zip")
    s.hear()
    assert s.mode == "menu"
    ids = list(s.view().battle.mine.figure.parts.values())
    assert "arm_pile" in ids
    assert len(ids) == len(SLOTS)
    # The pip and the move come back with the arm.
    assert [pip.label for pip in s.view().battle.mine.pips.values()] == ["HD", "CH", "LA", "RA", "LL", "RL"]
    s.press("confirm")
    cells = list(s.view().battle.panel.cells.values())
    assert any(c.title == "Piston Slam" for c in cells)
    s.press("cancel")
    s.press("select")
    names = list(s.view().figure.names.values())
    assert len(names) == len(SLOTS)
    assert any(name.startswith("Pile Driver ") for name in names)


def _patch_rows(s):
    """The (row, detail) lines of the open Patch target list, cycled once."""
    rows = []
    for _ in range(len(SLOTS) + 2):
        items = list(s.view().battle.panel["items"].values())
        if any(items[0] == row for row, _ in rows):
            break
        rows.append((items[0], items[1] if len(items) > 1 else ""))
        s.press("focus_down")
    return rows


def test_the_missing_right_arm_has_no_repair_row_until_the_arm_is_taken():
    s = _first_fight()
    s.hear()
    assert s.mode == "menu"
    # Another part is hurt, so Patch has something to fix.
    s.run("s.run.player.parts.head.health = 1")
    s.open_action("Patch", skills=True)
    assert s.mode == "targets"
    rows = _patch_rows(s)
    # One row a part that is there, and the arm that is not is none of them:
    # no R ARM row, and nothing names the pile driver or says broken of it.
    assert len(rows) == len(SLOTS) - 1
    assert all("R ARM" not in row for row, _ in rows)
    assert all("Pile Driver" not in detail and "broken" not in detail for _, detail in rows)
    assert any(row == "Patch > your HEAD" for row, _ in rows)
    # The row the aim sits on is the row a confirm acts on: sailed round to the
    # head's row, A is the head's heal and nothing else's.
    while list(s.view().battle.panel["items"].values())[0] != "Patch > your HEAD":
        s.press("focus_down")
    s.press("confirm")
    said = s.read_events()
    assert any(line.startswith("Your HEAD heals") for line in said), said
    assert not any(line.startswith("Your R ARM") or "R ARM heals" in line for line in said), said
    # The taken arm's repair row comes back with it.
    z = _to_fight("zip")
    z.hear()
    z.run("s.run.player.parts.head.health = 1")
    z.open_action("Patch", skills=True)
    zip_rows = _patch_rows(z)
    assert len(zip_rows) == len(SLOTS)
    assert any(row == "Patch > your R ARM" for row, _ in zip_rows)


def test_the_zip_fight_opens_on_zip_with_the_fixed_quicksilver_parts():
    s = _to_fight("zip")
    assert s.view().battle.theirs.owner == "Zip"
    assert _foe_parts(s) == {slot: f"Quicksilver_{slot}" for slot in SLOTS}
    assert s.run("return s.run.story.fight") == "zip"
    assert s.run("return s.run.phase") == "fight"
    # Only the first fixed fight is hinted: Zip's opening says nothing.
    assert s.mode == "menu"


def test_the_queen_fight_opens_on_the_junk_queen_with_the_fixed_trueflame_parts():
    s = _to_fight("queen")
    assert s.view().battle.theirs.owner == "Junk Queen"
    assert _foe_parts(s) == {slot: f"Trueflame_{slot}" for slot in SLOTS}
    assert s.run("return s.run.story.fight") == "queen"
    assert s.run("return s.run.phase") == "fight"
    assert s.mode == "menu"


def test_a_story_fight_retried_and_won_gives_the_arm_and_plays_on():
    s = _first_fight()
    s.hear()
    s.force_loss()
    assert s.mode == "lost"
    s.press("confirm")  # Try again, to the card first
    assert s.mode == "card"
    s.press("confirm")
    assert s.mode == "menu"
    assert s.run("return s.run.story.fight") == "clank"
    assert s.run("return s.run.phase") == "fight"
    s.win()
    assert s.mode == "story" and s.run("return s.page") == 9
    assert s.view().backdrop == ART.folder(9)
    assert s.run("return s.run.player.parts.right_arm.id") == "arm_pile"
    assert s.run("return s.run.player.parts.right_arm.health == s.run.player.parts.right_arm.max_health")
    assert s.run("return s.record.collected.arm_pile") is True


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
    s.force_loss()
    continued = _continue(s.view().save.run)
    assert continued.mode == "lost"
    assert continued.run("return s.run.story.fight") == "clank"
    continued.press("confirm")
    assert continued.mode == "card"
    continued.press("confirm")
    assert continued.mode == "menu" and continued.run("return s.run.phase") == "fight"
    assert continued.view().battle.theirs.owner == "Clank"


def test_continue_with_the_story_done_shows_the_end_card_and_lets_go():
    s = _story()
    for number in range(1, len(PAGES) + 1):
        while s.mode != "story":
            s.win()
        s.press("confirm")
    assert s.mode == "title"
    assert s.run("return s.run.story.done")
    continued = _continue(s.view().save.run)
    assert continued.mode == "story"
    assert continued.run("return s.page") == len(PAGES)
    assert continued.view().backdrop == ART.folder(len(PAGES))
    # The end card read once more, then the title as the story is over.
    continued.press("confirm")
    assert continued.mode == "title" and continued.run("return s.page") == 1
    assert continued.run("return s.run.story.done")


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


def _path_script():
    spec = importlib.util.spec_from_file_location(
        "scrapyard_story_path", REPO / "scripts" / "scrapyard_story_path.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


PATH_SCRIPT = _path_script()


def _scenes():
    return yaml.safe_load(ART.SCRIPT.read_text(encoding="utf-8"))


def test_story_path_lua_is_what_the_script_writes_from_scenes_yaml():
    assert PATH_SCRIPT.main(["--check"]) == 0
    text = PATH_SCRIPT.STORY_PATH_LUA.read_text(encoding="utf-8")
    assert text.startswith("-- games/chimera_scrapyard/story_path.lua")
    assert "GENERATED by scripts/scrapyard_story_path.py; do not edit." in text.splitlines()[0]


def test_a_stale_story_path_file_fails_the_check(tmp_path, monkeypatch, capsys):
    stale = tmp_path / "story_path.lua"
    stale.write_text(PATH_SCRIPT.STORY_PATH_LUA.read_text(encoding="utf-8").replace("last = 5", "last = 4"),
                     encoding="utf-8")
    monkeypatch.setattr(PATH_SCRIPT, "STORY_PATH_LUA", stale)
    assert PATH_SCRIPT.main(["--check"]) == 1
    assert "story_path.lua is stale" in capsys.readouterr().err
    monkeypatch.setattr(PATH_SCRIPT, "STORY_PATH_LUA", tmp_path / "missing.lua")
    assert PATH_SCRIPT.main(["--check"]) == 1


def test_the_screen_loads_the_path_and_holds_no_copy_of_it():
    screen = (REPO / "hosts" / "miyoo" / "screens" / "chimera_scrapyard.lua").read_text(encoding="utf-8")
    assert "SCENE_PICTURES" not in screen
    assert "STORY_PATH" in screen
    systems = yaml.safe_load((REPO / "games" / "chimera_scrapyard" / "systems.yaml").read_text(encoding="utf-8"))
    assert "story_path.lua" in systems["lua_files"]


def test_the_loaded_path_is_the_scripts_scenes_fights_and_picture_count():
    s = Screen("lua54", at="title")
    loaded = s.lua.globals().STORY_PATH
    assert loaded.pages == len(PAGES)
    steps = [dict(step) for step in loaded.steps.values()]
    assert steps == ENTRIES


def test_every_fight_in_the_path_is_one_the_rules_know():
    fights = [step["fight"] for step in PATH_SCRIPT.path(_scenes())["steps"] if step["kind"] == "fight"]
    assert fights == ["clank", "zip", "queen"]
    s = Screen("lua54", at="title")
    for foe in fights:
        assert s.run(f"return story_fight(story_run(1), '{foe}').state.phase") == "fight"
    assert PATH_SCRIPT.known_fights() == {
        foe for foe in (*fights, "wobble", "handler")
        if s.run(f"return story_fight(story_run(1), '{foe}').state.phase") == "fight"
    }


def test_a_fight_the_content_does_not_know_is_refused():
    script = _scenes()
    next(step for step in script["story"] if step.get("fight") == "zip")["fight"] = "wobble"
    with pytest.raises(ValueError, match="wobble"):
        PATH_SCRIPT.path(script)
    s = Screen("lua54", at="title")
    assert s.run("return story_fight(story_run(1), 'wobble').events[1].type") == "invalid"


def test_editing_a_scene_count_in_a_temporary_script_changes_the_path():
    script = _scenes()
    before = PATH_SCRIPT.path(script)
    scene = next(step for step in script["story"] if step.get("scene") == "meet_zip")
    scene["boxes"].append(dict(scene["boxes"][-1]))
    after = PATH_SCRIPT.path(script)
    assert after["pages"] == before["pages"] + 1
    changed = [(a, b) for a, b in zip(after["steps"], before["steps"]) if a != b]
    assert changed[0][0]["scene"] == "meet_zip" and changed[0][0]["last"] == changed[0][1]["last"] + 1
    # Every scene after it moves on by one picture; the fights stay where they were.
    for later, earlier in zip(after["steps"][5:], before["steps"][5:]):
        if later["kind"] == "scene":
            assert (later["first"], later["last"]) == (earlier["first"] + 1, earlier["last"] + 1)
        else:
            assert later == earlier
    text = PATH_SCRIPT.render(script)
    assert text != PATH_SCRIPT.STORY_PATH_LUA.read_text(encoding="utf-8")
    s = Screen("lua54", at="title")
    s.lua.execute(text)
    assert s.lua.globals().STORY_PATH.pages == len(PAGES) + 1


def test_every_scene_has_a_title_and_chapter_the_gallery_menu_can_show():
    for scene, (title, chapter) in LABELS.items():
        assert title and chapter and len(title) <= 18 and len(chapter) <= 18, scene
    script = _scenes()
    del next(step for step in script["story"] if step.get("scene") == "meet_zip")["title"]
    with pytest.raises(ValueError, match="meet_zip needs a title"):
        PATH_SCRIPT.path(script)
    script = _scenes()
    next(step for step in script["story"] if step.get("scene") == "reveal")["chapter"] = "A" * 19
    with pytest.raises(ValueError, match="reveal needs a chapter"):
        PATH_SCRIPT.path(script)

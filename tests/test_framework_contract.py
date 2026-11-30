"""The contract suite, run on every template and shown to fail when it should."""

import re
import shutil

import pytest

from studio.contract import CHECKS, check_game, scan_host_calls
from studio.framework_runtime import Source, available_backends
from studio.new_game import TEMPLATES, create_game

pytestmark = pytest.mark.shared


@pytest.fixture
def make_game(tmp_path):
    def make(template="battle", game_id="probe"):
        create_game(game_id, template, tmp_path / "games")
        return tmp_path / "games", tmp_path / "games" / game_id
    return make


@pytest.mark.parametrize("template", TEMPLATES)
def test_template_passes_contract_on_every_runtime(make_game, template):
    games, _ = make_game(template)
    report = check_game("probe", games)
    assert report.ok, "\n".join(report.lines())
    assert set(report.outputs) == set(available_backends())
    assert "lua53" in report.outputs and "lua54" in report.outputs


@pytest.mark.parametrize("template", TEMPLATES)
def test_replay_visits_screens_and_ends_the_game_or_menu(make_game, template):
    games, _ = make_game(template)
    out = check_game("probe", games, ["lua53"]).outputs["lua53"]
    layouts = {f["view"]["layout"] for f in out["frames"]}
    assert len(layouts) >= 2
    assert out["save"] == {"roundtrip": True, "resumed_equal": True, "corrupt_rejected": True, "newer_rejected": True}


def test_runtimes_agree_byte_for_byte(make_game):
    games, _ = make_game("run")
    report = check_game("probe", games)
    outs = {b: report.outputs[b] for b in report.outputs}
    first = next(iter(outs.values()))
    assert all(o == first for o in outs.values())


def test_syntax_error_names_file_and_line(make_game):
    games, game = make_game()
    with open(game / "logic.lua", "a") as fh:
        fh.write("\nx = = 1\n")
    report = check_game("probe", games, ["lua53"])
    assert any(re.search(r"probe/logic\.lua:\d+: ", e) for e in report.errors["loads"])


def test_yaml_error_names_file_and_line(make_game):
    games, game = make_game()
    (game / "data.yaml").write_text("game: [oops\n")
    report = check_game("probe", games, ["lua53"])
    assert any(e.startswith("data.yaml:") for e in report.errors["loads"])


def test_missing_data_field_is_a_schema_error(make_game):
    games, game = make_game()
    text = (game / "data.yaml").read_text().replace("studio: RFD IT Services", "")
    (game / "data.yaml").write_text(text)
    assert any("game.studio" in e for e in check_game("probe", games, ["lua53"]).errors["loads"])


def test_host_call_in_rules_is_caught(make_game):
    games, game = make_game()
    text = (game / "logic.lua").read_text().replace("s.turn = s.turn + 1", "s.turn = s.turn + 1 + (os.time() * 0)")
    (game / "logic.lua").write_text(text)
    report = check_game("probe", games, ["lua53"])
    assert any("os" in e or "clock" in e for e in report.errors["no_host_calls"])


def test_scan_ignores_comments_and_strings():
    src = Source("x.lua", '-- os.time() is banned\nlocal s = "io.write and print(1)"\n--[[ math.random ]]\nlocal t = 1\n')
    assert scan_host_calls([src]) == []
    bad = Source("y.lua", "local a = math.random(1, 6)\nlocal b = 2\nprint(a)")
    found = scan_host_calls([bad])
    assert len(found) == 2 and found[0].startswith("y.lua:1:") and found[1].startswith("y.lua:3:")


def test_impure_step_is_caught(make_game):
    games, game = make_game("menu")
    text = (game / "logic.lua").read_text().replace("local s = F.json.clone(state)", "local s = state")
    (game / "logic.lua").write_text(text)
    assert any("pure" in e for e in check_game("probe", games, ["lua53"]).errors["loads"])


def test_unreachable_and_trapped_scenes_are_caught(make_game):
    games, game = make_game("menu")
    text = (game / "logic.lua").read_text().replace(
        'quit = { final = true, on = {} },',
        'quit = { final = true, on = {} },\n        island = { on = { start = { to = "title" } } },\n        pit = { on = {} },',
    ).replace('about = { to = "about" }', 'about = { to = "about" }, trap = { to = "pit" }')
    (game / "logic.lua").write_text(text)
    errs = check_game("probe", games, ["lua53"]).errors["scenes"]
    assert any("'island' cannot be reached" in e for e in errs)
    assert any("'pit' cannot be left" in e for e in errs)


def test_slot_outside_layout_and_too_small_are_screen_errors(make_game):
    games, game = make_game()
    ui = (game / "ui.yaml").read_text().replace("id: actions, height: 0.3", "id: actions, height: 0.01")
    (game / "ui.yaml").write_text(ui)
    errs = check_game("probe", games, ["lua53"]).errors["screens"]
    assert any("'actions'" in e and "too small" in e for e in errs)
    ui = ui.replace("id: log, flex: 1", "id: gone, flex: 1")
    (game / "ui.yaml").write_text(ui)
    assert any("'log' is not in the layout" in e for e in check_game("probe", games, ["lua53"]).errors["screens"])


def test_phone_portrait_uses_its_own_tree(make_game):
    games, game = make_game()
    ui = (game / "ui.yaml").read_text()
    head, _, tail = ui.partition("    portrait_tree:")
    broken = head + "    portrait_tree:\n      direction: column\n      children:\n        - { id: enemy_name, height: 0.5 }\n        - { id: enemy_hp, height: 0.5 }\n"
    (game / "ui.yaml").write_text(broken)
    errs = check_game("probe", games, ["lua53"]).errors["screens"]
    assert errs and all("phone_portrait" in e for e in errs)


def test_unlisted_image_asset_is_caught(make_game):
    games, game = make_game("menu")
    text = (game / "logic.lua").read_text().replace(
        'hint = hint })', 'hint = hint, art = { type = "image", asset = "missing" } })', 1)
    (game / "logic.lua").write_text(text)
    ui = (game / "ui.yaml").read_text().replace("- { id: hint, height: 0.1 }\n  info:", "- { id: hint, height: 0.1 }\n        - { id: art, height: 0.2 }\n  info:", 1)
    (game / "ui.yaml").write_text(ui)
    assert any("'missing'" in e for e in check_game("probe", games, ["lua53"]).errors["screens"])


def test_checks_are_the_six_in_the_directive():
    assert CHECKS == ("loads", "determinism", "save", "scenes", "screens", "no_host_calls")


def test_missing_game_folder_reports_cleanly(tmp_path):
    report = check_game("ghost", tmp_path)
    assert not report.ok and "not found" in report.errors["loads"][0]


def test_game_copies_are_independent(make_game, tmp_path):
    games, game = make_game("collection")
    shutil.copytree(game, games / "twin")
    assert check_game("twin", games, ["lua53"]).ok

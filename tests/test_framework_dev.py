"""studio.dev: reload cycle, broken edits, timing."""

import json
import subprocess
import sys
import time

import pytest

from studio.dev import TARGET_SECONDS, run_cycle
from studio.new_game import create_game

pytestmark = pytest.mark.shared


@pytest.fixture
def game(tmp_path):
    create_game("demo", "battle", tmp_path / "games")
    return tmp_path / "games", tmp_path / "out"


def test_good_cycle_writes_screens_and_meets_time_target(game):
    games, out = game
    res = run_cycle("demo", games, out)
    assert res.ok, res.errors
    assert res.seconds < TARGET_SECONDS
    shots = json.loads((out / "demo" / "screens.json").read_text())
    assert shots["game"] == "demo" and len(shots["screens"]) > 10
    assert shots["screens"][0]["view"]["layout"] == "menu"
    assert json.loads((out / "demo" / "report.json").read_text())["ok"] is True


def test_broken_edit_names_file_and_line_and_keeps_last_good(game):
    games, out = game
    assert run_cycle("demo", games, out).ok
    before = (out / "demo" / "screens.json").read_text()
    with open(games / "demo" / "logic.lua", "a") as fh:
        fh.write("\nx = = 1\n")
    bad = run_cycle("demo", games, out)
    assert not bad.ok and bad.kept_last_good
    assert any(e.startswith("demo/logic.lua:") for e in bad.errors)
    assert (out / "demo" / "screens.json").read_text() == before
    assert json.loads((out / "demo" / "report.json").read_text())["ok"] is False


def test_recovers_after_fix_and_new_data_shows_up(game):
    games, out = game
    data = games / "demo" / "data.yaml"
    original = data.read_text()
    data.write_text("game: [oops\n")
    assert not run_cycle("demo", games, out).ok
    data.write_text(original.replace("hp: 30", "hp: 41"))
    assert run_cycle("demo", games, out).ok
    shots = json.loads((out / "demo" / "screens.json").read_text())
    battle = next(s for s in shots["screens"] if s["view"]["layout"] == "battle")
    assert battle["view"]["slots"]["player_hp"]["max"] == 41


def test_ui_and_replay_errors_are_reported(game):
    games, out = game
    (games / "demo" / "replay.json").write_text('{"seed": 1,\n "intents": [}')
    res = run_cycle("demo", games, out)
    assert any(e.startswith("[loads] replay.json:") for e in res.errors)


def test_missing_game(tmp_path):
    res = run_cycle("ghost", tmp_path / "games", tmp_path / "out")
    assert not res.ok and "not found" in res.errors[0]


def test_once_flag_exit_codes(game):
    games, out = game
    cmd = [sys.executable, "-m", "studio.dev", "demo", "--games-dir", str(games), "--out", str(out), "--once"]
    assert subprocess.run(cmd, capture_output=True).returncode == 0
    (games / "demo" / "ui.yaml").write_text("layouts: {}\n")
    proc = subprocess.run(cmd, capture_output=True, text=True)
    assert proc.returncode == 1 and "FAIL" in proc.stdout


def test_watch_loop_reloads_on_save_within_target(game):
    games, out = game
    proc = subprocess.Popen(
        [sys.executable, "-u", "-m", "studio.dev", "demo", "--games-dir", str(games), "--out", str(out), "--interval", "0.05"],
        stdout=subprocess.PIPE, text=True,
    )
    try:
        assert proc.stdout.readline().startswith("watching")
        assert proc.stdout.readline().startswith("ok")
        data = games / "demo" / "data.yaml"
        t0 = time.perf_counter()
        data.write_text(data.read_text().replace("hp: 30", "hp: 33"))
        assert proc.stdout.readline().startswith("changed")
        line = proc.stdout.readline()
        elapsed = time.perf_counter() - t0
        assert line.startswith("ok"), line
        assert elapsed < TARGET_SECONDS
    finally:
        proc.kill()
        proc.wait()

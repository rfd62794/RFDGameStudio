"""studio.dev: reload cycle, broken edits, timing.

Timing: the work budget is held against CPU time (this process plus fengari's
node helpers), not wall time. A cycle's CPU time follows the work it does far
more closely than its wall time, which grows with every other
program sharing the CPU (a gate run beside other worktrees measured 2.3 s
idle-ish and 14-16 s under load for the same ~1.5 s of CPU), which made the
old wall-clock asserts fail on unrelated PRs. A regression that adds real work
still shows up in CPU time; one that adds waiting is caught by the watch test's
detection-latency check below. Both tests also keep a generous wall-clock
ceiling (WALL_CEILING_SECONDS, 10x the target) so a cycle that sleeps or blocks
on I/O still fails, while a busy machine (14-16 s measured) stays well inside it.

CPU time is not the 3 s target, so it has its own limit, CPU_BUDGET_SECONDS.
Most of it is V8 compiling fengari on background threads, and one hyperthread
does less per second when its sibling is busy. The same unchanged cycle
measured (2026-12-20) 2.9-3.1 s of CPU on an idle 8-vCPU cloud machine (1.3 s
wall), 3.3-4.9 s there under load, and up to 5.5 s on a laptop in a full suite
run. 8 s leaves room for that and still fails if the work doubles on a busy
cloud machine (4.2 s).
"""

import json
import subprocess
import sys
import time

import pytest

from studio.dev import TARGET_SECONDS, run_cycle
from studio.new_game import create_game

pytestmark = pytest.mark.shared

WALL_CEILING_SECONDS = 10 * TARGET_SECONDS
CPU_BUDGET_SECONDS = 8.0


@pytest.fixture
def game(tmp_path):
    create_game("demo", "battle", tmp_path / "games")
    return tmp_path / "games", tmp_path / "out"


def test_good_cycle_writes_screens_and_meets_time_target(game):
    games, out = game
    res = run_cycle("demo", games, out)
    assert res.ok, res.errors
    assert 0 < res.cpu_seconds < CPU_BUDGET_SECONDS, res
    assert res.seconds < WALL_CEILING_SECONDS, res
    report = json.loads((out / "demo" / "report.json").read_text())
    assert report["cpu_seconds"] == round(res.cpu_seconds, 3)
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

    def next_line() -> str:
        # The watcher adds a "note: cycle took longer than the target" line when a
        # cycle's wall time runs over, which a busy machine causes; that note is for
        # the person watching, not a step of the reload, so skip it here.
        line = proc.stdout.readline()
        while line.startswith("note:"):
            line = proc.stdout.readline()
        return line

    try:
        assert next_line().startswith("watching")
        assert next_line().startswith("ok")
        data = games / "demo" / "data.yaml"
        t0 = time.perf_counter()
        data.write_text(data.read_text().replace("hp: 30", "hp: 33"))
        assert next_line().startswith("changed")
        line = next_line()
        elapsed = time.perf_counter() - t0
        assert line.startswith("ok"), line
        report = json.loads((out / "demo" / "report.json").read_text())
        # The rebuild's own work fits its CPU budget...
        assert 0 < report["cpu_seconds"] < CPU_BUDGET_SECONDS, report
        assert report["seconds"] < WALL_CEILING_SECONDS, report
        # ...and the watcher noticed the save promptly: what is left of the wall
        # time once the cycle itself is taken out is polling (0.05 s here) plus a
        # directory scan, so a watcher that sleeps or stalls still fails this.
        assert elapsed - report["seconds"] < TARGET_SECONDS, (elapsed, report)
    finally:
        proc.kill()
        proc.wait()

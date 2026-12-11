"""studio.new_game: templates generate runnable games."""

import subprocess
import sys

import pytest

from studio.new_game import ID_PATTERN, TEMPLATES, create_game, main

pytestmark = pytest.mark.shared


@pytest.mark.parametrize("template", TEMPLATES)
def test_every_template_writes_the_four_files_plus_assets_replay_and_test(tmp_path, template):
    target = create_game("fresh_one", template, tmp_path / "games", tmp_path / "tests")
    names = sorted(p.name for p in target.iterdir())
    assert names == ["assets.yaml", "data.yaml", "logic.lua", "replay.json", "systems.yaml", "ui.yaml"]
    assert (tmp_path / "tests" / "test_game_fresh_one.py").exists()
    assert "__ID__" not in (target / "data.yaml").read_text()
    assert "Fresh One" in (target / "data.yaml").read_text()


def test_generated_test_file_passes(tmp_path):
    games = tmp_path / "games"
    create_game("made_here", "battle", games, tmp_path / "t")
    text = (tmp_path / "t" / "test_game_made_here.py").read_text().replace(
        'Path(__file__).resolve().parent.parent / "games"', f"Path({str(games)!r})")
    (tmp_path / "t" / "test_game_made_here.py").write_text(text)
    proc = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", str(tmp_path / "t")],
                          capture_output=True, text=True)
    assert proc.returncode == 0, proc.stdout[-800:]


def test_refuses_existing_game_and_bad_ids(tmp_path):
    create_game("taken", "menu", tmp_path)
    with pytest.raises(FileExistsError):
        create_game("taken", "menu", tmp_path)
    for bad in ("Bad", "1abc", "a-b", "x"):
        assert not ID_PATTERN.match(bad)
        with pytest.raises(ValueError):
            create_game(bad, "menu", tmp_path)
    with pytest.raises(ValueError):
        create_game("fine", "nope", tmp_path)


def test_command_line(tmp_path, capsys):
    code = main(["cli_game", "--template", "run", "--games-dir", str(tmp_path / "g"), "--tests-dir", str(tmp_path / "t")])
    assert code == 0 and "created" in capsys.readouterr().out
    assert main(["cli_game", "--template", "run", "--games-dir", str(tmp_path / "g"), "--tests-dir", str(tmp_path / "t")]) == 2

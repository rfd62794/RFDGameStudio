# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Contracts for the Miyoo ship command. The actual build still needs Docker."""
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SHIP = REPO / "hosts" / "miyoo" / "scripts" / "ship.ps1"
BUILD = REPO / "hosts" / "miyoo" / "scripts" / "build.ps1"
LAUNCH = REPO / "hosts" / "miyoo" / "package" / "App" / "RFDStudio" / "launch.sh"
GUIDE = REPO / "docs" / "guides" / "miyoo-ship.md"


def test_ship_wraps_the_existing_build_script():
    ship = SHIP.read_text(encoding="utf-8")
    build = BUILD.read_text(encoding="utf-8")
    assert SHIP.is_file()
    assert "build.ps1" in ship
    assert "-DryRun" in ship or "$DryRun" in ship
    assert "$Install" in ship and "$Apply" in ship
    # The old command stays, and packaging still copies the game folder as-is.
    assert 'Copy-Item -Recurse "$Repo/games/$Game" "$App/content/games/$Game"' in build


def test_launch_writes_the_build_line_before_the_exit_line():
    lines = [line.strip() for line in LAUNCH.read_text(encoding="utf-8").splitlines() if line.strip()]
    assert any("build.txt" in line for line in lines)
    exit_at = next(i for i, line in enumerate(lines) if line.startswith('echo "exit $code"'))
    stamp_at = next(i for i, line in enumerate(lines) if "build.txt" in line)
    assert stamp_at < exit_at, "render reports look for the last exit line"
    assert lines[-3] == 'echo "exit $code" >> run.log'
    assert lines[-2] == "sync"
    assert lines[-1] == "exit 0"


def test_the_ship_guide_lists_dry_run_and_undo():
    guide = GUIDE.read_text(encoding="utf-8")
    assert "-DryRun" in guide
    assert "-Install -Apply" in guide
    assert "install-app.ps1" in guide
    assert "-Restore" in guide

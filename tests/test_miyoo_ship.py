# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Contracts for the Miyoo ship command. The actual build still needs Docker."""
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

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


# --- the scripts themselves, run by PowerShell on a throwaway repo ------
# `docker` is a stand-in on PATH, so nothing here needs or starts Docker.

# Windows PowerShell on the laptop; PowerShell 7 (pwsh) on Linux and macOS. The tests
# never silently drop out when neither is installed: they fail loudly, because a ship script
# nobody can run is a broken ship script (see Sandbox.run).
POWERSHELL = shutil.which("powershell") or shutil.which("pwsh")

FAKE_BUILD = """param([switch]$Test, [switch]$Package, [switch]$Dev, [string]$PackageRoot, [string]$Game)
$App = Join-Path (Split-Path $PSScriptRoot -Parent) "$PackageRoot/RFDStudio"
New-Item -ItemType Directory -Force $App | Out-Null
Set-Content (Join-Path $App "launch.sh") "exit 0"
"""


class Sandbox:
    def __init__(self, root: Path):
        self.repo = root / "repo"
        self.archive = root / "archive"
        self.temp = root / "temp"
        self.bin = root / "bin"
        self.deck = root / "deck"
        self.scripts = self.repo / "hosts" / "miyoo" / "scripts"
        self.game = self.repo / "games" / "chimera_scrapyard"
        for folder in (self.scripts, self.game, self.temp, self.bin, self.deck / "miyoo"):
            folder.mkdir(parents=True)
        self.ship = self.scripts / "ship.ps1"
        shutil.copy(SHIP, self.ship)
        (self.scripts / "build.ps1").write_text(FAKE_BUILD)
        (self.repo / ".gitignore").write_text("out/\n")
        (root / "gitconfig").write_text(
            "[user]\n\tname = t\n\temail = t@example.invalid\n[commit]\n\tgpgsign = false\n"
        )
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.env.update(
            PATH=f"{self.bin}{os.pathsep}{os.environ['PATH']}",
            TEMP=str(self.temp),
            TMP=str(self.temp),
            TMPDIR=str(self.temp),
            GIT_CONFIG_GLOBAL=str(root / "gitconfig"),
            GIT_CONFIG_NOSYSTEM="1",
        )
        self.docker()
        self.git("init", "-q")
        self.commit("first")

    def git(self, *args: str) -> None:
        subprocess.run(["git", "-C", str(self.repo), *args], env=self.env,
                       check=True, capture_output=True, timeout=60)

    def commit(self, subject: str) -> None:
        self.git("add", "-A")
        self.git("commit", "-q", "--allow-empty", "-m", subject)

    def docker(self, exit_code: int = 0, stderr: str = "") -> None:
        warn = f"echo {stderr} 1>&2\n" if stderr else ""
        if os.name == "nt":
            (self.bin / "docker.cmd").write_text(f"@echo off\n{warn}exit /b {exit_code}\n")
        else:
            stand_in = self.bin / "docker"
            stand_in.write_text(f"#!/bin/sh\n{warn}exit {exit_code}\n")
            stand_in.chmod(0o755)

    def installer(self, body: str) -> None:
        (self.deck / "miyoo" / "install-app.ps1").write_text(
            "param($PackageDir, $Label, [switch]$Apply, [switch]$Prune, $DeviceHost, $DeviceHostFile)\n"
            + body + "\n"
        )

    def run(self, *args: str, script: Path | None = None, redirected: bool = False):
        assert POWERSHELL, "PowerShell is required: install Windows PowerShell or pwsh (PowerShell 7)"
        target = script or self.ship
        if target == self.ship:
            args = (*args, "-ArchiveRoot", str(self.archive), "-DeviceDeck", str(self.deck))
        head = [POWERSHELL, "-NoProfile", "-ExecutionPolicy", "Bypass"]
        if redirected:
            # A caller capturing a log: PowerShell itself then sees native stderr.
            words = " ".join(a if a.startswith("-") else f"'{a}'" for a in args)
            command = [*head, "-Command", f"& '{target}' {words} *>&1; exit $LASTEXITCODE"]
        else:
            command = [*head, "-File", str(target), *args]
        done = subprocess.run(command, env=self.env, capture_output=True, text=True,
                              errors="replace", timeout=90)
        return done.returncode, done.stdout + done.stderr


@pytest.fixture
def box(tmp_path: Path) -> Sandbox:
    return Sandbox(tmp_path)


def test_dry_run_with_docker_stopped_says_so_and_prints_the_plan(box):
    box.docker(exit_code=1, stderr="failed to connect to the docker API")
    code, out = box.run("-DryRun")
    assert code == 1, out
    assert "NOT running" in out
    assert "1. build.ps1" in out
    assert "problem: Docker is not running" in out


@pytest.mark.parametrize("redirected", [False, True])
def test_a_docker_warning_does_not_abort_a_real_run(box, redirected):
    box.docker(stderr="WARNING: something harmless")
    code, out = box.run(redirected=redirected)
    assert code == 0, out
    assert "== shipped" in out


@pytest.mark.parametrize("redirected", [False, True])
def test_a_docker_warning_does_not_abort_the_build_script(box, redirected):
    box.docker(stderr="WARNING: something harmless")
    build = box.scripts / "build.ps1"
    shutil.copy(BUILD, build)
    code, out = box.run(script=build, redirected=redirected)
    assert code == 0, out


def test_a_failed_docker_command_still_fails_the_build_script(box):
    box.docker(exit_code=1, stderr="boom")
    build = box.scripts / "build.ps1"
    shutil.copy(BUILD, build)
    code, out = box.run(script=build, redirected=True)
    assert code != 0, out
    assert "command failed with exit 1" in out


def test_an_untracked_game_file_makes_the_build_dirty(box):
    (box.game / "stray.lua").write_text("return 1\n")
    code, out = box.run("-DryRun")
    assert code == 1, out
    assert "uncommitted changes" in out
    code, out = box.run("-AllowDirty")
    assert code == 0, out
    assert re.search(r"== shipped [0-9a-f]{8}-dirty", out), out


def test_untracked_files_that_are_never_packaged_do_not_count(box):
    (box.repo / "notes.txt").write_text("scratch\n")
    code, out = box.run("-DryRun")
    assert code == 0, out


def test_a_failed_clean_of_the_reused_worktree_stops_the_ship(box):
    box.commit("second")
    code, out = box.run("-Ref", "HEAD~1")
    assert code == 0, out
    worktree = box.temp / "rfd-miyoo-ship"
    if os.name == "nt":
        # An open file cannot be removed on Windows, so git clean fails.
        with (worktree / "locked.bin").open("w") as held:
            held.write("x")
            code, out = box.run("-Ref", "HEAD~1")
    else:
        # A file inside a read-only folder cannot be removed on POSIX, so git clean fails.
        locked = worktree / "locked"
        locked.mkdir()
        (locked / "locked.bin").write_text("x")
        locked.chmod(0o555)
        try:
            code, out = box.run("-Ref", "HEAD~1")
        finally:
            locked.chmod(0o755)
    assert code != 0, out
    assert "clean of" in out
    assert "== shipped" not in out


def test_a_build_script_that_exits_nonzero_stops_the_ship(box):
    (box.scripts / "build.ps1").write_text(FAKE_BUILD + "exit 4\n")
    box.commit("failing build")
    code, out = box.run()
    assert code != 0, out
    assert "build.ps1 failed with exit 4" in out


def test_an_installer_that_exits_nonzero_stops_the_ship(box):
    box.installer("exit 3")
    code, out = box.run("-Install", "-Apply", "-DeviceHost", "unused")
    assert code != 0, out
    assert "install-app.ps1 failed with exit 3" in out
    assert "installed on the device" not in out
    code, out = box.run(script=next(box.archive.rglob("install.ps1")))
    assert code == 3, "the install.ps1 wrapper passes the failure on: " + out


def test_backup_labels_keep_the_dirty_marker(box):
    box.installer('Write-Host "label=$Label"')
    (box.game / "stray.lua").write_text("return 1\n")
    code, out = box.run("-AllowDirty", "-Install", "-DeviceHost", "unused")
    assert code == 0, out
    assert re.search(r"label=head-[0-9a-f]{8}-dirty", out), out
    code, out = box.run(script=next(box.archive.rglob("install.ps1")))
    assert re.search(r"label=head-[0-9a-f]{8}-dirty", out), out

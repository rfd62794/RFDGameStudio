"""conftest.py — Auto-marks every collected Python test with a game name or
`shared`, based on the real §2 audit in docs/gdd/TEST_SUITE_CLASSIFICATION.md.

Motivation: as the studio grows past nine games and 800+ combined tests,
running the wrong subset silently (or running one game's tests in
isolation from shared engine coverage) becomes both easier to do and more
expensive to run around blind. This is classification + selective
invocation only — it does not skip anything from a normal, unfiltered
`pytest` run; markers are purely additive.

Per this project's own ADR-005 precedent (shared Lua module changes must
re-verify every real pinned consumer): `scripts/test_scope.py` NEVER runs
a game's tests in isolation from `shared` — always `-m "{game} or shared"`.
"""
from __future__ import annotations

import copy
import os
import shutil
import tempfile
import time
from pathlib import Path

import pytest
import yaml

# SDL dummy drivers for the whole suite, set here — before any test module's
# pygame import. Several pygame-touching modules set only SDL_VIDEODRIVER (or
# set it at their own import time, which is too late when a renderer module is
# imported earlier); a real audio/video driver init on a headless machine is a
# native-crash risk (0xC0000005). See docs/directives/Pytest_Access_Violation_Directive.md.
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

# ---- Test-run speed: memoize pure, repeated work (no assertion changes) --------
# yaml.safe_load(text) is a pure function of its text, and pure-Python PyYAML is
# slow: the same data.yaml/ui.yaml files are parsed thousands of times across the
# suite (every load_game_files / load_game, and module-level reads). Parse each
# distinct text once per run and hand every caller its own deep copy, so callers
# still get a fresh, independently mutable object exactly as before. Streams and
# bytes, and any text that fails to parse, take the original path every time.
_yaml_safe_load = yaml.safe_load
_YAML_PARSED: dict[str, object] = {}


def _memoized_yaml_safe_load(stream):  # type: ignore[no-untyped-def]
    if type(stream) is not str:
        return _yaml_safe_load(stream)
    try:
        parsed = _YAML_PARSED[stream]
    except KeyError:
        parsed = _YAML_PARSED[stream] = _yaml_safe_load(stream)
    return copy.deepcopy(parsed)


yaml.safe_load = _memoized_yaml_safe_load


@pytest.fixture(scope="session", autouse=True)
def _memoize_real_repo_git_dates():
    """generate_game_metadata() runs ~200 `git log` walks over this repo's whole
    history (~13 s), and several tests call it (directly or via
    write_game_metadata). Commits never change during a test run, so for the
    real repo the answer per (paths, exclude_files) is fixed: compute it once.
    Any other cwd (a test's own temporary git repo) is never memoized. Tests that
    import _git_dates directly still call the real, unmemoized function."""
    from studio_mcp import game_metadata

    real = game_metadata._git_dates
    repo = game_metadata.REPO_ROOT.resolve()
    memo: dict[tuple, tuple[str, str]] = {}

    def git_dates(cwd, paths, exclude_files=None):  # type: ignore[no-untyped-def]
        if Path(cwd).resolve() != repo:
            return real(cwd, paths, exclude_files)
        key = (tuple(paths), tuple(exclude_files or ()))
        if key not in memo:
            memo[key] = real(cwd, paths, exclude_files)
        return memo[key]

    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(game_metadata, "_git_dates", git_dates)
        yield

# Exact-filename matches -- these test genuinely shared/engine infrastructure
# (studio_mcp tooling, the Lua bridge, the pygame renderer engine, generic
# UI system), even where a few incidentally use one game (often horse_racing)
# as their example fixture. See the classification doc for per-file reasoning
# on every ambiguous case.
SHARED_TEST_FILES = {
    "test_demos.py",
    "test_executor.py",
    "test_generic_renderer.py",
    "test_intake.py",
    "test_integration.py",
    "test_loader.py",
    "test_multi_return_detector.py",
    "test_pygame_renderer.py",
    "test_runtime.py",
    "test_scaffold.py",
    "test_shared_lua_primitives.py",
    "test_standalone_build_integrity.py",
    "test_studio_mcp.py",
    "test_studio_promote.py",
    "test_ui_interpreter.py",
    "test_ui_manager.py",
    "test_ui_reconciler.py",
    "test_ui_resolver.py",
    "test_verify.py",
}

# Filename-prefix matches (checked only if the exact filename isn't in
# SHARED_TEST_FILES above) -- real per-game buckets from the §2 audit.
# Order matters only in that longer/more-specific prefixes should be
# listed before shorter ones if a real collision were possible; none exist
# today (no two game names share a common prefix).
GAME_TEST_FILE_PREFIXES = {
    "test_brewfield": "brewfield",
    "test_chimera_wilds": "chimera_wilds",
    "test_dissonance": "dissonance",
    "test_scrapcrawl": "scrapcrawl",
    "test_shoal": "shoal",
    "test_slimeworld": "slimeworld",
    "test_slither_rogue": "slither_rogue",
}


# ---- Per-session temp dirs ------------------------------------------------------
# tmp_path lives inside the worktree (not the shared system temp, whose
# pytest-current symlink rotation crashed concurrent Windows runs, see b474b49d),
# but each session gets its OWN folder under .pytest-tmp/. A fixed
# --basetemp=.pytest-tmp is wiped by pytest at the start of every session, so a
# second pytest in the same worktree (a verify rerun, a flaky isolator, another
# agent) raced the first one's: FileExistsError / "Directory not empty" errors
# at tmp_path setup, seen as flakes in test_demos.py, which builds a fixture
# repo under tmp_path in most of its tests. An explicit
# --basetemp (command line or PYTEST_ADDOPTS) is still honoured as given.
_SESSION_TMP_ROOT = ".pytest-tmp"
_STALE_SESSION_SECONDS = 6 * 3600  # far longer than any full run, even under load
_SESSION_DIR_KEY = pytest.StashKey[Path]()


def _clear_stale_sessions(root: Path) -> None:
    cutoff = time.time() - _STALE_SESSION_SECONDS
    for child in root.iterdir():
        try:
            if child.stat().st_mtime < cutoff:
                if child.is_dir() and not child.is_symlink():
                    shutil.rmtree(child, ignore_errors=True)
                else:
                    child.unlink()
        except OSError:
            pass


@pytest.hookimpl(tryfirst=True)
def pytest_configure(config: pytest.Config) -> None:
    if config.option.basetemp is not None:
        return
    root = config.rootpath / _SESSION_TMP_ROOT
    root.mkdir(exist_ok=True)
    _clear_stale_sessions(root)
    config.option.basetemp = tempfile.mkdtemp(prefix="run-", dir=root)
    config.stash[_SESSION_DIR_KEY] = Path(config.option.basetemp)


def pytest_unconfigure(config: pytest.Config) -> None:
    session_dir = config.stash.get(_SESSION_DIR_KEY, None)
    if session_dir is not None:
        try:
            session_dir.rmdir()  # only when no test used tmp_path; keeps failures' files
        except OSError:
            pass


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    for item in items:
        filepath = str(item.fspath)
        filename = os.path.basename(filepath)

        # E2E tests live under tests/e2e/ — always marked e2e + slow,
        # plus the game marker when the filename contains a game prefix.
        if os.sep + "e2e" + os.sep in filepath or "/e2e/" in filepath:
            item.add_marker(pytest.mark.e2e)
            item.add_marker(pytest.mark.slow)
            stem = filename[:-3] if filename.endswith(".py") else filename
            for prefix, game in GAME_TEST_FILE_PREFIXES.items():
                if stem.startswith(prefix):
                    item.add_marker(getattr(pytest.mark, game))
                    break
            else:
                # E2E tests for games whose prefix is embedded differently
                for game_name in GAME_TEST_FILE_PREFIXES.values():
                    if game_name in stem:
                        item.add_marker(getattr(pytest.mark, game_name))
                        break
            continue

        if filename in SHARED_TEST_FILES:
            item.add_marker(pytest.mark.shared)
            continue
        stem = filename[:-3] if filename.endswith(".py") else filename
        for prefix, game in GAME_TEST_FILE_PREFIXES.items():
            if stem.startswith(prefix):
                item.add_marker(getattr(pytest.mark, game))
                break

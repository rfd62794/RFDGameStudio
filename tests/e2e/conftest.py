# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Shared setup for the e2e tests.

The Arcade shell (ts/src/arcade/GameSelector.tsx, GameDetailView.tsx) imports
ts/src/games/game-metadata.json. That file is gitignored and built from git
history, so a fresh checkout (a CI run, a review or verify worktree) does not
have it, and the Vite dev server then renders its import-analysis error overlay
instead of the app: every e2e test that opens the Arcade fails on a missing
locator. Generate it once per session when it is absent. An existing file is
never touched, so a developer's curated stages, genres and tags are kept.
"""

from __future__ import annotations

import pytest


@pytest.fixture(scope="session", autouse=True)
def ensure_game_metadata() -> None:
    from studio_mcp import game_metadata

    path = game_metadata._METADATA_PATH
    if not path.exists():
        game_metadata.write_game_metadata()
    assert path.exists(), f"could not generate {path}"

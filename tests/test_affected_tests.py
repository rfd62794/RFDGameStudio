"""scripts/affected_tests.py: the selector behind 'uploads run only affected tests'.

Every test builds a tiny throwaway git repo so the rules are checked without
touching the real suite. The never-less property is the point of the file.
"""
from __future__ import annotations

import importlib.util
import io
import json
import subprocess
from pathlib import Path

import pytest

_spec = importlib.util.spec_from_file_location(
    "affected_tests", Path(__file__).resolve().parents[1] / "scripts" / "affected_tests.py"
)
at = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(at)

REPO = Path(__file__).resolve().parents[1]

LAYOUT = {
    "python_roots": [""],
    "python_test_globs": ["tests/**/test_*.py"],
    "ts_roots": ["ts"],
    "ts_test_globs": ["ts/tests/**/*.ts"],
    "ts_test_exclude": ["ts/tests/_shared/**"],
    "game_dirs": ["games/*"],
    "full_triggers": ["engine/**"],
    "rows": [{"match": "data/rules.csv", "pytest": ["tests/test_rules.py"]}],
}

FILES = {
    "pkg/__init__.py": "",
    "pkg/alpha.py": "X = 1\n",
    "pkg/beta.py": "from pkg import alpha\n",
    "tests/test_alpha.py": "from pkg.alpha import X\n",
    "tests/test_beta.py": "import pkg.beta\n",
    "tests/test_rules.py": "pass\n",
    "tests/test_shoal.py": "# covers the shoal game\n",
    "games/shoal/logic.lua": "-- lua\n",
    "games/orphan/logic.lua": "-- nobody tests me\n",
    "engine/core.lua": "-- shared\n",
    "ts/src/util.ts": "export const u = 1;\n",
    "ts/src/view.tsx": "import { u } from './util';\n",
    "ts/tests/test_view.ts": "import { u } from '../src/view';\n",
    "ts/tests/_shared/helper.ts": "export {};\n",
    "docs/guide.md": "hi\n",
    "README.md": "hi\n",
    "scripts/lonely.py": "print(1)\n",
    "data/rules.csv": "a,b\n",
}


@pytest.fixture()
def repo(tmp_path):
    for rel, body in FILES.items():
        p = tmp_path / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(body, encoding="utf-8")
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True)
    subprocess.run(["git", "add", "-A"], cwd=tmp_path, check=True)
    return tmp_path


def run(repo, files, extra=None, **kw):
    cfg = {k: (list(v) if isinstance(v, list) else v) for k, v in at.DEFAULTS.items()}
    cfg.update({k: list(v) for k, v in LAYOUT.items()})
    cfg["full_triggers"] = list(at.DEFAULTS["full_triggers"]) + LAYOUT["full_triggers"]
    if extra:
        cfg.update(extra)
    return at.select(repo, files, cfg, **kw)


def test_mapped_python_module_selects_importing_tests(repo):
    r = run(repo, ["pkg/alpha.py"])
    assert r.mode == "selective"
    # alpha is imported by test_alpha directly and by test_beta through pkg.beta
    assert sorted(r.pytest) == ["tests/test_alpha.py", "tests/test_beta.py"]
    assert not r.vitest


def test_changed_test_file_selects_itself(repo):
    r = run(repo, ["tests/test_rules.py"])
    assert r.mode == "selective" and sorted(r.pytest) == ["tests/test_rules.py"]
    assert "itself" in r.reasons["tests/test_rules.py"]


def test_unmapped_file_forces_full(repo):
    r = run(repo, ["scripts/lonely.py"])
    assert r.mode == "full"
    assert "unmapped" in r.reasons["scripts/lonely.py"]


def test_unmapped_file_mixed_with_mapped_still_full(repo):
    assert run(repo, ["pkg/alpha.py", "scripts/lonely.py"]).mode == "full"


def test_shared_engine_forces_full(repo):
    r = run(repo, ["engine/core.lua"])
    assert r.mode == "full" and "full trigger" in r.full_reasons[0]


@pytest.mark.parametrize("f", [
    "pytest.ini", "tests/conftest.py", "conftest.py", "pyproject.toml",
    "ts/vitest.config.ts", "ts/vitest.config.mts",
])
def test_test_config_forces_full(repo, f):
    assert run(repo, [f]).mode == "full"


@pytest.mark.parametrize("f", [
    "uv.lock", "ts/package.json", "ts/package-lock.json", "package.json",
    "Cargo.toml", "crates/x/Cargo.toml", "Cargo.lock", "requirements-dev.txt",
])
def test_dependency_files_force_full(repo, f):
    assert run(repo, [f]).mode == "full"


def test_selector_and_map_themselves_force_full(repo):
    assert run(repo, ["scripts/affected_tests.py"]).mode == "full"
    assert run(repo, ["tests/affected_map.json"]).mode == "full"


def test_zero_selected_with_code_changes_is_full(repo):
    # A row that places the file but selects nothing must not yield an empty run.
    r = run(repo, ["data/rules.csv"], extra={"rows": [{"match": "data/rules.csv", "pytest": ["tests/nope_*.py"]}]})
    assert r.mode == "full"


def test_docs_only_is_none(repo):
    r = run(repo, ["docs/guide.md", "README.md"])
    assert r.mode == "none" and not (r.pytest or r.vitest or r.cargo)


def test_docs_plus_code_is_not_none(repo):
    r = run(repo, ["docs/guide.md", "pkg/alpha.py"])
    assert r.mode == "selective" and r.pytest


def test_ts_source_maps_to_ts_tests_transitively(repo):
    r = run(repo, ["ts/src/util.ts"])
    assert r.mode == "selective" and sorted(r.vitest) == ["ts/tests/test_view.ts"]
    assert not r.pytest


def test_ts_test_file_selects_itself(repo):
    r = run(repo, ["ts/tests/test_view.ts"])
    assert r.mode == "selective" and r.vitest == {"ts/tests/test_view.ts"}


def test_ts_shared_helper_unmapped_is_full(repo):
    # _shared is excluded from the test universe and imported by nothing here.
    assert run(repo, ["ts/tests/_shared/helper.ts"]).mode == "full"


def test_game_dir_selects_tests_that_mention_the_game(repo):
    r = run(repo, ["games/shoal/logic.lua"])
    assert r.mode == "selective" and "tests/test_shoal.py" in r.pytest
    assert "game 'shoal'" in r.reasons["games/shoal/logic.lua"]


def test_game_with_no_tests_is_full(repo):
    assert run(repo, ["games/orphan/logic.lua"]).mode == "full"


def test_explicit_map_row(repo):
    r = run(repo, ["data/rules.csv"])
    assert r.mode == "selective" and r.pytest == {"tests/test_rules.py"}


def test_row_can_demand_full(repo):
    r = run(repo, ["data/rules.csv"], extra={"rows": [{"match": "data/*", "full": True}]})
    assert r.mode == "full"


def test_deleted_code_file_is_full(repo):
    assert run(repo, ["pkg/gone.py"]).mode == "full"


def test_force_full_override(repo):
    r = run(repo, ["pkg/alpha.py"], force_full=True)
    assert r.mode == "full" and "--full override" in r.full_reasons


def test_broken_map_is_full(repo):
    assert run(repo, ["pkg/alpha.py"], map_problem="map file unreadable").mode == "full"


def test_no_changes_is_none(repo):
    assert run(repo, []).mode == "none"


def test_output_is_deterministic(repo):
    files = ["pkg/alpha.py", "ts/src/util.ts", "games/shoal/logic.lua", "docs/guide.md"]
    a = json.dumps(run(repo, files).to_dict())
    b = json.dumps(run(repo, list(reversed(files))).to_dict())
    assert a == b
    d = run(repo, files).to_dict()
    assert d["pytest"] == sorted(d["pytest"]) and d["vitest"] == sorted(d["vitest"])


@pytest.mark.parametrize("files", [
    ["scripts/lonely.py"], ["games/orphan/logic.lua"], ["ts/tests/_shared/helper.ts"],
    ["pkg/alpha.py", "scripts/lonely.py"], ["pkg/gone.py"], ["engine/core.lua", "pkg/alpha.py"],
])
def test_never_less_property(repo, files):
    """Code changed and no test nameable for it => FULL, never an empty selective run."""
    r = run(repo, files)
    assert r.mode != "none"
    if r.mode == "selective":
        assert r.pytest or r.vitest or r.cargo
    else:
        assert r.mode == "full"


def test_cargo_package_from_rust_source(repo):
    (repo / "crates/core/src").mkdir(parents=True)
    (repo / "crates/core/Cargo.toml").write_text('[package]\nname = "core_crate"\n')
    (repo / "crates/core/src/lib.rs").write_text("pub fn f() {}\n")
    subprocess.run(["git", "add", "-A"], cwd=repo, check=True)
    r = run(repo, ["crates/core/src/lib.rs"])
    assert r.mode == "selective" and r.cargo == {"core_crate"}


def test_cli_stdin_json_and_exit_codes(repo, monkeypatch, capsys):
    monkeypatch.chdir(repo)
    (repo / "tests" / "affected_map.json").write_text(json.dumps(LAYOUT))
    monkeypatch.setattr("sys.stdin", io.StringIO("docs/guide.md\n"))
    assert at.main(["--stdin", "--json"]) == at.EXIT_NONE
    monkeypatch.setattr("sys.stdin", io.StringIO("scripts/lonely.py\n"))
    assert at.main(["--stdin", "--explain"]) == at.EXIT_FULL
    monkeypatch.setattr("sys.stdin", io.StringIO("pkg/alpha.py\n"))
    assert at.main(["--stdin", "--json"]) == at.EXIT_SELECTIVE
    assert '"mode": "selective"' in capsys.readouterr().out
    monkeypatch.setattr("sys.stdin", io.StringIO("pkg/alpha.py\n"))
    assert at.main(["--stdin", "--full"]) == at.EXIT_FULL


def test_real_map_parses():
    cfg, problem = at.load_map(REPO, None)
    assert problem is None
    assert cfg["rows"] and cfg["full_triggers"]

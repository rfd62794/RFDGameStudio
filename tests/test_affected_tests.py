"""scripts/affected_tests.py: the selector behind 'uploads run only affected tests'.

Every test builds a tiny throwaway git repo so the rules are checked without
touching the real suite. The never-less property is the point of the file.
"""
from __future__ import annotations

import importlib.util
import io
import json
import os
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


# ---- review fixes: glob loaders, ?raw, fail-closed runner, renames, scanners ----

def _add(repo, files):
    for rel, body in files.items():
        p = repo / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(body, encoding="utf-8")
    subprocess.run(["git", "add", "-A"], cwd=repo, check=True)


GLOB_FILES = {
    "ts/src/games/registry.ts": (
        "export const R = import.meta.glob<{ default: unknown }>(\n"
        "  ['./*/config.ts', '!./skipme/config.ts'],\n  { eager: true });\n"
    ),
    "ts/src/games/ledger/config.ts": "export default {};\n",
    "ts/src/games/skipme/config.ts": "export default {};\n",
    "ts/tests/test_arcade_manifest.ts": "import { R } from '../src/games/registry';\n",
    "ts/tests/test_arcade_manifest_counts.ts": "import { R } from '../src/games/registry';\n",
    "ts/tests/test_unrelated.ts": "export {};\n",
}


def test_glob_loaded_file_selects_tests_importing_the_loader(repo):
    """The ledger/config.ts repro: only registry.ts reaches it, via import.meta.glob."""
    _add(repo, GLOB_FILES)
    r = run(repo, ["ts/src/games/ledger/config.ts"])
    assert r.mode == "selective"
    assert {"ts/tests/test_arcade_manifest.ts", "ts/tests/test_arcade_manifest_counts.ts"} <= r.vitest
    assert "ts/tests/test_unrelated.ts" not in r.vitest


def test_negated_glob_entry_is_not_followed(repo):
    _add(repo, GLOB_FILES)
    # skipme is excluded from the glob, so nothing imports it: unmapped => FULL
    assert run(repo, ["ts/src/games/skipme/config.ts"]).mode == "full"


def test_raw_query_import_is_an_edge(repo):
    _add(repo, {
        "ts/src/data/prices.yaml": "a: 1\n",
        "ts/src/loader.ts": "import raw from './data/prices.yaml?raw';\nexport default raw;\n",
        "ts/tests/test_loader.ts": "import l from '../src/loader';\n",
    })
    r = run(repo, ["ts/src/data/prices.yaml"])
    assert r.mode == "selective" and r.vitest == {"ts/tests/test_loader.ts"}


def test_glob_with_braces_and_lua_assets(repo):
    _add(repo, {
        "games/shoal/a.lua": "x\n",
        "ts/src/engine_loader.ts": "export const L = import.meta.glob('../../games/{shoal,other}/*.lua', { query: '?raw' });\n",
        "ts/tests/test_loader2.ts": "import { L } from '../src/engine_loader';\n",
    })
    r = run(repo, ["games/shoal/a.lua"])
    assert "ts/tests/test_loader2.ts" in r.vitest


def test_dynamic_glob_loader_makes_its_folder_full(repo):
    _add(repo, {
        "ts/src/dyn/loader.ts": "const p = './x/*.ts';\nexport const M = import.meta.glob(p);\n",
        "ts/src/dyn/x/a.ts": "export {};\n",
        "ts/tests/test_dyn.ts": "import '../src/dyn/loader';\n",
    })
    r = run(repo, ["ts/src/dyn/x/a.ts"])
    assert r.mode == "full" and "non-literal" in r.reasons["ts/src/dyn/x/a.ts"]


def test_game_change_adds_all_games_scanners(repo):
    _add(repo, {"tests/test_multi_return_detector.py": "pass\n", "tests/test_registry_files.py": "pass\n"})
    r = run(repo, ["games/shoal/logic.lua"], extra={
        "game_always_tests": ["tests/test_multi_return_detector*.py", "tests/test_registry_files*.py"]})
    assert r.mode == "selective"
    assert {"tests/test_multi_return_detector.py", "tests/test_registry_files.py"} <= r.pytest


def test_scanners_alone_do_not_place_an_untested_game(repo):
    _add(repo, {"tests/test_registry_files.py": "pass\n"})
    r = run(repo, ["games/orphan/logic.lua"], extra={"game_always_tests": ["tests/test_registry_files*.py"]})
    assert r.mode == "full"


def test_per_game_vite_config_is_full_and_scanners_configured():
    cfg, _ = at.load_map(REPO, None)
    assert at.Globs(cfg["full_triggers"])("ts/vite.shoal.config.ts")
    assert cfg["game_always_tests"]


# ---- own-base resolution ----------------------------------------------------

QUEUE_MD = """# x
<!-- queue:start -->
## Queue
| Field | Value |
|---|---|
| Branch | directive/queue-demo |
| Base branch | integration/demo |
<!-- queue:end -->
"""


def _git(repo, *args):
    r = subprocess.run(["git", *args], cwd=repo, capture_output=True, text=True)
    assert r.returncode == 0, (args, r.stderr)
    return r.stdout.strip()


def _write(repo, rel, body):
    p = repo / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(body, encoding="utf-8")


def _commit(repo, msg, date=None):
    _git(repo, "add", "-A")
    env = None
    if date:
        env = dict(os.environ)
        env["GIT_COMMITTER_DATE"] = env["GIT_AUTHOR_DATE"] = date
    r = subprocess.run(
        ["git", "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", msg],
        cwd=repo, capture_output=True, text=True, env=env)
    assert r.returncode == 0, r.stderr


def _merge(repo, rev, date=None):
    env = None
    if date:
        env = dict(os.environ)
        env["GIT_COMMITTER_DATE"] = env["GIT_AUTHOR_DATE"] = date
    r = subprocess.run(
        ["git", "-c", "user.email=t@t", "-c", "user.name=t", "merge",
         "-q", "--no-ff", "-m", "merge", rev],
        cwd=repo, capture_output=True, text=True, env=env)
    assert r.returncode == 0, r.stderr


@pytest.fixture()
def branched(tmp_path):
    """main -> integration/demo -> feature/x: the scrapyard-dialogue case in
    miniature. origin/* refs are written with update-ref (no network); feature/x
    tracks the integration ref via branch.<name>.merge; a queue block on main
    declares the same base for a directive/* branch."""
    repo = tmp_path
    for rel, body in FILES.items():
        _write(repo, rel, body)
    _write(repo, "docs/directives/queue_demo.md", QUEUE_MD)
    _git(repo, "init", "-q")
    _commit(repo, "main")
    _git(repo, "branch", "-M", "main")
    _git(repo, "update-ref", "refs/remotes/origin/main", "HEAD")
    _git(repo, "checkout", "-qb", "integration/demo")
    _write(repo, "games/integ/logic.lua", "-- integration work\n")
    _commit(repo, "integration")
    _git(repo, "update-ref", "refs/remotes/origin/integration/demo", "HEAD")
    _git(repo, "checkout", "-qb", "feature/x")
    _write(repo, "games/integ/feature.lua", "-- feature work\n")
    _commit(repo, "feature")
    _git(repo, "config", "branch.feature/x.remote", "origin")
    _git(repo, "config", "branch.feature/x.merge", "refs/heads/integration/demo")
    return repo


def test_tracked_merge_ref_resolves_the_own_base(branched):
    integ_tip = _git(branched, "rev-parse", "origin/integration/demo")
    assert at.resolve_base(branched, "feature/x", "feature/x") == integ_tip
    # the dialogue case: 3 files against the integration base, not 50 against main
    assert at.changed_files(branched, None, "feature/x", False) == ["games/integ/feature.lua"]
    wide = at.changed_files(branched, _git(branched, "merge-base", "feature/x", "origin/main"),
                            "feature/x", False)
    assert "games/integ/logic.lua" in wide  # against main the whole chain shows


def test_head_branch_is_used_when_no_branch_is_passed(branched):
    assert at.resolve_base(branched, "feature/x") == \
        _git(branched, "rev-parse", "origin/integration/demo")
    # HEAD on the branch resolves the same way without a --branch hint
    assert at.changed_files(branched, None, "HEAD", False) == ["games/integ/feature.lua"]


def test_queue_block_base_branch_is_honoured_for_a_directive_branch(branched):
    # --no-track: candidate (a) must not be able to supply this base, so the
    # queue block alone is exercised (autoSetupMerge would install tracking
    # from origin/integration/demo and hide a broken queue parse).
    _git(branched, "checkout", "-q", "--no-track", "-b", "directive/queue-demo",
         "origin/integration/demo")
    r = subprocess.run(["git", "config", "branch.directive/queue-demo.merge"],
                       cwd=branched, capture_output=True, text=True)
    assert r.returncode != 0 and not r.stdout.strip()
    _write(branched, "games/integ/queued.lua", "-- queued work\n")
    _commit(branched, "queued")
    # no branch.*.merge config: the queue block on origin/main declares the base
    assert at.resolve_base(branched, "directive/queue-demo", "directive/queue-demo") == \
        _git(branched, "rev-parse", "origin/integration/demo")
    assert at.changed_files(branched, None, "directive/queue-demo", False) == \
        ["games/integ/queued.lua"]


def test_unresolvable_and_self_candidates_fall_back_to_main(branched):
    _git(branched, "config", "branch.feature/x.merge", "refs/heads/does-not-exist")
    wide = at.changed_files(branched, None, "feature/x", False)
    assert "games/integ/logic.lua" in wide  # fell back to the main merge-base
    # a candidate whose merge-base IS head is not a fork point: excluded too
    _git(branched, "update-ref", "refs/remotes/origin/feature/x", "feature/x")
    _git(branched, "config", "branch.feature/x.merge", "refs/heads/feature/x")
    wide = at.changed_files(branched, None, "feature/x", False)
    assert "games/integ/logic.lua" in wide


def test_explicit_base_still_wins(branched):
    main_base = _git(branched, "merge-base", "feature/x", "origin/main")
    files = at.changed_files(branched, main_base, "feature/x", False)
    assert "games/integ/logic.lua" in files  # resolution skipped: diff vs main


def test_unpushed_local_branch_is_never_a_base(branched):
    """A local branch of the tracked name must not stand in for the remote
    ref. origin/integration/demo is deleted and local integration/demo is
    force-moved to contain feature work — a bare-name fallback would pick a
    fork point that hides real changes."""
    _git(branched, "update-ref", "-d", "refs/remotes/origin/integration/demo")
    _write(branched, "games/integ/more.lua", "-- more work\n")
    _commit(branched, "more")
    _git(branched, "branch", "-f", "integration/demo", "feature/x~1")
    assert at._candidate_rev(branched, "integration/demo", "origin") is None
    assert at.resolve_base(branched, "feature/x", "feature/x") == \
        _git(branched, "merge-base", "feature/x", "origin/main")
    wide = at.changed_files(branched, None, "feature/x", False)
    assert "games/integ/feature.lua" in wide and "games/integ/more.lua" in wide


def test_non_origin_remote_is_honoured(branched):
    """branch.<name>.remote wins: a branch tracking upstream/x resolves
    against upstream/x only — the same-named origin/x is no substitute."""
    _git(branched, "remote", "add", "upstream", "https://example.invalid/x.git")
    _git(branched, "config", "branch.feature/x.remote", "upstream")
    wide = at.changed_files(branched, None, "feature/x", False)
    assert "games/integ/logic.lua" in wide  # no upstream ref yet: fell back to main
    _git(branched, "update-ref", "refs/remotes/upstream/integration/demo",
         "origin/integration/demo")
    assert at.resolve_base(branched, "feature/x", "feature/x") == \
        _git(branched, "rev-parse", "refs/remotes/upstream/integration/demo")
    assert at.changed_files(branched, None, "feature/x", False) == ["games/integ/feature.lua"]


QUEUE_MD_DEEPER = QUEUE_MD.replace("integration/demo", "integration/deeper")


def _main_repo(tmp_path, queue_md=QUEUE_MD, main_date=None):
    """FILES + a queue directive committed on main, origin/main ref written."""
    repo = tmp_path
    for rel, body in FILES.items():
        _write(repo, rel, body)
    _write(repo, "docs/directives/queue_demo.md", queue_md)
    _git(repo, "init", "-q")
    _commit(repo, "main", date=main_date)
    _git(repo, "branch", "-M", "main")
    _git(repo, "update-ref", "refs/remotes/origin/main", "HEAD")
    return repo


def _two_declared_repo(tmp_path, integ_date, deeper_date):
    """directive/queue-demo over integration/deeper over integration/demo:
    tracking declares integration/demo, the queue block declares
    integration/deeper — two verified declared bases, ancestor and descendant."""
    repo = _main_repo(tmp_path, queue_md=QUEUE_MD_DEEPER)
    _git(repo, "checkout", "-qb", "integration/demo")
    _write(repo, "games/integ/logic.lua", "-- integration work\n")
    _commit(repo, "integration", date=integ_date)
    integ = _git(repo, "rev-parse", "HEAD")
    _git(repo, "update-ref", "refs/remotes/origin/integration/demo", "HEAD")
    _git(repo, "checkout", "-qb", "integration/deeper")
    _write(repo, "games/integ/deeper.lua", "-- deeper work\n")
    _commit(repo, "deeper", date=deeper_date)
    deeper = _git(repo, "rev-parse", "HEAD")
    _git(repo, "update-ref", "refs/remotes/origin/integration/deeper", "HEAD")
    _git(repo, "checkout", "-q", "--no-track", "-b", "directive/queue-demo")
    _write(repo, "games/integ/feature.lua", "-- feature work\n")
    _commit(repo, "feature")
    _git(repo, "config", "branch.directive/queue-demo.remote", "origin")
    _git(repo, "config", "branch.directive/queue-demo.merge", "refs/heads/integration/demo")
    return repo, integ, deeper


def test_declared_base_wins_over_a_newer_main_merge_base(tmp_path):
    """main's fork point is timestamped NEWER than the declared base's: the
    declared base still wins — the own pushed base is the point, not the
    newest timestamp."""
    repo = _main_repo(tmp_path, main_date="2026-06-01T00:00:00")
    _git(repo, "checkout", "-qb", "integration/demo")
    _write(repo, "games/integ/logic.lua", "-- integration work\n")
    _commit(repo, "integration", date="2026-01-01T00:00:00")
    integ = _git(repo, "rev-parse", "HEAD")
    _git(repo, "update-ref", "refs/remotes/origin/integration/demo", "HEAD")
    _git(repo, "checkout", "-qb", "feature/x")
    _write(repo, "games/integ/feature.lua", "-- feature work\n")
    _commit(repo, "feature")
    _git(repo, "config", "branch.feature/x.remote", "origin")
    _git(repo, "config", "branch.feature/x.merge", "refs/heads/integration/demo")
    assert at.resolve_base(repo, "feature/x", "feature/x") == integ
    assert at.changed_files(repo, None, "feature/x", False) == ["games/integ/feature.lua"]


def test_newest_declared_merge_base_wins(tmp_path):
    """Two declared candidates: the descendant fork point (newer timestamp
    too) is picked over its ancestor."""
    repo, _, deeper = _two_declared_repo(tmp_path, "2026-01-01T00:00:00",
                                         "2026-06-01T00:00:00")
    assert at.resolve_base(repo, "directive/queue-demo", "directive/queue-demo") == deeper
    assert at.changed_files(repo, None, "directive/queue-demo", False) == \
        ["games/integ/feature.lua"]


def test_timestamp_inversion_ancestry_beats_commit_ts(tmp_path):
    """The descendant declared base is timestamped OLDER than its ancestor
    (a rebase-style inversion): ancestry, not the clock, decides."""
    repo, _, deeper = _two_declared_repo(tmp_path, "2026-06-01T00:00:00",
                                         "2026-01-01T00:00:00")
    assert at.resolve_base(repo, "directive/queue-demo", "directive/queue-demo") == deeper


def test_declared_main_tie_prefers_declared(tmp_path):
    """Ancestor-incomparable fork points with equal timestamps (head is a
    merge of main): the declared candidate still beats origin/main."""
    repo = _main_repo(tmp_path, main_date="2026-01-01T00:00:00")
    _git(repo, "checkout", "-qb", "integration/demo")
    _write(repo, "games/integ/logic.lua", "-- integration work\n")
    _commit(repo, "integration", date="2026-01-01T00:00:00")
    integ = _git(repo, "rev-parse", "HEAD")
    _git(repo, "update-ref", "refs/remotes/origin/integration/demo", "HEAD")
    _git(repo, "checkout", "-qb", "feature/x")
    _write(repo, "games/integ/feature.lua", "-- feature work\n")
    _commit(repo, "feature")
    _git(repo, "checkout", "-q", "main")
    _write(repo, "games/mainwork.lua", "-- main moved\n")
    _commit(repo, "main2", date="2026-01-01T00:00:00")
    _git(repo, "update-ref", "refs/remotes/origin/main", "HEAD")
    _git(repo, "checkout", "-q", "feature/x")
    _merge(repo, "main", date="2026-01-01T00:00:00")
    _git(repo, "config", "branch.feature/x.remote", "origin")
    _git(repo, "config", "branch.feature/x.merge", "refs/heads/integration/demo")
    assert at.resolve_base(repo, "feature/x", "feature/x") == integ


def test_save_fixture_rows_select_the_named_pytest_files(repo):
    cfg, problem = at.load_map(REPO, None)
    assert problem is None
    rows = [r for r in cfg["rows"] if r["match"] == "tests/fixtures/save/**"]
    assert len(rows) == 1
    _add(repo, {
        "tests/fixtures/save/scrapyard/record/v1.save": "frozen\n",
        "tests/fixtures/save/scrapyard/run/v1.save": "frozen\n",
        "tests/test_chimera_scrapyard_record.py": "pass\n",
        "tests/test_framework_core.py": "pass\n",
        "tests/test_miyoo_scrapyard_screen.py": "pass\n",
    })
    for fixture in ("tests/fixtures/save/scrapyard/record/v1.save",
                    "tests/fixtures/save/scrapyard/run/v1.save"):
        r = run(repo, [fixture], extra={"rows": rows})
        assert r.mode == "selective"
        assert r.pytest == {"tests/test_chimera_scrapyard_record.py",
                            "tests/test_framework_core.py",
                            "tests/test_miyoo_scrapyard_screen.py"}, fixture


def test_renames_count_both_paths(tmp_path):
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True)
    subprocess.run(["git", "config", "user.email", "t@t"], cwd=tmp_path, check=True)
    subprocess.run(["git", "config", "user.name", "t"], cwd=tmp_path, check=True)
    (tmp_path / "pkg").mkdir()
    (tmp_path / "pkg/old_name.py").write_text("X = 1\n" * 20)
    subprocess.run(["git", "add", "-A"], cwd=tmp_path, check=True)
    subprocess.run(["git", "commit", "-qm", "a"], cwd=tmp_path, check=True)
    subprocess.run(["git", "mv", "pkg/old_name.py", "pkg/new_name.py"], cwd=tmp_path, check=True)
    subprocess.run(["git", "commit", "-qm", "b"], cwd=tmp_path, check=True)
    files = at.changed_files(tmp_path, "HEAD~1", "HEAD", False)
    assert files == ["pkg/new_name.py", "pkg/old_name.py"]


def test_stage_decision_fails_closed():
    sel = json.dumps({"mode": "selective", "pytest": ["tests/test_a.py"], "vitest": [], "cargo": []})
    assert at.stage_decision(0, sel)[0] == "selective"
    assert at.stage_decision(20, "")[0] == "none"
    assert at.stage_decision(10, sel)[0] == "full"
    assert at.stage_decision(1, "")[0] == "full"
    assert at.stage_decision(0, "not json")[0] == "full"
    assert at.stage_decision(0, "")[0] == "full"
    cargo_only = json.dumps({"mode": "selective", "pytest": [], "vitest": [], "cargo": ["c"]})
    assert at.stage_decision(0, cargo_only)[0] == "full"
    assert at.stage_decision(0, json.dumps({"mode": "full"}))[0] == "full"


def test_check_ps1_has_the_same_fail_closed_guard():
    text = (REPO / "scripts" / "check.ps1").read_text(encoding="utf-8")
    assert "catch { $sel = $null }" in text
    assert "$null -ne $sel" in text and '$sel.mode -eq "selective"' in text
    assert "@($sel.pytest).Count + @($sel.vitest).Count) -gt 0" in text


def test_merge_enforcement_hook_exists_and_runs_full():
    hook = (REPO / ".githooks" / "pre-merge-commit").read_text(encoding="utf-8")
    assert "-MergeCheck" in hook and "main|master" in hook and "--no-verify" in hook

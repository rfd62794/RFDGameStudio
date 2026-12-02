"""scripts/affected_tests.py -- pick the tests a feature-branch push must run.

CORE RULE: uploads run ONLY the affected tests; the FULL suite still runs
before any merge. This selector only ever errs toward running MORE:
  * a changed file nobody can place            -> FULL
  * shared engine / test config / dependency   -> FULL
  * the selector, its map, check.ps1, hooks    -> FULL
  * zero tests selected but code changed       -> FULL
  * docs-only change                           -> no tests (today's skip)
Pushes to main and merge verification do not call this at all (they run FULL).

stdlib only; the repo's layout lives in tests/affected_map.json (see
docs/AFFECTED_TESTS.md). The only convention the file itself knows is the
directive queue block under docs/directives/ (the `Branch`/`Base branch`
rows used for own-base resolution).

Usage:
    python scripts/affected_tests.py                 # own base...HEAD (resolve_base)
    python scripts/affected_tests.py --base REV --head REV [--branch NAME]
    python scripts/affected_tests.py --working-tree  # also uncommitted + untracked
    python scripts/affected_tests.py --diff A B      # git diff --name-only A B
    python scripts/affected_tests.py --stdin         # paths on stdin
    python scripts/affected_tests.py --explain       # reason per changed file
    python scripts/affected_tests.py --json          # machine output
    python scripts/affected_tests.py --full          # force FULL

Exit codes: 0 selective (run the listed tests), 10 FULL, 20 NONE (docs-only /
nothing changed), 1 internal error (callers must treat it as FULL).
"""
from __future__ import annotations

import argparse
import ast
import json
import re
import subprocess
import sys
import warnings
from pathlib import Path, PurePosixPath
from typing import Dict, Iterable, List, Optional, Set, Tuple

EXIT_SELECTIVE, EXIT_FULL, EXIT_NONE, EXIT_ERROR = 0, 10, 20, 1

DEFAULT_MAP = "tests/affected_map.json"

# Built-in (repo-agnostic) defaults; the map file extends them.
DEFAULTS = {
    "docs_prefixes": ["docs/"],
    "docs_top_level_md": True,
    "python_roots": [""],
    "python_test_globs": ["**/test_*.py", "**/*_test.py"],
    "ts_roots": ["ts"],
    "ts_test_globs": ["ts/tests/**/*.ts", "ts/tests/**/*.tsx"],
    "ts_test_exclude": [],
    "scan_ignore": ["**/node_modules/**", "**/.venv/**", "**/dist/**"],
    "game_dirs": [],
    "full_triggers": [
        "**/pytest.ini", "**/conftest.py", "**/pyproject.toml", "**/tox.ini",
        "**/setup.cfg", "**/uv.lock", "**/requirements*.txt",
        "**/package.json", "**/package-lock.json", "**/Cargo.toml", "**/Cargo.lock",
        "**/vitest.config.*", "**/vitest.workspace.*", "ts/vite.config.*",
        "**/affected_tests.py", "**/affected_map.json", "**/affected_map.yaml",
    ],
    "game_always_tests": [],
    "rows": [],
}

_GENERIC_BASENAMES = {"__init__.py", "index.ts", "index.tsx", "index.js", "package.json"}
_TS_EXT = (".ts", ".tsx", ".js", ".jsx", ".mjs")
_GLOB_CALL = re.compile(r"import\.meta\.glob\s*(?:<[^()]*?>)?\s*\(")
_QUOTED = re.compile(r"""(['"`])((?:\\.|(?!\1).)*)\1""")


# ---------------------------------------------------------------- glob helper
def _glob_re(pat: str) -> "re.Pattern[str]":
    out, i = [], 0
    while i < len(pat):
        c = pat[i]
        if pat.startswith("**/", i):
            out.append("(?:.*/)?")
            i += 3
        elif pat.startswith("**", i):
            out.append(".*")
            i += 2
        elif c == "{":
            j = pat.find("}", i)
            if j > i:
                out.append("(?:" + "|".join(_glob_re(x).pattern[1:-1] for x in pat[i + 1:j].split(",")) + ")")
                i = j + 1
                continue
            out.append(re.escape(c))
            i += 1
        elif c == "*":
            out.append("[^/]*")
            i += 1
        elif c == "?":
            out.append("[^/]")
            i += 1
        else:
            out.append(re.escape(c))
            i += 1
    return re.compile("^" + "".join(out) + "$")


class Globs:
    def __init__(self, pats: Iterable[str]):
        self._res = [(p, _glob_re(p)) for p in pats]

    def first(self, path: str) -> Optional[str]:
        for p, r in self._res:
            if r.match(path):
                return p
        return None

    def __call__(self, path: str) -> bool:
        return self.first(path) is not None


def norm(p: str) -> str:
    p = p.strip().replace("\\", "/")
    while p.startswith("./"):
        p = p[2:]
    return p


# ------------------------------------------------------------------ git layer
def git(root: Path, *args: str) -> str:
    r = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {r.stderr.strip()}")
    return r.stdout


def repo_root() -> Path:
    return Path(git(Path.cwd(), "rev-parse", "--show-toplevel").strip())


def _head_branch(root: Path, head: str) -> Optional[str]:
    """The branch `head` names, or None (a sha, a remote ref, detached HEAD)."""
    try:
        name = git(root, "rev-parse", "--abbrev-ref", head).strip()
    except RuntimeError:
        return None
    if not name or name == "HEAD" or re.fullmatch(r"[0-9a-f]{4,40}", name):
        return None
    try:
        git(root, "rev-parse", "--verify", "--quiet", f"refs/heads/{name}")
    except RuntimeError:
        return None
    return name


def _tracking_base(root: Path, branch: str) -> Optional[Tuple[str, str]]:
    """(remote, name) of the remote branch `branch` tracks: branch.<name>.remote
    + branch.<name>.merge, when merge names a remote-side branch (refs/heads/x).
    The configured remote is honoured — a branch tracking upstream/x must never
    be resolved against origin/x."""
    try:
        ref = git(root, "config", f"branch.{branch}.merge").strip()
    except RuntimeError:
        return None
    if not ref.startswith("refs/heads/"):
        return None
    try:
        remote = git(root, "config", f"branch.{branch}.remote").strip() or "origin"
    except RuntimeError:
        remote = "origin"
    return remote, ref[len("refs/heads/"):]


def _queue_declared_base(root: Path, branch: str) -> Optional[str]:
    """The `Base branch` row of the queue block whose `Branch` row is `branch`,
    read from docs/directives/*.md as they stand at origin/main."""
    try:
        hits = git(root, "grep", "-F", "-l", branch, "origin/main", "--", "docs/directives")
    except RuntimeError:
        return None
    for spec in hits.splitlines():
        rev, _, path = spec.partition(":")
        if not rev or not path.endswith(".md"):
            continue
        try:
            text = git(root, "show", f"{rev}:{path}")
        except RuntimeError:
            continue
        qm = re.search(r"<!--\s*queue:start\s*-->(.*?)<!--\s*queue:end\s*-->", text, re.S)
        block = qm.group(1) if qm else text
        brow = re.search(r"^\|\s*Branch\s*\|\s*(.*?)\s*\|", block, re.M)
        if not brow or brow.group(1).strip() != branch:
            continue
        baserow = re.search(r"^\|\s*Base branch\s*\|\s*(.*?)\s*\|", block, re.M)
        if baserow:
            val = baserow.group(1).strip()
            if val and not val.startswith("-"):
                return val
    return None


def _remotes(root: Path) -> List[str]:
    try:
        return git(root, "remote").split()
    except RuntimeError:
        return []


def _candidate_rev(root: Path, name: str, remote: str = "origin") -> Optional[str]:
    """The fetched remote-tracking rev a candidate base name resolves to, or
    None. Remote-tracking revs only — never a bare local branch: an unpushed
    or ahead-of-remote local tip could supply a base that hides real changes.
    refs/remotes/... names the rev directly; refs/heads/x and plain names map
    onto <remote>/x; a name already carrying a configured remote (origin/x)
    is honoured as written."""
    name = name.strip()
    if name.startswith("refs/remotes/"):
        rev = name
    elif name.startswith("refs/heads/"):
        rev = f"refs/remotes/{remote}/{name[len('refs/heads/'):]}"
    elif "/" in name and name.split("/", 1)[0] in _remotes(root):
        rev = f"refs/remotes/{name}"
    else:
        rev = f"refs/remotes/{remote}/{name}"
    try:
        if git(root, "rev-parse", "--verify", "--quiet", rev).strip():
            return rev
    except RuntimeError:
        pass
    return None


def _verified_base(root: Path, head_sha: str, name: str, remote: str = "origin") -> Optional[str]:
    """The merge-base with a verified candidate: the name resolves to a fetched
    remote-tracking rev for the candidate's own remote, `git merge-base head
    rev` succeeds, and the fork point is not head itself (a head == its
    candidate carries no diff to select on)."""
    rev = _candidate_rev(root, name, remote)
    if rev is None:
        return None
    try:
        base = git(root, "merge-base", head_sha, rev).strip()
    except RuntimeError:
        return None
    return base if base and base != head_sha else None


def _commit_ts(root: Path, rev: str) -> int:
    try:
        return int(git(root, "show", "-s", "--format=%ct", rev).strip())
    except (RuntimeError, ValueError):
        return 0


def _is_ancestor(root: Path, a: str, b: str) -> bool:
    """True when commit `a` is an ancestor of commit `b`."""
    r = subprocess.run(["git", "merge-base", "--is-ancestor", a, b],
                       cwd=root, capture_output=True)
    return r.returncode == 0


def resolve_base(root: Path, head: str, branch: Optional[str] = None) -> str:
    """The pushed branch's own base. Candidates: (a) the remote branch the
    branch tracks (branch.<name>.remote + branch.<name>.merge), (b) the
    `Base branch` row of the queue block at origin/main whose `Branch` row is
    the pushed branch, (c) origin/main, always. A candidate verifies only
    through a fetched remote-tracking rev for its own remote — never a bare
    local branch — whose merge-base with head exists and is not head itself.
    Verified declared candidates (a)/(b) always beat origin/main — the own
    pushed base is the point; within a class the newest fork point wins: a
    merge-base that descends from another candidate's beats its ancestor, and
    fork points without an ancestor relation compare by commit timestamp.
    Any resolution error falls back to merge-base with origin/main (today's
    default)."""
    if branch is None:
        branch = _head_branch(root, head)
    candidates: List[Tuple[str, str, bool]] = []  # (name, remote, declared)
    if branch:
        tracked = _tracking_base(root, branch)
        if tracked:
            candidates.append((tracked[1], tracked[0], True))
        qbase = _queue_declared_base(root, branch)
        if qbase and (qbase, "origin") not in [(n, r) for n, r, _ in candidates]:
            candidates.append((qbase, "origin", True))
    candidates.append(("main", "origin", False))
    try:
        head_sha = git(root, "rev-parse", "--verify", head).strip()
    except RuntimeError:
        head_sha = head
    verified: List[Tuple[bool, str]] = []
    for name, remote, declared in candidates:
        try:
            base = _verified_base(root, head_sha, name, remote)
        except Exception:
            continue
        if base:
            verified.append((declared, base))
    if verified:
        def rank(entry: Tuple[bool, str]) -> Tuple[int, int, int]:
            declared, base = entry
            depth = sum(1 for _, other in verified
                        if other != base and _is_ancestor(root, other, base))
            return (1 if declared else 0, depth, _commit_ts(root, base))
        return max(verified, key=rank)[1]
    return git(root, "merge-base", head, "origin/main").strip()


def changed_files(root: Path, base: Optional[str], head: str, working_tree: bool,
                  branch: Optional[str] = None) -> List[str]:
    if base is None:
        try:
            base = resolve_base(root, head, branch)
        except Exception:
            base = git(root, "merge-base", head, "origin/main").strip()
    files = set(git(root, "diff", "--name-only", "--no-renames", f"{base}...{head}").splitlines())
    if working_tree:
        files |= set(git(root, "diff", "--name-only", "--no-renames", "HEAD").splitlines())
        files |= set(git(root, "ls-files", "--others", "--exclude-standard").splitlines())
    return sorted(norm(f) for f in files if f.strip())


def tracked_files(root: Path) -> List[str]:
    out = git(root, "ls-files", "-co", "--exclude-standard")
    return sorted({norm(f) for f in out.splitlines() if f.strip()})


# ------------------------------------------------------------------ the index
class Repo:
    def __init__(self, root: Path, cfg: dict):
        self.root, self.cfg = root, cfg
        self.ignore = Globs(cfg["scan_ignore"])
        files = [f for f in tracked_files(root) if (root / f).is_file()]
        self.files: Set[str] = set(files)
        self._text: Dict[str, str] = {}
        tg = Globs(cfg["python_test_globs"])
        self.py_tests = sorted(f for f in files if f.endswith(".py") and tg(f) and not self.ignore(f))
        ts_t, ts_x = Globs(cfg["ts_test_globs"]), Globs(cfg["ts_test_exclude"])
        self.ts_tests = sorted(f for f in files if ts_t(f) and not ts_x(f))
        self._py_graph: Optional[Dict[str, Set[str]]] = None
        self._ts_graph: Optional[Dict[str, Set[str]]] = None
        self.dynamic_loaders: Set[str] = set()

    def text(self, f: str) -> str:
        if f not in self._text:
            try:
                self._text[f] = (self.root / f).read_text(encoding="utf-8", errors="replace")
            except OSError:
                self._text[f] = ""
        return self._text[f]

    # -- python import graph: file -> files it imports (static, incl. parents)
    def _py_resolve(self, dotted: str) -> List[str]:
        hits = []
        rel = dotted.replace(".", "/")
        for root in self.cfg["python_roots"]:
            pre = (root + "/") if root else ""
            for cand in (f"{pre}{rel}.py", f"{pre}{rel}/__init__.py"):
                if cand in self.files:
                    hits.append(cand)
        return hits

    def _py_pkg_chain(self, dotted: str) -> List[str]:
        parts, out = dotted.split("."), []
        for i in range(1, len(parts) + 1):
            out += self._py_resolve(".".join(parts[:i]))
        return out

    def _module_of(self, f: str) -> Optional[str]:
        for root in self.cfg["python_roots"]:
            pre = (root + "/") if root else ""
            if f.startswith(pre):
                rel = f[len(pre):]
                if rel.endswith("/__init__.py"):
                    return rel[: -len("/__init__.py")].replace("/", ".")
                if rel.endswith(".py"):
                    return rel[:-3].replace("/", ".")
        return None

    def py_graph(self) -> Dict[str, Set[str]]:
        if self._py_graph is not None:
            return self._py_graph
        g: Dict[str, Set[str]] = {}
        for f in sorted(self.files):
            if not f.endswith(".py") or self.ignore(f):
                continue
            deps: Set[str] = set()
            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    tree = ast.parse(self.text(f))
            except (SyntaxError, ValueError):
                g[f] = deps
                continue
            mod = self._module_of(f)
            is_pkg = f.endswith("/__init__.py")
            for node in ast.walk(tree):
                names: List[str] = []
                if isinstance(node, ast.Import):
                    names = [a.name for a in node.names]
                elif isinstance(node, ast.ImportFrom):
                    base = node.module or ""
                    if node.level:
                        if mod is None:
                            continue
                        parts = mod.split(".")
                        parts = parts if is_pkg else parts[:-1]
                        parts = parts[: len(parts) - (node.level - 1)] if node.level > 1 else parts
                        base = ".".join(parts + ([base] if base else []))
                    names = [base] + [f"{base}.{a.name}" if base else a.name for a in node.names]
                for n in names:
                    if n:
                        deps.update(self._py_pkg_chain(n))
            deps.discard(f)
            g[f] = deps
        self._py_graph = g
        return g

    # -- ts import graph
    def _ts_resolve(self, src: str, spec: str) -> Optional[str]:
        if not spec.startswith("."):
            return None
        spec = spec.split("?", 1)[0]  # './x.yaml?raw' is an edge to x.yaml
        base = PurePosixPath(src).parent
        parts: List[str] = []
        for seg in (base / spec).parts:
            if seg == "..":
                if parts:
                    parts.pop()
            elif seg != ".":
                parts.append(seg)
        p = "/".join(parts)
        cands = [p] + [p + e for e in _TS_EXT] + [f"{p}/index{e}" for e in _TS_EXT]
        if p.endswith((".js", ".jsx", ".mjs")):
            cands += [p.rsplit(".", 1)[0] + e for e in (".ts", ".tsx")]
        for c in cands:
            if c in self.files:
                return c
        return None

    def ts_graph(self) -> Dict[str, Set[str]]:
        if self._ts_graph is not None:
            return self._ts_graph
        pat = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bimport\s+)['"]([^'"\n]+)['"]""")
        g: Dict[str, Set[str]] = {}
        roots = tuple(r.rstrip("/") + "/" for r in self.cfg["ts_roots"])
        for f in sorted(self.files):
            if not f.endswith(_TS_EXT) or not f.startswith(roots) or self.ignore(f):
                continue
            deps = set()
            text = self.text(f)
            for spec in pat.findall(text):
                r = self._ts_resolve(f, spec)
                if r:
                    deps.add(r)
            for m in _GLOB_CALL.finditer(text):
                pats = self._glob_patterns(text, m.end())
                if not pats:
                    self.dynamic_loaders.add(f)  # cannot resolve statically
                    continue
                deps |= self._expand_glob(f, pats)
            deps.discard(f)
            g[f] = deps
        self._ts_graph = g
        return g

    @staticmethod
    def _glob_patterns(text: str, pos: int) -> List[str]:
        """String literals of the FIRST argument of an import.meta.glob( call at `pos`.
        Returns [] when the argument is not made of plain literals (dynamic)."""
        depth, i, arg = 1, pos, []
        while i < len(text) and depth:
            c = text[i]
            if c in "([{":
                depth += 1
            elif c in ")]}":
                depth -= 1
            elif c == "," and depth == 1:
                break
            arg.append(c)
            i += 1
        first = "".join(arg)
        lits = [m.group(2) for m in _QUOTED.finditer(first)]
        if re.search(r"[A-Za-z_$]", _QUOTED.sub("", first)) or any("${" in x for x in lits):
            return []
        return lits

    def _expand_glob(self, src: str, pats: List[str]) -> Set[str]:
        base = PurePosixPath(src).parent
        pos, neg = [], []
        for pt in pats:
            negated = pt.startswith("!")
            pt = pt[1:] if negated else pt
            if pt.startswith("/"):
                full = (self.cfg["ts_roots"][0].rstrip("/") + pt) if self.cfg["ts_roots"] else pt[1:]
            else:
                parts: List[str] = []
                for seg in (base / pt).parts:
                    if seg == "..":
                        if parts:
                            parts.pop()
                    elif seg != ".":
                        parts.append(seg)
                full = "/".join(parts)
            (neg if negated else pos).append(_glob_re(full))
        return {f for f in self.files
                if any(r.match(f) for r in pos) and not any(r.match(f) for r in neg)}

    def dependents(self, start: str, graph: Dict[str, Set[str]]) -> Set[str]:
        rev: Dict[str, Set[str]] = {}
        for src, deps in graph.items():
            for d in deps:
                rev.setdefault(d, set()).add(src)
        seen, stack = set(), [start]
        while stack:
            for s in rev.get(stack.pop(), ()):
                if s not in seen:
                    seen.add(s)
                    stack.append(s)
        return seen


# ------------------------------------------------------------- the selection
class Result:
    def __init__(self):
        self.mode = "selective"  # selective | full | none
        self.pytest: Set[str] = set()
        self.vitest: Set[str] = set()
        self.cargo: Set[str] = set()
        self.reasons: Dict[str, str] = {}
        self.full_reasons: List[str] = []

    def to_dict(self) -> dict:
        return {
            "mode": self.mode,
            "pytest": sorted(self.pytest),
            "vitest": sorted(self.vitest),
            "cargo": sorted(self.cargo),
            "reasons": {k: self.reasons[k] for k in sorted(self.reasons)},
            "full_reasons": sorted(self.full_reasons),
        }


def load_map(root: Path, path: Optional[str]) -> Tuple[dict, Optional[str]]:
    cfg = {k: (list(v) if isinstance(v, list) else v) for k, v in DEFAULTS.items()}
    p = root / (path or DEFAULT_MAP)
    if not p.is_file():
        return cfg, (f"map file {path or DEFAULT_MAP} missing" if path else None)
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        return cfg, f"map file unreadable: {e}"
    for k, v in data.items():
        if k.startswith("_"):
            continue
        if k in ("python_roots", "python_test_globs", "ts_roots", "ts_test_globs"):
            cfg[k] = list(v)  # replace
        elif isinstance(DEFAULTS.get(k), list):
            cfg[k] = list(DEFAULTS[k]) + [x for x in v if x not in DEFAULTS[k]]
        else:
            cfg[k] = v
    return cfg, None


def is_docs(cfg: dict, p: str) -> bool:
    if any(p.startswith(d) for d in cfg["docs_prefixes"]):
        return True
    return bool(cfg["docs_top_level_md"] and p.endswith(".md") and "/" not in p)


def _ancestors(p: str) -> List[str]:
    parts = p.split("/")[:-1]
    return ["/".join(parts[:i]) for i in range(2, len(parts) + 1)]


def select(root: Path, files: List[str], cfg: dict, map_problem: Optional[str] = None,
           force_full: bool = False) -> Result:
    res = Result()
    if map_problem:
        res.full_reasons.append(map_problem)
    if force_full:
        res.full_reasons.append("--full override")
    code = [f for f in files if not is_docs(cfg, f)]
    for f in files:
        if is_docs(cfg, f):
            res.reasons[f] = "docs-only: no tests"
    if not files:
        res.mode = "full" if res.full_reasons else "none"
        return res
    if not code:
        res.mode = "full" if res.full_reasons else "none"
        return res

    repo = Repo(root, cfg)
    full_trig = Globs(cfg["full_triggers"])
    rows = [(Globs([r["match"]]), r) for r in cfg["rows"]]
    game_globs = [_glob_re(g) for g in cfg["game_dirs"]]
    pyg, tsg = repo.py_graph(), repo.ts_graph()
    dyn_dirs = sorted({str(PurePosixPath(x).parent) for x in repo.dynamic_loaders})
    py_test_set, ts_test_set = set(repo.py_tests), set(repo.ts_tests)

    def expand(globs: Iterable[str], universe: Iterable[str]) -> Set[str]:
        g = Globs(globs)
        return {u for u in universe if g(u)}

    for f in code:
        if f in res.reasons:
            continue
        trig = full_trig.first(f)
        if trig:
            res.reasons[f] = f"FULL: shared/config/dependency file (matches {trig})"
            res.full_reasons.append(f"{f}: matches full trigger {trig}")
            continue
        dyn = next((d for d in dyn_dirs if f.startswith(d + "/") and f not in repo.dynamic_loaders), None)
        if dyn:
            res.reasons[f] = f"FULL: under {dyn}/, which has an import.meta.glob loader with a non-literal pattern"
            res.full_reasons.append(f"{f}: dynamic glob loader in {dyn}")
            continue
        if not (root / f).exists():
            if f in py_test_set or f in ts_test_set or f.endswith((".py",) + _TS_EXT) and "/tests/" in "/" + f:
                res.reasons[f] = "deleted test file: nothing to run"
                continue
            res.reasons[f] = "FULL: file was deleted, dependents unknown"
            res.full_reasons.append(f"{f}: deleted")
            continue

        py: Set[str] = set()
        ts: Set[str] = set()
        cargo: Set[str] = set()
        why: List[str] = []
        in_game = False

        if f in py_test_set:
            py.add(f)
            why.append("test file: itself")
        if f in ts_test_set:
            ts.add(f)
            why.append("test file: itself")
        for g, row in rows:
            if g(f):
                if row.get("full"):
                    res.reasons[f] = f"FULL: map row {row['match']} says full"
                    res.full_reasons.append(f"{f}: map row {row['match']} full")
                    break
                py |= expand(row.get("pytest", []), repo.py_tests)
                ts |= expand(row.get("vitest", []), repo.ts_tests)
                cargo |= set(row.get("cargo", []))
                why.append(f"map row {row['match']}")
        else:
            if f.endswith(".py") and f in pyg:
                deps = repo.dependents(f, pyg)
                hit = deps & py_test_set
                if hit:
                    py |= hit
                    why.append(f"imported (transitively) by {len(hit)} python test(s)")
            if not f.endswith(".py"):
                hit = repo.dependents(f, tsg) & ts_test_set
                if hit:
                    ts |= hit
                    why.append(f"imported (transitively) by {len(hit)} vitest file(s)")
            # game directory rule
            for gr in game_globs:
                parts = f.split("/")
                for i in range(1, len(parts)):
                    d = "/".join(parts[:i])
                    if gr.match(d):
                        in_game = True
                        name = parts[i - 1]
                        variants = {name, name.replace("_", "-")}
                        word = re.compile(r"\b(?:%s)\b" % "|".join(re.escape(v) for v in variants))
                        hp = [t for t in repo.py_tests if any(v in t for v in variants) or word.search(repo.text(t))]
                        ht = [t for t in repo.ts_tests if any(v in t for v in variants) or word.search(repo.text(t))]
                        if hp or ht:
                            py |= set(hp)
                            ts |= set(ht)
                            why.append(f"game '{name}': {len(hp) + len(ht)} test(s) reference it")
                        break
            # fallback: the changed non-test file is named inside a test body.
            # Full repo path first; the bare filename only when nothing else
            # placed the file (a bare name like types.ts matches far too much).
            if not (py or ts or cargo) and f not in py_test_set and f not in ts_test_set:
                base = f.rsplit("/", 1)[-1]
                for needle in ([f] + ([base] if base not in _GENERIC_BASENAMES else [])):
                    hp = [t for t in repo.py_tests if needle in repo.text(t)]
                    ht = [t for t in repo.ts_tests if needle in repo.text(t)]
                    if hp or ht:
                        py |= set(hp)
                        ts |= set(ht)
                        why.append(f"'{needle}' named in {len(hp) + len(ht)} test(s)")
                        break
            # cargo: nearest Cargo.toml directory
            if f.endswith(".rs"):
                parts = f.split("/")[:-1]
                while parts:
                    ct = "/".join(parts) + "/Cargo.toml"
                    if ct in repo.files:
                        m = re.search(r'^\s*name\s*=\s*"([^"]+)"', repo.text(ct), re.M)
                        cargo.add(m.group(1) if m else "/".join(parts))
                        why.append("rust source: owning cargo package")
                        break
                    parts.pop()

        if f in res.reasons:  # full via row
            continue
        if not (py or ts or cargo):
            res.reasons[f] = "FULL: unmapped (no test covers it; add a row to tests/affected_map.json)"
            res.full_reasons.append(f"{f}: unmapped")
            continue
        if in_game and cfg["game_always_tests"]:
            extra_py = expand(cfg["game_always_tests"], repo.py_tests)
            extra_ts = expand(cfg["game_always_tests"], repo.ts_tests)
            if extra_py or extra_ts:
                py |= extra_py
                ts |= extra_ts
                why.append("game change: all-games scanner tests")
        res.pytest |= py
        res.vitest |= ts
        res.cargo |= cargo
        res.reasons[f] = "; ".join(why)

    if not (res.pytest or res.vitest or res.cargo) and not res.full_reasons:
        res.full_reasons.append("zero tests selected but code files changed")
    if res.full_reasons:
        res.mode = "full"
    return res


def stage_decision(rc: int, stdout: str, stages: Tuple[str, ...] = ("pytest", "vitest")):
    """What a runner (check.ps1) must do with the selector's answer. Fail-closed:
    ("full", None) unless the answer is a parseable selective result naming at
    least one test for a stage the runner has; ("none", None) only for the
    docs-only exit code. scripts/check.ps1 mirrors this guard."""
    if rc == EXIT_NONE:
        return "none", None
    if rc != EXIT_SELECTIVE:
        return "full", None
    try:
        data = json.loads(stdout)
    except (TypeError, ValueError):
        return "full", None
    if not isinstance(data, dict) or data.get("mode") != "selective":
        return "full", None
    picked = {k: list(data.get(k) or []) for k in stages}
    if not any(picked.values()):  # e.g. cargo only: no stage to run => run more
        return "full", None
    return "selective", picked


# ------------------------------------------------------------------------ CLI
def render(res: Result, explain: bool) -> str:
    lines = [f"mode: {res.mode.upper()}"]
    if res.full_reasons:
        lines.append("full because:")
        lines += [f"  - {r}" for r in sorted(set(res.full_reasons))]
    if explain or res.mode == "selective":
        for title, items in (("pytest", res.pytest), ("vitest", res.vitest), ("cargo", res.cargo)):
            lines.append(f"{title} ({len(items)}):")
            lines += [f"  {i}" for i in sorted(items)]
    if explain:
        lines.append("reasons:")
        lines += [f"  {k}: {v}" for k, v in sorted(res.reasons.items())]
    return "\n".join(lines)


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--base", help="base rev (default: the branch's own resolved base)")
    ap.add_argument("--head", default="HEAD")
    ap.add_argument("--branch", help="pushed branch name for base resolution"
                    " (default: derived from --head)")
    ap.add_argument("--working-tree", action="store_true", help="also include uncommitted + untracked files")
    ap.add_argument("--diff", nargs=2, metavar=("A", "B"), help="use `git diff --name-only A B`")
    ap.add_argument("--stdin", action="store_true", help="read changed paths from stdin")
    ap.add_argument("--map", help=f"map file (default {DEFAULT_MAP})")
    ap.add_argument("--full", action="store_true", help="force a FULL run")
    ap.add_argument("--explain", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    try:
        root = repo_root()
        if a.stdin:
            files = sorted({norm(x) for x in sys.stdin.read().splitlines() if x.strip()})
        elif a.diff:
            files = sorted(norm(x) for x in git(root, "diff", "--name-only", "--no-renames", *a.diff).splitlines() if x.strip())
        else:
            files = changed_files(root, a.base, a.head, a.working_tree, a.branch)
        cfg, problem = load_map(root, a.map)
        res = select(root, files, cfg, problem, a.full)
    except Exception as e:  # never silently less: callers treat 1 as FULL
        print(f"affected_tests: error: {e}", file=sys.stderr)
        return EXIT_ERROR
    print(json.dumps(res.to_dict(), indent=2) if a.json else render(res, a.explain))
    return {"selective": EXIT_SELECTIVE, "full": EXIT_FULL, "none": EXIT_NONE}[res.mode]


if __name__ == "__main__":
    sys.exit(main())

"""Find code repeated across projects: identical files, and same-named functions with similar bodies."""
import re
import subprocess
import sys
from collections import defaultdict
from itertools import combinations

REPOS = {
    "Studio": (r"C:\GitHub\RFDGameStudio", "origin/main"),
    "ElderIchor": (r"C:\GitHub\ElderIchor", "origin/integrate/next"),
    "PokeAgent": (r"C:\GitHub\PokeAgent", "origin/main"),
    "YTEngine": (r"C:\GitHub\RFD_YT_Engine", "origin/main"),
    "BlogEngine": (r"C:\GitHub\RFD_Blog_Engine", "origin/main"),
    "Site": (r"C:\GitHub\RFD_IT_Services_Site", "origin/main"),
}
CODE = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".py", ".lua")
SKIP = re.compile(r"(^|/)(node_modules|dist[^/]*|build|vendor|bindings|archive|_check|\.venv|coverage)/|\.min\.js$|\.d\.ts$|(^|/)tests?/|\.test\.|(^|/)test_")
DEF = re.compile(
    r"^[ \t]*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:local\s+)?"
    r"(?:function\s+([\w.:]+)|def\s+(\w+)|(?:const|let)\s+(\w+)\s*(?::[^=\n]+)?=\s*(?:async\s*)?(?:\([^\n]*?\)|\w+)\s*(?::[^=\n]+)?=>|class\s+(\w+))",
    re.M,
)


def git(repo, *args):
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, check=True).stdout


def unit(repo, path):
    p = path.split("/")
    if repo == "Studio" and len(p) > 2 and p[0] in ("examples", "games", "engine", "hosts", "ts"):
        return f"Studio:{p[0]}/{p[1]}"
    return f"{repo}:{p[0] if len(p) > 1 else '.'}" if repo == "Studio" else repo


def blobs(repo_path, ref):
    entries = []
    for line in git(repo_path, "ls-tree", "-r", "--long", ref).decode("utf-8", "replace").splitlines():
        meta, path = line.split("\t", 1)
        _, _, sha, size = meta.split()
        if path.endswith(CODE) and not SKIP.search(path) and size != "-" and 200 < int(size) < 200_000:
            entries.append((sha, path))
    proc = subprocess.run(["git", "-C", repo_path, "cat-file", "--batch"],
                          input="".join(s + "\n" for s, _ in entries).encode(), capture_output=True, check=True)
    data, i = proc.stdout, 0
    for sha, path in entries:
        nl = data.index(b"\n", i)
        size = int(data[i:nl].split()[2])
        yield sha, path, data[nl + 1:nl + 1 + size].decode("utf-8", "replace")
        i = nl + 2 + size


def shingles(body):
    toks = re.findall(r"\w+|[^\w\s]", re.sub(r"(//|--|#)[^\n]*", "", body))
    return {tuple(toks[i:i + 4]) for i in range(len(toks) - 3)}


def main():
    same_file = defaultdict(set)
    defs = defaultdict(list)
    counts = defaultdict(int)
    for name, (path, ref) in REPOS.items():
        try:
            for sha, f, text in blobs(path, ref):
                u = unit(name, f)
                counts[name] += 1
                same_file[sha].add((u, f))
                marks = list(DEF.finditer(text))
                for n, m in enumerate(marks):
                    fn = next(g for g in m.groups() if g)
                    end = marks[n + 1].start() if n + 1 < len(marks) else len(text)
                    sh = shingles(text[m.start():min(end, m.start() + 3000)])
                    if len(sh) >= 25 and len(fn) > 3 and fn not in ("main", "init", "update", "draw", "render", "App", "constructor"):
                        defs[fn].append((u, f, sh))
        except Exception as exc:  # a missing repo is reported, not fatal
            print("SKIPPED", name, exc, file=sys.stderr)
    print("files scanned:", dict(counts))

    print("\n== IDENTICAL FILES across units ==")
    groups = [v for v in same_file.values() if len({u for u, _ in v}) >= 2]
    for v in sorted(groups, key=lambda v: -len({u for u, _ in v}))[:20]:
        print(len({u for u, _ in v}), "|", "; ".join(sorted(f"{u.split(':')[-1]}:{f.rsplit('/', 1)[-1]}" for u, f in v))[:230])
    print("total identical groups:", len(groups))

    print("\n== SAME-NAMED, SIMILAR CODE (>=45% overlap) in 2+ units ==")
    found = []
    for fn, items in defs.items():
        linked = {}
        for (u1, f1, a), (u2, f2, b) in combinations(items[:60], 2):
            if u1 != u2 and len(a & b) / len(a | b) >= 0.45:
                linked[u1], linked[u2] = f1, f2
        if linked:
            found.append((len(linked), fn, linked))
    for n, fn, linked in sorted(found, key=lambda x: (-x[0], x[1]))[:55]:
        print(n, fn, "|", "; ".join(f"{u.replace('Studio:', '')}={f.rsplit('/', 1)[-1]}" for u, f in sorted(linked.items()))[:200])
    print("total repeated definitions:", len(found))

    print("\n== PAIRS sharing the most repeated definitions ==")
    pairs = defaultdict(int)
    for _, _, linked in found:
        for a, b in combinations(sorted(linked), 2):
            pairs[(a, b)] += 1
    for (a, b), n in sorted(pairs.items(), key=lambda x: -x[1])[:15]:
        print(n, a.replace("Studio:", ""), "<->", b.replace("Studio:", ""))


main()

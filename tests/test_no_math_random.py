# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""RNG Option 2 ban: no Lua math.random or math.randomseed anywhere but engine/framework/rng.lua.

Every random draw goes through Framework.rng (seeded instance, or the default instance the
host seeds per session), because the VM's own generator is a different algorithm on Lua 5.3,
Lua 5.4 and fengari: the same seed gave a different game on every runtime. This test fails
the build when a game, an engine file, a host screen, a fixture or Lua embedded in Python,
TypeScript or Rust source calls (or takes the function value of) either function.

Scope: every git-tracked .lua file, plus every tracked .py/.ts/.tsx/.js/.mjs/.rs source file
for Lua that is embedded in it. Docs (.md) are not code and are not scanned. Comments are
ignored in Lua (it is lexed: comments are dropped, string literals are kept so embedded Lua
and load() chunks are still caught) and, in the other languages, whole-line comments are
ignored.

The allowlist is closed and has no entries beyond the file that implements the generator
and the files that must name the banned functions to test this rule.
"""

from __future__ import annotations

import re
import subprocess
from pathlib import Path

import pytest

pytestmark = pytest.mark.shared

REPO = Path(__file__).resolve().parent.parent

BANNED = re.compile(r"\bmath\s*\.\s*random(?:seed)?\b")
# Lua's other spellings of the same lookup: math["random"], rawget(math, "random"), _G.math.random.
BANNED_INDEXED = re.compile(r"\bmath\s*\[\s*[\"']random(?:seed)?[\"']\s*\]|\b(?:raw)?get\s*\(\s*math\s*,\s*[\"']random(?:seed)?[\"']")

# Allowlist, each entry with its reason. Paths are repo-relative with forward slashes.
ALLOWED = {
    "engine/framework/rng.lua": "the generator itself; its header documents what it replaces",
    "tests/test_no_math_random.py": "this rule",
    "tests/test_framework_contract.py": "feeds the framework contract's own math.random rule a bad source on purpose",
}

SOURCE_SUFFIXES = {".py", ".ts", ".tsx", ".js", ".mjs", ".rs"}
SKIP_DIRS = ("archive/", "node_modules/", ".venv/", "target/", "dist/")
GENERATED = ("ts/src/games/house_of_kings_collab/server/bundle.js",)


def tracked_files() -> list[str]:
    out = subprocess.run(["git", "ls-files"], cwd=REPO, capture_output=True, text=True, check=True).stdout
    return [f for f in out.splitlines() if f]


def lua_code_without_comments(text: str) -> str:
    """The Lua text with comments blanked (newlines kept, so line numbers hold)."""
    out: list[str] = []
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if text.startswith("--", i):
            m = re.match(r"--\[(=*)\[", text[i:])
            if m:
                close = "]" + m.group(1) + "]"
                end = text.find(close, i + m.end())
                end = n if end < 0 else end + len(close)
                out.append("".join(ch if ch == "\n" else " " for ch in text[i:end]))
                i = end
            else:
                end = text.find("\n", i)
                end = n if end < 0 else end
                out.append(" " * (end - i))
                i = end
        elif c in "\"'":
            j = i + 1
            while j < n and text[j] != c and text[j] != "\n":
                j += 2 if text[j] == "\\" else 1
            out.append(text[i : j + 1])
            i = j + 1
        else:
            m = re.match(r"\[(=*)\[", text[i:])
            if m:
                close = "]" + m.group(1) + "]"
                end = text.find(close, i + m.end())
                end = n if end < 0 else end + len(close)
                out.append(text[i:end])
                i = end
            else:
                out.append(c)
                i += 1
    return "".join(out)


def is_comment_line(line: str) -> bool:
    return line.lstrip().startswith(("#", "//", "/*", "*", "--"))


def violations(rel: str, text: str) -> list[str]:
    if rel.endswith(".lua"):
        lines = lua_code_without_comments(text).splitlines()
    else:
        lines = [ln if not is_comment_line(ln) else "" for ln in text.splitlines()]
    return [
        f"{rel}:{no}: {ln.strip()[:100]}"
        for no, ln in enumerate(lines, 1)
        if BANNED.search(ln) or BANNED_INDEXED.search(ln)
    ]


def scan() -> list[str]:
    found: list[str] = []
    for rel in tracked_files():
        path = REPO / rel
        suffix = path.suffix
        if rel in ALLOWED or rel in GENERATED or rel.startswith(SKIP_DIRS) or not path.is_file():
            continue
        if suffix != ".lua" and suffix not in SOURCE_SUFFIXES:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        found.extend(violations(rel, text))
    return found


def test_no_math_random_outside_rng_lua():
    found = scan()
    assert not found, (
        "math.random / math.randomseed are banned outside engine/framework/rng.lua "
        "(use Framework.rng.random(instance, m, n) or Framework.rng.default_random(m, n)):\n  "
        + "\n  ".join(found)
    )


def test_allowlist_is_closed_and_every_entry_exists():
    for rel in ALLOWED:
        assert (REPO / rel).is_file(), f"allowlist entry {rel} no longer exists; remove it"
    assert set(ALLOWED) == {
        "engine/framework/rng.lua",
        "tests/test_no_math_random.py",
        "tests/test_framework_contract.py",
    }, "the ban's allowlist is closed: fix the code, do not widen the list"


@pytest.mark.parametrize(
    "source, bad",
    [
        ("local a = math.random(1, 6)", True),
        ("local a = math . random ( 6 )", True),
        ("math.randomseed(os.time())", True),
        ("local f = st.prng or math.random", True),
        ("local f = math['random']", True),
        ('local f = rawget(math, "randomseed")', True),
        ('load("return math.random()")', True),
        ("-- math.random is banned", False),
        ("--[[ math.random\nmath.randomseed ]] local t = 1", False),
        ("--[==[ math.random ]==] local t = 1", False),
        ("local n = Framework.rng.default_random(6)", False),
        ("local r = Framework.rng.random(rng, 1, 6)", False),
        ("local x = mymath.random(1)", False),
    ],
)
def test_ban_detects_the_forms_that_matter(source, bad):
    assert bool(violations("x.lua", source)) is bad

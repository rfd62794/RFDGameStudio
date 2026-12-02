"""Chimera Scrapyard's words are data: this checks that they fit and are complete,
and that the pure-Lua selector picks them by the design's rules."""

import importlib.util
from pathlib import Path

import lupa.lua54
import pytest
import yaml

from studio.loader import load_game_files

pytestmark = pytest.mark.chimera_scrapyard

REPO = Path(__file__).resolve().parents[1]
GAME = REPO / "games" / "chimera_scrapyard"
DIALOGUE = yaml.safe_load((GAME / "dialogue.yaml").read_text(encoding="utf-8"))
LORE = yaml.safe_load((GAME / "lore.yaml").read_text(encoding="utf-8"))
DATA = yaml.safe_load((GAME / "data.yaml").read_text(encoding="utf-8"))

TALKS = DIALOGUE["talks"]
PEOPLE = DIALOGUE["people"]
KINDS = DIALOGUE["kinds"]
CAST = [who for who, person in PEOPLE.items() if "chapter" in person]


def pages_of(talk):
    yield from talk["pages"]
    for reply in talk.get("replies", []):
        yield from reply["pages"]


def fits(lines, limits):
    assert 1 <= len(lines) <= limits["lines"], lines
    for line in lines:
        assert line.strip() and len(line) <= limits["chars"], f"{len(line)}: {line!r}"
        assert line.isascii(), f"the handheld font is ASCII: {line!r}"


@pytest.mark.parametrize("entries", [TALKS, LORE["pieces"]], ids=["talks", "lore"])
def test_ids_are_unique(entries):
    ids = [entry["id"] for entry in entries]
    assert len(ids) == len(set(ids))


@pytest.mark.parametrize("talk", TALKS, ids=lambda talk: talk["id"])
def test_a_talk_fits_the_screen_and_names_real_things(talk):
    limits = DIALOGUE["limits"]
    assert talk["who"] in PEOPLE
    assert talk["when"] in KINDS[talk["kind"]]
    assert 1 <= len(talk["pages"]) <= limits["pages"]
    for speaker, *lines in pages_of(talk):
        assert speaker in PEOPLE
        fits(lines, limits)
    if "about" in talk:
        assert talk["about"] in CAST


def test_every_character_has_every_beat_and_moment():
    have = {(talk["who"], talk["kind"], talk["when"]) for talk in TALKS}
    missing = [
        (who, kind, when)
        for who in CAST
        for kind in ("beat", "moment")
        for when in KINDS[kind]
        if (who, kind, when) not in have
    ]
    assert not missing


def test_every_situation_has_a_line():
    have = {talk["when"] for talk in TALKS if talk["kind"] == "situation"}
    assert set(KINDS["situation"]) <= have


def test_every_character_has_a_hint_to_their_lost_thing():
    about = {talk["about"] for talk in TALKS if talk["kind"] == "hint"}
    assert about == set(CAST)


def test_the_choice_offers_asking_and_taking():
    choices = [talk for talk in TALKS if talk["when"] == "choice"]
    assert choices
    for talk in choices:
        assert [reply["pick"] for reply in talk["replies"]] == ["ask", "take"]


@pytest.mark.parametrize("piece", LORE["pieces"], ids=lambda piece: piece["id"])
def test_lore_fits_and_points_at_something_real(piece):
    fits(piece["text"], LORE["limits"])
    assert piece["about"] in LORE["about"]
    if piece["found_on"] == "part":
        assert piece["ref"] in {part["id"] for part in DATA["parts"]}
    elif piece["found_on"] in ("lost_thing", "rare", "late"):
        assert piece["ref"] in CAST
    else:
        assert piece["found_on"] == "stage"


# ---- the selector -------------------------------------------------------------------


@pytest.fixture(scope="module")
def game():
    """The game's own Lua, as listed in systems.yaml, in one state."""
    files = load_game_files("chimera_scrapyard")
    lua = lupa.lua54.LuaRuntime(unpack_returned_tuples=True)
    save = [(REPO / "engine" / "framework" / f"{name}.lua").read_text(encoding="utf-8")
            for name in ("json", "save")]
    save += [path.read_text(encoding="utf-8") for path in sorted((GAME / "save").glob("*.lua"))]
    lua.execute("\n\n".join([files.engine_source, files.logic, *save]))
    return lua


def lua_value(game, value):
    if isinstance(value, (dict, list)):
        return game.table_from(value, recursive=True)
    return value


def selector(game, **opts):
    table = game.table_from({})
    for key, value in opts.items():
        table[key] = lua_value(game, value)
    return game.globals().dialogue_new(table)


def pick(game, sel, call="dialogue_pick", **ctx):
    talk = game.globals()[call](sel, lua_value(game, ctx))
    return None if talk is None else talk.id


def pages(game, sel, talk_id, **opts):
    talk = next(row for row in sel.data.talks.values() if row.id == talk_id)
    out = game.globals().dialogue_pages(sel, talk, lua_value(game, opts))
    return [(page.who, page.name, list(page.lines.values())) for page in out.values()]


def made_up(*talks):
    """A small talk file: `w` is met in chapter 1, the others are heard anywhere."""
    return {
        "people": {"w": {"name": "W", "chapter": 1}, "handler": {"name": "Handler"},
                   "you": {"name": "You"}},
        "talks": [
            {"id": ident, "who": "w", "kind": kind, "when": when,
             "pages": [["w", ident]], **extra}
            for ident, kind, when, extra in talks
        ],
    }


NO_LORE = {"pieces": []}
EVERY_POOL = made_up(
    ("theme", "theme", "talk", {}),
    ("character", "character", "talk", {}),
    ("moment", "moment", "hello", {}),
    ("situation", "situation", "you_healed", {}),
    ("beat", "beat", "meet", {"once": True}),
)


def test_the_most_specific_pool_wins(game):
    sel = selector(game, data=EVERY_POOL, lore=NO_LORE)
    asked = {"who": "w", "chapter": 1, "beat": "meet", "situation": "you_healed",
             "moment": "hello", "character": True, "theme": True}
    # Each time the pool in front is taken away, the next one answers.
    for pool in ("beat", "situation", "moment", "character", "theme"):
        assert pick(game, sel, **asked) == pool
        del asked[pool]


def test_a_bag_does_not_repeat_until_it_is_used_up(game):
    ids = [f"m{n}" for n in range(5)]
    data = made_up(*[(ident, "moment", "hello", {}) for ident in ids])
    sel = selector(game, data=data, lore=NO_LORE, seed=5)
    for _ in range(3):
        round_of = [pick(game, sel, who="w", chapter=1, moment="hello") for _ in ids]
        assert sorted(round_of) == ids


def test_heard_ids_carry_to_a_new_selector_through_the_record_save(game):
    ids = ["a", "b", "c"]
    data = made_up(*[(ident, "moment", "hello", {}) for ident in ids])
    shape = game.globals().SCRAPYARD_SAVE
    record = shape.new_record()
    first = selector(game, data=data, lore=NO_LORE, seed=1)
    first.heard = record.heard
    said = [pick(game, first, who="w", chapter=1, moment="hello") for _ in range(2)]
    read = shape.unpack_record(shape.pack_record(record))
    assert read[0] is True
    later = selector(game, data=data, lore=NO_LORE, seed=99)
    later.heard = read[1].heard
    assert {pick(game, later, who="w", chapter=1, moment="hello")} == set(ids) - set(said)


def test_a_mid_fight_remark_comes_at_most_once_in_three_turns(game):
    sel = selector(game)
    fell = [turn for turn in range(1, 21)
            if pick(game, sel, "dialogue_remark", who="wobble", chapter=1, turn=turn,
                    situation=["you_healed", "long_fight", "they_broke_yours"])]
    assert fell == [1, 4, 7, 10, 13, 16, 19]


@pytest.mark.parametrize("who, when", [("wobble", "same_move"), ("clank", "long_fight")])
def test_a_remark_on_what_goes_on_is_made_once_a_fight(game, who, when):
    sel = selector(game)
    spent = game.table_from({})
    said = []
    for turn in range(1, 50):
        ctx = game.table_from({"who": who, "chapter": 1, "turn": turn, "situation": when})
        ctx.spent = spent
        talk = game.globals().dialogue_remark(sel, ctx)
        if talk is not None:
            said.append(talk.id)
    assert said and len(said) == len(set(said)), said
    # The next fight starts with nothing spent.
    ctx = game.table_from({"who": who, "chapter": 1, "turn": 99, "situation": when})
    ctx.spent = game.table_from({})
    assert game.globals().dialogue_remark(sel, ctx).id in said


def test_a_story_beat_never_interrupts_a_fight(game):
    sel = selector(game)
    assert pick(game, sel, "dialogue_remark", who="wobble", chapter=1, turn=1,
                beat="meet") is None


def asks(talk):
    """The context under which a once-only talk of the file may come up."""
    own = PEOPLE[talk["who"]].get("chapter")
    chapter = talk.get("chapter") or own or 1
    who = talk["who"] if own else next(w for w in CAST if PEOPLE[w]["chapter"] == chapter)
    kind = "beat" if talk["kind"] == "story" else talk["kind"]
    return {"who": who, "chapter": chapter, kind: talk["when"]}


@pytest.mark.parametrize("talk", [t for t in TALKS if t.get("once") and t["kind"] != "character"],
                         ids=lambda talk: talk["id"])
def test_a_once_talk_is_said_a_single_time(game, talk):
    sel = selector(game)
    said = [pick(game, sel, **asks(talk)) for _ in range(40)]
    assert said.count(talk["id"]) == 1


def test_every_moment_and_beat_of_every_character_can_be_picked(game):
    for who in CAST:
        for kind in ("beat", "moment"):
            for when in KINDS[kind]:
                picked = pick(game, selector(game), who=who, chapter=PEOPLE[who]["chapter"],
                              **{kind: when})
                assert picked and picked.startswith(f"{who}."), (who, kind, when, picked)


# The situations chapter 1 has no line for yet: a gap in the words, reported
# here rather than filled by a builder.
CHAPTER_1_GAPS = {"rematch_after_loss"}


def test_chapter_1_answers_every_situation_but_the_known_gaps(game):
    cast = [who for who in CAST if PEOPLE[who]["chapter"] == 1]
    silent = {
        when for when in KINDS["situation"]
        if not any(pick(game, selector(game), who=who, chapter=1, situation=when)
                   for who in cast)
    }
    assert silent == CHAPTER_1_GAPS


@pytest.mark.parametrize("talk", TALKS, ids=lambda talk: talk["id"])
def test_a_talks_picked_pages_keep_the_screen_limits(game, talk):
    limits = DIALOGUE["limits"]
    sel = selector(game)
    for reply in [r["pick"] for r in talk.get("replies", [])] or [None]:
        told = pages(game, sel, talk["id"], **({"reply": reply} if reply else {}))
        assert 1 <= len(told) <= limits["pages"]
        for who, name, lines in told:
            assert name == PEOPLE[who]["name"]
            fits(lines, limits)


def test_a_bounded_talk_waits_for_its_story_point_and_its_chapter(game):
    data = made_up(("after", "moment", "hello", {"after": 3}),
                   ("before", "moment", "arrive", {"before": 3}))
    sel = selector(game, data=data, lore=NO_LORE)
    assert pick(game, sel, who="w", chapter=1, point=2, moment="hello") is None
    assert pick(game, sel, who="w", chapter=1, point=3, moment="hello") == "after"
    assert pick(game, sel, who="w", chapter=1, point=3, moment="arrive") is None
    assert pick(game, sel, who="w", chapter=1, point=2, moment="arrive") == "before"
    assert pick(game, sel, who="w", chapter=2, point=3, moment="hello") is None


def test_a_person_is_known_by_name_only_in_their_own_chapter(game):
    sel = selector(game)
    who = game.globals().dialogue_who
    assert who(sel, "Junk Queen", 1) == "junk_queen"
    assert who(sel, "Zip", 2) is None
    assert who(sel, "Handler", 3) == "handler"
    assert who(sel, "Nobody", 1) is None


def test_a_hint_is_found_by_speaker_or_subject_and_outlives_its_speaker(game):
    sel = selector(game)
    assert pick(game, sel, "dialogue_hint") is None
    assert pick(game, sel, "dialogue_hint", who="junk_queen") is None
    assert pick(game, sel, "dialogue_hint", about="wobble") == "hint.wobble"
    assert pick(game, sel, "dialogue_hint", who="wobble") == "hint.clank"
    told = pages(game, sel, "hint.wobble", gone={"clank": True})
    assert [(who, name) for who, name, _ in told] == [("handler", "Handler")]


def test_a_piece_of_the_stage_is_found_without_a_speaker(game):
    piece = next(p for p in LORE["pieces"] if p["found_on"] == "stage")
    sel = selector(game, lore={"pieces": [piece]}, data={"people": {}, "talks": []})
    ctx = lua_value(game, {"theme": True, "area": piece["ref"]})
    talk = game.globals().dialogue_pick(sel, ctx)
    (page,) = game.globals().dialogue_pages(sel, talk).values()
    assert page.who is None and list(page.lines.values()) == piece["text"]


# ---- the generated file and the package ------------------------------------------------


def test_talks_lua_is_what_the_script_writes_from_the_yaml():
    spec = importlib.util.spec_from_file_location(
        "scrapyard_dialogue", REPO / "scripts" / "scrapyard_dialogue.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    assert script.main(["--check"]) == 0


def test_the_game_loads_every_talk_of_the_file(game):
    loaded = list(game.globals().SCRAPYARD_DIALOGUE.talks.values())
    assert [row.id for row in loaded] == [talk["id"] for talk in TALKS]
    for row, talk in zip(loaded, TALKS):
        assert [list(page.values()) for page in row.pages.values()] == talk["pages"]


def test_the_package_ships_the_words_and_the_selector():
    systems = yaml.safe_load((GAME / "systems.yaml").read_text(encoding="utf-8"))
    listed = systems["lua_files"]
    assert listed.index("talks.lua") < listed.index("dialogue.lua")
    # The package copies the game's whole folder, so the files beside these go too.
    build = (REPO / "hosts" / "miyoo" / "scripts" / "build.ps1").read_text(encoding="utf-8")
    assert 'Copy-Item -Recurse "$Repo/games/$Game" "$App/content/games/$Game"' in build

"""Chimera Scrapyard's words are data: this checks that they fit and are complete."""

from pathlib import Path

import pytest
import yaml

GAME = Path(__file__).resolve().parents[1] / "games" / "chimera_scrapyard"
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

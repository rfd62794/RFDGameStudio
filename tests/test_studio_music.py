# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""The shared music tool: songs as data, rendered the same way every time."""

import hashlib
import wave
from pathlib import Path

import pytest

from studio.music import SongError, hertz, load, parse, render
from studio.music.__main__ import main

SONGS = Path(__file__).resolve().parents[1] / "studio" / "music" / "songs"
# The samples of the sketch the owner approved on 2026-11-29.
APPROVED = "f9829b8f2229579ac0afbfc12e1c943c1fe640b4a8fad764c037153a7e3b6d16"


def tiny(**changes):
    song = {
        "schema": "studio.song@1.0",
        "rate": 8000,
        "beat_seconds": 0.1,
        "length_beats": 4,
        "voices": {"low": {"wave": "triangle", "volume": 0.3}, "high": {"wave": "square", "volume": 0.2},
                   "brush": {"wave": "noise", "volume": 0.1}},
        "lines": {"a": [["A3", 2], ["-", 2]], "b": [["-", 2], ["E5", 2]], "h": [["-", 1], ["x", 1]]},
        "score": [{"at": 0, "line": "a", "voice": "low"}, {"at": 0, "line": "b", "voice": "high", "player": "friend"},
                  {"at": 0, "line": "h", "voice": "brush"}],
    }
    song.update(changes)
    return song


def test_the_approved_sketch_renders_sample_for_sample():
    samples = render(load(SONGS / "scrapyard_first_sketch.yaml"))
    assert hashlib.sha256(samples).hexdigest() == APPROVED


def test_every_shipped_song_loads_and_plays():
    songs = sorted(SONGS.glob("*.yaml"))
    assert songs
    for path in songs:
        song = load(path)
        samples = render(song)
        assert len(samples) == 2 * int(song.beats * song.beat * song.rate) and any(samples), path.name


def test_rendering_is_the_same_every_time():
    song = parse(tiny())
    assert render(song) == render(song)


def test_a_part_with_a_player_joins_only_when_active():
    song = parse(tiny())
    assert song.players() == ["friend"]
    alone, joined = render(song, active=[]), render(song, active=["friend"])
    assert alone != joined
    assert joined == render(song), "naming every player is the same as playing all"


def test_the_yard_theme_gains_a_player_for_each_name():
    song = load(SONGS / "scrapyard_yard_theme.yaml")
    assert song.players() == ["wobble", "clank", "junk_queen"]
    heard = {render(song, active=song.players()[:n]) for n in range(4)}
    assert len(heard) == 4


def test_notes_have_their_pitch():
    assert hertz("A4") == 440.0
    assert hertz("A5") == 880.0
    assert hertz("A#4") == pytest.approx(466.16, abs=0.01)


@pytest.mark.parametrize(
    "changes, words",
    [
        ({"voices": {"low": {"wave": "kazoo", "volume": 1}}, "score": []}, "kazoo"),
        ({"score": [{"at": 0, "line": "a", "voice": "nobody"}]}, "nobody"),
        ({"score": [{"at": 0, "line": "missing", "voice": "low"}]}, "missing"),
        ({"lines": {"a": [["H2", 1]]}, "score": [{"at": 0, "line": "a", "voice": "low"}]}, "H2"),
        ({"lines": {"a": [["A3", 0]]}, "score": []}, "positive finite"),
        ({"lines": {"a": [["A3", float("nan")]]}, "score": []}, "finite number"),
        ({"length_beats": 0}, "positive"),
        ({"beat_seconds": float("nan")}, "finite"),
        ({"beat_seconds": float("inf")}, "finite"),
        ({"rate": 1e999}, "whole number"),
        ({"score": [{"at": -1, "line": "a", "voice": "low"}]}, "not negative"),
        ({"score": [{"at": "soon", "line": "a", "voice": "low"}]}, "finite number"),
        ({"score": [{"at": float("nan"), "line": "a", "voice": "low"}]}, "finite number"),
        ({"score": [{"at": 0, "line": "a", "voice": "low", "player": 5}]}, "names a player"),
        ({"score": [{"at": 0, "line": "a", "voice": ["low"]}]}, "voice and a line"),
        ({"voices": {"low": {"wave": "triangle", "volume": "loud"}}, "score": []}, "finite number"),
        ({"voices": {"low": {"wave": "triangle", "volume": 0.3, "ring": "yes"}}, "score": []}, "true or false"),
        # ADR-029: the schema line is required and checked.
        ({"schema": None}, "schema must be"),
        ({"schema": "studio.song"}, "schema must be"),
        ({"schema": "studio.rules@1.0"}, "schema must be"),
        ({"schema": "studio.song@2.0"}, "not readable here"),
        ({"schema": "studio.song@1.1"}, "not readable here"),
        # ADR-029: an unknown word is refused at load, at the top level too.
        ({"levle": 100}, "unknown key 'levle'"),
        ({"score": [{"at": 0, "line": "a", "voice": "low", "when": "friend"}]}, "reserved for rules"),
        ({"then": {}}, "reserved for rules"),
        ({"voices": {"low": {"wave": "triangle", "volume": 0.3, "loud": True}}, "score": []}, "unknown key 'loud'"),
        # Notes are pairs; numbers are numbers.
        ({"lines": {"a": ["-1"]}, "score": []}, "pair of name and length"),
        ({"lines": {"a": ["A4"]}, "score": []}, "pair of name and length"),
        ({"lines": {"a": [["A3", True]]}, "score": []}, "finite number"),
        ({"lines": {"a": [["A3", "2"]]}, "score": []}, "finite number"),
        ({"length_beats": "4"}, "finite number"),
        ({"level": True}, "whole number"),
    ],
)
def test_bad_song_data_is_refused_by_name(changes, words):
    with pytest.raises(SongError, match=words):
        parse(tiny(**changes))


def test_a_song_without_its_schema_line_is_refused():
    song = tiny()
    del song["schema"]
    with pytest.raises(SongError, match="missing schema"):
        parse(song)


def test_every_shipped_song_declares_its_schema():
    for path in sorted(SONGS.glob("*.yaml")):
        assert "\nschema: studio.song@1.0\n" in path.read_text(encoding="utf-8"), path.name


def test_active_must_be_a_list_of_names_not_one_string():
    with pytest.raises(SongError, match="not one string"):
        render(parse(tiny()), active="friend")


def test_load_refuses_unreadable_and_malformed_files(tmp_path):
    with pytest.raises(SongError, match="cannot read"):
        load(tmp_path / "missing.yaml")
    bad = tmp_path / "bad.yaml"
    bad.write_text("voices: [unclosed", encoding="utf-8")
    with pytest.raises(SongError, match="not valid YAML"):
        load(bad)
    binary = tmp_path / "bin.yaml"
    binary.write_bytes(b"\xff\xfe\x00")
    with pytest.raises(SongError, match="cannot read"):
        load(binary)


def test_the_command_writes_a_wav_and_refuses_an_unknown_player(tmp_path, capsys):
    out = tmp_path / "theme.wav"
    theme = str(SONGS / "scrapyard_yard_theme.yaml")
    assert main([theme, str(out), "--active", "wobble"]) == 0
    with wave.open(str(out), "rb") as written:
        assert (written.getnchannels(), written.getsampwidth(), written.getframerate()) == (1, 2, 22050)
    assert main([theme, str(out), "--active", "nobody"]) == 1
    assert "nobody" in capsys.readouterr().err

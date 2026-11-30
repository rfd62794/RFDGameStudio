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
        "rate": 8000,
        "beat_seconds": 0.1,
        "length_beats": 4,
        "voices": {"low": {"wave": "triangle", "volume": 0.3}, "high": {"wave": "square", "volume": 0.2},
                   "brush": {"wave": "noise", "volume": 0.1}},
        "lines": {"a": [["A3", 2], ["-", 2]], "b": [["-", 2], ["E5", 2]], "h": [["-", 1], ["x", 1]]},
        "score": [{"at": 0, "line": "a", "voice": "low"}, {"at": 0, "line": "b", "voice": "high", "when": "friend"},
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


def test_a_part_with_when_joins_only_when_active():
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
        ({"lines": {"a": [["A3", 0]]}, "score": []}, "positive length"),
        ({"length_beats": 0}, "positive"),
    ],
)
def test_bad_song_data_is_refused_by_name(changes, words):
    with pytest.raises(SongError, match=words):
        parse(tiny(**changes))


def test_the_command_writes_a_wav_and_refuses_an_unknown_player(tmp_path, capsys):
    out = tmp_path / "theme.wav"
    theme = str(SONGS / "scrapyard_yard_theme.yaml")
    assert main([theme, str(out), "--active", "wobble"]) == 0
    with wave.open(str(out), "rb") as written:
        assert (written.getnchannels(), written.getsampwidth(), written.getframerate()) == (1, 2, 22050)
    assert main([theme, str(out), "--active", "nobody"]) == 1
    assert "nobody" in capsys.readouterr().err

"""Sound effects as data: the YAML schema, the WAV renderer and the generated TS table."""

import re
import wave
from pathlib import Path

import pytest

from studio.music import sfx, sfx_ts
from studio.music.sfx import SfxError

SFX = Path(__file__).resolve().parents[1] / "studio" / "music" / "sfx"
GENERATED = Path(__file__).resolve().parents[1] / "ts" / "src" / "engine" / "shared" / "sfx" / "events.generated.ts"


def tiny(**changes):
    data = {
        "events": {
            "ding": [{"type": "sine", "from": 440, "to": 880, "dur": 0.1, "vol": 0.2}],
            "thud": [{"kind": "noise", "dur": 0.1, "vol": 0.3, "filterType": "lowpass", "filterFreq": 800}],
        }
    }
    data.update(changes)
    return data


def test_every_shipped_sfx_file_loads_and_each_event_sounds_and_repeats():
    files = sorted(SFX.glob("*.yaml"))
    assert files
    for path in files:
        data = sfx.load(path)
        for name in data.events:
            first, second = sfx.render(data, name), sfx.render(data, name)
            assert first == second, f"{path.name}:{name} is not deterministic"
            assert any(first), f"{path.name}:{name} renders silence"


def test_a_tone_event_and_a_noise_event_render_non_silence():
    data = sfx.parse(tiny())
    tone, noise = sfx.render(data, "ding"), sfx.render(data, "thud")
    assert any(tone) and any(noise)
    assert tone != noise


def test_the_wav_written_has_a_valid_header(tmp_path):
    data = sfx.load(SFX / "shared.yaml")
    out = tmp_path / "hit.wav"
    sfx.write_wav(data, "hit", out)
    with wave.open(str(out), "rb") as written:
        assert (written.getnchannels(), written.getsampwidth(), written.getframerate()) == (1, 2, 22050)
        assert written.getnframes() > 0


def test_the_command_writes_a_wav_per_event_and_refuses_an_unknown_one(tmp_path, capsys):
    assert sfx.main([str(SFX / "chimera_scrapyard.yaml"), str(tmp_path)]) == 0
    for name in ("select", "back", "hit", "break", "win", "lose"):
        with wave.open(str(tmp_path / f"{name}.wav"), "rb") as written:
            assert written.getnframes() > 0, name
    assert sfx.main([str(SFX / "chimera_scrapyard.yaml"), str(tmp_path), "--only", "boop"]) == 1
    assert "boop" in capsys.readouterr().err


def test_regenerating_the_ts_table_is_a_no_op():
    assert sfx_ts.render() == GENERATED.read_text(encoding="utf-8")


def test_the_check_flag_passes_and_fails_cleanly(tmp_path, monkeypatch, capsys):
    assert sfx_ts.main(["--check"]) == 0
    drift = tmp_path / "events.generated.ts"
    drift.write_text("drift\n", encoding="utf-8")
    monkeypatch.setattr(sfx_ts, "GENERATED", drift)
    assert sfx_ts.main(["--check"]) == 1
    assert "out of date" in capsys.readouterr().err


@pytest.mark.parametrize(
    "change, words",
    [
        ({"events": {"ding": [{"type": "kazoo", "from": 440, "dur": 0.1, "vol": 0.2}]}}, "kazoo"),
        ({"events": {"ding": [{"kind": "sparkle"}]}}, "sparkle"),
        ({"events": {"ding": [{"from": 440, "dur": 0.1, "vol": 0.2}]}}, "'type'"),
        ({"events": {"ding": [{"type": "sine", "dur": 0.1, "vol": 0.2}]}}, "'from'"),
        ({"events": {"ding": [{"type": "sine", "from": 440, "dur": 0.1, "vol": 0.2, "wobble": 1}]}}, "wobble"),
        ({"events": {"thud": [{"kind": "noise", "dur": 0.1, "vol": 0.3, "type": "sine"}]}}, "'type'"),
        ({"events": {"ding": [{"type": "sine", "from": 440, "dur": 0.1, "vol": 2}]}}, "vol"),
        ({"events": {"ding": [{"type": "sine", "from": -5, "dur": 0.1, "vol": 0.2}]}}, "positive"),
        ({"events": {"ding": [{"type": "sine", "from": float("nan"), "dur": 0.1, "vol": 0.2}]}}, "finite"),
        ({"events": {"ding": [{"type": "sine", "from": 440, "dur": float("inf"), "vol": 0.2}]}}, "finite"),
        ({"events": {"thud": [{"kind": "noise", "dur": 0.1, "vol": 0.3, "filterType": "wobble"}]}}, "wobble"),
        ({"events": {"ding": [{"type": "sine", "from": 440, "dur": 0.1, "vol": 0.2}]}, "bogus": 1}, "bogus"),
        ({"events": {}}, "non-empty"),
        ({"events": {"9lives": [{"type": "sine", "from": 440, "dur": 0.1, "vol": 0.2}]}}, "9lives"),
    ],
)
def test_bad_sfx_data_is_refused_by_name(change, words):
    with pytest.raises(SfxError, match=re.escape(words)):
        sfx.parse(tiny(**change))

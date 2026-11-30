"""Sound effects as data, synthesised from plain waves. No samples, standard library plus YAML.

An sfx file names its events; an event is an ordered list of notes, the same shape as
``ts/src/engine/shared/sfx/types.ts``: a tone (``type`` oscillator, ``from`` Hz, optional ``to``
Hz sweep, ``at`` delay s, ``dur`` s, ``vol`` 0..1, optional ``attack`` s) or a filtered noise
burst (``kind: noise``, ``at``, ``dur``, ``vol``, ``attack``, optional ``filterType``,
``filterFreq``, ``filterQ``). Same field names, same optionality — the YAML round-trips to the
TS shapes without translation loss.

Rendering is deterministic: the same data gives the same bytes.
"""

from __future__ import annotations

import argparse
import math
import random
import re
import struct
import sys
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from studio.music.synth import _wave_at

MIN_GAIN = 0.005  # matches SFX_MIN_GAIN in ts/src/engine/shared/sfx/engine.ts
_TAIL = 0.02  # the engine lets each note ring this long past its envelope
OSCILLATORS = ("sine", "square", "sawtooth", "triangle")
FILTERS = ("lowpass", "highpass", "bandpass", "notch", "allpass", "peaking", "lowshelf", "highshelf")
# Filters that need only type/freq/Q (peaking and the shelves also need a gain the schema does
# not carry, so they parse but cannot render).
RENDERABLE_FILTERS = ("lowpass", "highpass", "bandpass", "notch", "allpass")
_NAME = re.compile(r"[a-zA-Z_][a-zA-Z0-9_]*")
_TOP_KEYS = {"rate", "level", "events", "docs"}
_TONE_KEYS = {"kind", "type", "from", "to", "at", "dur", "vol", "attack"}
_NOISE_KEYS = {"kind", "at", "dur", "vol", "attack", "filterType", "filterFreq", "filterQ"}


class SfxError(ValueError):
    """The sfx data cannot be rendered as written."""


@dataclass(frozen=True)
class ToneNote:
    type: str
    from_hz: float
    to_hz: float | None = None
    at: float = 0.0
    dur: float = 0.0
    vol: float = 0.0
    attack: float = 0.0


@dataclass(frozen=True)
class NoiseNote:
    at: float = 0.0
    dur: float = 0.0
    vol: float = 0.0
    attack: float = 0.0
    filter_type: str | None = None
    filter_freq: float | None = None
    filter_q: float | None = None


Note = ToneNote | NoiseNote


@dataclass(frozen=True)
class SfxFile:
    rate: int
    level: int
    events: dict[str, list[Note]]
    docs: dict[str, str]


def _num(value: Any, key: str, where: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise SfxError(f"{where}: {key} must be a number")
    if not math.isfinite(value):
        raise SfxError(f"{where}: {key} must be finite")
    return float(value)


def _note(data: Any, where: str) -> Note:
    if not isinstance(data, dict):
        raise SfxError(f"{where}: a note is a mapping")
    kind = data.get("kind", "tone")
    if kind == "noise":
        for key in data:
            if key not in _NOISE_KEYS:
                raise SfxError(f"{where}: unknown noise field {key!r}")
        for key in ("dur", "vol"):
            if key not in data:
                raise SfxError(f"{where}: noise needs {key!r}")
        note = NoiseNote(
            at=_num(data.get("at", 0.0), "at", where),
            dur=_num(data["dur"], "dur", where),
            vol=_num(data["vol"], "vol", where),
            attack=_num(data.get("attack", 0.0), "attack", where),
            filter_type=data.get("filterType"),
            filter_freq=None if "filterFreq" not in data else _num(data["filterFreq"], "filterFreq", where),
            filter_q=None if "filterQ" not in data else _num(data["filterQ"], "filterQ", where),
        )
        if note.at < 0 or note.dur <= 0 or note.attack < 0:
            raise SfxError(f"{where}: dur is positive; at and attack are not negative")
        if not 0 <= note.vol <= 1:
            raise SfxError(f"{where}: vol is 0 to 1")
        if note.filter_type is not None and note.filter_type not in FILTERS:
            raise SfxError(f"{where}: unknown filterType {note.filter_type!r}")
        if note.filter_freq is not None and note.filter_freq <= 0:
            raise SfxError(f"{where}: filterFreq is positive")
        if note.filter_q is not None and note.filter_q <= 0:
            raise SfxError(f"{where}: filterQ is positive")
        return note
    if kind != "tone":
        raise SfxError(f"{where}: unknown kind {kind!r}")
    for key in data:
        if key not in _TONE_KEYS:
            raise SfxError(f"{where}: unknown tone field {key!r}")
    for key in ("type", "from", "dur", "vol"):
        if key not in data:
            raise SfxError(f"{where}: a tone needs {key!r}")
    note = ToneNote(
        type=data["type"],
        from_hz=_num(data["from"], "from", where),
        to_hz=None if "to" not in data else _num(data["to"], "to", where),
        at=_num(data.get("at", 0.0), "at", where),
        dur=_num(data["dur"], "dur", where),
        vol=_num(data["vol"], "vol", where),
        attack=_num(data.get("attack", 0.0), "attack", where),
    )
    if note.type not in OSCILLATORS:
        raise SfxError(f"{where}: unknown oscillator {note.type!r}")
    if note.from_hz <= 0 or (note.to_hz is not None and note.to_hz <= 0):
        raise SfxError(f"{where}: from and to are positive Hz")
    if note.at < 0 or note.dur <= 0 or note.attack < 0:
        raise SfxError(f"{where}: dur is positive; at and attack are not negative")
    if not 0 <= note.vol <= 1:
        raise SfxError(f"{where}: vol is 0 to 1")
    return note


def parse(data: Any) -> SfxFile:
    """Checks sfx data and returns it as a :class:`SfxFile`."""
    if not isinstance(data, dict):
        raise SfxError("an sfx file is a mapping")
    for key in data:
        if key not in _TOP_KEYS:
            raise SfxError(f"unknown top-level field {key!r}")
    events = data.get("events")
    if not isinstance(events, dict) or not events:
        raise SfxError("an sfx file needs a non-empty 'events' mapping")
    docs = data.get("docs", {})
    if not isinstance(docs, dict) or any(not isinstance(v, str) for v in docs.values()):
        raise SfxError("'docs' maps event names to text")
    parsed: dict[str, list[Note]] = {}
    for name, notes in events.items():
        if not isinstance(name, str) or not _NAME.fullmatch(name):
            raise SfxError(f"bad event name {name!r}: letters, digits and _ only, not a leading digit")
        if not isinstance(notes, list):
            raise SfxError(f"event {name!r}: an event is a list of notes")
        parsed[name] = [_note(note, f"{name}[{i}]") for i, note in enumerate(notes)]
    rate = _num(data.get("rate", 22050), "rate", "file")
    level = _num(data.get("level", 26000), "level", "file")
    if rate <= 0 or not rate.is_integer() or not 0 < level <= 32767 or not level.is_integer():
        raise SfxError("rate is a positive whole number; level is 1 to 32767")
    return SfxFile(
        rate=int(rate), level=int(level), events=parsed, docs={str(k): v for k, v in docs.items()}
    )


def load(path: Path | str) -> SfxFile:
    return parse(yaml.safe_load(Path(path).read_text(encoding="utf-8")))


def _envelope(vol: float, attack: float, dur: float) -> tuple[float, float, float, float]:
    """(start, peak, attack_end, end) — the same math as gainEnvelope() in engine.ts."""
    peak = min(max(vol, MIN_GAIN), 1.0)
    a = max(0.0, min(attack, max(dur, 0.0)))
    end = max(dur, a, 0.001)
    return (MIN_GAIN if a > 0 else peak, peak, a, end)


def _gain_at(start: float, peak: float, a: float, end: float, t: float) -> float:
    if a > 0 and t < a:
        return start * (peak / start) ** (t / a)
    if t >= end or end - a <= 0:
        return MIN_GAIN
    return peak * (MIN_GAIN / peak) ** ((t - a) / (end - a))


def _osc_at(kind: str, phase: float) -> float:
    if kind == "sawtooth":
        return 2 * (phase % 1.0) - 1
    return _wave_at(kind, phase)


def _biquad(samples: list[float], kind: str, f0: float, q: float, rate: int) -> list[float]:
    """RBJ biquad, direct form I. f0 mirrors the engine's Math.max(freq, 10) floor."""
    f0 = min(max(f0, 10.0), rate / 2 - 1)
    w0 = 2 * math.pi * f0 / rate
    cw, sw = math.cos(w0), math.sin(w0)
    alpha = sw / (2 * q)
    if kind == "lowpass":
        b0, b1, b2 = (1 - cw) / 2, 1 - cw, (1 - cw) / 2
    elif kind == "highpass":
        b0, b1, b2 = (1 + cw) / 2, -(1 + cw), (1 + cw) / 2
    elif kind == "bandpass":
        b0, b1, b2 = sw / 2, 0.0, -sw / 2
    elif kind == "notch":
        b0, b1, b2 = 1.0, -2 * cw, 1.0
    else:  # allpass
        b0, b1, b2 = 1 - alpha, -2 * cw, 1 + alpha
    a0, a1, a2 = 1 + alpha, -2 * cw, 1 - alpha
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    x1 = x2 = y1 = y2 = 0.0
    out = []
    for x in samples:
        y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, x, y1, y
        out.append(y)
    return out


def _end(note: Note) -> float:
    return max(note.dur, 0.001)


def _tone(track: list[float], rate: int, note: ToneNote) -> None:
    env = _envelope(note.vol, note.attack, note.dur)
    first, count = int(round(note.at * rate)), int(round(env[3] * rate))
    phase = 0.0
    for i in range(count):
        if first + i >= len(track):
            break
        t = i / rate
        freq = note.from_hz
        if note.to_hz is not None:
            freq *= (note.to_hz / note.from_hz) ** (t / env[3])
        phase += freq / rate
        track[first + i] += _gain_at(*env, t) * _osc_at(note.type, phase)


def _noise(track: list[float], rate: int, note: NoiseNote, seed: int, where: str) -> None:
    env = _envelope(note.vol, note.attack, note.dur)
    first, count = int(round(note.at * rate)), int(round(env[3] * rate))
    rng = random.Random(seed)
    raw = [rng.uniform(-1, 1) for _ in range(count)]
    if note.filter_type is not None:
        if note.filter_type not in RENDERABLE_FILTERS:
            raise SfxError(
                f"{where}: filterType {note.filter_type!r} needs a gain the schema does not carry"
            )
        raw = _biquad(
            raw,
            note.filter_type,
            note.filter_freq if note.filter_freq is not None else 1000.0,
            note.filter_q if note.filter_q is not None else 1.0,
            rate,
        )
    for i in range(count):
        if first + i >= len(track):
            break
        track[first + i] += _gain_at(*env, i / rate) * raw[i]


def render(data: SfxFile, name: str) -> bytes:
    """Signed 16-bit mono samples for one named event."""
    if name not in data.events:
        raise SfxError(f"no event named {name!r}")
    notes = data.events[name]
    span = max((note.at + _end(note) for note in notes), default=0.0) + _TAIL
    track = [0.0] * max(1, int(math.ceil(span * data.rate)))
    seed = int.from_bytes(name.encode("utf-8"), "little")
    for index, note in enumerate(notes):
        if isinstance(note, NoiseNote):
            _noise(track, data.rate, note, seed * 131 + index, f"{name}[{index}]")
        else:
            _tone(track, data.rate, note)
    peak = max(1.0, max((abs(v) for v in track), default=0.0))
    return b"".join(struct.pack("<h", int(v / peak * data.level)) for v in track)


def write_wav(data: SfxFile, name: str, path: Path | str) -> None:
    samples = render(data, name)
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(data.rate)
        out.writeframes(samples)


def write_all(data: SfxFile, out_dir: Path | str) -> list[Path]:
    """One ``<name>.wav`` per event, in the file's order."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    paths = []
    for name in data.events:
        path = out / f"{name}.wav"
        write_wav(data, name, path)
        paths.append(path)
    return paths


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="studio.music.sfx",
        description="Render an sfx YAML file to one WAV per event.",
    )
    parser.add_argument("sfx")
    parser.add_argument("out", help="directory the <name>.wav files go in")
    parser.add_argument("--only", help="render just this event")
    args = parser.parse_args(argv)
    try:
        data = load(args.sfx)
        if args.only is not None and args.only not in data.events:
            raise SfxError(f"no event named {args.only!r}; this file has {sorted(data.events)}")
        names = [args.only] if args.only is not None else list(data.events)
        out = Path(args.out)
        out.mkdir(parents=True, exist_ok=True)
        for name in names:
            write_wav(data, name, out / f"{name}.wav")
            print(f"{out / (name + '.wav')}: {len(data.events[name])} note(s)")
    except (OSError, SfxError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

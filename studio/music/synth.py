# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Songs as data, synthesised from plain waves. No samples, standard library plus YAML.

A song names its voices (how something sounds), its lines (notes) and a score (which line is played
by which voice at which beat). A score entry may carry ``when``: it is played only if that name is in
the ``active`` set given to :func:`render`, so a theme can gain a player as a game goes on.

Rendering is deterministic: the same song and ``active`` set give the same bytes.
"""

from __future__ import annotations

import math
import random
import struct
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable

import yaml

WAVES = ("sine", "square", "pulse", "triangle", "noise")
REST = "-"
_SEMITONES = {"C": -9, "D": -7, "E": -5, "F": -4, "G": -2, "A": 0, "B": 2}
_NOISE_SAMPLES = 900
_NOISE_FADE = 200


class SongError(ValueError):
    """The song data cannot be played as written."""


@dataclass(frozen=True)
class Voice:
    wave: str
    volume: float
    wobble: float = 0.0
    ring: bool = False


@dataclass(frozen=True)
class Part:
    at: float
    line: str
    voice: str
    when: str | None = None


@dataclass(frozen=True)
class Song:
    rate: int
    beat: float
    beats: float
    level: int
    voices: dict[str, Voice]
    lines: dict[str, list[tuple[str, float]]]
    score: list[Part]

    @property
    def seconds(self) -> float:
        return self.beats * self.beat

    def players(self) -> list[str]:
        """The names that can join through ``when``, in the order they first appear."""
        return list(dict.fromkeys(part.when for part in self.score if part.when))


def hertz(note: str) -> float:
    """Frequency of a note such as ``A4`` or ``F#3``."""
    name, sharp, octave = note[:1], note[1:2] == "#", note[2:] if note[1:2] == "#" else note[1:]
    if name not in _SEMITONES or not octave.isdigit():
        raise SongError(f"unknown note {note!r}")
    step = _SEMITONES[name] + (1 if sharp else 0)
    return 440.0 * 2 ** ((step + 12 * (int(octave) - 4)) / 12)


def _number(value: Any, what: str) -> None:
    """Refuses anything but a finite int/float - a string parses, then crashes the render."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise SongError(f"{what} must be a finite number, got {value!r}")


def parse(data: Any) -> Song:
    """Checks song data and returns it as a :class:`Song`."""
    if not isinstance(data, dict):
        raise SongError("a song is a mapping")
    try:
        voices = {name: Voice(**spec) for name, spec in data["voices"].items()}
        lines = {
            name: [(str(note), float(length)) for note, length in notes]
            for name, notes in data["lines"].items()
        }
        score = [Part(**entry) for entry in data["score"]]
        song = Song(
            rate=int(data.get("rate", 22050)),
            beat=float(data["beat_seconds"]),
            beats=float(data["length_beats"]),
            level=int(data.get("level", 26000)),
            voices=voices,
            lines=lines,
            score=score,
        )
    except (KeyError, TypeError, AttributeError, ValueError, OverflowError) as error:
        raise SongError(f"song data is incomplete or misshapen: {error}") from error
    if not (math.isfinite(song.beat) and math.isfinite(song.beats)):
        raise SongError("beat_seconds and length_beats must be finite")
    if song.rate <= 0 or song.beat <= 0 or song.beats <= 0 or not 0 < song.level <= 32767:
        raise SongError("rate, beat_seconds and length_beats are positive; level is 1 to 32767")
    for name, voice in voices.items():
        if voice.wave not in WAVES:
            raise SongError(f"voice {name!r}: unknown wave {voice.wave!r}")
        _number(voice.volume, f"voice {name!r} volume")
        _number(voice.wobble, f"voice {name!r} wobble")
        if not isinstance(voice.ring, bool):
            raise SongError(f"voice {name!r}: ring is true or false")
    for part in score:
        _number(part.at, "score 'at'")
        if part.at < 0:
            raise SongError(f"score 'at' is a beat position, not negative: {part.at!r}")
        if not isinstance(part.voice, str) or not isinstance(part.line, str):
            raise SongError(f"score names a voice and a line: {part!r}")
        if part.when is not None and not isinstance(part.when, str):
            raise SongError(f"score 'when' names a player: {part.when!r}")
        if part.voice not in voices:
            raise SongError(f"score: unknown voice {part.voice!r}")
        if part.line not in lines:
            raise SongError(f"score: unknown line {part.line!r}")
    for name, notes in lines.items():
        for note, length in notes:
            if not math.isfinite(length) or length <= 0:
                raise SongError(f"line {name!r}: a note needs a positive finite length")
    for part in score:
        if voices[part.voice].wave != "noise":
            for note, _ in lines[part.line]:
                if note != REST:
                    hertz(note)
    return song


def load(path: Path | str) -> Song:
    try:
        text = Path(path).read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as error:
        raise SongError(f"cannot read song file {path}: {error}") from error
    try:
        data = yaml.safe_load(text)
    except yaml.YAMLError as error:
        raise SongError(f"song file {path} is not valid YAML: {error}") from error
    return parse(data)


def _wave_at(kind: str, phase: float) -> float:
    p = phase % 1.0
    if kind == "square":
        return 1.0 if p < 0.5 else -1.0
    if kind == "pulse":
        return 1.0 if p < 0.25 else -1.0
    if kind == "triangle":
        return 4 * abs(p - 0.5) - 1
    return math.sin(2 * math.pi * p)


def _tone(track: list[float], song: Song, start: float, note: str, length: float, voice: Voice) -> None:
    rate = song.rate
    first, count = int(start * song.beat * rate), int(length * song.beat * rate)
    phase, frequency = 0.0, hertz(note)
    for i in range(count):
        if first + i >= len(track):
            break
        t = i / rate
        phase += frequency * (1 + voice.wobble * math.sin(2 * math.pi * 6 * t)) / rate
        attack = min(1.0, i / 120)
        decay = math.exp(-5 * t) if voice.ring else 1 - 0.55 * (i / count)
        value = _wave_at(voice.wave, phase)
        if voice.ring:
            value = 0.6 * value + 0.4 * _wave_at("sine", phase * 2.76)
        release = min(1.0, (count - i) / 300)
        track[first + i] += voice.volume * attack * decay * release * value


def _hit(track: list[float], song: Song, start: float, seed: int, voice: Voice) -> None:
    first = int(start * song.beat * song.rate)
    noise = random.Random(seed)
    for i in range(_NOISE_SAMPLES):
        if first + i >= len(track):
            break
        track[first + i] += voice.volume * math.exp(-i / _NOISE_FADE) * noise.uniform(-1, 1)


def render(song: Song, active: Iterable[str] | None = None) -> bytes:
    """Signed 16-bit mono samples. ``active=None`` plays every part."""
    wanted = None if active is None else set(active)
    track = [0.0] * int(song.beats * song.beat * song.rate)
    for part in song.score:
        if part.when and wanted is not None and part.when not in wanted:
            continue
        voice = song.voices[part.voice]
        offset = 0.0
        for note, length in song.lines[part.line]:
            if note != REST:
                if voice.wave == "noise":
                    _hit(track, song, part.at + offset, int(offset), voice)
                else:
                    _tone(track, song, part.at + offset, note, length, voice)
            offset += length
    peak = max(1.0, max((abs(v) for v in track), default=0.0))
    return b"".join(struct.pack("<h", int(v / peak * song.level)) for v in track)


def write_wav(song: Song, path: Path | str, active: Iterable[str] | None = None) -> None:
    samples = render(song, active)
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(song.rate)
        out.writeframes(samples)

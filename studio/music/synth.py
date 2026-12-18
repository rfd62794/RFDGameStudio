# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""Songs as data, synthesised from plain waves. No samples, standard library plus YAML.

A song names its voices (how something sounds), its lines (notes) and a score (which line is played
by which voice at which beat). A score entry may carry ``player``: it is played only if that name is
in the ``active`` set given to :func:`render`, so a theme can gain a player as a game goes on.

A song file follows ADR-029: it starts with ``schema: studio.song@1.0`` and its words are split into
hard and soft (see :data:`HARD_FIELDS` and :data:`SOFT_FIELDS`). An unknown key is refused at load.
A song holds no logic, so it uses neither ``when`` nor ``then``.

Rendering is deterministic: the same song and ``active`` set give the same bytes.
"""

from __future__ import annotations

import math
import random
import re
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

SCHEMA = "studio.song"
SCHEMA_VERSION = (1, 0)
_SCHEMA_LINE = re.compile(r"(?P<name>[a-z][a-z0-9_.]*)@(?P<major>\d+)\.(?P<minor>\d+)")

# ADR-029: which words the code decides on (hard) and which it only uses as values (soft).
HARD_FIELDS = (
    "schema",
    "voices: voice names (ids)",
    "lines: line names (ids)",
    "voice.wave: one of " + ", ".join(WAVES),
    "score.voice, score.line: refer to a voice and a line by name",
    "score.player: the name that lets a part join",
    "every key name",
)
SOFT_FIELDS = (
    "rate", "beat_seconds", "length_beats", "level",
    "voice.volume", "voice.wobble", "voice.ring",
    "line notes and lengths", "score.at",
)
_TOP_KEYS = ("schema", "rate", "beat_seconds", "length_beats", "level", "voices", "lines", "score")
_REQUIRED_KEYS = ("schema", "beat_seconds", "length_beats", "voices", "lines", "score")
_RESERVED_KEYS = ("when", "then")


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
    player: str | None = None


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
        """The names that can join through ``player``, in the order they first appear."""
        return list(dict.fromkeys(part.player for part in self.score if part.player))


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


def _check_schema(value: Any) -> None:
    """ADR-029: ``schema: studio.song@<major.minor>``; same major, a minor no newer than this code."""
    match = _SCHEMA_LINE.fullmatch(value) if isinstance(value, str) else None
    if match is None or match["name"] != SCHEMA:
        raise SongError(f"schema must be {SCHEMA}@<major.minor>, got {value!r}")
    major, minor = int(match["major"]), int(match["minor"])
    if major != SCHEMA_VERSION[0] or minor > SCHEMA_VERSION[1]:
        known = f"{SCHEMA}@{SCHEMA_VERSION[0]}.{SCHEMA_VERSION[1]}"
        raise SongError(f"schema {value!r} is not readable here; this code reads {known}")


def _check_keys(entry: Any, allowed: Iterable[str], where: str) -> None:
    """Refuses unknown and reserved keys by name, before the data is unpacked."""
    if not isinstance(entry, dict):
        raise SongError(f"{where} is a mapping, got {entry!r}")
    for key in entry:
        if key in _RESERVED_KEYS:
            raise SongError(f"{where}: {key!r} is reserved for rules; a song holds no logic (ADR-029)")
        if key not in allowed:
            raise SongError(f"{where}: unknown key {key!r}")


def _note(entry: Any, line: str) -> tuple[str, float]:
    if not isinstance(entry, (list, tuple)) or len(entry) != 2 or not isinstance(entry[0], str):
        raise SongError(f"line {line!r}: a note is a pair of name and length, got {entry!r}")
    _number(entry[1], f"line {line!r} length")
    return entry[0], float(entry[1])


def parse(data: Any) -> Song:
    """Checks song data and returns it as a :class:`Song`."""
    if not isinstance(data, dict):
        raise SongError("a song is a mapping")
    _check_keys(data, _TOP_KEYS, "song")
    missing = [key for key in _REQUIRED_KEYS if key not in data]
    if missing:
        raise SongError(f"song is missing {', '.join(missing)}")
    _check_schema(data["schema"])
    for key in ("rate", "level"):
        if key in data and (isinstance(data[key], bool) or not isinstance(data[key], int)):
            raise SongError(f"{key} must be a whole number, got {data[key]!r}")
    for key in ("beat_seconds", "length_beats"):
        _number(data[key], key)
    for key in ("voices", "lines"):
        if not isinstance(data[key], dict):
            raise SongError(f"{key} is a mapping of names")
    if not isinstance(data["score"], list):
        raise SongError("score is a list of parts")
    for name, spec in data["voices"].items():
        _check_keys(spec, ("wave", "volume", "wobble", "ring"), f"voice {name!r}")
    for entry in data["score"]:
        _check_keys(entry, ("at", "line", "voice", "player"), "score entry")
    try:
        voices = {name: Voice(**spec) for name, spec in data["voices"].items()}
        lines = {}
        for name, notes in data["lines"].items():
            if not isinstance(notes, list):
                raise SongError(f"line {name!r} is a list of notes")
            lines[name] = [_note(entry, name) for entry in notes]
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
        if part.player is not None and not isinstance(part.player, str):
            raise SongError(f"score 'player' names a player: {part.player!r}")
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
    if isinstance(active, str):
        raise SongError(f"active is a list of player names, not one string: {active!r}")
    wanted = None if active is None else set(active)
    track = [0.0] * int(song.beats * song.beat * song.rate)
    for part in song.score:
        if part.player and wanted is not None and part.player not in wanted:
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

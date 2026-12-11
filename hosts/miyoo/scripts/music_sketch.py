"""A first music sketch: the three-note signal, then the Yard theme gaining a player at a time.

Original notes, synthesised from plain waves; no samples. Standard library only.

    python music_sketch.py <output wav>
"""
import math
import random
import struct
import sys
import wave

RATE = 22050
BEAT = 0.3  # seconds
SEMITONES = {"C": -9, "D": -7, "E": -5, "F": -4, "G": -2, "A": 0, "B": 2}


def hertz(name):
    step = SEMITONES[name[0]] + (1 if "#" in name else 0)
    return 440.0 * 2 ** ((step + 12 * (int(name[-1]) - 4)) / 12)


def wave_at(kind, phase):
    p = phase % 1.0
    if kind == "square":
        return 1.0 if p < 0.5 else -1.0
    if kind == "pulse":
        return 1.0 if p < 0.25 else -1.0
    if kind == "triangle":
        return 4 * abs(p - 0.5) - 1
    return math.sin(2 * math.pi * p)


def add(track, start, name, beats, kind, volume, wobble=0.0, ring=False):
    first, count = int(start * BEAT * RATE), int(beats * BEAT * RATE)
    phase, frequency = 0.0, hertz(name)
    for i in range(count):
        t = i / RATE
        phase += frequency * (1 + wobble * math.sin(2 * math.pi * 6 * t)) / RATE
        attack = min(1.0, i / 120)
        decay = math.exp(-5 * t) if ring else 1 - 0.55 * (i / count)
        value = wave_at(kind, phase)
        if ring:
            value = 0.6 * value + 0.4 * wave_at("sine", phase * 2.76)
        release = min(1.0, (count - i) / 300)
        if first + i < len(track):
            track[first + i] += volume * attack * decay * release * value


def play(track, start, line, kind, volume, **how):
    beat = start
    for name, beats in line:
        if name != "-":
            add(track, beat, name, beats, kind, volume, **how)
        beat += beats


SIGNAL = [("E5", 1), ("G5", 1), ("B4", 2), ("-", 2)]
BASS = [("E2", 2), ("E2", 2), ("C2", 2), ("D2", 2), ("E2", 2), ("G2", 2), ("A2", 2), ("B2", 2)]
WOBBLE = [("E4", 1), ("G4", 1), ("B4", 1), ("A4", 1), ("G4", 2), ("F#4", 2),
          ("E4", 1), ("G4", 1), ("C5", 1), ("B4", 1), ("A4", 2), ("B4", 2)]
BELL = [("-", 3), ("B5", 1), ("-", 3), ("A5", 1), ("-", 3), ("C6", 1), ("-", 3), ("B5", 1)]
QUEEN = [("G3", 4), ("A3", 4), ("B3", 4), ("D#4", 4)]
SIGNAL_HOME = [("E5", 1), ("G5", 1), ("B5", 4), ("-", 2)]

total = 16 + 4 * 16 + 10
track = [0.0] * int(total * BEAT * RATE)
# The signal, heard twice from far away.
play(track, 0, SIGNAL, "sine", 0.22)
play(track, 7, SIGNAL, "sine", 0.30)
# The Yard: floor, then Wobble, then Clank, then the Queen.
for block in range(4):
    start = 16 + block * 16
    play(track, start, BASS, "triangle", 0.30)
    for beat in range(16):
        if beat % 2:
            first = int((start + beat) * BEAT * RATE)
            noise = random.Random(beat)
            for i in range(900):
                track[first + i] += 0.07 * math.exp(-i / 200) * noise.uniform(-1, 1)
    if block >= 1:
        play(track, start, WOBBLE, "square", 0.12, wobble=0.012)
    if block >= 2:
        play(track, start, BELL, "triangle", 0.20, ring=True)
    if block >= 3:
        play(track, start, QUEEN, "pulse", 0.09)
# The signal again, this time answered.
play(track, 80, SIGNAL_HOME, "square", 0.14)
play(track, 80, SIGNAL_HOME, "sine", 0.22)
play(track, 80, [("E2", 6)], "triangle", 0.30)

peak = max(1.0, max(abs(v) for v in track))
with wave.open(sys.argv[1], "wb") as out:
    out.setnchannels(1)
    out.setsampwidth(2)
    out.setframerate(RATE)
    out.writeframes(b"".join(struct.pack("<h", int(v / peak * 26000)) for v in track))
print(sys.argv[1], round(len(track) / RATE, 1), "seconds")

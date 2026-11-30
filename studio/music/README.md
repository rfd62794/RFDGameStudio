# studio.music: songs and sounds as data

Plain waves only: no samples, no audio library. The same song or sound always renders the same
bytes, so it can be reviewed in a diff and pinned by a test.

```
uv run python -m studio.music studio/music/songs/scrapyard_yard_theme.yaml out.wav --active wobble,clank
uv run python -m studio.music.sfx studio/music/sfx/shared.yaml out_dir/
```

## A song

```yaml
rate: 22050            # samples a second
beat_seconds: 0.3
length_beats: 16
level: 26000           # loudest sample, 1 to 32767
voices:
  floor:  {wave: triangle, volume: 0.30}   # sine, square, pulse, triangle, noise
  wobble: {wave: square, volume: 0.12, wobble: 0.012}
  bell:   {wave: triangle, volume: 0.20, ring: true}
lines:
  bass: [["E2", 2], ["-", 2]]              # note and length in beats; "-" rests
score:
  - {at: 0, line: bass, voice: floor}
  - {at: 0, line: bass, voice: bell, when: clank}   # only when "clank" is active
```

- `when` lets a theme change with the game: pass the active names. Omit them to play everything.
- A `noise` voice plays a short brush for every note that is not a rest.
- Mistakes (unknown wave, voice, line or note) are refused by name.
- Put a game's songs with the game once it plays them; `songs/` holds the shared examples.

## A sound effect

`sfx/*.yaml` holds named events in exactly the shape of `ts/src/engine/shared/sfx/types.ts` —
an event is an ordered list of notes, a note is a tone or a noise burst, same field names:

```yaml
docs:
  click: Short UI tick — button press, tab switch.   # optional, lands in the generated TS
events:
  click:
    - {type: triangle, from: 660, to: 990, dur: 0.08, vol: 0.1}   # sine, square, sawtooth, triangle
  splash:
    - {kind: noise, dur: 0.25, vol: 0.14, filterType: lowpass, filterFreq: 900}
```

- Tone fields: `type`, `from` Hz, optional `to` Hz sweep, optional `at` delay s, `dur` s,
  `vol` 0..1, optional `attack` s. Noise fields: `kind: noise`, `at`, `dur`, `vol`, `attack`,
  optional `filterType`, `filterFreq`, `filterQ`.
- `peaking`, `lowshelf` and `highshelf` parse (they are real BiquadFilterTypes) but cannot
  render — they need a gain the schema does not carry.
- `rate` and `level` work like the song file's; each event's loudest sample is `level`.
- `python -m studio.music.sfx` takes one file of events and writes one `<name>.wav` per event
  into a directory (`--only <name>` renders just one). A whole file at a time keeps
  `__main__.py` untouched — the sfx module has its own entry point.
- Event names are plain lowercase words (letters, digits, `_`, not a leading digit) — they
  become the wav name and the registry key.

## The generated TypeScript table

`python -m studio.music.sfx_ts` reads every `sfx/*.yaml` and writes
`ts/src/engine/shared/sfx/events.generated.ts`: `shared.yaml` becomes `BUILTIN_SFX_EVENTS`,
any other `<name>.yaml` becomes `<NAME>_SFX_EVENTS`. Games register their own table on top of
the built-ins. The file is committed and regenerated, never hand-edited — `--check` verifies
it is in step with the YAML, and `tests/test_studio_music_sfx.py` fails on drift.

## Not yet

Playback on a device or in the browser beyond `ts/src/engine/shared/sfx/` — a player in the
native hosts should read this same data.

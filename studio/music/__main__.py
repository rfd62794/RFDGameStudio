# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""``uv run python -m studio.music <song.yaml> <out.wav> [--active name,name]``"""

import argparse
import sys

from studio.music.synth import SongError, load, write_wav


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="studio.music", description="Render a song to a WAV file.")
    parser.add_argument("song")
    parser.add_argument("out")
    parser.add_argument(
        "--active",
        help="comma separated names for the parts marked 'player'; empty means none; omit to play all",
    )
    args = parser.parse_args(argv)
    try:
        song = load(args.song)
        active = None if args.active is None else [n for n in args.active.split(",") if n]
        unknown = sorted(set(active or []) - set(song.players()))
        if unknown:
            raise SongError(f"no part waits for {', '.join(unknown)}; this song has {song.players()}")
        write_wav(song, args.out, active)
    except (OSError, SongError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    print(f"{args.out}: {song.seconds:.1f} seconds")
    return 0


if __name__ == "__main__":
    sys.exit(main())

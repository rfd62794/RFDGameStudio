"""Command line entry point for scene-kit."""

import argparse
from pathlib import Path

from .art import export_art
from .fight import fight_animation
from .frames import frames_to_gif
from .motion import scene_gif
from .scenes import SceneError, SceneRenderer, load_scenes, write_storyboard

DATA = Path(__file__).resolve().parent / "data"


def _art_args(parser):
    parser.add_argument("--art", default=str(DATA / "scrapyard_art.yaml"), help="art YAML data file")
    parser.add_argument("--theme", default=str(DATA / "theme.yaml"), help="theme YAML data file")


def build_parser():
    parser = argparse.ArgumentParser(prog="scenekit", description="Scene preview and art tools")
    sub = parser.add_subparsers(dest="command", required=True)

    storyboard = sub.add_parser("storyboard", help="write one PNG per scene text box and a contact sheet")
    storyboard.add_argument("scenes")
    storyboard.add_argument("--sprites", required=True)
    storyboard.add_argument("--out", required=True)
    _art_args(storyboard)

    gif = sub.add_parser("gif", help="write one animated preview GIF for a scene or fight")
    gif.add_argument("scenes")
    gif.add_argument("--scene", required=True, help="scene id or fight id")
    gif.add_argument("--sprites", required=True)
    gif.add_argument("--out", required=True)
    _art_args(gif)

    export = sub.add_parser("export", help="write backdrops, props and checksums from art YAML")
    export.add_argument("--sprites", required=True)
    export.add_argument("--out", required=True)
    _art_args(export)

    frames = sub.add_parser("frames", help="write a GIF from host step/anim PNG frames")
    frames.add_argument("frames_dir")
    frames.add_argument("--out", required=True)
    frames.add_argument("--ms", type=int, default=120)
    return parser


def main(argv=None):
    args = build_parser().parse_args(argv)
    if args.command == "storyboard":
        data = load_scenes(args.scenes)
        renderer = SceneRenderer(args.sprites, args.art, args.theme)
        count, contact = write_storyboard(data, renderer, args.out)
        print(f"storyboard: {count} boxes -> {contact}")
    elif args.command == "gif":
        data = load_scenes(args.scenes)
        renderer = SceneRenderer(args.sprites, args.art, args.theme)
        if any(step.get("scene") == args.scene for step in data.get("story", [])):
            count, path = scene_gif(data, renderer, args.scene, args.out)
        elif any(step.get("fight") == args.scene for step in data.get("story", [])):
            count, path = fight_animation(data, renderer, args.scene, args.out)
        else:
            raise SceneError(f"unknown scene or fight {args.scene!r}")
        print(f"gif: {count} frames -> {path}")
    elif args.command == "export":
        sums = export_art(args.art, args.theme, args.out)
        print(f"export: {len(sums)} files -> {args.out}")
    elif args.command == "frames":
        count, path = frames_to_gif(args.frames_dir, args.out, ms=args.ms)
        print(f"frames: {count} frames -> {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

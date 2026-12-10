# Scrapyard live scenes: assemble story pages on the device from backdrops and parts (LATER, design stub)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | - |
| Branch | - |
| Base branch | - |
| Depends on | Scrapyard_Chapter_File_Directive.md, Scrapyard_Chapter_Command_Directive.md |

**Status log**
- 2026-12-09 · claude-laptop · none → Draft — LATER. A design stub; not ready to queue
<!-- queue:end -->

**Not ready to build.** The owner's plan of 2026-12-09 puts this after the content tool. Do not queue it until
the content tool is merged and the timing-test scene has been done.

## Why this exists

Each story page is a finished 640x480 picture (`hosts/miyoo/sprites/story_01` to `story_34`, about 2 MB in
git on 2026-12-09). Any change to a figure, prop or word redraws and re-approves pictures, and the pictures grow
with every chapter. The goal: the package holds backdrops, props and part pictures once, and the host composes
each page from the chapter file.

## Questions to settle before this becomes a build directive

1. What the host composes live and what stays baked (text box, falling figure, crown, reveal frames).
2. Draw and memory cost on the handheld, measured against `hosts/miyoo/PERFORMANCE.md`; a PC run is not a
   device measurement.
3. How the picture-for-picture comparison with today's approved pages is proved.
4. Reuse of what the fight shots already compose (`hosts/core/src/shots.rs`) and of `tools/scenekit`.

## What NOT to do (when it is written)

- No new story words without the owner's OK; all-ages. Shapes by code and the game's own parts only, no
  generated or imported art. No change to rules.

## Verification

Nothing to run while this is a stub. The build directive written from it names the commands.

# Scrapyard battle view 1: sized fighters, stances, arena and foreground figure, drawn by code (Size L)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | main |

**Status log**
- 2026-11-29 · claude-laptop · none → Draft — written after the owner's mockup review; not queued
<!-- queue:end -->

**Base:** a builder branches from `main`, which now holds `hosts/core`, `hosts/miyoo`, the screens and the sprite gate (the picture-story stack branch is merged).

**Depends on:** nothing merged. Runs before demo directives 3 and 7. No other builder in `hosts/miyoo`
(demo directive 6 in particular).
**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-scrapyard-battle-view-design.md`
(sections 3, 6, 7, 8, 10, 11), `hosts/miyoo/sprites/README.md`, `ts/tools/miyoo-sprites.ts`,
`ts/tools/miyoo-art/`, `hosts/miyoo/tools/rasterize/src/main.rs`, `hosts/miyoo/scripts/sprites.ps1`,
`hosts/miyoo/scripts/contact_sheet.py`, `hosts/miyoo/scripts/build.ps1`,
`hosts/miyoo/tests/approval.rs`, `hosts/miyoo/tests/sprites.rs`.

**Reference code (read only):** a throwaway spike, never merged, so it is pasted here: Devin cannot read it from the repository. It is the spike's figure compositor, shown only for the idea. Rewrite what you use under `ts/tools/miyoo-art/`; do not copy it as it stands and do not keep any spike folder. It imports a stance table (`STANCES`, with `order`, `torso`, `head`, `arms`, `legs`, `shadow` per stance) that is not pasted: the table in 3.3 holds the same numbers. The scene art of 3.4 is drawn fresh from its description.

```ts
/**
 * SPIKE (throwaway): one figure in one stance at any size, drawn again from the
 * vector source for that size. Below full size the ink lines are thickened in
 * design units so they stay readable, and fine markings are dropped.
 */
import { handTurn, type ArmJoints } from '../miyoo-art/arms';
import { LEGS, type LegJoints } from '../miyoo-art/legs';
import { PARTS, type Part, type Slot } from '../miyoo-art/parts';
import { GROUND } from '../miyoo-art/poses';
import { INK, add, begin, gradient, placed, rotate, type Point } from '../miyoo-art/shapes';
import { HIPS, SHOULDERS } from '../miyoo-art/torsos';
import { STANCES, type Stance, type StanceName } from './stances';

const MIDDLE = 128;
/** The spike's canvas in design units: wide enough for a straight punch. */
export const VIEW = { x: -112, y: -40, width: 480, height: 360 };

export interface SizeRule {
  /** Ink strokes are made this many times heavier, up to 3 units of extra. */
  weight: number;
  /** The heavy line round each part, in screen pixels. */
  ring: number;
  /** Surface markings and rivets are kept. */
  fine: boolean;
}

export function rule(scale: number): SizeRule {
  if (scale >= 0.9) return { weight: 1, ring: 2.5, fine: true };
  if (scale >= 0.65) return { weight: 1.2, ring: 2.0, fine: true };
  return { weight: 1.45, ring: 1.6, fine: false };
}

export type Body = string[];

export const BODIES = {
  /** The creature a run starts with. */
  yours: ['head_basic', 'chest_basic', 'arm_basic', 'arm_pile', 'leg_basic', 'leg_sprint'],
  /** The first rival of the standard run. */
  rival: ['head_iron', 'chest_light', 'arm_basic', 'arm_pile', 'leg_basic', 'leg_sprint'],
  heavy: ['head_tactical', 'chest_heavy', 'arm_grab', 'arm_pile', 'leg_stomp', 'leg_sprint'],
} satisfies Record<string, Body>;

const sideOf = (slot: Slot) => (slot.startsWith('left') ? 'left' : 'right');

function onTorso({ torso }: Stance, [x, y]: Point): Point {
  return add(torso.at, rotate([x * (torso.yaw ?? 1), y], torso.turn));
}

function armJoints(stance: Stance, slot: Slot): ArmJoints {
  const side = sideOf(slot);
  const shoulder = onTorso(stance, SHOULDERS[side]);
  const elbow = add(shoulder, stance.arms[side].elbow);
  return { shoulder, elbow, wrist: add(elbow, stance.arms[side].wrist) };
}

function legJoints(stance: Stance, part: Extract<Part, { slot: 'left_leg' | 'right_leg' }>): LegJoints {
  const side = sideOf(part.slot);
  const out = side === 'left' ? -1 : 1;
  const spec = stance.legs[side];
  const { stance: brand, drop } = LEGS[part.brand];
  const hip = onTorso(stance, HIPS[side]);
  if (spec.fixed) return { hip, knee: spec.knee, foot: [spec.foot[0], spec.foot[1] - drop] };
  return {
    hip,
    knee: [MIDDLE + out * brand.knee[0] + spec.knee[0], brand.knee[1] - 5 + spec.knee[1]],
    foot: [MIDDLE + out * brand.foot + spec.foot[0], GROUND - drop + spec.foot[1]],
  };
}

/** The part's drawing in a stance, and its hand if it has one. */
function draw(part: Part, stance: Stance): { content: string; hand?: Point } {
  begin(part.surface);
  if (part.slot === 'head') {
    const centre = add(onTorso(stance, [0, -76]), stance.head.shift);
    return { content: placed(centre, stance.head.turn, () => part.draw()) };
  }
  if (part.slot === 'chest') {
    const { at, turn, yaw = 1 } = stance.torso;
    return {
      content: placed(at, turn, () => `<g transform="scale(${yaw} 1)">${part.draw().content}</g>`),
    };
  }
  if (part.slot === 'left_arm' || part.slot === 'right_arm') {
    const joints = armJoints(stance, part.slot);
    const side = sideOf(part.slot) === 'left' ? -1 : 1;
    return {
      content: part.draw(joints),
      hand: add(joints.wrist, rotate([0, 20], handTurn(side, joints))),
    };
  }
  return { content: part.draw(legJoints(stance, part)) };
}

function weighted(svg: string, { weight, fine }: SizeRule): string {
  let out = svg;
  if (weight !== 1) {
    const heavier = new RegExp(`stroke="${INK}" stroke-width="([0-9.]+)"`, 'g');
    out = out.replace(heavier, (_, w: string) => {
      const width = Number(w);
      return `stroke="${INK}" stroke-width="${(width + Math.min(width, 3) * (weight - 1)).toFixed(2)}"`;
    });
  }
  // Rivets are specks at a small size.
  if (!fine) out = out.replace(/<circle [^>]*r="1\.8"[^>]*\/>/g, '');
  return out;
}

export interface SvgOp {
  op: 'svg';
  svg: string;
  x: number;
  y: number;
  mirror?: boolean;
  ring?: number;
  tag?: string;
  grey?: boolean;
}

export interface FigureOptions {
  body: Body;
  stance: StanceName | Stance;
  /** Part ids shown broken. */
  broken?: string[];
  scale: number;
  /** Screen position of the figure's middle on the floor. */
  at: Point;
  mirror?: boolean;
  tag?: string;
  shadow?: boolean;
}

function svg(scale: number, content: string): string {
  const w = Math.round(VIEW.width * scale);
  const h = Math.round(VIEW.height * scale);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `
    + `viewBox="${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}">${content}</svg>`;
}

/** Where a design point of a figure lands on the screen. */
export function onScreen({ scale, at, mirror }: FigureOptions, [x, y]: Point): Point {
  const dx = (x - MIDDLE) * scale;
  return [at[0] + (mirror ? -dx : dx), at[1] + (y - GROUND) * scale];
}

const stanceOf = (stance: StanceName | Stance): Stance => (
  typeof stance === 'string' ? STANCES[stance] : stance);

/** The middle of the hand of the arm in `slot`, on the screen. */
export function handOf(options: FigureOptions, slot: 'left_arm' | 'right_arm'): Point {
  const id = options.body.find((part) => PARTS[part].slot === slot)!;
  return onScreen(options, draw(PARTS[id], stanceOf(options.stance)).hand!);
}

export function headOf(options: FigureOptions): Point {
  const stance = stanceOf(options.stance);
  return onScreen(options, add(onTorso(stance, [0, -76]), stance.head.shift));
}

/** The figure as one layer a part, back to front, with its floor shadow first. */
export function figure(options: FigureOptions): SvgOp[] {
  const { body, scale, at, mirror, tag } = options;
  const stance = stanceOf(options.stance);
  const size = rule(scale);
  // The floor's own x is the canvas middle, so a mirrored layer lines up.
  const x = Math.round(at[0] - (MIDDLE - VIEW.x) * scale);
  const y = Math.round(at[1] - (GROUND - VIEW.y) * scale);
  const ops: SvgOp[] = [];
  if (options.shadow !== false) {
    const [middle, half] = stance.shadow;
    ops.push({
      op: 'svg',
      x,
      y,
      mirror,
      svg: svg(scale, `<ellipse cx="${middle}" cy="${GROUND + 1}" rx="${half}" ry="10" fill="#000000" `
        + 'fill-opacity="0.5"/>'),
    });
  }
  for (const slot of stance.order) {
    const id = body.find((part) => PARTS[part].slot === slot);
    if (!id) throw new Error(`no part for ${slot}`);
    const part = size.fine ? PARTS[id] : { ...PARTS[id], surface: 'plain' as const };
    const content = weighted(draw(part, stance).content, size);
    const grey = options.broken?.includes(id);
    ops.push({
      op: 'svg', x, y, mirror, ring: size.ring, tag, grey, svg: svg(scale, gradient(part.palette) + content),
    });
  }
  return ops;
}
```

## 1. Why this exists

The owner chose a wide fight view with fighters at about 55%, a comparison card, and impact frames at
about 75%, and earlier asked for several sizes of every sprite and more stances. Today there is one
size and three poses (`idle`, `beaten`, `triumph`), one draw order, and no background picture. Every
stance can be generated at every size, but only the stances the game uses go to the device. The
spike showed the sizes and stances work from the vector art, that the canvas must be wider, and that
its `down` and `cross` stances need redrawing.

## 2. Scope

1. `ts/tools/miyoo-art/` (new files for stances, size rules, arena, foreground figure, burst)
2. `ts/tools/miyoo-battle-sprites.ts` <!-- new: ts/tools/miyoo-battle-sprites.ts -->
3. `hosts/miyoo/tools/rasterize/` and `hosts/miyoo/scripts/sprites.ps1`
4. Generated files under `hosts/miyoo/sprites/battle/` <!-- new: hosts/miyoo/sprites/battle -->
5. `hosts/miyoo/scripts/contact_sheet.py`, the one packaging copy in `hosts/miyoo/scripts/build.ps1`
6. `hosts/miyoo/tests/approval.rs`, `hosts/miyoo/tests/battle_sprites.rs`
   <!-- new: hosts/miyoo/tests/battle_sprites.rs -->
7. `tests/test_scrapyard_battle_art.py` <!-- new: tests/test_scrapyard_battle_art.py -->
8. `hosts/miyoo/sprites/README.md`

## 3. The work

### 3.1 Output

```text
hosts/miyoo/sprites/battle/s55/    layout.json, <part>-<stance>.png, shadow-<stance>.png
hosts/miyoo/sprites/battle/s75/    the same
hosts/miyoo/sprites/battle/s100/   the same
hosts/miyoo/sprites/battle/scene/  layout.json, backdrop-wide.png, backdrop-pit.png,
                                   foreground-a.png,
                                   burst-hit.png, burst-glance.png
hosts/miyoo/sprites/battle/used.json
```

`used.json` is generated from one table in the art code and lists what the game uses:

```json
{"s55": ["guard", "jab", "cross", "kick", "ram", "duck", "hit", "down", "triumph"],
 "s75": ["guard", "jab", "cross", "kick", "ram", "struck"],
 "s100": []}
```

Size `layout.json`: `canvas {width,height}`, `origin [x,y]` (the floor point inside the canvas),
`draw_order {stance: [slots]}`, `shadow {stance: layer}`,
`parts {id: {slot, views: {front: {stance: layer}}}}`. A layer is `file, x, y, anchors, provenance`.
Every part layer has anchor `middle` (where a hit on it is drawn); arms also `hand`; legs also `foot`.

Scene `layout.json`: `layers {name: {file, x, y, provenance}}`, name being the file name without
`.png`. A burst also has `origin [x,y]`, its centre inside its own picture.

The parts drawn are every id the art code registers (12 today), so later parts are covered without a
change here.

### 3.2 Sizes

Design canvas: viewBox x -112, y -40, width 480, height 360. Floor point (128, 302).

| Folder | Scale | Canvas | Origin | Outline px | Ink weight | Surface markings and rivets |
|---|---|---|---|---|---|---|
| s55 | 0.55 | 264 x 198 | 132, 188 | 1.6 | 1.45 | off (`plain` surface, no rivet dots) |
| s75 | 0.75 | 360 x 270 | 180, 257 | 2.0 | 1.2 | on |
| s100 | 1.0 | 480 x 360 | 240, 342 | 2.5 | 1.0 | on |

Ink weight `w`: every ink stroke of width `s` becomes `s + min(s, 3) * (w - 1)`. The outline width
comes from the job, not the fixed constant, in the rasteriser. A part touching the canvas edge stays
an error. Each size is rendered from vector shapes, never resampled.

### 3.3 Stances

Joint coordinates in design units, figure facing right, x right and y down. Torso `at`, turn in
degrees, `yaw` (x squash of the torso and its joints, 1 if absent). Head: turn and shift from the
torso point (0, -76). Arms: elbow from the shoulder, wrist from the elbow. Legs: knee and foot added to
the part's own standing knee and foot (`down` gives fixed canvas points; foot y less the brand drop).

| Stance | Torso at, turn, yaw | Head turn, shift | Left arm elbow / wrist | Right arm elbow / wrist | Left leg knee / foot | Right leg knee / foot | Order | Shadow x, half |
|---|---|---|---|---|---|---|---|---|
| guard | 122,150, 5, .9 | 5, 4,4 | -26,34 / 24,-32 | 30,36 / 14,-40 | -16,8 / -18,0 | 18,6 / 22,0 | H | 130,106 |
| jab | 142,148, 9, .86 | 7, 6,3 | -24,34 / 22,-30 | 48,-14 / 46,-12 | -8,10 / -20,0 | 28,8 / 34,0 | H | 140,112 |
| cross | 170,160, 18, .66 | 12, 6,6 | 54,18 / 60,-12 | 26,44 / 8,-14 | 16,18 / -14,0 | 50,14 / 46,0 | C | 155,122 |
| ram | 152,176, 26, .9 | 14, 4,6 | -44,4 / -24,-36 | 38,20 / 44,-10 | -8,26 / -46,0 | 54,22 / 46,0 | R | 140,128 |
| duck | 134,194, 14, .94 | 8, 8,14 | -28,28 / 24,-30 | 24,32 / 6,-40 | -30,28 / -20,0 | 34,26 / 22,0 | H | 132,112 |
| hit | 102,150, -20 | -30, -6,5 | -36,26 / -34,4 | 44,-4 / 26,-32 | -30,10 / -34,0 | 14,-6 / 18,-26 | S | 112,108 |
| struck | 112,150, -12 | -26, -4,2 | -38,14 / -32,-16 | -26,32 / -30,14 | -24,8 / -26,0 | 8,2 / 8,0 | K | 118,104 |
| down | 124,244, -86, .9 | -68, -12,14 | -40,-14 / -42,-6 | 40,-14 / 36,22 | fixed 232,276 / 290,302 | fixed 218,196 / 252,302 | D | 136,172 |
| triumph | 128,140, 0 | -9, 0,0 | -36,22 / 8,34 | 27,-17 / 1,-40 | -11,0 / -20,0 | 11,0 / 20,0 | S | 128,112 |

Draw orders, back to front (LL, RL legs; LA, RA arms; C chest; H head):

| Code | Order |
|---|---|
| S | LL RL C LA RA H |
| H | LL RL C H LA RA |
| C | LL RL RA C H LA |
| R | LA LL RL C H RA |
| D | RA RL LA C LL H |
| K | RA LL RL C LA H |

- **Redraw `cross` and `down`.** The numbers above are the spike's and read poorly; start from them.
  `cross`: the left fist clearly travels toward the opponent, with the head and chest not hidden behind
  the arm. `down`: unmistakably lying on the floor, head, chest and four limbs separable.
- **Add `kick`:** a front kick with the right leg for a right leg move; the same stance serves a left
  leg move. The kicking foot is the figure's furthest point toward the opponent, hands in guard.
- Today's `idle`, `beaten` and `triumph` files and `layout.json` stay byte identical.

### 3.4 Scene art

Reference the spike's `arena.ts`. `backdrop-wide` (low wide shot, raised ring, floor line at y 362)
and `backdrop-pit` (closer, floor line at y 398) are opaque 640x480 pictures with no alpha: evening
sky, flat mesas, scrap heaps, a crane, ring posts, ropes, spotlights. **Spectator figures are drawn as simple code-drawn silhouettes**.
No words in any picture.

Foreground figure, 640x480 coordinates, lower left, seen from behind, about one eighth of the screen:
`foreground-a`. File and code names say `foreground`.

Constraints, tested: no foreground pixel that is solid (alpha 128 or more) coincides with a solid fighter
pixel, for every part and every `s55` stance in `used.json`, placed with its origin at (300, 362) and,
mirrored, at (480, 362). `foreground-a` keeps at least 3,000 solid pixels above y 388. All those fighter
pixels lie between y 52 and 369. Card placement (`s75` `guard`, origin (98, 356) and mirrored (542, 356))
keeps every solid pixel on screen. Bursts are at most 210 x 210 pixels and 45,000 pixels in area.

### 3.5 Gate, packaging, sheets

- `sprites.ps1` builds both sets; `-Check` compares every file in every subfolder.
- Approval of the new art is by contact sheet, not picture by picture. A group is `s55`, `s75` or
  `scene`. Its files are `used.json`, the group's `layout.json`, and its pictures: for a size, every part
  and shadow picture of a stance listed in `used.json`; for `scene`, every scene picture. The group digest
  is the SHA-256 of the lines `<path relative to sprites/ with "/"> <file SHA-256>`, one per file, sorted
  by path, each ending in a newline. `s100` lists no stance and needs no approval.
- `approved.json` keeps its per-file `sprites` map for today's art, unchanged in meaning, and gains a
  `sheets` map from group to digest. `approval.rs` fails for a group that is not listed, whose digest
  differs, or whose listed picture is missing; it keeps its present checks for the per-file map.
- `build.ps1 -Package` copies only `used.json`, `scene/`, and for each size with a listed stance its
  `layout.json` and listed pictures. A test compares that file set with the three groups.
- Sheets, one per group, at screen size and labelled: `battle-s55.png` and `battle-s75.png` (every part in
  every used stance of that size, with the starter body and one body of the other parts whole in each),
  `battle-scene.png` (backgrounds, foreground pictures, bursts, and still previews of the three shots).
  `battle-s100.png` is written for reference only. `checksums.json` gains the `sheets` digests, and each
  sheet has its digest written on it.

### 3.6 Budgets (tested in Python from the picture sizes)

Sum of width x height of the six cropped part layers of two figures, worst pair among the stances used at
that size, starter body against `head_iron chest_light arm_basic arm_pile leg_basic leg_sprint`: `s55`
at most 70,000; `s75` guard pair at most 110,000; `s75` any attack stance with `struck` at most 120,000.
Decoded bytes (width x height x 4), 12 parts: the used stances of `s55` plus `s75` at most 4.5 MiB; every
generated part layer of all three sizes at most 12 MiB. The files that would be packaged from `battle/`
take at most 5 MB on disk. If a limit is exceeded, report the figures and STOP; do not raise it.

## 4. What NOT to do

Do not edit `hosts/miyoo/sprites/approved.json`. No change to `hosts/core`, screen scripts, `games/`,
`engine/`, golden frames or the web paper doll. No imported, traced or AI-made picture. No franchise,
film or game name anywhere. No brand part art. No new dependency.

## 5. Verification

```
powershell -File hosts/miyoo/scripts/sprites.ps1
powershell -File hosts/miyoo/scripts/sprites.ps1 -Check
uv run pytest -q tests/test_scrapyard_battle_art.py
powershell -File hosts/miyoo/scripts/build.ps1 -Test
uv run --no-project --with pillow==11.3.0 python hosts/miyoo/scripts/contact_sheet.py hosts/miyoo/out/review/sheets
cd ts && npx tsc --noEmit
git status --porcelain -- ":(glob)hosts/miyoo/sprites/*.png" hosts/miyoo/sprites/layout.json hosts/miyoo/sprites/approved.json hosts/miyoo/tests/golden hosts/miyoo/tests/golden_scrapyard
```

Expected: every command exits 0 with 0 failed; the last prints nothing; `tsc` reports nothing new
against the base. `-Package` is expected to refuse the new files until approval, so do not run it. The
sprite script needs Docker and `ts/node_modules`; the sheets need `pillow` already cached. If any is
missing or would download, STOP and report. None of these was run by the author of this directive for
the new files.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree (the `git show` above is inside it). Do not search for a missing
  file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or
  machine paths.
- Do not weaken a test. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Every registered part has all ten stances at all three sizes <!-- test: tests/test_scrapyard_battle_art.py::test_every_part_has_every_stance_at_every_size -->
- [ ] Scene files exist with provenance <!-- test: tests/test_scrapyard_battle_art.py::test_scene_files_are_listed_with_code_provenance -->
- [ ] `used.json` names only generated stances <!-- test: tests/test_scrapyard_battle_art.py::test_used_stances_are_listed_and_generated -->
- [ ] Pixel, byte and disk budgets hold <!-- test: tests/test_scrapyard_battle_art.py::test_sprite_budgets -->
- [ ] Overlap, bounds and anchor tests pass in `battle_sprites.rs`
- [ ] Sheet approval gate and packaging of used stances only; legacy files unchanged; rebuild check clean
- [ ] Sheets and `checksums.json` written

## Report

Sheet file names; the measured pixel, byte and disk figures beside each limit; which stances look weak
by your own eye; anything you moved from the stated geometry. Controller afterwards: look at the three
sheets, record each approved digest in the `sheets` map of `approved.json`, then merge.

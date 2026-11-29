# Animation skeleton framework for sprites and box models

## Why this exists

Owner, 2026-11-28: "Can you work on an Animation Skeleton Frame-Work for our Sprites & Box Models?
It'll pay dividends later to have easy-to-use basic animation sets and concepts working."

Sprites and box models are becoming data files with joints (see
`Shape_Art_Kit_And_Handheld_UI_Directive.md` on branch `docs/directive-miyoo-ui-and-artkit`).
One animation description should move both, on the web and on small handhelds.

**Read first:** `AGENTS.md`, `ts/src/engine/paperDoll/chimeraAnimationEngine.ts` (existing
hand-coded poses; leave it unchanged), `ts/src/engine/artGen/`.

## Concepts

| Term | Meaning |
|---|---|
| rig | named joints, each with a parent and a pivot, and a **role** per joint |
| profile | the roles a body plan has: humanoid, quadruped, bird, fish, serpent, blob, prop |
| clip | data: what the roles do over normalized time 0 to 1 |
| set | for one profile, clip names to clips |
| pose | evaluator output: per joint rotate (3 axes), translate (3), scale (3), visible |
| mixer | one looping base clip plus one-shot clips layered over it |
| clip event | a named moment, such as `impact`, that screens use for numbers, flashes and sound |

Roles: `core, head, jaw, arm_l, arm_r, hand_l, hand_r, leg_l, leg_r, leg_fl, leg_fr, leg_bl,
leg_br, tail, wing_l, wing_r, fin, segment_1..n, lid`.

A rig lacking a role ignores that track. A 2D sprite uses rotation about the screen axis and the
two screen translations; a box model uses all three axes.

## Clip format (YAML, schema checked)

```yaml
clip: humanoid/attack_melee
duration: 0.6
loop: false
tracks:                       # keyframes
  arm_r:
    - {t: 0.0, rotate: 0}
    - {t: 0.35, rotate: -70, ease: out}
    - {t: 0.5, rotate: 40, ease: in}
    - {t: 1.0, rotate: 0}
waves:                        # repeating motion, such as breathing or a gait
  head: {rotate: {amp: 2, cycles: 1, phase: 0.25}}
events:
  - {t: 0.5, name: impact}
```

## Scope

All new files, in `ts/src/engine/anim/` (pure TypeScript, no React or DOM in the core):

1. Types, schema and loader for rigs, clips and sets.
2. `evaluate(rig, clip, t, seed)` and the mixer: pure, deterministic, no input mutation. Children
   follow parents, so joints stay connected.
3. Easing: linear, in, out, inOut, hold, overshoot.
4. Basic sets for all seven profiles: `idle, walk, enter, attack_melee, attack_ranged, guard,
   skill, hit, part_destroyed, faint, victory`. `prop` has `idle, open, close, shake`. Where a
   clip makes no sense for a profile, the set maps it to the nearest one.
5. Part states: a destroyed part can droop or be hidden while clips continue.
6. Adapters: SVG transforms for the web; bone transforms for box-model style rigs (define the
   input shape here; copy no code from any other repository).
7. `bake(rig, clip, fps, quality)`: frame tables for native hosts (per part dx, dy, angle snapped
   to 15 degrees, events by frame). `q0` translates only; `q1` and up include angles. A host only
   reads the table.
8. Preview: a command writing a self-contained HTML page (one simple shape-drawn rig per profile,
   made in this code; pick rig and clip, play, slow down), usable at 400 px wide, plus a
   filmstrip image or SVG per clip for visual review.

## What NOT to do

No change to existing games, `paperDoll`, hosts, Lua rules or registry. No new runtime
dependency. No imported art. No code or data copied from other repositories. No push to main, no
merge, no deploy.

## Verification

```
cd ts && npx vitest run <the new test files>
cd ts && npx tsc --noEmit
```

Tests: same inputs give same output; every loop matches at t=0 and t=1; every profile has every
required clip; child pivots follow parents in sampled frames; parts stay within the rig's design
box plus 10 percent; events fire once per one-shot; baked tables match the evaluator within one
step.

## Completion criteria

- [ ] Seven profiles with full sets
- [ ] Web and box-style adapters, and baking, tested
- [ ] Preview page and filmstrips generated
- [ ] Short `README.md` showing how to add a rig and a clip

## Report

Pull request body: test tails, how to open the preview, what looks weak, open questions.

# Animation skeleton framework

Pure TypeScript (no React, no DOM) in `ts/src/engine/anim/`. One clip moves a sprite (SVG) or a
box-model bone rig, and bakes to a frame table for small handhelds.

Conventions: design box origin top-left, y down. Positive `rotate` is clockwise on screen. Rigs face +x.

## Add a rig

A rig is joints, parents first (list order is draw order). Each joint has a `role`, a `parent`, and a
`pivot` (position relative to the parent pivot; the root's is absolute in the box). Optional `tip` is
the part's end point and feeds the bounds test. Each role may appear once per rig.

```yaml
id: my_blob
profile: blob          # humanoid quadruped bird fish serpent blob prop
box: {w: 100, h: 100}
joints:
  - {id: core, role: core, parent: null, pivot: {x: 50, y: 60}}
  - {id: head, role: head, parent: core, pivot: {x: 0, y: -14}}
```

`loadRigYaml(text)` checks it. A rig missing a role simply ignores that role's tracks, so the built-in
sets work on any rig of the same profile. Example rigs for all seven profiles: `rigs.ts`.

## Add a clip

```yaml
clip: blob/spin_jump
duration: 0.8
loop: false
holdEnd: false           # one-shots only: keep the last pose in the mixer
tracks:                  # keyframes per role; channels: rotate rotateX rotateY x y z scale
  core:
    - {t: 0.0, y: 0}
    - {t: 0.4, y: -20, ease: out}   # ease applies on the way INTO this keyframe
    - {t: 1.0, y: 0, ease: in}
waves:                   # repeating motion; looping clips need whole `cycles`
  head: {rotate: {amp: 4, cycles: 2, phase: 0.25, jitter: 0.1}}
events:
  - {t: 0.4, name: impact}
```

Eases: `linear in out inOut hold overshoot`. `loadClipYaml(text)` checks it. For a whole set use
`loadSetYaml(profile, text)` (a list of clips, optional `aliases:` mapping a missing name to its
nearest clip). Built-in sets are generated from a small per-profile spec in `sets/index.ts`.

## Use it

```ts
const pose = evaluate(rig, clip, t, seed);                // pure
const svg  = svgWorldTransforms(rig, pose);               // web: one matrix() per joint
const bones = boneTransforms(rig, pose);                  // box models: local pos + quaternion + scale
const table = bake(rig, clip, 12, 1);                     // handhelds: q0 move only, q1 +angles (15 deg), q2 +scale

const mixer = new Mixer(rig, SETS.humanoid, seed);        // base loop + one-shots layered additively
mixer.setBase('idle'); mixer.play('attack_melee');
const { pose, events } = mixer.update(dt);                // events: [{name:'impact'}] once each
mixer.setPartState('arm_l', 'drooped');                   // or 'hidden'; clips keep running
```

Baked tables are flat: draw each part at `rest + (dx, dy)`, turned `angle` degrees about its own pivot.
`dx`/`dy` are world displacements, so the host needs no hierarchy.

## Preview

```
cd ts && npm run anim:preview            # writes src/engine/anim/preview/index.html + filmstrips/<profile>/<clip>.svg
```

Open `preview/index.html` in any browser (it is one self-contained file, laid out for 400 px wide).
It plays pre-sampled frames, so re-run the command after changing clips or rigs.

/** Turns an asset (and the assets it reuses) into a 2D shape list for one pose. */

import { INK, darken, mixColour, type Pt } from '../../artGen/primitives';
import { hashStringToSeed, mulberry32 } from '../../shared/seededRandom';
import { S } from './shapes';
import {
  IDENTITY, apply, jointMatrix, multiply, rotation, scaling, translate, uniformScale, vec3, type Mat,
} from './space';
import { isTexture, texture } from './textures';
import { facingOf, planView } from './views';
import { carriesOver, detailMatrix, eyePlaces } from './project';
import { formCentre, projectForm } from './forms2d';
import type {
  AssetDef, Box, Drawing, Joint, JointInfo, JointPose, JointRole, Op, Palette, Part, Shape, Tier,
  TierName, Vec, View,
} from './types';

export type AssetLookup = (id: string) => AssetDef;

/** Copies of one repeated line or plain patch become a single entry (one draw call). */
export function mergeCopies(groups: Op[][]): Op[] {
  const all = groups.flat();
  if (groups.length < 2 || all.length !== groups.length) return all;
  const [first] = all;
  const same = (op: Op) =>
    (op.k === 'line' || op.k === 'flat') && !op.tex && !op.edge && !op.sil && !op.ink &&
    op.k === first.k && op.c === first.c && op.w === first.w && op.min === first.min &&
    op.max === first.max && op.o === first.o && op.j === first.j;
  if (!all.every(same)) return all;
  return [{
    ...first,
    d: all.map(op => op.d).join(''),
    box: [
      Math.min(...all.map(op => op.box[0])), Math.min(...all.map(op => op.box[1])),
      Math.max(...all.map(op => op.box[2])), Math.max(...all.map(op => op.box[3])),
    ],
  }];
}

export const tierOf = (name: TierName): Tier => Number(name.slice(1)) as Tier;

export function resolvePaint(palette: Palette, paint: string | undefined, tone = 0): string {
  const key = paint ?? 'ink';
  const base = key.startsWith('#') ? key : palette[key] ?? (key === 'ink' ? INK : undefined);
  if (!base) throw new Error(`unknown paint "${key}"`);
  if (tone < 0) return darken(base, -tone);
  if (tone > 0) return mixColour(base, '#ffffff', tone);
  return base;
}

export function paletteFor(def: AssetDef, variant: string): Palette {
  return { ...def.palettes.default, ...(variant === 'default' ? {} : def.palettes[variant]) };
}

/** World matrix of every joint under `root`, posed. */
export function jointMatrices(
  def: AssetDef, root: Mat, pose: Record<string, JointPose>,
): Map<string, Mat> {
  const joints = { root: { at: [0, 0] as Vec }, ...def.skeleton } as Record<string, { parent?: string; at: Vec }>;
  const done = new Map<string, Mat>();
  const visit = (name: string, trail: string[]): Mat => {
    const known = done.get(name);
    if (known) return known;
    const joint = joints[name];
    if (!joint) throw new Error(`${def.asset}: unknown joint "${name}"`);
    if (trail.includes(name)) throw new Error(`${def.asset}: joint cycle at "${name}"`);
    const parent = name === 'root' ? root : visit(joint.parent ?? 'root', [...trail, name]);
    const m = multiply(parent, jointMatrix(joint.at, pose[name]));
    done.set(name, m);
    return m;
  };
  Object.keys(joints).forEach(name => visit(name, []));
  return done;
}

export interface Copy {
  m: Mat;
  tone: number;
  mirrored: boolean;
}

/** The matrices of every repeated and mirrored copy of a part. */
export function copiesOf(part: Part, base: Mat, mirrorBase: Mat = base): Copy[] {
  const sides: Copy[] = [{ m: base, tone: 0, mirrored: false }];
  if (part.mirror) {
    sides.push({
      m: multiply(mirrorBase, scaling(-1, 1, 1)), tone: part.mirror_tone ?? 0, mirrored: true,
    });
  }
  const r = part.repeat;
  if (!r) return sides;
  const pivot = vec3(r.pivot);
  const back = translate([-pivot[0], -pivot[1], -pivot[2]]);
  const step = vec3(r.step);
  return sides.flatMap(side => Array.from({ length: r.count }, (_, i) => {
    let local = translate([step[0] * i + pivot[0], step[1] * i + pivot[1], step[2] * i + pivot[2]]);
    if (r.turn) local = multiply(local, rotation(r.turn * i));
    if (r.scale) local = multiply(local, scaling(r.scale ** i));
    return { ...side, m: multiply(side.m, multiply(local, back)) };
  }));
}

/** Local transform of a reused asset. */
export function useMatrix(use: NonNullable<Part['use']>): Mat {
  let m = translate(vec3(use.at));
  if (use.turn) m = multiply(m, rotation(use.turn));
  if (use.scale) m = multiply(m, scaling(use.scale));
  if (use.flip) m = multiply(m, scaling(-1, 1, 1));
  return m;
}

/** A left role becomes the right one, and back, when an asset is flipped. */
export function swapSides(role: JointRole): JointRole {
  return role.replace(/_([fb]?)([lr])$/, (_, end: string, side: string) =>
    `_${end}${side === 'l' ? 'r' : 'l'}`) as JointRole;
}

export const visibleIn = (part: Part, pose: string): boolean =>
  (!part.in || part.in.includes(pose)) && !part.out?.includes(pose);

/** The joint changes a reused asset sees: its own pose plus the parent's "part/joint" entries. */
export function childPose(
  child: AssetDef, pose: string, parentPose: Record<string, JointPose>, partId: string,
): { name: string; joints: Record<string, JointPose> } {
  const name = child.poses[pose] ? pose : 'idle';
  const joints: Record<string, JointPose> = { ...child.poses[name] };
  const prefix = `${partId}/`;
  for (const [key, value] of Object.entries(parentPose)) {
    if (key.startsWith(prefix)) joints[key.slice(prefix.length)] = value;
  }
  return { name, joints };
}

interface Frame {
  def: AssetDef;
  palette: Palette;
  poseName: string;
  pose: Record<string, JointPose>;
  root: Mat;
  minTier: Tier;
  /** Path of reused part ids, "" for the asset itself. */
  prefix: string;
  flipped: boolean;
  /** Joint of the parent asset this one hangs from. */
  attach?: string;
}

export function resolveDrawing(
  def: AssetDef, lookup: AssetLookup, poseName = 'idle', variant = 'default',
  colours: Palette = {}, view: View = facingOf(def),
): Drawing {
  const pose = def.poses[poseName];
  if (!pose) throw new Error(`${def.asset}: no pose "${poseName}"`);
  if (variant !== 'default' && !def.palettes[variant]) {
    throw new Error(`${def.asset}: no palette "${variant}"`);
  }
  const [ox, oy] = def.design.origin;
  const plan = planView(def, lookup, view);
  const posed: AssetDef = plan.joints
    ? { ...def, skeleton: { ...def.skeleton, ...plan.joints } } : def;
  const projecting = plan.source === 'projected' || (plan.source === 'fallback' && plan.yaw !== 0);
  /** Depth of each entry, for painting a projection back to front. */
  const depth = new Map<Op, number>();
  /** Box of the forms on each joint, and the eyes waiting to be set on them. */
  const surfaces = new Map<string, Box>();
  const faces: {
    view: Extract<NonNullable<Part['view2d']>, { type: 'eye' }>;
    m: Mat; frame: Frame; min: Tier; max: Tier; j: string;
  }[] = [];
  let rootView: Mat = IDENTITY;
  if (projecting) rootView = rotation([0, plan.yaw, 0]);
  if (plan.mirrored) {
    rootView = multiply(translate([def.design.width - 2 * ox, 0, 0]), scaling(-1, 1, 1));
  }
  const screen = (m: Mat, x: number, y: number, z = 0): Pt => {
    const p = apply(m, [x, y, z]);
    return [ox + p[0], oy - p[1]];
  };
  const anchors: Record<string, Pt> = {};
  const addAnchors = (d: AssetDef, root: Mat, prefix: string) => {
    for (const [name, at] of Object.entries({ pivot: [0, 0], ...d.anchors })) {
      anchors[`${prefix}${name}`] = screen(root, at[0], at[1]);
    }
  };

  const eyeOps = (
    view: Extract<NonNullable<Part['view2d']>, { type: 'eye' }>, m: Mat, frame: Frame,
    min: Tier, max: Tier, j: string,
  ): Op[] => {
    const scale = uniformScale(m);
    const r = view.r * scale;
    const iris = resolvePaint(frame.palette, view.iris ?? 'ink');
    const [x, y] = screen(m, view.at[0], view.at[1]);
    const look = view.look ?? [0.15, -0.1];
    const origin = screen(m, 0, 0);
    const axisX = screen(m, 1, 0)[0] - origin[0] < 0 ? -1 : 1;
    const px = x + axisX * look[0] * r * 0.45;
    const py = y - look[1] * r * 0.45;
    const out: Op[] = [];
    const dot = (cx: number, cy: number, rx: number, c: string, lo: number, hi = 4, edge = false, ry = rx) => {
      const from = Math.max(lo, min) as Tier;
      const to = Math.min(hi, max) as Tier;
      if (from > to) return;
      out.push({ k: 'flat', ...S.oval(cx, cy, rx, ry), c, min: from, max: to, j, edge, sil: false });
    };
    if (view.style === 'dot') {
      dot(x, y, r, INK, 0, 4);
      dot(x - r * 0.3, y - r * 0.32, r * 0.32, '#ffffff', 2);
      return out;
    }
    dot(x, y, r * 0.82, INK, 0, 0);
    if (view.style === 'slit') {
      dot(x, y, r, iris, 1, 4, true);
      dot(px, py, r * 0.26, INK, 1, 4, false, r * 0.82);
    } else {
      dot(x, y, r, '#ffffff', 1, 4, true);
      dot(px, py, r * 0.62, INK, 1, 1);
      dot(px, py, r * 0.72, iris, 2);
      dot(px, py, r * 0.42, INK, 2);
    }
    dot(px - r * 0.26, py - r * 0.3, r * 0.24, '#ffffff', 1);
    dot(px + r * 0.28, py + r * 0.26, r * 0.11, '#ffffff', 3);
    return out;
  };

  /** A texture repeated over the parent form's box; the renderer clips it to the form. */
  const filled = (
    parent: Part, view: { texture: string; scale?: number }, m: Mat, frame: Frame, j: string,
    tier: Tier,
  ): Op[] => {
    if (!parent.form) throw new Error(`${frame.def.asset}: only a 3D form can be filled`);
    const [x0, y0, x1, y1] = projectForm(parent.form, m, def.design.origin).box;
    const surface = lookup(view.texture);
    const k = (view.scale ?? 1) * uniformScale(m);
    const step = surface.design.width * k;
    const out: Op[] = [];
    for (let y = y0 + step / 2; y - step / 2 < y1; y += step) {
      for (let x = x0 + step / 2; x - step / 2 < x1; x += step) {
        const root = multiply(translate([x - ox, oy - y, 0]), scaling(k));
        const inner: Frame = {
          def: surface, palette: surface.palettes.default, poseName: 'idle', pose: {}, root,
          minTier: Math.max(frame.minTier, tier) as Tier, prefix: frame.prefix, flipped: false,
        };
        for (const layer of surface.parts) {
          out.push(...copiesOf(layer, root).flatMap(
            c => partOps(layer, c.m, c.tone, inner, false, j)));
        }
      }
    }
    return out;
  };

  const partOps = (
    part: Part, m: Mat, tone: number, frame: Frame, texDefault: boolean, j: string,
  ): Op[] => {
    const view = part.view2d;
    const baseTier: Tier = view?.type === 'glow' ? 4 : texDefault || (view && isTexture(view)) ? 3 : 0;
    const min = Math.max(part.tier ? tierOf(part.tier) : baseTier, frame.minTier) as Tier;
    const max: Tier = part.max_tier ? tierOf(part.max_tier) : 4;
    if (min > max) return [];
    const totalTone = (part.tone ?? 0) + tone;
    const colour = () => resolvePaint(frame.palette, part.paint, totalTone);
    const scale = uniformScale(m);
    const o = part.opacity;

    const detail = (): Mat => {
      if (!projecting || !part.form) return m;
      // The same part without the camera turn.
      const authored = multiply(rotation([0, -plan.yaw, 0]), m);
      return detailMatrix(part.form, authored, m, def.design.origin);
    };
    const tex = (): Op[] | undefined => {
      if (!part.tex) return undefined;
      const onSurface = detail();
      return part.tex
        .filter(child => visibleIn(child, frame.poseName) && (!projecting || carriesOver(child)))
        .flatMap(child => {
          if (projecting && !child.form) {
            return copiesOf(child, onSurface).flatMap(
              c => partOps(child, c.m, c.tone + totalTone * 0.5, { ...frame, minTier: min }, true, j));
          }
          if (child.view2d?.type === 'fill') {
            return filled(part, child.view2d, m, { ...frame, minTier: min }, j,
              child.tier ? tierOf(child.tier) : 2);
          }
          const childBase = child.joint ? jointFor(frame, child.joint) : m;
          const childJoint = child.joint ? `${frame.prefix}${child.joint}` : j;
          return mergeCopies(copiesOf(child, childBase).map(
            c => partOps(
              child, c.m, c.tone + totalTone * 0.5, { ...frame, minTier: min }, true, childJoint)));
        });
    };
    const area = (k: 'form' | 'flat', shape: Shape, edge: boolean, sil: boolean): Op => ({
      k, ...shape, c: colour(), min, max, o, j,
      edge: part.edge ?? edge, sil: part.sil ?? sil, major: part.major, tex: tex(),
    });

    if (part.form) {
      const shape = projectForm(part.form, m, def.design.origin);
      if (projecting) {
        const known = surfaces.get(j);
        surfaces.set(j, known ? [
          Math.min(known[0], shape.box[0]), Math.min(known[1], shape.box[1]),
          Math.max(known[2], shape.box[2]), Math.max(known[3], shape.box[3]),
        ] : shape.box);
      }
      const op = area(part.flat ? 'flat' : 'form', shape, true, (o ?? 1) >= 1);
      if (projecting) depth.set(op, apply(m, formCentre(part.form))[2]);
      return [op];
    }
    if (projecting && !(view && isTexture(view) && texDefault)) {
      // Eyes are placed once every form is known; other flat layers stay behind.
      if (view?.type === 'eye') faces.push({ view, m, frame, min, max, j });
      return [];
    }
    if (!view) throw new Error(`${frame.def.asset}: part "${part.id}" has nothing to draw`);
    const project = (x: number, y: number) => screen(m, x, y);
    if (isTexture(view)) {
      const rng = mulberry32(hashStringToSeed(`${frame.def.asset}/${part.id}`) ^ frame.def.seed);
      const result = texture(view, project, scale, rng);
      return [{
        k: result.kind, ...result.shape, c: colour(), min, max, o, j,
        w: result.width || undefined, edge: false, sil: false,
      }];
    }
    switch (view.type) {
      case 'fill':
        throw new Error(`${frame.def.asset}: "${part.id}" is a fill layer, which belongs inside tex`);
      case 'eye':
        return eyeOps(view, m, frame, min, max, j);
      case 'glow': {
        const [x, y] = project(view.at[0], view.at[1]);
        return [{ k: 'glow', ...S.circle(x, y, view.r * scale), c: colour(), min, max, o, j }];
      }
      case 'line': {
        const pts = view.points.map(p => project(p[0], p[1]));
        const shape = view.smooth === false || pts.length < 3 ? S.path(pts) : S.curve(pts);
        return [{
          k: 'line', ...shape, c: colour(), min, max, o, j, w: view.width * scale,
          ink: view.ink, sil: part.sil ?? false,
        }];
      }
      case 'poly': {
        const pts = view.points.map(p => project(p[0], p[1]));
        const shape = view.smooth ? S.blob(pts, view.tension) : S.poly(pts);
        return [area(part.flat === false ? 'form' : 'flat', shape, false, false)];
      }
      case 'oval': {
        const shape = projectForm(
          { type: 'ellipsoid', at: view.at, size: [view.size[0], view.size[1], 0], turn: view.turn },
          m, def.design.origin);
        return [area(part.flat === false ? 'form' : 'flat', shape, false, false)];
      }
      case 'ngon':
      case 'star': {
        const [x, y] = project(view.at[0], view.at[1]);
        const turn = (-(view.turn ?? 90) * Math.PI) / 180;
        const shape = view.type === 'ngon'
          ? S.ngon(x, y, view.r * scale, view.n, turn, view.scale?.[0] ?? 1, view.scale?.[1] ?? 1)
          : S.star(x, y, view.r[0] * scale, view.r[1] * scale, view.n, turn);
        return [area(part.flat === false ? 'form' : 'flat', shape, false, false)];
      }
    }
  };

  const matrices = new Map<Frame, Map<string, Mat>>();
  const jointFor = (frame: Frame, name: string): Mat => {
    let all = matrices.get(frame);
    if (!all) {
      all = jointMatrices(frame.def, frame.root, frame.pose);
      matrices.set(frame, all);
    }
    const m = all.get(name);
    if (!m) throw new Error(`${frame.def.asset}: unknown joint "${name}"`);
    return m;
  };

  const joints: JointInfo[] = [];
  const addJoints = (frame: Frame) => {
    const all = { root: { at: [0, 0] as Vec }, ...frame.def.skeleton } as Record<string, Joint>;
    for (const [name, joint] of Object.entries(all)) {
      const parent = name === 'root' ? frame.attach : `${frame.prefix}${joint.parent ?? 'root'}`;
      const role = joint.role && frame.flipped ? swapSides(joint.role) : joint.role;
      joints.push({
        id: `${frame.prefix}${name}`, parent, role,
        pivot: screen(jointFor(frame, name), 0, 0),
      });
    }
  };

  const walk = (frame: Frame, trail: string[]): Op[] => {
    addAnchors(frame.def, frame.root, frame.prefix);
    addJoints(frame);
    const layers = !frame.prefix && plan.parts ? plan.parts : frame.def.parts;
    return layers
      .filter(part => visibleIn(part, frame.poseName))
      .flatMap(part => {
        const name = part.joint ?? 'root';
        const other = part.mirror_joint ?? name;
        return mergeCopies(copiesOf(part, jointFor(frame, name), jointFor(frame, other)).map(copy => {
          const j = `${frame.prefix}${copy.mirrored ? other : name}`;
          if (!part.use) return partOps(part, copy.m, copy.tone, frame, false, j);
          const child = lookup(part.use.asset);
          if (trail.includes(child.asset)) throw new Error(`reuse cycle at "${child.asset}"`);
          const posed = childPose(child, frame.poseName, frame.pose, part.id);
          return walk({
            def: child,
            palette: paletteFor(child, part.use.variant ?? 'default'),
            poseName: posed.name,
            pose: posed.joints,
            root: multiply(copy.m, useMatrix(part.use)),
            minTier: Math.max(frame.minTier, part.tier ? tierOf(part.tier) : 0) as Tier,
            prefix: `${frame.prefix}${part.id}/`,
            flipped: frame.flipped !== (part.use.flip === true) !== copy.mirrored,
            attach: j,
          }, [...trail, child.asset]);
        }));
      });
  };

  const palette = { ...paletteFor(def, variant), ...colours };
  const draw = (root: Mat) => walk(
    {
      def: posed, palette, poseName, pose, root, minTier: 0, prefix: '',
      flipped: plan.mirrored,
    },
    [def.asset]);
  let ops: Op[];
  const projectedEyes = (): Op[] => {
    const done = new Set<string>();
    return faces.flatMap(face => {
      // One set of eyes per joint, sized by the first eye written for it.
      const box = surfaces.get(face.j);
      if (!box || done.has(face.j)) return [];
      done.add(face.j);
      const scale = uniformScale(face.m);
      const [, y] = screen(face.m, face.view.at[0], face.view.at[1]);
      return eyePlaces(plan.view, box, y, face.view.r * scale).flatMap(place => eyeOps(
        { ...face.view, at: [place.x - ox, oy - place.y], r: place.r, look: place.look },
        IDENTITY, face.frame, face.min, face.max, face.j));
    });
  };
  if (def.kind === 'texture') {
    // Seamless by construction: anything crossing an edge is drawn again from the far side.
    const { width, height } = def.design;
    const first = draw(rootView);
    const around = [-1, 0, 1].flatMap(row => [-1, 0, 1].map(col => (
      row || col ? draw(multiply(translate([col * width, row * height, 0]), rootView)) : first)));
    const onTile = (op: Op) => {
      const half = (op.w ?? 0) / 2;
      return op.box[0] - half < width && op.box[2] + half > 0 &&
        op.box[1] - half < height && op.box[3] + half > 0;
    };
    // The copies of one layer share a style, so they stay one entry.
    ops = first.flatMap((_, index) => mergeCopies(
      around.map(copy => copy[index]).filter(onTile).map(op => [op])));
    Object.keys(anchors).forEach(key => delete anchors[key]);
    joints.length = 0;
    addAnchors(def, rootView, '');
    addJoints({
      def: posed, palette, poseName, pose, root: rootView, minTier: 0, prefix: '', flipped: false,
    });
  } else {
    ops = draw(rootView);
    if (projecting) {
      ops.sort((a, b) => (depth.get(a) ?? 0) - (depth.get(b) ?? 0));
      ops = [...ops, ...projectedEyes()];
    }
  }
  

  const ground = def.ground
    ? S.oval(
      ox + (def.ground.at?.[0] ?? 0), oy - (def.ground.at?.[1] ?? 0),
      def.ground.rx, def.ground.ry ?? def.ground.rx * 0.1)
    : undefined;

  return {
    asset: def.asset,
    pose: poseName,
    variant,
    view: plan.view,
    viewSource: plan.source,
    width: def.design.width,
    height: def.design.height,
    unit: def.line ?? Math.min(def.design.width, def.design.height) / 200,
    ground,
    particles: def.particles ?? 'spark',
    seed: def.seed,
    mark: def.mark.map(role => resolvePaint(palette, role)),
    anchors,
    profile: def.profile,
    joints,
    ops,
  };
}

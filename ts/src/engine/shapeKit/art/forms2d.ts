/**
 * The 2D meaning of each 3D form: an orthographic front view. `mesh.ts` gives
 * the same forms their 3D meaning.
 */

import { superellipsePoints, type Pt } from '../../artGen/primitives';
import { S, boxOf } from './shapes';
import { apply, multiply, rotation, uniformScale, vec3, type Mat } from './space';
import type { Form3D, Shape, Vec3 } from './types';

function convexHull(points: Pt[]): Pt[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Pt[]) => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** True when the matrix turns shapes out of the screen plane. */
const tilted = (m: Mat): boolean =>
  [m[2], m[6], m[8], m[9]].some(v => Math.abs(v) > 1e-6);

/** Outline of a box's front face in local x/y, with rounded corners when asked. */
export function boxOutline(w: number, h: number, round: number): Pt[] {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(round, hw, hh);
  if (r <= 0) return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const out: Pt[] = [];
  const corners: [number, number, number][] = [
    [hw - r, hh - r, 0], [-hw + r, hh - r, 90], [-hw + r, -hh + r, 180], [hw - r, -hh + r, 270],
  ];
  for (const [cx, cy, from] of corners) {
    for (let i = 0; i <= 4; i++) {
      const a = ((from + i * 22.5) * Math.PI) / 180;
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return out;
}

/**
 * The side profile of a rounded, extruded outline: deepest where the front
 * outline is widest, thinner towards its top and bottom. Returns local points.
 */
export function roundedProfile(
  points: readonly (readonly number[])[], depth: number, levels = 10,
): Vec3[] {
  const ys = points.map(p => p[1]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const spans = Array.from({ length: levels + 1 }, (_, i) => {
    // Stay just inside the ends so every level crosses the outline.
    const y = lo + (hi - lo) * Math.min(0.97, Math.max(0.03, i / levels));
    const xs: number[] = [];
    points.forEach((a, k) => {
      const b = points[(k + 1) % points.length];
      if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) {
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    });
    const left = xs.length ? Math.min(...xs) : 0;
    const right = xs.length ? Math.max(...xs) : 0;
    return { y: lo + ((hi - lo) * i) / levels, mid: (left + right) / 2, width: right - left };
  });
  const widest = Math.max(1, ...spans.map(s => s.width));
  // An elliptical envelope rounds the top and bottom, the width trims the waist.
  const half = (width: number, y: number) => {
    const t = hi > lo ? (2 * (y - lo)) / (hi - lo) - 1 : 0;
    const round = Math.sqrt(1 - 0.88 * t * t);
    return (depth / 2) * Math.min(round, 0.3 + 0.7 * Math.sqrt(width / widest));
  };
  return [
    ...spans.map(s => [s.mid, s.y, half(s.width, s.y)] as Vec3),
    ...[...spans].reverse().map(s => [s.mid, s.y, -half(s.width, s.y)] as Vec3),
  ];
}

export function latheOutline(profile: readonly (readonly number[])[]): Pt[] {
  const right = profile.map(([r, y]) => [r, y] as Pt);
  const left = [...profile].reverse().filter(([r]) => r > 0).map(([r, y]) => [-r, y] as Pt);
  return [...right, ...left];
}

/** A representative point of a form, used to order a projection by depth. */
export function formCentre(form: Form3D): Vec3 {
  if (form.type === 'taper') {
    const sum = form.points.reduce<Vec3>((a, p) => {
      const v = vec3(p);
      return [a[0] + v[0], a[1] + v[1], a[2] + v[2]];
    }, [0, 0, 0]);
    return [sum[0] / form.points.length, sum[1] / form.points.length, sum[2] / form.points.length];
  }
  const [cx, cy, cz] = vec3(form.at);
  const pts = form.type === 'extrude' ? form.points
    : form.type === 'lathe' ? form.profile.map(([, y]) => [0, y]) : [[0, 0]];
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return [cx + mx, cy + my, cz];
}

export function projectForm(form: Form3D, m: Mat, origin: readonly [number, number]): Shape {
  const toScreen = (p: Vec3): Pt => {
    const q = apply(m, p);
    return [origin[0] + q[0], origin[1] - q[1]];
  };

  switch (form.type) {
    case 'box': {
      const [cx, cy, cz] = vec3(form.at);
      const [w, h, depth] = form.size;
      const turned = rotation(form.turn ?? 0);
      const outline = boxOutline(w, h, form.round ?? 0);
      const faces = tilted(m) ? [-depth / 2, depth / 2] : [depth / 2];
      const pts = faces.flatMap(z => outline.map(([x, y]) => {
        const p = apply(turned, [x, y, z]);
        return toScreen([p[0] + cx, p[1] + cy, p[2] + cz]);
      }));
      return S.poly(faces.length > 1 ? convexHull(pts) : pts);
    }
    case 'ellipsoid': {
      const [cx, cy, cz] = vec3(form.at);
      const [a, b, c] = [form.size[0] / 2, form.size[1] / 2, form.size[2] / 2];
      const turned = rotation(form.turn ?? 0);
      if (form.power !== undefined && form.power !== 2 && !tilted(m)) {
        return S.poly(superellipsePoints(0, 0, a, b, form.power, 32).map(([x, y]) => {
          const p = apply(turned, [x, y, 0]);
          return toScreen([p[0] + cx, p[1] + cy, cz]);
        }));
      }
      // Project the ellipsoid: eigen decomposition of the 2x2 screen shape matrix.
      const full = multiply(m, turned);
      const row0 = [full[0] * a, full[1] * b, full[2] * c];
      const row1 = [full[4] * a, full[5] * b, full[6] * c];
      const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      const p = dot(row0, row0);
      const q = dot(row1, row1);
      const r = dot(row0, row1);
      const mid = (p + q) / 2;
      const spread = Math.hypot((p - q) / 2, r);
      const rx = Math.sqrt(mid + spread);
      const ry = Math.sqrt(Math.max(0, mid - spread));
      const angle = (0.5 * Math.atan2(2 * r, p - q) * 180) / Math.PI;
      const [x, y] = toScreen([cx, cy, cz]);
      return S.oval(x, y, rx, ry, spread < 1e-6 ? 0 : -angle);
    }
    case 'taper': {
      const k = uniformScale(m);
      const pts = form.points.map(v => toScreen(vec3(v)));
      return S.limb(pts, form.radii.map(r => r * k), form.smooth !== false);
    }
    case 'extrude': {
      const [cx, cy, cz] = vec3(form.at);
      if (tilted(m) && form.smooth) {
        const profile = roundedProfile(form.points, form.depth)
          .map(([x, y, z]) => toScreen([cx + x, cy + y, cz + z]));
        return S.blob(profile, 0.6);
      }
      if (tilted(m)) {
        const half = form.depth / 2;
        const faces = [-half, half].flatMap(
          z => form.points.map(([x, y]) => toScreen([cx + x, cy + y, cz + z])));
        const hull = convexHull(faces);
        return form.smooth ? S.blob(hull, 0.35) : S.poly(hull);
      }
      const pts = form.points.map(([x, y]) => toScreen([cx + x, cy + y, cz]));
      return form.smooth ? S.blob(pts, form.tension) : S.poly(pts);
    }
    case 'lathe': {
      const [cx, cy, cz] = vec3(form.at);
      // A solid of revolution looks the same from every side: only its centre turns.
      const k = uniformScale(m);
      const centre = toScreen([cx, cy, cz]);
      const pts: Pt[] = tilted(m)
        ? latheOutline(form.profile).map(([x, y]) => [centre[0] + x * k, centre[1] - y * k] as Pt)
        : latheOutline(form.profile).map(([x, y]) => toScreen([cx + x, cy + y, cz]));
      const shape = form.smooth ? S.blob(pts, 0.7) : S.poly(pts);
      return { d: shape.d, box: boxOf(pts) };
    }
  }
}

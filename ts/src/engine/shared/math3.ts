// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
//
// Pure 3D vector helpers: the z-axis sibling of the vector helpers in math.ts
// (dist2, distance, normalize, limitVector, lerp). Same shape and numeric policy:
//   - scalar arguments in, [x, y, z] tuple (or a number) out, no vec objects;
//   - plain IEEE-754 doubles, Math.sqrt only (correctly rounded; no Math.hypot,
//     no Math.pow, no trig), operations in a fixed left-to-right order, so the
//     same inputs give the same bits on every engine;
//   - zero-safe: normalize of a zero vector is [0, 0, 0], never NaN;
//   - lerp clamps t to [0, 1] exactly like math.ts lerp;
//   - no state, no randomness, no I/O. Imports nothing.
// Hot paths should prefer the number-returning forms (dot3, length3Sq, dist3Sq),
// which allocate nothing; tuple forms allocate one small array per call.

export type Vec3Tuple = [number, number, number];

export function add3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Vec3Tuple { return [ax + bx, ay + by, az + bz]; }
export function sub3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Vec3Tuple { return [ax - bx, ay - by, az - bz]; }
export function scale3(x: number, y: number, z: number, s: number): Vec3Tuple { return [x * s, y * s, z * s]; }
export function dot3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number { return ax * bx + ay * by + az * bz; }
export function cross3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Vec3Tuple { return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; }
export function length3Sq(x: number, y: number, z: number): number { return x * x + y * y + z * z; }
export function length3(x: number, y: number, z: number): number { return Math.sqrt(x * x + y * y + z * z); }
export function dist3Sq(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number { const dx = ax - bx, dy = ay - by, dz = az - bz; return dx * dx + dy * dy + dz * dz; }
export function distance3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number { return Math.sqrt(dist3Sq(ax, ay, az, bx, by, bz)); }
export function normalize3(x: number, y: number, z: number): Vec3Tuple { const m = Math.sqrt(x * x + y * y + z * z); if (m === 0) return [0, 0, 0]; return [x / m, y / m, z / m]; }
export function limitVector3(x: number, y: number, z: number, max: number): Vec3Tuple { const m2 = x * x + y * y + z * z; if (m2 > max * max) { const m = Math.sqrt(m2); return [(x / m) * max, (y / m) * max, (z / m) * max]; } return [x, y, z]; }
export function lerp3(ax: number, ay: number, az: number, bx: number, by: number, bz: number, t: number): Vec3Tuple { const k = Math.max(0, Math.min(1, t)); return [ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k]; }

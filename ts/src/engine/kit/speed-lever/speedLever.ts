// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/speed-lever at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// @ts-nocheck -- algorithm kept as the pinned JavaScript source.
// speed-lever: pure-ESM rate-based throttle integration and popup opacity tracker.
// Extracted from Kaiju Assault's holdSpeed lever (agents/lib/marchctl.js).
// Pure: no DOM, no clock, no random, no imports.

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const DEFAULTS = Object.freeze({
  throttleUp: 1.25,
  throttleDown: 2.85,
  keyRate: 1.2,
  dead: 0.14,
  expo: 1,
  coastRate: 0,
  min: 0,
  max: 1,
  popHold: 1,
  popFade: 0.4,
});

const NEED = {
  throttleUp: [0.05, 20],
  throttleDown: [0.05, 20],
  keyRate: [0.05, 10],
  dead: [0, 0.5],
};

const OPT = {
  expo: [0.5, 4],
  coastRate: [0, 20],
  min: [-10, 10],
  max: [-10, 10],
  popHold: [0, 60],
  popFade: [0, 60],
  hold: [0, 60],
  fade: [0, 60],
};

/** Validate config `cfg`; returns an array of problem strings ([] when valid). */
export function check(cfg) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) {
    return ["cfg must be an object"];
  }
  const bad = [];
  for (const k in NEED) {
    const r = NEED[k];
    if (!(finite(cfg[k]) && cfg[k] >= r[0] && cfg[k] <= r[1])) {
      bad.push(`${k} must be a number between ${r[0]} and ${r[1]}`);
    }
  }
  for (const k in OPT) {
    if (cfg[k] === undefined) continue;
    const r = OPT[k];
    if (!(finite(cfg[k]) && cfg[k] >= r[0] && cfg[k] <= r[1])) {
      bad.push(`${k} must be a number between ${r[0]} and ${r[1]}`);
    }
  }
  const min = cfg.min !== undefined ? cfg.min : DEFAULTS.min;
  const max = cfg.max !== undefined ? cfg.max : DEFAULTS.max;
  if (finite(min) && finite(max) && max <= min) {
    bad.push("max must be above min");
  }
  return bad;
}

/** Create lever state with optional `initial` pace (default 0). */
export function make(initial = 0) {
  const v = finite(initial) ? initial : 0;
  return { pace: v === 0 ? 0 : v };
}

function shape(v, dead, expo) {
  const a = Math.abs(v);
  if (a <= dead || dead >= 1) return 0;
  const norm = Math.min(1, (a - dead) / (1 - dead));
  return (v < 0 ? -1 : 1) * (expo === 1 ? norm : Math.pow(norm, expo));
}

/**
 * Integrate one step of `dt` seconds into `st.pace` and return the new pace.
 * Thumb deflection integrates rate-based (`throttleUp` / `throttleDown`);
 * `thumb === null`, deadzone, or sideways-only (`thumb === 0`) holds exactly;
 * `ramp * keyRate` steps when no thumb is held; positive `coastRate` coasts toward rest when idle.
 */
export function step(st, src, dt, cfg) {
  const c = cfg || DEFAULTS;
  const min = finite(c.min) ? c.min : DEFAULTS.min;
  const max = finite(c.max) ? c.max : DEFAULTS.max;
  if (!(finite(dt) && dt > 0)) {
    const p = clamp(finite(st.pace) ? st.pace : 0, min, max);
    st.pace = p === 0 ? 0 : p;
    return st.pace;
  }

  const throttleUp = finite(c.throttleUp) ? c.throttleUp : DEFAULTS.throttleUp;
  const throttleDown = finite(c.throttleDown) ? c.throttleDown : DEFAULTS.throttleDown;
  const keyRate = finite(c.keyRate) ? c.keyRate : DEFAULTS.keyRate;
  const dead = finite(c.dead) ? c.dead : DEFAULTS.dead;
  const expo = finite(c.expo) ? c.expo : DEFAULTS.expo;
  const coastRate = finite(c.coastRate) ? c.coastRate : DEFAULTS.coastRate;

  const s = src || {};
  const hasThumb = typeof s.thumb === "number" && Number.isFinite(s.thumb);
  let next = finite(st.pace) ? st.pace : 0;

  if (hasThumb) {
    const lean = clamp(s.thumb, -1, 1);
    const pace = shape(lean, dead, expo);
    if (pace > 0) next += pace * throttleUp * dt;
    else if (pace < 0) next += pace * throttleDown * dt;
  } else if (typeof s.ramp === "number" && Number.isFinite(s.ramp) && s.ramp !== 0) {
    next += clamp(s.ramp, -1, 1) * keyRate * dt;
  } else if (coastRate > 0) {
    const rest = clamp(0, min, max);
    if (next > rest) next = Math.max(rest, next - coastRate * dt);
    else if (next < rest) next = Math.min(rest, next + coastRate * dt);
  }

  next = clamp(next, min, max);
  st.pace = next === 0 ? 0 : next;
  return st.pace;
}

/** Normalized 0..1 fraction of `st.pace` within `[min, max]`. */
export function frac(st, cfg) {
  const c = cfg || DEFAULTS;
  const min = finite(c.min) ? c.min : DEFAULTS.min;
  const max = finite(c.max) ? c.max : DEFAULTS.max;
  if (!(max > min)) return 0;
  const p = st && finite(st.pace) ? st.pace : 0;
  const f = clamp((p - min) / (max - min), 0, 1);
  return f === 0 ? 0 : f;
}

/** Pure hold/fade opacity tracker for HUD readouts (`#pacePop`). Mutates and returns `pop`. */
export function stepPop(pop, f, dt, cfg) {
  const p = pop || { seen: null, age: 99, shown: false, opacity: 0 };
  const c = cfg || DEFAULTS;
  const hold = finite(c.hold) ? Math.max(0, c.hold) : (finite(c.popHold) ? Math.max(0, c.popHold) : DEFAULTS.popHold);
  const fade = finite(c.fade) ? Math.max(0, c.fade) : (finite(c.popFade) ? Math.max(0, c.popFade) : DEFAULTS.popFade);
  const fv = finite(f) ? f : 0;
  const dtv = finite(dt) && dt > 0 ? dt : 0;
  const total = hold + fade;

  if (p.seen === null || typeof p.seen !== "number" || !Number.isFinite(p.seen)) {
    p.seen = fv;
    if (typeof p.age !== "number" || !Number.isFinite(p.age)) p.age = total;
  } else if (Math.abs(fv - p.seen) > 1e-4) {
    p.seen = fv;
    p.age = 0;
  } else {
    p.age = (typeof p.age === "number" && Number.isFinite(p.age) ? p.age : total) + dtv;
  }

  const shown = p.age < total;
  const opacity = !shown ? 0 : p.age <= hold ? 1 : (fade > 0 ? clamp(1 - (p.age - hold) / fade, 0, 1) : 0);
  p.shown = shown;
  p.opacity = opacity === 0 ? 0 : opacity;
  return p;
}

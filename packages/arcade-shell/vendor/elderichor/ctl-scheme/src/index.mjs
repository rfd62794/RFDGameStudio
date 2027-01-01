// ctl-scheme: the player's own control scheme as data: which gesture asks for which action, and how sensitive the steering is.
// Pure: no DOM, no clock, no random, no imports.
// Extracted from agents/lib/ctl-scheme.js (which remains intact for existing classic-script consumers).

const finite = (v) => typeof v === "number" && isFinite(v);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const FORMAT = "ctl-scheme/1";
export const GESTURES = Object.freeze(["tap", "doubleTap", "twoFingerTap", "hold", "swipe"]);
export const NONE = "none";
export const RANGE = Object.freeze({ turn: [0.5, 2], pitch: [0.5, 2], aim: [0, 2] });
export const GUIDE_RANGE = Object.freeze({ idleDelay: [0, 10], strength: [0, 1] });
export const PROFILE_KEY = "rfd.controls.profile.v1";

const KEYS = Object.keys(RANGE);
const GKEYS = Object.keys(GUIDE_RANGE);
const NEED_T = { tapMs: [50, 1000], tapMovePx: [1, 100], twoGapMs: [10, 500] };

function checkGuide(g, bad) {
  if (!g || typeof g !== "object" || Array.isArray(g)) {
    bad.push("guide must be an object");
    return;
  }
  if (g.on !== undefined && typeof g.on !== "boolean") bad.push("guide.on must be true or false");
  GKEYS.forEach((k) => {
    if (g[k] !== undefined && !(finite(g[k]) && g[k] >= GUIDE_RANGE[k][0] && g[k] <= GUIDE_RANGE[k][1])) {
      bad.push("guide." + k + " must be a number, " + GUIDE_RANGE[k][0] + " to " + GUIDE_RANGE[k][1]);
    }
  });
}

/** the problems in a spec; [] when it can be used */
export function checkSpec(spec) {
  const bad = [];
  if (!spec || typeof spec !== "object") return ["spec must be an object"];
  const badG = (g) => GESTURES.indexOf(g) < 0;
  const badA = (a) => typeof a !== "string" || !a || a === NONE;
  // spec.bindable === false (an option, as data): a game whose touch does not bind to actions (a walker: the thumb is the movement) has no gestures
  // and no actions, only the sensitivities; every other spec still has to list both
  const free = spec.bindable === false;
  if (!Array.isArray(spec.gestures) || (free ? spec.gestures.length : !spec.gestures.length) || spec.gestures.some(badG)) {
    bad.push("spec.gestures must list gestures, each one of: " + GESTURES.join(", ") + (free ? " (none when bindable is false)" : ""));
  }
  if (!Array.isArray(spec.actions) || (free ? spec.actions.length : !spec.actions.length) || spec.actions.some(badA)) {
    bad.push("spec.actions must list action names (not \"none\")" + (free ? " (none when bindable is false)" : ""));
  }
  if (bad.length) return bad;
  const d = spec.defaults;
  if (!d) return ["spec.defaults is missing"];
  return validate({ format: FORMAT, bindings: d.bindings, sensitivity: d.sensitivity }, spec).map((p) => "spec.defaults: " + p);
}

/** the problems in a scheme (against the spec); [] when it can be used. A scheme with a gesture the game does not have, an action it cannot do, or a number out of range is refused whole. */
export function validate(scheme, spec) {
  const bad = [];
  if (!scheme || typeof scheme !== "object" || Array.isArray(scheme)) return ["scheme must be an object"];
  if (scheme.format !== FORMAT) bad.push("format must be " + FORMAT);
  const b = scheme.bindings;
  if (!b || typeof b !== "object" || Array.isArray(b)) bad.push("bindings must be an object");
  else {
    Object.keys(b).forEach((g) => {
      if (spec.gestures.indexOf(g) < 0) bad.push("bindings." + g + " is not a gesture this game has");
    });
    spec.gestures.forEach((g) => {
      const a = b[g];
      if (typeof a !== "string") bad.push("bindings." + g + " must be an action or \"none\"");
      else if (a !== NONE && spec.actions.indexOf(a) < 0) bad.push("bindings." + g + " (" + a + ") is not an action this game has");
    });
    if (b.tap && b.tap !== NONE && b.doubleTap && b.doubleTap !== NONE) {
      bad.push("tap and doubleTap cannot both do something: a double tap starts with a tap");
    }
  }
  const s = scheme.sensitivity;
  if (!s || typeof s !== "object") bad.push("sensitivity must be an object");
  else {
    Object.keys(s).forEach((k) => {
      if (KEYS.indexOf(k) < 0) bad.push("sensitivity." + k + " is not a setting");
    });
    KEYS.forEach((k) => {
      if (!(finite(s[k]) && s[k] >= RANGE[k][0] && s[k] <= RANGE[k][1])) {
        bad.push("sensitivity." + k + " must be a number, " + RANGE[k][0] + " to " + RANGE[k][1]);
      }
    });
  }
  if (scheme.guide !== undefined) checkGuide(scheme.guide, bad);
  return bad;
}

/** a plain copy of the spec's default scheme */
export function defaults(spec) {
  const bad = checkSpec(spec);
  if (bad.length) throw new Error("ctl-scheme: " + bad.join("; "));
  return { format: FORMAT, bindings: Object.assign({}, spec.defaults.bindings), sensitivity: Object.assign({}, spec.defaults.sensitivity) };
}

/** a new scheme: `scheme` with one gesture bound to an action (or "none"); throws, naming the problems, when the result would be refused */
export function bind(scheme, spec, gesture, action) {
  const n = { format: FORMAT, bindings: Object.assign({}, scheme.bindings, { [gesture]: action }), sensitivity: Object.assign({}, scheme.sensitivity) };
  const bad = validate(n, spec);
  if (bad.length) throw new Error("ctl-scheme: " + bad.join("; "));
  return n;
}

/** a new scheme with one sensitivity set (clamped into its range) */
export function sense(scheme, spec, key, value) {
  if (KEYS.indexOf(key) < 0 || !finite(value)) throw new Error("ctl-scheme: sensitivity." + key + " must be a number");
  const one = { [key]: clamp(value, RANGE[key][0], RANGE[key][1]) };
  const out = { format: FORMAT, bindings: Object.assign({}, scheme.bindings), sensitivity: Object.assign({}, scheme.sensitivity, one) };
  if (scheme.guide !== undefined) out.guide = Object.assign({}, scheme.guide);
  return out;
}

/** a new scheme with one guide preference set (on: boolean; idleDelay/strength clamped into GUIDE_RANGE) */
export function guide(scheme, spec, key, value) {
  const next = Object.assign({}, scheme.guide || {});
  if (key === "on") {
    if (typeof value !== "boolean") throw new Error("ctl-scheme: guide.on must be boolean");
    next.on = value;
  } else if (GKEYS.indexOf(key) >= 0 && finite(value)) next[key] = clamp(value, GUIDE_RANGE[key][0], GUIDE_RANGE[key][1]);
  else throw new Error("ctl-scheme: guide." + key + " is not a valid setting");
  return { format: FORMAT, bindings: Object.assign({}, scheme.bindings), sensitivity: Object.assign({}, scheme.sensitivity), guide: next };
}

/** save cross-game player defaults ({ sensitivity, guide }) under profileKey (default PROFILE_KEY) */
export function saveProfile(storage, scheme, profileKey) {
  if (!storage || !scheme) return false;
  const prof = { format: FORMAT, sensitivity: Object.assign({}, scheme.sensitivity) };
  if (scheme.guide !== undefined) prof.guide = Object.assign({}, scheme.guide);
  try {
    storage.setItem(profileKey || PROFILE_KEY, JSON.stringify(prof));
    return true;
  } catch {
    return false;
  }
}

/** load cross-game player defaults, or null when absent/invalid */
export function loadProfile(storage, profileKey) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(profileKey || PROFILE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || p.format !== FORMAT) return null;
    const out = {};
    if (p.sensitivity && typeof p.sensitivity === "object") {
      const sv = {};
      KEYS.forEach((k) => {
        if (finite(p.sensitivity[k])) sv[k] = clamp(p.sensitivity[k], RANGE[k][0], RANGE[k][1]);
      });
      if (Object.keys(sv).length) out.sensitivity = sv;
    }
    if (p.guide && typeof p.guide === "object") {
      const gv = {};
      if (typeof p.guide.on === "boolean") gv.on = p.guide.on;
      GKEYS.forEach((k) => {
        if (finite(p.guide[k])) gv[k] = clamp(p.guide[k], GUIDE_RANGE[k][0], GUIDE_RANGE[k][1]);
      });
      if (Object.keys(gv).length) out.guide = gv;
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

/** load per-game scheme if saved and valid; otherwise overlay cross-game profile onto spec defaults */
export function loadWithProfile(storage, key, spec, profileKey) {
  const loaded = load(storage, key, spec);
  if (loaded.saved) return loaded;
  const prof = loadProfile(storage, profileKey);
  if (!prof) return loaded;
  const base = defaults(spec);
  if (prof.sensitivity) base.sensitivity = Object.assign({}, base.sensitivity, prof.sensitivity);
  if (prof.guide) base.guide = Object.assign({}, base.guide || {}, prof.guide);
  const bad = validate(base, spec);
  return bad.length ? loaded : { scheme: base, saved: false, fromProfile: true, problems: [] };
}

/** the action a gesture does in this scheme ("none" for a gesture that does nothing or that the game does not have) */
export function actionFor(scheme, gesture) {
  const a = scheme && scheme.bindings && scheme.bindings[gesture];
  return typeof a === "string" ? a : NONE;
}

export function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** save the scheme under `key` (storage = localStorage or anything with getItem / setItem); an invalid scheme is refused (returns false), and so is a storage that throws */
export function save(storage, key, scheme, spec) {
  if (validate(scheme, spec).length) return false;
  try {
    storage.setItem(key, JSON.stringify(scheme));
    return true;
  } catch {
    return false;
  }
}

/** the saved scheme, or the defaults when nothing is saved or what is saved is damaged or no longer fits the game: { scheme, saved, problems } */
export function load(storage, key, spec) {
  const d = defaults(spec);
  let raw = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return { scheme: d, saved: false, problems: [] };
  }
  if (raw === null || raw === undefined) return { scheme: d, saved: false, problems: [] };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { scheme: d, saved: false, problems: ["saved scheme is not JSON"] };
  }
  const bad = validate(parsed, spec);
  return bad.length ? { scheme: d, saved: false, problems: bad } : { scheme: parsed, saved: true, problems: [] };
}

/** validate tap detector timing/distance parameters */
export function checkTaps(T) {
  const bad = [];
  for (const k in NEED_T) {
    if (!(T && finite(T[k]) && T[k] >= NEED_T[k][0] && T[k] <= NEED_T[k][1])) {
      bad.push(k + " must be a number, " + NEED_T[k][0] + " to " + NEED_T[k][1]);
    }
  }
  return bad;
}

/** touches(T) -> { down(id, t, x, y), move(id, t, x, y), up(id, t) -> "tap" | "twoFingerTap" | null, reset() } */
export function touches(T) {
  const bad = checkTaps(T);
  if (bad.length) throw new Error("ctl-scheme: " + bad.join("; "));
  let fingers = {};
  let spoiled = false;
  let two = false;
  let peak = 0;
  let firstAt = 0;
  const count = () => Object.keys(fingers).length;
  const clear = () => {
    fingers = {};
    spoiled = false;
    two = false;
    peak = 0;
  };
  return {
    down(id, t, x, y) {
      if (count() === 0) {
        clear();
        firstAt = t;
      }
      fingers[id] = { t, x, y, moved: false };
      peak = Math.max(peak, count());
      if (peak === 2) two = t - firstAt <= T.twoGapMs;
      else if (peak > 2) spoiled = true;
    },
    move(id, t, x, y) {
      const f = fingers[id];
      if (f && Math.hypot(x - f.x, y - f.y) > T.tapMovePx) f.moved = true;
    },
    up(id, t) {
      const f = fingers[id];
      if (!f) return null;
      if (f.moved || t - f.t > T.tapMs) spoiled = true;
      delete fingers[id];
      if (count() > 0) return null;
      const ok = !spoiled;
      let kind = null;
      if (ok && peak === 1) kind = "tap";
      else if (ok && peak === 2 && two) kind = "twoFingerTap";
      clear();
      return kind;
    },
    reset: clear,
  };
}

/** holder(spec, key, storage) -> live control scheme holder */
export function holder(spec, key, storage) {
  const loaded = storage ? load(storage, key, spec) : { scheme: defaults(spec), problems: [] };
  const h = {
    current: loaded.scheme,
    problems: loaded.problems,
    set(next) {
      const bad = validate(next, spec);
      if (!bad.length) h.current = next;
      return bad;
    },
    bind(gesture, action) {
      try {
        h.current = bind(h.current, spec, gesture, action);
        return [];
      } catch (e) {
        return [String(e.message)];
      }
    },
    sense(k, value) {
      try {
        h.current = sense(h.current, spec, k, value);
        return [];
      } catch (e) {
        return [String(e.message)];
      }
    },
    setGuide(k, value) {
      try {
        h.current = guide(h.current, spec, k, value);
        return [];
      } catch (e) {
        return [String(e.message)];
      }
    },
    reset() {
      h.current = defaults(spec);
    },
    save() {
      return storage ? save(storage, key, h.current, spec) : false;
    },
    saveProfile(profileKey) {
      return storage ? saveProfile(storage, h.current, profileKey) : false;
    },
    action(gesture) {
      return actionFor(h.current, gesture);
    },
  };
  Object.defineProperty(h, "sensitivity", { get: () => h.current.sensitivity });
  Object.defineProperty(h, "guide", { get: () => h.current.guide || null });
  Object.defineProperty(h, "isDefault", { get: () => same(h.current, defaults(spec)) });
  return h;
}

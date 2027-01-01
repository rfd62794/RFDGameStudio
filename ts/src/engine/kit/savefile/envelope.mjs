// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// The envelope: { schema, format, game, kind, slot, version, savedAt, sum, data, ...unknown }.
// `sum` is FNV-1a 32-bit over canonical (sorted-key) JSON of `data`: it catches truncation, bit rot and accidental edits.
// It is NOT a security measure; everything read is untrusted and validated (docs/design/shared-savefile-plan.md B2, B8).
export const SCHEMA = "rfd-save";
export const FORMAT = 1;
export const KINDS = ["progress", "settings", "profile"];
export const ID_RE = /^[a-z0-9_]+$/;
const KNOWN = new Set(["schema", "format", "game", "kind", "slot", "version", "savedAt", "sum", "data"]);
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** elderichor ids are hyphenated; the component's ids are [a-z0-9_]+ */
export function normalizeId(id) { return typeof id === "string" ? id.replace(/-/g, "_") : id; }

export function byteLength(text) { return new TextEncoder().encode(text).length; }

/** a plain object (not null, not an array, not a class instance) */
export function isPlain(v) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null;
}

/** first path holding NaN / Infinity / undefined / function / symbol / bigint / cycle, or null. JSON would turn these into null or throw. */
export function badValuePath(v, path = "$", seen = new Set()) {
  if (typeof v === "number") return Number.isFinite(v) ? null : path;
  if (v === null || typeof v === "string" || typeof v === "boolean") return null;
  if (typeof v !== "object") return path;
  if (seen.has(v)) return path;
  seen.add(v);
  try {
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const r = badValuePath(v[i], `${path}[${i}]`, seen); if (r) return r; } return null; }
    if (!isPlain(v)) return path;
    for (const k of Object.keys(v)) { if (BAD_KEYS.has(k)) return `${path}.${k}`; const r = badValuePath(v[k], `${path}.${k}`, seen); if (r) return r; }
    return null;
  } finally { seen.delete(v); }
}

/** JSON with sorted keys at every level (the input of the checksum) */
export function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  return JSON.stringify(v) ?? "null";
}

export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
export const checksum = (data) => fnv1a(canonical(data));

/** JSON.parse that drops __proto__ / constructor / prototype keys at every level. Never evaluates anything. */
export function safeParse(text) {
  return JSON.parse(text, function (k, v) { return BAD_KEYS.has(k) ? undefined : v; });
}

/** a copy of `v` with unsafe keys removed (for values that did not come through safeParse) */
export function stripBadKeys(v) {
  if (Array.isArray(v)) return v.map(stripBadKeys);
  if (isPlain(v)) { const o = {}; for (const k of Object.keys(v)) if (!BAD_KEYS.has(k)) o[k] = stripBadKeys(v[k]); return o; }
  return v;
}

export function makeEnvelope({ game, kind = "progress", slot = "main", version, data, savedAt, extras = {} }) {
  const env = {};
  for (const k of Object.keys(extras)) if (!KNOWN.has(k) && !BAD_KEYS.has(k)) env[k] = extras[k]; // unknown envelope fields survive a rewrite
  Object.assign(env, { schema: SCHEMA, format: FORMAT, game, kind, slot, version, savedAt, sum: checksum(data), data });
  return env;
}

/**
 * Parse and check one stored text against what this reader expects.
 * Returns { ok:true, env, extras } or { ok:false, why, detail } where why is one of
 *   corrupt (not JSON / truncated / wrong shape / checksum mismatch), foreign (another schema, game, kind or slot),
 *   future (a newer envelope format or data version: a newer build wrote it).
 * Never throws.
 */
export function readEnvelope(text, expect) {
  let o;
  try { o = safeParse(text); } catch (e) { return { ok: false, why: "corrupt", detail: "not JSON (truncated or damaged)" }; }
  if (!isPlain(o)) return { ok: false, why: "corrupt", detail: "not an object" };
  if (o.schema !== SCHEMA) return { ok: false, why: "foreign", detail: "not an rfd-save envelope" };
  if (!Number.isInteger(o.format) || o.format < 1) return { ok: false, why: "corrupt", detail: "bad format" };
  if (o.format > FORMAT) return { ok: false, why: "future", detail: `envelope format ${o.format} is newer than ${FORMAT}` };
  if (o.game !== expect.game) return { ok: false, why: "foreign", detail: `written by game "${String(o.game).slice(0, 40)}"` };
  if (o.kind !== expect.kind || o.slot !== expect.slot) return { ok: false, why: "foreign", detail: "other kind or slot" };
  if (!Number.isInteger(o.version) || o.version < 1) return { ok: false, why: "corrupt", detail: "bad version" };
  if (!Number.isFinite(o.savedAt)) return { ok: false, why: "corrupt", detail: "bad savedAt" };
  if (!isPlain(o.data)) return { ok: false, why: "corrupt", detail: "data is not an object" };
  if (typeof o.sum !== "string" || o.sum !== checksum(o.data)) return { ok: false, why: "corrupt", detail: "checksum mismatch" };
  if (o.version > expect.version) return { ok: false, why: "future", detail: `data version ${o.version} is newer than ${expect.version}`, env: o };
  const extras = {}; for (const k of Object.keys(o)) if (!KNOWN.has(k)) extras[k] = o[k];
  return { ok: true, env: o, extras };
}

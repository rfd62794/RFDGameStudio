// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// Small field cleaners for a game's validator. A validator is the only place a game decides what a good value is; these keep it short.
// NaN becomes null in JSON, so a stored number can come back as null: number() turns anything not finite into the fallback.
export function number(v, { min = -Infinity, max = Infinity, int = false, fallback = 0 } = {}) {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  let n = int ? Math.trunc(v) : v;
  if (n < min) n = min; if (n > max) n = max;
  return n;
}
export const bool = (v, fallback = false) => (typeof v === "boolean" ? v : fallback);
export const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
export function text(v, { max = 64, fallback = "" } = {}) { return typeof v === "string" ? v.slice(0, max) : fallback; }

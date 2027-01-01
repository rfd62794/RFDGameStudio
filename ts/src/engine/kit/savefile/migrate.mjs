// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// Pure migration runner. Applies {from, to, up(data)} in order, validating after each step.
// On any throw, gap, or invalid output it returns { ok:false } and the caller leaves the original untouched.
// A migration never reads the clock, storage or randomness (it is called with a deep copy and nothing else).
import { badValuePath, isPlain, stripBadKeys } from "./envelope.mjs";

const copy = (v) => (typeof structuredClone === "function" ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

export function runMigrations(migrations, from, to, data) {
  if (from === to) return { ok: true, data, steps: 0 };
  if (from > to) return { ok: false, error: `data version ${from} is newer than ${to}` };
  let cur = from, d;
  try { d = copy(data); } catch (e) { return { ok: false, error: "data cannot be copied" }; }
  let steps = 0;
  while (cur < to) {
    const m = migrations.find((x) => x.from === cur);
    if (!m) return { ok: false, error: `no migration from version ${cur}` };
    let out;
    try { out = m.up(d); } catch (e) { return { ok: false, error: `migration ${m.from}->${m.to} threw: ${e && e.message}` }; }
    if (!isPlain(out) || badValuePath(out)) return { ok: false, error: `migration ${m.from}->${m.to} returned an invalid value` };
    d = stripBadKeys(out); cur = m.to; steps++;
  }
  return { ok: true, data: d, steps };
}

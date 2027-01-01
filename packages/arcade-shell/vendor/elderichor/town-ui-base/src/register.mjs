// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// The plug-in register of the town UI base. A plug-in is one optional piece of the old live town UI (a "later" feature, or a group of them),
// reworked later. It is OFF until someone turns it on, and it lives behind the More drawer. Nothing here draws: the shell reads the register.
//
//   const reg = createRegister({ features, storage, key, owner });
//   reg.register({ id, label (or title), features: [row numbers], button?: { label, onClick(api) }, panel?(host, api) (or mount), needs?: [data names], unmount?(host) });
//   a plug-in is {id, label, button or panel, data it needs, on/off switch}: the switch is `enabled` and it starts OFF. A plug-in that throws is marked broken (reg.get(id).broken) and the rest keep working.
//   reg.enable(id) / reg.disable(id) / reg.toggle(id) / reg.isEnabled(id)
//   reg.list({ placement })   -> [{ id, title, placement, enabled, features }]
//   reg.more()               -> the More drawer rows: "later" plug-ins, plus "owner tool" plug-ins only in owner mode
//   reg.feature(n)           -> the inventory row, with the plug-ins that cover it
//   reg.coverage()           -> per status: rows, rows covered by a plug-in
//   reg.onChange(fn)
//
// Rules:
// - a plug-in names at least one inventory row, and every row it names must exist
// - a plug-in covers rows of ONE status only (a kept row is core and is never behind More)
// - an "own demo" plug-in is listed for planning and can never be turned on inside the town
// - an "owner tool" plug-in can be turned on only in owner mode
// - the on/off choices are kept in storage under one key; storage that throws or is missing just means the choices last for this visit

export const STATUSES = Object.freeze(["kept", "later", "own demo", "owner tool"]);
export const DEFAULT_KEY = "rfd.town-ui-base.plugins.v1";
const ID = /^[a-z][a-z0-9-]{0,63}$/;

export function createRegister({ features, storage = null, key = DEFAULT_KEY, owner = false } = {}) {
  if (!features || !Array.isArray(features.features)) throw new Error("town ui base: the feature inventory is required");
  const rows = new Map(features.features.map((f) => [f.n, f]));
  const plugins = new Map();
  const listeners = new Set();
  let ownerMode = !!owner;
  let saved = load();

  function load() {
    try {
      const raw = storage && storage.getItem(key);
      const v = raw ? JSON.parse(raw) : null;
      return v && typeof v === "object" && v.on && typeof v.on === "object" ? { ...v.on } : {};
    } catch { return {}; }
  }
  function save() {
    try { if (storage) storage.setItem(key, JSON.stringify({ v: 1, on: saved })); } catch { /* not kept: the choice lasts for this visit */ }
  }
  const emit = (what, id) => { for (const fn of listeners) { try { fn({ what, id }); } catch { /* a listener's error is its own */ } } };

  function allowed(p) {
    if (p.placement === "own-demo") return false;
    if (p.placement === "owner") return ownerMode;
    return true;
  }

  const api = {
    register(def) {
      if (!def || typeof def !== "object") throw new Error("town ui base: a plug-in is an object");
      const { id } = def, title = def.label != null ? def.label : def.title;
      if (typeof id !== "string" || !ID.test(id)) throw new Error(`town ui base: bad plug-in id ${JSON.stringify(id)}`);
      if (plugins.has(id)) throw new Error(`town ui base: plug-in ${id} is already registered`);
      if (typeof title !== "string" || !title.trim()) throw new Error(`town ui base: plug-in ${id} needs a title`);
      const nums = Array.isArray(def.features) ? def.features : [];
      if (!nums.length) throw new Error(`town ui base: plug-in ${id} names no inventory row`);
      const list = nums.map((n) => { const r = rows.get(n); if (!r) throw new Error(`town ui base: plug-in ${id} names unknown inventory row ${n}`); return r; });
      const statuses = new Set(list.map((r) => r.status));
      if (statuses.size !== 1) throw new Error(`town ui base: plug-in ${id} mixes statuses (${[...statuses].join(", ")}); one plug-in covers one status`);
      const status = list[0].status;
      if (status === "kept") throw new Error(`town ui base: plug-in ${id} names kept rows, which are core and never behind More`);
      const panel = def.panel != null ? def.panel : def.mount;
      if (panel != null && typeof panel !== "function") throw new Error(`town ui base: plug-in ${id} panel must be a function`);
      if (def.button != null && !(typeof def.button === "object" && typeof def.button.onClick === "function")) throw new Error(`town ui base: plug-in ${id} button needs an onClick function`);
      if (def.needs != null && !(Array.isArray(def.needs) && def.needs.every((n) => typeof n === "string" && n))) throw new Error(`town ui base: plug-in ${id} needs is a list of data names`);
      const p = { id, title: title.trim(), features: list.map((r) => r.n), status, placement: list[0].placement, mount: panel || null, button: def.button ? { label: def.button.label || title.trim(), onClick: def.button.onClick } : null, needs: [...(def.needs || [])], unmount: def.unmount || null, on: false, broken: null };
      p.on = allowed(p) && saved[id] === true;
      plugins.set(id, p);
      emit("register", id);
      return api;
    },
    unregister(id) {
      const p = plugins.get(id);
      if (!p) return false;
      if (p.on) api.disable(id);
      plugins.delete(id);
      emit("unregister", id);
      return true;
    },
    has: (id) => plugins.has(id),
    get(id) { const p = plugins.get(id); return p ? view(p) : null; },
    isEnabled(id) { const p = plugins.get(id); return !!p && p.on; },
    canEnable(id) { const p = plugins.get(id); return !!p && allowed(p); },
    enable(id) {
      const p = plugins.get(id);
      if (!p) return { ok: false, reason: "unknown" };
      if (!allowed(p)) return { ok: false, reason: p.placement === "own-demo" ? "own-demo" : "owner-only" };
      if (p.on) return { ok: true, changed: false };
      p.on = true; p.broken = null; saved[id] = true; save(); emit("enable", id);
      return { ok: true, changed: true };
    },
    disable(id) {
      const p = plugins.get(id);
      if (!p) return { ok: false, reason: "unknown" };
      if (!p.on) return { ok: true, changed: false };
      p.on = false; delete saved[id]; save(); emit("disable", id);
      return { ok: true, changed: true };
    },
    toggle(id) { return api.isEnabled(id) ? api.disable(id) : api.enable(id); },
    setOwner(on) {
      ownerMode = !!on;
      for (const p of plugins.values()) if (p.on && !allowed(p)) { p.on = false; emit("disable", p.id); } // the saved choice is kept for when owner mode returns
      for (const p of plugins.values()) if (!p.on && allowed(p) && saved[p.id] === true) { p.on = true; emit("enable", p.id); }
      emit("owner", null);
      return ownerMode;
    },
    isOwner: () => ownerMode,
    list({ placement } = {}) {
      return [...plugins.values()].filter((p) => !placement || p.placement === placement).map(view);
    },
    more() {
      return [...plugins.values()].filter((p) => p.placement === "more" || (p.placement === "owner" && ownerMode)).map(view);
    },
    feature(n) {
      const r = rows.get(n);
      if (!r) return null;
      return { ...r, plugins: [...plugins.values()].filter((p) => p.features.includes(n)).map((p) => p.id) };
    },
    features: () => [...rows.values()].map((r) => ({ ...r })),
    coverage() {
      const out = {};
      for (const s of STATUSES) out[s] = { rows: 0, covered: 0 };
      const covered = new Set();
      for (const p of plugins.values()) for (const n of p.features) covered.add(n);
      for (const r of rows.values()) { out[r.status].rows++; if (covered.has(r.n)) out[r.status].covered++; }
      return out;
    },
    /** a plug-in that threw: it is marked, left alone, and nothing else is touched. enable() clears the mark so a fixed plug-in can try again. */
    markBroken(id, err) {
      const p = plugins.get(id); if (!p) return false;
      p.broken = String(err && err.message ? err.message : err); emit("broken", id); return true;
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** internal: the live plug-in record, for the shell that mounts it */
    _record: (id) => plugins.get(id) || null,
  };
  function view(p) { return { id: p.id, title: p.title, status: p.status, placement: p.placement, enabled: p.on, canEnable: allowed(p), features: [...p.features], label: p.title, needs: [...p.needs], hasButton: !!p.button, hasPanel: !!p.mount, broken: p.broken }; }
  return api;
}

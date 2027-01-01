// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// Store: load / save / previous-good-copy logic for ONE game slot over a backend. load() and save() never throw.
// Keys (built here, so a game can only name its own): rfd:<game>:<slot>:save, with :prev (last good copy) and :bad (one set-aside unreadable value).
import { ID_RE, byteLength, badValuePath, isPlain, makeEnvelope, readEnvelope, stripBadKeys } from "./envelope.mjs";
import { runMigrations } from "./migrate.mjs";
import { QuotaError, BlockedError } from "./errors.mjs";
import { createMemoryBackend } from "./backends/memory.mjs";

const copy = (v) => JSON.parse(JSON.stringify(v));

/**
 * opts: { backend, game (from registry.register), kind = "progress", slot = "main", now = Date.now }
 * load() -> { status, data, notes[], saved, paused }
 *   status: new | ok | migrated | recovered | reset | foreign | future | failed
 * save(data) -> { ok, reason?, saved }   reasons: paused | invalid | too-big | quota | blocked | error
 */
export function createStore(opts) {
  const { backend, game } = opts;
  const kind = opts.kind ?? "progress", slot = opts.slot ?? "main", now = opts.now ?? Date.now;
  if (!backend || !game || !ID_RE.test(slot)) throw new TypeError("savefile store: backend, game and a valid slot are required");
  const L = game.limits, expect = { game: game.id, kind, slot, version: game.version };
  const K = { main: `rfd:${game.id}:${slot}:save`, prev: `rfd:${game.id}:${slot}:save:prev`, bad: `rfd:${game.id}:${slot}:save:bad` };
  const memory = createMemoryBackend();
  let be = backend, degraded = false;
  let paused = null, saved = true, lastStatus = "new", notes = [], current = null, preserved = {}, extras = {};

  // ---- storage access: a blocked backend moves this visit to memory; a failed read pauses saving (never overwrite what we could not read)
  function rd(key) {
    try { return be.get(key); }
    catch (e) {
      if (e instanceof BlockedError && be !== memory) { be = memory; degraded = true; saved = false; return be.get(key); }
      throw e;
    }
  }
  function wr(key, text) {
    try { be.set(key, text); }
    catch (e) { if (e instanceof BlockedError && be !== memory) { be = memory; degraded = true; saved = false; be.set(key, text); } else throw e; }
  }
  const rm = (key) => { try { be.remove(key); } catch (e) { /* best effort */ } };
  function setAside(text) { try { be.set(K.bad, text.length > L.badCopyBytes ? text.slice(0, L.badCopyBytes) : text); } catch (e) { /* the set-aside copy is a courtesy */ } }

  // ---- one stored text -> usable data, or why not
  function evaluate(text) {
    if (byteLength(text) > L.perSaveBytes) return { ok: false, why: "corrupt", detail: "over the size cap" };
    const r = readEnvelope(text, expect);
    if (!r.ok) return r;
    let data = r.env.data, migrated = false;
    if (r.env.version < game.version) {
      const m = runMigrations(game.migrations, r.env.version, game.version, data);
      if (!m.ok) return { ok: false, why: "migration", detail: m.error };
      data = m.data; migrated = true;
    }
    let cleaned;
    try { cleaned = game.validate(copy(data)); } catch (e) { return { ok: false, why: "corrupt", detail: "validator threw" }; }
    if (!isPlain(cleaned) || badValuePath(cleaned)) return { ok: false, why: "corrupt", detail: "failed validation" };
    let known; try { known = new Set([...Object.keys(cleaned), ...Object.keys(game.defaults()), ...game.known]); } catch (e) { known = new Set(Object.keys(cleaned)); }
    const keep = {}; for (const k of Object.keys(data)) if (!known.has(k)) keep[k] = stripBadKeys(data[k]);
    return { ok: true, data: cleaned, migrated, preserved: keep, extras: stripBadKeys(r.extras), version: r.env.version };
  }
  const fresh = () => { try { const d = game.defaults(); return isPlain(d) ? d : {}; } catch (e) { return {}; } };

  function adopt(ev, status, why) {
    current = ev.data; preserved = ev.preserved; extras = ev.extras; lastStatus = status; if (why) notes.push(why);
    return copy(ev.data);
  }

  function load() {
    notes = []; paused = null; preserved = {}; extras = {}; saved = !degraded; // a new load starts clean; degraded stays degraded
    let data, status;
    let mainText, prevText;
    try { mainText = rd(K.main); } catch (e) { paused = "unreadable"; saved = false; notes.push("main copy could not be read"); data = fresh(); current = data; lastStatus = "failed"; return done("failed", data); }
    try { prevText = rd(K.prev); } catch (e) { prevText = null; notes.push("backup could not be read"); }
    const tryPrev = (note) => {
      if (prevText == null) return null;
      const pv = evaluate(prevText);
      if (!pv.ok) { notes.push("backup is not usable: " + pv.detail); return null; }
      notes.push(note); return pv;
    };
    if (mainText == null) {
      const pv = tryPrev("main copy missing: used the backup");
      if (pv) return done("recovered", adopt(pv, "recovered"));
      const lg = readLegacy();
      if (lg) return lg;
      current = fresh(); lastStatus = "new"; return done("new", copy(current));
    }
    const ev = evaluate(mainText);
    if (ev.ok) return done(ev.migrated ? "migrated" : "ok", adopt(ev, ev.migrated ? "migrated" : "ok", ev.migrated ? `upgraded from version ${ev.version}` : undefined));
    notes.push(ev.detail);
    if (ev.why === "future" || ev.why === "foreign" || ev.why === "migration") {
      // Never touch it: a newer build (or another game, or a migration bug) owns this value. Run on the backup or fresh, in memory only.
      paused = ev.why === "future" ? (ev.detail.startsWith("envelope") ? "future-format" : "future") : ev.why === "migration" ? "migration-failed" : "foreign";
      saved = false;
      const pv = ev.why === "foreign" ? null : tryPrev("running on the backup copy; saving paused");
      if (pv) { current = pv.data; lastStatus = ev.why === "migration" ? "failed" : ev.why; return done(lastStatus, copy(pv.data)); }
      current = fresh(); lastStatus = ev.why === "migration" ? "failed" : ev.why;
      return done(lastStatus, copy(current));
    }
    setAside(mainText);                       // corrupt or truncated: keep the bad copy for support, then fall back
    const pv = tryPrev("main copy unreadable: recovered from the backup");
    if (pv) return done("recovered", adopt(pv, "recovered"));
    current = fresh(); lastStatus = "reset"; notes.push("no usable copy: started fresh"); return done("reset", copy(current));
  }
  function done(status, data) { lastStatus = status; return { status, data, notes: [...notes], saved: saved && !paused && !degraded, paused }; }

  function readLegacy() {
    for (const l of game.legacy) {
      let raw; try { raw = rd(l.key); } catch (e) { continue; }
      if (raw == null) continue;
      let d; try { d = l.read(raw); } catch (e) { d = null; }
      if (d == null || !isPlain(d) || badValuePath(d)) { notes.push(`legacy key ${l.key} not usable`); continue; }
      let cleaned; try { cleaned = game.validate(copy(d)); } catch (e) { cleaned = null; }
      if (!isPlain(cleaned) || badValuePath(cleaned)) { notes.push(`legacy key ${l.key} failed validation`); continue; }
      current = cleaned; notes.push(`read legacy key ${l.key} (left untouched)`);
      const r = save(cleaned); // writes the envelope; the legacy key is never written or removed
      lastStatus = "migrated";
      return done("migrated", copy(cleaned), r);
    }
    return null;
  }

  function projected(addBytes, rotating, oldMainLen) {
    // per game: only this game's own keys are read. Whole component: the backend's own estimate (no other game's value is opened).
    const len = (k) => { const v = be.get(k); return v ? v.length : 0; };
    const mainLen = len(K.main), prevLen = len(K.prev), after = addBytes + (rotating ? oldMainLen : prevLen);
    let own = 0; for (const k of be.keys(`rfd:${game.id}:`)) if (k !== K.main && k !== K.prev) own += k.length + len(k);
    return { game: own + after, total: be.estimate().used - mainLen - prevLen + after };
  }

  function put(key, text) { // quota ladder: drop this game's :bad, then its :prev (never another game's data), retry between
    try { wr(key, text); return; } catch (e) { if (!(e instanceof QuotaError)) throw e; }
    rm(K.bad);
    try { wr(key, text); return; } catch (e) { if (!(e instanceof QuotaError)) throw e; }
    if (key !== K.prev) rm(K.prev);
    wr(key, text);
  }

  function save(data) {
    try {
      if (paused) return { ok: false, reason: "paused", detail: paused, saved: false };
      const bad = badValuePath(data);
      if (!isPlain(data) || bad) return { ok: false, reason: "invalid", detail: bad ? `not saveable at ${bad}` : "not a plain object", saved };
      let cleaned;
      try { cleaned = game.validate(copy(data)); } catch (e) { cleaned = null; }
      if (!isPlain(cleaned) || badValuePath(cleaned)) return { ok: false, reason: "invalid", detail: "failed validation", saved };
      const env = makeEnvelope({ game: game.id, kind, slot, version: game.version, data: { ...preserved, ...cleaned }, savedAt: now(), extras });
      const text = JSON.stringify(env), bytes = byteLength(text);
      if (bytes > L.perSaveBytes) return { ok: false, reason: "too-big", detail: `${bytes} bytes is over the ${L.perSaveBytes} cap`, saved }; // the old good value stays
      let old = null; try { old = rd(K.main); } catch (e) { return { ok: false, reason: "error", detail: "could not read the current copy", saved }; }
      const prevText = (() => { try { return rd(K.prev); } catch (e) { return null; } })();
      const rotate = old != null && old !== prevText && readEnvelope(old, expect).ok; // only a value that validates becomes :prev
      try {
        const p = projected(bytes, rotate, old ? old.length : 0);
        if (p.game > L.perGameBytes) return { ok: false, reason: "too-big", detail: "this game's saves are over the per-game cap", saved };
        if (p.total > L.totalBytes) return { ok: false, reason: "too-big", detail: "all saves are over the total cap", saved };
      } catch (e) { /* estimate unavailable: the backend's own quota is the truth */ }
      try {
        if (rotate) put(K.prev, old);
        put(K.main, text);
      } catch (e) {
        saved = false; current = data;
        try { memory.set(K.main, text); } catch (e2) { /* nothing more to do */ }
        if (e instanceof QuotaError) return { ok: false, reason: "quota", detail: "storage is full: export your save", saved: false };
        if (e instanceof BlockedError) return { ok: false, reason: "blocked", saved: false };
        return { ok: false, reason: "error", detail: String(e && e.message), saved: false };
      }
      current = cleaned; saved = !degraded; if (saved) lastStatus = "ok";
      return degraded ? { ok: false, reason: "blocked", saved: false } : { ok: true, bytes, saved: true };
    } catch (e) { return { ok: false, reason: "error", detail: String(e && e.message), saved: false }; }
  }

  function erase() { // the user's "erase everything for this game": the only thing that clears a paused store
    try { rm(K.main); rm(K.prev); rm(K.bad); paused = null; preserved = {}; extras = {}; current = fresh(); lastStatus = "new"; saved = !degraded; return { ok: true }; }
    catch (e) { return { ok: false, reason: "error" }; }
  }

  return {
    id: game.id, kind, slot, keys: { ...K },
    load, save, erase,
    get current() { return current == null ? null : copy(current); },
    status() { return { status: lastStatus, saved: saved && !paused && !degraded, paused, degraded, notes: [...notes], backend: be.name }; },
  };
}

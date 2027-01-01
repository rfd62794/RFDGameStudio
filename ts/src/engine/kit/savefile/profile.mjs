// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// Shared profile: a tiny typed "earned facts" area, kept apart from every game's save (key rfd:shared:profile:save).
//   facts: { <gameId>: { <factId>: boolean | integer 0..65535 } }      no strings, no free text, no names
// Any game may READ a fact (profile.fact) to unlock a cameo. Only the owning game may WRITE its own entries, and only the fact ids it
// declared in the registry. No game ever reads another game's raw save: this file never touches an rfd:<other>: key.
// Unknown fields (a newer build's facts or top-level fields) are preserved on write.
// Honest limit: this stops mistakes and other games through the API; code on the same page can always reach localStorage directly.
import { ID_RE, isPlain, canonical, byteLength } from "./envelope.mjs";
import { createStore } from "./store.mjs";
import { FACT_INT_MAX, DEFAULT_LIMITS } from "./registry.mjs";

export const FACT_BYTES_PER_GAME = 4096;
const isFactValue = (v) => typeof v === "boolean" || (Number.isInteger(v) && v >= 0 && v <= FACT_INT_MAX);

/** structural cleaning only: shape and value types. Declarations are enforced on write and on read, so a newer build's extra facts survive. */
function validateProfile(data) {
  const facts = {};
  if (isPlain(data.facts)) {
    for (const [g, block] of Object.entries(data.facts)) {
      if (!ID_RE.test(g) || !isPlain(block)) continue;
      const clean = {};
      for (const [f, v] of Object.entries(block)) if (ID_RE.test(f) && isFactValue(v)) clean[f] = v;
      if (byteLength(canonical(clean)) > FACT_BYTES_PER_GAME) continue;
      if (Object.keys(clean).length) facts[g] = clean;
    }
  }
  return { ...data, facts };
}

export function createProfile({ backend, registry, now }) {
  const owner = Object.freeze({
    id: "shared", version: 1, validate: validateProfile, defaults: () => ({ facts: {} }), migrations: [], legacy: [], known: ["facts"],
    facts: Object.freeze({}), limits: { ...DEFAULT_LIMITS, perSaveBytes: 64 * 1024 },
  });
  const store = createStore({ backend, game: owner, kind: "profile", slot: "profile", now });
  let loaded = null;
  const ensure = () => (loaded ??= store.load());
  const read = () => { ensure(); return store.current ?? { facts: {} }; };
  return {
    load() { loaded = store.load(); return loaded; },
    status: () => store.status(),
    /** READ a fact of any game. Returns undefined for an undeclared fact, an absent one, or a value of the wrong declared type. */
    fact(gameId, factId) {
      const declared = registry.factsOf(gameId)?.[factId];
      if (!declared) return undefined;
      const v = read().facts?.[gameId]?.[factId];
      if (declared === "boolean") return typeof v === "boolean" ? v : undefined;
      return Number.isInteger(v) ? v : undefined;
    },
    /** all declared facts of one game that are present */
    factsOf(gameId) {
      const decl = registry.factsOf(gameId); if (!decl) return {};
      const out = {}; for (const f of Object.keys(decl)) { const v = this.fact(gameId, f); if (v !== undefined) out[f] = v; }
      return out;
    },
    /**
     * WRITE a fact. `game` must be the capability object register() returned for the owner: a game id string, or another game's
     * capability, cannot write. The fact id must be one this game declared; the value must match its declared type.
     */
    setFact(game, factId, value) {
      if (!game || typeof game !== "object" || !registry.isOwner(game, game.id)) return { ok: false, reason: "not-owner" };
      const type = game.facts[factId];
      if (!type) return { ok: false, reason: "undeclared" };
      if (type === "boolean" ? typeof value !== "boolean" : !(Number.isInteger(value) && value >= 0 && value <= FACT_INT_MAX)) return { ok: false, reason: "bad-value" };
      loaded = store.load(); // re-read first so a second tab's facts are not overwritten
      const data = store.current ?? { facts: {} };
      const block = { ...(data.facts?.[game.id] ?? {}), [factId]: value };
      if (byteLength(canonical(block)) > FACT_BYTES_PER_GAME) return { ok: false, reason: "too-big" };
      data.facts = { ...(data.facts ?? {}), [game.id]: block };
      const r = store.save(data);
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    },
    erase() { const r = store.erase(); loaded = null; return r; },
  };
}

// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// Registry: each game declares its id, current version, validator, migrations, legacy readers, and (optionally) its earned-fact keys.
// register() returns a frozen capability object; only that object lets a store write the game's own save and facts.
import { ID_RE, normalizeId } from "./envelope.mjs";

export const DEFAULT_LIMITS = Object.freeze({ perSaveBytes: 256 * 1024, perGameBytes: 1024 * 1024, totalBytes: 3 * 1024 * 1024, badCopyBytes: 64 * 1024, importBytes: 512 * 1024 });
export const FACT_INT_MAX = 65535;

function fail(msg) { throw new TypeError("savefile registry: " + msg); }

/**
 * def: { id, version, validate(data) -> cleaned|null, defaults() -> data, migrations?: [{from,to,up(data)->data}],
 *        legacy?: [{key, read(raw)->data|null}], known?: [fieldNames], facts?: { factId: "boolean"|"int" }, maxBytes? }
 * `known` lists payload fields this build understands; any other top-level payload field found in a save is preserved on write.
 * `facts` declares the fixed earned-fact keys this game may write to the shared profile (values boolean, or integer 0..65535).
 */
export function createRegistry() {
  const games = new Map(), owners = new WeakMap(), declared = new Map();
  function checkFacts(raw) {
    const facts = {};
    for (const [k, t] of Object.entries(raw ?? {})) {
      if (!ID_RE.test(k)) fail(`bad fact id ${JSON.stringify(k)}`);
      if (t !== "boolean" && t !== "int") fail(`fact "${k}" must be "boolean" or "int"`);
      facts[k] = t;
    }
    return facts;
  }
  function register(def) {
    if (!def || typeof def !== "object") fail("a definition is required");
    const id = normalizeId(def.id);
    if (typeof id !== "string" || !ID_RE.test(id) || id === "shared") fail(`bad game id ${JSON.stringify(def.id)} (use [a-z0-9_]+; "shared" is reserved)`);
    if (games.has(id)) fail(`game "${id}" is already registered`);
    if (!Number.isInteger(def.version) || def.version < 1) fail("version must be an integer >= 1");
    if (typeof def.validate !== "function") fail("validate(data) is required");
    if (typeof def.defaults !== "function") fail("defaults() is required");
    const migrations = (def.migrations ?? []).map((m) => ({ ...m }));
    for (const m of migrations) if (!Number.isInteger(m.from) || m.to !== m.from + 1 || typeof m.up !== "function") fail("each migration is {from, to: from+1, up(data)}");
    const legacy = (def.legacy ?? []).map((l) => ({ ...l }));
    for (const l of legacy) if (typeof l.key !== "string" || !l.key || l.key.startsWith("rfd:") || typeof l.read !== "function") fail("a legacy reader is {key (not starting with rfd:), read(raw)}");
    const facts = checkFacts(def.facts);
    if (declared.has(id) && JSON.stringify(declared.get(id)) !== JSON.stringify(facts)) fail(`facts of "${id}" differ from the ones already declared`);
    const limits = { ...DEFAULT_LIMITS, ...(def.maxBytes ? { perSaveBytes: def.maxBytes } : {}) };
    const game = Object.freeze({ id, version: def.version, validate: def.validate, defaults: def.defaults, migrations, legacy, known: [...(def.known ?? [])], facts: Object.freeze(facts), limits });
    games.set(id, game); owners.set(game, id);
    return game;
  }
  return {
    register,
    /** read-only lookup of a game's declared facts (never its save): { factId: type } or null */
    factsOf(id) { const g = games.get(normalizeId(id)); return g ? g.facts : (declared.get(normalizeId(id)) ?? null); },
    /** declare another game's fact keys so this page can READ them (cameo unlocks) without registering that game; gives no write right */
    declareFacts(id, rawFacts) {
      id = normalizeId(id);
      if (typeof id !== "string" || !ID_RE.test(id) || id === "shared") fail(`bad game id ${JSON.stringify(id)}`);
      const facts = Object.freeze(checkFacts(rawFacts));
      const have = games.get(id)?.facts ?? declared.get(id);
      if (have && JSON.stringify(have) !== JSON.stringify(facts)) fail(`facts of "${id}" differ from the ones already declared`);
      declared.set(id, facts);
    },
    /** true only for the very object register() returned */
    isOwner(game, id) { return owners.get(game) === normalizeId(id); },
    ids() { return [...games.keys()]; },
  };
}

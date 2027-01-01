// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// Autosave scheduler omitted: it names a private save-gate global. Games call store.load/save directly.
export * from "./errors.mjs";
export { SCHEMA, FORMAT, ID_RE, normalizeId, makeEnvelope, readEnvelope, checksum, canonical, fnv1a, safeParse, badValuePath, isPlain, byteLength } from "./envelope.mjs";
export { createRegistry, DEFAULT_LIMITS, FACT_INT_MAX } from "./registry.mjs";
export { runMigrations } from "./migrate.mjs";
export { createStore } from "./store.mjs";
export { createProfile, FACT_BYTES_PER_GAME } from "./profile.mjs";
export { createMemoryBackend } from "./backends/memory.mjs";
export { createLocalBackend } from "./backends/local.mjs";
export { describe } from "./status.mjs";
export * as clean from "./clean.mjs";

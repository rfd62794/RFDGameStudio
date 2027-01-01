// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// Memory backend: for tests, for the demo, and as the fallback when real storage is blocked. Failure injection is built in.
import { QuotaError, BlockedError, ReadError } from "../errors.mjs";

/** opts: quotaBytes (sum of key+value lengths; default unlimited), blocked (every call throws BlockedError), failReads, failWrites (set later with .inject) */
export function createMemoryBackend(opts = {}) {
  const m = new Map();
  const state = { quotaBytes: opts.quotaBytes ?? Infinity, blocked: !!opts.blocked, failReads: !!opts.failReads, failWrites: !!opts.failWrites };
  const used = () => { let n = 0; for (const [k, v] of m) n += k.length + v.length; return n; };
  const gate = (write) => {
    if (state.blocked) throw new BlockedError("storage is blocked");
    if (write ? state.failWrites : state.failReads) throw new ReadError(write ? "write failed" : "read failed");
  };
  return {
    name: "memory",
    get(key) { gate(false); return m.has(key) ? m.get(key) : null; },
    set(key, text) {
      gate(true);
      const next = used() - (m.has(key) ? key.length + m.get(key).length : 0) + key.length + String(text).length;
      if (next > state.quotaBytes) throw new QuotaError("storage is full");
      m.set(key, String(text));
    },
    remove(key) { gate(true); m.delete(key); },
    keys(prefix = "") { gate(false); return [...m.keys()].filter((k) => k.startsWith(prefix)); },
    estimate() { return { used: used(), limit: Number.isFinite(state.quotaBytes) ? state.quotaBytes : undefined }; },
    /** test hooks */
    inject(patch) { Object.assign(state, patch); },
    dump() { return Object.fromEntries(m); },
  };
}

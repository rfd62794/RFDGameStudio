// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Crossed from ElderIchor components/savefile at pin 4a82c8d33074bd5a90f262caf9f8df01ac16203f.
// localStorage backend. getStorage() is called on every use and never kept; even reading the property can throw (private mode, sandbox).
import { SaveError, QuotaError, BlockedError, ReadError } from "../errors.mjs";

const isQuota = (e) => !!e && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22 || e.code === 1014);
function classify(e, what) {
  if (e instanceof SaveError) return e;
  if (isQuota(e)) return new QuotaError("storage is full", e);
  if (e && (e.name === "SecurityError" || e.code === 18)) return new BlockedError("storage is blocked", e);
  return new ReadError(`${what} failed`, e);
}

export function createLocalBackend(getStorage = () => globalThis.localStorage) {
  function st() {
    let s;
    try { s = getStorage(); } catch (e) { throw new BlockedError("storage is blocked", e); }
    if (!s) throw new BlockedError("storage is not available");
    return s;
  }
  return {
    name: "local",
    get(key) { const s = st(); try { const v = s.getItem(key); return v == null ? null : String(v); } catch (e) { throw classify(e, "read"); } },
    set(key, text) { const s = st(); try { s.setItem(key, String(text)); } catch (e) { throw classify(e, "write"); } },
    remove(key) { const s = st(); try { s.removeItem(key); } catch (e) { throw classify(e, "remove"); } },
    keys(prefix = "") {
      const s = st(); const out = [];
      try { for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k != null && k.startsWith(prefix)) out.push(k); } } catch (e) { throw classify(e, "list"); }
      return out;
    },
    estimate() {
      try { const s = st(); let used = 0; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith("rfd:")) used += k.length + String(s.getItem(k) ?? "").length; } return { used }; }
      catch (e) { return { used: 0 }; }
    },
  };
}

// Autosave on top of the repo's existing save gate (agents/lib/savegate.js createSaveGate): reused, not rewritten.
// The game calls markDirty() on meaningful events (a catch, a stage), never per tick: it only sets the gate's flag and arms ONE timer.
// The write runs on an idle callback (setTimeout fallback), never inside the frame loop. If one write cost more than costBudgetMs the
// component holds the gate busy for longer (the gate coalesces meanwhile), so spacing widens instead of frames dropping; it narrows
// again once writes are cheap. pagehide / hidden call the gate's flushSync once. No timers exist while nothing is dirty.
// The gate is injected (createSaveGate) so this folder imports nothing outside itself; in a page it defaults to the loaded /savegate.js.
export function createAutosave(o) {
  const createSaveGate = o.createSaveGate ?? globalThis.BclSaveGate?.createSaveGate;
  if (typeof createSaveGate !== "function") throw new TypeError("createAutosave: pass createSaveGate (agents/lib/savegate.js) or load savegate.js first");
  const { store, getData } = o;
  const spacing = o.minSpacingMs ?? 5000, budget = o.costBudgetMs ?? 2, maxFactor = o.maxWidenFactor ?? 8;
  const clock = o.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  const idle = o.idle ?? ((fn) => (typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 0)));
  const st = { writes: 0, failures: 0, lastCostMs: 0, maxCostMs: 0, factor: 1, lastResult: null };

  function run() {
    const t0 = clock();
    let r;
    try { r = store.save(getData()); } catch (e) { r = { ok: false, reason: "error" }; }
    const cost = clock() - t0;
    st.lastCostMs = cost; st.maxCostMs = Math.max(st.maxCostMs, cost); st.lastResult = r;
    if (r.ok) st.writes++; else st.failures++;
    st.factor = cost > budget ? Math.min(maxFactor, st.factor * 2) : Math.max(1, st.factor / 2);
    if (o.onResult) { try { o.onResult(r, stats()); } catch (e) { /* a listener must not break saving */ } }
  }
  const gate = createSaveGate({
    delayMs: spacing, retryMs: spacing,
    canWrite: () => !store.status().paused,
    write: () => new Promise((res) => { idle(() => { run(); res(); }); })
      .then(() => (st.factor > 1 ? new Promise((r) => setTimeout(r, spacing * (st.factor - 1))) : undefined)),
    writeSync: run,
    onError: () => { st.failures++; },
  });
  function stats() { return { ...st, spacingMs: spacing * st.factor, widened: st.factor > 1, dirty: gate.isDirty() }; }

  return {
    markDirty() { gate.request(); },
    flush() { gate.flushSync(); },
    stats,
    /** wire pagehide and visibilitychange (hidden) to one flush; returns a detach function */
    attach(win = globalThis.window, doc = globalThis.document) {
      const onHide = () => gate.flushSync(), onVis = () => { if (doc && doc.visibilityState === "hidden") gate.flushSync(); };
      win?.addEventListener?.("pagehide", onHide); doc?.addEventListener?.("visibilitychange", onVis);
      return () => { win?.removeEventListener?.("pagehide", onHide); doc?.removeEventListener?.("visibilitychange", onVis); };
    },
    gate,
  };
}

// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

export async function registerArcadeOffline(enable: boolean) {
  if (!enable) return false;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    return !!reg;
  } catch {
    return false;
  }
}

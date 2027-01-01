// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

export { ArcadeShell } from "./ArcadeShell";
export { wrapWithArcadeShell, loadArcadeShellWrap } from "./wrap";
export { lazyArcadeComponent, resolveArcadeApp } from "./lazyGame";
export { loadArcadeRecord, saveArcadeRecord, notePlay, noteScore, noteProgress, loadArcadeRun, saveArcadeRun, clearArcadeRun } from "./saves";
export { loadScheme, bindGesture, ARCADE_SCHEME_SPEC } from "./controls";
export { registerArcadeOffline } from "./offline";
export type { ArcadeShellOptions, ArcadeProgress, ArcadePrefs } from "./types";
